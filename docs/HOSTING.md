# Hosting: where Rootnote lives, and the move to Cloudflare

_Updated 2026-12-02, 23:50 IST. **The move is done.** `music.adityasoni.me` is served by **Cloudflare Pages**, with no badge. Netlify is the fallback. The user decided to keep Netlify as it is (2026-12-03)._

## Where things stand (2026-12-02, 23:50 IST)

| Step | State |
|---|---|
| 1. Back up the whole project | **Done and checked** (see "Backup") |
| 2. Make the build serve the same on Cloudflare as on Netlify | **Done**: commit `9d4f1303` |
| 3. Create the Cloudflare Pages project from GitHub | **Done 23:36**, by Claude in the user's Brave (user signed in to Cloudflare with Google) |
| 4. Check the Cloudflare copy at `https://rootnote-music.pages.dev` | **Done**: every check passed |
| 5. Add `music.adityasoni.me` in Cloudflare; edit the GoDaddy record | **Done 23:41**, by Claude in the user's Brave |
| 6. Check the certificate and the live site on Cloudflare | **Done**: active from 23:44:47, all checks passed |
| 7. Tidy up Netlify | **Decided 2026-12-03: keep Netlify as it is** (see step 7 below) |

## How it is set up now

- **Cloudflare account:** the user's own (signed in with Google), account id `146795a75414e34f0e9467be7946aa1e`. Dashboard: `https://dash.cloudflare.com/146795a75414e34f0e9467be7946aa1e/pages/view/rootnote-music`.
- **Pages project `rootnote-music`**, Git-connected (not Direct Upload). Source `adityasoni2019/rootnote` through the **Cloudflare Workers and Pages** GitHub app, installed on the user's account with **only `rootnote`** selected. Settings: production branch `main`, **automatic deployments enabled**, framework preset None, build command `node scripts/dist.mjs`, output `dist`, build system v3, build watch paths `*`.
- **Push = deploy:** every push to `main` builds and goes live on music.adityasoni.me in a minute or two. Pushes to other branches get a preview URL on `*.rootnote-music.pages.dev` and don't touch the live site. Preview URLs are public by default.
- **First deploy:** commit `da8d3e7`; build log `dist/ ready: 404.html, _headers, … · shards 2277`. It took about 20 seconds to build and 30 seconds to go live.
- **Domain:** GoDaddy DNS for `adityasoni.me` has `CNAME music → rootnote-music.pages.dev.` (TTL 1 hour). The record was edited in place; the other six records are untouched (`A @ 75.2.60.5`, `CNAME www → adityasoni.netlify.app`, NS, SOA, `_domainconnect`).
- **Certificate:** issued by Cloudflare (Google Trust Services WE1), valid 2026-12-02 to 2027-03-02 and renewed by Cloudflare.
- **Netlify (fallback):** the site `rootnote-music` still auto-builds every push to `main` and serves `https://rootnote-music.netlify.app`, with the badge. Netlify still lists `music.adityasoni.me` as its custom domain, and its Let's Encrypt certificate for it runs to 2027-03-01.

## Checks run on 2026-12-02 (all passed)

On `https://rootnote-music.pages.dev`, then again on `https://music.adityasoni.me` against Cloudflare's edge (172.66.47.50):
- `data/core.js` is byte-for-byte `git show HEAD:app/data/core.js` (sha256 `af099e17…`): the committed data, **not** the link audit's local rebuild.
- `/data/*` sends `cache-control: public, max-age=300`; `/nope.js` gives 404 (`404.html`); `/` gives 200; `/index.html` gives a 308 to `/`; `http://` gives a 301 to `https://`.
- No "Netlify" in the page, no badge script, no badge element.
- In Brave: `#Radiohead` opens with its graph and inspector; "Play top tracks" plays "Creep"; "Open in" lists Spotify and YouTube Music searches and the exact Apple Music link; Genres, River, Atlas and Graph all open. The only console 404s are for `/favicon.ico` (expected: there is no favicon).
- `dig` at ns07/ns08.domaincontrol.com, 8.8.8.8 and 1.1.1.1 all return `rootnote-music.pages.dev.`
- **Caching after the switch:** the user's home router (192.168.1.1) kept the old Netlify answer for up to the 1-hour TTL, so the user's own browser showed Netlify (with the badge) until about 00:42 IST. Nothing was wrong.
- Not related to hosting, but seen during the checks: `player.js` `fade()` can set `audio.volume` to a tiny negative number (−5e-13) and throw `IndexSizeError`. It happens on Netlify too. The fix is to clamp the volume to 0–1.

