// Wikipedia access with an on-disk cache (data/cache/wikitext). Polite: batched, sequential, generic UA.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
export const CACHE = path.join(ROOT, "data/cache/wikitext");
fs.mkdirSync(CACHE, { recursive: true });
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const API = "https://en.wikipedia.org/w/api.php";

const key = t => t.replace(/[\/\\:*?"<>|]/g, "_").slice(0, 180) + ".json";
export function cached(title) {
  const f = path.join(CACHE, key(title));
  return fs.existsSync(f) ? JSON.parse(fs.readFileSync(f, "utf8")) : null;
}
const aliasFile = path.join(ROOT, "data/cache/aliases.json");
export const aliases = fs.existsSync(aliasFile) ? JSON.parse(fs.readFileSync(aliasFile, "utf8")) : {};
const saveAliases = () => fs.writeFileSync(aliasFile, JSON.stringify(aliases));

let last = 0;
async function call(params, tries = 40) {
  const u = API + "?" + new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params });
  for (let i = 0; i < tries; i++) {
    const wait = Math.max(0, last + 450 - Date.now()); // ~130 req/min: Wikimedia allows 200/min for a compliant User-Agent, shared with albums.mjs if (wait) await new Promise(s => setTimeout(s, wait)); last = Date.now();
    try {
      const r = await fetch(u, { headers: { "User-Agent": UA, "Accept-Encoding": "gzip" } });
      if (r.ok) { const j = await r.json(); if (j.error?.code === "maxlag") { await new Promise(s => setTimeout(s, 5000)); continue; } return j; }
      const ra = +(r.headers.get("retry-after") || 0);
      await new Promise(s => setTimeout(s, Math.max(ra * 1000, r.status === 429 ? 60000 : Math.min(3000 * (i + 1), 60000)))); // rate limits: wait them out rather than crash a long crawl
    } catch { await new Promise(s => setTimeout(s, 3000 * (i + 1))); }
  }
  throw new Error("Wikipedia API failed: " + u.slice(0, 200));
}

/** Resolve titles (following redirects) and return {inputTitle: page|null}. page = {title, wikitext, missing} */
export async function getPages(titles) {
  const out = {}, need = [];
  for (const t of titles) {
    const canon = aliases[t] ?? t;
    const c = canon === null ? { missing: true } : cached(canon);
    if (c) out[t] = c.missing ? null : c; else need.push(t);
  }
  for (let i = 0; i < need.length; i += 40) {
    const batch = need.slice(i, i + 40);
    const j = await call({ action: "query", prop: "revisions|pageprops", rvprop: "content", rvslots: "main", ppprop: "wikibase_item|disambiguation", redirects: "1", titles: batch.join("|") });
    const map = {};
    for (const n of j.query?.normalized || []) map[n.from] = n.to;
    for (const r of j.query?.redirects || []) map[r.from] = r.to;
    const resolve = t => { let x = t, k = 0; while (map[x] && k++ < 5) x = map[x]; return x; };
    const pages = {};
    for (const p of j.query?.pages || []) pages[p.title] = p;
    for (const t of batch) {
      const ct = resolve(t), p = pages[ct];
      if (!p || p.missing || p.invalid) { aliases[t] = null; out[t] = null; continue; }
      const rec = { title: p.title, wikidata: p.pageprops?.wikibase_item || null, disambig: p.pageprops && "disambiguation" in p.pageprops, wikitext: p.revisions?.[0]?.slots?.main?.content || "" };
      fs.writeFileSync(path.join(CACHE, key(p.title)), JSON.stringify(rec));
      aliases[t] = p.title; out[t] = rec;
    }
    saveAliases();
  }
  return out;
}
