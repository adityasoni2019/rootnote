// Open-web research: search engine -> articles, interviews, YouTube transcripts, podcast pages -> explicit,
// direction-correct influence statements, stored verbatim with URL (and timestamp for videos).
// Resumable. Output: data/cache/research.json   usage: node scripts/research.mjs [maxArtists] [--seeds-only]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFile } from "node:child_process";
import { getPages } from "./wiki.mjs";
import { artistMeta } from "./extract.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
try { process.loadEnvFile(path.join(ROOT, ".env")); } catch {} // TAVILY_API_KEY lives in the git-ignored .env
const D = f => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const LANE = (process.argv.find(a => a.startsWith("--lane=")) || "--lane=yt").slice(7);
const OUT = path.join(ROOT, `data/cache/research-${LANE}.json`), PAGES = path.join(ROOT, "data/cache/pages"), YT = path.join(ROOT, "data/cache/yt");
fs.mkdirSync(PAGES, { recursive: true }); fs.mkdirSync(YT, { recursive: true });
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";
const MAXA = +(process.argv.find(a => /^\d+$/.test(a)) || 1e9);
const st = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { done: {}, claims: [], newArtists: {}, queries: {}, rejectedNames: {} };
const save = () => fs.writeFileSync(OUT, JSON.stringify(st));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const log = (...a) => console.log(new Date().toTimeString().slice(0, 8), ...a);

