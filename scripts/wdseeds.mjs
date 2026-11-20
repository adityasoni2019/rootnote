// Crawl entry points from Wikidata: bands and musicians that have an English Wikipedia article, most-linked first
// (well-known artists are likelier to have a cited influences passage). Writes data/cache/extra-seeds-wd.json,
// which crawl.mjs --extra reads before extra-seeds.json. Uses query.wikidata.org, not the Wikipedia API budget.
// usage: node scripts/wdseeds.mjs [minSitelinks=4]
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const MIN = +(process.argv[2] || 4);
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const GROUPS = ["Q215380", "Q5741069", "Q2088357", "Q9212979", "Q641066", "Q216337", "Q56816954", "Q281643"]; // musical group, rock band, ensemble, duo, girl group, boy band, heavy metal band, trio
const OCC = ["Q639669", "Q177220", "Q36834", "Q753110", "Q2252262", "Q130857", "Q183945", "Q855091", "Q488205", "Q386854", "Q584301", "Q486748", "Q1259917", "Q806349", "Q1075651", "Q12800682"]; // musician, singer, composer, songwriter, rapper, DJ, producer, guitarist, singer-songwriter, drummer, bassist, pianist, jazz musician, bandleader, keyboardist, saxophonist
async function sparql(q) {
  for (let i = 0; i < 4; i++) {
    try {
      const r = await fetch("https://query.wikidata.org/sparql", { method: "POST", headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(q) });
      if (r.ok) return (await r.json()).results.bindings;
      console.log("sparql", r.status); await new Promise(s => setTimeout(s, 20000 * (i + 1)));
    } catch (e) { console.log("sparql error", e.message); await new Promise(s => setTimeout(s, 20000)); }
  }
  return [];
}
// --all: every occupation that is a subclass of musician/singer/composer, every class that is a subclass of musical group
if (process.argv.includes("--all")) {
  const sub = async root => (await sparql(`SELECT DISTINCT ?c WHERE { ?c wdt:P279* wd:${root} . }`)).map(b => b.c.value.split("/").pop());
  const occ = new Set([...OCC, ...(await sub("Q639669")), ...(await sub("Q177220")), ...(await sub("Q36834"))]);
  const grp = new Set([...GROUPS, ...(await sub("Q215380")), ...(await sub("Q2088357"))]);
  OCC.length = 0; OCC.push(...occ); GROUPS.length = 0; GROUPS.push(...grp);
  console.log("occupations", OCC.length, "group classes", GROUPS.length);
}
const out = new Map();
const add = rows => { for (const b of rows) { const t = decodeURIComponent(b.article.value.replace("https://en.wikipedia.org/wiki/", "")).replace(/_/g, " "); const n = +b.n.value; if (!out.has(t) || out.get(t) < n) out.set(t, n); } };
// batch 40 classes per query (VALUES) so 1,300 classes take minutes, not hours
for (const [prop, list] of [["P31", GROUPS], ["P106", OCC]]) for (let i = 0; i < list.length; i += 40) {
  const vals = list.slice(i, i + 40).map(c => "wd:" + c).join(" ");
  const q = `SELECT DISTINCT ?article ?n WHERE { VALUES ?cls { ${vals} } ?item wdt:${prop} ?cls ; wikibase:sitelinks ?n . FILTER(?n >= ${MIN}) ?article schema:about ?item ; schema:isPartOf <https://en.wikipedia.org/> . }`;
  const rows = await sparql(q); add(rows); console.log(prop, i + "-" + (i + 40), rows.length, "· total", out.size);
  await new Promise(s => setTimeout(s, 1000));
}
let done = {}; for (let i = 0; i < 10; i++) { try { done = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/crawl.json"), "utf8")).done; break; } catch { await new Promise(s => setTimeout(s, 3000)); } }
const fresh = [...out].filter(([t]) => !done[t]).sort((a, b) => b[1] - a[1]).map(([t]) => t);
fs.writeFileSync(path.join(ROOT, "data/cache/extra-seeds-wd.json"), JSON.stringify(fresh));
console.log("new entry points (not yet crawled):", fresh.length, "of", out.size);
