// Checks data/ against the rules in docs/DATA_MODEL.md. Exit code 1 on any hard error.
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = f => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const A = load("artists.json"), E = load("influences.json"), S = load("sources.json");
const errs = [], warn = [];
const aid = new Set(), sid = new Set(S.map(s => s.id));
for (const a of A) { if (aid.has(a.id)) errs.push("duplicate artist id " + a.id); aid.add(a.id); }
const wd = {}; for (const a of A) if (a.ids?.wikidata) (wd[a.ids.wikidata] ||= []).push(a.id);
for (const k in wd) if (wd[k].length > 1) warn.push("same wikidata " + k + ": " + wd[k].join(", "));
const pairs = new Set();
for (const e of E) {
  if (!aid.has(e.from) || !aid.has(e.to)) errs.push("dangling artist in " + e.id);
  if (e.from === e.to) errs.push("self loop " + e.id);
  if (!e.sourceIds?.length) errs.push("edge without source " + e.id);
  for (const s of e.sourceIds || []) if (!sid.has(s)) errs.push("dangling source " + s + " in " + e.id);
  const k = e.from + ">" + e.to + ">" + (e.rel || "influence"); if (e.rel && !["influence", "teacher"].includes(e.rel)) errs.push("bad rel " + e.rel + " " + e.id); if (pairs.has(k)) errs.push("duplicate pair " + k); pairs.add(k);
}
for (const s of S) {
  if (!s.url?.startsWith("https://")) errs.push("source url not https " + s.id);
  if (!s.excerpt || !s.outlet || !s.type) errs.push("source missing fields " + s.id);
  if (!s.cites?.length) errs.push("source without an underlying citation " + s.id);
}
const tiers = {}; E.forEach(e => tiers[e.tier] = (tiers[e.tier] || 0) + 1);
console.log(`artists ${A.length} · influences ${E.length} · sources ${S.length} · tiers ${JSON.stringify(tiers)} · seeds ${A.filter(a => a.isSeed).length}`);
if (warn.length) console.log("warnings:\n  " + warn.slice(0, 20).join("\n  ") + (warn.length > 20 ? `\n  …${warn.length - 20} more` : ""));
if (errs.length) { console.log("ERRORS:\n  " + errs.slice(0, 40).join("\n  ")); process.exit(1); }
console.log("OK");
