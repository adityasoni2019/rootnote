// Checks data/ against the rules in docs/DATA_MODEL.md. Exit code 1 on any hard error.
import fs from "node:fs";
import path from "node:path";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const load = f => JSON.parse(fs.readFileSync(path.join(ROOT, "data", f), "utf8"));
const A = load("artists.json"), E = load("influences.json"), S = load("sources.json");
const errs = [], warn = [];
const aid = new Set(), sid = new Set(S.map(s => s.id));
for (const a of A) { if (aid.has(a.id)) errs.push("duplicate artist id " + a.id); aid.add(a.id); }
const wd = {}; for (const a of A) if (a.ids?.wikidata) (wd[a.ids.wikidata] ||= []).push(a.id);
for (const k in wd) if (wd[k].length > 1) warn.push("same wikidata " + k + ": " + wd[k].join(", "));
const pairs = new Set();
for (const e of E) {
  if (!aid.has(e.from) || !aid.has(e.to)) errs.push("dangling artist in " + e.id);
  if (e.from === e.to) errs.push("self loop " + e.id);
  if (!e.sourceIds?.length) errs.push("edge without source " + e.id);
  for (const s of e.sourceIds || []) if (!sid.has(s)) errs.push("dangling source " + s + " in " + e.id);
  const k = e.from + ">" + e.to + ">" + (e.rel || "influence"); if (e.rel && !["influence", "teacher"].includes(e.rel)) errs.push("bad rel " + e.rel + " " + e.id); if (pairs.has(k)) errs.push("duplicate pair " + k); pairs.add(k);
}
for (const s of S) {
  if (!s.url?.startsWith("https://")) errs.push("source url not https " + s.id);
  if (!s.excerpt || !s.outlet || !s.type) errs.push("source missing fields " + s.id);
  if (!s.cites?.length) errs.push("source without an underlying citation " + s.id);
}
const tiers = {}; E.forEach(e => tiers[e.tier] = (tiers[e.tier] || 0) + 1);
console.log(`artists ${A.length} · influences ${E.length} · sources ${S.length} · tiers ${JSON.stringify(tiers)} · seeds ${A.filter(a => a.isSeed).length}`);
if (warn.length) console.log("warnings:\n  " + warn.slice(0, 20).join("\n  ") + (warn.length > 20 ? `\n  …${warn.length - 20} more` : ""));
{ // lazy-loading compliance: build.mjs must have written app/data/core.js + shards, never a monolithic bundle
  const { CORE_BUDGET_KB, BUCKET } = await import("./lazy.mjs");
  const appData = new URL("../app/data/", import.meta.url).pathname;
  if (fs.existsSync(new URL("../app/data.js", import.meta.url).pathname)) errs.push("app/data.js exists: the monolithic bundle is retired. Run node scripts/build.mjs (it writes app/data/ lazily)");
  const coreF = appData + "core.js";
  if (!fs.existsSync(coreF)) errs.push("app/data/core.js missing: run node scripts/build.mjs");
  else {
    const kb = fs.statSync(coreF).size / 1024;
    if (kb > CORE_BUDGET_KB) errs.push(`app/data/core.js is ${Math.round(kb)} KB, over the ${CORE_BUDGET_KB} KB first-load budget: move fields into the lazy shards (scripts/lazy.mjs)`);
    const core = JSON.parse(fs.readFileSync(coreF, "utf8").replace(/^[\s\S]*?window\.ROOTNOTE=/, "").replace(/;\s*$/, ""));
    if (core.a.length !== A.length) errs.push(`app/data/core.js has ${core.a.length} artists but data/artists.json has ${A.length}: rebuild`);
    const need = Math.ceil(core.a.length / (core.bucket || BUCKET));
    const { LENS_FILES } = await import("./lazy.mjs");
    for (const f of LENS_FILES) { if (!fs.existsSync(appData + f)) errs.push(`app/data/${f} missing: rebuild`); else { const L = JSON.parse(fs.readFileSync(appData + f, "utf8")); if (L.a.length !== core.a.length) errs.push(`app/data/${f} covers ${L.a.length} artists, core has ${core.a.length}: rebuild`); } }
    if (/genre|geo|"pf"/.test(fs.readFileSync(coreF, "utf8").slice(0, 400))) errs.push("lens data leaked into core.js");
    for (let b = 0; b < need; b++) if (!fs.existsSync(appData + "d/" + b + ".json")) { errs.push(`app/data/d/${b}.json missing: rebuild`); break; }
  }
}
{ // the Underrated circle (scripts/audience.mjs): every verdict must rest on numbers we read, from pages we can link to
  const ok = (n, th) => Number.isFinite(n) && n >= 0 && n < th;
  let under = 0;
  for (const a of A) { const u = a.audience; if (!u) continue;
    if (!["underrated", "known", "unmeasured", "excluded"].includes(u.verdict)) { errs.push(`${a.id}: audience verdict "${u.verdict}"`); continue; }
    if (!/^\d{4}-\d\d-\d\d$/.test(u.checked || "")) errs.push(`${a.id}: audience has no checked date`);
    for (const [k, n] of [["spotify", u.spotify?.followers], ["youtube", u.youtube?.subscribers]]) if (u[k] && !/^https:\/\/(open\.spotify\.com\/artist\/|www\.youtube\.com\/)/.test(u[k].url || "")) errs.push(`${a.id}: ${k} audience without a link`);
    if (u.verdict !== "underrated") continue; under++;
    const firstParty = u.spotify || (u.youtube && !u.youtube.topicChannel) || (u.wikidata || []).some(w => w.platform === "youtube" || w.platform === "spotify");
    if (!firstParty) errs.push(`${a.id}: underrated without a Spotify or YouTube count`);
    if (u.spotify && !ok(u.spotify.followers, u.threshold)) errs.push(`${a.id}: underrated but ${u.spotify.followers} Spotify followers`);
    if (u.youtube && !ok(u.youtube.subscribers, u.threshold)) errs.push(`${a.id}: underrated but ${u.youtube.subscribers} YouTube subscribers`);
    for (const w of u.wikidata || []) if (!ok(w.followers, u.threshold)) errs.push(`${a.id}: underrated but Wikidata records ${w.followers} ${w.platform} followers`);
  }
  const gf = new URL("../app/data/genre.json", import.meta.url).pathname;
  if (fs.existsSync(gf)) { const G = JSON.parse(fs.readFileSync(gf, "utf8"));
    if (G.und) { const set = new Set(G.und.a.map(x => x[0]));
      for (const i of set) if (A[i]?.audience?.verdict !== "underrated") errs.push(`genre.json lists ${A[i]?.id ?? i} as underrated, data/artists.json doesn't`);
      for (const [i, a] of A.entries()) if (a.audience?.verdict === "underrated" && G.und.fam.includes(G.pf[i]) && !set.has(i)) errs.push(`${a.id} is underrated but missing from genre.json`);
      // every artist in a scanned family must have been scanned: no node left out
      const N = "underrated" in G.und.n ? { [G.und.fam[0]]: G.und.n } : G.und.n; // per family index (older files: one family, flat)
      for (const [fi, n] of Object.entries(N)) if (n.scanned < n.family) errs.push(`audience: ${n.family - n.scanned} artists in ${G.fam[fi][0]} have no audience record: run node scripts/audience.mjs targets --family=${G.fam[fi][1]}, then every stage`); } }
  if (under) console.log("underrated artists:", under);
}
if (errs.length) { console.log("ERRORS:\n  " + errs.slice(0, 40).join("\n  ")); process.exit(1); }
console.log("OK");
