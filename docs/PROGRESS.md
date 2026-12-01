# Progress log

_Update this at the end of every session: what was done, current counts, what's next, open questions._

## Current state (2026-11-19, end of session 1)
- **Phase:** 1 and 2 are both under way. The real app exists and runs on real, cited data.
- **App:** `app/` (open `app/index.html`). It's a static node graph built with d3-force. The canvas opens with the 20 seeds. Click a node to reveal its links in the chosen direction: **← Influenced by** (its inspirations) or **Influenced →** (who it inspired). Click any revealed node to keep going. There are **no generations or parent/grandparent labels anywhere** (the user's decision).
  - Inspector, in the Liner Notes style: name, description, genres, the two directional lists with footnote numbers, then "Notes & sources", where every claim shows its verbatim sentence, the Wikipedia section link and the cited article (outlet, date, title, URL, archive).
  - Also: search (⌘K or /) across all artists, D toggles direction, F fits the view, Esc deselects, ↺ goes back to the seeds, light/dark themes, deep links (`#Artist Name`), node dragging, "Reveal all" for nodes with more than 40 links, and "Hide what it revealed".
- **Data:** built by the Wikipedia pipeline (see SOURCING_POLICY, "The v1 pipeline"). All edges are currently **Tier C** (a cited reference sentence). Counts are in "Session history".
- **Design:** the user picked **01 Liner Notes + 02 Signal + 04 Observatory (minus the space theme)**. The app merges them: Liner Notes type, paper and footnotes; Signal's chrome and inspector; Observatory's click-to-reveal.

## Address (2026-12-02): music.adityasoni.me
- The app is live at **https://music.adityasoni.me** (Netlify custom domain; GoDaddy CNAME `music` -> `rootnote-music.netlify.app`; Let's Encrypt certificate, renewed by Netlify). The Netlify site name is still `rootnote-music` and https://rootnote-music.netlify.app still works, so old links are safe. Don't rename the site: the CNAME points at that name.
- The user first asked for rootnote.netlify.app. Someone else owns it (Netlify refused the rename).
- The scripts' User-Agent keeps the netlify.app address on purpose: it still resolves, and it keeps the user's name out of requests to other sites.
- No favicon of our own: Netlify's default shows on the netlify.app address and nothing shows on the new one.

## "Open in" from the player (2026-12-02): shipped
- The user asked to open the song playing in the bar in Spotify, YouTube Music or Apple Music, whichever the listener picks, and to remove the + button and Spotify login (Spotify allows only 5 users).
- `app/links.js` (pure; `node scripts/test-links.mjs`), `app/open.js` + `open.css`. player.js only gained `RN.onTrack` and `RN.player.pause`. The first press asks which service; the choice is remembered (localStorage `rn-open-in`), then one press or **O** opens. Opening pauses the preview.
- **Apple Music is the exact song** (the previews come from there). **Spotify and YouTube Music are filled-in searches**, and the menu says so. There is no open lookup a web page can use; Odesli's free API is closed (401, checked 2026-12-02). Measured: Spotify's first result was the right song and artist for 21 of 22 sampled songs (a few were another recording); YouTube Music's top result was clean for 4 of 7. Exact Spotify links would need a small Netlify function holding a client secret.
- Not checked: the handover to installed phone apps, and Apple links outside the US store (previews use country=US).
- **Parked:** Spotify login and one-press Liked Songs, working against the local stand-in, in `parked/spotify-login/` (files plus `hooks.patch`; setup in its `docs/SPOTIFY.md`). Local only: not committed, and outside `app/`, so it never ships.

## Teachers are influencers (2026-11-25, user decision)
- "Treat the teachers as influencers. If a person is taught by a certain teacher, that person is influenced by that teacher." Before this, 10,756 artists had only teacher links, which the app kept apart: they were missing from the influence counts, the Genres, River and Atlas views, and lineage radio, so they looked disconnected.
- build.mjs now makes **one influence edge per pair**. Teacher evidence merges into it, and `taught: true` records that the source is a teaching statement (64 pairs that had both kinds of link were merged). The app counts every edge as an influence everywhere. Rows say "teacher" or "student", and the evidence card says "taught", so the wording stays faithful to the source.
- Result: 83,058 influence edges (14,992 with teaching evidence). The only artists with no links are the **42 new seeds that have no evidence at all** (Indian Ocean, Bloodywood, Badshah, Diljit Dosanjh, Jovanotti…). Nothing can connect them without a source. They need interview research.

