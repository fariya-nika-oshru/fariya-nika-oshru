/**
 * Builds pixel-art profile telemetry charts from the git history of public repositories.
 * Usage:
 *   node scripts/charts.mjs               # fetches public repos for USER
 *   node scripts/charts.mjs ./local-dir   # reads existing clones from a folder
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { execFileSync } from "node:child_process";

const USER = "fariya-nika-oshru";
const AUTHOR = "fariya";
const OUT_DIR = path.resolve("assets");

const PALETTE = {
  bg: "#0D1117",
  panel: "#161B26",
  border: "#2D374E",
  track: "#1F2739",
  ink: "#F2E8CF",
  muted: "#9FB1D1",
  amber: "#E9C46A",
  coral: "#E06D53",
  mint: "#52B788",
  violet: "#9E7DC5",
};

const EXT_MAP = {
  java: "Java",
  py: "Python",
  ts: "TypeScript",
  tsx: "TypeScript",
  js: "JavaScript",
  jsx: "JavaScript",
  html: "HTML",
  css: "CSS",
  cpp: "C++",
  c: "C",
};

const SKIP_PATHS = [
  "node_modules/",
  "dist/",
  "build/",
  "target/",
  ".min.",
  "package-lock.json",
  "schema.d.ts",
];

function git(repoPath, ...args) {
  return execFileSync("git", ["-C", repoPath, ...args], {
    encoding: "utf8",
    stdio: ["ignore", "pipe", "pipe"],
  });
}

function hasHead(repoPath) {
  try {
    git(repoPath, "rev-parse", "--verify", "HEAD");
    return true;
  } catch {
    return false;
  }
}

async function fetchRepoNamesFromWeb(user) {
  const res = await fetch(`https://github.com/${user}?tab=repositories`, {
    headers: { "User-Agent": "profile-charts-generator" },
  });
  if (!res.ok) {
    throw new Error(`GitHub HTML fallback failed with ${res.status}`);
  }
  const html = await res.text();
  const names = [];
  const re = /itemprop="name codeRepository"[^>]*>\s*([^<\s]+)/g;
  let match;
  while ((match = re.exec(html)) !== null) {
    names.push(match[1]);
  }
  return [...new Set(names)];
}

async function discoverRepos(root) {
  const localDir = process.argv[2];
  if (localDir) {
    const entries = fs.readdirSync(localDir, { withFileTypes: true });
    const found = {};
    for (const e of entries.sort((a, b) => a.name.localeCompare(b.name))) {
      if (e.isDirectory() && e.name !== USER) {
        found[e.name] = path.join(localDir, e.name);
      }
    }
    return found;
  }

  let repoList = [];
  const headers = { "User-Agent": "profile-charts-generator" };
  if (process.env.GITHUB_TOKEN) {
    headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
  }

  try {
    const res = await fetch(`https://api.github.com/users/${USER}/repos?per_page=100`, { headers });
    if (res.ok) {
      const data = await res.json();
      repoList = data.map((r) => ({ name: r.name, url: r.clone_url }));
    } else {
      const names = await fetchRepoNamesFromWeb(USER);
      repoList = names.map((name) => ({ name, url: `https://github.com/${USER}/${name}.git` }));
    }
  } catch {
    const names = await fetchRepoNamesFromWeb(USER);
    repoList = names.map((name) => ({ name, url: `https://github.com/${USER}/${name}.git` }));
  }

  const found = {};
  for (const r of repoList) {
    if (r.name === USER) continue;
    const dest = path.join(root, r.name);
    try {
      execFileSync("git", ["clone", "--quiet", "--bare", "--filter=blob:none", r.url, dest], {
        stdio: "pipe",
      });
      found[r.name] = dest;
    } catch (err) {
      console.warn(`Skipping ${r.name}: ${err.message.split("\n")[0]}`);
    }
  }
  return found;
}

function escapeXml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function formatCompact(n) {
  if (n >= 1000) return `${(n / 1000).toFixed(1)}k`;
  return String(n);
}

function pixelCard(filename, title, subtitle, height, body) {
  const W = 900;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${height}" width="${W}" height="${height}" shape-rendering="crispEdges" role="img" aria-labelledby="t">
  <title id="t">${escapeXml(title)}</title>
  <style>
    .hdr{font:700 18px 'Courier New',ui-monospace,monospace;fill:${PALETTE.ink};letter-spacing:1px}
    .sub{font:400 12px 'Courier New',ui-monospace,monospace;fill:${PALETTE.muted}}
    .lbl{font:700 14px 'Courier New',ui-monospace,monospace;fill:${PALETTE.ink}}
    .val{font:700 13px 'Courier New',ui-monospace,monospace;fill:${PALETTE.muted}}
    .tick{font:700 12px 'Courier New',ui-monospace,monospace;fill:${PALETTE.muted}}
    .cur{animation:b 1.1s steps(1) infinite}
    @keyframes b{0%,49%{opacity:1}50%,100%{opacity:0}}
    @media (prefers-reduced-motion:reduce){.cur{animation:none}}
  </style>
  <rect x="4" y="0" width="${W - 8}" height="${height}" fill="${PALETTE.border}"/>
  <rect x="0" y="4" width="${W}" height="${height - 8}" fill="${PALETTE.border}"/>
  <rect x="4" y="4" width="${W - 8}" height="${height - 8}" fill="${PALETTE.bg}"/>
  <rect x="12" y="12" width="${W - 24}" height="${height - 24}" fill="${PALETTE.panel}"/>
  <rect x="8" y="8" width="4" height="4" fill="${PALETTE.amber}"/>
  <rect x="${W - 12}" y="8" width="4" height="4" fill="${PALETTE.amber}"/>
  <rect x="8" y="${height - 12}" width="4" height="4" fill="${PALETTE.amber}"/>
  <rect x="${W - 12}" y="${height - 12}" width="4" height="4" fill="${PALETTE.amber}"/>
  <rect x="28" y="28" width="8" height="16" fill="${PALETTE.amber}"/>
  <text class="hdr" x="46" y="42">${escapeXml(title)}</text>
  <text class="sub" x="${W - 28}" y="41" text-anchor="end">${escapeXml(subtitle)}</text>
  <rect x="28" y="54" width="${W - 56}" height="2" fill="${PALETTE.border}"/>
  ${body}
</svg>
`;
  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(path.join(OUT_DIR, filename), svg, "utf8");
}

function pixelBar(x, y, w, h, color) {
  const safeW = Math.max(8, Math.round(w / 4) * 4);
  // Segmented 12px pixel chunks with 2px gaps for classic RPG XP bar feel
  const parts = [`<rect x="${x}" y="${y}" width="${safeW}" height="${h}" fill="${color}"/>`];
  parts.push(`<rect x="${x}" y="${y}" width="${safeW}" height="3" fill="#FFFFFF" opacity="0.22"/>`);
  parts.push(`<rect x="${x}" y="${y + h - 3}" width="${safeW}" height="3" fill="#000000" opacity="0.25"/>`);
  for (let sx = x + 12; sx < x + safeW - 2; sx += 14) {
    parts.push(`<rect x="${sx}" y="${y}" width="2" height="${h}" fill="${PALETTE.panel}"/>`);
  }
  return parts.join("");
}

async function main() {
  const lines = new Map();
  const months = new Map();
  const projects = new Map();

  const root = fs.mkdtempSync(path.join(os.tmpdir(), "charts-"));
  try {
    const repos = await discoverRepos(root);
    for (const [name, repoPath] of Object.entries(repos)) {
      if (!hasHead(repoPath)) continue;

      const total = Number.parseInt(git(repoPath, "rev-list", "--count", "--no-merges", "HEAD").trim(), 10) || 0;
      const datesRaw = git(repoPath, "log", "--no-merges", "-i", `--author=${AUTHOR}`, "--format=%as").trim();
      const dates = datesRaw ? datesRaw.split(/\r?\n/).filter(Boolean) : [];
      if (dates.length === 0) continue;

      projects.set(name, [dates.length, total]);
      for (const d of dates) {
        const ym = d.slice(0, 7);
        months.set(ym, (months.get(ym) || 0) + 1);
      }

      const numstat = git(repoPath, "log", "--no-merges", "-i", `--author=${AUTHOR}`, "--numstat", "--format=");
      for (const row of numstat.split(/\r?\n/)) {
        if (!row) continue;
        const parts = row.split("\t");
        if (parts.length < 3) continue;
        const [added, , file] = parts;
        if (!/^\d+$/.test(added)) continue;
        if (SKIP_PATHS.some((s) => file.includes(s))) continue;
        const ext = file.includes(".") ? file.slice(file.lastIndexOf(".") + 1).toLowerCase() : "";
        const lang = EXT_MAP[ext];
        if (lang) {
          lines.set(lang, (lines.get(lang) || 0) + Number.parseInt(added, 10));
        }
      }
    }
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }

  // 1. Languages XP chart
  const sortedLangs = [...lines.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const totalLines = [...lines.values()].reduce((acc, n) => acc + n, 0) || 1;
  const langColors = [PALETTE.coral, PALETTE.amber, PALETTE.mint, PALETTE.violet, PALETTE.coral, PALETTE.amber];
  const maxLang = sortedLangs[0]?.[1] || 1;
  const maxBarW = 500;

  let langBody = "";
  sortedLangs.forEach(([lang, n], i) => {
    const y = 76 + i * 38;
    const w = Math.max(12, Math.round((maxBarW * n) / maxLang));
    const pct = ((100 * n) / totalLines).toFixed(1);
    langBody += `<text class="lbl" x="32" y="${y + 15}">${escapeXml(lang)}</text>`;
    langBody += `<rect x="172" y="${y}" width="${maxBarW}" height="20" fill="${PALETTE.track}"/>`;
    langBody += pixelBar(172, y, w, 20, langColors[i % langColors.length]);
    langBody += `<text class="val" x="688" y="${y + 15}">${pct}% · ${formatCompact(n)} ln</text>`;
  });
  pixelCard(
    "languages.svg",
    "LANGUAGES · LINES COMMITTED",
    `${formatCompact(totalLines)} LINES INDEXED`,
    92 + 38 * Math.max(1, sortedLangs.length),
    langBody
  );

  // 2. 18-month commit pulse
  const now = new Date();
  const keys = [];
  for (let back = 17; back >= 0; back--) {
    const d = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - back, 1));
    keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`);
  }
  const peak = Math.max(...keys.map((k) => months.get(k) || 0), 1);
  const total18m = keys.reduce((acc, k) => acc + (months.get(k) || 0), 0);
  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

  let actBody = "";
  // Horizontal pixel gridlines
  for (const gy of [96, 144, 192]) {
    for (let gx = 32; gx < 868; gx += 12) {
      actBody += `<rect x="${gx}" y="${gy}" width="6" height="2" fill="${PALETTE.track}"/>`;
    }
  }
  actBody += `<rect x="32" y="240" width="836" height="4" fill="${PALETTE.border}"/>`;

  keys.forEach((k, i) => {
    const count = months.get(k) || 0;
    const x = 40 + i * 46;
    const h = count > 0 ? Math.max(8, Math.round((148 * count) / peak / 4) * 4) : 0;
    const mIdx = Number.parseInt(k.slice(5), 10) - 1;
    const label = monthNames[mIdx];
    if (h > 0) {
      const barColor = count === peak ? PALETTE.coral : PALETTE.amber;
      actBody += `<rect x="${x}" y="${240 - h}" width="32" height="${h}" fill="${barColor}"/>`;
      actBody += `<rect x="${x}" y="${240 - h}" width="32" height="4" fill="#FFF3D1" opacity="0.45"/>`;
      actBody += `<text class="tick" x="${x + 16}" y="${232 - h}" text-anchor="middle">${count}</text>`;
    } else {
      actBody += `<rect x="${x}" y="236" width="32" height="4" fill="${PALETTE.track}"/>`;
    }
    actBody += `<text class="tick" x="${x + 16}" y="262" text-anchor="middle">${label}</text>`;
    if (i === 0 || mIdx === 0) {
      actBody += `<text class="sub" x="${x + 16}" y="278" text-anchor="middle">'${k.slice(2, 4)}</text>`;
    }
  });
  pixelCard(
    "activity.svg",
    "COMMIT PULSE · LAST 18 MONTHS",
    `${total18m} COMMITS · PEAK ${peak}/MO`,
    296,
    actBody
  );

  // 3. Share of commits by project
  const best = [...projects.entries()].sort((a, b) => b[1][0] - a[1][0]).slice(0, 5);
  let projBody = "";
  const trackW = 420;
  best.forEach(([name, [mine, total]], i) => {
    const y = 76 + i * 38;
    const fillW = Math.max(8, Math.round((trackW * mine) / Math.max(total, 1)));
    const barColor = mine === total ? PALETTE.mint : PALETTE.violet;
    projBody += `<text class="lbl" x="32" y="${y + 15}">${escapeXml(name.slice(0, 26))}</text>`;
    projBody += `<rect x="304" y="${y}" width="${trackW}" height="20" fill="${PALETTE.track}"/>`;
    projBody += pixelBar(304, y, fillW, 20, barColor);
    projBody += `<text class="val" x="740" y="${y + 15}">${mine} / ${total}</text>`;
  });
  pixelCard(
    "projects.svg",
    "QUEST LOG · COMMIT SHARE BY REPO",
    `TOP ${best.length} REPOSITORIES`,
    92 + 38 * Math.max(1, best.length),
    projBody
  );

  console.log("Generated pixel charts:", {
    languages: sortedLangs,
    total18m,
    projects: Object.fromEntries(best),
  });
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
