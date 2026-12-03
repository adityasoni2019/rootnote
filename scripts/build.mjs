// crawl output (data/cache/crawl.json) -> data/{artists,influences,sources}.json + app/data/ (lazy layout, see lazy.mjs)
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const st = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/crawl.json"), "utf8"));
import { conceptDesc } from "./extract.mjs";
import { writeLazy } from "./lazy.mjs";
import { FAMILIES, canon, familyOf, primaryFamily } from "./genres.mjs";
import { artistAudience, shardAudience, underratedIndex } from "./audience.mjs";
const readCache = f => { const p = path.join(ROOT, "data/cache", f); try { return fs.existsSync(p) ? JSON.parse(fs.readFileSync(p, "utf8")) : null; } catch (e) { console.log(f, "unreadable, skipped"); return null; } };
const PLACES = readCache("places.json")?.byQid || {};   // scripts/places.mjs (Wikidata P740 / P19, coordinates, current country)
const WDGEN = readCache("wdgenres.json")?.byQid || {};
const LISTEN = readCache("listen.json")?.byQid || {};
const AUD = readCache("audience.json"); // scripts/audience.mjs: Spotify followers / YouTube subscribers / Wikidata counts per artist, and the underrated verdict   // scripts/listen.mjs (Wikidata P2850 Apple Music, P1902 Spotify, P2722 Deezer artist IDs)  // scripts/wdgenres.mjs (Wikidata P136), used only when the infobox gave no genres
// album articles (scripts/albums.mjs): same claim shape and the same reference rule as the artist crawl
{ const af = path.join(ROOT, "data/cache/albums.json"); if (fs.existsSync(af)) { try { const al = JSON.parse(fs.readFileSync(af, "utf8")); for (const [t, a] of Object.entries(al.artists || {})) if (!st.artists[t]) st.artists[t] = a; st.claims.push(...(al.claims || [])); } catch (e) { console.log("albums.json unreadable, skipped"); } } }
for (const [t, a] of Object.entries(st.artists)) if (a.isArtist && conceptDesc(a.shortDesc || "")) delete st.artists[t]; // concept pages caught after the fact
// two Wikipedia titles for one Wikidata item (a redirect pair, or a renamed page): keep one node, the title that isn't a redirect
{ const ALIAS0 = readCache("aliases.json") || {}, byQ0 = {}, nClaims = {};
  for (const c of st.claims) { nClaims[c.from] = (nClaims[c.from] || 0) + 1; nClaims[c.to] = (nClaims[c.to] || 0) + 1; }
  for (const [t, a] of Object.entries(st.artists)) if (a.wikidata) (byQ0[a.wikidata] ||= []).push(t);
  const to = {};
  for (const ts of Object.values(byQ0)) if (ts.length > 1) {
    const keep = ts.find(t => Object.values(ALIAS0).includes(t) && !ALIAS0[t]) || ts.find(t => !ALIAS0[t] || ALIAS0[t] === t) && ts.sort((x, y) => (nClaims[y] || 0) - (nClaims[x] || 0))[0] || ts[0];
    for (const t of ts) if (t !== keep) { to[t] = keep; if (st.artists[t].seed) st.artists[keep].seed = true; delete st.artists[t]; }
  }
  for (const c of st.claims) { if (to[c.from]) c.from = to[c.from]; if (to[c.to]) c.to = to[c.to]; }
  if (Object.keys(to).length) console.log("merged duplicate titles:", Object.keys(to).length);
}
const today = new Date().toISOString().slice(0, 10);
const curation = fs.existsSync(path.join(ROOT, "data/curation.json")) ? JSON.parse(fs.readFileSync(path.join(ROOT, "data/curation.json"), "utf8")) : { rejectEdges: [], rejectArtists: [] };
const rejE = new Set(curation.rejectEdges), rejA = new Set(curation.rejectArtists);

const slug = t => t.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
const display = t => t.replace(/\s*\((?:[^)]*\b(?:band|musician|singer|rapper|group|duo|DJ|producer|composer|artist|entertainer|songwriter|American|British|English|French|Canadian|Australian|Japanese|Swedish|German|Irish|Scottish|Welsh|South Korean|Icelandic|Norwegian|music)\b[^)]*)\)$/i, "");

