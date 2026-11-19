# Rootnote

An interactive map of musical influence. Click any artist to reveal who inspired them (**Influenced by**) or who they inspired (**Influenced**), then keep clicking outward. Every link carries its evidence: the exact sentence, where it was found, and the source it cites.

## Run it
```
node scripts/serve.mjs      # http://localhost:5173
```
Production build (what Netlify runs): `node scripts/dist.mjs` → `dist/`.

## How the data is built
The pipelines are in `scripts/`. The rules are in `docs/SOURCING_POLICY.md` and the progress log is in `docs/PROGRESS.md`.
- **Wikipedia:** sentences that explicitly state an influence and carry a citation. The direction-aware rules are in `extract.mjs`, with regression tests in `test-extract.mjs`.
- **Wikidata:** "influenced by" statements that carry their own reference.
- **Open web:** the cited articles are opened and the claim confirmed verbatim (`verify.mjs`). YouTube interview transcripts and web search are also used (`research.mjs`), plus hand research (`data/manual.json`).

Evidence tiers: **A** means the artist's own quoted words, **B** means the outlet states it, **C** means a cited reference work.

## Licensing of quoted material
Excerpts from Wikipedia are © Wikipedia contributors, CC BY-SA 4.0, linked to their source article. Short excerpts from cited articles and videos are quoted for verification and link to the original.
