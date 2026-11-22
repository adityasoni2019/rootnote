// Where each artist is from, with coordinates, for the Atlas view. Facts come from Wikidata:
//   groups  -> P740 location of formation, else P19
//   persons -> P19 place of birth, else P740
//   no place with coordinates -> P495 country of origin / P27 citizenship (country-level, marked prec:"country")
// Country = the place's current country (P17 statement with no end date P582).
// Output: data/cache/places.json  { byQid: { Q..: {p, name, lat, lon, cq, country, prop, prec} }, done: {Q..:1} }  (resumable)
//   node scripts/places.mjs          fetch everything still missing
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const OUT = path.join(ROOT, "data/cache/places.json");
const A = JSON.parse(fs.readFileSync(path.join(ROOT, "data/artists.json"), "utf8"));
const st = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { byQid: {}, done: {}, done2: {} };
st.done2 ||= {};
const save = () => { fs.writeFileSync(OUT + ".tmp", JSON.stringify(st)); fs.renameSync(OUT + ".tmp", OUT); };
const kindOf = {}; for (const a of A) if (a.ids?.wikidata) kindOf[a.ids.wikidata] = a.kind;
const all = Object.keys(kindOf).filter(q => /^Q\d+$/.test(q));

async function sparql(q) {
  for (let i = 0; i < 8; i++) {
    let r;
    try { r = await fetch("https://query.wikidata.org/sparql", { method: "POST", headers: { "User-Agent": UA, Accept: "application/sparql-results+json", "Content-Type": "application/x-www-form-urlencoded" }, body: "query=" + encodeURIComponent(q) }); }
    catch (e) { await new Promise(s => setTimeout(s, 10000 * (i + 1))); continue; }
    if (r.ok) return (await r.json()).results.bindings;
    const wait = Math.max(+(r.headers.get("retry-after") || 0), 10 * (i + 1));
    console.log("SPARQL", r.status, "retrying in", wait, "s"); await new Promise(s => setTimeout(s, wait * 1000));
  }
  throw new Error("SPARQL failed repeatedly");
}
const v = (b, k) => b[k]?.value ?? null, qid = u => u?.split("/").pop();
const pt = s => { const m = /Point\(([-\d.eE]+) ([-\d.eE]+)\)/.exec(s || ""); return m ? [+m[2], +m[1]] : null; };
const LBL = `SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". ?p rdfs:label ?pLabel . ?c rdfs:label ?cLabel }`;
const CUR = `OPTIONAL { ?p p:P17 ?cs . ?cs ps:P17 ?c . FILTER NOT EXISTS { ?cs pq:P582 [] } }`;

// pass 1: city-level places
const todo = all.filter(q => !st.done[q]);
console.log("pass 1:", todo.length, "artists to look up");
for (let i = 0; i < todo.length; i += 250) {
  const batch = todo.slice(i, i + 250);
  const rows = await sparql(`SELECT ?a ?pp ?p ?pLabel ?coord ?c ?cLabel WHERE {
    VALUES ?a { ${batch.map(q => "wd:" + q).join(" ")} }
    VALUES ?pp { wdt:P740 wdt:P19 }
    ?a ?pp ?p . ?p wdt:P625 ?coord . ${CUR} ${LBL} }`);
  const cand = {};
  for (const b of rows) {
    const a = qid(v(b, "a")), prop = qid(v(b, "pp")), c = pt(v(b, "coord")); if (!c) continue;
    (cand[a] ||= []).push({ p: qid(v(b, "p")), name: v(b, "pLabel"), lat: c[0], lon: c[1], cq: qid(v(b, "c")), country: v(b, "cLabel"), prop });
  }
  for (const a of batch) {
    st.done[a] = 1; const cs = cand[a]; if (!cs) continue;
    const want = kindOf[a] === "group" ? ["P740", "P19"] : ["P19", "P740"];
    cs.sort((x, y) => want.indexOf(x.prop) - want.indexOf(y.prop) || (y.cq ? 1 : 0) - (x.cq ? 1 : 0));
    const best = cs[0]; if (!best.cq) { best.cq = best.p; best.country = best.name; } // the place is itself a country
    st.byQid[a] = { ...best, prec: "place" };
  }
  if ((i / 250) % 8 === 0) { save(); console.log(i + batch.length, "/", todo.length, "placed", Object.keys(st.byQid).length); }
  await new Promise(s => setTimeout(s, 600));
}
save();
// pass 2: country-level fallback for artists with no placed city
const todo2 = all.filter(q => !st.byQid[q] && !st.done2[q]);
console.log("pass 2:", todo2.length, "artists with no place; trying country of origin / citizenship");
for (let i = 0; i < todo2.length; i += 300) {
  const batch = todo2.slice(i, i + 300);
  const rows = await sparql(`SELECT ?a ?pp ?p ?pLabel ?coord WHERE {
    VALUES ?a { ${batch.map(q => "wd:" + q).join(" ")} }
    VALUES ?pp { wdt:P495 wdt:P27 }
    ?a ?pp ?p . ?p wdt:P625 ?coord . FILTER NOT EXISTS { ?p wdt:P576 [] }
    SERVICE wikibase:label { bd:serviceParam wikibase:language "en,mul". ?p rdfs:label ?pLabel } }`);
  const cand = {};
  for (const b of rows) { const a = qid(v(b, "a")), c = pt(v(b, "coord")); if (c) (cand[a] ||= []).push({ p: qid(v(b, "p")), name: v(b, "pLabel"), lat: c[0], lon: c[1], prop: qid(v(b, "pp")) }); }
  for (const a of batch) {
    st.done2[a] = 1; const cs = cand[a]; if (!cs) continue;
    cs.sort((x, y) => (x.prop === "P495" ? 0 : 1) - (y.prop === "P495" ? 0 : 1));
    const b = cs[0]; st.byQid[a] = { ...b, cq: b.p, country: b.name, prec: "country" };
  }
  save(); console.log("pass 2:", i + batch.length, "/", todo2.length);
  await new Promise(s => setTimeout(s, 600));
}
save();
const vals = Object.values(st.byQid);
console.log({ artists: all.length, placed: vals.length, cityLevel: vals.filter(x => x.prec === "place").length, countries: new Set(vals.map(x => x.cq)).size, places: new Set(vals.map(x => x.p)).size });
