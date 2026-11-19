// Resolve data/manual.json artists against Wikipedia (must be a musician page) -> data/cache/manual-resolved.json
import fs from "node:fs";
import path from "node:path";
import { getPages } from "./wiki.mjs";
import { artistMeta } from "./extract.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const M = JSON.parse(fs.readFileSync(path.join(ROOT, "data/manual.json"), "utf8"));
const titles = [...new Set(M.claims.flatMap(c => [c.from, c.to]))], pages = await getPages(titles), artists = {};
for (const t of titles) { const p = pages[t]; const m = p && artistMeta(p); if (!p || !m.isArtist) { console.log("NOT A MUSICIAN PAGE, skipped:", t); continue; } artists[p.title] = { ...m, wikidata: p.wikidata, input: t }; }
const claims = M.claims.map(c => ({ ...c, from: pages[c.from]?.title, to: pages[c.to]?.title })).filter(c => artists[c.from] && artists[c.to]);
fs.writeFileSync(path.join(ROOT, "data/cache/manual-resolved.json"), JSON.stringify({ artists, claims }));
console.log({ artists: Object.keys(artists).length, claims: claims.length });
