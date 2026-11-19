// Targeted hand research: ONE Tavily search for an artist, open the results, print influence sentences for review.
// Accepted claims go into data/manual.json (verbatim excerpt + url), then `node scripts/manual.mjs`.
// usage: node scripts/hunt.mjs "Artist Name" ["extra query words"]
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
try { process.loadEnvFile(path.join(ROOT, ".env")); } catch {}
const [name, extra = "band influences interview inspired by"] = process.argv.slice(2);
const LOG = path.join(ROOT, "data/cache/hunt.json");
const log = fs.existsSync(LOG) ? JSON.parse(fs.readFileSync(LOG, "utf8")) : {};
const q = `${name} ${extra}`;
let urls = log[q];
if (!urls) {
  const r = await fetch("https://api.tavily.com/search", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + process.env.TAVILY_API_KEY }, body: JSON.stringify({ query: q, max_results: 8 }) });
  if (!r.ok) { console.log("tavily", r.status, await r.text()); process.exit(1); }
  urls = (await r.json()).results.map(x => x.url).filter(u => !/wikipedia\.org|spotify|apple\.com|amazon|facebook|instagram|tiktok|x\.com|twitter|discogs|last\.fm|reddit/.test(u));
  log[q] = urls; fs.writeFileSync(LOG, JSON.stringify(log));
}
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";
const first = name.replace(/^The /, "").split(" ")[0];
for (const u of urls) {
  let h = ""; try { const r = await fetch(u, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(15000) }); if (r.ok) h = await r.text(); } catch {}
  if (!h) { console.log(`\n## ${u}\n   (could not open)`); continue; }
  const title = (h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.replace(/\s+/g, " ").trim() || "";
  const t = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<\/(p|div|li|h\d|blockquote)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
    .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&rsquo;/g, "’").replace(/&lsquo;/g, "‘").replace(/&ldquo;/g, "“").replace(/&rdquo;/g, "”").replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&nbsp;/g, " ").replace(/&[a-z]+;/g, " ").replace(/[ \t]+/g, " ");
  const hits = t.split(/(?<=[.!?”])\s+|\n+/).map(s => s.trim()).filter(s => s.length > 30 && s.length < 600 && /influenc|inspir|grew up|obsess|idol|hero|favou?rite|indebted|turned (me|us) on|got (me|us) into|listening to|fan of|the reason/i.test(s));
  console.log(`\n## ${u}\n   ${title.slice(0, 110)}`);
  [...new Set(hits)].slice(0, 14).forEach(s => console.log("   •", s));
}
