process.on("uncaughtException", e => console.error("uncaught:", e.message));
process.on("unhandledRejection", e => console.error("unhandled:", e?.message));
// Open the articles our sources cite (press, interviews, artist sites) and look for the influence claim in the
// article's own text. A hit stores a VERBATIM passage from that page and upgrades the edge:
//   A = the passage is a quotation (the artist's own words, inside quote marks)
//   B = the outlet itself states it
// Dead links fall back to the archive URL, then to the Wayback Machine. Pages are cached in data/cache/pages.
// usage: node scripts/verify.mjs [limit]
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const D = f => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const PAGES = path.join(ROOT, "data/cache/pages"); fs.mkdirSync(PAGES, { recursive: true });
const OUT = path.join(ROOT, "data/cache/verify.json");
const LIMIT = +(process.argv.find(a => /^\d+$/.test(a)) || 1e9), CONC = 14, PER_HOST = 2, TIMEOUT = 15000;
const UA = "Mozilla/5.0 (compatible; RootnoteResearch/0.1; music influence fact-checking)";
const artists = Object.fromEntries(D("artists.json").map(a => [a.id, a])), sources = Object.fromEntries(D("sources.json").map(s => [s.id, s])), edges = D("influences.json");
const done = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { urls: {}, hits: {} };

// url -> edges that rely on it
const jobs = new Map();
for (const e of edges) for (const sid of e.sourceIds) for (const c of sources[sid].cites) if (c.url && /^https?:/.test(c.url) && !/wikipedia\.org|wikidata\.org/.test(c.url)) {
  if (!jobs.has(c.url)) jobs.set(c.url, { url: c.url, archive: c.archiveUrl, outlet: c.outlet, edges: [] });
  jobs.get(c.url).edges.push({ eid: e.id, sid, from: e.from, to: e.to });
}
if (process.argv.includes("--rescan")) { done.hits = {}; for (const u in done.urls) if (done.urls[u] !== "failed") delete done.urls[u]; }
const todo = [...jobs.values()].filter(j => !done.urls[j.url]).slice(0, LIMIT);
console.log(`cited URLs: ${jobs.size} · already checked: ${Object.keys(done.urls).length} · to check now: ${todo.length}`);

const ent = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", rsquo: "’", lsquo: "‘", rdquo: "”", ldquo: "“", mdash: "—", ndash: "–", hellip: "…" };
const text = html => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<noscript[\s\S]*?<\/noscript>|<svg[\s\S]*?<\/svg>/gi, " ")
  .replace(/<\/(p|div|li|h\d|br|blockquote|tr|section|article)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&([a-z]+);/gi, (m, n) => ent[n.toLowerCase()] ?? " ")
  .replace(/[ \t\r\f]+/g, " ").replace(/\n\s*/g, "\n");