## Growth push toward 100k (2026-11-24, session 3)
- **The user asked for:** about 200 seeds (Indian, Italian, French, Sufi, ghazal) and a recursive crawl of influences until no more turn up, with a goal of 50k and then 100k artists.
- **Seeds:** `data/seeds.json` now has 199. The original 20 are unchanged, and 179 were added with a `scene` field (India 67, Sufi & qawwali 20, Ghazal 15, Italy 39, France 38). Every one was checked as a Wikipedia musician page. The app's landing ring still shows only the original 20 (`HOME` in build.mjs). The scene seeds are crawl roots.
- **Recursive crawl** (`crawl.mjs 60 2000000`): the English Wikipedia closure had **already converged**. 201,350 pages are processed and 161,647 musician pages known; the seeds added only 10 new pages and 3 claims. Every seed's ancestry was already crawled. The limit is evidence (cited influence sentences), not seeds.
- **Guru–shishya lineages:** extract.mjs gained the phrasings "learnt from", "received training from", "taleem", "shagird / shishya / disciple of", "ganda bandhan", "initiated into music by", "his guru was" and "his disciples include". Three audits (45, 40, 40 random teacher claims) drove fixes for relatives and appositives ("X, the father of [[Y]]"), "Guided by Voices" read as "guided by", institutions and gharanas as teachers, recordings ("learned from a tape of"), shared surnames ("Krishna Chandra Dey" vs Manna Dey) and "who taught <subject>". Re-extraction removed about 820 old teacher claims that were wrong and added about 600 new ones. test-extract now has 72 cases.
- **Other-language Wikipedias** (`scripts/xwiki.mjs`, see SOURCING_POLICY): French 2,472 edges (344 artists with no English page), Italian 1,024, Spanish 743 and Portuguese 627. Musicians found only on another Wikipedia link there ("Wikipedia (fr)").
- **Curation:** concept pages that had slipped in as artists are rejected (Electronic dance music, Opera, Program music, Pulitzer Prize for Music, AllHipHop, Ultimate Guitar, Tastemaker Music). Artists with two titles for one QID are merged in build.
- **Result:** **35,269 artists · 83,122 links** (from 33,889 · 78,553).
- **Why not 100k, measured:**
  1. Accepting uncited Wikipedia influence sentences would add about 27% more claims (10% sample: 9,256 vs 7,282) and about 25% more artists, so roughly 42k. It breaks the sourcing rule and needs the user's decision.
  2. Wikidata P737 covers only about 2,300 musicians in total.
  3. More languages (de, ja, ru, nl, pl, sv) would add a few hundred artists each.
  4. The realistic routes past 50k are licensed editorial data (AllMusic "Influencers / Followers", Tier B; scraping is against their terms) or open-web interview research at scale with a paid search API (research.mjs lanes exist, but Brave's free tier throttles them).

## Music player (2026-11-24, session 3)
- The user asked to "play some of their best music on the website itself" for every band. `app/player.js` and `app/player.css` add this on top of everything, talking to the graph only through `window.RN` (`RN.onInspect`, `RN.playing`, `RN.player`).
  - **Sources:** `scripts/listen.mjs` takes streaming IDs from Wikidata: Apple Music P2850 (7,628 artists), Spotify P1902 (11,652) and Deezer P2722 (13,060). They ship in the shards as `listen`. At runtime the iTunes Lookup API (CORS, no key) returns the artist's songs in Apple's popularity order with 30-second previews.
  - **No Apple ID:** iTunes Search by exact name. It's accepted only if exactly one artist matches, or exactly one matches and its genre agrees. It's rejected when the genres disagree, and it's always labelled "matched by name" in the UI.
  - **No previews:** if the artist has a Spotify ID, Spotify's embedded artist player opens automatically (full songs if the listener is signed in to Spotify), with a YouTube search link as the last resort.
  - Deezer previews were rejected: the Deezer API returns empty results from India ("open": false).
  - **UI:**
    - **Inspector:** a "Listen" block with the top 5 (up to 10) songs and artwork, "Play top tracks", "Lineage radio" (one song from the artist, then one from each of its top 24 influences, or the artists it influenced, following the direction toggle) and "Full songs on Spotify".
    - **Bottom bar:** artwork, title, artist plus context ("influenced Radiohead"), previous/play/next, seek, source link, queue popover and close. Also Media Session (OS media keys), Space to play/pause, a fade-in, and a pulsing ring on the playing node in the graph. On mobile it becomes a compact bar with a progress line.
    - **Lens views:** "Play the scene" on genres, "Play the family", "Play <city>/<country>" on the Atlas, "Play this route" and "Play this crossing" on the River, and Play / Lineage radio in the artist panels. Each plays one song from each of up to 30 artists, most cited first.
  - Track lists are cached in localStorage for 4 days, and iTunes requests are queued 320 ms apart with backoff.
- The header no longer shows the teacher-link count.
- Next ideas: Apple Music IDs from MusicBrainz url-rels (P434 MBID to music.apple.com) to cut name matching; a "now playing" chip in the Genres and Atlas canvases.

## Genre & geography views (2026-11-23, session 3)
- **Checkpoint before this work:** tag `checkpoint-2026-11-23-pre-genre`, branch `checkpoint/pre-genre-features`, GitHub release "Checkpoint: working build before genre features". To return there: `git checkout checkpoint/pre-genre-features`.
- The user picked feature mocks **01 Genre Galaxy, 07 Atlas, 17 Genre River** ("I'm really interested in genre segregation"). All three were built into the real app as views next to the graph (top bar: Graph · Genres · River · Atlas). The graph itself is unchanged; its only additions are an optional **Genre colour** toggle and inspector links (genre chips open Genres, origin opens the Atlas).
  - **Genres:** about 25k artists drawn as dots (canvas), circle-packed by family, then genre, then artist, so cluster size is the count. Bridges show influence volume between families. Click a family to see its genres, what it draws from and feeds into, a decade histogram and its most-cited artists. Click a genre (or use the "Find a genre" box) for where it comes from, what it fed into, the genres it's often tagged alongside, the artists who shaped the scene, and the earliest on record. Click an artist to draw its links across the galaxy.
  - **River:** a Sankey of sourced links between families, with an across/including-within toggle and era filter (by the influenced artist's start decade). Click a family to open its genres ("What Metal is made of" / "Where Blues went"). Click a ribbon to list every link.
  - **Atlas:** artists placed by formation place or birthplace, coloured by each place's dominant genre family. Shows cross-border routes, busiest country routes, and scenes with a genre mix per city. Click a place, country or route. Searching an artist maps where its influences came from or went (follows the direction toggle). There's a genre filter too.
  - Deep links: `#/genres/Shoegaze`, `#/genres/family/Metal`, `#/river/into/Metal`, `#/atlas/Seattle`, `#/atlas/country/Japan`.
- **Data:** genre taxonomy in `scripts/genres.mjs` (15 families, 97.4% of tag occurrences mapped). `scripts/wdgenres.mjs` added Wikidata genres for 4,175 artists with no infobox genres. Now 25,186 of 33,889 artists have a family. `scripts/places.mjs` placed 31,780 artists in 8,159 places and 236 countries (4.4k known only to country level, drawn as dashed rings). New lazy files are `genre.json` (137 KB gzipped) and `geo.json` (223 KB gzipped). `core.js` is unchanged and validate checks both files.
- Next ideas: an era slider on the Atlas, genre tags on graph search results, and a hand audit of the family assignments for the 200 most-connected artists.

## Growth push (2026-11-20, session 2): target 20,000 artists. REACHED: 20,321 live at 12:45
- The user wants 20,000 artists, each with a real source behind it. They also want research **beyond Wikipedia**. Netlify CD from `main` works: each push is live in about 1–2 minutes. `scratchpad/pusher.sh` validates, commits and pushes every 30 min.
- **The biggest unlock: Wikimedia's 2026 rate limits.** An API client without contact info in its User-Agent gets 10 requests a minute; a compliant one gets 200. All scripts now send `RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote)`, which the user approved. `wiki.mjs` paces at about 130 a minute and `albums.mjs` at about 40, so together they stay under 200. Never run more than about 3 Wikipedia clients at once.
- **Entry points:** `wdseeds.mjs` takes ~97k bands and musicians from Wikidata SPARQL (enwiki article, 4+ sitelinks, most-linked first) and writes `extra-seeds-wd.json`. `crawl.mjs --extra` reads that first, then `extra-seeds.json` from `categories.mjs`, and checks each seed is a musician while crawling (no up-front fetch). Yield is about 16 graph artists per 100 pages early on, then declines. The crawl saves atomically every 10 batches.
- **Album articles** (`albums.mjs`): sentences like "The album was influenced by [[X]]"<ref> credit the album's artist. Same reference rule; state is in `data/cache/albums.json` and `build.mjs` merges it. About 88% correct in a 25-claim audit.
- **Open web:** Tavily is the only search API (free plan, 1,000 searches a month; no other paid keys are coming). The automatic extractor was only about 50–65% correct on open-web and YouTube pages. So **web and YouTube claims need an "ok" verdict in `data/reviews.json`** (`scripts/review.mjs list|ok`) before `build.mjs` will use them. Tavily is for targeted gaps only: `scripts/hunt.mjs "Artist"` runs one search, opens the pages and prints candidate sentences. Reviewed claims go to `data/manual.json`. URLs must be https or `validate.mjs` fails, and a failing validate blocks the auto-push.
- **Quality fixes this session:** 42 concept pages (Melody, Clef, West Side Story…) were tagged as artists; `conceptDesc` in extract.mjs now filters them and build.mjs drops them retroactively. Extractor fixes, each with a regression case: "influence on him is X" direction; a new clause where the subject acts ends the trigger's reach; hyphenated "X-influenced". **After the crawl finishes, run `node scripts/reextract.mjs`** to apply the fixes to pages crawled before them, then rebuild.
- Sampled accuracy: about 90% for crawl claims from well-known artists, about 95% for less-known, about 88% for album claims. Every link carries a source.
- Still running when this was written: `crawl.mjs 1 300000 both --extra` (log `crawl-wd1.log`) on 74k less-known artists; then reextract, build, validate and push run automatically (log `data/cache/reextract.log`). `albums.mjs wd` is working through 172k album articles (state in `albums.json`, resumable with `node scripts/albums.mjs run`). The YouTube lane keeps collecting claims, which sit unpublished until reviewed (`node scripts/review.mjs list`).
- Forces panel: `.forces{display:grid}` overrode `[hidden]`. Fixed, and it now has a minimise button, closes on Esc and remembers its state.

## 30k push (2026-11-20, session 2, afternoon): REACHED, 33,546 artists live
- **Teacher/mentor links** are a separate link type (user decision: "a separate thing, like teacher/mentor, not influence"). The extractor's `teach` triggers (studied under/with, pupil/student/protégé of, mentored by, lessons from, his teachers included, her students included, taught X to) emit `rel: "teacher"`. build.mjs keeps them as separate edges (`rel`, id prefix `tch-`, bundle field [4] = 1). The app draws them dashed and lists them under "Teachers & mentors" / "Students". Tab counts are influences only. They are only published while `data/cache/teachers-ok` exists, so delete it to pull them if an audit fails. The last audit was about 90% correct; the remaining patterns are covered by regression tests.
- **Record producers count as artists now.** artistMeta used to reject "record producer" (Timbaland, Max Martin, Rick Rubin) unless the description also said singer, rapper and so on.
- `wdseeds.mjs --all`: 827 musician occupations and 474 group classes, batched 40 per query, gave 14.9k new entry points. `albums.mjs wd songs` added 101k song/single articles after the albums. Albums alone contributed about 1,400 artists that no other source reaches.
- Hand research (`hunt.mjs` with Tavily, about 60 searches used) covered Fred again.. and Passenger (11 and 19 influences), plus Glass Animals, Caribou, Overmono, Daniel Caesar, Rex Orange County, Jamie xx, Kaytranada, ODESZA, Bonobo, Adrianne Lenker, Men I Trust, Imagine Dragons, Lewis Capaldi, Flume, Teddy Swims, Djo, Dijon, Nilüfer Yanya, Ezra Collective, Jacob Collier, Kamasi Washington and Tyler Childers. Lead with WebSearch/Tavily, open the page, quote it verbatim. Video transcripts: `.venv/bin/yt-dlp` subs plus a timestamped excerpt.
- The extractor now rejects sentences tagged {{citation needed}} (they used to borrow the next sentence's citation; this is how DJ Shadow → Passenger got in).
- **Lazy loading (2026-11-21):** the 24.7 MB `app/data.js` (7.9 MB compressed) is retired. `build.mjs` now writes `app/data/core.js` (4.2 MB raw, 1.1 MB compressed) plus 2,119 shards in `app/data/d/` (16 artists each, every incident link with its sources). The app fetches a shard when an artist or link is opened. `validate.mjs` enforces the layout. Next: if core.js grows past its budget, move descriptions into the shards.

## Sources now in use (2026-11-20)
1. **Wikipedia sentences that carry a citation** (crawl.mjs/extract.mjs) give Tier C, with the cited article shown.
2. **Wikidata P737 statements that carry a reference** (wikidata.mjs): ~1,200 links, referencing YouTube interviews, Rolling Stone, AllMusic, Pitchfork, artist sites and others. References that point back to Wikipedia are excluded.
3. **The cited articles themselves, on the open web** (verify.mjs): opens all ~6,500 cited URLs, falling back to the Internet Archive when a link is dead. A link is confirmed only if a **direction-correct** passage is found verbatim in the article and the article is about the influenced artist. That upgrades it to **A** (quoted, the artist's own words) or **B** (the outlet states it).
4. **Discovery of new links from opened articles** (discover.mjs) is **not merged**. Its audit was ~45% wrong: common words ("the band", "London", "Culture") matched as artists, and "Bands influenced by X!" was read backwards. It needs name disambiguation (exact-case, multi-word, or already linked from the article) before use.

5. **Open-web research lanes** (research.mjs, running): `--lane=yt` searches YouTube (interviews, "What's in my bag", favorite albums, podcasts ≥6 min), pulls transcripts with yt-dlp (in `.venv/`), and extracts first-person statements linked to the exact second. `--lane=web` runs Brave search with forward and reverse queries, opens the pages, and extracts direction-correct statements. Both resolve unknown names to new artists only through a Wikipedia musician page. **Limits found:** DuckDuckGo, Yahoo, Genius and the Guardian (test key retired) block or refuse keyless access. Brave throttles hard (429, so one query per 25 s plus 10-minute cooldowns). YouTube yield is low with the strict transcript rules (first trial: 3 claims, all wrong; after tightening, 2 claims from 10 artists, both correct).
6. **Hand research** (`data/manual.json` → `scripts/manual.mjs` → build): web search, then open the page with `scripts/grab.mjs`, then record the verbatim sentence. Done for the zero-coverage seeds Mitski, Tame Impala, Bon Iver and Fred again.. (12 claims).
- **To scale the open web, the user needs to decide on a search API key** (Brave Search API, Google Programmable Search, or SerpAPI). Keyless search can't do ~6,600 artists × several queries in a reasonable time.
- `scripts/coverage.mjs` reports artists with no influences or descendants, per seed.

## Running locally
`node scripts/serve.mjs` → http://localhost:5173. The user wants the local app, not the artifact, as the main way to view it. Run `autobuild.mjs` alongside the crawlers.
The app now has a **Forces** panel (link distance, repel, elasticity, centre pull, node spacing, presets) built in a side task.

## Quality
- Audit 1 (45 random claims): 3 errors. Fixed: genres and scenes counted as artists, and "inspired by the death of".
- Audit 2 (40 random claims): 6 errors, all one pattern ("Many artists have cited Prince as an influence, including X" was read backwards). Fixed with a rule: if the "as an influence" tail sits between the verb and the link, the link is the one who was influenced.
- Audit 3 (35 claims, depth-3 build): 1 error ("Extended technique" counted as an artist), so ~97%.
- Audit 4 (35 claims, the 4,203-artist build): 9 errors. The cite rule overcorrected ("Basement have cited numerous bands as influences, including X" read backwards). Fixed: when the "as influence(s)" tail precedes the link, the **object of "cited"** decides the direction (subject name, "the band", "them" or "her" means rev, otherwise fwd). Also fixed: links across a `;` clause boundary, TV producers and other non-musicians, "genres" plural, and nested triggers. That build was **not published**; it was recrawled with the fixes.
- Audit 5 (30 links confirmed by verify.mjs): 6 bad passages (tour lists, a member of a different group). Tightened: influence wording within 90 chars of the name, sentences ≤420 chars, and the passage must name the influenced artist nearby or be in first person in an article about them. Rescanned offline with `verify.mjs --rescan`. Re-audit: ~29/30 good.
- The first Wikipedia crawl ran out of reachable artists at depth 8 (5,688 pages). Growth continued from 526 Wikidata-only entry points (`crawl.mjs 4 14000 both --extra`, which uses data/cache/extra-seeds.json).
- `scripts/test-extract.mjs` holds 16 regression cases, one per bug class found so far.
- Put any bad edges in `data/curation.json`. Re-audit after every rule change.

## Next steps (in priority order)
1. **Audit** the latest build (≥50 random edges). Put bad edges in `data/curation.json` and fix any rule classes in `extract.mjs`.
2. **Tier upgrades:** for the seeds' direct influences, open the cited URLs (`cites[].url`), copy the artist's words verbatim, and add Tier A/B sources. Start with Cigarettes After Sex.
3. **Coverage gaps:** artists whose pages lack influence prose get few links (Four Tet, Fred again.., Frank Ocean). Research them from interviews directly.
4. **Grow:** `node scripts/crawl.mjs 4 6000` for deeper coverage. Data is already sharded (see lazy loading above).
5. **App:** port to Vite + React + TS when the features settle (PLAN §5). Add an edge evidence drawer when a link is clicked, a path finder ("how is A connected to B"), and a canvas renderer if more than ~1500 nodes are visible.
6. Phase 3: a "Report a bad link" button.

## Decisions made
- Working name **Rootnote**.
- Pure node graph with no generation concept. Directions are "Influenced by" and "Influenced".
- Seeds approved: the 20 in `data/seeds.json`.
- Data is flat, normalized JSON (DATA_MODEL.md). The app reads `app/data/core.js` at boot and lazy-loads `app/data/d/<bucket>.json` shards, both generated by `build.mjs` via `scripts/lazy.mjs`.
- The v1 bulk data comes from Wikipedia sentences that carry citations. It's labeled Tier C and shows the underlying cited article. The upgrade path to A/B is documented.

## Links
- Concept gallery artifact (private): https://claude.ai/artifact/3NywTgXZnGhRdKj239yvWj
- App artifact (private): https://claude.ai/artifact/MaCq9LsSBFqD4FysX1sdPe (republish from `app/index.html` with `root: app` and files styles.css, app.js, and the app/data/ folder)

## Session history
- **2026-11-19:** Wrote the plan, data model, and sourcing policy. Proposed seeds. Built the 15 UI concepts and the gallery.
- **2026-11-19 (round 2):** The user said round 1 read as wireframes and asked for finished visuals without reading. Rebuilt all 15 at full craft and made the gallery image-first. Feedback to remember: show, don't tell.
- **2026-11-19 (round 3):** The user picked 01, 02 and 04, dropped generations, and asked for the real app plus an extensive dataset. Built the Wikipedia pipeline (wiki/extract/crawl/build/validate), ran two audits with rule fixes, and crawled to depth 3. Built the app and published v1 (1,456 artists · 2,234 links · 625 cited sentences, 3 audits, latest ~97% precision). Started a larger two-direction crawl (`crawl.mjs 5 2500 both`); depth-3 state saved as `data/cache/crawl-d3.json`.

## Genres is the default view (2026-11-25)
Tabs are ordered Genres · Graph · River · Atlas. With no hash the site opens on Genres; Graph keeps "#/graph" (or "#Artist Name") so reloads stay there.

## Arijit Singh web research (2026-11-25)
Hand research via Tavily, restricted to Indian press (TOI, Filmfare, Indian Express, News18, Rolling Stone India…), every excerpt re-fetched and checked verbatim, recorded in data/manual.json.
- New: Lata Mangeshkar → Arijit (TOI ×2). Arijit → Asees Kaur, Armaan Malik (TOI + Indian Express), Stebin Ben (Filmfare), Anurag Saikia (TOI).
- Side edges from the same interviews: Noor Jehan → Asees Kaur; Sonu Nigam, KK, Atif Aslam → Stebin Ben; Papon → Anurag Saikia.
- Found but NOT addable (no English Wikipedia page, so no node): teachers Rajendra/Birendra/Dhirendra Prasad Hazari, percussionist Anand Chatterjee, THEMXXNLIGHT, sister Amrita Singh. Rejected as non-musical or too weak: Tagore (ideology/literature), Sourav Ganguly, Rahat Fateh Ali Khan "admires", "favourite music directors", fan sites (wikibio "Coldplay favourite band", musicgoln "Mohit Chauhan, Atif Aslam").

## Seeded web research: Arijit Singh lineage, John Rai, Mantra Band (2026-11-25)
- `scripts/lineage.mjs <seed-id> <n>` walks outward from a seed (both directions, breadth-first), runs 2 Tavily searches per artist over a fixed list of press domains (Indian, Pakistani, Nepali, international), and writes candidate sentences that name the artist + another known musician next to influence wording to data/cache/lineage-<seed>-cands.jsonl. **It never writes data.** Each candidate is read by hand; accepted ones go through `scripts/accept.mjs`, which re-opens the URL and only adds the claim to data/manual.json if the excerpt is found on the page.
- manual.json can now name an artist with no English Wikipedia page by Wikidata QID (`"nodes": {"Q…": {label, kind, origin, xwiki: "ne:…"}}`); first use: **Mantra Band** (Q6752179, Darjeeling; Nepali Wikipedia page).
- Seeds: John Rai (John Chamling Rai) and Mantra Band added at the user's request. build.mjs now marks every seeds.json entry as a seed (by title, or `qid`); crawl.mjs skips QID-only seeds.
- Downstream leads with no Wikipedia/Wikidata entry are recorded here, not added: Educators (Darjeeling) bassist learned "listening to … Mantra"; THEMXXNLIGHT ← Arijit; Arijit's teachers the Hazari brothers.
- Results (2026-11-26), 9 rounds: 291 artists researched outward from Arijit Singh (≈640 Tavily searches; ≈230 left this month), 225 claims accepted after re-checking each page, 98 failed the re-check or could not be opened (NYT paywall, etc.) and were dropped. Site went 35,273 → 35,299 artists, 83,068 → 83,195 influences. Arijit: 5,885 → 5,907 ancestors; descendants unchanged at 6 (the singers who credit him mostly have no Wikipedia/Wikidata page).
- Yield fell from ~25 claims/100 searches near Arijit to ~5 once the walk reached Western classical/folk (already well covered by Wikipedia) and the last South-Asia-only round (`--region=south-asia`) mostly re-confirmed edges Wikipedia already had. Next lever is not more searches but allowing press-only nodes (no Wikipedia/Wikidata) — needs a user decision.

## Extraction recall fix (2026-11-26, user: "Enter Shikari's page lists 12 influences you haven't logged")
- Cause: not Wikipedia, the rules. `scripts/recall-audit.mjs` on 400 random cached musician pages: 44 cited influence sentences extracted, 37 missed (about two-thirds real). Missed phrasings: "influences … include", "as two of his inspirations", "as other major / vocal influences", "took inspiration from", "studied harmony and composition with", "was taught singing by", "name X as influences", "Among her influences, X cites", "whom they describe as influences", "X was one of his favorite singers", "has been called an influence by", "would also inspire", "X-influenced songs", "music is drawn from".
- Direction bugs fixed (live, wrong): "a major influence on his songwriting … X being key influences on him" (Enter Shikari → The Beatles); "cited <surname> as an influence, including X" read as X → subject when only the surname was used (Peter Green, Ricky Martin, Steven Wilson, Cliff Burton… 625 links reversed to the right direction).
- New guards: comparisons ("compared to", "drawn comparisons", "similar to") never count; ";" and "but also stated" end a list; a link naming an institution ("the Vatroslav Lisinski music school") is not a person; bare "drawn from" ("a band drawn from mutual friends") is not influence; possessive/standalone rules for surnames.
- test-extract.mjs: 72 → 131 cases. Each rule change was checked on 3–4k-page random samples (old vs new rules); new links ≈ 90% correct by hand review, residual errors mostly pre-existing.
- Re-extracted all 201,479 cached pages, crawled the ~180 newly linked artists. Result: claims 75,040 → 81,511; site 35,299 → 36,420 artists, 83,195 → 88,381 influences (≈ 625 reversed links corrected, ≈ 520 wrong old links dropped).
- Known remaining misses (next pass): sentences whose influence list sits after a quote or in a following sentence ("When asked about her influences, she said, 'From Little Richard…'"), "studied with him" (pronoun teacher), group names abbreviated (LH&R).
