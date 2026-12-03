# Sourcing policy

**The rule:** a relationship appears on Rootnote only if a reader can click through to a real page, podcast, or video and find the claim there. AI recall is not a source, and neither are vibes or the "fans also like" lists on streaming sites.

## Evidence tiers
| Tier | What it is | Examples |
|---|---|---|
| **A: In their own words** | The artist, or a band member, names the influence. | Interviews (print or web), podcasts and radio with a timestamp, video interviews, the artist's own social posts, liner notes, autobiographies |
| **B: Reputable attribution** | An established outlet or critic states the influence as fact or analysis. | Pitchfork, The Guardian, Rolling Stone, NME, The Quietus, Stereogum, NPR, The Wire, AllMusic bios and reviews, label press bios |
| **C: Reference that cites** | An encyclopedic entry whose influence claim carries a citation. | Wikipedia (only when the specific sentence carries a reference). **Follow the citation and log the underlying source instead whenever it can be opened.** |

**Not accepted:** streaming "similar artists" lists, Last.fm tags, user-generated forums or Reddit (unless they link to a primary source, which we then cite), AI-generated summary sites, lyric annotation sites (unless they're quoting a verifiable interview), or anything we couldn't actually open.

## Claim must be explicit
- Accepted: "We were listening to a lot of Mazzy Star when we made the first EP." The artist names an influence.
- Accepted: "Gonzalez has cited Françoise Hardy as an influence." Reputable press attribution.
- Not enough: "fans of Mazzy Star will love this" or "recalls Mazzy Star." That's a comparison, not an influence. A critic's comparison isn't inheritance, so it's rejected.
- Not enough: a cover version alone. Log it as a lead in `frontier.json` and look for an explicit statement.

## Research protocol
1. Search with varied phrasings: `"<artist>" influences interview`, `"<artist>" inspired by`, `"<member name>" grew up listening`, `"<artist>" podcast`, `"<artist>" favorite albums`, and outlet-specific searches.
2. **Open every URL before citing it.** Copy the excerpt **verbatim** from the page. If the page won't load, it isn't cited.
3. Record `publishedOn`, the outlet, and the author. Request or record a Wayback Machine snapshot (`archiveUrl`).
4. For podcasts and videos, record the timestamp and a transcript excerpt.
5. If unsure whether a claim is an influence or just a comparison, leave it out and log it in `frontier.json` as `unverified` with a note.
6. Prefer two independent sources for each Tier B/C edge. One Tier A source is enough.
7. Note dead ends in `artists.research.notes` so the next session doesn't search them again.

## What the UI promises the user
- Every edge shows a tier badge, the number of sources, and an evidence drawer with the outlet, date, excerpt, and a link (plus the archive link).
- Nothing unverified is ever rendered.
- A visible "Report a bad source" affordance (Phase 3).

## The v1 pipeline: Wikipedia sentences with citations (automated, Tier C)
`scripts/crawl.mjs` and `scripts/extract.mjs` build the bulk of the graph from Wikipedia **source text** (wikitext via the API, cached in `data/cache/`, which is not committed):
1. For each artist page, split the prose into sentences and keep those that explicitly state influence. Examples: "influenced by", "influences include", "cited X as an influence", "favourite band", "grew up listening to", and the reverse forms "has influenced", "cited as an influence by".
2. **The sentence must carry a `<ref>`.** We use its own citation, or else the citation that closes its paragraph, which is flagged `citeAttached: "paragraph"`. Sentences without a citation are dropped.
3. The direction comes from the trigger phrase and the link's position. The rule flips when the subject's name sits between the trigger and the link ("music indebted to Deftones, including Glare" means Deftones influenced Glare).
4. Linked pages count as artists only if they carry a musical-artist infobox or a music short description. Genres, albums, songs, films, scenes and labels are rejected.
5. Rejected outright: comparisons ("compared to", "reminiscent of"), negations ("more influenced by X **than** Y"), work-level inspiration ("the film was inspired by…") and event inspiration ("inspired by the death of…").
6. Each edge stores the **verbatim sentence**, the Wikipedia URL with its section anchor, and the **underlying cited source** (outlet, title, date, URL, archive URL). The UI shows all of it.

**Measured precision:** a hand audit of 45 random claims on 2026-11-19 found 3 errors. All three error classes are now fixed in the rules. Re-audit after every rule change, and record the bad edges in `data/curation.json` (`rejectEdges: ["From Title→To Title"]`, `rejectArtists: [...]`). `build.mjs` applies them.

**Upgrade path to Tier A/B:** open the cited URL, copy the artist's own words (A) or the outlet's statement (B) verbatim, and add a `sources.json` record of that type. The edge's tier then becomes the best tier among its sources.

## Other-language Wikipedias (2026-11-24)
`scripts/xwiki.mjs` applies the v1 rules to the French, Italian, Spanish and Portuguese Wikipedias:
- The sentence must state the influence or the teaching explicitly ("influencé par", "influenzato da", "influenciado por", "élève de", "allievo di"...), and it must carry a `<ref>`. A paragraph-closing reference is accepted and flagged, as in English. Text tagged "référence nécessaire", "senza fonte" or "cita requerida" is never used.
- The subject page and the linked page must both be musicians. That means a music infobox on that wiki, or a musician already in the published English graph (matched by Wikidata QID). The French visual-artist infobox ("Infobox Artiste") is **not** a music template.
- Rejected: comparisons, negations, works ("the album/tour/single/musical was inspired by"), events ("inspired by the death of / relationship with"), relatives and appositives ("trained by X, the father of [[Y]]"), "fan of the group, including X" (the list is the fans), relative clauses before reverse triggers ("artists who influenced his style, including X"), and new clauses.
- The excerpt is stored verbatim in its language. The source links to the exact section of that Wikipedia, and the cited reference is shown (short-form citations like `{{harvsp|Besse|2012|p=59}}` are rendered as "Besse, 2012, p. 59"). Tier C.
- **Measured precision** (random samples, hand-checked, 2026-11-24): Italian 38/40, then 32/35 after fixes; French 40/45 before the painter-infobox fix, about 37/40 after; Spanish 27/28; Portuguese 25/28. Each error class found was fixed in the rules before the final run.

## Open-web sources (2026-11-20)
- **YouTube transcripts:** accepted when the video is about the artist (their name is in the title or channel) and the statement uses strong wording ("influenced by", "inspired by", "my biggest influence", "grew up listening to", "big fan of") followed closely by the artist name. Interviewer speech ("your ...") is excluded. The tier is A, with a link to the exact timestamp.
- **Articles and interviews found by search:** the same directional rules as verify.mjs. Single-word names that are dictionary words (including plurals and -ed forms) never match on their own. Names must keep their capitalisation in article text.
- **Hand research** goes in `data/manual.json`, with the excerpt copied verbatim from an opened page. An editorial statement ("you can hear Dylan's influence") is B. A quotation of the artist is A. Relationships that aren't influence statements (for example "it introduced him to alternative music, rather than influencing his sound") are **not** recorded.
- Excluded: user-generated sites (Reddit, Last.fm, RateYourMusic), shops, ticketing, lyrics sites, and streaming "similar artists" lists.

## Audience counts: the Underrated circle (2026-12-03)
The user's definition: an artist is **underrated** when they have fewer than **15,000** followers or subscribers on Spotify and YouTube (YouTube Music shows the same channels). Every artist in the family is scanned; none is skipped. `scripts/audience.mjs` does it, and `scripts/test-audience.mjs` holds the rules as tests.
- **Profiles come from links people made, never from a name search's top hit.** In order: Wikidata (P1902 Spotify, P2397 YouTube channel, P11245 YouTube handle), MusicBrainz URL relationships (by the MusicBrainz ID on Wikidata; for an artist without one, a MusicBrainz name search is accepted only when the entry links back to this very Wikidata item or Wikipedia article), the External links section of the artist's Wikipedia article, and links on the artist's official website.
- **Every page we read must carry the artist's name** (Wikidata labels and aliases count, so other scripts match). A profile under another name is kept in the report as a mismatch and never counted.
- **The numbers:** Spotify followers from the public artist page, YouTube subscribers from the channel page, and the follower counts Wikidata records (P8687, latest per platform, with its date). Each number keeps its URL and the date it was read.
- **Verdict:** *known* if any number we hold is 15,000 or more, including a band the artist plays in (a drummer of a famous band is not underrated because his solo page is small). *Underrated* only when every number is under 15,000, at least one of them is a Spotify or YouTube count, and **every linked profile was read**. While any linked page is unread or failed, there is no verdict. An auto-generated YouTube "Topic" channel can count against, never alone for. *Unmeasured* when no profile is linked anywhere: we leave the artist out rather than guess. *Excluded* when the numbers say underrated but the artist isn't a performer (a person whose description names no performing role, like "British record producer").
- **Robots:** open.spotify.com allows its artist pages; www.youtube.com allows /channel/ and /@handle. We never use the paths they disallow (YouTube /results and /youtubei/, Spotify /embed/). One request at a time per site, paced, with our research user-agent. MusicBrainz is kept under one request a second.
- **Empty pages and hand reviews (2026-12-03):** a Spotify page with no monthly listeners and under 100 followers is an empty or duplicate page and measures nothing. A verdict the rules get wrong is corrected in `data/audience-review.json` with a reason; `decide` checks that each entry's QID is the named artist. The performer rule counts classical roles (conductor, singer voices, organist…) and, in Hip hop and Electronic, producers.
- `data/cache/audience/report.csv` lists every scanned artist with its verdict, the reason, each number with its link, and what was tried. `validate.mjs` fails if an underrated artist has a count of 15,000 or more anywhere, has no Spotify or YouTube count, or if any artist in a scanned family has no audience record.
