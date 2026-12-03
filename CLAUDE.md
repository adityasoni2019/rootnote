# Rootnote — session entry point

Rootnote is a website that maps **musical lineage**. Every artist is a node. Every artist they say inspired them is a **parent** node, and that parent's inspirations are **grandparents**, and so on back through the generations. **Every edge has a real, linkable source.** No sources means no edge.

Working name: **Rootnote** (a music term, plus *roots*/ancestry, plus *note* as in footnote/citation). It can be renamed.

## Read these in order at the start of every session
1. `docs/PROGRESS.md`: where we are, what's next, open decisions. **Always update it before ending a session.**
2. `docs/PLAN.md`: vision, phases, tech stack, Pareto rules for how far the graph grows.
3. `docs/DATA_MODEL.md`: the JSON schema. Data in `data/` must conform to it.
4. `docs/SOURCING_POLICY.md`: what counts as a valid source and how research is done. **Non-negotiable.**
5. `docs/DESIGN_DIRECTIONS.md`: the 15 UI concepts and which ones the user approved.

## Hard rules
- **Never invent a fact, quote, URL, date, or relationship.** If a source can't be found and opened, the edge doesn't exist. Leave it out, or put it in `data/frontier.json` as `unverified` (never shown in the UI).
- Every `influence` record needs at least one `sourceId`, and every source needs a URL that was actually fetched during research. Store the verbatim excerpt that supports the claim.
- **No generations in the UI.** The product is a node graph: click to reveal links in the chosen direction (Influenced by / Influenced).
- **Lens views sit on top of the graph and never change it.** Genres, River and Atlas live in `app/lens.js` + `app/lens.css`. They talk to the graph only through `window.RN` (set at the end of `app.js`). Genre families are defined in `scripts/genres.mjs`: fix taxonomy there, never in the app.
- Mockups in `design/concepts/` use **illustrative placeholder relationships**, not verified data. Never copy them into `data/`.
- Front-end only for now. Static JSON in `data/` is the database. A backend is Phase 3+ and only if needed.
- Keep the progress log current so the next session doesn't have to redo work.
- **App data is lazy-loaded. Always.** The only way to update what the app shows is `node scripts/build.mjs`, which writes `app/data/core.js` (first paint: names, origins, link counts) and `app/data/d/<bucket>.json` (genres, links out, excerpts, verified passages) via `scripts/lazy.mjs`. Never write a monolithic bundle or put excerpts in core. `validate.mjs` fails if `app/data.js` exists, core.js passes its size budget, or shards are missing. A new field the inspector needs goes in the shards; a new field the canvas or search needs on first paint goes in core (mind the budget).

## Commands
```
node scripts/crawl.mjs 2 1400   # BFS from data/seeds.json: expand pages up to depth 2, max 1400 pages (resumable, cached)
node scripts/build.mjs          # crawl output + data/curation.json -> data/{artists,influences,sources}.json + app/data/ (lazy: core.js + d/<bucket>.json)
node scripts/validate.mjs       # schema + integrity checks (exit 1 on error)
node scripts/recall-audit.mjs 400 7   # random cached musician pages: cited influence sentences the rules still MISS (hand-review the list, then add rules + tests)
node scripts/test-extract.mjs   # direction-rule regression tests. Run after ANY change to extract.mjs; add a case for every bug found in an audit
node scripts/serve.mjs          # THE APP: http://localhost:5173 (no-cache; reload to see new builds)
node scripts/test-links.mjs     # tests for the player's "Open in" links. Run after any change to app/links.js
node scripts/autobuild.mjs 3    # rebuild every 3 min while crawlers run, so the local app grows live
node scripts/wikidata.mjs       # Wikidata "influenced by" (P737) statements that carry a real reference
node scripts/verify.mjs         # open every cited article on the web (archive fallback); confirm claims verbatim -> tier A/B
node scripts/research.mjs --lane=yt|web   # open-web research: YouTube transcripts / Brave search -> verbatim claims (resumable)
node scripts/manual.mjs         # resolve hand-researched claims in data/manual.json (use scripts/grab.mjs <url> names... to find verbatim sentences)
node scripts/places.mjs         # Wikidata place of formation / birth + coordinates for every artist (Atlas view; resumable)
node scripts/wdgenres.mjs       # Wikidata genres for artists whose infobox lists none (resumable)
node scripts/listen.mjs         # Wikidata Apple Music / Spotify / Deezer artist IDs for the music player (resumable)
node scripts/xwiki.mjs fr|it|es|pt [list|fetch|extract]   # influence claims from other-language Wikipedias, same rules (cited sentence, musician link); build.mjs merges data/cache/xwiki-*.json by Wikidata QID
node scripts/coverage.mjs       # where the graph is thin
node scripts/audience.mjs targets|wd|wt|sp|yt|mb|site|decide [--family=rock]   # the Underrated circle: Spotify/YouTube audience for EVERY artist in a family (rules: SOURCING_POLICY "Audience counts"). PAUSED at 598 (PROGRESS.md)
node scripts/audience-apply.mjs [audience.json]   # put an audience result into the existing build without rebuilding
#   all families: targets --family=all --skip=rock (Rock is frozen) ... decide --merge=data/cache/audience-frozen-2026-12-03.json. Hand verdicts: data/audience-review.json
node scripts/test-audience.mjs  # audience parsing / name matching / verdict tests. Run after ANY change to audience.mjs
node scripts/discover.mjs       # EXPERIMENTAL, not merged: new links from opened articles (audit was ~45% wrong; needs work)
```
To re-run extraction after changing rules in `scripts/extract.mjs`: delete `data/cache/crawl.json` and run crawl again. Wikitext stays cached, so only new titles hit the network.

## Layout
```
CLAUDE.md                 ← you are here
docs/                     ← plan, data model, sourcing policy, design directions, progress log
data/                     ← the dataset (JSON). Source of truth.
  seeds.json              ← the starting artists (proposed; awaiting user approval)
  artists.json            ← nodes
  influences.json         ← edges (influencer → influenced), each with sourceIds
  sources.json            ← citations (url, outlet, date, type, excerpt, archive link)
  frontier.json           ← research queue + unverified leads (never rendered)
  curation.json           ← manual rejects (edges/artists) applied by build.mjs
  cache/                  ← wikitext cache + crawl state (not committed; regenerable)
scripts/                  ← wiki.mjs (API + cache), extract.mjs (rules), crawl.mjs, build.mjs, validate.mjs
app/                      ← THE APP: index.html, styles.css, app.js (graph), lens.js + lens.css (Genres / River / Atlas views), player.js + player.css (music player),
                            links.js + open.js + open.css ("Open in" Spotify / YouTube Music / Apple Music),
                            vendor/ (Natural Earth country shapes), data/ (generated, lazy: core.js on first paint, d/<bucket>.json on click,
                            genre.json + geo.json when a lens view opens)
design/concepts/          ← 15 look-and-feel concepts (index.html is the gallery); the picks were 01, 02 and 04
```
