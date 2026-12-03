# Data model

Four flat JSON collections plus a research queue. They're flat and normalized: everything links by ID, and nothing is nested twice. The UI derives generations, the tree, and counts at load time.

IDs are **kebab-case slugs** of the canonical name (`cigarettes-after-sex`, `the-velvet-underground`). If two names collide, add a disambiguator: `low-band-duluth`. Source IDs are `src-` + a short hash or a readable slug (`src-pitchfork-2017-cas-interview`).

---

## `artists.json`
```jsonc
[
  {
    "id": "cigarettes-after-sex",
    "name": "Cigarettes After Sex",
    "aliases": [],                       // alternate spellings and former names, used for search
    "kind": "band",                      // band | solo | singer | producer | dj | composer | collective | duo
    "origin": "El Paso, Texas, US",      // free text, optional
    "activeFrom": 2008,                  // year, optional (used by timeline layouts)
    "activeTo": null,                    // null if still active
    "genres": ["dream pop", "ambient pop"],  // infobox order (most defining first)
    "genresFrom": "wikidata",            // only present when the infobox had none and genres came from Wikidata P136
    "genreFamily": "Rock & indie",       // one of the 15 families in scripts/genres.mjs, or null when untagged
    "place": {                           // where the band formed (P740) or the artist was born (P19), from Wikidata; null if unknown
      "name": "El Paso", "lat": 31.759, "lon": -106.487,
      "country": "United States", "countryId": "Q30", "wikidata": "Q16562",
      "basis": "formed"                  // formed | born | country (only the country is known)
    },
    "ids": {                             // external identifiers, all optional; used to dedupe and link out
      "musicbrainz": "…",
      "wikidata": "Q…",
      "appleMusic": ["…"],               // (artist.wikiTitle may be "fr:Titre" / "it:Titolo" for musicians found only on another Wikipedia)               // Wikidata P2850 (scripts/listen.mjs). The player loads 30-second previews of the top songs
      "spotify": "…",                    // Wikidata P1902. Spotify's embedded artist player
      "deezer": "…"                      // Wikidata P2722 (link-out only; Deezer's API is closed in some countries)
    },
    "isSeed": true,
    "research": {
      "status": "done",                  // queued | in-progress | done | leaf
      "lastResearched": "2026-11-19",
      "notes": ""                        // what was searched, dead ends, so the next session doesn't repeat it
    },
    "audience": {                        // only for artists in a family scripts/audience.mjs has scanned (Rock & indie since 2026-12-03)
      "verdict": "underrated",           // underrated | known | unmeasured | excluded (not a performer)   (rules: docs/SOURCING_POLICY.md, "Audience counts")
      "reason": "largest audience found: Spotify followers 5,245",
      "family": "Rock & indie", "threshold": 15000, "checked": "2026-12-03",
      "largest": { "count": 5245, "what": "Spotify followers" },
      "spotify": { "followers": 5245, "monthlyListeners": 3120, "id": "…", "url": "https://open.spotify.com/artist/…", "checked": "2026-12-03", "foundVia": ["wikidata", "musicbrainz"] },
      "youtube": { "subscribers": 2820, "channelId": "UC…", "topicChannel": false, "url": "https://www.youtube.com/channel/UC…", "checked": "2026-12-03", "foundVia": ["musicbrainz"] },
      "wikidata": [{ "followers": 7720, "platform": "youtube", "date": "2025-03-15", "url": "https://www.wikidata.org/wiki/Q…#P8687" }],
      "viaBand": "The Jam"               // set when the verdict is "known" because of a band the artist belongs to
    }
  }
]
```

