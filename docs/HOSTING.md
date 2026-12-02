# Hosting: where Rootnote lives, and the move to Cloudflare

_Written 2026-12-02 at the end of a session. The move to Cloudflare Pages is **half done**: it is waiting on the user. Start at "Where we stopped"._

## Where we stopped (2026-12-02, 10:50 IST)

| Step | State |
|---|---|
| 1. Back up the whole project | **Done and checked** (see "Backup") |
| 2. Make the build serve the same on Cloudflare as on Netlify | **Done**: commit `9d4f1303`, tested on a local Cloudflare server, pushed. Netlify rebuilt from it and the live site is unchanged |
| 3. The user creates the Cloudflare Pages project from GitHub | **Waiting on the user** (steps below) |
| 4. Claude checks the Cloudflare copy at `https://rootnote-music.pages.dev` | Not started |
| 5. Add `music.adityasoni.me` in Cloudflare, then the user changes the GoDaddy record | Not started |
| 6. Claude checks the certificate and the live site on Cloudflare | Not started |
| 7. Tidy up: Netlify becomes the fallback; update CLAUDE.md, PROGRESS.md and memory | Not started |

**Until step 5, nothing has moved.** `music.adityasoni.me` is still served by Netlify.

## The user's steps (step 3)

1. Sign up or log in at **dash.cloudflare.com** (the free plan is enough).
2. **Workers & Pages** → **Create** → the **Pages** tab → **Import an existing Git repository**.
   - Pick **Pages**, not Workers. A Workers custom domain needs the whole domain moved to Cloudflare; Pages works with a CNAME at GoDaddy.
   - **Not "Direct Upload"**: a Direct Upload project can never be connected to Git later, and Git is what makes "push = deploy" keep working.
3. Connect GitHub. When asked which repositories: **Only select repositories → `rootnote`**.
4. Settings:
   - Project name: **`rootnote-music`** (`rootnote.pages.dev` and `rootnote-app.pages.dev` are taken by others; `rootnote-music` was free on 2026-12-02)
   - Production branch: **`main`**
   - Framework preset: **None**
   - Build command: **`node scripts/dist.mjs`**
   - Build output directory: **`dist`**
5. **Save and Deploy**, then tell Claude.

## Claude's checklist for steps 4 to 7