// ---- dedupe claims into edges, sentences into sources
const srcKey = c => c.page + "§" + c.sentence;
const sources = new Map(), edges = new Map();
const TEACHERS = fs.existsSync(path.join(ROOT, "data/cache/teachers-ok")); // teacher links are published only once their extraction has passed an audit
for (const c of st.claims) {
  if (c.rel === "teacher" && !TEACHERS) continue;
  if (c.from === c.to || rejA.has(c.from) || rejA.has(c.to)) continue;
  if (!st.artists[c.from] || !st.artists[c.to]) continue;
  const k = srcKey(c);
  if (!sources.has(k)) {
    const cites = c.refs.map(r => ({ url: r.url || null, title: r.title || null, outlet: r.outlet || null, date: r.date || null, author: r.author || null, archiveUrl: r.archiveUrl || null, note: r.url ? null : r.raw || null }));
    sources.set(k, { id: "src-" + (sources.size + 1).toString(36), type: "reference", outlet: "Wikipedia", title: c.page, section: c.section || null,
      url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(c.page.replace(/ /g, "_")) + (c.section ? "#" + encodeURIComponent(c.section.replace(/ /g, "_")) : ""),
      excerpt: c.sentence, cites, citeAttached: c.refInferred ? "paragraph" : "sentence", tier: "C", accessedOn: today });
  }
  // teachers count as influences (user decision 2026-11-25): one edge per pair; "taught" records that the evidence is a teaching statement
  const s = sources.get(k), base = c.from + "→" + c.to, ek = base;
  if (c.rel === "teacher" && rejE.has(base + "§teacher")) continue;
  if (rejE.has(base) || rejE.has(ek)) continue;
  if (!edges.has(ek)) edges.set(ek, { from: c.from, to: c.to, sourceIds: [] });
  if (c.rel === "teacher") edges.get(ek).taught = true;
  const e = edges.get(ek); if (!e.sourceIds.includes(s.id)) e.sourceIds.push(s.id);
}
// ---- merge Wikidata P737 statements (referenced only). Artists are matched by QID, then by enwiki title.
const wdFile = path.join(ROOT, "data/cache/wikidata.json");
const byQ = {}; for (const [t, a] of Object.entries(st.artists)) if (a.wikidata) byQ[a.wikidata] = t;
let wdEdges = 0;
if (fs.existsSync(wdFile)) {
  const rows = JSON.parse(fs.readFileSync(wdFile, "utf8"));
  const ensure = (q, label, title, desc) => {
    if (byQ[q]) return byQ[q];
    if (title && st.artists[title]) { byQ[q] = title; return title; }
    const key = title || label + " [" + q + "]";
    if (!st.artists[key]) st.artists[key] = { isArtist: true, shortDesc: desc || "", kind: /\b(band|group|duo|trio|quartet|ensemble|orchestra)\b/i.test(desc || "") ? "group" : "person", origin: null, activeFrom: null, genres: [], wikidata: q, noWiki: !title, label };
    byQ[q] = key; return key;
  };
  for (const x of rows) {
    if (x.url && /wikipedia\.org/i.test(x.url)) continue;
    const to = ensure(x.s, x.sLabel, x.sTitle, x.sDesc), from = ensure(x.o, x.oLabel, x.oTitle, x.oDesc);
    if (from === to || rejA.has(from) || rejA.has(to)) continue;
    const ek = from + "→" + to; if (rejE.has(ek)) continue;
    const k = "wd§" + x.s + ">" + x.o + "§" + (x.url || x.work);
    if (!sources.has(k)) {
      let host = null; try { host = x.url ? new URL(x.url).hostname.replace(/^www\./, "") : null; } catch (e) {}
      sources.set(k, { id: "src-" + (sources.size + 1).toString(36), type: "reference", outlet: "Wikidata", title: x.sLabel + " · influenced by · " + x.oLabel, section: null,
        url: "https://www.wikidata.org/wiki/" + x.s + "#P737", excerpt: x.quote ? x.quote : `Wikidata records that ${x.sLabel} was influenced by ${x.oLabel}, with the reference below.`,
        cites: [{ url: x.url || null, title: x.workLabel || null, outlet: host || x.workLabel || null, date: x.retrieved ? "retrieved " + x.retrieved : null, author: null, archiveUrl: null, note: x.url ? null : x.workLabel }],
        citeAttached: "statement", tier: "C", kind: "wikidata", accessedOn: today });
    }
    const sId = sources.get(k).id;
    if (!edges.has(ek)) { edges.set(ek, { from, to, sourceIds: [] }); wdEdges++; }
    const e = edges.get(ek); if (!e.sourceIds.includes(sId)) e.sourceIds.push(sId);
  }
}
// ---- other-language Wikipedias (scripts/xwiki.mjs): the same rule (explicit statement + citation in the sentence); artists matched by QID
const xwStats = {}, ALIAS = readCache("aliases.json") || {};
for (const f of fs.readdirSync(path.join(ROOT, "data/cache")).filter(f => /^xwiki-[a-z]+\.json$/.test(f))) {
  let X; try { X = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache", f), "utf8")); } catch (e) { console.log(f, "unreadable, skipped"); continue; }
  const L = X.lang, S = (xwStats[L] = { edges: 0, artists: 0 });
  const keyOf = q => {
    if (byQ[q]) return byQ[q];
    const a = X.artists[q]; if (!a) return null;
    const en = a.en && (st.artists[a.en] ? a.en : st.artists[ALIAS[a.en]] ? ALIAS[a.en] : null); // the English title may be a redirect
    if (en) { byQ[q] = en; return en; }
    const key = a.label + " [" + q + "]";
    if (!st.artists[key]) { st.artists[key] = { isArtist: true, shortDesc: "", kind: a.kind || "person", origin: a.origin || null, activeFrom: a.activeFrom || null, genres: a.genres || [], wikidata: q, noWiki: true, label: a.label, xwiki: L + ":" + a.title }; S.artists++; }
    else if (!st.artists[key].xwiki) st.artists[key].xwiki = L + ":" + a.title;
    byQ[q] = key; return key;
  };
  for (const c of X.claims) {
    if (c.rel === "teacher" && !TEACHERS) continue;
    const from = keyOf(c.from), to = keyOf(c.to);
    if (!from || !to || from === to || rejA.has(from) || rejA.has(to)) continue;
    const base = from + "→" + to, ek = base;
    if (c.rel === "teacher" && rejE.has(base + "§teacher")) continue;
    if (rejE.has(base) || rejE.has(ek)) continue;
    const k = L + "§" + c.page + "§" + c.sentence;
    if (!sources.has(k)) sources.set(k, { id: "src-" + (sources.size + 1).toString(36), type: "reference", outlet: X.outlet, title: c.page, section: c.section || null,
      url: `https://${L}.wikipedia.org/wiki/` + encodeURIComponent(c.page.replace(/ /g, "_")) + (c.section ? "#" + encodeURIComponent(c.section.replace(/ /g, "_")) : ""),
      excerpt: c.sentence, cites: c.refs.map(r => ({ url: r.url || null, title: r.title || null, outlet: r.outlet || null, date: r.date || null, author: r.author || null, archiveUrl: r.archiveUrl || null, note: r.url ? null : r.raw || null })),
      citeAttached: c.refInferred ? "paragraph" : "sentence", tier: "C", lang: L, accessedOn: today });
    if (!edges.has(ek)) { edges.set(ek, { from, to, sourceIds: [] }); S.edges++; }
    if (c.rel === "teacher") edges.get(ek).taught = true;
    const e = edges.get(ek), sid = sources.get(k).id; if (!e.sourceIds.includes(sid)) e.sourceIds.push(sid);
  }
}
if (Object.keys(xwStats).length) console.log("other-language Wikipedias:", JSON.stringify(xwStats));
// ---- merge open-web research (research.mjs lanes): YouTube transcripts, interviews, articles, podcasts
const webVer = {}; let webEdges = 0, webArtists = 0;
const REV = fs.existsSync(path.join(ROOT, "data/reviews.json")) ? JSON.parse(fs.readFileSync(path.join(ROOT, "data/reviews.json"), "utf8")).verdicts : {};
for (const lane of ["yt", "web"]) {
  const f = path.join(ROOT, `data/cache/research-${lane}.json`); if (!fs.existsSync(f)) continue;
  let R; try { R = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { continue; }
  // new artists found and confirmed as musicians via their Wikipedia page
  for (const n of Object.values(R.newArtists || {})) if (!st.artists[n.title]) { st.artists[n.title] = { isArtist: true, shortDesc: n.desc || "", kind: n.kind, origin: n.origin, activeFrom: n.activeFrom, genres: n.genres || [], wikidata: n.wikidata, viaWeb: true }; webArtists++; }
  const titleOfId = {}; for (const a of JSON.parse(fs.readFileSync(path.join(ROOT, "data/artists.json"), "utf8"))) titleOfId[a.id] = a.wikiTitle || a.name;
  for (const n of Object.values(R.newArtists || {})) titleOfId[n.id] = n.title;
  for (const c of R.claims || []) {
    if (REV[c.from + ">" + c.to + ">" + c.url]?.v !== "ok") continue; // open-web and YouTube claims need an "ok" verdict in data/reviews.json before they can become edges
    const from = titleOfId[c.from], to = titleOfId[c.to]; if (!from || !to || from === to || !st.artists[from] || !st.artists[to]) continue;
    const ek = from + "→" + to; if (rejE.has(ek) || rejA.has(from) || rejA.has(to)) continue;
    const k = "web§" + c.url + "§" + c.excerpt.slice(0, 80);
    if (!sources.has(k)) sources.set(k, { id: "src-" + (sources.size + 1).toString(36), type: c.type, outlet: c.outlet, title: c.title, section: null, url: c.url, excerpt: c.excerpt,
      cites: [{ url: c.url, title: c.title, outlet: c.outlet, date: c.accessedOn ? "accessed " + c.accessedOn : null, author: null, archiveUrl: null, note: null }], citeAttached: "self", tier: c.tier, kind: lane === "yt" ? "yt" : "web", accessedOn: c.accessedOn });
    if (!edges.has(ek)) { edges.set(ek, { from, to, sourceIds: [] }); webEdges++; }
    const e = edges.get(ek), sid = sources.get(k).id; if (!e.sourceIds.includes(sid)) e.sourceIds.push(sid);
    (webVer[ek] ||= []).push([c.excerpt, c.url, c.outlet + (c.type === "video" || c.type === "podcast" ? " · " + c.title : ""), c.tier, c.url]);
  }
}
// ---- hand-researched claims (data/manual.json, resolved by scripts/manual.mjs)
const manF = path.join(ROOT, "data/cache/manual-resolved.json"); let manEdges = 0;
if (fs.existsSync(manF)) {
  const M = JSON.parse(fs.readFileSync(manF, "utf8"));
  for (const [t, m] of Object.entries(M.artists)) if (!st.artists[t]) st.artists[t] = { ...m, viaManual: true };
  for (const c of M.claims) {
    const ek = c.from + "→" + c.to, k = "man§" + c.url + "§" + c.from + ">" + c.to;
    if (!sources.has(k)) sources.set(k, { id: "src-" + (sources.size + 1).toString(36), type: "article", outlet: c.outlet, title: c.title, section: null, url: c.url, excerpt: c.excerpt,
      cites: [{ url: c.url, title: c.title, outlet: c.outlet, date: "accessed " + c.accessedOn, author: null, archiveUrl: null, note: null }], citeAttached: "self", tier: c.tier, kind: "web", accessedOn: c.accessedOn });
    if (!edges.has(ek)) { edges.set(ek, { from: c.from, to: c.to, sourceIds: [] }); manEdges++; }
    const e = edges.get(ek), sid = sources.get(k).id; if (!e.sourceIds.includes(sid)) e.sourceIds.push(sid);
    (webVer[ek] ||= []).push([c.excerpt, c.url, c.outlet, c.tier, c.url]);
  }
}
// ---- artists that appear in at least one edge (plus seeds)
const used = new Set(); for (const e of edges.values()) { used.add(e.from); used.add(e.to); }
// every data/seeds.json entry is a seed, even one added after the last crawl (by English title, or by Wikidata QID for no-English-page nodes)
for (const sd of JSON.parse(fs.readFileSync(path.join(ROOT, "data/seeds.json"), "utf8")).seeds) {
  const t = sd.qid ? Object.keys(st.artists).find(k => st.artists[k].wikidata === sd.qid) : st.artists[sd.wiki || sd.name] ? sd.wiki || sd.name : null;
  if (t) st.artists[t].seed = true; }
Object.entries(st.artists).forEach(([t, a]) => a.seed && used.add(t));
// the app's landing view shows the original seeds only; seeds added later with a "scene" (India, Italy, ...) are crawl roots, not the home ring
const SEEDS = JSON.parse(fs.readFileSync(path.join(ROOT, "data/seeds.json"), "utf8")).seeds;
const HOME = new Set(SEEDS.filter(x => !x.scene).map(x => x.wiki || x.name));
const idOf = {}, taken = new Set();
for (const t of [...used].sort()) { const nm = st.artists[t].noWiki ? st.artists[t].label : display(t); let id = slug(nm); if (taken.has(id)) id = slug(t); let k = 2; while (taken.has(id)) id = slug(t) + "-" + k++; taken.add(id); idOf[t] = id; }
const COUNTRY = { "United States of America": "United States", "People's Republic of China": "China", "Kingdom of the Netherlands": "Netherlands", "Kingdom of Denmark": "Denmark", "Russian Federation": "Russia", "Republic of Ireland": "Ireland", "State of Palestine": "Palestine", "Kingdom of Norway": "Norway", "Republic of the Congo": "Congo", "Democratic Republic of the Congo": "DR Congo", "Czech Republic": "Czechia" };
const artists = [...used].map(t => { const a = st.artists[t], q = a.wikidata, pl = q && PLACES[q];
  const infobox = (a.genres || []).length, genres = infobox ? a.genres : (q && WDGEN[q]) || [];
  return {
  id: idOf[t], name: a.noWiki ? a.label : display(t), wikiTitle: a.noWiki ? (a.xwiki || null) : t, kind: a.kind, description: a.shortDesc || null, origin: a.origin, activeFrom: a.activeFrom, genres,
  ...(!infobox && genres.length ? { genresFrom: "wikidata" } : {}),
  genreFamily: (() => { const f = primaryFamily(genres); return f >= 0 ? FAMILIES[f][0] : null; })(),
  place: pl ? { name: pl.name, lat: +pl.lat.toFixed(3), lon: +pl.lon.toFixed(3), country: COUNTRY[pl.country] || pl.country, countryId: pl.cq, wikidata: pl.p, basis: pl.prec === "country" || pl.p === pl.cq ? "country" : pl.prop === "P740" ? "formed" : "born" } : null,
  ids: { wikidata: a.wikidata || null, ...(() => { const L = q && LISTEN[q]; if (!L) return {}; const o = {}; if (L.am) o.appleMusic = [L.am, ...(L["am+"] || [])]; if (L.sp) o.spotify = L.sp; if (L.dz) o.deezer = L.dz; return o; })() }, isSeed: !!a.seed, research: { status: st.done[t] ? "done" : "leaf", lastResearched: st.done[t] ? today : null },
  ...(() => { const au = AUD && artistAudience(AUD.byQid[q || "name:" + (a.noWiki ? a.label : display(t))], AUD); return au ? { audience: au } : {}; })() }; }) // artists without a Wikidata item are keyed by name
  .sort((a, b) => a.name.localeCompare(b.name));
const verFile = path.join(ROOT, "data/cache/verify.json");
const VER = fs.existsSync(verFile) ? JSON.parse(fs.readFileSync(verFile, "utf8")).hits : {};
const influences = [...edges.values()].map(e => {
  const id = `inf-${idOf[e.from]}--${idOf[e.to]}`;
  // passages found verbatim in the cited articles themselves (scripts/verify.mjs); dedupe by passage
  const seen = new Set(), verified = [...(webVer[e.from + "→" + e.to] || []), ...(VER[id] || []), ...(VER["tch-" + idOf[e.from] + "--" + idOf[e.to]] || [])].filter(v => !seen.has(v[0]) && seen.add(v[0])).slice(0, 4)
    .map(v => ({ excerpt: v[0], url: v[1], outlet: v[2], tier: v[3], citedUrl: v[4] }));
  const tier = verified.length ? verified.map(v => v.tier).sort()[0] : "C";
  return { id, from: idOf[e.from], to: idOf[e.to], rel: "influence", ...(e.taught ? { taught: true } : {}), claimType: tier === "A" ? "self-stated" : tier === "B" ? "press-attributed" : "reference", tier, sourceIds: e.sourceIds, verified, addedOn: today };
});
const usedSrc = new Set(influences.flatMap(e => e.sourceIds));
const srcList = [...sources.values()].filter(s => usedSrc.has(s.id));
fs.writeFileSync(path.join(ROOT, "data/artists.json"), JSON.stringify(artists, null, 1));
fs.writeFileSync(path.join(ROOT, "data/influences.json"), JSON.stringify(influences, null, 1));
fs.writeFileSync(path.join(ROOT, "data/sources.json"), JSON.stringify(srcList, null, 1));

// ---- compact bundle for the app (indexes instead of ids)
const ai = {}; artists.forEach((a, i) => ai[a.id] = i);
const si = {}; srcList.forEach((s, i) => si[s.id] = i);
const bundle = {
  built: today,
  a: artists.map(a => [a.name, a.kind === "group" ? 1 : 0, a.origin || "", a.activeFrom || 0, (a.genres || []).join(", "), a.isSeed && HOME.has(a.wikiTitle) ? 1 : 0, a.description || "", a.wikiTitle || "", a.ids.wikidata || "",
    a.ids.appleMusic || a.ids.spotify ? { ...(a.ids.appleMusic ? { am: a.ids.appleMusic } : {}), ...(a.ids.spotify ? { sp: a.ids.spotify } : {}) } : 0,
    shardAudience(a.audience)]),
  e: influences.map(e => [ai[e.from], ai[e.to], e.sourceIds.map(s => si[s]), e.verified.map(v => [v.excerpt, v.url, v.outlet, v.tier]), e.taught ? 1 : 0]), // [5th] 1 = the evidence includes a teaching statement (still an influence)
  s: srcList.map(s => [s.title, s.section || "", s.excerpt, s.cites.map(c => [c.outlet || "", c.title || "", c.date || "", c.url || "", c.archiveUrl || "", c.author || "", c.note || ""]), s.citeAttached === "paragraph" ? 1 : 0, s.kind === "wikidata" ? "wd" : s.kind === "yt" ? "yt" : s.kind === "web" ? "web" : "wp", s.url, s.verified || null])
};
// ---- lens data (Genres / River / Atlas views): loaded only when one of those views opens
{ const gIdx = new Map(), G = [];
  const aG = artists.map(a => { const ids = []; for (const t of a.genres || []) { const c = canon(t); if (!c) continue; let k = gIdx.get(c);
    if (k == null) { k = G.length; gIdx.set(c, k); G.push({ c, fam: familyOf(c), n: 0, forms: {} }); }
    if (!ids.includes(k)) { ids.push(k); G[k].n++; const f = String(t).replace(/&nbsp;/g, " ").trim(); G[k].forms[f] = (G[k].forms[f] || 0) + 1; } } return ids; });
  const order = G.map((g, k) => k).sort((x, y) => G[y].n - G[x].n), remap = new Array(G.length); order.forEach((k, r) => remap[k] = r);
  const nice = g => { const f = Object.entries(g.forms).sort((x, y) => y[1] - x[1])[0][0]; return f.charAt(0).toUpperCase() + f.slice(1); };
  bundle.genre = { fam: FAMILIES, g: order.map(k => [nice(G[k]), G[k].fam, G[k].n]), a: aG.map(ids => ids.map(k => remap[k])), pf: artists.map(a => a.genreFamily ? FAMILIES.findIndex(f => f[0] === a.genreFamily) : -1),
    wd: artists.map(a => a.genresFrom === "wikidata" ? 1 : 0) };
  if (AUD) { bundle.genre.und = underratedIndex(artists, bundle.genre.pf, FAMILIES, AUD); console.log("underrated:", { family: AUD.family[0], ...bundle.genre.und.n }); }
  const pIdx = new Map(), P = [], cIdx = new Map(), C = [];
  const aP = artists.map(a => { const p = a.place; if (!p) return -1; let c = cIdx.get(p.countryId); if (c == null) { c = C.length; cIdx.set(p.countryId, c); C.push([p.country, p.countryId]); }
    const key = p.basis === "country" ? "c:" + p.countryId : p.wikidata; let k = pIdx.get(key);
    if (k == null) { k = P.length; pIdx.set(key, k); P.push([p.basis === "country" ? p.country : p.name, p.lon, p.lat, c, p.basis === "country" ? 1 : 0, p.wikidata]); } return k; });
  bundle.geo = { c: C, p: P, a: aP, basis: artists.map(a => a.place ? ({ formed: 1, born: 2, country: 3 })[a.place.basis] : 0) }; }
fs.rmSync(path.join(ROOT, "app/data.js"), { force: true }); // retired monolithic bundle
const lazy = writeLazy(bundle, path.join(ROOT, "app/data"));
const deg = {}; influences.forEach(e => { deg[e.from] = (deg[e.from] || 0) + 1; deg[e.to] = (deg[e.to] || 0) + 1; });
console.log({ manualEdgesAdded: manEdges, webEdgesAdded: webEdges, webArtistsAdded: webArtists, wikidataEdgesAdded: wdEdges, artists: artists.length, influences: influences.length, sources: srcList.length, lazy,
  top: Object.entries(deg).sort((a, b) => b[1] - a[1]).slice(0, 12).map(([k, v]) => k + ":" + v).join(" ") });
