// Genres from Wikidata (P136 "genre") for artists whose Wikipedia infobox gave none. build.mjs uses these only when
// the infobox list is empty, and marks the artist genresFrom:"wikidata". Output: data/cache/wdgenres.json (resumable)
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const OUT = path.join(ROOT, "data/cache/wdgenres.json");
const A = JSON.parse(fs.readFileSync(path.join(ROOT, "data/artists.json"), "utf8"));
const st = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { byQid: {}, done: {} };
const save = () => { fs.writeFileSync(OUT + ".tmp", JSON.stringify(st)); fs.renameSync(OUT + ".tmp", OUT); };
const todo = A.filter(a => !(a.genres || []).length && a.ids?.wikidata && /^Q\d+$/.test(a.ids.wikidata) && !st.done[a.ids.wikidata]).map(a => a.ids.wikidata);
console.log(todo.length, "untagged artists to look up");
async function sparql(q) {
  for (let i = 0; i < 8; i++) {
    let r; try { r = await fetch("https://query.wikidata.org/sparql", { method: "POST", headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(q) }); }
    catch (e) { await new Promise(s => setTimeout(s, 10000 * (i + 1))); continue; }
    if (r.ok) return (await r.json()).results.bindings;
    const wait = Math.max(+(r.headers.get("retry-after") || 0), 10 * (i + 1)); console.log("SPARQL", r.status, "retry in", wait); await new Promise(s => setTimeout(s, wait * 1000));
  }
  throw new Error("SPARQL failed repeatedly");
}
for (let i = 0; i < todo.length; i += 300) {
  const batch = todo.slice(i, i + 300);
  const rows = await sparql(`SELECT ?a ?g ?gLabel WHERE { VALUES ?a { ${batch.map(q => "wd:" + q).join(" ")} } ?a p:P136 ?s . ?s ps:P136 ?g . FILTER NOT EXISTS { ?s wikibase:rank wikibase:DeprecatedRank }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en". ?g rdfs:label ?gLabel } }`);
  for (const b of rows) { const a = b.a.value.split("/").pop(), l = b.gLabel?.value; if (l && !/^Q\d+$/.test(l)) { const L = (st.byQid[a] ||= []); if (!L.includes(l)) L.push(l); } }
  batch.forEach(q => st.done[q] = 1);
  save(); if ((i / 300) % 5 === 0) console.log(i + batch.length, "/", todo.length, "tagged", Object.keys(st.byQid).length);
  await new Promise(s => setTimeout(s, 600));
}
save(); console.log({ looked: Object.keys(st.done).length, tagged: Object.keys(st.byQid).length });
