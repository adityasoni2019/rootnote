// Static production build for hosting (Netlify): app/ -> dist/ with a full HTML document shell.
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const SRC = path.join(ROOT, "app"), OUT = path.join(ROOT, "dist");
fs.rmSync(OUT, { recursive: true, force: true }); fs.mkdirSync(OUT, { recursive: true });
for (const f of fs.readdirSync(SRC)) if (!f.startsWith("_")) fs.copyFileSync(path.join(SRC, f), path.join(OUT, f));
const html = fs.readFileSync(path.join(SRC, "index.html"), "utf8");
fs.writeFileSync(path.join(OUT, "index.html"), `<!doctype html>\n<html lang="en">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">\n<meta name="description" content="Rootnote: an interactive map of musical influence. Every link is quoted and cited.">\n</head>\n<body>\n${html}\n</body>\n</html>\n`);
console.log("dist/ ready:", fs.readdirSync(OUT).join(", "));
