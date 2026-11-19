# Design directions

There are 15 look-and-feel concepts in `design/concepts/` (`index.html` is the gallery). They all show the same screen, the lineage of Cigarettes After Sex plus the evidence behind each connection, using **placeholder data** from `design/concepts/shared/sample.js`.

**Status: decided (2026-11-19).** The user picked **01 Liner Notes, 02 Signal and 04 Observatory**, with the space or constellation theme removed. The app (`app/`) merges them:
- From **01**: Newsreader display type, Instrument Sans for UI, a cool paper ground with cobalt as the single accent, and footnote superscripts linking list rows to numbered notes with verbatim italic quotes.
- From **02**: tool chrome (top bar, ⌘K search, segmented direction switch, right inspector with tabs, zoom controls, legend), JetBrains Mono for data, and the dark theme.
- From **04**: the field of small circular nodes where clicking reveals links. Node size encodes evidence/degree, and the traced links light up (cobalt in light, warm gold in dark). No stars, graticules or space vocabulary.
- Tokens live at the top of `app/styles.css`. Motion: nodes pop in and spring into place, links highlight on hover, and the inspector slides in. Everything respects reduced motion.

| # | Name | Thesis | Type | Mood |
|---|---|---|---|---|
| 01 | Liner Notes | The lineage typeset as sleeve credits, with footnote superscripts linking to a running evidence column | Newsreader · Instrument Sans | Editorial, light |
| 02 | Signal | A signal-flow diagram on an instrument panel. Hover traces a path, and evidence reads out as data | JetBrains Mono · Inter Tight | Technical, dark |
| 03 | Strata | A geological cross-section, one sediment layer per generation, where depth is time | Bricolage Grotesque · Fragment Mono | Tactile, earthy |
| 04 | Observatory | A star atlas, where brightness is the source count and a lineage is a constellation | Spectral · Space Mono | Atmospheric, dark |
| 05 | Swiss Index | An International Style grid, with giant generation numerals and red only on the traced path | Archivo (variable width) | Graphic, light |
| 06 | Groove | A record from above: the focus artist is the centre label and generations are grooves | Familjen Grotesk · DM Mono | Warm, dark |
| 07 | Card Catalog | Library index cards, with generations as drawer dividers and sources as call numbers | Courier Prime · Libre Franklin | Archival |
| 08 | Ledger | Brutalist sortable table of claims, each row expanding to its evidence | Anybody · IBM Plex Mono | Raw, light |
| 09 | Confluence | Sankey watershed, where a stream's width is the weight of evidence | Gloock · Hanken Grotesk | Calm, light |
| 10 | Placard | Museum retrospective: rooms are generations, labels are provenance | Cormorant · Karla | Gallery white |
| 11 | Transit | Transit map: lineages are lines and shared ancestors are interchanges | Overpass · Overpass Mono | Wayfinding |
| 12 | Chronograph | Time axis with a history scrubber; artists placed by start year | Geist · Geist Mono | Product-grade, dark |
| 13 | Riso | Two-colour risograph zine with overprint and grain | Big Shoulders Display · Azeret Mono | Loud, playful |
| 14 | End Credits | The lineage rolls as film credits; pause on a name to see its source | Barlow Condensed · Cormorant Garamond | Cinematic |
| 15 | Roots | Botanical plate: the plant sits above the soil and its ancestors are roots that draw themselves in | EB Garamond · Inconsolata | Natural, light |

## Notes for convergence
- Several concepts work best as **one view inside the product** rather than the whole identity. Examples: 08 Ledger as the "all claims" audit view, 12 Chronograph as a "timeline" toggle, 14 End Credits as a share or intro moment. The final app can have one identity and 2–3 views borrowed from these.
- The hand-placed layouts (11 Transit, 06 Groove) need real automatic layout algorithms to scale to 100+ nodes. Check feasibility before committing to them.
- Motion budget: one signature moment per view (a load sequence or a path trace). Everything else should be quick fades or springs under 300ms. Respect `prefers-reduced-motion`.