## How the project was created (for the record, or to do it again)

1. dash.cloudflare.com → **Workers & Pages** → **Create** → **Pages** → **Import an existing Git repository**. Use Pages, not Workers: a Workers custom domain needs the whole domain moved to Cloudflare, while Pages works with a CNAME at GoDaddy. Don't use Direct Upload: a Direct Upload project can never be connected to Git later.
2. **Connect GitHub**: authorize "Cloudflare Workers and Pages" (by Cloudflare), then install it with **Only select repositories → `rootnote`**.
3. Project name `rootnote-music` (`rootnote` and `rootnote-app` are taken on pages.dev), branch `main`, preset None, build `node scripts/dist.mjs`, output `dist` → **Save and Deploy**.
4. Project → **Custom domains** → **Set up a custom domain** → `music.adityasoni.me` → **My DNS provider** ("Begin CNAME setup") → edit the GoDaddy CNAME `music` to `rootnote-music.pages.dev` → **Check DNS records**. Cloudflare issued the certificate about 3 minutes later.
- The browser tool: Brave is the browser to use (the user's instruction, 2026-12-02). Turn on remote debugging at `brave://inspect/#remote-debugging`; then `export CHROME_DEVTOOLS_AXI_SESSION=brave CHROME_DEVTOOLS_AXI_BROWSER_URL="ws://127.0.0.1:9222<path from ~/Library/Application Support/BraveSoftware/Brave-Browser/DevToolsActivePort>"`, then `pages`, `selectpage <id>`, and `newpage <url>`. In zsh, don't keep the command in a variable (`$A` isn't word-split); use a function.

## Step 7: Netlify (decided 2026-12-03: keep it as is)

- **The user's decision: leave Netlify exactly as it is.** Its builds stay on and the site stays, including the `music.adityasoni.me` entry in its custom domains. Don't change any of it unless the user asks.
- **Push = deploy, confirmed:** pushing `2bf749f1` on 2026-12-03 made Cloudflare build and deploy it on its own (GitHub check "Cloudflare Pages": success; deployment `514aef81`).
- So a push to `main` deploys to both Cloudflare (the real site) and Netlify (the fallback).
- Netlify still lists `music.adityasoni.me` as a custom domain. That's harmless; its certificate renewal for that name will simply fail in March 2027.
- **Don't rename the Netlify site** while it is the fallback: the rollback depends on the name `rootnote-music.netlify.app`.
- The old `adityasoni.me` site (Netlify, created 2023, `www` CNAME and the `A` record) does **not** show the badge, so it can stay where it is.

**Rollback at any point:** at GoDaddy, set the CNAME `music` back to `rootnote-music.netlify.app`. Netlify still holds the domain and its certificate (valid to 2027-03-01).

## Why we moved

- The user asked for `rootnote.netlify.app`. **Another Netlify account owns it.** The rename was tried, and Netlify refused it (422). It is not on the user's account (`adityasoni2019`).
- The user then chose **`music.adityasoni.me`**. It went live on Netlify on 2026-12-02: GoDaddy CNAME `music → rootnote-music.netlify.app`, Let's Encrypt certificate (issued 2026-12-01 20:51 UTC, expires 2027-03-01), HTTP→HTTPS redirect, everything checked in a browser.
- The user saw **"Powered by Netlify"** on it. Netlify's proxy injects `<script src="/.netlify/scripts/hud?variant=public" … data-account-tier="free">` into every page. Its own source says that on the free tier the badge is part of the plan and can't be hidden. Sites created recently (`rootnote-music` 2026-11-19, `footnote-books` 2026-11-20) have the site flag `built_with_badge_enabled: true`; the 2023 `adityasoni` site has `false` and shows nothing. **We chose not to flip that flag through the API**: it would be going around Netlify's plan terms.
- Options weighed: pay Netlify (the badge goes with the free plan; nothing else changes); **GitHub Pages** (free only for **public** repos, and `adityasoni2019/rootnote` is private); **Cloudflare Pages** (free, injects nothing, no bandwidth cap, builds private repos from GitHub). The user picked Cloudflare.

## Backup (taken 2026-12-02 before anything moved)

`/Users/adityasoni/Backups/rootnote-2026-12-02/` (6.4 GB), with its own `README.txt`:
- `music-graph/`: a full copy of the project folder (299,381 files), including uncommitted work: the link audit's rebuilt `app/data` and `data/`, its scripts, `data/verified.json`, `parked/spotify-login/`, `data/cache/` (5.6 GB), `.venv`, and `.git`.
  - **Checked:** byte-for-byte (rsync checksum dry run) for everything except `data/cache`, which was checked by size and date. Both showed no differences. Every one of the 2,318 uncommitted changes was accounted for: 2,060 modified and 25 untracked files are in the copy, and the 233 files the audit's rebuild deleted (`app/data/d/2044.json` …) are in the git bundle.
- `rootnote-all-branches.bundle`: the complete git history, all branches and tags (`main` = `bbf40dff` then, `checkpoint/pre-genre-features`, tag `checkpoint-2026-11-23-pre-genre`). `git bundle verify` reported it okay and complete. Restore: `git clone rootnote-all-branches.bundle restored`.
- `netlify/`: the site's settings and recent deploys. `claude-memory/`: Claude's project notes.
- **Caveat:** the backup is on the same disk as the project, so a dead disk would lose both. Claude offered to copy it to an external drive or iCloud; the user hasn't answered.

## What commit 9d4f1303 changed (`scripts/dist.mjs`)

- It writes `dist/_headers` with `/data/*  Cache-Control: public, max-age=300`. Cloudflare Pages ignores `netlify.toml`, which holds the same rule; both hosts read `_headers`.
- It writes `dist/404.html` (in the app's colours, with a link home). Without it, Cloudflare Pages treats the site as a single-page app and answers **every** missing path with `index.html` and status 200, so a missing data shard would come back as HTML. Netlify now serves this page, with status 404, for missing paths too (checked on music.adityasoni.me after the push).
- Tested with `npx wrangler pages dev dist` (wrangler 4.170.0) on a build from a clean git worktree of the commit, then confirmed live on Netlify after the push.

## Rules that still apply

- **Never deploy or run `scripts/dist.mjs` from the shared working folder.** `dist.mjs` copies all of `app/`, and `app/data/**` there holds the **link audit's rebuild, which the user has not approved**. Build from a clean `git worktree` of a commit, or let the host build from GitHub.
- **Every push to `main` goes live**: Cloudflare Pages auto-builds `main` for music.adityasoni.me, and Netlify still auto-builds it for the fallback address. Commit only your own files with `git commit --only <paths>`; never commit the audit thread's files (`app/data/**`, `data/*.json`, `data/verified.json`, `scripts/{build,extract,validate,test-extract,audit-*,evkey,spot-check}.mjs`, `docs/{DATA_MODEL,SOURCING_POLICY}.md`, and its edits in `CLAUDE.md` and `docs/PROGRESS.md`).
- **Don't rename the Netlify site `rootnote-music`** while it is the rollback target. **Don't rename the Cloudflare project `rootnote-music`**: the GoDaddy CNAME points at `rootnote-music.pages.dev`.
- The scripts' User-Agent keeps `https://rootnote-music.netlify.app` **on purpose**: it still works, and `adityasoni.me` would put the user's name in requests to Wikipedia and other sites.
- Netlify commands: the `netlify` command isn't installed; use `npx -y netlify-cli …` (site id `cdcea4c6-466c-4afc-a825-0c6d558e15a6`). Copying the Netlify token into GitHub secrets was blocked earlier; don't retry without the user's say-so.

## Other work in flight (as of 2026-12-02)

- **The link audit** (another Claude session): finished locally and waiting for the user's approval. Final numbers and the handover are in `docs/AUDIT-2026-12-02.md` (32,703 artists, 77,028 links, 688 turned round). It has rebuilt `app/data` **locally only**. Nothing is committed, pushed or deployed. Once approved and pushed, Cloudflare deploys it like any other push.
- **"Open in" (shipped, live):** the player's button opens the playing song in Spotify, YouTube Music or Apple Music. Still unchecked: the handover to installed phone apps, and Apple Music links for users in India (links use the US store).
- **Spotify login:** dropped because of Spotify's 5-user limit; the working code is parked locally in `parked/spotify-login/` (never committed; it is in the backup).
- **No favicon:** Rootnote has never had one. Claude offered to make one; the user hasn't answered.
