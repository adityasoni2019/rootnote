// Pull Wikidata "influenced by" (P737) statements between musicians/groups that carry a real reference
// (reference URL P854 or "stated in" P248; statements only "imported from Wikipedia" are excluded).
// Output: data/cache/wikidata.json
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const MUSIC = `{ VALUES ?c { wd:Q215380 wd:Q5741069 wd:Q2088357 wd:Q9212979 wd:Q216337 wd:Q281643 } ?X wdt:P31 ?c } UNION
  { VALUES ?occ { wd:Q639669 wd:Q177220 wd:Q36834 wd:Q753110 wd:Q183945 wd:Q130857 wd:Q2252262 wd:Q855091 wd:Q486748 wd:Q386854 wd:Q584301 wd:Q488205 wd:Q1259917 wd:Q158852 wd:Q806349 wd:Q1415090 wd:Q12800682 } ?X wdt:P106 ?occ }`;
const q = `SELECT DISTINCT ?s ?o ?url ?work ?workLabel ?retrieved ?quote ?sTitle ?oTitle ?sLabel ?oLabel ?sDesc ?oDesc WHERE {
  ${MUSIC.replace(/\?X/g, "?s")}
  ?s p:P737 ?st . ?st ps:P737 ?o .
  ${MUSIC.replace(/\?X/g, "?o")}
  ?st prov:wasDerivedFrom ?r .
  { ?r pr:P854 ?url } UNION { ?r pr:P248 ?work . FILTER NOT EXISTS { ?work wdt:P31 wd:Q10876391 } }
  OPTIONAL { ?r pr:P248 ?work }
  OPTIONAL { ?r pr:P813 ?retrieved }
  OPTIONAL { ?r pr:P1683 ?quote }
  OPTIONAL { ?sa schema:about ?s ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?sTitle }
  OPTIONAL { ?oa schema:about ?o ; schema:isPartOf <https://en.wikipedia.org/> ; schema:name ?oTitle }
  OPTIONAL { ?s schema:description ?sDesc FILTER(LANG(?sDesc) = "en") }
  OPTIONAL { ?o schema:description ?oDesc FILTER(LANG(?oDesc) = "en") }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul" . ?s rdfs:label ?sLabel . ?o rdfs:label ?oLabel . ?work rdfs:label ?workLabel }
}`;
let r;
for (let i = 0; i < 8; i++) {
  r = await fetch("https://query.wikidata.org/sparql", { method: "POST", headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(q) });
  if (r.status !== 429 && r.status < 500) break;
  const wait = Math.max(+(r.headers.get("retry-after") || 0), 15 * (i + 1)); console.log("rate limited, retrying in", wait, "s"); await new Promise(s => setTimeout(s, wait * 1000));
}
if (!r.ok) { console.error("SPARQL failed", r.status, (await r.text()).slice(0, 400)); process.exit(1); }
const j = await r.json();
const v = (b, k) => b[k]?.value ?? null, qid = u => u?.split("/").pop();
const rows = j.results.bindings.map(b => ({ s: qid(v(b, "s")), o: qid(v(b, "o")), sLabel: v(b, "sLabel"), oLabel: v(b, "oLabel"), sTitle: v(b, "sTitle"), oTitle: v(b, "oTitle"),
  sDesc: v(b, "sDesc"), oDesc: v(b, "oDesc"), url: v(b, "url"), work: qid(v(b, "work")), workLabel: v(b, "workLabel"), retrieved: v(b, "retrieved")?.slice(0, 10) || null, quote: v(b, "quote") }))
  .filter(x => x.s !== x.o && x.sLabel && x.oLabel && !/^Q\d+$/.test(x.sLabel) && !/^Q\d+$/.test(x.oLabel));
fs.writeFileSync(path.join(ROOT, "data/cache/wikidata.json"), JSON.stringify(rows));
const pairs = new Set(rows.map(x => x.o + ">" + x.s)), ents = new Set(rows.flatMap(x => [x.s, x.o]));
console.log({ rows: rows.length, edges: pairs.size, artists: ents.size, withUrl: rows.filter(x => x.url).length, withQuote: rows.filter(x => x.quote).length });
