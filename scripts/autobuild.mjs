// Rebuild the dataset every N minutes while crawlers/verifier run, so the local app grows live.
// usage: node scripts/autobuild.mjs [minutes=3]
import { execFileSync } from "node:child_process";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const every = +(process.argv[2] || 3) * 60000;
async function once() {
  try {
    const out = execFileSync("node", ["scripts/build.mjs"], { cwd: ROOT, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    const m = out.match(/artists: (\d+),\s*influences: (\d+)/);
    console.log(new Date().toTimeString().slice(0, 8), m ? `artists ${m[1]} · links ${m[2]}` : out.slice(0, 120));
  } catch (e) { console.log(new Date().toTimeString().slice(0, 8), "build skipped (files mid-write), retrying next round"); }
}
await once(); setInterval(once, every);