**Step 4: check `https://rootnote-music.pages.dev`** (use the real address if Cloudflare gave another one)
- The build log shows `dist/ ready: 404.html, _headers, …` and about 2,277 shards. Pages free limits are 20,000 files and 25 MiB per file; the build is 2,292 files, 132 MB, and the largest file is `data/core.js` at 4.4 MB.
- `data/core.js` equals `git show HEAD:app/data/core.js` (the committed data, **not** the link audit's local rebuild).
- `curl -I /data/core.js` gives `Cache-Control: public, max-age=300`; a missing path such as `/nope.js` gives **404**; `/` gives 200; `/index.html` gives a 308 to `/` (Pages' pretty URLs; harmless).
- The page has no "Netlify" anywhere (no badge script).
- In a browser: `#Radiohead` opens Radiohead; "Play top tracks" plays "Creep"; Open in… lists Spotify `https://open.spotify.com/search/Creep%20Radiohead/tracks`, YouTube Music `https://music.youtube.com/search?q=Creep%20Radiohead`, and Apple Music `https://music.apple.com/us/album/creep/1097862062?i=1097862231&uo=4`. Genres, Graph, River and Atlas open.
- Expected and harmless: the console shows one 404 for `/favicon.ico` (Rootnote has no favicon; on the netlify.app address Netlify supplies its own).
- The browser tool: `chrome-devtools-axi` needs a named session (`export CHROME_DEVTOOLS_AXI_SESSION=<name>`), then `newpage <url>`, `pages`, `selectpage <id>`. Without that it says "No page is currently selected". `eval` takes an arrow function.

**Step 5: the domain**
- In the Cloudflare Pages project: **Custom domains** → **Set up a custom domain** → `music.adityasoni.me`. Cloudflare then asks for a CNAME.
- At GoDaddy (DNS for `adityasoni.me`): **edit** the existing record `CNAME music → rootnote-music.netlify.app` so it points to **`rootnote-music.pages.dev`**. Edit it; don't add a second record.
- The user was told that for a few minutes during the switch, visitors may see a security warning until Cloudflare issues its certificate.

**Step 6: check the switch**
- `dig @ns07.domaincontrol.com music.adityasoni.me CNAME +short` and `dig @8.8.8.8 …` both show `rootnote-music.pages.dev.`
- `curl -I https://music.adityasoni.me/` gives 200 with `server: cloudflare` and a valid certificate (`openssl s_client -connect music.adityasoni.me:443 -servername music.adityasoni.me`).
- Repeat the browser checks from step 4 on `https://music.adityasoni.me`.
- `http://` redirects to `https://`. Pages should do this itself; this hasn't been seen yet, so check it.

**Step 7: tidy up**
- Keep the Netlify site **`rootnote-music`** (`https://rootnote-music.netlify.app`) as the fallback. Don't delete it without the user's say-so. In Netlify, `music.adityasoni.me` is still set as its custom domain. Remove it only after Cloudflare is confirmed working, and ask the user first. If it is left, Netlify's certificate renewal for that name will simply fail in March 2027.
- After the move, **a push to `main` deploys to both** Cloudflare (the real site) and Netlify (the fallback). Whether to stop Netlify's builds is the user's call.
- Update: the memory note `push-and-deploy.md` (Cloudflare is the live host and deploys from GitHub; the Netlify CLI deploy no longer releases the live site); `CLAUDE.md` if it mentions hosting; `docs/PROGRESS.md` (its "Address" section says Netlify); and this file.
- Only after step 6 succeeds: tell the user that the old `adityasoni.me` site (also on Netlify, created 2023) does **not** show the badge, so it can stay where it is.

**Rollback at any point:** set the GoDaddy CNAME `music` back to `rootnote-music.netlify.app`. Netlify still holds the domain and its certificate (valid to 2027-03-01).

## Why we are moving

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
- **Every push to `main` goes live**: Netlify auto-builds `main` (confirmed: `bbf40dff` and `9d4f1303` deployed that way), and Cloudflare will too once connected. Commit only your own files with `git commit --only <paths>`; never commit the audit thread's files (`app/data/**`, `data/*.json`, `data/verified.json`, `scripts/{build,extract,validate,test-extract,audit-*,evkey,spot-check}.mjs`, `docs/{DATA_MODEL,SOURCING_POLICY}.md`, and its edits in `CLAUDE.md` and `docs/PROGRESS.md`).
- **Don't rename the Netlify site `rootnote-music`** while the GoDaddy CNAME points at it.
- The scripts' User-Agent keeps `https://rootnote-music.netlify.app` **on purpose**: it still works, and `adityasoni.me` would put the user's name in requests to Wikipedia and other sites.
- Netlify commands: the `netlify` command isn't installed; use `npx -y netlify-cli …` (site id `cdcea4c6-466c-4afc-a825-0c6d558e15a6`). Copying the Netlify token into GitHub secrets was blocked earlier; don't retry without the user's say-so.

## Other work in flight (as of 2026-12-02)

- **The link audit** (another Claude session, `music-graph-07`): the user asked it to check that every connection is factual and sourced, and to remove artists with no links. Interim numbers at 2026-12-02 01:25 IST: 88,381 links → 76,566 kept, 11,815 removed, 181 turned round; 154 non-artist nodes rejected ("Goth subculture", "orchestration", …). It has rebuilt `app/data` **locally only**. Nothing is committed, pushed or deployed, and **the user has not approved it**. Suggested to the user: before approving, ask that thread for a sample of the removed links, since dropping 13% is a big cut.
- **"Open in" (shipped, live):** the player's button opens the playing song in Spotify, YouTube Music or Apple Music. Still unchecked: the handover to installed phone apps, and Apple Music links for users in India (links use the US store).
- **Spotify login:** dropped because of Spotify's 5-user limit; the working code is parked locally in `parked/spotify-login/` (never committed; it is in the backup).
- **No favicon:** Rootnote has never had one. Claude offered to make one; the user hasn't answered.
