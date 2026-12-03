// Audience size for every artist in a genre family, from Spotify and YouTube (YouTube Music uses the same channels),
// plus the follower counts Wikidata records. Feeds the "Underrated" circle in the Genres view.
//
// Rules (docs/SOURCING_POLICY.md applies: every number keeps the URL it was read from and the date):
//   - Profiles are found through IDs that people have already linked to the artist: Wikidata (P1902 Spotify, P2397 YouTube
//     channel, P11245 YouTube handle), MusicBrainz URL relationships, the Wikipedia article's own external links, and links
//     on the artist's official website. Nothing is matched by searching a name and taking the top hit.
//   - Every profile page we read must carry the artist's name (see sameName). A page with another name is kept in the
//     report as a mismatch and never counted.
//   - Robots: open.spotify.com allows /artist/; www.youtube.com allows /channel/ and /@handle. We never touch the paths
//     they disallow (YouTube /results, /youtubei/, Spotify /embed/).
//
//   node scripts/audience.mjs targets [--family=rock]   who to scan (live data + local data, so either build is covered)
//   node scripts/audience.mjs wd        Wikidata IDs, follower counts (P8687), band memberships
//   node scripts/audience.mjs wt        official links in each Wikipedia article's External links section
//   node scripts/audience.mjs sp        Spotify followers + monthly listeners for every Spotify ID found so far
//   node scripts/audience.mjs yt        YouTube subscribers for every channel found so far
//   node scripts/audience.mjs mb        MusicBrainz links, for artists not already settled by a big number
//   node scripts/audience.mjs site      official websites, for artists still without any profile
//   node scripts/audience.mjs decide    verdicts -> data/cache/audience.json + data/cache/audience/report.csv
// Each stage is resumable and caches every fetch in data/cache/audience/.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { cached } from "./wiki.mjs";
import { FAMILIES } from "./genres.mjs";

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const DIR = path.join(ROOT, "data/cache/audience");
fs.mkdirSync(DIR, { recursive: true });
export const THRESHOLD = 15000; // the user's line (2026-12-03): "less than 15,000 followers or subscribers" on YouTube or Spotify
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const MBUA = "RootnoteResearch/0.2 ( https://rootnote-music.netlify.app ; https://github.com/adityasoni2019/rootnote )";
const args = Object.fromEntries(process.argv.slice(3).map(a => a.replace(/^--/, "").split("=")).map(([k, v]) => [k, v ?? true]));
const stage = process.argv[2];
const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = () => new Date().toISOString().slice(0, 10);

const F = f => path.join(DIR, f);
function load(f, d) { try { return JSON.parse(fs.readFileSync(F(f), "utf8")); } catch { return d; } }
function save(f, o) { fs.writeFileSync(F(f) + ".tmp", JSON.stringify(o)); fs.renameSync(F(f) + ".tmp", F(f)); }

