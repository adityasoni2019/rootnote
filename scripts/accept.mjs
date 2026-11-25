// Add hand-reviewed claims to data/manual.json, but only after re-opening each URL and finding the excerpt in the page.
// usage: node scripts/accept.mjs claims.json      (array of {from,to,tier,url,outlet,title,excerpt}; from/to = English Wikipedia titles)
// The excerpt is matched ignoring whitespace, quote style and markdown emphasis; what gets stored is the excerpt as given.
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const MAN = path.join(ROOT, "data/manual.json");
const M = JSON.parse(fs.readFileSync(MAN, "utf8"));
const input = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";
const ent = s => s.replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&rsquo;|&lsquo;/g, "'").replace(/&ldquo;|&rdquo;/g, '"').replace(/&hellip;/g, "…").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&[a-z]+;/g, " ");
const norm = s => ent(s).replace(/\\u0026/g, "&").replace(/\\"/g, '"').replace(/<[^>]+>/g, " ").replace(/[*_#]/g, "").replace(/[‘’`´]/g, "'").replace(/[“”]/g, '"').replace(/["']/g, "").replace(/[–—]/g, "-").replace(/\s+/g, " ").toLowerCase().trim();
const pages = new Map();
async function page(u) {
  if (pages.has(u)) return pages.get(u);
  let h = "";
  for (const x of [u, "https://web.archive.org/web/2026id_/" + u]) { try { const r = await fetch(x, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(20000) }); if (r.ok) { h = await r.text(); if (h.length > 3000) break; } } catch {} }
  const n = norm(h); pages.set(u, n); return n;
}
const today = new Date().toISOString().slice(0, 10);
const have = new Set(M.claims.map(c => [c.from, c.to, c.url].join("|")));
let ok = 0, bad = 0, dup = 0;
for (const c of input) {
  c.url = c.url.replace(/^http:\/\//, "https://");
  if (have.has([c.from, c.to, c.url].join("|"))) { dup++; continue; }
  const p = await page(c.url), e = norm(c.excerpt);
  if (!p || !p.includes(e)) { bad++; console.log("NOT FOUND on page, skipped:", c.from, "→", c.to, "|", c.url, p ? "" : "(page did not open)"); continue; }
  M.claims.push({ from: c.from, to: c.to, tier: c.tier, url: c.url, outlet: c.outlet, title: c.title, excerpt: c.excerpt.replace(/\*+/g, "").replace(/\s+/g, " ").trim(), accessedOn: today });
  have.add([c.from, c.to, c.url].join("|")); ok++;
}
fs.writeFileSync(MAN, JSON.stringify(M, null, 2) + "\n");
console.log({ added: ok, notFound: bad, alreadyThere: dup, totalManual: M.claims.length });
