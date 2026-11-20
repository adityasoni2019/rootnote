# Build prompt: a book-reference graph with the Rootnote UI

> Paste everything below this line into the new AI. The appendices at the end hold the reference
> app's exact stylesheet and HTML shell, so nothing has to be guessed. Replace `[APP NAME]` with the
> name you choose. The wordmark is two halves, and the second half is set in italic in the accent
> colour, like Root*note*. Examples: Foot*note*, Margin*alia*, Book*roots*.

---

## 0. What you are building, in one paragraph

You are building **[APP NAME]**, a single-page web app that maps the **lineage of books**. Every book
is a node. A book that another book **references** (quotes it, cites it, names it, alludes to it,
or the author says it inspired them) is that book's **parent**. The parent's own references are
grandparents, and so on. The reader starts on a small field of well-known "seed" books. Clicking a
book reveals its parents (or children) around it on a live, physics-driven canvas, and opens a side
panel that reads like the notes at the back of a book: every link is backed by a verbatim quotation
and a clickable source.

The UI and UX must be an **exact replica** of an existing app called Rootnote, which does the same
thing for musicians. Rootnote's layout, typography, colours, motion, interaction rules, keyboard
shortcuts and copy tone are specified below down to the pixel. **Do not redesign anything.** Swap
the domain words (artist → book, band → author, influence → reference, genre → subject) and keep
everything else identical. Where this prompt gives a number, use that number.

## 1. Hard product rules (non-negotiable)

1. **No generations or layers in the UI.** No tree, timeline or "level 1 / level 2" columns. The
   product is a free node graph. You click a node to reveal its links in the chosen direction.
2. **Every edge has a real, linkable source** and a stored verbatim excerpt that supports it. No
   source means no edge. Never invent a quotation, page number, URL, date or relationship. If
   something can't be verified, leave it out.
3. Front end only. The database is static JSON (or one generated JS bundle). No backend.
4. Light theme by default, plus a real dark theme (both are specified below). It must work on a
   phone (bottom-sheet inspector) and with a keyboard.
5. Respect `prefers-reduced-motion`: switch off all transitions and animations.

## 2. Tech stack (match it)

- Plain HTML + CSS + vanilla JS in an IIFE. No framework and no build step for the UI.
- **D3 v7.8.5** from `https://cdnjs.cloudflare.com/ajax/libs/d3/7.8.5/d3.min.js`, for the force
  simulation, zoom/pan, drag and SVG rendering.
- Google Fonts: **Newsreader** (display serif; optical sizes 6–72, weights 300/400, plus italic 300/400),
  **Instrument Sans** (UI sans; 400/500/600), **JetBrains Mono** (numbers and metadata; 400/500).
- Three files: `index.html`, `styles.css`, `app.js`, and a generated `data.js` that sets
  `window.[APPNAME_UPPER] = { built, a, e, s }`.

## 3. Data model (adapted to books)

Keep the compact array-of-arrays bundle so 30k+ nodes load fast.

```
a: books   [ title, isSeries(0/1), authorName, year, subjects("Fiction, Philosophy"), isSeed(0/1),
             shortDesc, wikipediaTitle, wikidataQid ]
e: edges   [ fromIndex, toIndex, [sourceIndex...], [[excerpt, url, outlet, tier]...], relFlag ]
             from = the referenced (older) book, to = the book that references it.
             relFlag 1 = a secondary link type kept apart from references (see §3.2)
s: sources [ page, section, excerpt, cites[[outlet,title,date,url,archiveUrl,author,note]...],
             isParagraphCitation(0/1), kind("wp"|"wd"|"web"|"yt"|"text"), url, verified ]
```

### 3.1 Direction vocabulary (use these exact labels)

| Rootnote (music)                  | [APP NAME] (books)                 |
|-----------------------------------|------------------------------------|
| `← Influenced by`                 | `← References`                     |
| `Influenced →`                    | `Referenced by →`                  |
| "who influenced them"             | "what it references"               |
| "who they influenced"             | "what references it"               |
| artist / band / group             | book / series                      |
| "Band / group" eyebrow            | "Series" eyebrow (else "Book")     |
| origin (country) · since (year)   | author · year                      |
| genre chips                       | subject chips                      |
| "sourced influences"              | "sourced references"               |

`mode = "by"` means show parents (what this book references). `mode = "on"` means show children
(what references this book).

### 3.2 Secondary link type (equivalent of Rootnote's "teacher/mentor")

