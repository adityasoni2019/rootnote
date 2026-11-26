// Recall audit: on a random sample of cached musician pages, list cited sentences that use influence wording and link
// another known musician, yet produce NO candidate from influenceCandidates(). Prints them for hand review.
// usage: node scripts/recall-audit.mjs [sampleSize=400] [seed=1]
import fs from "node:fs";
import path from "node:path";
import { sentencesOf, plainWithLinks, influenceCandidates } from "./extract.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const N = +(process.argv[2] || 400); let seed = +(process.argv[3] || 1);
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const crawl = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/crawl.json"), "utf8"));
const known = new Set(Object.keys(crawl.artists));
const titles = Object.keys(crawl.artists).filter(() => true);
const pick = []; while (pick.length < N) { const t = titles[Math.floor(rnd() * titles.length)]; if (!pick.includes(t)) pick.push(t); }
const WORD = /influen|inspir|idol|cited .{0,40}as|grew up (?:listening|on)|fan of|favou?rite|studied (?:\w+ ){0,3}(?:under|with)|taught|mentor|pupil|student of/i;
let pages = 0, missSents = 0, hitSents = 0;
for (const t of pick) {
  const f = path.join(ROOT, "data/cache/wikitext", t.replace(/\//g, "_") + ".json"); if (!fs.existsSync(f)) continue;
  const p = JSON.parse(fs.readFileSync(f, "utf8")); if (!p.wikitext) continue; pages++;
  const cands = influenceCandidates(p), got = new Set(cands.map(c => c.sentence));
  for (const s of sentencesOf(p.wikitext).sents) {
    if (!/⟦\d+⟧/.test(s.raw + (s.rest.match(/^[^.]*?⟦\d+⟧/) || [""])[0])) continue;
    const { plain, links } = plainWithLinks(s.raw);
    if (!WORD.test(plain)) continue;
    const mus = links.filter(l => known.has(l.target) || known.has(l.target?.replace(/^./, c => c.toUpperCase())));
    if (!mus.length) continue;
    if (got.has(plain)) { hitSents++; continue; }
    missSents++; console.log(`\n[${t}] ${plain.slice(0, 420)}\n   links: ${mus.map(l => l.target).join("; ")}`);
  }
}
console.log({ pages, sentencesWithCandidates: hitSents, sentencesMissed: missSents });
