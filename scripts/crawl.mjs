// BFS over "influenced by" claims, starting from data/seeds.json. Resumable; all fetches cached.
// usage: node scripts/crawl.mjs [maxDepth=3] [maxPages=1500]
import fs from "node:fs";
import path from "node:path";
import { getPages } from "./wiki.mjs";
import { influenceCandidates, artistMeta } from "./extract.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const MAXD = +(process.argv[2] || 3), MAXP = +(process.argv[3] || 1500), EXPAND_REV = process.argv[4] === "both";
const seeds = JSON.parse(fs.readFileSync(path.join(ROOT, "data/seeds.json"), "utf8")).seeds.filter(s => !s.qid || s.wiki).map(s => s.wiki || s.name); // QID-only seeds have no English page to crawl
const OUT = path.join(ROOT, "data/cache/crawl.json");
const st = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { artists: {}, claims: [], done: {}, depth: {} };
const meta = {}; // title -> meta (artists only)
async function resolve(titles) {
  const pages = await getPages([...new Set(titles)]);
  const res = {};
  for (const t of titles) { const p = pages[t]; if (!p) continue; const m = artistMeta(p); if (!m.isArtist) continue; res[t] = p.title; if (!st.artists[p.title]) st.artists[p.title] = { ...m, wikidata: p.wikidata }; }
  return res;
}
const seedRes = await resolve(seeds);
let frontier = seeds.map(s => seedRes[s]).filter(Boolean);
frontier.forEach(t => { st.depth[t] = 0; st.artists[t].seed = true; });
// optional extra entry points (not seeds): data/cache/extra-seeds.json, e.g. Wikidata artists the graph hasn't reached
const xf = path.join(ROOT, "data/cache/extra-seeds.json");
const xwd = path.join(ROOT, "data/cache/extra-seeds-wd.json"); // Wikidata entry points (wdseeds.mjs), most-linked first
if (process.argv.includes("--extra") && (fs.existsSync(xf) || fs.existsSync(xwd))) { const xs = [...new Set([...(fs.existsSync(xwd) ? JSON.parse(fs.readFileSync(xwd, "utf8")) : []), ...(fs.existsSync(xf) ? JSON.parse(fs.readFileSync(xf, "utf8")) : [])])]; const inF = new Set(frontier); const add = xs.filter(t => !st.done[t] && !inF.has(t)); /* checked as musician pages in the loop: no up-front fetch, 100k+ pages would not fit in memory */ add.forEach(t => { if (st.depth[t] === undefined) st.depth[t] = 0; }); frontier.push(...add); console.log("extra entry points:", add.length); }
console.log("seeds resolved:", frontier.length, "/", seeds.length, seeds.filter(s => !seedRes[s]));
let processed = Object.keys(st.done).length;
for (let d = 0; d <= MAXD && frontier.length; d++) {
  const todo = frontier.filter(t => !st.done[t]);
  const next0 = new Set();
  // resume: pages already processed still contribute their influencers to the next level
  for (const t of frontier.filter(t => st.done[t])) for (const c of st.claims) if (c.from === t && c.to !== t && EXPAND_REV && d + 1 <= MAXD) next0.add(c.to); else if (c.to === t && c.from !== t) { if (st.depth[c.from] === undefined || st.depth[c.from] > d + 1) st.depth[c.from] = d + 1; if (d + 1 <= MAXD && !st.done[c.from]) next0.add(c.from); else if (d + 1 <= MAXD) next0.add(c.from); }
  console.log(`depth ${d}: ${todo.length} pages`);
  const next = new Set(next0);
  for (let i = 0; i < todo.length && processed < MAXP; i += 40) {
    const batch = todo.slice(i, i + 40), pages = await getPages(batch);
    const cands = [];
    for (const t of batch) { const p = pages[t]; st.done[t] = true; processed++; if (!p) continue; if (!st.artists[p.title]) { const m = artistMeta(p); if (!m.isArtist) continue; st.artists[p.title] = { ...m, wikidata: p.wikidata }; } for (const c of influenceCandidates(p)) cands.push({ ...c, page: p.title }); }
    const res = await resolve(cands.map(c => c.target));
    for (const c of cands) {
      const other = res[c.target]; if (!other || other === c.page) continue;
      const from = c.dir === "fwd" ? other : c.page, to = c.dir === "fwd" ? c.page : other;
      st.claims.push({ from, to, page: c.page, section: c.section, sentence: c.sentence, refs: c.refs, refInferred: c.refInferred, why: c.why, ...(c.rel ? { rel: c.rel } : {}) });
      if (c.dir === "fwd" && st.depth[other] === undefined) { st.depth[other] = d + 1; if (d + 1 <= MAXD) next.add(other); }
      if (c.dir === "rev" && st.depth[other] === undefined) { st.depth[other] = d + 1; if (EXPAND_REV && d + 1 <= MAXD) next.add(other); }
    }
    if ((i / 40) % 10 === 9) { fs.writeFileSync(OUT + ".tmp", JSON.stringify(st)); fs.renameSync(OUT + ".tmp", OUT); } // every 10 batches; atomic so build.mjs never reads a half-written file
    process.stdout.write(`  ${Math.min(i + 20, todo.length)}/${todo.length} pages · ${Object.keys(st.artists).length} artists · ${st.claims.length} claims\r`);
  }
  fs.writeFileSync(OUT + ".tmp", JSON.stringify(st)); fs.renameSync(OUT + ".tmp", OUT);
  console.log();
  frontier = [...next];
}
fs.writeFileSync(OUT, JSON.stringify(st));
console.log("done", { artists: Object.keys(st.artists).length, claims: st.claims.length, processed });