Rootnote keeps teacher→student links apart from influences. They are dashed on the canvas, listed
under their own heading in the inspector, called "taught" instead of "→", and not counted in
the tab numbers. Give books the same treatment for **"Sequel / same series"** (or **"Responds to /
rebuttal"**; pick one and use it consistently). Label it "continues" instead of "→", the edge card
eyebrow "Sequel / series", and the inspector group headings "Earlier in series" / "Later in series".

### 3.3 Evidence tiers

Shown as tiny mono badges. **A** = the referencing book's own text (verbatim passage with chapter
or page, or the author's own words in an interview or letter). **B** = stated by a reviewer, critic
or publisher. **C** = a cited reference work (Wikipedia sentence that carries a citation, Wikidata
statement with a reference). An edge's tier is the best tier among its confirmed passages, or C if
it has none.

## 4. Screen layout

The whole app is `position:fixed; inset:0`, a CSS grid: row 1 is the top bar (auto height), and row 2 is
`.main` (`minmax(0,1fr)`). The body never scrolls (`overflow:hidden`). Honour `env(safe-area-inset-*)`.

```
┌──────────────────────────────────────────────────────────────────────────────────────────┐
│ Foot*note*  31,204 books · 58,110 sourced references   (← References|Referenced by →)    │
│                                              ( 🔍 Search any book            ⌘K )  ↺  ◐ │
├───────────────────────────────────────────────────────────────┬──────────────────────────┤
│              ( Click any book to reveal what it references )  │ ✕                        │
│   · · · · · · · · · · · dotted-grid canvas · · · · · · · · ·  │ SEED  BOOK  TOLSTOY 1869  │
│            ○        ●  seed                                   │ War and Peace  (40px)     │
│        ○      ○──→──◉ selected (accent)                       │ italic description…       │
│            ○       ○                                          │ (fiction)(history)        │
│                                                               │ [Reveal all 37][Hide…][W↗]│
│                                                               │ References 37 │ Ref'd by 212│
│ [− + Fit Forces] [● seed ○ book, sized by links ◌ more…]      │ rows… notes… method box  │
│                                          84 of 31,204 books…  │                          │
└───────────────────────────────────────────────────────────────┴──────────────────────────┘
```

`.main` is a grid: `minmax(0,1fr) auto` (stage | inspector). The inspector is 440px wide
(`min(440px,100vw)`). It slides in and out by animating `margin-right` to `-min(440px,100vw)` over
`.45s cubic-bezier(.2,.8,.2,1)`. The canvas resizes rather than being covered.

## 5. Design tokens (copy exactly; full CSS in Appendix A)

**Light (default):**
paper `#ECECE6` · paper2 `#E2E2DA` · panel `#F5F5F0` · panel2 `#EEEEE8` · ink `#141517` · ink2 `#3B3D40` ·
muted `#6E7068` · faint `#9A9B93` · rule `#CDCEC5` · edge `rgba(20,21,23,.16)` · **accent / edge-hi `#2340C8`**
(ultramarine) · acc-soft `rgba(35,64,200,.10)` · seed `#141517` · node stroke `#141517` · node fill `#F5F5F0` ·
grid dot `rgba(20,21,23,.08)` · shadow `0 24px 60px -28px rgba(20,21,23,.35)`.

**Dark:**
paper `#0C0D0F` · paper2/panel `#121418` · panel2 `#171A1E` · ink `#E7E8EB` · ink2 `#B9BDC4` · muted `#7E848D` ·
faint `#565C65` · rule `#24282E` · edge `rgba(231,232,235,.13)` · **accent `#E8C47E`** (warm brass) ·
acc-soft `rgba(232,196,126,.12)` · seed `#E7E8EB` · node `#C9CDD3` · node fill `#0C0D0F` · dot `rgba(231,232,235,.06)` ·
shadow `0 24px 60px -28px rgba(0,0,0,.7)`.

Dark applies under `@media (prefers-color-scheme:dark)` guarded by `:root:not([data-theme="light"])`
**and** under `:root[data-theme="dark"]`. The ◐ button toggles `data-theme` and saves it to
`localStorage` (key `[app]-theme`).

**Type roles:**
- `--d` Newsreader: the display voice. Used for the wordmark, inspector title (300, 40px/1,
  -0.025em, `text-wrap:balance`), italic descriptions (italic 300 16px/1.35), list rows (400 17px/1.25),
  quoted excerpts (italic 300 16px/1.42), the edge card title (300 24px), the selected node's
  canvas label (400 19px) and the Forces panel title (400 19px).
- `--t` Instrument Sans: UI. Body is 13px/1.5. Buttons are 500 12px. Eyebrows are 500 10.5px, uppercase,
  letter-spacing .18em.
- `--m` JetBrains Mono: every number and every piece of metadata (stats line, counts, chips, legend,
  `⌘K`, tier badges, "+12" counters).

Aesthetic: **"liner notes" (here: a book's endnotes) on paper**. It should feel editorial and quiet,
with hairline 1px rules, generous whitespace, pill-shaped controls (`border-radius:999px`), 10–14px
radius cards, one accent colour and no gradients. Footnote-style superscript numbers in the accent
colour tie list rows to the notes below.

## 6. Components, top to bottom

### 6.1 Top bar `.bar`
Flex, gap 14px, padding 10px 16px, `background:var(--panel)`, bottom hairline, z-index 5.
1. **Wordmark** `.mark`: `<b>Foot<i>note</i></b>` at Newsreader 400 22px/1, -0.02em, with the italic
   half in the accent colour. Next to it, baseline-aligned, the **stats line** in mono 500 11px muted:
   `31,204 books · 58,110 sourced references · 1,240 series links · 3,901 confirmed in original texts`
   (each clause appears only when its count > 0; numbers use `toLocaleString("en-US")`).
2. **Direction toggle** `.dir`: a segmented pill (1px rule border, 2px padding, paper background) with
   two buttons, `← References` and `Referenced by →`. The active one has `aria-pressed="true"` →
   ink background, panel-coloured text. Inactive is muted. 500 12px, padding 5px 12px. Background
   and colour transitions run over .2s. Tooltips mention the shortcut "(D)".
3. **Search** `.search`: `margin-left:auto; width:min(420px,40vw)`. A pill input (paper background, rule
   border, padding 7px 64px 7px 34px) with placeholder "Search any book". The magnifier icon is
   drawn in CSS, not an icon font: an 11px circle `::before` with a 1.6px muted border, and a 6×1.6px
   handle `::after` rotated 45°. A `⌘K` `<kbd>` sits on the right (mono 11px, 5px radius, panel background).
   On focus, the border turns accent and gains `box-shadow:0 0 0 4px var(--acc-soft)`.
   **Results dropdown** `.results`: 6px below, panel background, 14px radius, shadow, 6px padding, max-height
   60vh. Each result is a 2-column grid button: **title** (500 13.5px), then a small muted line
   (`shortDesc || "Book"` · author), and on the right, vertically centred, mono `214 links`. Selected or
   hovered rows get the acc-soft background. With no hits it shows "No book called “xyz” yet."
4. **Reset** `↺` and **Theme** `◐`: 32px circular icon buttons with a rule border and ink2 glyph. Hover
   darkens the border. Reset tooltip: "Back to the N seeds".

### 6.2 Canvas `.stage`
- Background: a dotted grid made with `radial-gradient(circle at 1px 1px, var(--dot) 1px, transparent 1.3px)`
  at `24px 24px`. Cursor `grab`, and `grabbing` while active. `touch-action:none`.
- A full-size SVG holds a `world` group (zoom transform) with a links layer **under** a nodes layer.
- **Nodes** `g.node` (focusable, `tabindex=0`, `role=button`, `aria-label=title`):
  - radius `r = min(15, 3.6 + sqrt(degree)*0.85) + (seed ? 2 : 0)`.
  - circle `.c`: node-fill with a 1.3px ink stroke. **Seeds** are filled solid ink. The **selected** node
    is filled accent. **Neighbours** of the focused node get a 1.8px accent stroke. Every other node fades to
    opacity .42 while something is focused.
  - `.more` ring: a dashed muted circle (`stroke-dasharray:1.5 3`) at r+4.5. It is shown only if the node
    has neighbours in the current direction that are not on the canvas yet.
  - `.cnt`: mono 9px muted `+12` placed top-left of the node (x=-(r+6), y=-(r+3), anchor end). It is shown
    only on the focused node or on seeds, when there are hidden neighbours.
  - `.lab` label to the right (x=r+6, dy .33em): Instrument Sans 400 12.5px with a 4px paper-coloured
    stroke halo (`paint-order:stroke`) so labels read over lines. Seeds are 500 13px, the selected node is
    **Newsreader 19px**, and neighbours are 13.5px.
  - When more than 70 nodes are visible, hide the labels of non-seed, non-selected nodes whose on-screen
    radius (`r * zoomK`) is < 7.5. Hover, selected and neighbour nodes always show their labels.
  - Entry animation: new nodes "pop" in (`scale .3 → 1`, opacity 0 → 1, .7s
    `cubic-bezier(.2,.9,.25,1.2)`, transform-origin centre).
- **Edges** `g.lg`: a visible `path.link` (1px, `--edge` colour), plus a transparent 12px-wide `path.hit` for
  easy hovering. Each path is a 3-point polyline from the source's rim, through the midpoint, to the target's rim (shortened by
  r+2) with a **mid-line arrow marker** (`marker-mid`; 8×8 viewBox chevron `M0,-3.2L7,0L0,3.2`) pointing
  from the referenced book to the referencing book. There are two markers, normal and highlighted.
  - When a node is focused, edges touching it in the **current direction** turn accent at 1.6px with the
    highlighted arrow. Unrelated edges fade to opacity .25. Hovering an edge makes it accent at 1.8px.
  - Secondary links (series/sequel) are **dashed** (`stroke-dasharray:5 4`).
- **Hint pill** `.hint`: centred at the top (22px). Panel background, pill shape, shadow, 12.5px ink2 text:
  "Click any book to reveal **what it references**", with the bold part in the accent colour and weight 600. It
  switches to "**what references it**" in the other mode, and fades out (.4s) on the first click,
  then gets `hidden`.
- **Tooltip** `.tip`: follows the cursor at +14px and flips left near the right edge. Max width 340px, panel background,
  10px radius, shadow. On a node it shows the **title** and the mono line `references 37 · referenced by 212`. On an edge it shows
  **A → B** (or "A continues B"), the first excerpt in Newsreader italic 14px trimmed to 180 characters with "…", and the mono
  line `2 sources · click to open`.
- **Bottom-left controls** `.ctrls`: a joined button group `.zoom` (− | + | Fit | Forces) with 10px radius and
  dividers, then a **legend** pill in mono 11px: `● seed  ○ book, sized by links  ◌ more to reveal`.
- **Bottom-right** `.vis`: mono 11px muted `84 of 31,204 books on the canvas`.

### 6.3 Edge evidence card `.edgecard`
Clicking an edge opens a floating card near the cursor (clamped inside the stage). It is `min(420px, 100%-24px)`
wide, max-height 70% scrollable, panel background, 14px radius, shadow, ✕ in the top-right. Contents:
- eyebrow: `REFERENCE · 2 SOURCES` (or `SEQUEL / SERIES · …`)
- h2 (Newsreader 300 24px): `[Book A] → [Book B]`. Both titles are underline-on-hover buttons that select
  that book, and the arrow or verb is in the accent colour.
- if it has confirmed passages: an acc-soft rounded box "CONFIRMED IN THE ORIGINAL TEXT" listing each
  passage, with a tier badge, then "In the author's own words" / "Stated by the outlet", the linked outlet, and the italic quote.
- then numbered **notes**: each is a 26px number column plus the quote in Newsreader italic, plus the source line (§6.5).
Clicking the empty canvas or pressing Esc closes it.

### 6.4 Inspector `aside.insp` (the "endnotes" panel)
- **Header** `.ih` (padding 22px 24px 14px, bottom rule):
  - Eyebrow row: uppercase 10.5px, letter-spacing .18em, muted, wrapping with gap 6px 14px:
    `SEED` (accent, only for seeds) · `BOOK` or `SERIES` · `AUTHOR NAME` · `1869`.
  - **h1** title in Newsreader 300 40px.
  - Description in Newsreader italic 300 16px, ink2.
  - Subject **chips**: lowercase, mono 11px, 1px rule pill.
  - Actions, all pills:
    - Primary (ink fill): `Reveal all 37`, shown when more than the 40 cap exist. Otherwise it shows `Revealed on canvas` or `Reveal on canvas`.
    - `Hide what it revealed`, which collapses that node's subtree, recursively removing nodes that no longer
      have a revealing parent, except seeds and the selected node.
    - `Wikipedia ↗` (or `Wikidata ↗`, `Open Library ↗`).
  - ✕ close button: a 28px circle at top-right 16px.
- **Tabs** (gap 22px): `References 37` | `Referenced by 212`. Counts are mono 11px faint. The active tab
  has ink text and a 1.5px ink underline. The tabs drive the same `mode` as the top toggle, so the two stay in sync.
  The counts **exclude** secondary (series) links.
- **Body** `.ib` (scrolls, padding 10px 24px 40px):
  1. **Rows**: up to 120 primary links, ranked by number of sources, then degree. Each row is a full-width
     button with a dotted bottom rule:
     - left: the **title** in Newsreader 17px, followed by accent **superscript footnote numbers** (`¹,³`) that point to the notes below.
     - under it, a small muted line: `author · year`.
     - right, vertically centred: an optional tier badge (A is filled accent, B is accent outline) and the mono
       degree number.
     - Hovering a row turns the title accent **and highlights that node on the canvas** if it's visible. Clicking
       selects that book and spawns it near the current one.
     - If there are more than 120: "…and N more. Use search to jump to any of them." in italic.
     - If there are none: "No sourced references recorded yet." plus a pill button "See what references it (212)"
       that flips the mode.
  2. **Secondary group**: a `.grp` heading (600 10.5px uppercase, .12em, bottom rule, count on the right)
     "Earlier in series" / "Later in series", followed by up to 40 rows.
  3. **"Confirmed in the original texts"**: an h3 eyebrow with the count on the right, then notes showing a tier badge, the
     "A → B" line, and the verified passage with a 2px accent left border.
  4. **"Notes & sources"**: an h3 with a count. Each note has a 26px accent number (600 11px) and the excerpt in Newsreader
     italic 16px/1.42, then a "who" line naming which links it supports (`Ulysses → Finnegans Wake · …`,
     at most 4, then `+N`), then the source line. Show at most 60, then "N more notes. Open a row to see its sources."
  5. **Method box**: 1px dashed rule, 10px radius, muted 12px text, starting with a bold ink2 lead-in **"How this is sourced."**
     It explains: each link comes from a passage that explicitly states the reference, quoted word for word
     and linked; tier C is a cited reference work; links are upgraded to A (the book's own text or the
     author's words) or B (press) once the original is opened and quoted; series links are dashed and
     listed separately.

### 6.5 Source line format
`[C] Wikipedia, <a>Page § Section</a> (paragraph citation)<br>Cites: <a>Outlet, 2004</a> “Title” · <a>archive</a>`,
or for web/video sources: `Web · <a>outlet: page ↗</a>` / `YouTube · <a>channel at 12:34 ↗</a>`.
For a book's own text: `Text · <a>Chapter 3, p. 41 ↗</a>`. Links are accent-coloured with a 40%-accent
underline that becomes solid on hover.

### 6.6 Forces panel (Obsidian-style graph settings)
The `Forces` button in the zoom group toggles a 272px card that sits 46px above the controls, bottom-left
(panel background, 14px radius, shadow). When open, the toggle shows `aria-expanded=true` with an acc-soft background and accent text.
It opens with a quick pop-in (`translateY(6px) scale(.98)` → none, .18s ease-out, origin bottom-left).
- Header: "Forces" (Newsreader 19px), a `Reset` pill, and a minimise button (a 28px round button with a
  chevron-down SVG, 1.6px stroke). Esc inside the panel minimises it and returns focus to the toggle.
- Five range sliders (accent-colour thumbs), each with a label on the left and a mono value on the right:
  | key | label | min | max | step | default | value display |
  |---|---|---|---|---|---|---|
  | distance | Link distance | 0.3 | 4 | 0.05 | 1 | `100%` |
  | repel | Repel force | 0 | 4 | 0.05 | 1 | `100%` |
  | elastic | Link elasticity | 0.02 | 1 | 0.01 | 0.35 | `loose` (<.2) / `medium` (<.6) / `tight` |
  | center | Centre pull | 0 | 0.12 | 0.002 | 0.012 | `off` or % of 0.012 |
  | spacing | Node spacing | 0 | 60 | 1 | 10 | `10 px` |
- Three preset pills split equally across the width: **Dense** `{.6,.6,.6,.03,4}`, **Balanced** (defaults), **Airy**
  `{1.9,2.4,.2,.006,22}`.
- The values and the open/closed state persist in `localStorage`. Every change reheats the simulation (alpha .6).

## 7. Physics and layout behaviour (D3)

```
forceSimulation().velocityDecay(0.32)
 link:    distance = (54 + (r(s)+r(t))*2.2) * F.distance ; strength = F.elastic
 charge:  forceManyBody, strength = (-140 - r*18) * F.repel, distanceMax 900
 collide: radius r + F.spacing, strength .9
 x, y:    forceX(0)/forceY(0), strength F.center
zoom: scaleExtent [0.15, 3.5]; double-click zoom disabled; initial transform centre, scale .95
```
- **Seed layout** at start and on Reset: the seeds sit on an ellipse (`R0 = min(w,h)*.34`; x stretched 1.25×)
  that alternates between full radius and 0.72× radius, with ±0.12 rad jitter, so the field looks organic rather than a perfect ring.
  Pre-tick 160 times before the first paint.
- **Reveal** (`expand`): take the ranked neighbours in the current direction, at most **40** unless "Reveal all".
  Place the new ones on an **arc facing away from the centroid** of the visible graph. The spread is
  `min(1.6π, .42*n + .6)`, and the radius is `110 + (k%3)*34 + r*2`, so they fan out in three staggered rings.
  Each revealed node remembers which parent and mode revealed it, which is what makes Hide work.
- After each render: `alpha(reheat)`, run `12 + reheat*30` synchronous ticks so nothing jumps, then
  restart. Reheat is 0.7 on select, 0.5 on mode change or reveal-all, and 0.4 on hide.
- **Pan to selection** 350ms after a select, if the node lies outside the middle 70% of the viewport
  (650ms transition).
- **Fit** (button or `F`): fit the bounds of all visible nodes plus padding (60 left, 160 right for labels,
  50 top and bottom), max scale 2, 92% fill, 700ms.
- Dragging a node pins it while held (`alphaTarget .15`) and releases it on drop.
- On window resize, `alpha(.2).restart()`.

## 8. Interaction rules

- **Click a node** → select it (accent fill, Newsreader label), reveal its neighbours in the current
  direction, open the inspector, and set `location.hash = #Title` (with `replaceState`). Clicking the already
  selected and expanded node just re-opens the inspector.
- **Hover a node** → it and its direct neighbours stay full strength, everything else fades, and the tooltip shows.
- **Direction switch** (toggle, tab, or `D`) → re-expand the selected node in the new direction and
  update the hint text, tabs, highlights and `.more` rings (which always reflect the *current* direction).
- **Deep link**: on load, if the hash matches a title exactly, select it after 300ms.
- **Keyboard**: `⌘K` / `Ctrl+K` / `/` focuses search · `↑ ↓ Enter Esc` in the results (wrapping) ·
  `D` flips direction · `F` fits · `Esc` closes the edge card first, then deselects and closes the inspector ·
  Enter/Space on a focused node selects it. Focus rings are 2px accent everywhere (`:focus-visible`).
- **Search ranking**: normalise (NFKD, strip diacritics, lowercase, drop a leading "the "). Score 3 for a
  prefix match, 2 for a word-start match, 1 for a substring match. Break ties by degree. Show the top 8. Picking a result selects that
  book and spawns it next to the current selection. Blur closes the list after 120ms (so clicks land).
- Reset `↺` clears the canvas back to the seeds, closes the inspector and clears the hash.

## 9. Responsive

- **≤ 860px**: hide the stats line and the legend. Search becomes `flex:1`. The inspector becomes a **bottom sheet**
  (absolute, 62% height, 18px top radius, top rule, shadow, z-index 6) that slides with
  `transform: translateY(105%)`. The direction buttons tighten to 5px 9px. The hint wraps (12px radius,
  full width minus 32px).
- **≤ 540px**: the top bar wraps. Search drops to its own full-width row (`order:5; flex-basis:100%`).
- No horizontal scroll at any width. Use `overflow-wrap:anywhere` in the panels.

## 10. Accessibility details to keep
`role=group` + `aria-label` on the toggle and the forces panel. `aria-pressed` on the direction buttons.
`role=tablist/tab` + `aria-selected`. `role=listbox/option` for search results. `role=dialog` on the edge card.
An `aria-label` on every icon button. The SVG has `aria-label="Reference graph"`.

## 11. Copy tone
Plain, quiet and exact. Sentence case. No exclamation marks or emoji. Use the middle dot `·` as
the separator everywhere. Show counts with thousands separators. Curly quotes “ ” around every excerpt.

## 12. Acceptance checklist
- [ ] Side by side with Rootnote, a person can't tell the apps apart except for the words and data.
- [ ] Light and dark tokens match Appendix A exactly. The theme persists.
- [ ] A click reveals ≤40 neighbours on an arc facing away from the graph, with the pop-in animation.
- [ ] The `.more` ring and `+N` counter are right for the current direction.
- [ ] Every edge opens a card with a verbatim quote and a working link. Superscripts in the inspector match the
      numbered notes.
- [ ] The Forces panel works: sliders, presets, reset, minimise, persistence, Esc.
- [ ] Every shortcut in §8 works. The hash deep link works.
- [ ] Phone layout: bottom sheet, wrapped bar, no horizontal scroll.
- [ ] `prefers-reduced-motion` disables all motion.
- [ ] No fabricated data anywhere. Placeholder or demo data is clearly marked and never shipped.

---

## Appendix A: the reference stylesheet, verbatim (`styles.css`)

Use it as-is. The class names are domain-neutral, so only the copy in HTML/JS changes.

```css
/* Rootnote app. Direction: 01 Liner Notes (editorial type, paper, footnoted evidence) + 02 Signal (tool chrome,
   inspector, search) + 04's click-to-reveal node field, without the space theme. Light by default, with a real dark theme. */
:root{
  --paper:#ECECE6; --paper2:#E2E2DA; --panel:#F5F5F0; --panel2:#EEEEE8; --ink:#141517; --ink2:#3B3D40; --mu:#6E7068; --fa:#9A9B93;
  --rule:#CDCEC5; --edge:rgba(20,21,23,.16); --edge-hi:#2340C8; --acc:#2340C8; --acc-soft:rgba(35,64,200,.10); --seed:#141517;
  --node:#141517; --node-fill:#F5F5F0; --dot:rgba(20,21,23,.08); --shadow:0 24px 60px -28px rgba(20,21,23,.35);
  --d:"Newsreader",Georgia,serif; --t:"Instrument Sans",system-ui,sans-serif; --m:"JetBrains Mono",ui-monospace,monospace;
  color-scheme:light;
}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){
  --paper:#0C0D0F; --paper2:#121418; --panel:#121418; --panel2:#171A1E; --ink:#E7E8EB; --ink2:#B9BDC4; --mu:#7E848D; --fa:#565C65;
  --rule:#24282E; --edge:rgba(231,232,235,.13); --edge-hi:#E8C47E; --acc:#E8C47E; --acc-soft:rgba(232,196,126,.12); --seed:#E7E8EB;
  --node:#C9CDD3; --node-fill:#0C0D0F; --dot:rgba(231,232,235,.06); --shadow:0 24px 60px -28px rgba(0,0,0,.7); color-scheme:dark}}
:root[data-theme="dark"]{
  --paper:#0C0D0F; --paper2:#121418; --panel:#121418; --panel2:#171A1E; --ink:#E7E8EB; --ink2:#B9BDC4; --mu:#7E848D; --fa:#565C65;
  --rule:#24282E; --edge:rgba(231,232,235,.13); --edge-hi:#E8C47E; --acc:#E8C47E; --acc-soft:rgba(232,196,126,.12); --seed:#E7E8EB;
  --node:#C9CDD3; --node-fill:#0C0D0F; --dot:rgba(231,232,235,.06); --shadow:0 24px 60px -28px rgba(0,0,0,.7); color-scheme:dark}
*{box-sizing:border-box}
html,body{height:100%}
body{margin:0;background:var(--paper);color:var(--ink);font:13px/1.5 var(--t);-webkit-font-smoothing:antialiased;overflow:hidden}
button,input{font:inherit;color:inherit}
.app{position:fixed;inset:0;display:grid;grid-template-rows:auto minmax(0,1fr);grid-template-columns:minmax(0,1fr);padding-top:env(safe-area-inset-top,0px)}

/* top bar */
.bar{display:flex;align-items:center;gap:14px;padding:10px max(16px,env(safe-area-inset-right,0px)) 10px max(16px,env(safe-area-inset-left,0px));border-bottom:1px solid var(--rule);background:var(--panel);position:relative;z-index:5}
.mark{display:flex;align-items:baseline;gap:10px;white-space:nowrap}
.mark b{font:400 22px/1 var(--d);letter-spacing:-.02em}
.mark b i{color:var(--acc)}
.mark span{font:500 11px var(--m);color:var(--mu);letter-spacing:.02em}
.dir{display:flex;border:1px solid var(--rule);border-radius:999px;padding:2px;background:var(--paper)}
.dir button{all:unset;cursor:pointer;padding:5px 12px;border-radius:999px;font:500 12px var(--t);color:var(--mu);white-space:nowrap;transition:background .2s,color .2s}
.dir button[aria-pressed="true"]{background:var(--ink);color:var(--panel)}
.dir button:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
.search{position:relative;margin-left:auto;width:min(420px,40vw)}
.search input{width:100%;border:1px solid var(--rule);background:var(--paper);border-radius:999px;padding:7px 64px 7px 34px;outline:none;transition:border-color .2s,box-shadow .2s}
.search input:focus{border-color:var(--acc);box-shadow:0 0 0 4px var(--acc-soft)}
.search::before{content:"";position:absolute;left:13px;top:50%;width:11px;height:11px;margin-top:-7px;border:1.6px solid var(--mu);border-radius:50%}
.search::after{content:"";position:absolute;left:23px;top:50%;width:6px;height:1.6px;margin-top:4px;background:var(--mu);transform:rotate(45deg)}
.search kbd{position:absolute;right:10px;top:50%;transform:translateY(-50%);font:11px var(--m);color:var(--mu);border:1px solid var(--rule);border-radius:5px;padding:0 6px;background:var(--panel)}
.results{position:absolute;top:calc(100% + 6px);left:0;right:0;background:var(--panel);border:1px solid var(--rule);border-radius:14px;box-shadow:var(--shadow);padding:6px;max-height:60vh;overflow:auto}
.results button{all:unset;box-sizing:border-box;width:100%;display:grid;grid-template-columns:1fr auto;gap:2px 12px;padding:8px 10px;border-radius:9px;cursor:pointer}
.results button[aria-selected="true"],.results button:hover{background:var(--acc-soft)}
.results b{font:500 13.5px var(--t)}.results small{grid-column:1;color:var(--mu);font-size:11.5px}
.results em{grid-row:1/3;grid-column:2;align-self:center;font:11px var(--m);color:var(--mu);font-style:normal}
.results .none{padding:10px;color:var(--mu)}
.ic{all:unset;cursor:pointer;width:32px;height:32px;display:grid;place-items:center;border-radius:50%;border:1px solid var(--rule);color:var(--ink2)}
.ic:hover{border-color:var(--ink2)}.ic:focus-visible{outline:2px solid var(--acc)}

/* canvas */
.main{position:relative;min-height:0;display:grid;grid-template-columns:minmax(0,1fr) auto;overflow:hidden}
.stage{position:relative;overflow:hidden;background-image:radial-gradient(circle at 1px 1px,var(--dot) 1px,transparent 1.3px);background-size:24px 24px;cursor:grab;touch-action:none}
.stage:active{cursor:grabbing}
.stage svg{position:absolute;inset:0;width:100%;height:100%;display:block}
.link{fill:none;stroke:var(--edge);stroke-width:1;transition:stroke .25s,opacity .25s,stroke-width .25s}
.link.hi{stroke:var(--edge-hi);stroke-width:1.6}
.link.fade{opacity:.25}
.arrow{fill:var(--edge)}.arrow.hi{fill:var(--edge-hi)}
.node{cursor:pointer}
.node .c{fill:var(--node-fill);stroke:var(--node);stroke-width:1.3;transition:fill .25s,stroke .25s}
.node.seed .c{fill:var(--seed);stroke:var(--seed)}
.node .more{fill:none;stroke:var(--mu);stroke-width:1;stroke-dasharray:1.5 3;opacity:.8}
.node .cnt{font:500 9px var(--m);fill:var(--mu)}
.node .lab{font:400 12.5px var(--t);fill:var(--ink);paint-order:stroke;stroke:var(--paper);stroke-width:4px;stroke-linejoin:round;pointer-events:none;transition:opacity .2s}
.node.seed .lab{font:500 13px var(--t)}
.node.sel .c{fill:var(--acc);stroke:var(--acc)}
.node.sel .lab{font:400 19px var(--d);fill:var(--ink)}
.node.nb .c{stroke:var(--acc);stroke-width:1.8}
.node.nb .lab{font-size:13.5px}
.node.fade{opacity:.42}
.node.hide-lab .lab{opacity:0}
.node:hover .lab,.node.sel .lab,.node.nb .lab{opacity:1}
.node:focus-visible{outline:none}.node:focus-visible .c{stroke:var(--acc);stroke-width:3}
.node.enter .in{animation:pop .7s cubic-bezier(.2,.9,.25,1.2) both;transform-box:fill-box;transform-origin:center}
@keyframes pop{from{opacity:0;transform:scale(.3)}}
.tip{position:absolute;pointer-events:none;max-width:340px;background:var(--panel);border:1px solid var(--rule);border-radius:10px;padding:9px 11px;box-shadow:var(--shadow);font-size:12px;opacity:0;transition:opacity .15s;z-index:4}
.tip b{display:block;font:500 12.5px var(--t);margin-bottom:3px}
.tip i{font:italic 300 14px/1.35 var(--d);display:block;color:var(--ink2)}
.tip small{display:block;margin-top:4px;font:11px var(--m);color:var(--mu)}

/* empty-state + controls */
.hint{position:absolute;left:50%;top:22px;transform:translateX(-50%);background:var(--panel);border:1px solid var(--rule);border-radius:999px;padding:7px 14px;font-size:12.5px;color:var(--ink2);box-shadow:var(--shadow);white-space:nowrap;transition:opacity .4s;z-index:3}
.hint b{color:var(--acc);font-weight:600}
.ctrls{position:absolute;left:max(16px,env(safe-area-inset-left,0px));bottom:max(16px,env(safe-area-inset-bottom,0px));display:flex;gap:8px;align-items:center;z-index:3}
.zoom{display:flex;border:1px solid var(--rule);border-radius:10px;background:var(--panel);overflow:hidden}
.zoom button{all:unset;cursor:pointer;min-width:34px;height:32px;padding:0 6px;display:grid;place-items:center;color:var(--ink2);border-right:1px solid var(--rule);font:500 12px var(--t)}
.zoom button:last-child{border:0}.zoom button:hover{background:var(--panel2)}.zoom button:focus-visible{outline:2px solid var(--acc);outline-offset:-2px}
.legend{display:flex;gap:14px;align-items:center;font:11px var(--m);color:var(--mu);background:var(--panel);border:1px solid var(--rule);border-radius:10px;padding:7px 11px}
.legend i{display:inline-block;vertical-align:-2px;margin-right:5px;border-radius:50%}
.legend .lseed{width:10px;height:10px;background:var(--seed)}
.legend .lnode{width:10px;height:10px;border:1.3px solid var(--node)}
.legend .lmore{width:14px;height:14px;border:1px dashed var(--mu)}
.vis{position:absolute;right:16px;bottom:max(16px,env(safe-area-inset-bottom,0px));font:11px var(--m);color:var(--mu);z-index:3}

/* inspector: liner notes */
.insp{width:min(440px,100vw);min-width:0;overflow:hidden;overflow-wrap:anywhere;border-left:1px solid var(--rule);background:var(--panel);display:flex;flex-direction:column;min-height:0;transition:margin-right .45s cubic-bezier(.2,.8,.2,1);position:relative}
.insp.closed{margin-right:calc(-1 * min(440px,100vw))}
.ih{padding:22px 24px 14px;border-bottom:1px solid var(--rule)}
.eyebrow{font:500 10.5px var(--t);letter-spacing:.18em;text-transform:uppercase;color:var(--mu);display:flex;gap:6px 14px;flex-wrap:wrap}
.eyebrow .s{color:var(--acc)}
.ih h1{margin:8px 0 6px;font:300 40px/1 var(--d);letter-spacing:-.025em;text-wrap:balance}
.ih .desc{font:italic 300 16px/1.35 var(--d);color:var(--ink2)}
.chips{display:flex;gap:6px;flex-wrap:wrap;margin-top:12px}
.chip{font:11px var(--m);color:var(--mu);border:1px solid var(--rule);border-radius:999px;padding:2px 9px}
.ih .acts{display:flex;gap:8px;margin-top:14px;flex-wrap:wrap}
.btn{all:unset;cursor:pointer;font:500 12px var(--t);padding:6px 12px;border-radius:999px;border:1px solid var(--rule);color:var(--ink2)}
.btn:hover{border-color:var(--ink2)}.btn.pri{background:var(--ink);color:var(--panel);border-color:var(--ink)}
.btn:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
.x{all:unset;cursor:pointer;position:absolute;right:16px;top:16px;width:28px;height:28px;border-radius:50%;display:grid;place-items:center;color:var(--mu)}
.x:hover{background:var(--panel2)}.x:focus-visible{outline:2px solid var(--acc)}
.tabs{display:flex;gap:22px;padding:0 24px;border-bottom:1px solid var(--rule)}
.tabs button{all:unset;cursor:pointer;padding:12px 0 10px;font:500 12.5px var(--t);color:var(--mu);border-bottom:1.5px solid transparent;margin-bottom:-1px}
.tabs button[aria-selected="true"]{color:var(--ink);border-color:var(--ink)}
.tabs button span{font:11px var(--m);color:var(--fa);margin-left:5px}
.tabs button:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.ib{overflow:auto;padding:10px 24px 40px;flex:1}
.row{all:unset;box-sizing:border-box;cursor:pointer;width:100%;display:grid;grid-template-columns:1fr auto;gap:0 10px;align-items:baseline;padding:7px 0;border-bottom:1px dotted var(--rule)}
.row .nm{font:400 17px/1.25 var(--d);letter-spacing:-.005em}
.row .nm sup{font:600 9px var(--t);color:var(--acc);margin-left:3px;letter-spacing:.02em}
.row small{grid-column:1;font-size:11.5px;color:var(--mu)}
.row em{grid-row:1/3;grid-column:2;align-self:center;font:11px var(--m);color:var(--fa);font-style:normal}
.row:hover .nm{color:var(--acc)}
.row:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.notes h3{margin:26px 0 4px;font:500 10.5px var(--t);letter-spacing:.18em;text-transform:uppercase;color:var(--mu);display:flex;justify-content:space-between}
.note{display:grid;grid-template-columns:26px 1fr;gap:6px;padding:12px 0;border-top:1px solid var(--rule)}
.note .n{font:600 11px var(--t);color:var(--acc)}
.note p{margin:0;font:italic 300 16px/1.42 var(--d);color:var(--ink)}
.note .who{font:500 11.5px var(--t);color:var(--ink2);margin-top:6px}
.note .src{margin-top:6px;font:11.5px/1.45 var(--t);color:var(--mu)}
.note a{color:var(--acc);text-decoration:none;border-bottom:1px solid color-mix(in srgb,var(--acc) 40%,transparent)}
.note a:hover{border-color:var(--acc)}
.tier{display:inline-block;font:600 10px var(--m);border:1px solid var(--ink2);color:var(--ink2);border-radius:3px;padding:0 4px;margin-right:6px;vertical-align:1px}
.empty{color:var(--mu);font:italic 300 16px var(--d);padding:16px 0}
.method{margin-top:26px;padding:14px;border:1px dashed var(--rule);border-radius:10px;color:var(--mu);font-size:12px}
.method b{color:var(--ink2)}

@media (max-width:860px){
  .mark span,.legend{display:none}
  .search{width:auto;flex:1}
  .main{grid-template-columns:1fr}
  .insp{position:absolute;left:0;right:0;bottom:0;width:auto;height:62%;border-left:0;border-top:1px solid var(--rule);border-radius:18px 18px 0 0;box-shadow:var(--shadow);transition:transform .45s cubic-bezier(.2,.8,.2,1);z-index:6}
  .insp.closed{margin:0;transform:translateY(105%)}
  .dir button{padding:5px 9px}
  .hint{white-space:normal;width:calc(100% - 32px);text-align:center;border-radius:12px}
}
@media (prefers-reduced-motion:reduce){*{transition:none!important;animation:none!important}}

/* link evidence card */
.edgecard{position:absolute;width:min(420px,calc(100% - 24px));max-height:70%;overflow:auto;background:var(--panel);border:1px solid var(--rule);border-radius:14px;box-shadow:var(--shadow);padding:18px 20px 8px;z-index:5;overflow-wrap:anywhere}
.edgecard h2{margin:6px 0 4px;font:300 24px/1.15 var(--d);letter-spacing:-.015em;padding-right:24px}
.edgecard h2 span{color:var(--acc)}
.lnk{all:unset;cursor:pointer;border-bottom:1px solid transparent}.lnk:hover{border-color:currentColor}.lnk:focus-visible{outline:2px solid var(--acc)}
.edgecard .x{right:10px;top:10px}
.link{cursor:pointer}
.hit{fill:none;stroke:transparent;stroke-width:12;cursor:pointer;pointer-events:stroke}
.lg:hover .link{stroke:var(--edge-hi);stroke-width:1.8}
@media (max-width:540px){
  .bar{flex-wrap:wrap;row-gap:8px}
  .search{order:5;flex-basis:100%;width:100%}
  .mark{margin-right:auto}
}
.empty .btn{margin-left:6px;font-style:normal}
.ver{margin-top:6px;font:11.5px/1.45 var(--t);color:var(--ink2);padding-left:8px;border-left:2px solid var(--acc)}
.ver i{font:italic 300 14px/1.4 var(--d);color:var(--ink)}
.tier.tA,.tb.tA{background:var(--acc);color:var(--panel);border-color:var(--acc)}
.tier.tB,.tb.tB{border-color:var(--acc);color:var(--acc)}
.tb{display:inline-block;font:600 9.5px var(--m);border:1px solid;border-radius:3px;padding:0 4px;font-style:normal}
.confirmed{margin:10px 0 4px;padding:10px 12px;background:var(--acc-soft);border-radius:10px}.confirmed .ver{border-left:0;padding-left:0}
.note .n .tier{margin:0}

/* forces panel (Obsidian-style graph settings) */
.forces{position:absolute;left:max(16px,env(safe-area-inset-left,0px));bottom:calc(max(16px,env(safe-area-inset-bottom,0px)) + 46px);width:272px;background:var(--panel);border:1px solid var(--rule);border-radius:14px;box-shadow:var(--shadow);padding:14px 16px 12px;z-index:4;display:grid;gap:6px}
.forces[hidden]{display:none}
.forces:not([hidden]){animation:fpin .18s ease-out;transform-origin:bottom left}
@keyframes fpin{from{opacity:0;transform:translateY(6px) scale(.98)}}
@media (prefers-reduced-motion:reduce){.forces:not([hidden]){animation:none}}
.forces .fh{display:flex;justify-content:space-between;align-items:center;margin-bottom:4px}
.forces .fha{display:flex;align-items:center;gap:6px}
.fmin{all:unset;cursor:pointer;width:28px;height:28px;border-radius:999px;display:grid;place-items:center;color:var(--mu)}
.fmin:hover{background:var(--panel2);color:var(--ink2)}.fmin:focus-visible{outline:2px solid var(--acc);outline-offset:1px}
.fmin svg{width:14px;height:14px;fill:none;stroke:currentColor;stroke-width:1.6;stroke-linecap:round;stroke-linejoin:round}
.zoom button[aria-expanded=true]{background:var(--acc-soft);color:var(--acc)}
.forces .fh b{font:400 19px var(--d)}
.fr{display:flex;justify-content:space-between;font:500 12px var(--t);color:var(--ink2);margin-top:4px}
.fr output{font:11px var(--m);color:var(--mu)}
.forces input[type=range]{width:100%;accent-color:var(--acc);margin:0}
.forces input[type=range]:focus-visible{outline:2px solid var(--acc);outline-offset:2px}
.fpre{display:flex;gap:6px;margin-top:8px}.fpre .btn{flex:1;text-align:center;padding:5px 0}
.note .n .tier.tA,.ver .tier.tA,.tier.tA{color:var(--panel)!important}
/* teacher / mentor links: kept apart from influences */
.lg.teach .link{stroke-dasharray:5 4}
.grp{display:flex;justify-content:space-between;align-items:baseline;margin:18px 0 2px;padding-bottom:6px;border-bottom:1px solid var(--rule);font:600 10.5px var(--t);letter-spacing:.12em;text-transform:uppercase;color:var(--mu)}

```

## Appendix B: the reference HTML shell, verbatim (`index.html`; swap the words)

```html
<title>Rootnote</title>
<meta name="claude:viewport-fit-sides" content="cover">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300;0,6..72,400;1,6..72,300;1,6..72,400&family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap" rel="stylesheet">
<link rel="stylesheet" href="styles.css">
<div class="app">
  <header class="bar">
    <div class="mark"><b>Root<i>note</i></b><span id="stats"></span></div>
    <div class="dir" role="group" aria-label="Link direction">
      <button data-mode="by" aria-pressed="true" title="Show who influenced the selected artist (D)">← Influenced by</button>
      <button data-mode="on" aria-pressed="false" title="Show who the selected artist influenced (D)">Influenced →</button>
    </div>
    <div class="search"><input id="q" type="search" placeholder="Search any artist" autocomplete="off" aria-label="Search artists"><kbd>⌘K</kbd><div class="results" id="res" role="listbox" hidden></div></div>
    <button class="ic" id="reset" title="Back to the 20 seeds" aria-label="Back to the 20 seeds">↺</button>
    <button class="ic" id="theme" title="Switch theme" aria-label="Switch theme">◐</button>
  </header>
  <div class="main">
    <div class="stage" id="stage"><svg id="svg" aria-label="Influence graph"></svg>
      <div class="hint" id="hint">Click any artist to reveal <b>who influenced them</b></div>
      <div class="tip" id="tip"></div>
      <div class="edgecard" id="edge" role="dialog" aria-label="Influence evidence" hidden></div>
      <div class="ctrls"><div class="zoom"><button id="zout" aria-label="Zoom out">−</button><button id="zin" aria-label="Zoom in">+</button><button id="fit">Fit</button><button id="ftog" aria-expanded="false" aria-controls="forces" title="Tune spacing and density">Forces</button></div>
        <div class="legend"><span><i class="lseed"></i>seed</span><span><i class="lnode"></i>artist, sized by links</span><span><i class="lmore"></i>more to reveal</span></div></div>
      <div class="forces" id="forces" role="group" aria-label="Graph forces" hidden></div>
      <div class="vis" id="vis"></div>
    </div>
    <aside class="insp closed" id="insp" aria-label="Artist details"></aside>
  </div>
</div>
<script src="https://cdnjs.cloudflare.com/ajax/libs/d3/7.8.5/d3.min.js"></script>
<script src="data.js"></script>
<script src="app.js"></script>
```

## Appendix C: the reference behaviour, verbatim (`app.js`)

This is the source of truth for every interaction above. Port it line for line, renaming the domain words (artist→book, influence→reference, teacher→series). Keep the logic, the numbers and the timings.

```js
/* Rootnote: the influence graph. No generations, just nodes. Click a node to reveal its links in the chosen
   direction ("Influenced by" = who inspired it, "Influenced" = who it inspired). Every link shows its source. */
(function () {
  const R = window.ROOTNOTE;
  const A = R.a.map((x, i) => ({ i, name: x[0], group: !!x[1], origin: x[2], from: x[3] || null, genres: x[4], seed: !!x[5], desc: x[6], wiki: x[7], qid: x[8] || "" }));
  const E = R.e.map((x, k) => ({ k, from: x[0], to: x[1], src: x[2], ver: x[3] || [], teach: x[4] === 1 })); // teach: teacher/mentor -> student, shown apart from influences
  const S = R.s.map(x => ({ page: x[0], section: x[1], excerpt: x[2], cites: x[3].map(c => ({ outlet: c[0], title: c[1], date: c[2], url: c[3], archive: c[4], author: c[5], note: c[6] })), para: !!x[4], kind: x[5] || "wp", url: x[6], ver: x[7] || null }));
  // e.ver = [[excerpt, url, outlet, tier], ...]: passages found verbatim in the cited article itself
  const edgeTier = e => e.ver.length ? e.ver.map(v => v[3]).sort()[0] : "C";
  const verHTML = e => e.ver.map(v => `<div class="ver"><span class="tier t${v[3]}">${v[3]}</span>${v[3] === "A" ? "In their own words" : "Stated by the outlet"}, found in <a href="${esc(v[1])}" target="_blank" rel="noopener">${esc(v[2])}${/web\.archive\.org/.test(v[1]) ? " (archived)" : ""}</a>: <i>“${esc(v[0])}”</i></div>`).join("");
  const inn = A.map(() => []), out = A.map(() => []);
  E.forEach(e => { out[e.from].push(e); inn[e.to].push(e); });
  const deg = A.map((a, i) => inn[i].length + out[i].length);
  const norm = s => s.normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^the\s+/, "");
  const keyName = A.map(a => norm(a.name));
  const fmt = n => n.toLocaleString("en-US");
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  const $ = id => document.getElementById(id);
  const MAXREVEAL = 40;

  // ---------- state
  let mode = "by"; // by = influenced by (inspirations), on = influenced (descendants)
  const vis = new Map();      // artist index -> node object
  const expanded = { by: new Set(), on: new Set() };
  let selected = null, hover = null, firstClick = true;
  const neigh = (i, m = mode) => (m === "by" ? inn[i].map(e => ({ e, j: e.from })) : out[i].map(e => ({ e, j: e.to })));
  const ranked = (i, m = mode) => neigh(i, m).sort((a, b) => b.e.src.length - a.e.src.length || deg[b.j] - deg[a.j]);

  // ---------- canvas
  const stage = $("stage"), svg = d3.select("#svg"), world = svg.append("g");
  const defs = svg.append("defs");
  [["arr", "var(--edge)"], ["arr-hi", "var(--edge-hi)"]].forEach(([id, c]) => defs.append("marker").attr("id", id).attr("viewBox", "0 -4 8 8").attr("refX", 4).attr("refY", 0)
    .attr("markerWidth", 7).attr("markerHeight", 7).attr("orient", "auto").append("path").attr("d", "M0,-3.2L7,0L0,3.2").attr("fill", c));
  const gLinks = world.append("g"), gNodes = world.append("g");
  const r = i => Math.min(15, 3.6 + Math.sqrt(deg[i]) * 0.85) + (A[i].seed ? 2 : 0);
  // ---------- forces (user-tunable, like Obsidian's graph settings); persisted per browser
  const FDEF = { distance: 1, repel: 1, elastic: 0.35, center: 0.012, spacing: 10 };
  let F = { ...FDEF };
  try { Object.assign(F, JSON.parse(localStorage.getItem("rootnote-forces") || "{}")); } catch (e) {}
  const sim = d3.forceSimulation().velocityDecay(0.32)
    .force("link", d3.forceLink().id(d => d.i))
    .force("charge", d3.forceManyBody().distanceMax(900))
    .force("collide", d3.forceCollide().strength(0.9))
    .force("x", d3.forceX(0)).force("y", d3.forceY(0))
    .on("tick", tick);
  function applyForces() {
    sim.force("link").distance(l => (54 + (r(l.source.i ?? l.source) + r(l.target.i ?? l.target)) * 2.2) * F.distance).strength(F.elastic);
    sim.force("charge").strength(d => (-140 - r(d.i) * 18) * F.repel);
    sim.force("collide").radius(d => r(d.i) + F.spacing);
    sim.force("x").strength(F.center); sim.force("y").strength(F.center);
  }
  applyForces();
  let kZoom = 1;
  const zoom = d3.zoom().scaleExtent([0.15, 3.5]).on("zoom", ev => { world.attr("transform", ev.transform); kZoom = ev.transform.k; labels(); });
  svg.call(zoom).on("dblclick.zoom", null);
  function center() { const w = stage.clientWidth, h = stage.clientHeight; svg.call(zoom.transform, d3.zoomIdentity.translate(w / 2, h / 2).scale(0.95)); }

  function addNode(i, near) {
    if (vis.has(i)) return vis.get(i);
    const p = near ? vis.get(near) : null, a = Math.random() * Math.PI * 2, d = p ? 30 + Math.random() * 30 : 0;
    const n = { i, x: (p ? p.x : 0) + Math.cos(a) * d, y: (p ? p.y : 0) + Math.sin(a) * d, by: new Set(), fresh: true };
    vis.set(i, n); return n;
  }
  function expand(i, m = mode, all = false) {
    const list = ranked(i, m), take = all ? list : list.slice(0, MAXREVEAL);
    // fan new nodes out on an arc facing away from the rest of the graph
    const p = vis.get(i), fresh = take.filter(({ j }) => !vis.has(j));
    if (p && fresh.length) {
      let cx = 0, cy = 0; vis.forEach(n => { cx += n.x; cy += n.y; }); cx /= vis.size; cy /= vis.size;
      const base = Math.atan2(p.y - cy, p.x - cx) || 0, spread = Math.min(Math.PI * 1.6, 0.42 * fresh.length + 0.6);
      fresh.forEach(({ j }, k) => { const t = base - spread / 2 + spread * (fresh.length === 1 ? 0.5 : k / (fresh.length - 1)), rad = 110 + (k % 3) * 34 + r(j) * 2;
        const n = addNode(j); n.x = p.x + Math.cos(t) * rad; n.y = p.y + Math.sin(t) * rad; });
    }
    take.forEach(({ j }) => { const n = addNode(j, i); n.by.add(i + m); });
    expanded[m].add(i);
    return list.length - take.length;
  }
  function collapse(i) {
    for (const m of ["by", "on"]) {
      expanded[m].delete(i);
      for (const [j, n] of [...vis]) if (n.by.delete(i + m) && !n.by.size && !A[j].seed && j !== selected) { collapse(j); vis.delete(j); }
    }
  }
  function render(reheat = 0.7) {
    const nodes = [...vis.values()];
    const links = E.filter(e => vis.has(e.from) && vis.has(e.to)).map(e => ({ e, source: e.from, target: e.to }));
    sim.nodes(nodes); sim.force("link").links(links);
    const ls = gLinks.selectAll("g.lg").data(links, d => d.e.k);
    ls.exit().remove();
    const le = ls.enter().append("g").attr("class", d => "lg" + (d.e.teach ? " teach" : ""));
    le.append("path").attr("class", "link");
    le.append("path").attr("class", "hit")
      .on("mouseenter", (ev, d) => tipLink(ev, d.e)).on("mousemove", moveTip).on("mouseleave", hideTip)
      .on("click", (ev, d) => { ev.stopPropagation(); hideTip(); showEdge(ev, d.e); });
    const ns = gNodes.selectAll("g.node").data(nodes, d => d.i);
    ns.exit().remove();
    const en = ns.enter().append("g").attr("class", d => "node" + (A[d.i].seed ? " seed" : "") + (d.fresh ? " enter" : "")).attr("tabindex", 0)
      .attr("role", "button").attr("aria-label", d => A[d.i].name)
      .on("click", (ev, d) => { ev.stopPropagation(); clickNode(d.i); })
      .on("keydown", (ev, d) => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); clickNode(d.i); } })
      .on("mouseenter", (ev, d) => { hover = d.i; paint(); tipNode(ev, d.i); }).on("mousemove", moveTip)
      .on("mouseleave", () => { hover = null; paint(); hideTip(); })
      .call(d3.drag().on("start", (ev, d) => { if (!ev.active) sim.alphaTarget(0.15).restart(); d.fx = d.x; d.fy = d.y; })
        .on("drag", (ev, d) => { d.fx = ev.x; d.fy = ev.y; }).on("end", (ev, d) => { if (!ev.active) sim.alphaTarget(0); d.fx = null; d.fy = null; }));
    const inG = en.append("g").attr("class", "in");
    inG.append("circle").attr("class", "more");
    inG.append("circle").attr("class", "c").attr("r", d => r(d.i));
    inG.append("text").attr("class", "cnt");
    inG.append("text").attr("class", "lab").attr("dy", "0.33em").text(d => A[d.i].name);
    nodes.forEach(n => n.fresh = false);
    sim.alpha(reheat); sim.tick(Math.round(12 + reheat * 30)); tick(); sim.restart();
    paint(); count();
  }
  function tick() {
    gLinks.selectAll("path").attr("d", d => { const s = d.source, t = d.target, dx = t.x - s.x, dy = t.y - s.y, L = Math.hypot(dx, dy) || 1;
      const sx = s.x + dx / L * r(s.i), sy = s.y + dy / L * r(s.i), tx = t.x - dx / L * (r(t.i) + 2), ty = t.y - dy / L * (r(t.i) + 2);
      return `M${sx},${sy}L${(sx + tx) / 2},${(sy + ty) / 2}L${tx},${ty}`; });
    gNodes.selectAll("g.node").attr("transform", d => `translate(${d.x},${d.y})`);
  }
  // hidden-neighbour ring + highlight state
  function paint() {
    const focus = hover ?? selected;
    const nb = new Set(); if (focus != null) [...inn[focus], ...out[focus]].forEach(e => nb.add(e.from === focus ? e.to : e.from));
    gNodes.selectAll("g.node").each(function (d) {
      const g = d3.select(this), hidden = neigh(d.i).filter(x => !vis.has(x.j)).length;
      g.classed("sel", d.i === selected).classed("nb", focus != null && nb.has(d.i) && d.i !== selected)
       .classed("fade", focus != null && d.i !== focus && !nb.has(d.i) && d.i !== selected);
      g.select(".more").attr("r", r(d.i) + 4.5).style("display", hidden ? null : "none");
      g.select(".cnt").attr("x", -(r(d.i) + 6)).attr("y", -(r(d.i) + 3)).attr("text-anchor", "end").text(hidden && (d.i === focus || A[d.i].seed) ? "+" + hidden : "");
      g.select(".lab").attr("x", r(d.i) + 6);
    });
    gLinks.selectAll("path.link").each(function (d) {
      const on = focus != null && (d.e.from === focus || d.e.to === focus), dirOn = on && (mode === "by" ? d.e.to === focus : d.e.from === focus);
      d3.select(this).classed("hi", dirOn).classed("fade", focus != null && !on).attr("marker-mid", dirOn ? "url(#arr-hi)" : "url(#arr)");
    });
    labels();
  }
  function labels() {
    const dense = vis.size > 70;
    gNodes.selectAll("g.node").classed("hide-lab", d => dense && !A[d.i].seed && d.i !== selected && r(d.i) * kZoom < 7.5);
  }
  function count() { $("vis").textContent = `${fmt(vis.size)} of ${fmt(A.length)} artists on the canvas`; }

  // ---------- tooltips
  const tip = $("tip");
  function tipNode(ev, i) { tip.innerHTML = `<b>${esc(A[i].name)}</b><small>influenced by ${inn[i].length} · influenced ${out[i].length}</small>`; tip.style.opacity = 1; moveTip(ev); }
  function tipLink(ev, e) { const s = S[e.src[0]]; tip.innerHTML = `<b>${esc(A[e.from].name)} ${e.teach ? "taught" : "→"} ${esc(A[e.to].name)}</b><i>“${esc(s.excerpt.length > 180 ? s.excerpt.slice(0, 180) + "…" : s.excerpt)}”</i><small>${e.src.length} source${e.src.length > 1 ? "s" : ""} · click to open</small>`; tip.style.opacity = 1; moveTip(ev); }
  function moveTip(ev) { const b = stage.getBoundingClientRect(); let x = ev.clientX - b.left + 14, y = ev.clientY - b.top + 14; if (x > b.width - 350) x -= 360; tip.style.left = x + "px"; tip.style.top = y + "px"; }
  function hideTip() { tip.style.opacity = 0; }
  const card = $("edge");
  function showEdge(ev, e) {
    const b = stage.getBoundingClientRect();
    card.innerHTML = `<button class="x" id="ex" aria-label="Close">✕</button><div class="eyebrow">${e.teach ? "Teacher / mentor" : "Influence"} · ${e.src.length} source${e.src.length > 1 ? "s" : ""}</div>
      <h2><button class="lnk" data-go="${e.from}">${esc(A[e.from].name)}</button> <span>${e.teach ? "taught" : "→"}</span> <button class="lnk" data-go="${e.to}">${esc(A[e.to].name)}</button></h2>
      ${e.ver.length ? `<div class="confirmed"><div class="eyebrow">Confirmed in the original article</div>${verHTML(e)}</div>` : ""}
      ${e.src.map(k => { const s = S[k]; return `<div class="note"><span class="n">${e.src.indexOf(k) + 1}</span><div><p>“${esc(s.excerpt)}”</p>${srcHTML(s)}</div></div>`; }).join("")}`;
    let x = ev.clientX - b.left + 16, y = ev.clientY - b.top - 20; card.hidden = false;
    const w = card.offsetWidth, h = card.offsetHeight; if (x + w > b.width - 12) x = Math.max(12, ev.clientX - b.left - w - 16); if (y + h > b.height - 12) y = Math.max(12, b.height - h - 12);
    card.style.left = x + "px"; card.style.top = y + "px";
    $("ex").onclick = () => card.hidden = true;
    card.querySelectorAll("[data-go]").forEach(n => n.onclick = () => { card.hidden = true; select(+n.dataset.go); });
  }

  // ---------- selection
  function clickNode(i) {
    if (selected === i && expanded[mode].has(i)) { inspect(i); return; }
    select(i);
  }
  function select(i, opts = {}) {
    if (!vis.has(i)) addNode(i, opts.near ?? selected ?? undefined);
    selected = i;
    if (firstClick) { firstClick = false; $("hint").style.opacity = 0; setTimeout(() => $("hint").hidden = true, 400); }
    const more = expand(i);
    render();
    inspect(i, more);
    try { history.replaceState(null, "", "#" + encodeURIComponent(A[i].name)); } catch (e) {}
    if (opts.pan !== false) panTo(i);
  }
  function panTo(i) {
    const n = vis.get(i); if (!n) return;
    setTimeout(() => { const t = d3.zoomTransform(svg.node()), w = stage.clientWidth, h = stage.clientHeight, sx = t.applyX(n.x), sy = t.applyY(n.y);
      if (sx < w * 0.15 || sx > w * 0.85 || sy < h * 0.15 || sy > h * 0.85) svg.transition().duration(650).call(zoom.translateBy, (w / 2 - sx) / t.k, (h / 2 - sy) / t.k); }, 350);
  }
  function setMode(m) {
    mode = m;
    document.querySelectorAll("[data-mode]").forEach(b => b.setAttribute("aria-pressed", b.dataset.mode === m));
    $("hint").innerHTML = m === "by" ? "Click any artist to reveal <b>who influenced them</b>" : "Click any artist to reveal <b>who they influenced</b>";
    if (selected != null) { const more = expand(selected); render(0.5); inspect(selected, more); } else paint();
  }

  // ---------- inspector (liner notes)
  const insp = $("insp");
  function inspect(i, more = 0) {
    const a = A[i], all = ranked(i), notes = [], noteNo = new Map();
    const inf = all.filter(x => !x.e.teach), tch = all.filter(x => x.e.teach), list = [...inf, ...tch];
    const SHOW = 120, rows = [...inf.slice(0, SHOW), ...tch.slice(0, 40)];
    const nInf = k => (mode === k ? inf : (k === "by" ? inn[i] : out[i]).filter(e => !(e.e || e).teach)).length;
    rows.forEach(({ e }) => e.src.forEach(s => { if (!noteNo.has(s)) { noteNo.set(s, notes.length + 1); notes.push(s); } }));
    const meta = [a.seed ? '<span class="s">Seed</span>' : "", `<span>${a.group ? "Band / group" : "Artist"}</span>`, a.origin ? `<span>${esc(a.origin)}</span>` : "", a.from ? `<span>Since ${a.from}</span>` : ""].join("");
    const showN = notes.slice(0, 60);
    const edgesOfNote = s => rows.filter(x => x.e.src.includes(s)).map(x => { const [f, t] = mode === "by" ? [A[x.j].name, a.name] : [a.name, A[x.j].name]; return `${f} ${x.e.teach ? "taught" : "→"} ${t}`; });
    const rowHTML = ({ e, j }) => `<button class="row" data-go="${j}"><span class="nm">${esc(A[j].name)}<sup>${e.src.map(s => noteNo.get(s)).join(",")}</sup></span><small>${esc([A[j].origin, A[j].from].filter(Boolean).join(" · "))}</small><em>${edgeTier(e) !== "C" ? `<b class="tb t${edgeTier(e)}">${edgeTier(e)}</b> ` : ""}${deg[j]}</em></button>`;
    const tchHTML = tch.length ? `<div class="grp"><span>${mode === "by" ? "Teachers &amp; mentors" : "Students"}</span><span>${tch.length}</span></div>` + tch.slice(0, 40).map(rowHTML).join("") : "";
    insp.innerHTML = `<button class="x" id="close" aria-label="Close panel">✕</button>
      <div class="ih"><div class="eyebrow">${meta}</div><h1>${esc(a.name)}</h1>${a.desc ? `<div class="desc">${esc(a.desc)}</div>` : ""}
        ${a.genres ? `<div class="chips">${a.genres.split(", ").map(g => `<span class="chip">${esc(g.toLowerCase())}</span>`).join("")}</div>` : ""}
        <div class="acts"><button class="btn pri" id="rev">${more ? `Reveal all ${list.length}` : expanded[mode].has(i) ? "Revealed on canvas" : "Reveal on canvas"}</button><button class="btn" id="hide">Hide what it revealed</button>${a.wiki ? `<a class="btn" href="https://en.wikipedia.org/wiki/${encodeURIComponent(a.wiki.replace(/ /g, "_"))}" target="_blank" rel="noopener">Wikipedia ↗</a>` : a.qid ? `<a class="btn" href="https://www.wikidata.org/wiki/${a.qid}" target="_blank" rel="noopener">Wikidata ↗</a>` : ""}</div></div>
      <div class="tabs" role="tablist"><button role="tab" data-mode="by" aria-selected="${mode === "by"}">Influenced by<span>${nInf("by")}</span></button><button role="tab" data-mode="on" aria-selected="${mode === "on"}">Influenced<span>${nInf("on")}</span></button></div>
      <div class="ib">${list.length ? inf.slice(0, SHOW).map(rowHTML).join("") + (inf.length > SHOW ? `<div class="empty">…and ${inf.length - SHOW} more. Use search to jump to any of them.</div>` : "") + (!inf.length ? `<div class="empty">No sourced ${mode === "by" ? "influences" : "descendants"} recorded yet.</div>` : "") + tchHTML
        : `<div class="empty">No sourced ${mode === "by" ? "influences" : "descendants"} recorded yet.${(mode === "by" ? out[i] : inn[i]).length ? `<button class="btn" id="flip">See ${mode === "by" ? "who it influenced" : "its influences"} (${(mode === "by" ? out[i] : inn[i]).length})</button>` : ""}</div>`}
        ${(() => { const vr = rows.filter(x => x.e.ver.length); return vr.length ? `<div class="notes"><h3><span>Confirmed in the original articles</span><span>${vr.length}</span></h3>${vr.slice(0, 40).map(({ e, j }) => `<div class="note"><span class="n"><span class="tier t${edgeTier(e)}">${edgeTier(e)}</span></span><div><div class="who">${esc(mode === "by" ? A[j].name + " → " + a.name : a.name + " → " + A[j].name)}</div>${verHTML(e)}</div></div>`).join("")}</div>` : ""; })()}
        ${showN.length ? `<div class="notes"><h3><span>Notes &amp; sources</span><span>${notes.length}</span></h3>${showN.map((s, k) => { const src = S[s], c = src.cites[0] || {};
          return `<div class="note"><span class="n">${k + 1}</span><div><p>“${esc(src.excerpt)}”</p><div class="who">${esc(edgesOfNote(s).slice(0, 4).join(" · "))}${edgesOfNote(s).length > 4 ? ` · +${edgesOfNote(s).length - 4}` : ""}</div>
          ${srcHTML(src)}</div></div>`; }).join("")}
          ${notes.length > showN.length ? `<div class="empty">${notes.length - showN.length} more notes. Open a row to see its sources.</div>` : ""}</div>` : ""}
        <div class="method"><b>How this is sourced.</b> Each link comes from a sentence that explicitly states the influence and carries a citation. The sentence is quoted word for word and linked, along with the article it cites, so you can check it yourself. Tier C means a cited reference work. Links get upgraded to A (the artist's own words) or B (press) as the underlying interviews are opened and quoted. Teacher and mentor links (dashed on the canvas) are listed separately: they record who taught whom, not a stated influence.</div></div>`;
    insp.classList.remove("closed");
    $("close").onclick = () => { insp.classList.add("closed"); };
    $("rev").onclick = () => { expand(i, mode, true); render(0.5); inspect(i, 0); };
    $("hide").onclick = () => { collapse(i); render(0.4); inspect(i, 0); };
    insp.querySelectorAll("[role=tab]").forEach(b => b.onclick = () => setMode(b.dataset.mode));
    if ($("flip")) $("flip").onclick = () => setMode(mode === "by" ? "on" : "by");
    insp.querySelectorAll("[data-go]").forEach(b => {
      const j = +b.dataset.go;
      b.onclick = () => select(j, { near: i });
      b.onmouseenter = () => { if (vis.has(j)) { hover = j; paint(); } };
      b.onmouseleave = () => { hover = null; paint(); };
    });
  }
  function srcHTML(src) {
    const cites = src.cites.map(c => c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.outlet || hostOf(c.url))}${c.date ? ", " + esc(c.date) : ""}</a>${c.title && c.title !== c.outlet ? ` “${esc(c.title)}”` : ""}${c.archive ? ` · <a href="${esc(c.archive)}" target="_blank" rel="noopener">archive</a>` : ""}` : esc([c.outlet, c.title, c.date, c.note].filter(Boolean).join(", ") || "offline source")).join("; ");
    if (src.kind === "yt" || src.kind === "web") { const t = (src.url.match(/[?&]t=(\d+)s/) || [])[1]; const mmss = t ? ` at ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}` : "";
      return `<div class="src">${src.kind === "yt" ? "YouTube" : "Web"} · <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc((src.cites[0] && src.cites[0].outlet) || hostOf(src.url))}${src.page ? ": " + esc(src.page) : ""}${mmss} ↗</a></div>`; }
    const where = src.kind === "wd" ? `Wikidata, <a href="${esc(src.url)}" target="_blank" rel="noopener">statement ↗</a>` : `Wikipedia, <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.page)}${src.section ? " § " + esc(src.section) : ""}</a>`;
    return `<div class="src"><span class="tier">C</span>${where}${src.para ? ' <span title="The citation sits at the end of the paragraph">(paragraph citation)</span>' : ""}<br>Cites: ${cites}</div>`;
  }
  const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ""); } catch (e) { return "source"; } };

  // ---------- search
  const q = $("q"), res = $("res"); let hits = [], cur = 0;
  function search(s) {
    const t = norm(s.trim()); if (!t) { res.hidden = true; return; }
    hits = [];
    for (let i = 0; i < A.length; i++) { const k = keyName[i]; const p = k.startsWith(t) ? 3 : k.includes(" " + t) ? 2 : k.includes(t) ? 1 : 0; if (p) hits.push([p * 1000 + Math.min(deg[i], 999), i]); }
    hits.sort((a, b) => b[0] - a[0]); hits = hits.slice(0, 8).map(h => h[1]); cur = 0;
    res.innerHTML = hits.length ? hits.map((i, k) => `<button role="option" aria-selected="${k === cur}" data-i="${i}"><b>${esc(A[i].name)}</b><small>${esc([A[i].desc || (A[i].group ? "Band" : "Artist"), A[i].origin].filter(Boolean).join(" · "))}</small><em>${deg[i]} links</em></button>`).join("") : `<div class="none">No artist called “${esc(s)}” yet.</div>`;
    res.hidden = false;
  }
  function pick(i) { res.hidden = true; q.value = ""; q.blur(); select(i, { near: selected ?? undefined }); }
  q.addEventListener("input", () => search(q.value));
  q.addEventListener("keydown", e => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); cur = (cur + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % Math.max(hits.length, 1); res.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-selected", k === cur)); }
    else if (e.key === "Enter" && hits[cur] != null) pick(hits[cur]);
    else if (e.key === "Escape") { res.hidden = true; q.blur(); }
  });
  res.addEventListener("mousedown", e => { const b = e.target.closest("button[data-i]"); if (b) { e.preventDefault(); pick(+b.dataset.i); } });
  q.addEventListener("blur", () => setTimeout(() => res.hidden = true, 120));

  // ---------- controls
  document.querySelectorAll(".dir [data-mode]").forEach(b => b.onclick = () => setMode(b.dataset.mode));
  $("zin").onclick = () => svg.transition().duration(300).call(zoom.scaleBy, 1.3);
  $("zout").onclick = () => svg.transition().duration(300).call(zoom.scaleBy, 1 / 1.3);
  $("fit").onclick = fit;
  $("reset").onclick = () => { vis.clear(); expanded.by.clear(); expanded.on.clear(); selected = null; seedLayout(); render(0.9); insp.classList.add("closed"); center(); try { history.replaceState(null, "", location.pathname); } catch (e) {} };
  $("theme").onclick = () => { const root = document.documentElement, dark = root.dataset.theme ? root.dataset.theme === "dark" : matchMedia("(prefers-color-scheme: dark)").matches; root.dataset.theme = dark ? "light" : "dark"; try { localStorage.setItem("rootnote-theme", root.dataset.theme); } catch (e) {} };
  try { const t = localStorage.getItem("rootnote-theme"); if (t) document.documentElement.dataset.theme = t; } catch (e) {}
  function fit() {
    const ns = [...vis.values()]; if (!ns.length) return;
    const x0 = d3.min(ns, n => n.x) - 60, x1 = d3.max(ns, n => n.x) + 160, y0 = d3.min(ns, n => n.y) - 50, y1 = d3.max(ns, n => n.y) + 50, w = stage.clientWidth, h = stage.clientHeight;
    const k = Math.min(2, 0.92 / Math.max((x1 - x0) / w, (y1 - y0) / h));
    svg.transition().duration(700).call(zoom.transform, d3.zoomIdentity.translate(w / 2, h / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2));
  }
  svg.on("click", () => { card.hidden = true; });
  addEventListener("keydown", e => {
    if (e.target === q) return;
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k" || e.key === "/") { e.preventDefault(); q.focus(); }
    else if (e.key.toLowerCase() === "d") setMode(mode === "by" ? "on" : "by");
    else if (e.key.toLowerCase() === "f") fit();
    else if (e.key === "Escape") { if (!card.hidden) { card.hidden = true; return; } selected = null; paint(); insp.classList.add("closed"); }
  });
  function seedLayout() {
    const seeds = A.filter(a => a.seed), w = stage.clientWidth, h = stage.clientHeight, R0 = Math.min(w, h) * 0.34;
    seeds.forEach((a, k) => { const n = addNode(a.i), t = k / seeds.length * Math.PI * 2 + (k % 2 ? 0.12 : -0.12); const rr = R0 * (k % 2 ? 0.72 : 1); n.x = Math.cos(t) * rr * 1.25; n.y = Math.sin(t) * rr; n.fresh = true; });
  }

  // ---------- forces panel
  const SL = [
    ["distance", "Link distance", 0.3, 4, 0.05, v => Math.round(v * 100) + "%"],
    ["repel", "Repel force", 0, 4, 0.05, v => Math.round(v * 100) + "%"],
    ["elastic", "Link elasticity", 0.02, 1, 0.01, v => v < 0.2 ? "loose" : v < 0.6 ? "medium" : "tight"],
    ["center", "Centre pull", 0, 0.12, 0.002, v => v === 0 ? "off" : Math.round(v / 0.012 * 100) + "%"],
    ["spacing", "Node spacing", 0, 60, 1, v => v + " px"]];
  const fp = $("forces");
  fp.innerHTML = `<div class="fh"><b>Forces</b><span class="fha"><button class="btn" id="freset">Reset</button><button class="fmin" id="fmin" aria-label="Minimise forces panel" title="Minimise (Esc)"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 6l4.5 4.5L12.5 6"/></svg></button></span></div>` + SL.map(([k, lab, mn, mx, st]) =>
    `<label class="fr" for="f-${k}"><span>${lab}</span><output id="o-${k}"></output></label><input type="range" id="f-${k}" min="${mn}" max="${mx}" step="${st}" value="${F[k]}">`).join("") +
    `<div class="fpre"><button class="btn" data-pre="tight">Dense</button><button class="btn" data-pre="def">Balanced</button><button class="btn" data-pre="loose">Airy</button></div>`;
  const PRE = { tight: { distance: 0.6, repel: 0.6, elastic: 0.6, center: 0.03, spacing: 4 }, def: FDEF, loose: { distance: 1.9, repel: 2.4, elastic: 0.2, center: 0.006, spacing: 22 } };
  function syncF() { SL.forEach(([k, , , , , f]) => { $("f-" + k).value = F[k]; $("o-" + k).textContent = f(+F[k]); }); }
  function setF(patch) { Object.assign(F, patch); applyForces(); sim.alpha(0.6).restart(); syncF(); try { localStorage.setItem("rootnote-forces", JSON.stringify(F)); } catch (e) {} }
  SL.forEach(([k]) => $("f-" + k).addEventListener("input", ev => setF({ [k]: +ev.target.value })));
  $("freset").onclick = () => setF({ ...FDEF });
  fp.querySelectorAll("[data-pre]").forEach(b => b.onclick = () => setF({ ...PRE[b.dataset.pre] }));
  function showF(open) { fp.hidden = !open; $("ftog").setAttribute("aria-expanded", open); try { localStorage.setItem("rootnote-forces-open", open ? "1" : ""); } catch (e) {} }
  $("ftog").onclick = () => showF(fp.hidden);
  $("fmin").onclick = () => { showF(false); $("ftog").focus(); };
  addEventListener("keydown", ev => { if (ev.key === "Escape" && !fp.hidden && fp.contains(document.activeElement)) { showF(false); $("ftog").focus(); } });
  try { showF(localStorage.getItem("rootnote-forces-open") === "1"); } catch (e) { showF(false); }
  syncF();

  // ---------- boot
  const nConf = E.filter(e => e.ver.length).length;
  const nTeach = E.filter(e => e.teach).length;
  $("stats").textContent = `${fmt(A.length)} artists · ${fmt(E.length - nTeach)} sourced influences${nTeach ? ` · ${fmt(nTeach)} teacher links` : ""}${nConf ? ` · ${fmt(nConf)} confirmed in original articles` : ""}`;
  seedLayout(); center(); render(0.6); sim.tick(160); tick(); setMode("by");
  const h = decodeURIComponent(location.hash.slice(1));
  if (h) { const i = A.findIndex(a => a.name === h); if (i >= 0) setTimeout(() => select(i), 300); }
  addEventListener("resize", () => sim.alpha(0.2).restart());
})();

```