## `influences.json` (edges)
```jsonc
[
  {
    "id": "inf-red-house-painters--cigarettes-after-sex",
    "from": "red-house-painters",        // the influencer (upstream, parent)
    "to": "cigarettes-after-sex",        // the influenced (downstream, child)
    "rel": "influence",                  // always "influence": teachers count as influences (user decision 2026-11-25)
    "taught": true,                      // optional: at least one source is a teaching statement ("studied under", "disciple of")
    "claimType": "self-stated",          // self-stated | member-stated | press-attributed | reference
    "tier": "A",                         // A | B | C (strongest of its sources; see SOURCING_POLICY)
    "sourceIds": ["src-…", "src-…"],     // at least 1 required
    "aspect": ["vocals", "mood"],        // optional: what was inherited (sound, songwriting, production, image, vocals, ethos)
    "statedBy": "Greg Gonzalez",         // optional: who made the claim (member name or critic)
    "addedOn": "2026-11-19"
  }
]
```
- Only one edge per `(from, to)` pair. More evidence goes into `sourceIds`.
- `tier` is derived (the best tier among the edge's sources). The validator recomputes it.

## `sources.json`
```jsonc
[
  {
    "id": "src-…",
    "url": "https://…",                  // must have been opened during research
    "archiveUrl": "https://web.archive.org/web/…", // strongly preferred; protects against link rot
    "type": "interview",                 // interview | podcast | video | article | review | book | social | liner-notes | reference
    "outlet": "Pitchfork",               // publication, show, or channel
    "title": "…",                        // the headline as published
    "author": "…",                       // optional
    "publishedOn": "2017-06-12",         // ISO date, or "2017" if only the year is known
    "excerpt": "…",                      // VERBATIM text supporting the claim, at most ~300 chars. For audio/video, a transcript plus a timestamp.
    "timestamp": "00:14:32",             // podcasts and videos only
    "tier": "A",
    "accessedOn": "2026-11-19"
  }
]
```
One source can support several edges (for example, an interview where the artist names five influences).

## `seeds.json`
```jsonc
{ "status": "proposed", "seeds": ["cigarettes-after-sex", "…"] }
```

## `frontier.json` (research queue, never rendered)
```jsonc
[
  {
    "artistId": "the-velvet-underground",
    "depthFromNearestSeed": 2,
    "priority": 0.87,                    // convergence (number of seeds reached) × evidence strength
    "status": "queued",                  // queued | in-progress | done | skipped
    "reason": "ancestor of 3 seeds"
  },
  {
    "lead": "Nico → Cigarettes After Sex",   // an unverified lead: mentioned somewhere but no openable primary or reputable source yet
    "status": "unverified",
    "seenAt": "description of where it was mentioned"
  }
]
```

---

## Wikipedia-derived sources (v1 bulk data)
`sources.json` records made by the pipeline look like this:
```jsonc
{ "id": "src-1a", "type": "reference", "outlet": "Wikipedia", "title": "Cigarettes After Sex", "section": "Musical style and influences",
  "url": "https://en.wikipedia.org/wiki/Cigarettes_After_Sex#Musical_style_and_influences",
  "excerpt": "The band also includes the Cowboy Junkies' album The Trinity Session, Julee Cruise, and Cocteau Twins as influences.",
  "cites": [{ "url": "…", "title": "…", "outlet": "The Echo and Echoplex", "date": "…", "author": null, "archiveUrl": null, "note": null }],
  "citeAttached": "sentence",   // or "paragraph" when the ref closes the paragraph rather than the sentence
  "tier": "C", "accessedOn": "2026-11-19" }
```
One sentence often supports many edges (lists of influences), so a source is shared by every edge it names.

## Derived in the UI (never stored)
- `parents(id)`, `children(id)` from the edges.
- `ancestors(focus, maxDepth)`: the subgraph to lay out.
- `sharedAncestors(a, b)`, `path(a, b)`.
- An evidence badge per edge (tier plus source count).

## Validation rules (`scripts/validate.mjs`, Phase 1)
1. Every `influence.from`/`to` exists in `artists`, and every `sourceId` exists in `sources`.
2. Every influence has at least one source, and no `(from, to)` pair is duplicated. No self-loops.
3. Every source has `url`, `type`, `outlet`, and `excerpt`. `url` is https.
4. Artist IDs are unique. Flag possible duplicates (same wikidata/musicbrainz ID, or very similar names).
5. Recompute `tier`, and print counts by generation and tier.


## Lens data (Genres, River, Atlas views)
`scripts/genres.mjs` folds the 2,500+ raw genre spellings into canonical genres and 15 families. A compound genre belongs to its head noun ("blues rock" is rock, "jazz rap" is hip hop), with explicit overrides where lineage says otherwise (dream pop and jangle pop are indie-rock lineage). An artist's family is a vote over its genres, where earlier tags weigh more.
`scripts/places.mjs` (Wikidata coordinates, cached in `data/cache/places.json`) and `scripts/wdgenres.mjs` (`data/cache/wdgenres.json`) are resumable. `build.mjs` reads both caches. Places and genres are facts about an artist, not influence claims, so they need no edge source. They are still never invented: each comes from a Wikidata statement.
The app gets them as two lazy files, `app/data/genre.json` and `app/data/geo.json` (format in `scripts/lazy.mjs`), fetched only when a lens view opens. They never go in `core.js`.
**The Underrated circle** (2026-12-03): `scripts/audience.mjs` scans every artist of a family on Spotify and YouTube and caches the result in `data/cache/audience.json`; `build.mjs` copies it onto each artist (`audience`, above), into `genre.json` → `und` (who sits in the circle, with their headline numbers) and into each artist's shard (the inspector's audience line). Underrated artists are **moved** into the circle, not copied: they leave their genre circle in the Genres view. Their genre tags don't change.
