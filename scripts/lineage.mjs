// Seeded web research: walk outward from one artist (both directions, breadth-first) and search the press for
// influence statements about each artist on the way. Prints candidate sentences that name the artist AND another
// known musician (any English Wikipedia musician page the crawl knows) next to influence wording, for HAND REVIEW.
// Nothing here writes data: accepted claims go into data/manual.json (verbatim excerpt + url), then manual.mjs + build.mjs.
//
// usage: node scripts/lineage.mjs <seed-id> <how-many-artists> [--depth=N]
//   state (queue, done, cached searches) lives in data/cache/lineage-<seed>.json, so runs resume.
//   candidates for review are appended to data/cache/lineage-<seed>-cands.jsonl
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
try { process.loadEnvFile(path.join(ROOT, ".env")); } catch {}
const [seed, nArg = "10"] = process.argv.slice(2).filter(a => !a.startsWith("--"));
const MAXD = +(process.argv.find(a => a.startsWith("--depth="))?.slice(8) ?? 99);
// --region=south-asia: only research artists whose place is in South Asia (the walk still passes through everyone else)
const REGION = process.argv.find(a => a.startsWith("--region="))?.slice(9);
const SA = new Set(["India", "Pakistan", "Nepal", "Bangladesh", "Sri Lanka", "Bhutan", "Afghanistan", "Maldives", "British Raj", "British India"]);
const inRegion = a => !REGION || SA.has(a.place?.country) || /India|Pakistan|Nepal|Bangladesh|Sri Lanka|Bengal|Punjab|Lahore|Karachi|Mumbai|Bombay|Kolkata|Calcutta|Delhi|Chennai|Madras/.test(a.origin || "");
const rd = f => JSON.parse(fs.readFileSync(path.join(ROOT, f), "utf8"));
const A = rd("data/artists.json"), I = rd("data/influences.json");
const arts = Array.isArray(A) ? A : A.artists, infs = Array.isArray(I) ? I : I.influences;
const byId = new Map(arts.map(a => [a.id, a]));
const STATE = path.join(ROOT, `data/cache/lineage-${seed}.json`), CANDS = path.join(ROOT, `data/cache/lineage-${seed}-cands.jsonl`);
const S = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, "utf8")) : { done: {}, search: {} };

