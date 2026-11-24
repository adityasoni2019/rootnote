// Streaming-service IDs for every artist, so the app can play their music. Facts come from Wikidata, never from name guessing:
//   P2850 Apple Music artist ID  -> 30-second previews via the iTunes Lookup API (played in the app's own player)
//   P1902 Spotify artist ID      -> Spotify's embeddable artist player (full tracks when the listener is signed in to Spotify)
//   P2722 Deezer artist ID       -> kept for completeness / link-out
// Output: data/cache/listen.json  { byQid: { Q..: { am, sp, dz } }, done: {Q..:1} }  (resumable)
//   node scripts/listen.mjs
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const OUT = path.join(ROOT, "data/cache/listen.json");
const A = JSON.parse(fs.readFileSync(path.join(ROOT, "data/artists.json"), "utf8"));
const st = fs.existsSync(OUT) ? JSON.parse(fs.readFileSync(OUT, "utf8")) : { byQid: {}, done: {} };
const save = () => { fs.writeFileSync(OUT + ".tmp", JSON.stringify(st)); fs.renameSync(OUT + ".tmp", OUT); };
const all = [...new Set(A.map(a => a.ids?.wikidata).filter(q => /^Q\d+$/.test(q || "")))];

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
const KEY = { P2850: "am", P1902: "sp", P2722: "dz" };
const OK = { am: /^\d+$/, sp: /^[0-9A-Za-z]{22}$/, dz: /^\d+$/ };
const todo = all.filter(q => !st.done[q]);
console.log(todo.length, "artists to look up");
for (let i = 0; i < todo.length; i += 300) {
  const batch = todo.slice(i, i + 300);
  // preferred-rank statements first (wdt: is truthy = best rank only)
  const rows = await sparql(`SELECT ?a ?pp ?id WHERE {
    VALUES ?a { ${batch.map(q => "wd:" + q).join(" ")} }
    VALUES ?pp { wdt:P2850 wdt:P1902 wdt:P2722 }
    ?a ?pp ?id . }`);
  for (const b of rows) {
    const a = b.a.value.split("/").pop(), k = KEY[b.pp.value.split("/").pop()], id = b.id.value;
    if (!OK[k].test(id)) continue;
    const o = (st.byQid[a] ||= {});
    if (!o[k]) o[k] = id; // several IDs (duplicate service pages) -> keep the first; the app falls back to the next source if it is empty
    else if (o[k] !== id) (o[k + "+"] ||= []).push(id);
  }
  for (const a of batch) st.done[a] = 1;
  if ((i / 300) % 10 === 0) { save(); console.log(i + batch.length, "/", todo.length, "with ids", Object.keys(st.byQid).length); }
  await new Promise(s => setTimeout(s, 500));
}
save();
const vals = Object.values(st.byQid);
console.log({ artists: all.length, any: vals.length, apple: vals.filter(x => x.am).length, spotify: vals.filter(x => x.sp).length, deezer: vals.filter(x => x.dz).length });