async function get(u) {
  const ac = new AbortController(), t = setTimeout(() => ac.abort(), TIMEOUT);
  try {
    const r = await fetch(u, { headers: { "User-Agent": UA, Accept: "text/html,application/xhtml+xml" }, redirect: "follow", signal: ac.signal });
    const ct = r.headers.get("content-type") || "";
    if (!r.ok || !/html|text\/plain/.test(ct)) return null;
    const buf = await r.arrayBuffer(); if (buf.byteLength > 4e6) return null;
    return new TextDecoder("utf-8").decode(buf);
  } catch { return null; } finally { clearTimeout(t); }
}
async function page(j) {
  const f = path.join(PAGES, crypto.createHash("sha1").update(j.url).digest("hex") + ".txt");
  if (fs.existsSync(f)) { const [via, ...rest] = fs.readFileSync(f, "utf8").split("\n"); return { via, txt: rest.join("\n") }; }
  for (const via of [j.url, j.archive, "https://web.archive.org/web/2023id_/" + j.url].filter(Boolean)) {
    const h = await get(via); if (!h) continue;
    const t = text(h); if (t.length < 400 || /captcha|access denied|enable javascript|are you a robot/i.test(t.slice(0, 1500)) && t.length < 3000) continue;
    fs.writeFileSync(f, via + "\n" + t); return { via, txt: t };
  }
  fs.writeFileSync(f, "FAILED\n"); return null;
}
const KEY = /influenc|inspir|favou?rite|grew up|listen(ed|ing) to|hero|idol|obsess|love[ds]? |admire|worship|turned (me|us) on|got (me|us) into|changed my life|blew (my|our) mind|owe|indebted|cite[ds]?|homage|tribute|borrowed|steal|stole|learned from|taught (me|us)|fan of/i;
const nameRx = n => { const core = n.replace(/^the\s+/i, "").replace(/\s*\(.*\)$/, "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+"); return core.length < 3 ? null : new RegExp("(?<![\\p{L}\\p{N}])" + core + "(?![\\p{L}\\p{N}])", "u"); };
const esc = x => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const nameSrc = n => { const core = n.replace(/^the\s+/i, "").replace(/\s*\(.*\)$/, ""); return core.length < 3 ? null : "(?:the\\s+)?" + esc(core).replace(/\\?\s+/g, "\\s+"); };
const B = "(?<![\\p{L}\\p{N}])", E = "(?![\\p{L}\\p{N}])";
// directional patterns: FROM must be the thing doing the influencing
const PRE = "(?:influenced\\s+by|inspired\\s+by|influences?\\s+(?:include[ds]?|including|like|such\\s+as|were|are|was|from|ranging\\s+from|range\\s+from)|inspirations?\\s+(?:include[ds]?|like|such\\s+as|were|are)|(?:big|huge|massive|great)\\s+fans?\\s+of|fans?\\s+of|grew\\s+up\\s+(?:listening\\s+to|on|with)|(?:was|were|been)\\s+listening\\s+to|listened\\s+to|(?:I|we|he|she|they|i)\\s+(?:really\\s+|just\\s+|absolutely\\s+|always\\s+)?lov(?:e|ed)(?!\\s+to\\b)|homage\\s+to|tribute\\s+to|indebted\\s+to|borrow(?:ed|ing)?\\s+from|learn(?:ed|t)\\s+from|idoli[sz](?:ed|e)|admir(?:e|ed|es)|worship(?:ped)?|obsessed\\s+with|got\\s+(?:me|us)\\s+into|turned\\s+(?:me|us)\\s+on\\s+to|cit(?:e|ed|es|ing)|named|credit(?:s|ed)?|owe[sd]?\\s+(?:a\\s+lot|a\\s+debt|everything)\\s+to|drew\\s+(?:on|from)|draw(?:s|ing)?\\s+(?:on|from)|heroes?\\s+(?:were|was|like|such\\s+as|include))";
const POST = "(?:\\s+(?:was|were|is|are|has\\s+been|have\\s+been|had\\s+been|became|remains?|as)\\s+(?:a|an|my|our|his|her|their|the|one\\s+of\\s+(?:my|our|his|her|their|the))?\\s*(?:\\w+\\s+){0,2}(?:influences?|inspirations?|heroes|hero|idols?|favou?rites?)" + E + "|\\s+(?:really\\s+|totally\\s+|completely\\s+)?(?:influenced|inspired|shaped|changed|blew)\\s+(?:me|us|him|her|them|my|our|his|her|the\\s+band))";
function findPassage(txt, from, to) {
  const fs_ = nameSrc(artists[from].name), ts_ = nameSrc(artists[to].name); if (!fs_ || !ts_) return null;
  const rt = new RegExp(B + ts_ + E, "iu");
  const fwd = new RegExp(B + PRE + E + "[^.!?\\n]{0,90}?" + B + fs_ + E + "|" + B + fs_ + E + "[^.!?\\n]{0,40}?" + POST, "iu");
  const sents = txt.split(/(?<=[.!?…])\s+(?=[“"‘'(A-Z0-9])|\n+/u);
  const head = txt.slice(0, 900);
  let best = null;
  for (let i = 0; i < sents.length; i++) {
    const s = sents[i]; if (s.length < 20 || s.length > 420 || !fwd.test(s)) continue;
    if (/compar|reminiscent|sounds?\s+like|similar\s+to|recalls|evok|in\s+the\s+vein|as\s+influential\s+as/i.test(s) && !/influenced\s+by|inspired\s+by|influences/i.test(s)) continue;
    // the influenced artist must be the subject: named in this or the previous sentence, or in the article's headline area
    const near = rt.test(s) || rt.test(sents[i - 1] || ""), about = rt.test(head);
    const firstPerson = /(?<![\p{L}])(?:I|we|my|our|me|us)(?![\p{L}])/u.test(s);
    if (!near && !(about && firstPerson)) continue;
    // reject if the sentence actually says TO influenced FROM
    if (new RegExp(PRE + "[^.!?\\n]{0,170}?" + B + ts_ + E, "iu").test(s) && !new RegExp(B + ts_ + E + "[^.!?\\n]{0,100}" + PRE, "iu").test(s) && rt.test(s) && s.search(rt) > s.search(new RegExp(B + fs_ + E, "iu"))) continue;
    const passage = s.trim().slice(0, 420), quoted = /[“”"]/.test(passage);
    const score = (near ? 2 : 0) + (about ? 1 : 0) + (quoted ? 1 : 0) + (/influenc|inspir/i.test(s) ? 1 : 0);
    if (!best || score > best.score) best = { passage, tier: quoted ? "A" : "B", score };
  }
  return best;
}
let n = 0, okPages = 0, hits = 0; const hostBusy = {};
const host = u => { try { return new URL(u).hostname; } catch { return "?"; } };
async function worker() {
  while (todo.length) {
    const k = todo.findIndex(j => (hostBusy[host(j.url)] || 0) < PER_HOST); if (k < 0) { await new Promise(s => setTimeout(s, 150)); continue; }
    const j = todo.splice(k, 1)[0], h = host(j.url); hostBusy[h] = (hostBusy[h] || 0) + 1;
    try {
      let p = null; try { p = await page(j); } catch (err) { fs.appendFileSync(path.join(ROOT, "data/cache/verify-errors.log"), j.url + " page: " + err.message + "\n"); }
      if (p) { okPages++; for (const e of j.edges) { let f = null; try { f = findPassage(p.txt, e.from, e.to); } catch (err) { fs.appendFileSync(path.join(ROOT, "data/cache/verify-errors.log"), j.url + " " + err.message + "\n"); } if (f) { hits++; (done.hits[e.eid] ||= []).push([f.passage, p.via, j.outlet || host(j.url), f.tier, j.url]); } } }
      done.urls[j.url] = p ? (p.via === j.url ? "ok" : "archive") : "failed";
    } finally { hostBusy[h]--; }
    if (++n % 50 === 0) { fs.writeFileSync(OUT, JSON.stringify(done)); process.stdout.write(`  ${n} checked · ${okPages} pages read · ${hits} claims confirmed\n`); }
  }
}
await Promise.all(Array.from({ length: CONC }, worker));
fs.writeFileSync(OUT, JSON.stringify(done));
const conf = Object.keys(done.hits).length;
console.log(`done: ${n} URLs this run · ${okPages} readable · ${hits} new confirmations · ${conf} edges confirmed in total`);
