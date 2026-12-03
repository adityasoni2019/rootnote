// Apply an audience result (data/cache/audience.json from scripts/audience.mjs) to an EXISTING build, without rebuilding:
//   data/artists.json        -> each scanned artist gets its `audience` record
//   app/data/genre.json      -> "und" (who sits in the Underrated circle)
//   app/data/d/<b>.json      -> each scanned artist's compact audience field (the inspector line)
// Nothing else changes: artists, links, sources and core.js stay byte-identical. build.mjs writes the same fields (same functions)
// on a full rebuild; this is for shipping the circle on top of a build that must not be regenerated (e.g. while the link audit
// waits for approval, 2026-12-03).
//   node scripts/audience-apply.mjs [path/to/audience.json]      (default data/cache/audience.json)
import fs from "node:fs";
import path from "node:path";
import { FAMILIES } from "./genres.mjs";
import { artistAudience, shardAudience, underratedIndex } from "./audience.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const AUD = JSON.parse(fs.readFileSync(process.argv[2] || path.join(ROOT, "data/cache/audience.json"), "utf8"));
const aFile = path.join(ROOT, "data/artists.json"), gFile = path.join(ROOT, "app/data/genre.json"), dDir = path.join(ROOT, "app/data/d");
const A = JSON.parse(fs.readFileSync(aFile, "utf8")), G = JSON.parse(fs.readFileSync(gFile, "utf8"));
if (G.pf.length !== A.length) throw new Error(`genre.json covers ${G.pf.length} artists, data/artists.json ${A.length}: rebuild first`);
let set = 0;
for (const a of A) { delete a.audience; const au = artistAudience(AUD.byQid[a.ids?.wikidata || "name:" + a.name], AUD); if (au) { a.audience = au; set++; } }
G.und = underratedIndex(A, G.pf, FAMILIES, AUD);
// shards: a[i] = [genres, wikiTitle, qid, listen?, aud?]  (scripts/lazy.mjs)
const core = fs.readFileSync(path.join(ROOT, "app/data/core.js"), "utf8"), bucket = +(core.match(/"bucket":(\d+)/) || [])[1] || 16;
let shards = 0;
for (const f of fs.readdirSync(dDir).filter(f => /^\d+\.json$/.test(f))) {
  const p = path.join(dDir, f), sh = JSON.parse(fs.readFileSync(p, "utf8")); let changed = false;
  for (const [i, x] of Object.entries(sh.a)) {
    const aud = shardAudience(A[+i].audience), base = x.slice(0, 4);
    const next = aud ? [base[0], base[1], base[2], base[3] || 0, aud] : base[3] ? base : base.slice(0, 3);
    if (JSON.stringify(next) !== JSON.stringify(x)) { sh.a[i] = next; changed = true; }
  }
  if (changed) { fs.writeFileSync(p, JSON.stringify(sh)); shards++; }
}
fs.writeFileSync(aFile, JSON.stringify(A, null, 1));
fs.writeFileSync(gFile, JSON.stringify(G));
console.log({ artists: A.length, withAudience: set, shardsUpdated: shards, bucket, underrated: G.und.n });
