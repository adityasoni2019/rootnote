import { getPages } from "./wiki.mjs";
import { influenceCandidates, artistMeta } from "./extract.mjs";
const ts = process.argv.slice(2);
const pages = await getPages(ts);
for (const t of ts) { const p = pages[t]; if (!p) { console.log("MISSING", t); continue; }
  console.log("\n#####", p.title, JSON.stringify(artistMeta(p)));
  for (const c of influenceCandidates(p)) console.log(`${c.dir} [${c.target}] (${c.why}) :: ${c.sentence.slice(0,200)} || ${c.refs[0]?.outlet||c.refs[0]?.raw?.slice(0,40)} ${c.refInferred?'(inferred)':''}`);
}
