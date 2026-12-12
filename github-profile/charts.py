"""Builds the profile charts from the git history of public repositories."""
import collections, datetime, json, os, subprocess, sys, tempfile, urllib.request

USER = "fariya-nika-oshru"
AUTHOR = "fariya"
BG, INK, AMBER, RUST, TEAL, DIM = "#1B1E2B", "#F2E8CF", "#E9C46A", "#C8553D", "#5B8E7D", "#394360"
EXT = {"java": "Java", "py": "Python", "ts": "TypeScript", "tsx": "TypeScript",
       "js": "JavaScript", "jsx": "JavaScript", "html": "HTML", "css": "CSS", "cpp": "C++"}
SKIP = ("node_modules/", "dist/", "build/", "target/", ".min.", "schema.d.ts")

def git(path, *args):
    return subprocess.run(["git", "-C", path, *args], capture_output=True, text=True, errors="replace").stdout

def repos(root):
    if len(sys.argv) > 1:  # folder of existing clones
        return {n: os.path.join(sys.argv[1], n) for n in sorted(os.listdir(sys.argv[1]))}
    req = urllib.request.Request(f"https://api.github.com/users/{USER}/repos?per_page=100")
    if os.getenv("GITHUB_TOKEN"):
        req.add_header("Authorization", "Bearer " + os.environ["GITHUB_TOKEN"])
    found = {}
    for r in json.load(urllib.request.urlopen(req)):
        if r["fork"] or r["name"] == USER:
            continue
        dest = os.path.join(root, r["name"])
        subprocess.run(["git", "clone", "-q", r["clone_url"], dest], check=True)
        found[r["name"]] = dest
    return found

def svg(name, title, height, body):
    with open(name, "w") as f:
        f.write(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 900 {height}" width="900" height="{height}">'
                f'<style>text{{font:16px \'Courier New\',monospace;fill:{INK}}}.t{{font:700 22px Georgia,serif}}</style>'
                f'<rect width="900" height="{height}" rx="12" fill="{BG}"/>'
                f'<text class="t" x="32" y="42">{title}</text>{body}</svg>')

lines, months, projects = collections.Counter(), collections.Counter(), {}
with tempfile.TemporaryDirectory() as root:
    for name, path in repos(root).items():
        total = git(path, "rev-list", "--count", "--no-merges", "HEAD").strip()
        dates = git(path, "log", "--no-merges", "-i", f"--author={AUTHOR}", "--format=%as").split()
        if not dates:
            continue
        projects[name] = (len(dates), int(total))
        months.update(d[:7] for d in dates)
        log = git(path, "log", "--no-merges", "-i", f"--author={AUTHOR}", "--numstat", "--format=")
        for row in log.splitlines():
            added, _, file = row.split("\t", 2)
            lang = EXT.get(file.rsplit(".", 1)[-1])
            if lang and added.isdigit() and not any(s in file for s in SKIP):
                lines[lang] += int(added)

# 1. Languages
top, whole = lines.most_common(6), sum(lines.values()) or 1
body = ""
for i, (lang, n) in enumerate(top):
    y, w = 68 + i * 36, max(4, 560 * n / top[0][1])
    body += (f'<text x="32" y="{y+15}">{lang}</text><rect x="180" y="{y}" width="{w:.0f}" height="20" rx="3" fill="{[RUST, AMBER, TEAL][i % 3]}"/>'
             f'<text x="{192+w:.0f}" y="{y+15}">{100*n/whole:.1f}%</text>')
svg("languages.svg", "Languages, by lines I committed", 76 + 36 * len(top), body)

# 2. Monthly activity, last 18 months
today = datetime.date.today()
keys = []
for back in range(17, -1, -1):
    y, m = divmod(today.year * 12 + today.month - 1 - back, 12)
    keys.append(f"{y}-{m+1:02d}")
peak = max((months[k] for k in keys), default=0) or 1
body = f'<rect x="32" y="240" width="836" height="2" fill="{DIM}"/>'
for i, k in enumerate(keys):
    x, h = 36 + i * 46, 160 * months[k] / peak
    label = datetime.date(int(k[:4]), int(k[5:]), 1).strftime("%b")
    body += f'<rect x="{x}" y="{240-h:.0f}" width="34" height="{h:.0f}" rx="3" fill="{AMBER}"/><text x="{x+2}" y="264">{label}</text>'
    if months[k]:
        body += f'<text x="{x+6}" y="{232-h:.0f}">{months[k]}</text>'
svg("activity.svg", "My commits per month, last 18 months", 284, body)

# 3. Share of commits in the biggest projects
body = ""
best = sorted(projects.items(), key=lambda p: -p[1][0])[:5]
for i, (name, (mine, total)) in enumerate(best):
    y = 68 + i * 36
    body += (f'<text x="32" y="{y+15}">{name[:28]}</text><rect x="300" y="{y}" width="430" height="20" rx="3" fill="{DIM}"/>'
             f'<rect x="300" y="{y}" width="{430*mine/total:.0f}" height="20" rx="3" fill="{TEAL}"/>'
             f'<text x="744" y="{y+15}">{mine} of {total}</text>')
svg("projects.svg", "My share of commits, by project", 76 + 36 * len(best), body)
print(dict(lines), dict(sorted(months.items())), projects)
