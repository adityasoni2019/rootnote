// Re-apply the current extract.mjs rules to every page the crawl has processed, from the wikitext cache,
// and replace data/cache/crawl.json claims. Run ONLY while crawl.mjs is not running (they share crawl.json).
// usage: node scripts/reextract.mjs
import fs from "node:fs";
import path from "node:path";
import { influenceCandidates, artistMeta } from "./extract.mjs";
import { getPages, cached, aliases } from "./wiki.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "data/cache/crawl.json");
const st = JSON.parse(fs.readFileSync(OUT, "utf8"));
const before = st.claims.length, claims = [];
const titles = Object.keys(st.done);
let n = 0;
for (let i = 0; i < titles.length; i += 200) {
  const cands = [];
  for (const t of titles.slice(i, i + 200)) {
    const canon = aliases[t] ?? t; if (canon === null) continue;
    const p = cached(canon); if (!p) continue;
    if (!st.artists[p.title]) { const m = artistMeta(p); if (!m.isArtist) continue; st.artists[p.title] = { ...m, wikidata: p.wikidata }; }
    for (const c of influenceCandidates(p)) cands.push({ ...c, page: p.title });
  }
  const pages = await getPages([...new Set(cands.map(c => c.target))]), res = {};
  for (const [t, p] of Object.entries(pages)) { if (!p) continue; const m = artistMeta(p); if (!m.isArtist) continue; res[t] = p.title; if (!st.artists[p.title]) st.artists[p.title] = { ...m, wikidata: p.wikidata }; }
  for (const c of cands) {
    const other = res[c.target]; if (!other || other === c.page) continue;
    const from = c.dir === "fwd" ? other : c.page, to = c.dir === "fwd" ? c.page : other;
    claims.push({ from, to, page: c.page, section: c.section, sentence: c.sentence, refs: c.refs, refInferred: c.refInferred, why: c.why, ...(c.rel ? { rel: c.rel } : {}) });
  }
  n += 200; if (n % 10000 === 0) console.log(n, "/", titles.length, "pages ·", claims.length, "claims");
}
st.claims = claims;
fs.writeFileSync(OUT + ".tmp", JSON.stringify(st)); fs.renameSync(OUT + ".tmp", OUT);
console.log({ pages: titles.length, claimsBefore: before, claimsAfter: claims.length });
