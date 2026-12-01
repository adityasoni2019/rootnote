/* Rootnote player: play any artist's music without leaving the site.
   Where the music comes from (IDs are facts from Wikidata, fetched by scripts/listen.mjs and shipped in the shards):
   - Apple Music artist ID (P2850) -> iTunes Lookup API -> the artist's top songs, in Apple's popularity order, as
     30-second previews played by our own player (bottom bar).
   - No Apple Music ID: iTunes Search for an artist with exactly the same name. Used only when exactly one artist
     matches, and always labelled "matched by name" so nobody mistakes a guess for a fact.
   - Spotify artist ID (P1902) -> Spotify's embedded artist player in the inspector: full tracks for listeners signed in
     to Spotify, previews otherwise.
   Ways to listen: top tracks of one artist; "lineage radio" (one song from each artist that influenced it, or that it
   influenced, following the direction toggle); and "play the scene" for a genre, family, city or country (lens.js
   renders [data-radio] buttons, this file plays them). Talks to the graph only through window.RN. */
(function () {
  const RN = window.RN; if (!RN) return;
  const { A, inn, out, deg, esc, norm } = RN;
  const $ = id => document.getElementById(id);
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const ICON = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5.5v13l11-6.5z"/></svg>',
    pause: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 5h3.6v14H7zM13.4 5H17v14h-3.6z"/></svg>',
    prev: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 5h2.4v14H6zM19 5.5v13L9.5 12z"/></svg>',
    next: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15.6 5H18v14h-2.4zM5 5.5v13L14.5 12z"/></svg>',
    eq: '<span class="eqz" aria-hidden="true"><i></i><i></i><i></i></span>',
  };

  // ---------- Apple Music (iTunes Search API: CORS-enabled, no key). Requests are queued and spaced to stay polite.
  let chain = Promise.resolve(), last = 0;
  function itunes(q) {
    const run = async () => {
      for (let t = 0; t < 3; t++) {
        const wait = Math.max(0, last + 320 - Date.now()); if (wait) await sleep(wait); last = Date.now();
        const r = await fetch("https://itunes.apple.com/" + q);
        if (r.ok) return r.json();
        if (r.status !== 403 && r.status !== 429 && r.status < 500) throw new Error("Apple Music " + r.status);
        await sleep(1500 * (t + 1));
      }
      throw new Error("Apple Music is rate-limiting us. Try again in a minute.");
    };
    const p = chain.then(run, run); chain = p.catch(() => {}); return p;
  }
  const store = (() => { try { const s = window.localStorage; s.getItem("x"); return s; } catch (e) { return null; } })();
  const CK = "rn-music2:", TTL = 4 * 864e5;
  const cget = k => { if (!store) return null; try { const v = JSON.parse(store.getItem(CK + k)); return v && Date.now() - v.t < TTL ? v.d : null; } catch (e) { return null; } };
  const cset = (k, d) => { if (!store) return; try { store.setItem(CK + k, JSON.stringify({ t: Date.now(), d })); } catch (e) { try { Object.keys(store).filter(x => x.startsWith(CK)).slice(0, 300).forEach(x => store.removeItem(x)); } catch (e2) {} } };
  const baseTitle = t => norm(t.replace(/\s*[([].*?(remaster|version|live|mono|stereo|edit|mix|demo|single|deluxe|anniversary)[^)\]]*[)\]]/gi, "").replace(/\s+-\s+.*(remaster|version|live|edit|mix|mono|stereo).*$/i, "")).trim();
  async function songs(am) {
    const hit = cget("a" + am); if (hit) return hit;
    const d = await itunes(`lookup?id=${am}&entity=song&limit=40&country=US`);
    const art = d.results.find(r => r.wrapperType === "artist"), seen = new Set(), tracks = [];
    for (const r of d.results) {
      if (r.wrapperType !== "track" || r.kind !== "song" || !r.previewUrl) continue;
      const k = baseTitle(r.trackName); if (seen.has(k)) continue; seen.add(k);
      tracks.push({ title: tidy(r.trackName), artist: r.artistName, album: tidy(r.collectionName), year: (r.releaseDate || "").slice(0, 4), art: (r.artworkUrl100 || "").replace(/100x100bb/, "{s}x{s}bb"), url: r.previewUrl, link: r.trackViewUrl || "" });
      if (tracks.length >= 10) break;
    }
    const v = { tracks, page: art?.artistLinkUrl || "", am };
    cset("a" + am, v); return v;
  }
  async function byName(i) {
    const key = "n" + norm(A[i].name), hit = cget(key); if (hit !== null) return hit || null;
    const d = await itunes(`search?term=${encodeURIComponent(A[i].name)}&entity=musicArtist&attribute=artistTerm&limit=25&country=US`);
    const same = d.results.filter(r => norm(r.artistName) === norm(A[i].name));
    // Several artists share the name: keep the one whose Apple genre agrees with this artist's genres, if exactly one does.
    // One artist: still refuse it when the genres clearly disagree (a pop singer is not the hardcore band of the same name).
    const fit = same.map(r => genreFit(r.primaryGenreName, A[i].genres));
    let id = 0;
    if (same.length === 1) id = fit[0] === -1 ? 0 : same[0].artistId;
    else if (same.length > 1) { const ok = same.filter((r, k) => fit[k] === 1); if (ok.length === 1) id = ok[0].artistId; }
    cset(key, id); return id || null;
  }
  // Apple's primary genre -> words that would appear in our (Wikipedia / Wikidata) genre tags. 1 agree, -1 disagree, 0 unknown.
  const AG = [[/rock|alternative|punk|metal|indie|grunge/i, /rock|punk|metal|indie|grunge|emo|alternative|shoegaze|new wave|post-|hardcore|garage|psychedel|noise|math|stoner|doom|thrash|sludge/i],
    [/hip.?hop|rap/i, /hip hop|hip-hop|rap|trap|grime|drill|boom bap|horrorcore/i], [/r&b|soul|funk/i, /r&b|rhythm and blues|soul|funk|disco|gospel|doo.wop|motown|new jack/i],
    [/electronic|dance|house|techno/i, /electr|techno|house|dance|ambient|trance|drum and bass|jungle|dubstep|edm|idm|synth|industrial|garage|breakbeat|downtempo|trip hop/i],
    [/jazz/i, /jazz|bop|swing|big band|fusion|ragtime|dixieland/i], [/blues/i, /blues|boogie/i], [/country/i, /country|bluegrass|americana|western|honky|rockabilly|outlaw/i],
    [/singer|folk/i, /folk|singer|acoustic|americana|country|chanson|ballad/i], [/classical|opera/i, /classical|opera|orchestr|baroque|romantic|contemporary|minimalis|chamber|symphon|avant|choral/i],
    [/latin|salsa|tropical|reggaeton/i, /latin|salsa|samba|bossa|reggaeton|tango|cumbia|bolero|mambo|son |merengue|bachata|mpb|ranchera/i], [/reggae/i, /reggae|ska|dub|dancehall|rocksteady|calypso/i],
    [/soundtrack|score/i, /film|score|soundtrack|composer|orchestr|classical/i], [/pop/i, /pop|dance|synth|teen|bubblegum|disco|new wave/i], [/world/i, /world|traditional|folk|afro|highlife|qawwali|bhangra|raï|gnawa/i]];
  function genreFit(apple, ours) {
    if (!apple || !ours) return 0;
    const rows = AG.filter(([a]) => a.test(apple)); if (!rows.length) return 0;
    return rows.some(([, w]) => w.test(ours)) ? 1 : -1;
  }
  const tidy = t => String(t || "").replace(/\s*[([]+[^)\]]*\b(remaster(ed)?|deluxe|anniversary|expanded|bonus track)\b[^)\]]*[)\]]+/gi, "").replace(/\s+-\s+(\d{4}\s+)?(digital\s+)?remaster(ed)?(\s+\d{4})?.*$/i, "").trim();
  const done = new Map(), pend = new Map();
  function resolve(i) {
    if (done.has(i)) return Promise.resolve(done.get(i));
    if (pend.has(i)) return pend.get(i);
    const p = (async () => {
      if (!A[i].det) await RN.loadArtist(i);
      const L = A[i].listen || {}, sp = L.sp || null;
      let r = null;
      for (const am of L.am || []) { const t = await songs(am); if (t.tracks.length) { r = { ...t, how: "id" }; break; } }
      if (!r) { const am = await byName(i); if (am) { const t = await songs(am); if (t.tracks.length) r = { ...t, how: "name" }; } }
      r = { ...(r || { tracks: [], page: "", how: "none" }), sp };
      done.set(i, r); return r;
    })();
    pend.set(i, p); p.finally(() => pend.delete(i)).catch(() => {}); return p;
  }
  RN.onTrack = RN.onTrack || []; // called with the song in the bar (null when there is none) and whether the next one is loading: open.js
  const track = (song, loading = false) => RN.onTrack.forEach(f => f(song, loading));
  const artUrl = (t, s) => t && t.art ? t.art.replace(/\{s\}/g, s) : "";
  const ytUrl = i => "https://www.youtube.com/results?search_query=" + encodeURIComponent(A[i].name);

  // ---------- the bar
  const app = document.querySelector(".app");
  const bar = document.createElement("div");
  bar.className = "player"; bar.id = "player"; bar.hidden = true; bar.setAttribute("role", "region"); bar.setAttribute("aria-label", "Music player");
  bar.innerHTML = `<div class="pl-line"><i id="plLine"></i></div>
    <button class="pl-art" id="plArt" title="Open this artist" aria-label="Open this artist"><img alt=""></button>
    <div class="pl-meta"><div class="pl-t" id="plT"></div><div class="pl-a"><button id="plA"></button><span id="plWhy"></span></div></div>
    <div class="pl-ctl"><button id="plPrev" aria-label="Previous">${ICON.prev}</button><button class="pl-pp" id="plPP" aria-label="Play">${ICON.play}</button><button id="plNext" aria-label="Next">${ICON.next}</button></div>
    <div class="pl-seek"><span id="plCur">0:00</span><input id="plSeek" type="range" min="0" max="30" step="0.1" value="0" aria-label="Seek"><span id="plDur">0:30</span></div>
    <div class="pl-src" id="plSrc"></div>
    <div class="pl-open" id="plOpen" hidden></div>
    <button class="pl-qb" id="plQB" aria-expanded="false" aria-controls="plQ" title="Queue"><span>Queue</span><b id="plQN"></b></button>
    <button class="pl-x" id="plX" aria-label="Stop and close the player">✕</button>
    <div class="pl-q" id="plQ" hidden></div>`;
  app.append(bar);
  const audio = new Audio(); audio.preload = "auto";
  let Q = [], qi = -1, ctx = "", cur = null, token = 0;
  const fmtT = s => isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}` : "0:00";

  function setQueue(items, label, start = 0) { Q = items; ctx = label; go(start); }
  async function go(k, dir = 1) {
    if (k < 0 || k >= Q.length) { if (k >= Q.length) stopAt(); return; }
    const my = ++token; qi = k; const it = Q[k];
    showBar(); paintBar({ loading: true, it });
    let r; try { r = await resolve(it.i); } catch (e) { if (my !== token) return; toast(e.message || "Couldn’t reach Apple Music."); paintBar({ it, error: true }); return; }
    if (my !== token) return;
    const tr = r.tracks[it.k] || r.tracks[0];
    if (!tr) { // nothing playable for this artist: skip in the direction of travel
      if (Q.length > 1 && k + dir >= 0 && k + dir < Q.length) { toast(`No previews found for ${A[it.i].name}. Skipping.`); return go(k + dir, dir); }
      paintBar({ it, none: true, r }); return;
    }
    cur = { i: it.i, tr, r, k: r.tracks.indexOf(tr) };
    audio.src = tr.url; audio.currentTime = 0; audio.volume = 0;
    try { await audio.play(); } catch (e) { if (my === token) paintBar({ it }); }
    fade(1);
    RN.playing = it.i; RN.repaint();
    paintBar({ it }); syncLists(); media();
    const nx = Q[k + 1]; if (nx) resolve(nx.i).catch(() => {}); // warm the next artist
  }
  let fadeRaf = 0;
  function fade(to) { cancelAnimationFrame(fadeRaf); const from = audio.volume, t0 = performance.now();
    const step = t => { const p = Math.min(1, (t - t0) / 700); audio.volume = from + (to - from) * p; if (p < 1) fadeRaf = requestAnimationFrame(step); }; fadeRaf = requestAnimationFrame(step); }
  function toggle() { if (!cur) return; if (audio.paused) { audio.play().catch(() => {}); fade(1); } else audio.pause(); }
  function stopAt() { audio.pause(); syncLists(); paintPP(); }
  function closeBar() { token++; audio.pause(); audio.removeAttribute("src"); cur = null; Q = []; qi = -1; RN.playing = null; RN.repaint(); bar.hidden = true; document.body.classList.remove("has-player"); track(null); syncLists(); }
  function showBar() { if (bar.hidden) { bar.hidden = false; document.body.classList.add("has-player"); } }
  function paintPP() { const on = cur && !audio.paused; $("plPP").innerHTML = on ? ICON.pause : ICON.play; $("plPP").setAttribute("aria-label", on ? "Pause" : "Play"); bar.classList.toggle("on", !!on); }
  function paintBar({ it, loading, none, error }) {
    const i = it.i, tr = cur && cur.i === i ? cur.tr : null;
    $("plT").textContent = loading ? "Finding their music…" : none ? "No previews found" : error ? "Couldn’t load" : tr ? tr.title : "";
    $("plA").textContent = A[i].name;
    $("plWhy").textContent = it.why ? " · " + it.why : ctx ? " · " + ctx : "";
    const img = $("plArt").querySelector("img"); if (tr && tr.art) { img.src = artUrl(tr, 120); img.hidden = false; } else if (loading || !tr) { img.removeAttribute("src"); img.hidden = true; }
    const r = cur && cur.i === i ? cur.r : null;
    track(tr && !loading ? { title: tr.title, artist: tr.artist, node: A[i].name, apple: tr.link } : null, !!loading);
    $("plSrc").innerHTML = tr ? `${r.how === "name" ? '<span class="pl-warn" title="No Apple Music ID on Wikidata for this artist; matched by exact name">matched by name</span> · ' : ""}30-sec preview from <a href="${esc(tr.link || r.page)}" target="_blank" rel="noopener">Apple Music</a>`
      : none ? `<a href="${esc(ytUrl(i))}" target="_blank" rel="noopener">Search YouTube ↗</a>` : "";
    $("plQN").textContent = Q.length > 1 ? `${qi + 1}/${Q.length}` : "";
    $("plQB").hidden = Q.length < 2;
    $("plPrev").disabled = qi <= 0 && !(cur && audio.currentTime > 3); $("plNext").disabled = qi >= Q.length - 1;
    bar.classList.toggle("busy", !!loading);
    paintPP(); if (!$("plQ").hidden) paintQueue();
  }
  function paintQueue() {
    $("plQ").innerHTML = `<div class="pl-qh"><b>${esc(ctx || "Queue")}</b><span>${Q.length} ${Q.length === 1 ? "song" : "songs"}</span></div>` + Q.map((it, k) => {
      const r = done.get(it.i), tr = r && (r.tracks[it.k] || r.tracks[0]);
      return `<button class="pl-qi${k === qi ? " on" : ""}${r && !tr ? " dead" : ""}" data-q="${k}"><span class="n">${k === qi && cur && !audio.paused ? ICON.eq : k + 1}</span><span class="tt">${esc(tr ? tr.title : A[it.i].name)}<small>${esc(tr ? A[it.i].name : r ? "no previews" : "")}${it.why ? " · " + esc(it.why) : ""}</small></span></button>`; }).join("");
    $("plQ").querySelectorAll("[data-q]").forEach(b => b.onclick = () => go(+b.dataset.q));
    const on = $("plQ").querySelector(".on"); if (on) on.scrollIntoView({ block: "nearest" });
  }
  audio.addEventListener("timeupdate", () => { const d = audio.duration || 30, t = audio.currentTime; $("plCur").textContent = fmtT(t); $("plDur").textContent = fmtT(d); $("plSeek").max = d; if (!seeking) $("plSeek").value = t; $("plLine").style.width = (t / d * 100) + "%"; });
  audio.addEventListener("play", () => { paintPP(); syncLists(); });
  audio.addEventListener("pause", () => { paintPP(); syncLists(); });
  audio.addEventListener("ended", () => { if (qi < Q.length - 1) go(qi + 1); else stopAt(); });
  audio.addEventListener("error", () => { if (!cur || !audio.getAttribute("src")) return; toast("That preview wouldn’t play."); if (qi < Q.length - 1) go(qi + 1); });
  let seeking = false; const seek = $("plSeek");
  seek.addEventListener("input", () => { seeking = true; $("plCur").textContent = fmtT(+seek.value); });
  seek.addEventListener("change", () => { audio.currentTime = +seek.value; seeking = false; });
  $("plPP").onclick = toggle;
  $("plPrev").onclick = () => { if (audio.currentTime > 3) { audio.currentTime = 0; return; } go(qi - 1, -1); };
  $("plNext").onclick = () => go(qi + 1);
  $("plX").onclick = closeBar;
  const openCur = () => { if (Q[qi]) RN.select(Q[qi].i, { pan: true }); };
  $("plA").onclick = openCur; $("plArt").onclick = openCur;
  $("plQB").onclick = () => { const q = $("plQ"), o = q.hidden; q.hidden = !o; $("plQB").setAttribute("aria-expanded", o); if (o) paintQueue(); };
  document.addEventListener("click", e => { const q = $("plQ"); if (!q.hidden && !q.contains(e.target) && !$("plQB").contains(e.target)) { q.hidden = true; $("plQB").setAttribute("aria-expanded", "false"); } });
  addEventListener("keydown", e => {
    if (bar.hidden || !cur) return;
    const t = e.target, typing = t && (/^(INPUT|TEXTAREA|SELECT|BUTTON|A)$/.test(t.tagName) || t.isContentEditable || (t.closest && t.closest("g.node")));
    if (e.key === " " && !typing) { e.preventDefault(); toggle(); }
    else if (e.key === "Escape" && !$("plQ").hidden) { $("plQ").hidden = true; }
  });
  function media() {
    if (!("mediaSession" in navigator) || !cur) return;
    try {
      navigator.mediaSession.metadata = new MediaMetadata({ title: cur.tr.title, artist: cur.tr.artist, album: cur.tr.album, artwork: cur.tr.art ? [{ src: artUrl(cur.tr, 600), sizes: "600x600", type: "image/jpeg" }] : [] });
      navigator.mediaSession.setActionHandler("play", toggle); navigator.mediaSession.setActionHandler("pause", toggle);
      navigator.mediaSession.setActionHandler("previoustrack", () => go(qi - 1, -1)); navigator.mediaSession.setActionHandler("nexttrack", () => go(qi + 1));
    } catch (e) {}
  }
  let toastT = 0;
  function toast(msg) { let t = $("pltoast"); if (!t) { t = document.createElement("div"); t.id = "pltoast"; t.className = "pl-toast"; t.setAttribute("role", "status"); app.append(t); } t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove("show"), 2600); }

  // ---------- ways to listen
  const isPlaying = (i, k) => cur && cur.i === i && (k == null || cur.k === k) && !audio.paused;
  function playArtist(i, k = 0) {
    if (cur && cur.i === i && cur.k === k && Q[qi] && Q[qi].i === i && !Q[qi].why) { toggle(); return; }
    const my = ++token; showBar(); paintBar({ loading: true, it: { i, k } });
    resolve(i).then(r => {
      if (my !== token) return;
      if (!r.tracks.length) { Q = [{ i, k: 0 }]; qi = 0; ctx = ""; paintBar({ it: Q[0], none: true, r }); return; }
      setQueue(r.tracks.map((t, n) => ({ i, k: n })), `${A[i].name}: top tracks`, Math.min(k, r.tracks.length - 1));
    }).catch(e => { if (my === token) { toast(e.message || "Couldn’t reach Apple Music."); paintBar({ it: { i, k }, error: true }); } });
  }
  function lineageIds(i, m = RN.mode, max = 24) {
    const L = (m === "by" ? inn[i] : out[i]).filter(e => !e.teach).map(e => ({ e, j: m === "by" ? e.from : e.to }));
    L.sort((a, b) => b.e.n - a.e.n || deg[b.j] - deg[a.j]);
    return L.slice(0, max).map(x => x.j);
  }
  function lineage(i, m = RN.mode) {
    const ids = lineageIds(i, m);
    const why = m === "by" ? `influenced ${A[i].name}` : `influenced by ${A[i].name}`;
    setQueue([{ i, k: 0, why: "where it starts" }, ...ids.map(j => ({ i: j, k: 0, why }))], m === "by" ? `Lineage radio: ${A[i].name} and its roots` : `Lineage radio: ${A[i].name} and its heirs`);
  }
  function radio(ids, label) { const seen = new Set(); ids = ids.filter(i => A[i] && !seen.has(i) && seen.add(i)).slice(0, 40); if (ids.length) setQueue(ids.map(i => ({ i, k: 0 })), label); }

  // ---------- inspector: the Listen block
  RN.onInspect.push((i, insp) => {
    const ih = insp.querySelector(".ih"); if (!ih) return;
    const box = document.createElement("div"); box.className = "listen"; box.dataset.i = i; ih.append(box);
    if (done.has(i)) fill(box, i, done.get(i));
    else { fill(box, i, null); resolve(i).then(r => { if (box.isConnected) fill(box, i, r); }).catch(e => { if (box.isConnected) fill(box, i, { tracks: [], how: "err", err: e.message, sp: (A[i].listen || {}).sp }); }); }
  });
  const expandedLists = new Set();
  function fill(box, i, r) {
    const nL = lineageIds(i).length, m = RN.mode, sp = r ? r.sp : (A[i].listen || {}).sp;
    const head = `<div class="lh"><span>Listen</span>${r && r.how === "name" ? '<small class="pl-warn" title="No Apple Music ID on Wikidata for this artist; matched by exact name">matched by name</small>' : ""}</div>`;
    const radioBtn = nL ? `<button class="btn lrad" data-lin="${i}" title="${m === "by" ? `A song from ${A[i].name}, then one from each artist that influenced it` : `A song from ${A[i].name}, then one from each artist it influenced`}">Lineage radio <span>${m === "by" ? "← roots" : "heirs →"} · ${nL}</span></button>` : "";
    const spBtn = sp ? `<button class="btn lsp" data-sp="${esc(sp)}" aria-expanded="false" title="Spotify's own player: full tracks if you are signed in to Spotify in this browser">Full songs on Spotify</button>` : "";
    if (!r) { box.innerHTML = head + `<div class="lrow"><button class="btn pri lplay" disabled><span class="spin"></span>Finding their music…</button>${radioBtn}${spBtn}</div><div class="lspot"></div>`; wireBox(box, i); return; }
    const ts = r.tracks, all = expandedLists.has(i), show = all ? ts : ts.slice(0, 5);
    box.innerHTML = head + (ts.length ? `<div class="lrow"><button class="btn pri lplay" data-pa="${i}">${isPlaying(i) ? ICON.pause + "Pause" : ICON.play + "Play top tracks"}</button>${radioBtn}${spBtn}</div>
      <ol class="ltr">${show.map((t, k) => `<li><button class="tr" data-pa="${i}" data-k="${k}">${t.art ? `<img src="${esc(artUrl(t, 60))}" alt="" loading="lazy">` : "<i></i>"}<span class="n">${k + 1}</span><span class="tt">${esc(t.title)}<small>${esc([t.album, t.year].filter(Boolean).join(" · "))}</small></span></button></li>`).join("")}</ol>
      ${ts.length > 5 ? `<button class="lmore" data-all="${i}">${all ? "Fewer" : `All ${ts.length} songs`}</button>` : ""}
      <div class="lsrc">30-second previews, most played first, from <a href="${esc(r.page || ts[0].link)}" target="_blank" rel="noopener">Apple Music ↗</a> · <a href="${esc(ytUrl(i))}" target="_blank" rel="noopener">YouTube ↗</a></div>`
      : `<div class="lrow">${radioBtn}${spBtn}</div><div class="lsrc">${r.how === "err" ? `Couldn’t reach Apple Music (${esc(r.err || "")}). Reopen the artist to retry.` : `No previews found for ${esc(A[i].name)} on Apple Music.`} <a href="${esc(ytUrl(i))}" target="_blank" rel="noopener">Search YouTube ↗</a></div>`)
      + `<div class="lspot"></div>`;
    if (r.how === "err") done.delete(i);
    wireBox(box, i); syncLists();
    if (!ts.length && sp) { const b = box.querySelector("[data-sp]"); if (b) { b.dataset.auto = "1"; b.click(); } } // no previews: Spotify's player is the way in
  }
  function wireBox(box, i) {
    box.querySelectorAll(".lplay[data-pa]").forEach(b => b.onclick = () => { if (cur && cur.i === i && Q[qi] && !Q[qi].why) toggle(); else playArtist(i, 0); });
    box.querySelectorAll(".tr[data-k]").forEach(b => b.onclick = () => { const k = +b.dataset.k; if (cur && cur.i === i && cur.k === k) toggle(); else playArtist(i, k); });
    box.querySelectorAll("[data-lin]").forEach(b => b.onclick = () => lineage(i));
    box.querySelectorAll("[data-all]").forEach(b => b.onclick = () => { expandedLists.has(i) ? expandedLists.delete(i) : expandedLists.add(i); fill(box, i, done.get(i)); });
    box.querySelectorAll("[data-sp]").forEach(b => b.onclick = () => {
      const host = box.querySelector(".lspot"), open = !host.firstChild;
      host.innerHTML = open ? `<iframe title="${esc(A[i].name)} on Spotify" src="https://open.spotify.com/embed/artist/${encodeURIComponent(b.dataset.sp)}?utm_source=generator" width="100%" height="352" frameborder="0" allow="autoplay; clipboard-write; encrypted-media; fullscreen; picture-in-picture" loading="lazy"></iframe>` : "";
      b.setAttribute("aria-expanded", open); b.classList.toggle("pri", open);
      if (open && cur && !audio.paused && !b.dataset.auto) audio.pause(); // one thing at a time
      delete b.dataset.auto;
    });
  }
  function syncLists() { // reflect what is playing in every visible list without re-rendering
    document.querySelectorAll(".listen").forEach(box => {
      const i = +box.dataset.i, mine = cur && cur.i === i;
      box.querySelectorAll(".tr[data-k]").forEach(b => { const on = mine && cur.k === +b.dataset.k; b.classList.toggle("on", on); b.classList.toggle("live", on && !audio.paused); const n = b.querySelector(".n"); if (n) n.innerHTML = on && !audio.paused ? ICON.eq : String(+b.dataset.k + 1); });
      const p = box.querySelector(".lplay[data-pa]"); if (p) { const pl = mine && Q[qi] && !Q[qi].why && !audio.paused; p.innerHTML = pl ? ICON.pause + "Pause" : ICON.play + "Play top tracks"; }
    });
    document.querySelectorAll("[data-play]").forEach(b => b.classList.toggle("live", isPlaying(+b.dataset.play)));
    if (!$("plQ").hidden) paintQueue();
  }

  // ---------- buttons other views render: [data-radio="i,j,k"][data-rlabel], [data-play="i"], [data-lineage="i"]
  document.addEventListener("click", e => {
    const b = e.target.closest && e.target.closest("[data-radio],[data-play],[data-lineage]"); if (!b) return;
    e.stopPropagation();
    if (b.dataset.radio != null) radio(b.dataset.radio.split(",").map(Number), b.dataset.rlabel || "");
    else if (b.dataset.play != null) { const i = +b.dataset.play; if (cur && cur.i === i) toggle(); else playArtist(i, 0); }
    else lineage(+b.dataset.lineage);
  }, true);
  RN.onMode.push(() => { document.querySelectorAll(".listen").forEach(box => { const i = +box.dataset.i; if (done.has(i)) fill(box, i, done.get(i)); }); });
  RN.player = { playArtist, lineage, radio, toggle, pause: () => audio.pause(), resolve, get playing() { return cur ? cur.i : null; } };
})();
