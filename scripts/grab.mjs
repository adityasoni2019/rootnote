// Open a page and print sentences that mention any of the given names together with influence wording.
// usage: node scripts/grab.mjs <url> "Name A" "Name B" ...   (for hand research; record results in data/manual.json)
const [url, ...names] = process.argv.slice(2);
const UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126 Safari/537.36";
let h = ""; for (const u of [url, "https://web.archive.org/web/2024id_/" + url]) { try { const r = await fetch(u, { headers: { "User-Agent": UA } }); if (r.ok) { h = await r.text(); if (h.length > 2000) break; } } catch {} }
const t = h.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/gi, " ").replace(/<\/(p|div|li|h\d|blockquote)>|<br\s*\/?>/gi, "\n").replace(/<[^>]+>/g, " ")
  .replace(/&#(\d+);/g, (m, n) => String.fromCodePoint(+n)).replace(/&#x([0-9a-f]+);/gi, (m, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&rsquo;|&#8217;/g, "’").replace(/&ldquo;/g, "“").replace(/&rdquo;/g, "”").replace(/&amp;/g, "&").replace(/&nbsp;/g, " ").replace(/&[a-z]+;/g, " ").replace(/[ \t]+/g, " ");
console.log("TITLE:", (h.match(/<title[^>]*>([\s\S]*?)<\/title>/i) || [])[1]?.trim(), "| chars", t.length);
for (const s of t.split(/(?<=[.!?”])\s+|\n+/)) if (names.some(n => s.includes(n)) && /influenc|inspir|favou?rite|grew up|listen|love|guiding|hero|obsess|fan|introduc|showed|taught|mentor/i.test(s) && s.length < 500) console.log(" •", s.trim());
