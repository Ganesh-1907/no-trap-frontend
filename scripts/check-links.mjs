#!/usr/bin/env node
// Crawl the site and report broken internal links, missing assets and SEO basics.
// Usage: node scripts/check-links.mjs [baseUrl]   (default http://localhost:8080)
const BASE = (process.argv[2] ?? "http://localhost:8080").replace(/\/$/, "");
const SITE = "https://notrap.co";

const get = async (path) => {
  const res = await fetch(BASE + path, { redirect: "manual" });
  return { status: res.status, type: res.headers.get("content-type") ?? "", body: res.status === 200 ? await res.text() : "" };
};

const problems = [];
const checked = new Set();
const report = (msg) => problems.push(msg);

// 1. Pages come from the sitemap, so the sitemap itself is checked too.
const sm = await get("/sitemap.xml");
if (sm.status !== 200) report("sitemap.xml missing");
const pages = [...sm.body.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(SITE, "") || "/");
const extra = ["/404-check-" + Date.now()];

const queue = new Set(pages);
const pageHtml = new Map();

for (const path of pages) {
  const r = await get(path);
  checked.add(path);
  if (r.status !== 200) {
    report(`PAGE ${path} -> ${r.status}`);
    continue;
  }
  pageHtml.set(path, r.body);
  // SEO basics per page
  const title = r.body.match(/<title>([^<]+)<\/title>/)?.[1];
  if (!title) report(`SEO ${path}: no <title>`);
  if (!/name="description"/.test(r.body)) report(`SEO ${path}: no meta description`);
  const want = SITE + (path === "/" ? "" : path);
  if (!r.body.includes(`rel="canonical" href="${want}"`)) report(`SEO ${path}: canonical is not ${want}`);
  if (!/property="og:image"/.test(r.body)) report(`SEO ${path}: no og:image`);
  if ((r.body.match(/<h1[\s>]/g) ?? []).length !== 1) report(`A11Y ${path}: expected exactly one <h1>`);
  if (!/<main[\s>]/.test(r.body)) report(`A11Y ${path}: no <main> landmark`);
}

// 2. Every internal link and asset referenced by those pages must resolve.
const targets = new Set();
for (const [path, html] of pageHtml) {
  for (const m of html.matchAll(/\b(?:href|src)="([^"#?][^"]*)"/g)) {
    const u = m[1];
    if (/^(https?:|mailto:|tel:|data:)/.test(u)) {
      if (/^https?:/.test(u) && !u.startsWith(SITE) && !/fonts\.(googleapis|gstatic)/.test(u)) targets.add("EXT " + u + " (on " + path + ")");
      continue;
    }
    if (u.startsWith("/")) targets.add(u.split("?")[0]);
  }
  for (const m of html.matchAll(/\ssrc="(\/[^"]+)"/g)) targets.add(m[1]);
}
for (const t of [...targets].filter((t) => !t.startsWith("EXT "))) {
  if (checked.has(t)) continue;
  checked.add(t);
  if (/^\/(@|node_modules|src\/)/.test(t) || t.includes("?")) continue; // dev-server internals
  const r = await get(t);
  if (r.status !== 200) report(`LINK ${t} -> ${r.status}`);
}
for (const t of [...targets].filter((t) => t.startsWith("EXT "))) report("NOTE external link: " + t.slice(4));

// 3. Fixed assets every install needs.
for (const a of ["/robots.txt", "/favicon.ico", "/favicon.svg", "/apple-touch-icon.png", "/manifest.webmanifest", "/og-image.png", "/icon-192.png", "/icon-512.png"]) {
  const r = await get(a);
  if (r.status !== 200) report(`ASSET ${a} -> ${r.status}`);
}
const robots = await get("/robots.txt");
if (!/Sitemap: https:\/\/notrap\.co\/sitemap\.xml/.test(robots.body)) report("robots.txt has no Sitemap line");

// 4. Unknown URLs must return a real 404.
for (const p of extra) {
  const r = await get(p);
  if (r.status !== 404) report(`404 CHECK ${p} -> ${r.status} (expected 404)`);
}

const errors = problems.filter((p) => !p.startsWith("NOTE"));
console.log(`Checked ${pages.length} pages and ${checked.size} URLs against ${BASE}`);
for (const p of problems) console.log(" -", p);
console.log(errors.length ? `\n${errors.length} problem(s) found` : "\nNo broken links or missing basics.");
process.exit(errors.length ? 1 : 0);
