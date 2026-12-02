// Static production build for hosting (Cloudflare Pages; Netlify still builds it too): app/ -> dist/ with a full HTML document shell.
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SRC = path.join(ROOT, "app"), OUT = path.join(ROOT, "dist");
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
fs.cpSync(SRC, OUT, { recursive: true, filter: p => !path.basename(p).startsWith("_") });
const html = fs.readFileSync(path.join(SRC, "index.html"), "utf8");
fs.writeFileSync(path.join(OUT, "index.html"), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="description" content="Rootnote: an interactive map of musical influence. Every link is quoted and cited.">\n</head>\n<body>\n${html}\n</body>\n</html>\n`);
// Response headers, read by both Cloudflare Pages and Netlify. Data files: cache 5 minutes (shard URLs carry ?v=<build date>).
fs.writeFileSync(path.join(OUT, "_headers"), "/data/*\n  Cache-Control: public, max-age=300\n");
// A real "not found" page. Without one, Cloudflare Pages answers every missing path with index.html and status 200.
fs.writeFileSync(path.join(OUT, "404.html"), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1">\n<title>Not found · Rootnote</title>\n<style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 Georgia,serif;background:#ECECE6;color:#141517}main{text-align:center;padding:24px}h1{font-weight:normal;font-size:28px;margin:0 0 8px}a{color:inherit}@media (prefers-color-scheme:dark){body{background:#0C0D0F;color:#E7E8EB}}</style>\n</head>\n<body><main><h1>Nothing here</h1><p>This page doesn't exist. <a href="/">Back to Rootnote</a></p></main></body>\n</html>\n`);
if (!fs.existsSync(path.join(OUT, "data/core.js"))) { console.error("dist: app/data/core.js missing. Run node scripts/build.mjs"); process.exit(1); }
console.log("dist/ ready:", fs.readdirSync(OUT).join(", "), "· shards", fs.readdirSync(path.join(OUT, "data/d")).length);