// ---------- artist index + strict name matching
const artists = D("artists.json"), influences = D("influences.json");
const byId = Object.fromEntries(artists.map(a => [a.id, a]));
const DICT = new Set(fs.existsSync("/usr/share/dict/words") ? fs.readFileSync("/usr/share/dict/words", "utf8").toLowerCase().split("\n") : []);
["band", "group", "music", "love", "the", "and", "you", "me", "us", "london", "paris", "berlin", "culture", "future", "nothing", "everything"].forEach(w => DICT.add(w));
const inDict = w => { w = w.toLowerCase(); return DICT.has(w) || DICT.has(w.replace(/s$/, "")) || DICT.has(w.replace(/es$/, "")) || DICT.has(w.replace(/ed$/, "")) || DICT.has(w.replace(/d$/, "")) || DICT.has(w.replace(/ing$/, "")) || DICT.has(w.replace(/ies$/, "y")); };
const NOTMUSIC = /^(taj mahal|new york|los angeles|san francisco|the doors|the cure|the band|the who|the the|the national|the sound|the church|the clash|the jam|the fall|the smiths)$/i; // famous phrases needing capitalised article text to count
const norm = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").trim();
const core = n => norm(n).replace(/^the\s+/i, "").replace(/\s*\(.*\)$/, "");
const index = new Map(); // first token lowercase -> entries
function addName(id, name) {
  const c = core(name), toks = c.split(/\s+/); if (!toks[0] || c.length < 3) return;
  const single = toks.length === 1, dictAll = toks.every(t => inDict(t)) || NOTMUSIC.test(norm(name)) || NOTMUSIC.test(c);
  if (single && (c.length < 4 || inDict(c))) return;       // "Queen", "Low", "Air", "Can" never match alone
  const k = toks[0].toLowerCase(); if (!index.has(k)) index.set(k, []);
  index.get(k).push({ id, toks, dictAll, hasThe: /^the\s/i.test(norm(name)) });
}
artists.forEach(a => addName(a.id, a.name));
// find known artist names in a window of text. caseStrict: names must keep their capitalisation (articles); transcripts are matched case-insensitively but only for multi-word or non-dictionary names
function namesIn(win, caseStrict) {
  const words = win.match(/[\p{L}\p{N}'&.\-!]+/gu) || [], out = [];
  for (let w = 0; w < words.length; w++) {
    const list = index.get(norm(words[w]).replace(/[.,!]+$/, "").toLowerCase()); if (!list) continue;
    for (const c of list) {
      const seg = words.slice(w, w + c.toks.length).map(x => norm(x).replace(/[.,]+$/, ""));
      if (seg.length !== c.toks.length || seg.some((t, k) => t.toLowerCase() !== c.toks[k].toLowerCase())) continue;
      if (caseStrict && seg.some((t, k) => /^\p{Lu}/u.test(c.toks[k]) && !/^\p{Lu}/u.test(t))) continue;
      if (c.dictAll && (!caseStrict || !seg.every(t => /^\p{Lu}/u.test(t)))) continue; // "the band" != The Band unless capitalised in an article
      out.push({ id: c.id, at: w, len: c.toks.length });
    }
  }
  // longest match wins at each position
  return out.filter(o => !out.some(p => p !== o && p.at <= o.at && p.at + p.len >= o.at + o.len && p.len > o.len));
}
const rx = n => new RegExp("(?<![\\p{L}\\p{N}])(?:the\\s+)?" + core(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "(?![\\p{L}\\p{N}])", "iu");

// ---------- statement patterns
const PRE = /(?<![\p{L}])(?:influenced\s+by|inspired\s+by|influences?\s+(?:include[ds]?|including|like|such\s+as|were|are|was|from|ranging\s+from|range\s+from)|inspirations?\s+(?:include[ds]?|like|such\s+as|were|are)|(?:big|huge|massive|great)\s+fans?\s+of|grew\s+up\s+(?:listening\s+to|on|with)|(?:was|were|been)\s+(?:really\s+)?(?:listening|into)\s+(?:to\s+)?(?:a\s+lot\s+of\s+)?|listened\s+to\s+(?:a\s+lot\s+of\s+)?|homage\s+to|indebted\s+to|(?:I|we)\s+(?:really\s+|always\s+|just\s+)?(?:love|loved|adore|adored|worship(?:ped)?)\s+|obsessed\s+with|(?:got|turned)\s+(?:me|us)\s+(?:on\s+to|into)|heroes?\s+(?:were|was|like|such\s+as|include)|(?:biggest|main|major|greatest|first)\s+(?:influences?|inspirations?)\s+(?:was|were|is|are|would\s+be|has\s+to\s+be|have\s+to\s+be)|learned\s+(?:a\s+lot\s+)?from|cites?d?\s+|credits?\s+)/giu;
const POST = /^[^.!?\n]{0,40}?(?:\s+(?:was|were|is|are|has\s+been|have\s+been|became|remains?)\s+(?:a|an|my|our|his|her|their|the|one\s+of\s+(?:my|our|his|her|their|the))?\s*(?:\w+\s+){0,2}(?:influences?|inspirations?|heroes|hero|idols?)(?![\p{L}])|\s+(?:really\s+|totally\s+)?(?:influenced|inspired|shaped|changed)\s+(?:me|us|him|her|them|my|our))/iu;
const GENERIC = /(?:bands|artists|acts|musicians|groups|those|others|people|fans|records|albums|songs|kids|generations?|scene|many|numerous|countless)\s*$/i;
const COMPARE = /compar|reminiscent|sounds?\s+like|similar\s+to|in\s+the\s+vein|as\s+influential\s+as|like\s+a\s+cross\s+between|recalls/i;
const FIRST = /(?<![\p{L}])(?:I|I'm|I've|I'd|we|we're|we've|my|our|me|us)(?![\p{L}])/u;

const PRE_T = /(?<![\p{L}])(?:influenced\s+by|inspired\s+by|(?:my|our)\s+(?:biggest|main|major|greatest|first|favou?rite)\s+(?:influences?|inspirations?|bands?|artists?|singers?)\s+(?:was|were|is|are|would\s+be|has\s+to\s+be)?|influences\s+(?:were|are|include|like)|grew\s+up\s+listening\s+to|(?:a\s+)?(?:big|huge|massive)\s+fans?\s+of)/giu;
/** Extract claims from a text whose subject (the influenced artist) is `subj`. */
function extract(txt, subj, { transcript = false, about = false } = {}) {
  const out = [], rs = rx(byId[subj].name);
  const sents = transcript ? txt : txt.split(/(?<=[.!?…])\s+(?=[“"‘'(\p{Lu}0-9])|\n+/u).map(t => ({ t }));
  for (let i = 0; i < sents.length; i++) {
    const s = sents[i].t; if (s.length < 15 || s.length > 450) continue;
    if (COMPARE.test(s) && !/influenced\s+by|inspired\s+by/i.test(s)) continue;
    const near = rs.test(s) || rs.test(sents[i - 1]?.t || ""), first = FIRST.test(s);
    if (!(near || (about && (first || transcript)))) continue;
    const P = transcript ? PRE_T : PRE; P.lastIndex = 0; let m;
    while ((m = P.exec(s))) {
      const before = s.slice(0, m.index);
      if (GENERIC.test(before)) continue;
      if (transcript && /\byou(?:r)?\b/i.test(before.slice(-30))) continue; // interviewer talking about the guest                                  // "bands influenced by X" -> X influenced others, not subj
      if (/\b(?:not|never|n't|than|rather\s+than|instead\s+of|unlike)\s*(?:\w+\s+){0,2}$/i.test(before)) continue;
      const win = s.slice(m.index + m[0].length, m.index + m[0].length + (transcript ? 70 : 110)).split(/[.;:!?]|\s[–—-]\s|\bbut\b|\bthan\b/)[0];
      for (const n of namesIn(win, !transcript)) {
        if (n.id === subj) continue;
        out.push({ from: n.id, to: subj, excerpt: s.trim().slice(0, 450), ts: sents[i].ts || null, tier: transcript || /[“”"]/.test(s) || first ? "A" : "B" });
      }
    }
    // "X was a huge influence on me" / "X really inspired us"
    if (!transcript) for (const n of namesIn(s, true)) {
      if (n.id === subj) continue;
      const words = s.match(/[\p{L}\p{N}'&.\-!]+/gu); const after = words.slice(n.at + n.len).join(" ");
      if (POST.test(" " + after) && (first || near)) out.push({ from: n.id, to: subj, excerpt: s.trim().slice(0, 450), ts: sents[i].ts || null, tier: transcript || first ? "A" : "B" });
    }
  }
  return out;
}
// reverse direction: in a page found by searching "influenced by <target>", the influenced artist is whoever is named BEFORE the trigger
function extractReverse(txt, target) {
  const out = [], rt = rx(byId[target].name);
  for (const s of txt.split(/(?<=[.!?…])\s+(?=[“"‘'(\p{Lu}0-9])|\n+/u)) {
    if (s.length < 15 || s.length > 450 || !rt.test(s) || COMPARE.test(s) && !/influenced\s+by|inspired\s+by/i.test(s)) continue;
    PRE.lastIndex = 0; let m;
    while ((m = PRE.exec(s))) {
      const after = s.slice(m.index + m[0].length, m.index + m[0].length + 110);
      if (!rt.test(after.split(/[.;:!?]/)[0])) continue;
      const before = s.slice(Math.max(0, m.index - 120), m.index);
      if (GENERIC.test(before.trim())) continue;
      const subj = namesIn(before, true).filter(n => n.id !== target).pop(); // nearest named artist before the trigger is the grammatical subject
      if (subj && !/,\s*(?:who|which)\s/.test(before.slice(-40))) out.push({ from: target, to: subj.id, excerpt: s.trim().slice(0, 450), ts: null, tier: /[“”"]/.test(s) ? "A" : "B" });
    }
  }
  return out;
}

// ---------- search (Brave HTML), fetch, transcripts
const SKIP = /wikipedia\.org|wikidata|facebook\.|instagram\.|twitter\.|x\.com|tiktok\.|spotify\.|music\.apple|apple\.com|amazon\.|ebay\.|discogs\.|ticketmaster|songkick|setlist\.fm|last\.fm|reddit\.|quora\.|pinterest|brave\.com|google\.|bing\.|imdb\.|rateyourmusic|soundcloud\.|bandcamp\.com\/(?:album|track)|shazam|deezer|tidal\.|azlyrics|lyrics\.|musixmatch|linkedin|threads\.net|bsky|stubhub|seatgeek|etsy|merch|shop\./i;
let lastQ = 0;
const TAVILY = process.env.TAVILY_API_KEY;
async function tavily(q) {
  for (let i = 0; i < 5; i++) {
    const wait = Math.max(0, lastQ + 1500 - Date.now()); if (wait) await sleep(wait); lastQ = Date.now();
    try {
      const r = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + TAVILY }, body: JSON.stringify({ query: q, max_results: 10, search_depth: "basic" }) });
      if (r.status === 432 || r.status === 433) { log("tavily: plan/usage limit reached (" + r.status + "), stopping"); save(); process.exit(0); }
      if (r.status === 429) { log("tavily 429, waiting 60s"); await sleep(60000); continue; }
      if (r.status === 401) { log("tavily: key rejected (401), stopping"); process.exit(1); }
      if (!r.ok) { await sleep(5000); continue; }
      const j = await r.json(); st.searches = (st.searches || 0) + 1;
      return [...new Set((j.results || []).map(x => x.url))].filter(u => !SKIP.test(u) && !/\.(jpg|png|gif|webp|svg|css|js|pdf)(\?|$)/i.test(u)).slice(0, 8);
    } catch { await sleep(5000); }
  }
  return null; // transient failure: don't cache
}
async function search(q) {
  if (st.queries[q]) return st.queries[q];
  if (TAVILY) { const u = await tavily(q); if (u) st.queries[q] = u; if (process.env.DBG) log("search", q, "->", u?.length); return u || []; }
  for (let i = 0; i < 5; i++) {
    const wait = Math.max(0, lastQ + 25000 - Date.now()); if (wait) await sleep(wait); lastQ = Date.now();
    try {
      const r = await fetch("https://search.brave.com/search?q=" + encodeURIComponent(q), { headers: { "User-Agent": UA, "Accept-Language": "en-US,en" } });
      if (r.status === 429) { log("search 429, cooling down 10 min"); await sleep(600000); continue; }
      const h = await r.text();
      const urls = [...new Set([...h.matchAll(/href="(https?:\/\/[^"#]+)"/g)].map(x => x[1].replace(/&amp;/g, "&")))].filter(u => !SKIP.test(u) && !/\.(jpg|png|gif|webp|svg|css|js)(\?|$)/i.test(u)).slice(0, 8);
      if (process.env.DBG) log("search", q, "->", urls.length); st.queries[q] = urls; return urls;
    } catch { await sleep(5000); }
  }
  st.queries[q] = []; return [];
}
const ent = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…" };
const toText = html => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>|<nav[\s\S]*?<\/nav>|<footer[\s\S]*?<\/footer>/gi, " ")
  .replace(/<\/(p|div|li|h\d|br|blockquote|tr|section|article)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ent[n.toLowerCase()] ?? " ")
  .replace(/[ \t\r\f]+/g, " ").replace(/\n\s*/g, "\n");
async function fetchPage(url) {
  const f = path.join(PAGES, crypto.createHash("sha1").update(url).digest("hex") + ".txt");
  if (fs.existsSync(f)) { const raw = fs.readFileSync(f, "utf8"); const [via, title, ...r] = raw.split("\n"); return via === "FAILED" ? null : { via, title: title.startsWith("TITLE:") ? title.slice(6) : "", txt: title.startsWith("TITLE:") ? r.join("\n") : [title, ...r].join("\n") }; }
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), 15000);
  try {
    const r = await fetch(url, { headers: { "User-Agent": UA, Accept: "text/html" }, redirect: "follow", signal: ac.signal });
    if (!r.ok || !/html/.test(r.headers.get("content-type") || "")) throw 0;
    const buf = await r.arrayBuffer(); if (buf.byteLength > 4e6) throw 0;
    const html = new TextDecoder().decode(buf), title = (html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.replace(/\s+/g, " ").trim() || "";
    const txt = toText(html); if (txt.length < 500) throw 0;
    fs.writeFileSync(f, url + "\nTITLE:" + toText(title).trim() + "\n" + txt); return { via: url, title: toText(title).trim(), txt };
  } catch { fs.writeFileSync(f, "FAILED\n"); return null; } finally { clearTimeout(t); }
}
let lastYS = 0;
async function ytSearch(q) {
  const key = "yt:" + q; if (st.queries[key]) return st.queries[key];
  const wait = Math.max(0, lastYS + 3000 - Date.now()); if (wait) await sleep(wait); lastYS = Date.now();
  try {
    const r = await fetch("https://www.youtube.com/results?search_query=" + encodeURIComponent(q), { headers: { "User-Agent": UA, "Accept-Language": "en-US,en" } });
    const h = await r.text(), m = h.match(/var ytInitialData = (\{[\s\S]*?\});<\/script>/); if (!m) return [];
    const out = [], walk = o => { if (!o || typeof o !== "object") return; if (o.videoRenderer?.videoId) { const v = o.videoRenderer; out.push({ id: v.videoId, title: (v.title?.runs || []).map(x => x.text).join(""), channel: v.ownerText?.runs?.[0]?.text || "", len: v.lengthText?.simpleText || "" }); return; } for (const k in o) walk(o[k]); };
    walk(JSON.parse(m[1])); st.queries[key] = out.slice(0, 12); return st.queries[key];
  } catch { return []; }
}
let lastYT = 0, ytFails = 0;
async function transcript(vid) {
  const f = path.join(YT, vid + ".json"); if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, "utf8"));
  const wait = Math.max(0, lastYT + 4000 - Date.now()); if (wait) await sleep(wait); lastYT = Date.now();
  const res = await new Promise(resolve => execFile(path.join(ROOT, ".venv/bin/yt-dlp"), ["-q", "--no-warnings", "--skip-download", "--write-subs", "--write-auto-subs", "--sub-langs", "en-US,en,en-GB,en-orig", "--sub-format", "vtt", "--print", "%(title)s\t%(channel)s", "--no-simulate", "-o", path.join(YT, vid + ".%(ext)s"), "https://www.youtube.com/watch?v=" + vid], { timeout: 90000 }, (err, out) => resolve(out || "")));
  const [title, channel] = res.trim().split("\t");
  const vtts = fs.readdirSync(YT).filter(x => x.startsWith(vid + ".") && x.endsWith(".vtt")).sort((a, b) => (/en-US|en-GB/.test(a) ? -1 : 0) - (/en-US|en-GB/.test(b) ? -1 : 0));
  let segs = [];
  if (vtts.length) {
    const raw = fs.readFileSync(path.join(YT, vtts[0]), "utf8"); let cur = null, seen = new Set();
    for (const block of raw.split(/\n\n+/)) {
      const m = block.match(/(\d\d):(\d\d):(\d\d)\.\d+ -->/); if (!m) continue;
      const lines = block.split("\n").slice(1), tagged = lines.filter(l => /<c>|<\d\d:/.test(l));
      const text = (tagged.length ? tagged : lines).join(" ").replace(/<[^>]+>/g, "").replace(/\s+/g, " ").trim(); if (!text || seen.has(text) || (tagged.length === 0 && /<c>/.test(raw))) continue; seen.add(text);
      const sec = +m[1] * 3600 + +m[2] * 60 + +m[3];
      // merge captions into sentence-ish chunks (~25 words), each keeping its start time
      if (!cur || cur.t.split(" ").length > 25 || /[.!?]$/.test(cur.t)) { cur = { t: text, sec }; segs.push(cur); } else cur.t += " " + text;
    }
    vtts.forEach(x => fs.unlinkSync(path.join(YT, x)));
  }
  const rec = { title: title || "", channel: channel || "", segs: segs.map(s => ({ t: s.t, ts: s.sec })) };
  fs.writeFileSync(f, JSON.stringify(rec)); return rec;
}

// ---------- new artist resolution: unknown capitalised names after a trigger -> Wikipedia page that is a musician
const CAND = /(?:influenced\s+by|inspired\s+by|grew\s+up\s+listening\s+to|influences\s+(?:include|like|such\s+as|were))\s+((?:(?:the\s+)?[\p{Lu}][\p{L}'&.\-]+(?:\s+(?:of\s+the\s+|and\s+the\s+|&\s+the\s+|[\p{Lu}][\p{L}'&.\-]+)){0,4})(?:\s*,\s*(?:and\s+)?(?:the\s+)?[\p{Lu}][\p{L}'&.\-]+(?:\s+[\p{Lu}][\p{L}'&.\-]+){0,4})*)/gu;
async function resolveNew(texts) {
  const cands = new Set();
  for (const s of texts) { CAND.lastIndex = 0; let m; while ((m = CAND.exec(s))) for (const nm of m[1].split(/\s*,\s*(?:and\s+)?|\s+and\s+/)) { const c = nm.trim().replace(/[.,]$/, ""); if (c.length > 3 && c.split(" ").length <= 5 && !index.has(core(c).split(" ")[0].toLowerCase()) && !st.rejectedNames[c] && !st.newArtists[c]) cands.add(c); } }
  if (!cands.size) return 0;
  const list = [...cands].slice(0, 40), pages = await getPages(list); let added = 0;
  for (const c of list) {
    const p = pages[c]; const m = p && artistMeta(p);
    if (!p || !m.isArtist) { st.rejectedNames[c] = 1; continue; }
    const id = "web-" + p.title.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
    if (artists.some(a => a.wikiTitle === p.title)) { st.rejectedNames[c] = 1; continue; }
    st.newArtists[c] = { id, title: p.title, desc: m.shortDesc, kind: m.kind, origin: m.origin, activeFrom: m.activeFrom, genres: m.genres, wikidata: p.wikidata };
    byId[id] = { id, name: p.title.replace(/\s*\(.*\)$/, "") }; addName(id, byId[id].name); added++;
  }
  return added;
}

// ---------- per-artist research
const deg = {}, inc = {}; influences.forEach(e => { deg[e.from] = (deg[e.from] || 0) + 1; deg[e.to] = (deg[e.to] || 0) + 1; inc[e.to] = (inc[e.to] || 0) + 1; });
const queue = artists.filter(a => !st.done[a.id]).sort((a, b) => (b.isSeed - a.isSeed) || ((deg[b.id] || 0) - (deg[a.id] || 0)) || ((inc[a.id] || 0) - (inc[b.id] || 0)));
const seedsOnly = process.argv.includes("--seeds-only");
const have = new Set(st.claims.map(c => c.from + ">" + c.to + ">" + c.url));
let nA = 0;
for (const a of queue) {
  if (nA >= MAXA || (seedsOnly && !a.isSeed)) break;
  const name = a.name, qn = `"${name}"`, found = [];
  const seen = new Set();
  if (LANE === "yt") {
    const vids = []; const mins = l => { const p = (l || "0").split(":").map(Number); return p.length === 3 ? p[0] * 60 + p[1] : p.length === 2 ? p[0] : 0; };
    for (const q of [`${name} interview influences`, `${name} what's in my bag`, `${name} favorite albums`, `${name} podcast interview`, `${name} interview`]) for (const v of await ytSearch(q)) if (!vids.some(x => x.id === v.id) && mins(v.len) >= 6 && rx(name).test(v.title + " " + v.channel) && !/official (music )?video|lyrics?|full album|live at|cover|karaoke|reaction|\(audio\)|official audio|visualizer/i.test(v.title)) vids.push(v);
    for (const v of vids.slice(0, 7)) {
      seen.add(v.id); if (process.env.DBG) log("yt", v.id, v.title.slice(0, 60));
      const tr = await transcript(v.id); if (!tr.segs.length) { if (++ytFails > 8) { log("transcripts failing, cooling down 10 min"); await sleep(600000); ytFails = 0; } continue; } ytFails = 0;
      for (const c of extract(tr.segs, a.id, { transcript: true, about: true })) found.push({ ...c, url: `https://www.youtube.com/watch?v=${v.id}${c.ts != null ? "&t=" + c.ts + "s" : ""}`, outlet: tr.channel || v.channel || "YouTube", title: tr.title || v.title, type: /podcast|episode/i.test(v.title) ? "podcast" : "video" });
    }
  }
  const forward = LANE === "web" ? (TAVILY ? [`${name} interview influences favorite artists grew up listening to`, `${name} musician inspired by influenced by`] : [`${qn} influences interview`, `${qn} "grew up listening to" OR "influenced by"`]) : [];
  const reverse = LANE === "web" ? (TAVILY ? [`bands and musicians influenced by ${name}`] : [`"influenced by ${name}" OR "inspired by ${name}"`]) : [];
  for (const [dir, qs] of [["fwd", forward], ["rev", reverse]]) for (const q of qs) for (const url of await search(q)) {
    if (seen.has(url)) continue; seen.add(url);
    const yt = url.match(/youtube\.com\/watch\?v=([\w-]{11})|youtu\.be\/([\w-]{11})/);
    if (yt) {
      if (dir === "rev") continue;
      if (process.env.DBG) log("yt", yt[1] || yt[2]);
      const tr = await transcript(yt[1] || yt[2]); if (process.env.DBG) log("  transcript segs", tr.segs.length, tr.title.slice(0, 60)); if (!tr.segs.length) continue;
      const about = rx(name).test(tr.title + " " + tr.channel); if (!about) continue;
      for (const c of extract(tr.segs, a.id, { transcript: true, about: true })) found.push({ ...c, url: `https://www.youtube.com/watch?v=${yt[1] || yt[2]}${c.ts != null ? "&t=" + c.ts + "s" : ""}`, outlet: tr.channel || "YouTube", title: tr.title, type: "video" });
      continue;
    }
    if (process.env.DBG) log("fetch", url.slice(0, 90));
    const p = await fetchPage(url); if (!p) continue;
    const host = (() => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return "web"; } })();
    const type = /podcast|episode|transcript/i.test(p.title + url) ? "podcast" : /interview|q&a|talks|speaks/i.test(p.title + url) ? "interview" : "article";
    if (dir === "fwd") {
      const about = rx(name).test(p.title) || (p.txt.match(new RegExp(rx(name).source, "giu")) || []).length >= 3;
      if (!about) continue;
      if (process.env.DBG) log("resolveNew"); await resolveNew(p.txt.split(/\n+/).filter(s => rx(name).test(s) || FIRST.test(s)).slice(0, 200));
      for (const c of extract(p.txt, a.id, { about: rx(name).test(p.title) })) found.push({ ...c, url, outlet: host, title: p.title, type });
    } else for (const c of extractReverse(p.txt, a.id)) found.push({ ...c, url, outlet: host, title: p.title, type });
  }
  let added = 0;
  for (const c of found) { const k = c.from + ">" + c.to + ">" + c.url.replace(/&t=\d+s$/, ""); if (have.has(k)) continue; have.add(k); st.claims.push({ ...c, accessedOn: new Date().toISOString().slice(0, 10) }); added++; }
  st.done[a.id] = 1; nA++; save();
  log(`${a.name}: ${seen.size} sources read · ${added} new claims · totals ${st.claims.length} claims, ${Object.keys(st.newArtists).length} new artists`);
}
save(); log("finished", nA, "artists");
