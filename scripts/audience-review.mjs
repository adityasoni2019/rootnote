// Hand-review helper for the Underrated circle: lists every underrated artist with the flags that deserve a human look.
//   node scripts/audience-review.mjs            all underrated, flagged ones first
//   node scripts/audience-review.mjs sample 40  a random sample, for an accuracy read
// Flags:
//   YT-ONLY   no Spotify profile linked anywhere: a big Spotify following could be missing from the data
//   LISTENERS Spotify monthly listeners at or above the line (the user's rule is followers; listeners are shown for context)
//   WEAK-LINK the profile was found only through a website or a MusicBrainz name search (not Wikidata / MusicBrainz ID / Wikipedia)
//   NEAR      within 10% of the line
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const AU = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/audience.json"), "utf8"));
const T = new Map(JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/audience/targets.json"), "utf8")).t.map(t => [t.q, t]));
const MB = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/audience/mb.json"), "utf8"));
const th = AU.threshold;
const rows = Object.entries(AU.byQid).filter(([, v]) => v.v === "underrated").map(([q, v]) => {
  const t = T.get(q), sp = v.sp.slice().sort((a, b) => b.n - a.n)[0], yt = v.yt.slice().sort((a, b) => b.n - a.n)[0];
  const flags = [];
  if (!v.sp.length) flags.push("YT-ONLY");
  if (v.sp.some(s => (s.monthly ?? 0) >= th)) flags.push("LISTENERS");
  const via = new Set([...v.sp, ...v.yt].flatMap(z => z.via || []));
  if (via.size && [...via].every(s => s === "website" || (s === "musicbrainz" && MB[q]?.mbids?.some(m => m.via)))) flags.push("WEAK-LINK");
  if ((v.top?.n ?? 0) >= th * 0.9) flags.push("NEAR");
  return { q, t, v, sp, yt, flags };
});
const fmt = n => n == null ? "-" : n.toLocaleString("en");
const line = r => `${r.flags.join(",").padEnd(22)} ${r.t.name.slice(0, 30).padEnd(30)} ${r.t.kind.padEnd(6)} ${String(r.t.from || "").padEnd(4)} | sp ${fmt(r.sp?.n).padStart(6)} (${fmt(r.sp?.monthly)} ml) | yt ${fmt(r.yt?.n).padStart(6)}${r.yt?.topic ? "T" : " "} | ${r.t.desc || ""}`;
if (process.argv[2] === "sample") {
  const n = +process.argv[3] || 40, pick = rows.slice().sort(() => Math.random() - 0.5).slice(0, n);
  pick.forEach(r => console.log(line(r), "\n     ", r.sp?.url || r.yt?.url || ""));
} else {
  rows.sort((a, b) => b.flags.length - a.flags.length || a.t.name.localeCompare(b.t.name)).forEach(r => console.log(line(r)));
  const c = f => rows.filter(r => r.flags.includes(f)).length;
  console.log({ underrated: rows.length, ytOnly: c("YT-ONLY"), listenersOverLine: c("LISTENERS"), weakLink: c("WEAK-LINK"), near: c("NEAR") });
}
