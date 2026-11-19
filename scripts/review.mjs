// Review open-web / YouTube claims (research.mjs) before they can become edges. Verdicts live in data/reviews.json.
// usage:
//   node scripts/review.mjs list [n=60]      print the next n unreviewed claims as a numbered batch (saved to data/cache/review-batch.json)
//   node scripts/review.mjs ok 0,3,5-9       mark batch items ok; every other item in the batch is marked rejected
//   node scripts/review.mjs stats
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const RF = path.join(ROOT, "data/reviews.json"), BF = path.join(ROOT, "data/cache/review-batch.json");
const R = fs.existsSync(RF) ? JSON.parse(fs.readFileSync(RF, "utf8")) : { note: "", verdicts: {} };
const key = c => c.from + ">" + c.to + ">" + c.url;
const claims = [];
for (const lane of ["web", "yt"]) {
  const f = path.join(ROOT, `data/cache/research-${lane}.json`); if (!fs.existsSync(f)) continue;
  try { for (const c of JSON.parse(fs.readFileSync(f, "utf8")).claims || []) claims.push({ ...c, lane }); } catch {}
}
const [cmd = "stats", arg] = process.argv.slice(2);
if (cmd === "list") {
  const batch = claims.filter(c => !R.verdicts[key(c)]).slice(0, +(arg || 60));
  fs.writeFileSync(BF, JSON.stringify(batch.map(key)));
  batch.forEach((c, i) => console.log(`${i} ${c.from} -> ${c.to} | ${c.lane} | ${(c.title || "").slice(0, 50)} | ${c.url.replace(/^https?:\/\/(www\.)?/, "").slice(0, 50)}\n    ${c.excerpt.replace(/\s+/g, " ").slice(0, 260)}`));
} else if (cmd === "ok") {
  const batch = JSON.parse(fs.readFileSync(BF, "utf8")), ok = new Set();
  for (const part of (arg || "").split(",").filter(Boolean)) { const [a, b] = part.split("-").map(Number); for (let i = a; i <= (b ?? a); i++) ok.add(i); }
  const by = "claude-in-session " + new Date().toISOString().slice(0, 10);
  batch.forEach((k, i) => { R.verdicts[k] = { v: ok.has(i) ? "ok" : "rejected", by }; });
  fs.writeFileSync(RF, JSON.stringify(R, null, 1)); fs.unlinkSync(BF);
  console.log(`${ok.size} ok, ${batch.length - ok.size} rejected`);
}
const vs = Object.values(R.verdicts);
console.log(`claims ${claims.length} · reviewed ${vs.length} (${vs.filter(v => v.v === "ok").length} ok) · waiting ${claims.filter(c => !R.verdicts[key(c)]).length}`);
