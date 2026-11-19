# Plan

## 1. What we're building
A front-end-only website where you start from an artist (for example **Cigarettes After Sex**) and walk *backwards* through the artists who inspired them: parents, grandparents, great-grandparents. You can also walk *forwards* to see who an artist inspired. Every connection shows its evidence: who said it, where, when, the exact words, and a link you can open.

**Two pillars, in priority order. Neither is optional:**
1. **Grounded data.** Every edge is backed by a real, openable source. Trust is the product.
2. **A state-of-the-art UI/UX.** Smooth, restrained motion, its own visual identity, and nothing that looks templated or tacky.

## 1b. Product model (decided 2026-11-19, replaces the generation framing)
- **No parents, grandparents or generations anywhere in the UI.** It's just nodes.
- The canvas opens with the 20 seeds as small circles. Clicking a node reveals its links in the selected **direction**:
  - **Influenced by** (outgoing to inspirations): who inspired this artist.
  - **Influenced** (incoming from descendants): who this artist inspired.
- Clicking any revealed node reveals *its* links in the same way, so you walk the graph as far as you want.
- The chosen design direction merges **01 Liner Notes** (editorial typography, footnoted evidence), **02 Signal** (tool chrome, search, inspector) and **04 Observatory**'s click-to-reveal node field, **without the space theme**.

## 2. Core concepts
| Term | Meaning |
|---|---|
| Node | An artist entity: band, solo artist, singer, producer, DJ, composer, or collective. |
| Influence (edge) | `influencer → influenced`, i.e. A inspired B. Direction always points forward in time. |
| Generation | Distance *upstream* from the artist being viewed. Parent = gen 1, grandparent = gen 2. It's relative to the focused node, not stored. |
| Seed | One of the starting artists the crawl begins from. |
| Evidence tier | How strong the source is (see SOURCING_POLICY). A = the artist's own words, B = reputable press or critic, C = reference work that cites a source. |

The graph is **not a tree**. The Velvet Underground will be a grandparent of dozens of artists. Nodes are global and deduplicated, edges carry the lineage, and cycles are possible (mutual influence between contemporaries) and allowed. The UI computes generations with a breadth-first search from the focused node and assigns each node its *shortest* distance.

## 3. Pareto rules for how far the graph grows
Without limits the graph swallows all of music history within four hops. These rules keep the most signal for the least research:

1. **Depth cap:** 4 generations upstream from each seed in v1 (seed, then parents, grandparents, great-grandparents, great-great-grandparents). It can be raised later.
2. **Per-node expansion cap:** research up to **8 influences** per node. Rank them by evidence strength (Tier A first, then by how many independent sources there are, then how specific the claim is). Lower-ranked influences can still be stored if found, but we don't spend extra research on them.
3. **Expansion threshold:** a node is expanded (its own influences researched) only if it was reached by at least one Tier A or B edge. Tier C-only nodes are shown, but they're leaves.
4. **Convergence priority:** when choosing what to research next, prefer frontier nodes that are already ancestors of more than one seed. They give the most lineage per hour.
5. **Pre-1950 soft stop:** for artists before about 1950, influence claims get thin and folkloric. Store them only with strong sources, and treat them as leaves by default.

Expected v1 size: 20 seeds, about 150–350 nodes, about 400–900 edges, and about 500–1200 sources.

## 4. Phases
- **Phase 0, planning and look (now):** docs, data model, sourcing policy, 15 UI concepts. The user picks 3, then we converge on 1.
- **Phase 1, data v1:** research seeds and gen 1 with full sourcing, then gen 2–4 under the Pareto rules. Add a validation script (`scripts/validate.mjs`) that checks the schema, dangling IDs, edges without sources, and duplicate artists.
- **Phase 2, app v1:** build the chosen direction. Views: Lineage (focused ancestry), Atlas (whole graph), Artist page, Evidence drawer. Search, deep links (`/artist/cigarettes-after-sex`), keyboard navigation.
- **Phase 3, growth:** more seeds, an "add an artist" research workflow, scheduled link-rot checks against archive copies, and possibly a small backend for submissions or moderation.
- **Phase 4 (idea):** audio previews, a "path between two artists" finder, genre overlays, export and share cards.

## 5. Tech stack (proposed; confirm at the start of Phase 2)
- **Vite + React + TypeScript**: static build, deployable anywhere (Vercel, Netlify, GitHub Pages).
- **Graph data:** `graphology`, used in memory for traversal, BFS generations, and pathfinding.
- **Rendering:**
  - Lineage view (about 10–150 nodes): custom SVG or Canvas with a layered layout (`d3-dag` or `elkjs`), so we have full control over the typography and the motion.
  - Atlas view (hundreds to thousands of nodes): `sigma.js` (WebGL) over graphology.
- **Motion:** `motion` (Framer Motion) for UI transitions, plus hand-tuned springs for graph transitions. Respect `prefers-reduced-motion`.
- **Search:** `fuse.js` over artist names and aliases.
- **Data:** JSON files in `data/`, imported at build time. Fine up to about 10k edges. After that, split by shard or move to SQLite/Supabase.
- **No backend in v1.**

## 6. Research workflow (each data session)
1. Pick the next items from `data/frontier.json` (status `queued`, ordered by priority).
2. Search for interviews, podcasts, features, and the artist's own posts. Open each candidate URL and read it.
3. For every claim, create a `source` (URL, outlet, date, type, verbatim excerpt) and an `influence` record.
4. Add any newly discovered influencers to `artists.json` and queue them in `frontier.json` if they're within the Pareto rules.
5. Run validation, then update `docs/PROGRESS.md` with counts and what was done.
