// Resolve data/manual.json artists against Wikipedia (must be a musician page) -> data/cache/manual-resolved.json
import fs from "node:fs";
import path from "node:path";
import { getPages } from "./wiki.mjs";
import { artistMeta } from "./extract.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const M = JSON.parse(fs.readFileSync(path.join(ROOT, "data/manual.json"), "utf8"));
// an artist with no English Wikipedia page may be named by Wikidata QID ("Q6752179"); its label, kind, origin and other-language
// Wikipedia page come from data/manual.json "nodes" (hand-checked), and it becomes "Label [Q…]" like other no-English-page nodes
const QN = M.nodes || {}, isQ = t => /^Q\d+$/.test(t), qKey = q => QN[q].label + " [" + q + "]";
const titles = [...new Set(M.claims.flatMap(c => [c.from, c.to]))].filter(t => !isQ(t)), pages = await getPages(titles), artists = {};
for (const [q, n] of Object.entries(QN)) artists[qKey(q)] = { isArtist: true, shortDesc: n.desc || "", kind: n.kind || "group", origin: n.origin || null, activeFrom: n.activeFrom || null, genres: n.genres || [], wikidata: q, noWiki: true, label: n.label, xwiki: n.xwiki || null, input: q };
for (const t of titles) { const p = pages[t]; const m = p && artistMeta(p); if (!p || !m.isArtist) { console.log("NOT A MUSICIAN PAGE, skipped:", t); continue; } artists[p.title] = { ...m, wikidata: p.wikidata, input: t }; }
const res = t => isQ(t) ? (QN[t] ? qKey(t) : undefined) : pages[t]?.title;
const claims = M.claims.map(c => ({ ...c, from: res(c.from), to: res(c.to) })).filter(c => artists[c.from] && artists[c.to]);
fs.writeFileSync(path.join(ROOT, "data/cache/manual-resolved.json"), JSON.stringify({ artists, claims }));
console.log({ artists: Object.keys(artists).length, claims: claims.length });