// ---------- names ----------
export function norm(s) {
  return String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&/g, " and ").replace(/\+/g, " and ")
    .replace(/\(.*?\)/g, " ").replace(/['’`".,!?:;*_/\\|-]/g, " ").replace(/^the\s+/, "").replace(/\s+/g, " ").trim();
}
const YT_SUFFIX = /\s*(-\s*topic|official( artist)?( youtube)?( channel)?|vevo|tv|music|channel|band|official site)\s*$/i;
export function sameName(ours, theirs, aliases = []) {
  const t0 = norm(String(theirs || "").replace(/\s+-\s+Topic$/i, ""));
  let t = t0; for (let i = 0; i < 3; i++) t = norm(t.replace(YT_SUFFIX, ""));
  const tc = t.replace(/\s/g, ""), t0c = t0.replace(/\s/g, "");
  const raw = z => String(z || "").toLowerCase().replace(/\s+/g, "").replace(/-topic$/, "");
  for (const o of [ours, ...aliases]) {
    if (!norm(o) && raw(o) && raw(o) === raw(theirs)) return true; // names made only of punctuation, like !!!
    const n = norm(String(o || "").replace(/\s*\((band|musician|singer|rapper|group|duo|american band|english band|british band|[a-z ]*band)\)\s*$/i, ""));
    if (!n) continue;
    const nc = n.replace(/\s/g, "");
    const nt = s => s.replace(/^the/, ""); // "TheSmithsVEVO": no space after "The"
    if (n === t || n === t0 || nc === tc || nc === t0c || nt(nc) === nt(tc)) return true;
  }
  return false;
}

// ---------- fetching ----------
async function get(url, { ua = UA, accept = "text/html", stopAt = null, tries = 6, minGap = 0 } = {}) {
  for (let i = 0; i < tries; i++) {
    let r;
    try { r = await fetch(url, { headers: { "User-Agent": ua, Accept: accept, "Accept-Language": "en-US,en;q=0.9" }, redirect: "follow", signal: AbortSignal.timeout(30000) }); }
    catch (e) { await sleep(3000 * (i + 1)); continue; }
    if (r.status === 429 || r.status >= 500) { const w = Math.max(+(r.headers.get("retry-after") || 0), 5 * (i + 1)); await sleep(w * 1000); continue; }
    if (!r.ok) return { status: r.status, url: r.url, text: "" };
    if (!stopAt) return { status: r.status, url: r.url, text: await r.text() };
    // read until the marker, then stop downloading
    const rd = r.body.getReader(), dec = new TextDecoder(); let text = "";
    for (;;) { const { done, value } = await rd.read(); if (done) break; text += dec.decode(value, { stream: true }); if (stopAt.test(text.slice(-200000))) { try { await rd.cancel(); } catch {} break; } }
    return { status: r.status, url: r.url, text };
  }
  return { status: 0, url, text: "", error: "failed after retries" };
}
async function sparql(q) {
  for (let i = 0; i < 8; i++) {
    let r;
    try { r = await fetch("https://query.wikidata.org/sparql", { method: "POST", headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(q), signal: AbortSignal.timeout(90000) }); }
    catch (e) { await sleep(10000 * (i + 1)); continue; }
    if (r.ok) return (await r.json()).results.bindings;
    await sleep(Math.max(+(r.headers.get("retry-after") || 0), 10 * (i + 1)) * 1000);
  }
  throw new Error("SPARQL failed repeatedly");
}
// run fn over items with a fixed pace (ms between starts) and limited parallelism
async function paced(items, gap, par, fn, label) {
  let k = 0, done = 0; const t0 = Date.now();
  async function worker() { for (;;) { const i = k++; if (i >= items.length) return; await fn(items[i], i); done++;
    if (done % 100 === 0) console.log(`${label}: ${done}/${items.length} (${((Date.now() - t0) / 60000).toFixed(1)} min)`); await sleep(gap); } }
  await Promise.all(Array.from({ length: par }, worker));
}

// ---------- IDs found in text (URLs) ----------
export function idsInText(t) {
  const sp = new Set(), yt = new Set();
  for (const m of t.matchAll(/open\.spotify\.com\/(?:intl-[a-z]{2}\/)?artist\/([0-9A-Za-z]{22})/g)) sp.add(m[1]);
  for (const m of t.matchAll(/spotify:artist:([0-9A-Za-z]{22})/g)) sp.add(m[1]);
  for (const m of t.matchAll(/(?:www\.|m\.|music\.)?youtube\.com\/channel\/(UC[\w-]{22})/g)) yt.add("channel/" + m[1]);
  for (const m of t.matchAll(/(?:www\.|m\.)?youtube\.com\/(@[\w.\-]{3,30})(?=[\/?"'\s<|\]#]|$)/g)) yt.add(m[1]);
  for (const m of t.matchAll(/(?:www\.|m\.)?youtube\.com\/(user|c)\/([\w.\-]{2,60})(?=[\/?"'\s<|\]#]|$)/g)) yt.add(m[1] + "/" + m[2]);
  return { sp: [...sp], yt: [...yt] };
}

// ---------- page parsers ----------
const num = s => +String(s).replace(/[^\d]/g, "");
export function parseCount(s) { // "2.82K" -> 2820, "1.2M" -> 1200000, "834" -> 834
  const m = String(s).trim().replace(/,/g, "").match(/^([\d.]+)\s*([KMB])?$/i); if (!m) return null;
  return Math.round(+m[1] * ({ K: 1e3, M: 1e6, B: 1e9 }[(m[2] || "").toUpperCase()] || 1));
}
export function parseSpotify(h) {
  const name = (h.match(/<meta property="og:title" content="([^"]*)"/) || [])[1];
  const fol = (h.match(/>([\d,]+)<\/p><p[^>]*>Followers?<\/p>/) || [])[1];
  const ml = (h.match(/data-testid="monthly-listeners-label">([\d,]+) monthly listeners?/) || h.match(/Artist · ([\d.,]+[KMB]?) monthly listeners?/) || [])[1];
  const isArtist = /<meta property="og:type" content="profile"/.test(h) || /og:description" content="Artist/.test(h);
  return { name: name ? decode(name) : null, followers: fol != null ? num(fol) : null, monthly: ml != null ? (/[KMB]$/.test(ml) ? parseCount(ml) : num(ml)) : null, isArtist };
}
// A channel page also lists the channels it features, each with its own subscriber count, often BEFORE the channel's own.
// So read only the page header: its metadata rows are "@handle", then "N subscribers · M videos" (2024 layout), or the
// older c4TabbedHeaderRenderer's subscriberCountText. No header count = hidden (or not shown) = null, never a neighbour's.
export const YT_PARSER = 3;
// the JSON array that starts at h[i] === "[", up to its matching "]" (strings and escapes respected)
function jsonArrayAt(h, i) {
  let d = 0, str = false;
  for (let j = i; j < Math.min(h.length, i + 20000); j++) { const c = h[j];
    if (str) { if (c === "\\") j++; else if (c === '"') str = false; continue; }
    if (c === '"') str = true; else if (c === "[" || c === "{") d++; else if (c === "]" || c === "}") { d--; if (d === 0) return h.slice(i, j + 1); } }
  return "";
}
export function parseYouTube(h) {
  const title = (h.match(/<meta property="og:title" content="([^"]*)"/) || [])[1];
  const canon = (h.match(/<link rel="canonical" href="https:\/\/www\.youtube\.com\/channel\/(UC[\w-]{22})"/) || h.match(/"externalId":"(UC[\w-]{22})"/) || [])[1];
  let sub = null, handle = null, header = false;
  // the page header object itself ("pageHeaderViewModel":{ ... }), then the first metadata block inside it. Other blocks of the same
  // kind (video cards, shelves) can also start with the channel's @handle, so anything outside the header is never read.
  for (const ph of h.matchAll(/"pageHeaderViewModel":\{/g)) {
    const KEY = '"contentMetadataViewModel":{"metadataRows":', c = h.indexOf(KEY, ph.index);
    if (c < 0 || c - ph.index > 15000) continue;
    const seg = jsonArrayAt(h, c + KEY.length), first = seg.match(/"content":"([^"]*)"/); // exactly this header's rows
    if (!first) continue;
    header = true; handle = first[1][0] === "@" ? first[1] : null;
    const sm = seg.match(/"content":"([\d.,]+[KMB]?) subscribers?"/);
    if (sm) sub = sm[1];
    break;
  }
  if (!header) { const i = h.indexOf('"c4TabbedHeaderRenderer"'); if (i >= 0) { header = true;
    const sm = h.slice(i, i + 30000).match(/"subscriberCountText":\{"accessibility":\{"accessibilityData":\{"label":"[^"]*"\}\},"simpleText":"([\d.,]+[KMB]?) subscribers?"/); if (sm) sub = sm[1]; } }
  return { title: title ? decode(title) : null, channel: own(canon) || null, handle: own(handle), header, subs: sub != null ? parseCount(sub) : null, subsText: own(sub) || null, pv: YT_PARSER };
}
// V8 keeps a whole downloaded page alive while any substring of it is referenced: copy what we keep into a fresh string
const own = s => s == null ? s : JSON.parse(JSON.stringify(String(s)));
function decode(s) { return own(s).replace(/&amp;/g, "&").replace(/&#39;|&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&lt;/g, "<").replace(/&gt;/g, ">"); }

// ---------- targets ----------
// --family=rock | punk,metal | all   (--skip=rock leaves a family out, e.g. one that is frozen)
function familyIdxs() {
  const toks = String(args.family || "rock") === "all" ? FAMILIES.map(f => f[1]) : String(args.family || "rock").split(","), skip = new Set(String(args.skip || "").split(",").filter(Boolean));
  return toks.filter(t => !skip.has(t)).map(t => { const i = FAMILIES.findIndex(f => f[1] === t); if (i < 0) throw new Error("unknown family " + t); return i; });
}
function membersOf(genre, artists, fis) { const out = []; for (let i = 0; i < artists.length; i++) if (fis.has(genre.pf[i])) out.push([artists[i], genre.pf[i]]); return out; }
function stageTargets() {
  const fis = new Set(familyIdxs()), T = {};
  // an artist keeps the family it has in the first dataset that lists it (local, then live)
  const add = ([a, fi], src) => { const q = a.ids?.wikidata || "name:" + a.name; const t = (T[q] ||= { q, name: a.name, kind: a.kind, desc: a.description || null, origin: a.origin || null, from: a.activeFrom || null, wikiTitle: a.wikiTitle || null, fam: FAMILIES[fi][1], in: [] }); t.in.push(src); };
  const local = [JSON.parse(fs.readFileSync(path.join(ROOT, "app/data/genre.json"), "utf8")), JSON.parse(fs.readFileSync(path.join(ROOT, "data/artists.json"), "utf8"))];
  membersOf(...local, fis).forEach(x => add(x, "local"));
  try {
    const git = f => JSON.parse(execFileSync("git", ["-C", ROOT, "show", "HEAD:" + f], { maxBuffer: 1 << 30 }).toString());
    membersOf(git("app/data/genre.json"), git("data/artists.json"), fis).forEach(x => add(x, "live"));
  } catch (e) { console.log("couldn't read the committed data:", e.message); }
  save("targets.json", { families: [...fis].map(i => FAMILIES[i][1]), at: today(), t: Object.values(T) });
  const v = Object.values(T), by = {}; for (const t of v) by[t.fam] = (by[t.fam] || 0) + 1;
  console.log({ targets: v.length, byFamily: by, local: v.filter(t => t.in.includes("local")).length, live: v.filter(t => t.in.includes("live")).length, noQid: v.filter(t => t.q.startsWith("name:")).length });
}

// ---------- Wikidata ----------
const PLATFORM = { P6552: "x", P2002: "x", P2397: "youtube", P11245: "youtube", P2003: "instagram", P4003: "facebook", P7085: "tiktok", P4033: "mastodon", P1902: "spotify", P3040: "soundcloud", P11892: "threads", P12361: "bluesky", P553: "other" };
async function wdFacts(qs, W) {
  for (let i = 0; i < qs.length; i += 200) {
    const B = qs.slice(i, i + 200), V = B.map(q => "wd:" + q).join(" ");
    const r1 = await sparql(`SELECT ?a ?p ?v WHERE { VALUES ?a { ${V} } VALUES ?p { wdt:P1902 wdt:P2397 wdt:P11245 wdt:P434 wdt:P856 wdt:P463 wdt:P31 } ?a ?p ?v . }`);
    const r2 = await sparql(`SELECT ?a ?band WHERE { VALUES ?a { ${V} } ?band wdt:P527 ?a . }`);
    const r5 = await sparql(`SELECT ?a ?m WHERE { VALUES ?a { ${V} } { ?a wdt:P527 ?m } UNION { ?m wdt:P463 ?a } ?m wdt:P31 wd:Q5 . }`);
    const r4 = await sparql(`SELECT ?a ?l WHERE { VALUES ?a { ${V} } { ?a rdfs:label ?l } UNION { ?a skos:altLabel ?l } }`);
    const r3 = await sparql(`SELECT ?a ?s ?n ?date ?qp ?qv WHERE { VALUES ?a { ${V} } ?a p:P8687 ?s . ?s ps:P8687 ?n ; wikibase:rank ?rk . FILTER(?rk != wikibase:DeprecatedRank)
      OPTIONAL { ?s pq:P585 ?date } OPTIONAL { ?s ?qp ?qv . FILTER(STRSTARTS(STR(?qp), "http://www.wikidata.org/prop/qualifier/P")) FILTER(?qp != pq:P585) } }`);
    for (const q of B) W[q] = { sp: [], yt: [], mb: [], site: [], memberOf: [], members: [], isa: [], counts: [], names: [] };
    const id = u => u.split("/").pop();
    for (const b of r1) { const o = W[id(b.a.value)], p = id(b.p.value), v = b.v.value;
      if (p === "P1902" && /^[0-9A-Za-z]{22}$/.test(v)) o.sp.push(v); else if (p === "P2397" && /^UC[\w-]{22}$/.test(v)) o.yt.push("channel/" + v);
      else if (p === "P11245") o.yt.push("@" + v.replace(/^@/, "")); else if (p === "P434") o.mb.push(v); else if (p === "P856") o.site.push(v);
      else if (p === "P463") o.memberOf.push(id(v)); else if (p === "P31") o.isa.push(id(v)); }
    for (const b of r4) { const o = W[id(b.a.value)]; if (o.names.length < 60) o.names.push(b.l.value); }
    for (const b of r5) W[id(b.a.value)].members.push(id(b.m.value));
    for (const b of r2) { const o = W[id(b.a.value)]; const band = id(b.band.value); if (!o.memberOf.includes(band)) o.memberOf.push(band); }
    const st = new Map();
    for (const b of r3) { const k = b.s.value; let c = st.get(k); if (!c) st.set(k, c = { a: id(b.a.value), n: +b.n.value, date: b.date?.value?.slice(0, 10) || null, platform: null });
      if (b.qp) { const qp = id(b.qp.value); if (PLATFORM[qp] && !c.platform) c.platform = PLATFORM[qp]; } }
    for (const c of st.values()) W[c.a].counts.push({ n: c.n, date: c.date, platform: c.platform || "unspecified" });
    for (const q of B) { const o = W[q]; for (const k of ["sp", "yt", "mb", "site", "memberOf", "members", "isa", "names"]) o[k] = [...new Set(o[k] || [])]; }
    process.stdout.write(`\rwikidata ${Math.min(i + 200, qs.length)}/${qs.length}`); await sleep(300);
  }
  console.log();
}
async function stageWd() {
  const { t } = load("targets.json"); const W = load("wd.json", {});
  const qs = t.map(x => x.q).filter(q => /^Q\d+$/.test(q) && !W[q]);
  await wdFacts(qs, W); save("wd.json", W);
  // band context: groups the target persons belong to (only music artists: they must have a MusicBrainz or Spotify ID)
  const tq = new Set(t.map(x => x.q)), ctx = new Set();
  // context entities: the bands target persons play in, and the people in target groups (the verdict looks at both)
  for (const x of t) for (const b of [...(W[x.q]?.memberOf || []), ...(W[x.q]?.members || [])]) if (!tq.has(b)) ctx.add(b);
  // older caches were written before members were collected
  const stale = t.filter(x => W[x.q] && !W[x.q].members).map(x => x.q);
  if (stale.length) { console.log("refreshing", stale.length, "items for member lists"); await wdFacts(stale, W); save("wd.json", W);
    for (const x of t) for (const b of W[x.q]?.members || []) if (!tq.has(b)) ctx.add(b); }
  const todo = [...ctx].filter(q => !W[q]); console.log("band/member context:", ctx.size, "to fetch:", todo.length);
  await wdFacts(todo, W); save("wd.json", W);
  const v = t.map(x => W[x.q]).filter(Boolean);
  console.log({ withWikidata: v.length, spotify: v.filter(o => o.sp.length).length, youtube: v.filter(o => o.yt.length).length, mbid: v.filter(o => o.mb.length).length, counts: v.filter(o => o.counts.length).length, memberOf: v.filter(o => o.memberOf.length).length });
}

// ---------- Wikipedia external links ----------
function stageWt() {
  const { t } = load("targets.json"); const WT = {};
  for (const x of t) { if (!x.wikiTitle || /^[a-z]{2}:/.test(x.wikiTitle)) continue; const c = cached(x.wikiTitle); if (!c?.wikitext) continue;
    const w = c.wikitext, m = w.match(/==\s*External links?\s*==([\s\S]*?)(?:\n==[^=]|$)/i); if (!m) continue;
    const sec = m[1].replace(/<ref[\s\S]*?<\/ref>|<ref[^>]*\/>/g, "");
    const ids = idsInText(sec);
    for (const mm of sec.matchAll(/\{\{\s*YouTube\s*\|([^}]*)\}\}/gi)) { const p = Object.fromEntries(mm[1].split("|").map(s => s.split("=").map(z => z.trim())).filter(a => a.length === 2));
      if (/^UC[\w-]{22}$/.test(p.channel || "")) ids.yt.push("channel/" + p.channel); if (p.user) ids.yt.push("user/" + p.user); if (p.c) ids.yt.push("c/" + p.c); if (p.handle) ids.yt.push("@" + p.handle.replace(/^@/, "")); }
    for (const mm of sec.matchAll(/\{\{\s*Spotify\s*\|\s*([0-9A-Za-z]{22})/gi)) ids.sp.push(mm[1]);
    if (ids.sp.length || ids.yt.length) WT[x.q] = { sp: [...new Set(ids.sp)], yt: [...new Set(ids.yt)], url: "https://en.wikipedia.org/wiki/" + encodeURIComponent(x.wikiTitle.replace(/ /g, "_")) };
  }
  save("wt.json", WT); const v = Object.values(WT);
  console.log({ articlesWithLinks: v.length, spotify: v.filter(o => o.sp.length).length, youtube: v.filter(o => o.yt.length).length });
}

// ---------- every candidate profile, with where the link came from ----------
function profiles(q, W, WT, MB, SITE) {
  const sp = new Map(), yt = new Map(); const add = (m, k, src) => { if (!m.has(k)) m.set(k, new Set()); m.get(k).add(src); };
  const w = W[q]; if (w) { w.sp.forEach(s => add(sp, s, "wikidata")); w.yt.forEach(y => add(yt, y, "wikidata")); }
  const t = WT[q]; if (t) { t.sp.forEach(s => add(sp, s, "wikipedia")); t.yt.forEach(y => add(yt, y, "wikipedia")); }
  const m = MB[q]; if (m?.links) { m.links.sp.forEach(s => add(sp, s, "musicbrainz")); m.links.yt.forEach(y => add(yt, y, "musicbrainz")); }
  const s = SITE[q]; if (s?.links) { s.links.sp.forEach(x => add(sp, x, "website")); s.links.yt.forEach(y => add(yt, y, "website")); }
  return { sp, yt };
}

// ---------- Spotify ----------
async function stageSp() {
  const { t } = load("targets.json"); const W = load("wd.json", {}), WT = load("wt.json", {}), MB = load("mb.json", {}), SITE = load("site.json", {}); const SP = load("sp.json", {});
  const want = new Set();
  for (const x of t) for (const id of profiles(x.q, W, WT, MB, SITE).sp.keys()) want.add(id);
  for (const x of t) for (const b of related(x, W)) for (const id of W[b]?.sp || []) want.add(id); // bands of members, members of bands
  const todo = [...want].filter(id => !SP[id] || SP[id].status !== 200 && SP[id].status !== 404 && (SP[id].tries || 0) < 4);
  console.log("spotify ids:", want.size, "to fetch:", todo.length);
  let n = 0;
  await paced(todo, 700, +args.par || 2, async id => {
    const url = "https://open.spotify.com/artist/" + id;
    const r = await get(url, { stopAt: />Followers?<\/p>/ });
    const p = r.status === 200 ? parseSpotify(r.text) : {};
    SP[id] = { status: r.status, url, at: today(), tries: (SP[id]?.tries || 0) + 1, ...p };
    if (++n % 50 === 0) save("sp.json", SP);
  }, "spotify");
  save("sp.json", SP);
  const v = Object.values(SP); console.log({ fetched: v.length, ok: v.filter(s => s.status === 200).length, withFollowers: v.filter(s => s.followers != null).length, notFound: v.filter(s => s.status === 404).length, failed: v.filter(s => s.status !== 200 && s.status !== 404).length });
}

// ---------- YouTube ----------
async function stageYt() {
  const { t } = load("targets.json"); const W = load("wd.json", {}), WT = load("wt.json", {}), MB = load("mb.json", {}), SITE = load("site.json", {}); const YT = load("yt.json", {});
  const want = new Set();
  for (const x of t) for (const k of profiles(x.q, W, WT, MB, SITE).yt.keys()) want.add(k);
  for (const x of t) for (const b of related(x, W)) for (const k of W[b]?.yt || []) want.add(k);
  // YouTube sometimes serves a channel header without the count (seen 2026-12-03: 7 of 8 sampled "hidden" pages showed it on the next read).
  // So a count is "hidden" only after 3 reads without one; any read with a number wins.
  const needs = k => { const y = YT[k]; if (!y) return true;
    if (y.status === 200 && y.pv !== YT_PARSER) return true;
    if ((y.status !== 200 && y.status !== 404 || y.header === false) && (y.tries || 0) < 4) return true;
    return y.status === 200 && y.header && y.subs == null && (y.hiddenReads || 1) < 3; };
  const todo = [...want].filter(needs);
  console.log("youtube channels:", want.size, "to fetch:", todo.length);
  let n = 0;
  await paced(todo, 900, +args.par || 2, async k => {
    const url = "https://www.youtube.com/" + k;
    const r = await get(url); // the whole page: the header count can come after featured channels' counts
    const p = r.status === 200 ? parseYouTube(r.text) : {};
    const prev = YT[k], noCount = r.status === 200 && p.header && p.subs == null;
    YT[k] = { status: r.status, url, at: today(), tries: (prev?.tries || 0) + 1, ...p, topic: / - Topic$/.test(p.title || ""),
      ...(noCount ? { hiddenReads: (prev?.status === 200 && prev.pv === YT_PARSER && prev.subs == null ? prev.hiddenReads || 1 : 0) + 1 } : {}) };
    if (++n % 50 === 0) save("yt.json", YT);
  }, "youtube");
  save("yt.json", YT);
  const v = Object.values(YT); console.log({ fetched: v.length, ok: v.filter(s => s.status === 200).length, withSubs: v.filter(s => s.subs != null).length, topic: v.filter(s => s.topic).length, notFound: v.filter(s => s.status === 404).length });
}

// ---------- MusicBrainz ----------
const MB_TYPES = new Set(["free streaming", "streaming", "youtube", "youtube music", "official homepage", "social network", "video channel"]);
function mbLinks(rels) {
  const urls = (rels || []).filter(r => r["target-type"] === "url" && MB_TYPES.has(r.type) && !r.ended).map(r => r.url?.resource || "");
  const ids = idsInText(urls.join("\n"));
  return { sp: ids.sp, yt: ids.yt, home: urls.filter((u, i) => (rels.find(r => r.url?.resource === u) || {}).type === "official homepage") };
}
async function stageMb() {
  const { t } = load("targets.json"); const W = load("wd.json", {}), MB = load("mb.json", {});
  const settled = settledSet(t);
  const WT = load("wt.json", {});
  // --noids: only artists with no Spotify/YouTube link at all yet (safe to run while the count fetchers are still going)
  const cur = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/audience.json"), "utf8")).byQid; } catch { return {}; } })();
  const noLinks = x => { const p = profiles(x.q, W, WT, {}, {}); return !p.sp.size && !p.yt.size; };
  const prio = x => cur[x.q]?.v === "underrated" ? 0 : noLinks(x) ? 1 : 2;
  // --only=underrated: just the artists that look underrated right now (the check that keeps big names out of the circle)
  const todo = t.filter(x => !settled.has(x.q) && !(MB[x.q]?.done) && (!args.noids || noLinks(x)) && (args.only !== "underrated" || prio(x) === 0)).sort((a, b) => prio(a) - prio(b));
  console.log("order: underrated now", todo.filter(x => prio(x) === 0).length, "· no links", todo.filter(x => prio(x) === 1).length, "· the rest", todo.filter(x => prio(x) === 2).length);
  console.log("musicbrainz: targets", t.length, "settled already by a big number:", settled.size, "to look up:", todo.length);
  let n = 0;
  // MusicBrainz asks for at most one request a second: a 350 ms gap on top of each ~1 s request keeps us well under it
  await paced(todo, 350, 1, async x => {
    const mbids = W[x.q]?.mb || [];
    const o = { done: true, at: today(), mbids: [], links: { sp: [], yt: [], home: [] } };
    if (mbids.length) {
      for (const id of mbids.slice(0, 3)) {
        const r = await get(`https://musicbrainz.org/ws/2/artist/${id}?inc=url-rels+aliases&fmt=json`, { ua: MBUA, accept: "application/json" });
        if (r.status !== 200) { o.done = r.status === 404; o.err = r.status; continue; }
        const j = JSON.parse(r.text), L = mbLinks(j.relations);
        o.mbids.push({ id, name: j.name, url: "https://musicbrainz.org/artist/" + id });
        o.links.sp.push(...L.sp); o.links.yt.push(...L.yt); o.links.home.push(...L.home);
        if (mbids.length > 1) await sleep(700);
      }
    } else {
      // no MusicBrainz ID on Wikidata: search by name, and accept only an entry that links back to this very Wikidata item
      const q = `artist:"${x.name.replace(/\s*\([^)]*\)\s*$/, "").replace(/["\\]/g, "")}"`;
      const r = await get(`https://musicbrainz.org/ws/2/artist?query=${encodeURIComponent(q)}&limit=5&fmt=json`, { ua: MBUA, accept: "application/json" });
      if (r.status === 200) {
        const cands = (JSON.parse(r.text).artists || []).filter(a => sameName(x.name, a.name, (a.aliases || []).map(z => z.name)) && (a.score || 0) >= 90).slice(0, 2);
        o.search = { q, candidates: cands.map(a => a.id) };
        for (const a of cands) {
          await sleep(700);
          const r2 = await get(`https://musicbrainz.org/ws/2/artist/${a.id}?inc=url-rels&fmt=json`, { ua: MBUA, accept: "application/json" });
          if (r2.status !== 200) continue; const j = JSON.parse(r2.text);
          const wd = (j.relations || []).filter(z => z.type === "wikidata").map(z => (z.url?.resource || "").split("/").pop());
          const wpTitle = x.wikiTitle ? "en.wikipedia.org/wiki/" + x.wikiTitle.replace(/ /g, "_") : null;
          const wp = (j.relations || []).some(z => z.type === "wikipedia" && wpTitle && decodeURIComponent(z.url?.resource || "").endsWith(wpTitle));
          if (wd.includes(x.q) || wp) { const L = mbLinks(j.relations); o.mbids.push({ id: a.id, name: j.name, url: "https://musicbrainz.org/artist/" + a.id, via: "name search, links back to this artist" });
            o.links.sp.push(...L.sp); o.links.yt.push(...L.yt); o.links.home.push(...L.home); break; }
        }
      } else o.done = false;
    }
    for (const k of ["sp", "yt", "home"]) o.links[k] = [...new Set(o.links[k])];
    MB[x.q] = o; if (++n % 25 === 0) save("mb.json", MB);
  }, "musicbrainz");
  save("mb.json", MB);
  const v = Object.values(MB); console.log({ looked: v.length, spotify: v.filter(o => o.links.sp.length).length, youtube: v.filter(o => o.links.yt.length).length, homepage: v.filter(o => o.links.home.length).length });
}

// ---------- official websites ----------
async function stageSite() {
  const { t } = load("targets.json"); const W = load("wd.json", {}), WT = load("wt.json", {}), MB = load("mb.json", {}); const SITE = load("site.json", {});
  const settled = settledSet(t);
  const todo = t.filter(x => { if (settled.has(x.q) || SITE[x.q]?.done) return false; const p = profiles(x.q, W, WT, MB, {}); return !p.sp.size && !p.yt.size && ((W[x.q]?.site || []).length || (MB[x.q]?.links?.home || []).length); });
  console.log("official websites to read:", todo.length);
  await paced(todo, 300, 4, async x => {
    const urls = [...new Set([...(W[x.q]?.site || []), ...(MB[x.q]?.links?.home || [])])].filter(u => /^https?:\/\//.test(u)).slice(0, 2);
    const o = { done: true, at: today(), read: [], links: { sp: [], yt: [] } };
    for (const u of urls) { const r = await get(u, { tries: 2 }); o.read.push({ url: u, status: r.status });
      if (r.status === 200) { const ids = idsInText(r.text); if (ids.sp.length <= 2) o.links.sp.push(...ids.sp); if (ids.yt.length <= 3) o.links.yt.push(...ids.yt); } }
    SITE[x.q] = o;
  }, "websites");
  save("site.json", SITE); const v = Object.values(SITE);
  console.log({ read: v.length, spotify: v.filter(o => o.links.sp.length).length, youtube: v.filter(o => o.links.yt.length).length });
}

// ---------- verdicts ----------
// Underrated is about performing artists. A person whose description names no performing role ("British record producer",
// "music executive") sits on the map because they influenced people, but "hardly anyone follows them" would mislead.
// Groups always perform; a person with no description is kept.
const PERFORMS = /musician|singer|vocalist|guitar|bass|drum|percussion|keyboard|pian|organ|rapper|songwriter|composer|instrumentalist|violin|viol|cell(o|ist)|sax|trumpet|trombon|horn|flaut|flute|clarinet|oboe|bassoon|harmonica|banjo|mandolin|fiddl|harp|lute|accordion|sitar|tabla|oud|kora|griot|shamisen|koto|frontm[ae]n|frontwoman|band|\bdj\b|\bmc\b|artist|performer|entertainer|crooner|duo|trio|quartet|project|act\b|rock|punk|folk|blues|jazz|poet|conductor|orchestra|ensemble|choir|chorus|soprano|mezzo|alto|contralto|tenor|baritone|countertenor|opera|cantor|qawwal|yodel|beatbox|turntabl/i;
// in hip hop and electronic music the producer is the artist ("American hip hop producer", "electronic music producer")
export const performer = x => x.kind === "group" || !x.desc || PERFORMS.test(x.desc) || (["hip", "elec"].includes(x.fam) && /producer|beatmaker/i.test(x.desc));
// What one entity (artist or band) measures on each platform. Only pages that carry the entity's name count.
function measure(q, name, W, WT, MB, SITE, SP, YT) {
  const aliases = [...(W[q]?.names || []), ...((MB[q]?.mbids || []).map(z => z.name))];
  const P = profiles(q, W, WT, MB, SITE), m = { spotify: [], youtube: [], wikidata: [], mismatch: [], tried: [], unread: 0 };
  // unread: a linked profile whose number we don't have (not fetched yet, failed, or hidden). While any is unread, nobody is called underrated.
  for (const [id, src] of P.sp) { const s = SP[id]; if (!s) { m.tried.push("spotify:" + id + " (not fetched)"); m.unread++; continue; }
    if (s.status !== 200 || s.followers == null) { const gone = s.status === 404; m.tried.push(`spotify:${id} (${gone ? "page gone" : "no count"})`); if (!gone) m.unread++; continue; }
    if (!sameName(name, s.name, aliases)) { m.mismatch.push({ p: "spotify", id, name: s.name, url: s.url, n: s.followers }); continue; }
    // found in review (2026-12-03): pages with no monthly listeners and a handful of followers are empty or duplicate pages
    // (Ebony Bones 24/0, Brave Combo 50/0) while the real profile isn't linked. They measure nothing.
    if (s.monthly === 0 && s.followers < 100) { m.tried.push(`spotify:${id} (empty page: ${s.followers} followers, no monthly listeners)`); continue; }
    m.spotify.push({ id, n: s.followers, monthly: s.monthly, url: s.url, at: s.at, via: [...src] }); }
  for (const [k, src] of P.yt) { const y = YT[k]; if (!y) { m.tried.push("youtube:" + k + " (not fetched)"); m.unread++; continue; }
    if (y.status !== 200) { const gone = y.status === 404; m.tried.push(`youtube:${k} (${gone ? "page gone" : "error"})`); if (!gone) m.unread++; continue; }
    if (!sameName(name, y.title, aliases)) { m.mismatch.push({ p: "youtube", id: k, name: y.title, url: y.url, n: y.subs }); continue; }
    // a channel that hides its count (all VEVO channels do) tells us nothing either way: read, no number. A page without a header is unread.
    if (y.subs == null) { m.tried.push(`youtube:${k} (${y.header === false ? "no channel header" : "subscriber count hidden"})`); if (y.header === false) m.unread++; continue; }
    m.youtube.push({ id: y.channel || k, n: y.subs, text: y.subsText, topic: !!y.topic, url: y.channel ? "https://www.youtube.com/channel/" + y.channel : y.url, at: y.at, via: [...src] }); }
  // one entry per channel (a handle and its channel ID are the same channel)
  m.youtube = [...new Map(m.youtube.map(y => [y.id, y])).values()];
  // Wikidata's recorded counts: the latest per platform
  const best = new Map(); for (const c of W[q]?.counts || []) { const b = best.get(c.platform); if (!b || (c.date || "") > (b.date || "")) best.set(c.platform, c); }
  m.wikidata = [...best.values()].map(c => ({ ...c, url: "https://www.wikidata.org/wiki/" + q + "#P8687" }));
  return m;
}
export function verdictOf(m, bands) {
  // the biggest audience anywhere, own or through a band
  const all = [...m.spotify.map(s => ["Spotify followers", s.n]), ...m.youtube.map(y => [y.topic ? "YouTube (auto-generated Topic channel) subscribers" : "YouTube subscribers", y.n]),
    ...m.wikidata.map(w => [`${w.platform} followers (Wikidata${w.date ? ", " + w.date : ""})`, w.n])];
  for (const b of bands) for (const x of b.all) all.push([`${x[0]} of ${b.name}`, x[1]]);
  const top = all.sort((a, b) => b[1] - a[1])[0];
  const firstParty = m.spotify.length || m.youtube.some(y => !y.topic) || m.wikidata.some(w => w.platform === "youtube" || w.platform === "spotify");
  if (top && top[1] >= THRESHOLD) return { v: "known", why: `${top[0]}: ${top[1].toLocaleString("en")}`, all };
  const bigOther = (m.mismatch || []).find(z => (z.n ?? 0) >= THRESHOLD);
  if (bigOther) return { v: "unmeasured", why: `a linked ${bigOther.p} profile carries another name ("${bigOther.name}") and has ${bigOther.n.toLocaleString("en")}: left for review, never called underrated`, all };
  const unread = (m.unread || 0) + bands.reduce((t, b) => t + (b.unread || 0), 0);
  if (unread) return { v: "unmeasured", why: `${unread} linked profile${unread > 1 ? "s" : ""} not read (yet): no verdict until every number is in`, all, unread };
  if (firstParty) return { v: "underrated", why: `largest audience found: ${top ? top[0] + " " + top[1].toLocaleString("en") : "?"}`, all };
  if (m.youtube.length) return { v: "unmeasured", why: "only an auto-generated YouTube Topic channel, which doesn't measure an audience", all };
  if (m.mismatch.length) return { v: "unmeasured", why: "linked profiles carry another name", all };
  return { v: "unmeasured", why: "no Spotify or YouTube profile linked in Wikidata, MusicBrainz, Wikipedia or the official website", all };
}
function settledSet(t) {
  // artists already settled as "known" by a count we hold (so the slower lookups can skip them)
  const W = load("wd.json", {}), WT = load("wt.json", {}), MB = load("mb.json", {}), SITE = load("site.json", {}), SP = load("sp.json", {}), YT = load("yt.json", {});
  const s = new Set();
  for (const x of t) { const m = measure(x.q, x.name, W, WT, MB, SITE, SP, YT); const bands = bandMeasures(x, W, WT, MB, SITE, SP, YT);
    if (verdictOf(m, bands).v === "known") s.add(x.q); }
  return s;
}
let BYQ = null;
// the entities whose audience also counts for x: the bands a person plays in, the people in a group (only music artists:
// they must have a MusicBrainz or Spotify ID on Wikidata). A drummer of a famous band, or a famous musician's side band, is not underrated.
export function related(x, W) { return x.kind === "group" ? W[x.q]?.members || [] : W[x.q]?.memberOf || []; }
function bandMeasures(x, W, WT, MB, SITE, SP, YT) {
  BYQ ||= new Map(load("targets.json").t.map(z => [z.q, z]));
  return related(x, W).filter(b => W[b] && (W[b].mb.length || W[b].sp.length)).map(b => {
    const name = BYQ.get(b)?.name || W[b].names[0] || b;
    const m = measure(b, name, W, WT, MB, SITE, SP, YT);
    return { q: b, name, unread: m.unread, all: [...m.spotify.map(s => ["Spotify followers", s.n]), ...m.youtube.map(y => [y.topic ? "YouTube Topic-channel subscribers" : "YouTube subscribers", y.n]), ...m.wikidata.map(w => [w.platform + " followers (Wikidata)", w.n])] };
  }).filter(b => b.all.length || b.unread);
}
// hand verdicts: { "Q…": { name, verdict: "known"|"unmeasured"|"excluded", why, date } }. Every entry needs a reason a reader can check.
const REVIEW = (() => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, "data/audience-review.json"), "utf8")).byQid || {}; } catch { return {}; } })();
function stageDecide() {
  const T = load("targets.json");
  // a hand verdict must name the artist it is about: the QID's target must carry that name
  for (const [q, r] of Object.entries(REVIEW)) { const t = T.t.find(z => z.q === q); if (t && !sameName(t.name, r.name)) throw new Error(`data/audience-review.json: ${q} is ${t.name}, not ${r.name}`); } const W = load("wd.json", {}), WT = load("wt.json", {}), MB = load("mb.json", {}), SITE = load("site.json", {}), SP = load("sp.json", {}), YT = load("yt.json", {});
  const out = {}, rows = [["wikidata", "name", "kind", "family", "verdict", "reason", "spotify_followers", "spotify_monthly_listeners", "spotify_url", "youtube_subscribers", "youtube_topic", "youtube_url", "wikidata_counts", "via_band", "name_mismatches", "also_tried", "sources_checked"]];
  const tally = {};
  for (const x of T.t) {
    const m = measure(x.q, x.name, W, WT, MB, SITE, SP, YT), bands = bandMeasures(x, W, WT, MB, SITE, SP, YT), d = verdictOf(m, bands);
    if (d.v === "underrated" && !performer(x)) Object.assign(d, { v: "excluded", why: `not a performing artist ("${x.desc}"): left out of the circle; ${d.why}` });
    if (REVIEW[x.q]) Object.assign(d, { v: REVIEW[x.q].verdict, why: `hand review ${REVIEW[x.q].date}: ${REVIEW[x.q].why}` });
    tally[d.v] = (tally[d.v] || 0) + 1;
    const checked = ["Wikidata" + (W[x.q] ? "" : " (no item)"), "Wikipedia external links", MB[x.q] ? "MusicBrainz" : d.v === "known" ? "MusicBrainz not needed (settled by a count)" : "MusicBrainz NOT YET", SITE[x.q] ? "official website" : ""].filter(Boolean);
    const viaBand = d.v === "known" && / of (.+?):/.test(d.why) ? d.why.match(/ of (.+?):/)[1] : null; // the band (or member) whose audience settled it
    const big = (d.all || []).slice().sort((a, b) => b[1] - a[1])[0];
    out[x.q] = { v: d.v, why: d.why, sp: m.spotify, yt: m.youtube, wd: m.wikidata, band: viaBand, top: big ? { n: big[1], what: big[0] } : null, unread: d.unread || 0, at: T.at };
    if (d.unread) tally.unreadProfiles = (tally.unreadProfiles || 0) + 1;
    const sp = m.spotify.sort((a, b) => b.n - a.n)[0], yt = m.youtube.sort((a, b) => b.n - a.n)[0];
    rows.push([x.q, x.name, x.kind, x.fam, d.v, d.why, sp?.n ?? "", sp?.monthly ?? "", sp?.url ?? "", yt?.n ?? "", yt ? (yt.topic ? "yes" : "no") : "", yt?.url ?? "",
      m.wikidata.map(w => `${w.platform}:${w.n}${w.date ? "@" + w.date : ""}`).join(" "), bands.map(b => b.name).join(" | "), m.mismatch.map(z => `${z.p}:${z.name}`).join(" | "), m.tried.join(" | "), checked.join(", ")]);
  }
  for (const x of T.t) out[x.q].fam = x.fam || (T.family && T.family[1]);
  const families = {}; for (const tok of T.families || [T.family[1]]) families[tok] = { name: FAMILIES.find(f => f[1] === tok)[0], at: today() };
  // --merge=<audience.json>: keep another result as it is (a frozen family) for every artist this run didn't decide
  for (const mf of String(args.merge || "").split(",").filter(Boolean)) { const M = JSON.parse(fs.readFileSync(mf, "utf8")), old = !M.families;
    const fams = M.families || { [M.family[1]]: { name: M.family[0], at: M.at } };
    for (const [tok, f] of Object.entries(fams)) if (!families[tok]) families[tok] = { ...f, frozen: true };
    let merged = 0; for (const [q, v] of Object.entries(M.byQid)) if (!out[q]) { out[q] = { ...v, fam: v.fam || (old ? M.family[1] : null) }; merged++; }
    console.log("merged", merged, "verdicts from", path.basename(mf), "for", Object.keys(fams).join(", ")); }
  fs.writeFileSync(path.join(ROOT, "data/cache/audience.json"), JSON.stringify({ threshold: THRESHOLD, at: today(), families, byQid: out }));
  const csv = rows.map(r => r.map(c => /[",\n]/.test(String(c)) ? `"${String(c).replace(/"/g, '""')}"` : c).join(",")).join("\n");
  fs.writeFileSync(F("report.csv"), csv);
  const byFam = {}; for (const x of T.t) { const o = (byFam[x.fam] ||= {}); o[out[x.q].v] = (o[out[x.q].v] || 0) + 1; }
  console.log({ targets: T.t.length, ...tally, report: "data/cache/audience/report.csv" }); console.table(byFam);
}

const STAGES = { targets: stageTargets, wd: stageWd, wt: stageWt, sp: stageSp, yt: stageYt, mb: stageMb, site: stageSite, decide: stageDecide };
if (import.meta.url === `file://${process.argv[1]}`) {
  if (!STAGES[stage]) { console.log("stages:", Object.keys(STAGES).join(" ")); process.exit(1); }
  await STAGES[stage]();
}

// ---------- how a verdict lands in the app data (shared by build.mjs and audience-apply.mjs, so both write the same thing) ----------
// the artist's `audience` record in data/artists.json (docs/DATA_MODEL.md), from its entry in data/cache/audience.json
export function artistAudience(u, AUD) {
  if (!u) return null;
  const top = (L, k = "n") => L.slice().sort((x, y) => y[k] - x[k])[0];
  const sp = top(u.sp || []), yt = top((u.yt || []).filter(y => !y.topic)) || top(u.yt || []);
  const family = AUD.families ? AUD.families[u.fam]?.name : AUD.family[0];
  return { verdict: u.v, reason: u.why, family, threshold: AUD.threshold, checked: u.at, ...(u.top ? { largest: { count: u.top.n, what: u.top.what } } : {}),
    ...(sp ? { spotify: { followers: sp.n, monthlyListeners: sp.monthly ?? null, id: sp.id, url: sp.url, checked: sp.at, foundVia: sp.via } } : {}),
    ...(yt ? { youtube: { subscribers: yt.n, channelId: yt.id, topicChannel: yt.topic, url: yt.url, checked: yt.at, foundVia: yt.via } } : {}),
    ...((u.wd || []).length ? { wikidata: u.wd.map(w => ({ followers: w.n, platform: w.platform, date: w.date, url: w.url })) } : {}),
    ...(u.band ? { viaBand: u.band } : {}) };
}
// the shard's compact field for the inspector (format in scripts/lazy.mjs)
export function shardAudience(au) {
  return au ? [({ underrated: "u", known: "k", unmeasured: "m", excluded: "x" })[au.verdict], au.spotify?.followers ?? -1, au.spotify?.monthlyListeners ?? -1, au.spotify?.id || "",
    au.youtube?.subscribers ?? -1, au.youtube?.channelId || "", au.youtube?.topicChannel ? 1 : 0, au.checked, au.viaBand || "",
    (au.wikidata || []).map(w => [w.followers, w.platform, w.date || ""]), au.family || ""] : 0;
}
// genre.json "und": who sits in the Underrated circle of the scanned family, with headline numbers, and how the family was scanned
export function underratedIndex(artists, pf, FAMILIES, AUD) {
  // n and at are per family index: { [fi]: {underrated, known, unmeasured, excluded, scanned, family} }, { [fi]: "date" }
  const toks = AUD.families ? Object.keys(AUD.families) : [AUD.family[1]], fis = toks.map(t => FAMILIES.findIndex(f => f[1] === t)).filter(i => i >= 0);
  const n = {}, at = {}, a = [];
  for (const fi of fis) { n[fi] = { underrated: 0, known: 0, unmeasured: 0, excluded: 0, scanned: 0, family: 0 }; at[fi] = AUD.families?.[FAMILIES[fi][1]]?.at || AUD.at; }
  artists.forEach((x, i) => { const fi = pf[i]; if (!n[fi]) return; const N = n[fi]; N.family++; const au = x.audience; if (!au) return; N.scanned++; N[au.verdict]++;
    if (au.verdict === "underrated") a.push([i, au.spotify?.followers ?? -1, au.youtube && !au.youtube.topicChannel ? au.youtube.subscribers : -1, au.largest?.count ?? -1, au.largest?.what || ""]); });
  return { fam: fis, threshold: AUD.threshold, at, n, a };
}
