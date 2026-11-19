// Coverage report: where the graph is thin, so research can target it.
import fs from "node:fs";
const A = JSON.parse(fs.readFileSync("data/artists.json", "utf8")), E = JSON.parse(fs.readFileSync("data/influences.json", "utf8"));
const inn = {}, out = {}; E.forEach(e => { inn[e.to] = (inn[e.to] || 0) + 1; out[e.from] = (out[e.from] || 0) + 1; });
const noInf = A.filter(a => !inn[a.id]).length, noDesc = A.filter(a => !out[a.id]).length, both = A.filter(a => inn[a.id] && out[a.id]).length;
const tiers = {}; E.forEach(e => tiers[e.tier] = (tiers[e.tier] || 0) + 1);
console.log(`artists ${A.length} · links ${E.length} · tiers ${JSON.stringify(tiers)}`);
console.log(`with known influences: ${A.length - noInf} · with known descendants: ${A.length - noDesc} · with both: ${both}`);
console.log("seeds  (influenced by / influenced):");
for (const a of A.filter(a => a.isSeed)) console.log(`  ${a.name.padEnd(24)} ${String(inn[a.id] || 0).padStart(4)} / ${String(out[a.id] || 0).padStart(4)}`);
