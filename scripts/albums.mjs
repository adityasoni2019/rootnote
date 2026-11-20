// Album articles as a source: "<Album> was influenced by [[X]]"[ref] means the album's artist was influenced by X.
// Same policy as the artist crawl: the sentence must carry a reference; both ends must be musician pages.
// State: data/cache/albums.json (own file, so it can run beside crawl.mjs). build.mjs merges it like crawl claims.
// usage: node scripts/albums.mjs collect            gather album titles from genre album categories (resumable)
//        node scripts/albums.mjs run [maxAlbums]    process album pages
//        node scripts/albums.mjs wd [songs]          add album (or song/single) articles listed on Wikidata, then process
//        node scripts/albums.mjs sample [n]         print n random album claims for review
import fs from "node:fs";
import path from "node:path";
import { influenceCandidates, artistMeta, infobox, stripComments } from "./extract.mjs";
import { cached, CACHE } from "./wiki.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const OUT = path.join(ROOT, "data/cache/albums.json");
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const st = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { cats: {}, titles: [], done: {}, claims: [], artists: {}, notArtist: {} };
const save = () => { const tmp = OUT + ".tmp"; fs.writeFileSync(tmp, JSON.stringify(st)); fs.renameSync(tmp, OUT); };
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function api(params) {
  const u = "https://en.wikipedia.org/w/api.php?" + new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params });
  for (let i = 0; i < 10; i++) {
    const wait = Math.max(0, last + 1000 - Date.now()); if (wait) await sleep(wait); last = Date.now(); // ~60 req/min; with crawl.mjs (~130) stays under the 200/min budget
    try { const r = await fetch(u, { headers: { "User-Agent": UA, "Accept-Encoding": "gzip" } }); if (r.ok) { const j = await r.json(); if (j.error?.code === "maxlag") { await sleep(5000); continue; } return j; } await sleep(Math.max(+(r.headers.get("retry-after") || 0) * 1000, r.status === 429 ? 60000 : 3000 * (i + 1))); }
    catch { await sleep(3000 * (i + 1)); }
  }
  return null;
}
const key = t => t.replace(/[\/\\:*?"<>|]/g, "_").slice(0, 180) + ".json";
// fetch pages (following redirects); artist-ish pages are cached like wiki.mjs does, album pages are not (disk)
async function pages(titles, cacheThem) {
  const out = {}, need = [];
  for (const t of titles) { const c = cached(t); if (c) out[t] = c; else need.push(t); }
  for (let i = 0; i < need.length; i += 40) {
    const batch = need.slice(i, i + 40);
    const j = await api({ action: "query", prop: "revisions|pageprops", rvprop: "content", rvslots: "main", ppprop: "wikibase_item|disambiguation", redirects: "1", titles: batch.join("|") });
    if (!j) continue;
    const map = {}; for (const n of [...(j.query?.normalized || []), ...(j.query?.redirects || [])]) map[n.from] = n.to;
    const res = t => { let x = t, k = 0; while (map[x] && k++ < 5) x = map[x]; return x; };
    const byT = {}; for (const p of j.query?.pages || []) byT[p.title] = p;
    for (const t of batch) {
      const p = byT[res(t)]; if (!p || p.missing || p.invalid) { out[t] = null; continue; }
      const rec = { title: p.title, wikidata: p.pageprops?.wikibase_item || null, disambig: p.pageprops && "disambiguation" in p.pageprops, wikitext: p.revisions?.[0]?.slots?.main?.content || "" };
      if (cacheThem) fs.writeFileSync(path.join(CACHE, key(p.title)), JSON.stringify(rec));
      out[t] = rec;
    }
  }
  return out;
}
// which artist page(s) a link target resolves to; only musician pages count
async function resolveArtists(titles) {
  const want = [...new Set(titles)].filter(t => t && !st.notArtist[t]);
  const ps = await pages(want, true), res = {};
  for (const t of want) {
    const p = ps[t]; if (!p) { st.notArtist[t] = 1; continue; }
    const m = artistMeta(p); if (!m.isArtist) { st.notArtist[t] = 1; continue; }
    res[t] = p.title; if (!st.artists[p.title]) st.artists[p.title] = { ...m, wikidata: p.wikidata };
  }
  return res;
}
const albumArtists = wt => {
  const ib = infobox(stripComments(wt)); if (!ib || !/album|single|ep|song|extended play/.test(ib.type)) return [];
  const raw = (ib.field("artist") || "").replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "");
  const linked = [...raw.matchAll(/\[\[([^\]|#]+)(?:\|[^\]]*)?\]\]/g)].map(m => m[1].trim());
  if (linked.length) return linked.slice(0, 2);
  const plain = raw.replace(/\{\{[^}]*\}\}|'''?|<[^>]+>/g, "").trim();
  return plain && plain.length < 60 && !/various|soundtrack/i.test(plain) ? [plain] : [];
};

async function processTodo(MAX = 1e9) {
  let n = 0; const todo = st.titles.filter(t => !st.done[t]);
  for (let i = 0; i < todo.length && n < MAX; i += 40) {
    const batch = todo.slice(i, i + 40), ps = await pages(batch, false), found = [];
    for (const t of batch) {
      st.done[t] = 1; n++; const p = ps[t]; if (!p || p.disambig) continue;
      const arts = albumArtists(p.wikitext); if (!arts.length) continue;
      const cands = influenceCandidates(p, { album: true }); if (!cands.length) continue;
      found.push({ album: p.title, arts, cands });
    }
    const res = await resolveArtists(found.flatMap(f => [...f.arts, ...f.cands.map(c => c.target)]));
    for (const f of found) {
      const artist = f.arts.map(a => res[a]).find(Boolean); if (!artist) continue;
      for (const c of f.cands) {
        const other = res[c.target]; if (!other || other === artist) continue;
        const from = c.dir === "fwd" ? other : artist, to = c.dir === "fwd" ? artist : other;
        st.claims.push({ from, to, page: f.album, section: c.section, sentence: c.sentence, refs: c.refs, refInferred: c.refInferred, why: c.why, via: "album", ...(c.rel ? { rel: c.rel } : {}) });
      }
    }
    save();
  }
  const d = Object.keys(st.done).length;
  console.log(`${new Date().toTimeString().slice(0, 8)} processed ${d}/${st.titles.length} albums · ${st.claims.length} claims · ${Object.keys(st.artists).length} artists`);
  return n;
}
const [cmd = "run", arg] = process.argv.slice(2);
if (cmd === "collect") {
  // genre album categories, two levels down from "Albums by genre" ("Shoegaze albums" -> "Shoegaze albums by American artists")
  async function members(cat, type) {
    const out = []; let cont = null;
    do { const j = await api({ action: "query", list: "categorymembers", cmtitle: "Category:" + cat, cmtype: type, cmlimit: "500", ...(cont ? { cmcontinue: cont } : {}) }); if (!j) return null; // rate-limited: report failure, don't mark the category done
      out.push(...(j.query?.categorymembers || []).map(m => m.title)); cont = j.continue?.cmcontinue; } while (cont);
    return out;
  }
  const genres = ((await members("Albums by genre", "subcat")) || []).map(t => t.replace(/^Category:/, ""));
  const all = new Set(st.titles);
  for (const g of genres) {
    const subs = [g, ...((await members(g, "subcat")) || []).map(t => t.replace(/^Category:/, "")).filter(t => /albums/i.test(t) && !/songs|singles|compilation|live albums|soundtrack|video albums|remix/i.test(t))];
    for (const c of subs) { if (st.cats[c]) continue; const ms = await members(c, "page"); if (!ms) continue; for (const t of ms) if (!/^(List|Lists|Template|Category)/.test(t)) all.add(t); st.cats[c] = 1; }
    st.titles = [...all]; save(); console.log(g.padEnd(50), "albums so far", all.size);
    await processTodo(); // process each genre's albums as soon as they are collected
  }
  console.log("album titles:", all.size);
} else if (cmd === "wd") {
  // every album / studio album / EP with an English article, from Wikidata (no Wikipedia API cost), most-linked first
  const UAq = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
  const seen = new Set(st.titles), add = [];
  const SETS = arg === "songs" // single, song, musical work/composition: "the song was inspired by [[X]]" works the same way
    ? [["Q134556", 4, 9999], ["Q134556", 1, 3], ["Q7366", 4, 9999], ["Q7366", 2, 3], ["Q7366", 1, 1], ["Q105543609", 1, 9999]]
    : [["Q208569", 12, 9999], ["Q208569", 6, 11], ["Q208569", 3, 5], ["Q208569", 1, 2], ["Q482994", 3, 9999], ["Q482994", 1, 2], ["Q169930", 1, 9999]];
  for (const [cls, min, max] of SETS) {
    const q = `SELECT ?article ?n WHERE { ?item wdt:P31 wd:${cls} ; wikibase:sitelinks ?n . FILTER(?n >= ${min} && ?n <= ${max}) ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }`;
    let rows = [];
    for (let i = 0; i < 3 && !rows.length; i++) { try { const r = await fetch("https://query.wikidata.org/sparql", { method: "POST", headers: { "User-Agent": UAq, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(q) }); if (r.ok) rows = (await r.json()).results.bindings; else { console.log("sparql", r.status); await sleep(20000); } } catch (e) { console.log("sparql", e.message); await sleep(20000); } }
    const batch = rows.map(b => [decodeURIComponent(b.article.value.replace("https://en.wikipedia.org/wiki/", "")).replace(/_/g, " "), +b.n.value]).sort((a, b) => b[1] - a[1]);
    let k = 0; for (const [t] of batch) if (!seen.has(t)) { seen.add(t); add.push(t); k++; }
    console.log(cls, min + "-" + max, rows.length, "rows,", k, "new");
  }
  st.titles = st.titles.concat(add); save(); console.log("album titles:", st.titles.length, "(+" + add.length + ")");
  await processTodo();
} else if (cmd === "run") {
  await processTodo(+(arg || 1e9));
} else if (cmd === "sample") {
  const k = +(arg || 30), cs = [...st.claims].sort(() => Math.random() - 0.5).slice(0, k);
  cs.forEach((c, i) => console.log(`${i} ${c.from} -> ${c.to} | ${c.page} | ${c.why}\n    ${c.sentence.slice(0, 280)}`));
}