// --- known musicians: every crawl artist title (English Wikipedia musician pages), matched as 2-5 word capitalised spans
const crawl = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/crawl.json"), "utf8")).artists;
const NAMES = new Map(); // lowercased display name -> wiki title
const STOP = /^(the|a|an|my|his|her|our|their|this|that|in|on|of|and|for|with|from|by)\b/i;
for (const t of Object.keys(crawl)) {
  const n = t.replace(/\s*\([^)]*\)$/, "");
  if (n.split(" ").length < 2 && !/^[A-Z]{2,4}$/.test(n)) continue; // single common words are too noisy; keep KK-style initialisms
  if (n.length < 5 && !/^[A-Z]{2,4}$/.test(n)) continue;
  if (!NAMES.has(n.toLowerCase())) NAMES.set(n.toLowerCase(), t);
}
for (const a of arts) if (a.wikiTitle && !a.noWiki) { const n = a.name; if (n.split(" ").length >= 2 || /^[A-Z]{2,4}$/.test(n)) NAMES.set(n.toLowerCase(), a.wikiTitle); }
const EXTRA = { "lata ji": "Lata Mangeshkar", "kishore da": "Kishore Kumar", "rafi sahab": "Mohammed Rafi", "noor jahan": "Noor Jehan", "rahman sir": "A. R. Rahman", "ar rahman": "A. R. Rahman", "a r rahman": "A. R. Rahman", "nusrat saab": "Nusrat Fateh Ali Khan", "papon": "Papon (singer)", "kk": "KK (singer)" };
for (const [k, v] of Object.entries(EXTRA)) NAMES.set(k, v);
function namesIn(s) {
  const out = new Set(), w = s.replace(/[“”"'’‘(),;:!?]/g, " ").split(/\s+/).filter(Boolean);
  for (let i = 0; i < w.length; i++) for (let k = 5; k >= 1; k--) {
    if (i + k > w.length) continue;
    const span = w.slice(i, i + k).join(" ").replace(/[.]$/, "");
    if (k === 1 && !/^[A-Z]{2,4}$/.test(span)) continue;
    if (!/^[A-Z0-9]/.test(span) || STOP.test(span) && k === 1) continue;
    const t = NAMES.get(span.toLowerCase()); if (t) { out.add(t); i += k - 1; break; }
  }
  return out;
}

// --- graph neighbourhood, breadth-first both ways
const up = new Map(), dn = new Map();
for (const e of infs) { (up.get(e.to) || up.set(e.to, []).get(e.to)).push(e.from); (dn.get(e.from) || dn.set(e.from, []).get(e.from)).push(e.to); }
const dist = new Map([[seed, 0]]), order = [seed];
for (let q = 0; q < order.length; q++) { const x = order[q]; if (dist.get(x) >= MAXD) continue; for (const y of [...(up.get(x) || []), ...(dn.get(x) || [])]) if (!dist.has(y)) { dist.set(y, dist.get(x) + 1); order.push(y); } }

const D = ["hindustantimes.com","indianexpress.com","thehindu.com","ndtv.com","timesofindia.indiatimes.com","filmfare.com","rollingstoneindia.com","scroll.in","firstpost.com","news18.com","indiatoday.in","telegraphindia.com","livemint.com","thequint.com","dnaindia.com","bollywoodhungama.com","outlookindia.com","theprint.in","dawn.com","tribune.com.pk","thenews.com.pk","images.dawn.com","radioandmusic.com","mid-day.com","deccanherald.com","tribuneindia.com","freepressjournal.in","newindianexpress.com","thehindubusinessline.com","businesstoday.in","economictimes.indiatimes.com","bbc.com","bbc.co.uk","theguardian.com","nytimes.com","rollingstone.com","npr.org","pitchfork.com","billboard.com","scmp.com","gulfnews.com","khaleejtimes.com","thenationalnews.com","arabnews.com","songlines.co.uk","sruti.com","darbar.org","kathmandupost.com","myrepublica.nagariknetwork.com","risingnepaldaily.com","english.onlinekhabar.com","onlinekhabar.com","ekantipur.com","nepalitimes.com","thehimalayantimes.com","eastmojo.com","nenow.in","thedarjeelingchronicle.com","glocalkhabar.com","nepalnews.com","kathmandutribune.com","spinyhorizon.com","nepalisansar.com","imnepal.com","risingnepal.org.np"];
const TRIG = /influenc|inspir|idolis|idoliz|idol\b|grew up (listening|on)|listening to|favou?rite (singer|artist|musician|composer|band)|hero|guru|taught|mentor|learn(t|ed) (from|under)|trained (under|with)|disciple|shagird|shishya|look(ed)? up to|admire|fan of|role model|got me into|introduced (me|him|her) to|tribute to/i;
const norm = s => s.replace(/\s+/g, " ").trim();
const SPLIT = /(?<=[.!?”"])\s+(?=[A-Z“"‘'])/;

async function tav(q) {
  if (S.search[q]?.every(x => typeof x.text === "string")) return S.search[q];
  if (S.search[q]) return S.search[q].map(x => ({ ...x, text: x.text || "" })); // older cache entries without text: nothing to re-read
  const r = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.TAVILY_API_KEY },
    body: JSON.stringify({ query: q, max_results: 10, include_domains: D, include_raw_content: true }) });
  if (!r.ok) { console.log("tavily", r.status, (await r.text()).slice(0, 200)); if (r.status === 432 || r.status === 429) process.exit(2); return []; }
  const res = (await r.json()).results.map(x => ({ url: x.url, title: x.title, text: norm(x.raw_content || x.content || "") }));
  // cache only the sentences with influence wording, so resumed runs never re-spend a search
  const out = res.map(x => ({ url: x.url, title: x.title, text: x.text.split(SPLIT).filter(z => TRIG.test(z) && z.length < 700).join(" \u2029 ") }));
  S.search[q] = out; return out;
}

let n = +nArg, worked = 0, cands = 0;
const out = fs.createWriteStream(CANDS, { flags: "a" });
for (const id of order) {
  if (worked >= n) break;
  if (S.done[id]) continue;
  const a = byId.get(id); if (!a || !a.wikiTitle || a.noWiki) { S.done[id] = "skip"; continue; }
  if (!inRegion(a)) continue;
  const nm = a.name, parts = nm.split(" "), keys = [nm, ...(a.kind === "person" && parts.length > 1 ? [parts[0], parts.at(-1)].filter(w => w.length >= 4 && !/^(Singh|Khan|Kumar|Ali|Lal|Das|Devi|Ustad|Pandit)$/.test(w)) : [])];
  const seen = new Set(), found = [];
  for (const q of [`"${nm}" influences inspired by idolised grew up listening interview`, `"${nm}" inspired me singer musician says`]) {
    for (const r of await tav(q)) {
      if (seen.has(r.url)) continue; seen.add(r.url);
      for (const s0 of r.text.split(/ \u2029 /).flatMap(z => z.split(SPLIT))) {
        const s = s0.trim(); if (s.length < 30 || s.length > 600 || !TRIG.test(s)) continue;
        if (!keys.some(k => s.includes(k))) continue;
        const others = [...namesIn(s)].filter(t => t !== a.wikiTitle);
        if (!others.length) continue;
        found.push({ artist: a.wikiTitle, others, sentence: s, url: r.url, title: r.title });
      }
    }
  }
  const uniq = [...new Map(found.map(f => [f.sentence, f])).values()];
  for (const f of uniq) out.write(JSON.stringify({ d: dist.get(id), ...f }) + "\n");
  S.done[id] = uniq.length; worked++; cands += uniq.length;
  console.log(`[d${dist.get(id)}] ${nm}: ${uniq.length} candidate sentences`);
  fs.writeFileSync(STATE, JSON.stringify(S));
}
out.end();
console.log({ worked, cands, doneTotal: Object.keys(S.done).length, queueTotal: order.length });
