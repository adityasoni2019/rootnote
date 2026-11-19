// Discover NEW influence links from the articles verify.mjs has already opened (offline: reads data/cache/pages).
// A link is created only when a sentence explicitly states influence ("influenced by", "grew up listening to", ...)
// and names a known artist after the trigger, AND the article is about the influenced artist (headline area or
// same/previous sentence). Stores the verbatim sentence + URL. Output: data/cache/discover.json
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const D = f => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const artists = D("artists.json"), sources = Object.fromEntries(D("sources.json").map(s => [s.id, s])), edges = D("influences.json");
const ver = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cache/verify.json"), "utf8"));
const byId = Object.fromEntries(artists.map(a => [a.id, a]));
// common words that are also artist names: never match these on their own
const STOP = new Set("yes low air can free japan death queen boston kiss heart chicago america europe genesis rush tool live cream traffic family love sublime train garbage bush journey poison suede blur muse texas berlin wire magazine television suicide prince madonna drake future eve seal sting common nas usher brandy monica ciara mya jewel cher pink adele beck moby bjork lorde halsey dido feist sia shakira selena rihanna eminem logic still change girls boys hole lush ride slint can't gold silver earth fire wind rain storm thunder angel angels ghost ghosts spirit soul faith hope crash heaven hell god gods king kings lady man men woman women child children baby".split(" "));
const norm = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").replace(/^the\s+/i, "").trim();
const names = new Map(); // first word (lowercase) -> [{tokens, id}]
for (const a of artists) {
  const n = norm(a.name); const toks = n.split(/\s+/); if (!toks[0]) continue;
  if (toks.length === 1 && (n.length < 4 || STOP.has(n.toLowerCase()))) continue;
  const k = toks[0].toLowerCase(); if (!names.has(k)) names.set(k, []); names.get(k).push({ toks, id: a.id, name: n });
}
const PRE = /\b(?:influenced\s+by|inspired\s+by|influences?\s+(?:include[ds]?|including|like|such\s+as|were|are|was|from|ranging\s+from)|inspirations?\s+(?:include[ds]?|like|such\s+as|were|are)|(?:big|huge|massive|great)\s+fans?\s+of|grew\s+up\s+(?:listening\s+to|on|with)|(?:was|were)\s+listening\s+to\s+(?:a\s+lot\s+of\s+)?|listened\s+to\s+(?:a\s+lot\s+of\s+)?|homage\s+to|indebted\s+to|(?:I|we)\s+(?:really\s+|always\s+)?lov(?:e|ed)\s|obsessed\s+with|turned\s+(?:me|us)\s+on\s+to|heroes?\s+(?:were|was|like|such\s+as|include))/gi;
const pageOf = url => { const f = path.join(ROOT, "data/cache/pages", crypto.createHash("sha1").update(url).digest("hex") + ".txt"); if (!fs.existsSync(f)) return null; const [via, ...r] = fs.readFileSync(f, "utf8").split("\n"); return via === "FAILED" ? null : { via, txt: r.join("\n") }; };
// url -> subjects (influenced artists whose claims cite this page) + outlet
const jobs = new Map();
for (const e of edges) for (const sid of e.sourceIds) for (const c of sources[sid].cites) if (c.url && ver.urls[c.url] && ver.urls[c.url] !== "failed") {
  if (!jobs.has(c.url)) jobs.set(c.url, { subjects: new Set(), outlet: c.outlet }); jobs.get(c.url).subjects.add(e.to);
}
const have = new Set(edges.map(e => e.from + ">" + e.to)), out = new Map();
const rxName = n => new RegExp("(?<![\\p{L}\\p{N}])(?:the\\s+)?" + norm(n).replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\s+/g, "\\s+") + "(?![\\p{L}\\p{N}])", "iu");
for (const [url, j] of jobs) {
  const p = pageOf(url); if (!p) continue;
  const sents = p.txt.split(/(?<=[.!?…])\s+(?=[“"‘'(A-Z0-9])|\n+/u), head = p.txt.slice(0, 900);
  for (const subj of j.subjects) {
    const rs = rxName(byId[subj].name), about = rs.test(head);
    sents.forEach((s, i) => {
      if (s.length < 20 || s.length > 650) return;
      const near = rs.test(s) || rs.test(sents[i - 1] || ""); if (!near && !about) return;
      if (/compar|reminiscent|sounds?\s+like|similar\s+to|in\s+the\s+vein|as\s+influential\s+as/i.test(s) && !/influenced\s+by|inspired\s+by/i.test(s)) return;
      PRE.lastIndex = 0; let m;
      while ((m = PRE.exec(s))) {
        const win = s.slice(m.index + m[0].length, m.index + m[0].length + 170).split(/[.;:!?]/)[0];
        const words = win.match(/[\p{L}\p{N}'’&.\-]+/gu) || [];
        for (let w = 0; w < words.length; w++) {
          const cands = names.get(norm(words[w]).toLowerCase()); if (!cands) continue;
          for (const c of cands) {
            const seg = words.slice(w, w + c.toks.length).map(norm);
            if (seg.length !== c.toks.length || seg.some((t, k) => t.toLowerCase() !== c.toks[k].toLowerCase())) continue;
            if (!/^[\p{Lu}0-9]/u.test(words[w]) && !/^the$/i.test(words[w - 1] || "")) continue; // names must be capitalised in the text
            if (c.id === subj) continue;
            const k = c.id + ">" + subj; if (have.has(k)) continue;
            const passage = s.trim().slice(0, 420), tier = /[“”"]/.test(passage) ? "A" : "B";
            if (!out.has(k) || (tier === "A" && out.get(k).tier === "B")) out.set(k, { from: c.id, to: subj, passage, via: p.via, url, outlet: j.outlet || new URL(url).hostname.replace(/^www\./, ""), tier });
          }
        }
      }
    });
  }
}
const list = [...out.values()];
fs.writeFileSync(path.join(ROOT, "data/cache/discover.json"), JSON.stringify(list));
console.log({ pagesScanned: jobs.size, newLinks: list.length, A: list.filter(x => x.tier === "A").length, B: list.filter(x => x.tier === "B").length });
