/* Rootnote lens views, layered on top of the influence graph without changing it:
   Genres: every tagged artist as a dot, packed into its genre family and genre. Shows how big each scene is,
           what it draws from, what it fed, and who shaped it.
   River:  a Sankey of sourced links between genre families (and genres inside a family), filterable by era.
   Atlas:  where artists formed or were born, and how influence crossed borders.
   Data: app/data/genre.json and app/data/geo.json (lazy, fetched when a view first opens; see scripts/lazy.mjs). */
(function () {
  const RN = window.RN; if (!RN) return;
  const { A, E, inn, out, deg, fmt, kfmt, esc } = RN;
  const $ = id => document.getElementById(id);
  const lensEl = $("lens"), stage = $("stage");
  const fetchJSON = f => fetch(`${f}${f.includes("?") ? "&" : "?"}v=${encodeURIComponent(RN.built)}`).then(r => { if (!r.ok) throw new Error(f + ": " + r.status); return r.json(); });
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const infl = e => !e.teach;
  const nrm = s => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/&nbsp;/g, " ").replace(/[-_/]+/g, " ").replace(/\s+/g, " ").trim().replace(/ music$/, "");
  const ERAS = [["All eras", 0, 9999], ["Before 1960", 0, 1959], ["1960s", 1960, 1969], ["1970s", 1970, 1979], ["1980s", 1980, 1989], ["1990s", 1990, 1999], ["2000s", 2000, 2009], ["2010s on", 2010, 9999]];
  // families laid out so related lineages sit side by side
  const ORDER = [0, 1, 2, 14, 6, 3, 4, 5, 7, 8, 9, 10, 13, 11, 12];

  // ---------- data
  let GEN = null, GEO = null, genP = null, geoP = null, topoP = null;
  function loadGenre() {
    return genP ||= fetchJSON("data/genre.json").then(d => {
      const FAM = d.fam.map(([name, tok], f) => ({ f, name, tok }));
      const G = d.g.map(([name, fam, n], id) => ({ id, name, fam, n, prim: 0 }));
      const ag = d.a, pf = d.pf;
      const ps = ag.map((ids, i) => { if (pf[i] < 0) return -1; for (const g of ids) if (G[g].fam === pf[i]) return g; return -1; });
      ps.forEach(g => g >= 0 && G[g].prim++);
      const famN = FAM.map(() => 0); pf.forEach(f => f >= 0 && famN[f]++);
      const byName = new Map(); G.forEach(g => { const k = nrm(g.name); if (!byName.has(k)) byName.set(k, g.id); });
      let mem = null;
      const members = g => { if (!mem) { mem = G.map(() => []); ag.forEach((ids, i) => ids.forEach(k => mem[k].push(i))); mem.forEach(L => L.sort((a, b) => deg[b] - deg[a])); } return mem[g]; };
      // the Underrated circle (scripts/audience.mjs): which families were scanned, and each underrated artist's headline numbers
      const flat = d.und && d.und.n && "underrated" in d.und.n; // older single-family file: n and at not keyed by family
      const und = d.und ? { fam: new Set(d.und.fam), th: d.und.threshold, at: flat ? { [d.und.fam[0]]: d.und.at } : d.und.at, n: flat ? { [d.und.fam[0]]: d.und.n } : d.und.n } : null, U = new Map();
      if (und) for (const [i, sp, yt, top, what] of d.und.a) if (und.fam.has(pf[i])) U.set(i, [sp, yt, top, what]);
      const uMem = new Map(); const uMembers = f => { if (!uMem.has(f)) uMem.set(f, [...U.keys()].filter(i => pf[i] === f).sort((a, b) => deg[b] - deg[a])); return uMem.get(f); };
      return (GEN = { FAM, G, ag, pf, ps, famN, byName, members, tagged: pf.filter(f => f >= 0).length, und, U, uMembers });
    }).catch(e => { genP = null; throw e; });
  }
  function loadGeo() {
    return geoP ||= Promise.all([fetchJSON("data/geo.json"), loadGenre()]).then(([d]) => {
      const C = d.c.map(([name, q], k) => ({ k, name, q, n: 0, places: [] }));
      const P = d.p.map(([name, lon, lat, c, cl, q], k) => ({ k, name, lon, lat, c, cl: !!cl, q, arts: [], x: 0, y: 0, fam: -1 }));
      const pa = d.a;
      pa.forEach((p, i) => { if (p >= 0) { P[p].arts.push(i); C[P[p].c].n++; } });
      P.forEach(p => { p.arts.sort((a, b) => deg[b] - deg[a]); C[p.c].places.push(p.k); p.fam = domFam(p.arts); });
      C.forEach(c => c.places.sort((a, b) => P[b].arts.length - P[a].arts.length));
      // routes: place -> place, influence links only
      const R = new Map();
      E.forEach(e => { if (e.teach) return; const a = pa[e.from], b = pa[e.to]; if (a < 0 || b < 0 || a === b) return; const key = a * 65536 + b;
        let r = R.get(key); if (!r) R.set(key, r = { key, a, b, cross: P[a].c !== P[b].c, ks: [] }); r.ks.push(e.k); });
      const routes = [...R.values()];
      return (GEO = { C, P, pa, routes, basis: d.basis, placed: pa.filter(p => p >= 0).length });
    }).catch(e => { geoP = null; throw e; });
  }
  function loadScript(src) { return new Promise((ok, no) => { const s = document.createElement("script"); s.src = src; s.onload = ok; s.onerror = () => no(new Error("couldn't load " + src)); document.head.append(s); }); }
  function loadTopo() {
    return topoP ||= Promise.all([window.topojson ? null : loadScript("https://cdnjs.cloudflare.com/ajax/libs/topojson/3.0.2/topojson.min.js"), fetch("vendor/countries-110m.json").then(r => r.json())])
      .then(([, t]) => ({ land: topojson.feature(t, t.objects.land), borders: topojson.mesh(t, t.objects.countries, (a, b) => a !== b), countries: topojson.feature(t, t.objects.countries).features }))
      .catch(e => { topoP = null; throw e; });
  }
  function domFam(arts) { const c = new Map(); let best = -1, bn = 0; for (const i of arts) { const f = GEN.pf[i]; if (f < 0) continue; const n = (c.get(f) || 0) + 1; c.set(f, n); if (n > bn) { bn = n; best = f; } } return best; }
  function famMix(arts) { const c = GEN.FAM.map(() => 0); let t = 0; for (const i of arts) { const f = GEN.pf[i]; if (f >= 0) { c[f]++; t++; } } return { c, t }; }

  // ---------- colours (read from CSS tokens so both themes work)
  let COL = null;
  function colors() {
    const cs = getComputedStyle(document.documentElement), v = k => cs.getPropertyValue(k).trim();
    COL = { fam: (GEN ? GEN.FAM : []).map(f => v("--g-" + f.tok)), ink: v("--ink"), ink2: v("--ink2"), mu: v("--mu"), fa: v("--fa"), paper: v("--paper"), paper2: v("--paper2"),
      panel: v("--panel"), panel2: v("--panel2"), rule: v("--rule"), acc: v("--acc"), dot: v("--dot"), node: v("--node") };
  }
  const famVar = f => f >= 0 && GEN.FAM[f] ? `var(--g-${GEN.FAM[f].tok})` : "var(--mu)"; // unmapped genres are drawn neutral
  new MutationObserver(() => { if (GEN) { colors(); V[RN.view]?.redraw?.(); } }).observe(document.documentElement, { attributes: true, attributeFilter: ["data-theme"] });
  matchMedia("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (GEN) { colors(); V[RN.view]?.redraw?.(); } });

  // ---------- shared UI bits
  function mkView(cls) { const el = document.createElement("div"); el.className = "lv " + cls; el.hidden = true; lensEl.append(el); return el; }
  function mkCanvas(parent) {
    const c = document.createElement("canvas"); c.className = "grab"; parent.prepend(c);
    const o = { c, ctx: c.getContext("2d"), w: 0, h: 0, dpr: 1, size() { const r = parent.getBoundingClientRect(); o.w = r.width; o.h = r.height; o.dpr = Math.min(2, devicePixelRatio || 1); c.width = Math.max(1, Math.round(o.w * o.dpr)); c.height = Math.max(1, Math.round(o.h * o.dpr)); } };
    return o;
  }
  function mkTip(parent) { const t = document.createElement("div"); t.className = "ltip"; parent.append(t);
    return { show(html, x, y) { t.innerHTML = html; t.style.opacity = 1; const b = parent.getBoundingClientRect(); let px = x + 14, py = y + 14; if (px > b.width - 330) px = x - 330; if (py > b.height - 90) py = y - 70; t.style.left = px + "px"; t.style.top = py + "px"; }, hide() { t.style.opacity = 0; } }; }
  function decades(arts) {
    const bins = new Array(13).fill(0); let n = 0; // <1910, 1910s ... 2020s
    for (const i of arts) { const y = A[i].from; if (!y) continue; bins[clamp(Math.floor((y - 1900) / 10), 0, 12)]++; n++; }
    if (n < 3) return "";
    let lo = bins.findIndex(b => b), hi = 12 - [...bins].reverse().findIndex(b => b); lo = Math.max(0, Math.min(lo, hi - 4));
    const sl = bins.slice(lo, hi + 1), mx = Math.max(...sl);
    const lab = k => k === 0 ? "pre-1910" : (1900 + k * 10) + "s";
    return `<h3><span>When they started</span><span>${fmt(n)} dated</span></h3><div class="dec" role="img" aria-label="Artists by starting decade">${sl.map((b, k) => `<i style="height:${Math.max(2, b / mx * 100)}%" title="${lab(lo + k)}: ${fmt(b)}"></i>`).join("")}</div><div class="decl"><span>${lab(lo)}</span><span>${lab(hi)}</span></div>`;
  }
  function mixHTML(arts, top = 5) {
    const { c, t } = famMix(arts); if (!t) return `<div class="sub" style="margin-top:6px">No genre tags here yet.</div>`;
    const ord = c.map((n, f) => [f, n]).filter(x => x[1]).sort((a, b) => b[1] - a[1]);
    return `<div class="mix" role="img" aria-label="Genre mix">${ord.map(([f, n]) => `<i style="width:${n / t * 100}%;background:${famVar(f)}" title="${esc(GEN.FAM[f].name)} ${pct(n, t)}%"></i>`).join("")}</div>
      <div class="mixk">${ord.slice(0, top).map(([f, n]) => `<span><i class="gdot" style="background:${famVar(f)}"></i>${esc(GEN.FAM[f].name)} ${pct(n, t)}%</span>`).join("")}</div>`;
  }
  const artRow = (i, extra = "") => `<button class="arow" data-art="${i}"><b>${esc(A[i].name)}</b><small>${esc(extra || [A[i].origin, A[i].from].filter(Boolean).join(" · "))}</small><em>${deg[i]}</em></button>`;
  function wireArtists(root, onPick) { root.querySelectorAll("[data-art]").forEach(b => b.onclick = () => onPick(+b.dataset.art)); }
  function openArtist(i) { RN.select(i, { pan: false }); }
  // play buttons: app/player.js handles every [data-radio] / [data-play] / [data-lineage] click
  const byDeg = ids => [...ids].sort((a, b) => deg[b] - deg[a]);
  // underrated: the biggest audience we found (Spotify followers or YouTube subscribers), and a short "3.1K Spotify · 820 YouTube"
  const uTop = i => { const [sp, yt, top] = GEN.U.get(i); return Math.max(sp, yt, top ?? -1, 0); };
  const uAud = i => { const [sp, yt, top, what] = GEN.U.get(i), b = []; if (sp >= 0) b.push(`${kfmt(sp)} on Spotify`); if (yt >= 0) b.push(`${kfmt(yt)} on YouTube`);
    if (!b.length && top >= 0) b.push(`${kfmt(top)} ${String(what || "followers").replace(/^youtube followers/i, "YouTube subscribers").replace(/^spotify followers/i, "Spotify followers")}`); return b.join(" · "); };
  const uRow = (i, extra = "") => `<button class="arow" data-art="${i}"><b>${esc(A[i].name)}</b><small>${esc(extra || [A[i].origin, A[i].from].filter(Boolean).join(" · "))}</small><em title="${esc(uAud(i))}">${kfmt(uTop(i))}</em></button>`;
  const infOut = i => out[i].filter(e => !e.teach).length;
  const radioBtn = (ids, label, txt = "Play the scene") => ids.length ? `<div class="radio-row"><button class="radio-btn" data-radio="${[...new Set(ids)].slice(0, 30).join(",")}" data-rlabel="${esc(label)}" title="One song from each of up to 30 artists, most cited first (Apple Music previews)">${txt}</button></div>` : "";
  const artistPlay = i => `<div class="radio-row"><button class="radio-btn" data-play="${i}" title="Their top songs (Apple Music previews)">Play ${esc(A[i].name)}</button>${(RN.mode === "by" ? inn[i] : out[i]).some(e => !e.teach) ? `<button class="radio-btn ghost" data-lineage="${i}" title="${RN.mode === "by" ? "One song from each artist that influenced them" : "One song from each artist they influenced"}">Lineage radio</button>` : ""}</div>`;
  function loading(el, msg) { let n = el.querySelector(".lload"); if (!n) { n = document.createElement("div"); n.className = "lload"; el.append(n); } n.innerHTML = msg; n.hidden = false; return n; }

  // ---------- view switching
  const V = {};
  let curHash = "";
  function setHash(h) { curHash = h; try { history.replaceState(null, "", h ? "#" + h : location.pathname + location.search); } catch (e) {} }
  function go(v, opt = {}) {
    if (v !== "graph" && !V[v]) return;
    RN.view = v;
    document.querySelectorAll("[data-view]").forEach(b => b.setAttribute("aria-selected", b.dataset.view === v));
    const g = v === "graph"; lensEl.hidden = g; stage.classList.toggle("away", !g);
    for (const k in V) V[k].el.hidden = k !== v;
    RN.onPick = g ? null : i => V[v].pick(i);
    RN.lensFit = g ? null : () => V[v].fit();
    if (g) { setHash("/graph"); return; }
    V[v].show(opt);
  }
  RN.go = go;
  document.querySelectorAll("[data-view]").forEach(b => b.onclick = () => go(b.dataset.view));
  new ResizeObserver(() => { if (RN.view !== "graph") V[RN.view]?.resize?.(); }).observe(lensEl);
  RN.onMode.push(() => { if (RN.view !== "graph") V[RN.view]?.onMode?.(); });

  // =====================================================================================================
  // GENRES: a packed galaxy. Family -> genre -> artist. Dot area follows sourced links.
  // =====================================================================================================
  V.genres = (() => {
    const el = mkView("v-genres");
    el.innerHTML = `<div class="lp" id="gp" aria-label="Genres"></div><div class="lpill" role="group" aria-label="Genre display"><b>Show</b><button data-gb="0" aria-pressed="false">Clusters</button><button data-gb="1" aria-pressed="true">Bridges between families</button></div>`;
    const panel = el.querySelector("#gp"), tip = mkTip(el);
    let cv = null, L = null, qt = null, T = d3.zoomIdentity, zoom = null, maxR = 1;
    let focus = { f: -1, g: -1, u: -1 }, selA = -1, hov = -1, bridges = true, hl = null, ready = false, pendingOpt = null;
    el.querySelectorAll("[data-gb]").forEach(b => b.onclick = () => { bridges = b.dataset.gb === "1"; el.querySelectorAll("[data-gb]").forEach(x => x.setAttribute("aria-pressed", x === b)); draw(); });

    const UG = f => -1000 - f; // sub-circle key of a family's Underrated circle
    function layout() {
      const { G, pf, ps } = GEN, MIN = 6;
      const fams = GEN.FAM.map(F => ({ f: F.f, subs: new Map() }));
      for (let i = 0; i < A.length; i++) {
        const f = pf[i]; if (f < 0) continue; let g;
        if (GEN.U.has(i)) g = UG(f); // moved, not copied: an underrated artist sits only in the Underrated circle
        else { g = ps[i]; if (g < 0 || G[g].prim < MIN) g = -1 - f; }
        let s = fams[f].subs.get(g); if (!s) fams[f].subs.set(g, s = { g, f, children: [] });
        s.children.push({ i, value: 1 + Math.sqrt(deg[i]) * 0.6 });
      }
      const root = { children: ORDER.map(f => fams[f]).filter(F => F.subs.size).map(F => ({ f: F.f, children: [...F.subs.values()] })) };
      const h = d3.hierarchy(root).sum(d => d.value || 0).sort((a, b) => a.depth === 1 ? 0 : a.depth === 2 ? ((a.data.g < 0 && a.data.g > -1000) - (b.data.g < 0 && b.data.g > -1000)) || b.value - a.value : b.value - a.value);
      // d3.pack grows outward from its first two circles: put the Underrated circle second, beside the biggest genre, so it sits at the heart of its family
      for (const fn of h.children) { const ch = fn.children, k = ch.findIndex(c => c.data.g <= -1000); if (k > 1) ch.splice(1, 0, ch.splice(k, 1)[0]); }
      d3.pack().size([3000, 3000]).padding(d => d.depth === 0 ? 46 : d.depth === 1 ? 9 : 0.5)(h);
      const pos = new Float32Array(A.length * 3).fill(NaN), famC = [], subC = [], byFam = GEN.FAM.map(() => []);
      for (const fn of h.children) {
        famC[fn.data.f] = { f: fn.data.f, x: fn.x, y: fn.y, r: fn.r };
        for (const sn of fn.children) {
          subC.push({ g: sn.data.g, f: sn.data.f, x: sn.x, y: sn.y, r: sn.r, n: sn.children.length, u: sn.data.g <= -1000 });
          for (const l of sn.children) { const i = l.data.i; pos[i * 3] = l.x; pos[i * 3 + 1] = l.y; pos[i * 3 + 2] = l.r * 0.86; byFam[fn.data.f].push(i); maxR = Math.max(maxR, l.r); }
        }
      }
      byFam.forEach(L => L.sort((a, b) => deg[a] - deg[b])); // big stars drawn last
      // bridges: sourced links between families (both directions summed for the ribbon; directions kept for the tooltip)
      const M = new Map();
      E.forEach(e => { if (e.teach) return; const a = pf[e.from], b = pf[e.to]; if (a < 0 || b < 0 || a === b) return; const k = Math.min(a, b) * 32 + Math.max(a, b);
        let m = M.get(k); if (!m) M.set(k, m = { a: Math.min(a, b), b: Math.max(a, b), ab: 0, ba: 0 }); if (a === m.a) m.ab++; else m.ba++; });
      const br = [...M.values()].map(m => ({ ...m, n: m.ab + m.ba })).sort((x, y) => y.n - x.n);
      L = { pos, famC, subC, byFam, br };
      { const fc = famC.filter(Boolean), x0 = d3.min(fc, c => c.x - c.r), x1 = d3.max(fc, c => c.x + c.r), y0 = d3.min(fc, c => c.y - c.r), y1 = d3.max(fc, c => c.y + c.r);
        BB = [(x0 + x1) / 2, (y0 + y1) / 2, Math.max(x1 - x0, y1 - y0) / 2]; }
      const idx = []; for (let i = 0; i < A.length; i++) if (!isNaN(pos[i * 3])) idx.push(i);
      qt = d3.quadtree(idx, i => pos[i * 3], i => pos[i * 3 + 1]);
    }
    const P = i => [L.pos[i * 3], L.pos[i * 3 + 1], L.pos[i * 3 + 2]];

    let BB = [1500, 1500, 1500];
    function fitK() { const pw = cv.w > 860 ? 340 : 0, ph = cv.w > 860 ? 0 : cv.h * 0.42; return Math.min((cv.w - pw - 40) / (2 * BB[2]), (cv.h - ph - 70) / (2 * BB[2])); }
    function transformFor(x, y, r) {
      const pw = cv.w > 860 ? 340 : 0, ph = cv.w > 860 ? 0 : cv.h * 0.42, aw = cv.w - pw, ah = cv.h - ph - 50;
      const k = clamp(Math.min(aw, ah) / (2 * r * 1.06), fitK() * 0.8, 40);
      return d3.zoomIdentity.translate(pw + aw / 2, ah / 2 + 10).scale(k).translate(-x, -y);
    }
    function zoomTo(x, y, r, dur = 750) { d3.select(cv.c).transition().duration(dur).call(zoom.transform, transformFor(x, y, r)); }
    function fit() { zoomTo(BB[0], BB[1], BB[2]); }

    function setHL() {
      hl = null;
      if (selA >= 0) { hl = new Uint8Array(A.length); hl[selA] = 1; for (const e of [...inn[selA], ...out[selA]]) if (infl(e)) hl[e.from] = hl[e.to] = 1; }
      else if (focus.g >= 0) { hl = new Uint8Array(A.length); for (const i of GEN.members(focus.g)) hl[i] = 1; }
      else if (focus.u >= 0) { hl = new Uint8Array(A.length); for (const i of GEN.uMembers(focus.u)) hl[i] = 1; }
      else if (focus.f >= 0) { hl = new Uint8Array(A.length); GEN.pf.forEach((f, i) => { if (f === focus.f) hl[i] = 1; }); }
    }

    function draw() {
      if (!ready || !cv || el.hidden) return;
      const { ctx, dpr } = cv, k = T.k;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.c.width, cv.c.height);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * T.x, dpr * T.y);
      const x0 = -T.x / k - 20, y0 = -T.y / k - 20, x1 = (cv.w - T.x) / k + 20, y1 = (cv.h - T.y) / k + 20;
      const vis = (x, y, r) => x + r > x0 && x - r < x1 && y + r > y0 && y - r < y1;
      // family halos
      const ff = focus.f >= 0 ? focus.f : focus.u;
      for (const fc of L.famC) { if (!fc) continue; const on = ff < 0 || ff === fc.f;
        ctx.beginPath(); ctx.arc(fc.x, fc.y, fc.r, 0, Math.PI * 2); ctx.fillStyle = COL.fam[fc.f]; ctx.globalAlpha = on ? 0.06 : 0.025; ctx.fill();
        ctx.globalAlpha = on ? 0.35 : 0.12; ctx.strokeStyle = COL.fam[fc.f]; ctx.lineWidth = 1 / k; ctx.stroke(); }
      // genre rings, once there is room for them
      ctx.lineWidth = 0.8 / k;
      for (const s of L.subC) { const sr = s.r * k; if (s.u || sr < 16 || !vis(s.x, s.y, s.r)) continue;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.strokeStyle = COL.fam[s.f]; ctx.globalAlpha = s.g === focus.g ? 0.9 : clamp((sr - 16) / 60, 0, 0.28); ctx.stroke(); }
      // the Underrated circle: always drawn, a tinted disc with a dashed rim, so it reads at every zoom
      for (const s of L.subC) { if (!s.u || !vis(s.x, s.y, s.r)) continue; const open = focus.u === s.f, dim = ff >= 0 && ff !== s.f;
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fillStyle = COL.fam[s.f]; ctx.globalAlpha = dim ? 0.03 : open ? 0.16 : 0.1; ctx.fill();
        ctx.setLineDash([5 / k, 4 / k]); ctx.lineWidth = (open ? 2 : 1.4) / k; ctx.strokeStyle = COL.fam[s.f]; ctx.globalAlpha = dim ? 0.25 : open ? 1 : 0.8; ctx.stroke(); ctx.setLineDash([]);
        ctx.beginPath(); ctx.arc(s.x, s.y, s.r + 5 / k, 0, Math.PI * 2); ctx.lineWidth = 0.8 / k; ctx.globalAlpha = dim ? 0.08 : 0.3; ctx.stroke(); }
      ctx.lineWidth = 0.8 / k;
      // bridges between families
      if (bridges && selA < 0 && focus.u < 0) { // hidden while an Underrated circle is open: the ribbons meet at the family centre, which is that circle
        const list = ff >= 0 ? L.br.filter(b => b.a === ff || b.b === ff).slice(0, 14) : L.br.slice(0, 16), mx = L.br[0]?.n || 1;
        for (const b of list) { const p = L.famC[b.a], q = L.famC[b.b]; if (!p || !q) continue;
          const mx2 = (p.x + q.x) / 2 + (q.y - p.y) * 0.18, my2 = (p.y + q.y) / 2 - (q.x - p.x) * 0.18;
          ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.quadraticCurveTo(mx2, my2, q.x, q.y);
          ctx.strokeStyle = COL.fam[b.ab >= b.ba ? b.a : b.b]; ctx.globalAlpha = 0.16; ctx.lineWidth = (1.5 + Math.sqrt(b.n / mx) * 15) / k; ctx.lineCap = "round"; ctx.stroke(); b._m = [mx2, my2]; }
      }
      // stars
      const minR = 0.45 / k;
      for (let f = 0; f < L.byFam.length; f++) {
        const list = L.byFam[f]; if (!list.length) continue;
        ctx.fillStyle = COL.fam[f];
        for (const pass of hl ? [0, 1] : [1]) {
          ctx.beginPath();
          for (const i of list) { if (hl && hl[i] !== pass) continue; const x = L.pos[i * 3], y = L.pos[i * 3 + 1], r = Math.max(L.pos[i * 3 + 2], minR); if (!vis(x, y, r)) continue; ctx.moveTo(x + r, y); ctx.arc(x, y, r, 0, Math.PI * 2); }
          ctx.globalAlpha = hl && !pass ? 0.13 : 0.88; ctx.fill();
        }
      }
      // one artist's links, drawn across the galaxy
      if (selA >= 0 && !isNaN(L.pos[selA * 3])) {
        const [sx, sy] = P(selA), dir = RN.mode;
        ctx.lineWidth = 1.1 / k; ctx.strokeStyle = COL.acc; ctx.lineCap = "round";
        for (const e of dir === "by" ? inn[selA] : out[selA]) { if (!infl(e)) continue; const j = dir === "by" ? e.from : e.to; if (isNaN(L.pos[j * 3])) continue; const [x, y] = P(j);
          ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo((x + sx) / 2 + (sy - y) * 0.15, (y + sy) / 2 - (sx - x) * 0.15, sx, sy); ctx.globalAlpha = 0.55; ctx.stroke(); }
      }
      for (const [i, c] of [[hov, COL.ink], [selA, COL.acc]]) if (i >= 0 && !isNaN(L.pos[i * 3])) { const [x, y, r] = P(i); ctx.beginPath(); ctx.arc(x, y, r + 3 / k, 0, Math.PI * 2); ctx.globalAlpha = 1; ctx.lineWidth = 1.6 / k; ctx.strokeStyle = c; ctx.stroke(); }
      // ---- labels, in screen space
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0); ctx.globalAlpha = 1; ctx.textAlign = "center"; ctx.lineJoin = "round";
      const boxes = [], free = (x, y, w, h) => { for (const b of boxes) if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]) return false; boxes.push([x, y, w, h]); return true; };
      const halo = (txt, x, y) => { ctx.strokeStyle = COL.paper; ctx.lineWidth = 3; ctx.strokeText(txt, x, y); ctx.fillText(txt, x, y); };
      for (const fc of L.famC) { if (!fc) continue; const sr = fc.r * k; if (sr < 22) continue;
        const sx = T.applyX(fc.x), top = T.applyY(fc.y - fc.r), fs = clamp(sr / 4.6, 14, 44);
        let y = top + fs + 6; if (y < fs + 8) { if (T.applyY(fc.y + fc.r) < 120) continue; y = fs + 8; }
        const name = GEN.FAM[fc.f].name; ctx.font = `italic 300 ${fs}px Newsreader, Georgia, serif`; const w = ctx.measureText(name).width;
        if (!free(sx - w / 2, y - fs, w, fs + 18)) continue;
        ctx.globalAlpha = ff < 0 || ff === fc.f ? 1 : 0.45; ctx.fillStyle = COL.fam[fc.f]; halo(name, sx, y);
        ctx.font = `500 ${clamp(fs * 0.34, 10, 12)}px "JetBrains Mono", monospace`; ctx.fillStyle = COL.mu; halo(`${fmt(GEN.famN[fc.f])} artists`, sx, y + clamp(fs * 0.5, 13, 18)); }
      ctx.globalAlpha = 1;
      for (const s of [...L.subC].sort((a, b) => b.u - a.u || b.r - a.r)) { const sr = s.r * k; if (sr < (s.u ? 7 : 34)) continue; const sx = T.applyX(s.x), sy = T.applyY(s.y); if (sx < -50 || sx > cv.w + 50 || sy < -20 || sy > cv.h + 20) continue;
        if (s.u) { // above the circle when it is small on screen, inside when there's room
          const fs = clamp(sr / 5, 11.5, 24), y = sr > 70 ? T.applyY(s.y - s.r) + fs + 10 : T.applyY(s.y - s.r) - (sr < 20 ? 18 : 9);
          ctx.font = `italic 400 ${fs}px Newsreader, Georgia, serif`; const w = ctx.measureText("Underrated").width; if (!free(sx - w / 2, y - fs, w, fs + 16)) continue;
          ctx.globalAlpha = ff >= 0 && ff !== s.f ? 0.45 : 1; ctx.fillStyle = COL.fam[s.f]; halo("Underrated", sx, y);
          ctx.font = `500 10px "JetBrains Mono", monospace`; ctx.fillStyle = COL.mu; halo(`${fmt(s.n)} · under ${kfmt(GEN.und.th)}`, sx, y + 13); ctx.globalAlpha = 1;
          if (sr < 20) { ctx.beginPath(); ctx.moveTo(sx, y + 17); ctx.lineTo(sx, T.applyY(s.y - s.r) - 1); ctx.strokeStyle = COL.fam[s.f]; ctx.lineWidth = 1; ctx.stroke(); } // a short leader to the small circle
          continue; }
        const name = s.g >= 0 ? GEN.G[s.g].name : "Other " + GEN.FAM[s.f].name.toLowerCase(), fs = clamp(sr / 6.5, 11, 22);
        ctx.font = `400 ${fs}px Newsreader, Georgia, serif`; const w = ctx.measureText(name).width; if (!free(sx - w / 2, sy - fs, w, fs + 14)) continue;
        ctx.fillStyle = COL.ink; ctx.globalAlpha = hl && focus.g >= 0 && s.g !== focus.g ? 0.5 : 1; halo(name, sx, sy);
        ctx.font = `500 10px "JetBrains Mono", monospace`; ctx.fillStyle = COL.mu; halo(fmt(s.n), sx, sy + 13); }
      // star names: the biggest visible first, plus everything around a selected artist
      ctx.textAlign = "left"; ctx.globalAlpha = 1;
      const cand = [];
      qt.visit((node, nx0, ny0, nx1, ny1) => { if (!node.length) { let d = node; do { const i = d.data, r = L.pos[i * 3 + 2] * k; if ((r >= 3.2 || i === selA || (hl && hl[i] && selA >= 0)) && vis(L.pos[i * 3], L.pos[i * 3 + 1], 0)) cand.push(i); } while ((d = d.next)); } return nx0 > x1 || nx1 < x0 || ny0 > y1 || ny1 < y0; });
      cand.sort((a, b) => (b === selA) - (a === selA) || (hl ? hl[b] - hl[a] : 0) || deg[b] - deg[a]);
      let shown = 0;
      for (const i of cand) { if (shown > 140) break; const [x, y, r] = P(i), sx = T.applyX(x), sy = T.applyY(y), sr = r * k;
        const big = i === selA, fs = big ? 17 : 12; ctx.font = big ? `400 ${fs}px Newsreader, Georgia, serif` : `400 ${fs}px "Instrument Sans", system-ui, sans-serif`;
        const w = ctx.measureText(A[i].name).width; if (!free(sx + sr + 4, sy - fs / 2 - 2, w + 4, fs + 4)) continue;
        ctx.fillStyle = hl && !hl[i] ? COL.mu : COL.ink; ctx.textBaseline = "middle"; halo(A[i].name, sx + sr + 5, sy); ctx.textBaseline = "alphabetic"; shown++; }
    }

    function artistAt(mx, my) {
      const wx = (mx - T.x) / T.k, wy = (my - T.y) / T.k, i = qt.find(wx, wy, maxR + 6 / T.k);
      if (i == null) return -1; const [x, y, r] = P(i); return Math.hypot(x - wx, y - wy) <= r + 4 / T.k ? i : -1;
    }
    function regionAt(mx, my) {
      const wx = (mx - T.x) / T.k, wy = (my - T.y) / T.k;
      let best = null; for (const s of L.subC) if ((s.g >= 0 && s.r * T.k > 26 || s.u && s.r * T.k > 8) && Math.hypot(s.x - wx, s.y - wy) < s.r && (!best || s.r < best.r)) best = s;
      if (best) return best.u ? { u: best.f } : { g: best.g };
      for (const fc of L.famC) if (fc && Math.hypot(fc.x - wx, fc.y - wy) < fc.r) return { f: fc.f };
      return null;
    }

    // ---- panel
    function famStats(f) {
      const { pf } = GEN, inC = GEN.FAM.map(() => 0), outC = GEN.FAM.map(() => 0), score = new Map(); let inT = 0, outT = 0;
      for (const e of E) { if (e.teach) continue; const a = pf[e.from], b = pf[e.to]; if (a < 0 || b < 0) continue;
        if (b === f && a !== f) { inC[a]++; inT++; } else if (a === f && b !== f) { outC[b]++; outT++; } else if (a === f && b === f) score.set(e.from, (score.get(e.from) || 0) + 1); }
      return { inC, outC, inT, outT, top: [...score].sort((x, y) => y[1] - x[1]).slice(0, 10) };
    }
    function genreStats(g) {
      const { ps, ag, G } = GEN, mem = GEN.members(g), set = new Set(mem), from = new Map(), to = new Map(), score = new Map(), co = new Map(); let fromT = 0, toT = 0;
      for (const i of mem) {
        for (const e of inn[i]) { if (e.teach) continue; const j = e.from; if (set.has(j)) { score.set(j, (score.get(j) || 0) + 1); continue; } const s = ps[j]; if (s >= 0 && s !== g) { from.set(s, (from.get(s) || 0) + 1); fromT++; } }
        for (const e of out[i]) { if (e.teach) continue; const j = e.to; if (set.has(j)) continue; const s = ps[j]; if (s >= 0 && s !== g) { to.set(s, (to.get(s) || 0) + 1); toT++; } }
        for (const k of ag[i]) if (k !== g) co.set(k, (co.get(k) || 0) + 1);
      }
      const top = m => [...m].sort((x, y) => y[1] - x[1]);
      return { mem, from: top(from).slice(0, 9), to: top(to).slice(0, 9), fromT, toT, top: top(score).slice(0, 10), co: top(co).slice(0, 8),
        first: mem.filter(i => A[i].from).sort((a, b) => A[a].from - A[b].from || deg[b] - deg[a]).slice(0, 6) };
    }
    const gchip = (g, n) => `<button class="chip2" data-g="${g}"><i class="gdot" style="background:${famVar(GEN.G[g].fam)}"></i>${esc(GEN.G[g].name)}<em>${fmt(n)}</em></button>`;
    const fchip = (f, n, t) => `<button class="chip2" data-f="${f}"><i class="gdot" style="background:${famVar(f)}"></i>${esc(GEN.FAM[f].name)}<em>${pct(n, t)}%</em></button>`;
    // a card that opens a family's Underrated circle
    const uCard = f => !GEN.und?.fam.has(f) ? "" : (() => { const mem = GEN.uMembers(f), top = mem.filter(i => infOut(i) > 0).sort((a, b) => infOut(b) - infOut(a)).slice(0, 3);
      return `<button class="ucard" data-u="${f}" style="--fc:${famVar(f)}"><span class="ucard-k">Underrated · ${esc(GEN.FAM[f].name)}</span><b>${fmt(mem.length)} artists hardly anyone follows</b><small>Under ${fmt(GEN.und.th)} followers on Spotify and YouTube.${top.length ? ` Start with ${top.map(i => esc(A[i].name)).join(", ")}.` : ""}</small><i aria-hidden="true">→</i></button>`; })();
    const uHome = () => { if (!GEN.und) return ""; const fs = [...GEN.und.fam].filter(f => GEN.uMembers(f).length).sort((a, b) => GEN.uMembers(b).length - GEN.uMembers(a).length);
      if (fs.length <= 1) return fs.map(uCard).join("");
      const tot = fs.reduce((t, f) => t + GEN.uMembers(f).length, 0), mx = GEN.uMembers(fs[0]).length;
      return `<div class="usec"><span class="ucard-k">Underrated</span><b>${fmt(tot)} artists hardly anyone follows</b><small>Under ${fmt(GEN.und.th)} followers on Spotify and YouTube. Every family has its own circle, at its heart.</small>
        ${fs.map(f => `<button class="gr2 undr" data-u="${f}"><span class="gdot ring" style="border-color:${famVar(f)}"></span><span class="nm2">${esc(GEN.FAM[f].name)}</span><em>${fmt(GEN.uMembers(f).length)}</em><span class="bar3"><i style="width:${Math.max(2, GEN.uMembers(f).length / mx * 100)}%;background:${famVar(f)}"></i></span></button>`).join("")}</div>`; };
    const FINDER = `<div class="find"><input type="search" placeholder="Find a genre: shoegaze, bebop, grime…" aria-label="Find a genre" autocomplete="off"><div class="fl2" role="listbox" hidden></div></div>`;
    const NOTE = `<div class="note2">Genres come from each artist's Wikipedia infobox, or from Wikidata when the infobox lists none. An artist sits in the family its first-listed genres point to, and a compound genre belongs to its head noun: blues rock is rock, jazz rap is hip hop, folk metal is metal. Bridges and lists count sourced influence links.</div>`;

    function renderPanel() {
      const { FAM, G, famN } = GEN;
      if (selA >= 0 && focus.g < 0 && focus.f < 0 && focus.u < 0) return renderArtist();
      if (focus.u >= 0) return renderUnderrated(focus.u);
      if (focus.g >= 0) {
        const g = focus.g, f = G[g].fam, s = genreStats(g), prim = G[g].prim;
        panel.innerHTML = `<div class="crumb"><button data-home>All genres</button>›${f >= 0 ? `<button data-f="${f}">${esc(FAM[f].name)}</button>›` : ""}<span>${esc(G[g].name)}</span></div>
          <h2>${esc(G[g].name)}</h2>
          <div class="big2">${fmt(G[g].n)}<small>artists tagged${prim && prim !== G[g].n ? ` · ${fmt(prim)} with it as their main genre` : ""}</small></div>
          ${radioBtn([...s.top.map(x => x[0]), ...s.mem], `${G[g].name}: the scene`)}
          ${f >= 0 ? `<div class="chips2" style="margin-top:8px">${fchip(f, 1, 1).replace(/<em>.*<\/em>/, "<em>family</em>")}</div>` : ""}
          ${decades(s.mem)}
          ${s.from.length ? `<h3><span>Where it comes from</span><span>${fmt(s.fromT)} links</span></h3><div class="chips2">${s.from.map(([k, n]) => gchip(k, n)).join("")}</div>` : ""}
          ${s.to.length ? `<h3><span>What it fed into</span><span>${fmt(s.toT)} links</span></h3><div class="chips2">${s.to.map(([k, n]) => gchip(k, n)).join("")}</div>` : ""}
          ${s.co.length ? `<h3><span>Often tagged alongside</span></h3><div class="chips2">${s.co.map(([k, n]) => gchip(k, n)).join("")}</div>` : ""}
          ${s.top.length ? `<h3><span>Shaped the scene</span><span>cited by peers</span></h3>${s.top.map(([i, n]) => artRow(i, `cited by ${n} ${esc(G[g].name.toLowerCase())} artist${n > 1 ? "s" : ""}`)).join("")}` : ""}
          ${s.first.length ? `<h3><span>Earliest on record</span></h3>${s.first.map(i => artRow(i, `active from ${A[i].from}`)).join("")}` : ""}
          <h3><span>Most connected</span><span>links</span></h3>${s.mem.slice(0, 25).map(i => artRow(i)).join("")}
          ${s.mem.length > 25 ? `<div class="sub" style="margin-top:6px">…and ${fmt(s.mem.length - 25)} more on the map.</div>` : ""}${NOTE}`;
      } else if (focus.f >= 0) {
        const f = focus.f, s = famStats(f);
        const subs = G.filter(g => g.fam === f && g.prim >= 6).sort((a, b) => b.prim - a.prim), mx = subs[0]?.prim || 1, rest = G.filter(g => g.fam === f && g.prim > 0 && g.prim < 6);
        const fam = GEN.pf.reduce((L, x, i) => (x === f && L.push(i), L), []);
        const ord = (arr, t) => arr.map((n, k) => [k, n]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 6).map(([k, n]) => fchip(k, n, t)).join("");
        panel.innerHTML = `<div class="crumb"><button data-home>All genres</button>›<span>${esc(FAM[f].name)}</span></div>
          <h2 style="color:${famVar(f)}">${esc(FAM[f].name)}</h2>
          <div class="big2">${fmt(famN[f])}<small>artists · ${fmt(subs.length + rest.length)} genres</small></div>
          ${uCard(f)}
          ${radioBtn([...s.top.map(x => x[0]), ...byDeg(fam)], `${FAM[f].name}: the essentials`, "Play the family")}
          ${decades(fam)}
          <h3><span>Draws from</span><span>${fmt(s.inT)} links in</span></h3><div class="chips2">${ord(s.inC, s.inT)}</div>
          <h3><span>Feeds into</span><span>${fmt(s.outT)} links out</span></h3><div class="chips2">${ord(s.outC, s.outT)}</div>
          <h3><span>Genres inside</span><span>main genre of</span></h3>
          ${GEN.und?.fam.has(f) ? `<button class="gr2 undr" data-u="${f}"><span class="gdot ring" style="border-color:${famVar(f)}"></span><span class="nm2">Underrated</span><em>${fmt(GEN.uMembers(f).length)}</em><span class="bar3"><i style="width:${Math.max(2, GEN.uMembers(f).length / mx * 100)}%;background:${famVar(f)}"></i></span></button>` : ""}
          ${subs.map(g => `<button class="gr2" data-g="${g.id}"><span class="gdot" style="background:${famVar(f)}"></span><span class="nm2">${esc(g.name)}</span><em>${fmt(g.prim)}</em><span class="bar3"><i style="width:${Math.max(2, g.prim / mx * 100)}%;background:${famVar(f)}"></i></span></button>`).join("")}
          ${rest.length ? `<div class="gr2 dim" style="cursor:default"><span class="gdot ring"></span><span class="nm2">${rest.length} smaller genres</span><em>${fmt(rest.reduce((t, g) => t + g.prim, 0))}</em></div>` : ""}
          ${s.top.length ? `<h3><span>Most cited inside the family</span></h3>${s.top.map(([i, n]) => artRow(i, `cited by ${n} ${esc(FAM[f].name.toLowerCase())} artist${n > 1 ? "s" : ""}`)).join("")}` : ""}${NOTE}`;
      } else {
        const ord = ORDER.filter(f => famN[f]).sort((a, b) => famN[b] - famN[a]), mx = famN[ord[0]];
        panel.innerHTML = `<div class="eyebrow"><span class="s">Genres</span>· clusters of sound</div>
          <h2>Every artist, <em>grouped by sound</em></h2>
          <div class="sub">${fmt(GEN.tagged)} artists in ${FAM.length} families and ${fmt(G.length)} genres. Each dot is an artist, sized by its sourced links. Click a cluster to open it.</div>
          ${uHome()}
          ${FINDER}
          <h3><span>Families</span><span>artists</span></h3>
          ${ord.map(f => `<button class="gr2" data-f="${f}"><span class="gdot" style="background:${famVar(f)}"></span><span class="nm2">${esc(FAM[f].name)}</span><em>${fmt(famN[f])}</em><span class="bar3"><i style="width:${Math.max(2, famN[f] / mx * 100)}%;background:${famVar(f)}"></i></span></button>`).join("")}
          <div class="gr2 dim" style="cursor:default"><span class="gdot ring"></span><span class="nm2">Not yet tagged</span><em>${fmt(A.length - GEN.tagged)}</em></div>
          <h3><span>Biggest bridges</span><span>links</span></h3>
          ${L.br.slice(0, 6).map(b => `<button class="gr2" data-f="${b.ab >= b.ba ? b.a : b.b}"><span class="gdot" style="background:${famVar(b.ab >= b.ba ? b.a : b.b)}"></span><span class="nm2">${esc(FAM[b.ab >= b.ba ? b.a : b.b].name)} → ${esc(FAM[b.ab >= b.ba ? b.b : b.a].name)}</span><em>${fmt(Math.max(b.ab, b.ba))}</em></button>`).join("")}${NOTE}`;
      }
      wire();
    }
    // the Underrated circle of family f: who is in it, the ones that shaped others, and how it was measured
    function renderUnderrated(f) {
      const { FAM, und } = GEN, mem = GEN.uMembers(f), n = und.n[f], th = und.th, fam = FAM[f].name;
      const when = new Date(und.at[f] + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
      const shaped = mem.filter(i => infOut(i) > 0).sort((a, b) => infOut(b) - infOut(a) || uTop(a) - uTop(b));
      const smallest = mem.slice().sort((a, b) => uTop(a) - uTop(b)).slice(0, 8);
      const gc = new Map(); for (const i of mem) { const g = GEN.ps[i]; if (g >= 0) gc.set(g, (gc.get(g) || 0) + 1); }
      const SHOW = 40;
      panel.innerHTML = `<div class="crumb"><button data-home>All genres</button>›<button data-f="${f}">${esc(fam)}</button>›<span>Underrated</span></div>
        <div class="eyebrow"><span class="s">Underrated</span>· ${esc(fam)}</div>
        <h2>Hardly anyone <em>follows them</em></h2>
        <div class="big2" style="color:${famVar(f)}">${fmt(mem.length)}<small>${esc(fam)} artists with fewer than ${fmt(th)} followers on Spotify and subscribers on YouTube</small></div>
        ${radioBtn([...shaped, ...byDeg(mem)], `Underrated ${fam}`, "Play the underrated")}
        ${shaped.length ? `<h3><span>They shaped others</span><span>audience</span></h3><div class="sub" style="margin:-2px 0 4px">Cited as an influence by other artists on the map, yet barely followed.</div>${shaped.slice(0, 12).map(i => uRow(i, `influenced ${infOut(i)} artist${infOut(i) > 1 ? "s" : ""} · ${[A[i].origin, A[i].from].filter(Boolean).join(" · ")}`)).join("")}` : ""}
        ${gc.size ? `<h3><span>Where they come from</span><span>main genre</span></h3><div class="chips2">${[...gc].sort((a, b) => b[1] - a[1]).slice(0, 12).map(([g, c]) => gchip(g, c)).join("")}</div>` : ""}
        ${decades(mem)}
        <h3><span>The smallest audiences</span><span>audience</span></h3>${smallest.map(i => uRow(i)).join("")}
        <h3><span>All ${fmt(mem.length)}</span><span>audience</span></h3>${mem.slice(0, SHOW).map(i => uRow(i)).join("")}
        ${mem.length > SHOW ? `<div class="sub" style="margin-top:6px">…and ${fmt(mem.length - SHOW)} more inside the circle. Zoom in to see every name.</div>` : ""}
        <div class="note2"><b>How we measure it.</b> On ${esc(when)} we checked ${n.scanned === n.family ? `all ${fmt(n.family)}` : `${fmt(n.scanned)} of the ${fmt(n.family)}`} ${esc(fam)} artists. ${fmt(n.underrated)} are under ${fmt(th)} on every platform we found, and they moved here from their genre circles. ${fmt(n.known)} are above the line, on their own profiles or through a band they belong to. ${fmt(n.unmeasured)} have no Spotify or YouTube profile linked in Wikidata, MusicBrainz, their Wikipedia article or their own website, so we left them out rather than guess.
          Profiles come only from those links. Every page we read had to carry the artist's name, and an auto-generated YouTube “Topic” channel never counts on its own. Follower counts recorded on Wikidata count too. The number on the right of each name is the bigger of its Spotify followers and YouTube subscribers.</div>`;
      wire();
    }
    function renderArtist() {
      const i = selA, ids = GEN.ag[i], f = GEN.pf[i], dir = RN.mode, list = (dir === "by" ? inn[i] : out[i]).filter(infl).map(e => dir === "by" ? e.from : e.to);
      panel.innerHTML = `<div class="crumb"><button data-home>All genres</button>›${f >= 0 ? `<button data-f="${f}">${esc(GEN.FAM[f].name)}</button>›` : ""}<span>${esc(A[i].name)}</span></div>
        <h2>${esc(A[i].name)}</h2><div class="sub">${esc(A[i].desc || "")}</div>
        ${GEN.U.has(i) ? `<div class="aud"><button class="undtag" data-u="${f}">Underrated</button><span>${esc(uAud(i))}</span></div>` : ""}${artistPlay(i)}
        ${ids.length ? `<div class="chips2" style="margin-top:8px">${ids.slice(0, 8).map(g => gchip(g, GEN.G[g].n)).join("")}</div>` : `<div class="sub" style="margin-top:8px">No genre tags yet.</div>`}
        <h3><span>${dir === "by" ? "Its influences, by genre" : "Who it influenced, by genre"}</span><span>${list.length}</span></h3>${mixHTML(list, 6)}
        <div class="sub" style="margin-top:8px">The lines on the map run to every ${dir === "by" ? "influence" : "artist it influenced"}. Switch direction with the toggle at the top.</div>
        <h3><span>${dir === "by" ? "Influenced by" : "Influenced"}</span></h3>${list.sort((a, b) => deg[b] - deg[a]).slice(0, 30).map(j => artRow(j, GEN.pf[j] >= 0 ? GEN.FAM[GEN.pf[j]].name : "untagged")).join("")}`;
      wire();
    }
    function wire() {
      panel.querySelectorAll("[data-home]").forEach(b => b.onclick = () => setFocus({}));
      panel.querySelectorAll("[data-f]").forEach(b => b.onclick = () => setFocus({ f: +b.dataset.f }));
      panel.querySelectorAll("[data-g]").forEach(b => b.onclick = () => setFocus({ g: +b.dataset.g }));
      panel.querySelectorAll("[data-u]").forEach(b => b.onclick = () => setFocus({ u: +b.dataset.u }));
      wireArtists(panel, i => { selA = i; setHL(); openArtist(i); flyToArtist(i); draw(); });
      const inp = panel.querySelector(".find input"); if (!inp) return;
      const box = panel.querySelector(".fl2"); let hits = [], cur = 0;
      const show = () => { const t = nrm(inp.value); if (!t) { box.hidden = true; return; }
        hits = GEN.G.filter(g => nrm(g.name).includes(t)).sort((a, b) => (nrm(b.name).startsWith(t) - nrm(a.name).startsWith(t)) || b.n - a.n).slice(0, 10); cur = 0;
        box.innerHTML = hits.length ? hits.map((g, k) => `<button role="option" aria-selected="${k === cur}" data-hit="${g.id}"><span class="gdot" style="background:${g.fam >= 0 ? famVar(g.fam) : "var(--mu)"}"></span><span>${esc(g.name)}</span><em>${fmt(g.n)}</em></button>`).join("") : `<div class="sub" style="padding:8px">No genre called “${esc(inp.value)}”.</div>`;
        box.hidden = false; box.querySelectorAll("[data-hit]").forEach(b => b.onmousedown = ev => { ev.preventDefault(); setFocus({ g: +b.dataset.hit }); }); };
      inp.oninput = show;
      inp.onkeydown = e => { if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); cur = (cur + (e.key === "ArrowDown" ? 1 : hits.length - 1)) % Math.max(1, hits.length); box.querySelectorAll("button").forEach((b, k) => b.setAttribute("aria-selected", k === cur)); }
        else if (e.key === "Enter" && hits[cur]) setFocus({ g: hits[cur].id }); else if (e.key === "Escape") { box.hidden = true; inp.blur(); } e.stopPropagation(); };
      inp.onblur = () => setTimeout(() => box.hidden = true, 150);
    }
    function flyToArtist(i) { if (isNaN(L.pos[i * 3])) return; const [x, y] = P(i); zoomTo(x, y, 220); }
    function setFocus(o, fly = true) {
      focus = { f: o.f ?? -1, g: o.g ?? -1, u: o.u ?? -1 }; if (!o.keepArtist) selA = -1; setHL();
      if (fly) {
        if (focus.g >= 0) { const s = L.subC.find(s => s.g === focus.g); if (s) zoomTo(s.x, s.y, Math.max(s.r, 200)); else { const ms = GEN.members(focus.g).filter(i => !isNaN(L.pos[i * 3])); if (ms.length) { const xs = ms.map(i => L.pos[i * 3]), ys = ms.map(i => L.pos[i * 3 + 1]); const cx = d3.mean(xs), cy = d3.mean(ys); zoomTo(cx, cy, Math.max(200, d3.max(ms, i => Math.hypot(L.pos[i * 3] - cx, L.pos[i * 3 + 1] - cy)))); } } }
        else if (focus.u >= 0) { const s = L.subC.find(s => s.u && s.f === focus.u); if (s) zoomTo(s.x, s.y, Math.max(s.r * 1.08, 90)); }
        else if (focus.f >= 0 && L.famC[focus.f]) { const c = L.famC[focus.f]; zoomTo(c.x, c.y, c.r); }
        else if (selA < 0) fit();
      }
      setHash("/genres" + (focus.g >= 0 ? "/" + encodeURIComponent(GEN.G[focus.g].name) : focus.u >= 0 ? "/underrated/" + encodeURIComponent(GEN.FAM[focus.u].name) : focus.f >= 0 ? "/family/" + encodeURIComponent(GEN.FAM[focus.f].name) : ""));
      renderPanel(); draw(); panel.scrollTop = 0;
    }

    function init() {
      cv = mkCanvas(el); cv.size(); layout(); colors();
      zoom = d3.zoom().scaleExtent([fitK() * 0.5, 60]).on("zoom", ev => { T = ev.transform; draw(); });
      const sel = d3.select(cv.c).call(zoom).on("dblclick.zoom", null);
      T = transformFor(BB[0], BB[1], BB[2]); sel.call(zoom.transform, T);
      cv.c.addEventListener("mousemove", ev => { const b = cv.c.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top, i = artistAt(mx, my);
        if (i !== hov) { hov = i; draw(); }
        cv.c.className = i >= 0 ? "pt" : "grab";
        if (i >= 0) { const ids = GEN.ag[i].slice(0, 3).map(g => GEN.G[g].name).join(" · "); tip.show(`<b>${esc(A[i].name)}</b><i>${esc(ids)}</i>${GEN.U.has(i) ? `<i class="tu">Underrated · ${esc(uAud(i))}</i>` : ""}<small>${deg[i]} links · click to open</small>`, mx, my); }
        else { const r = regionAt(mx, my); if (r?.g != null) tip.show(`<b>${esc(GEN.G[r.g].name)}</b><small>${fmt(GEN.G[r.g].prim)} artists with it as their main genre · click to open</small>`, mx, my);
          else if (r?.u != null) tip.show(`<b>Underrated ${esc(GEN.FAM[r.u].name)}</b><small>${fmt(GEN.uMembers(r.u).length)} artists with fewer than ${fmt(GEN.und.th)} followers on Spotify and YouTube · click to open</small>`, mx, my); else tip.hide(); } });
      cv.c.addEventListener("mouseleave", () => { hov = -1; tip.hide(); draw(); });
      cv.c.addEventListener("click", ev => { const b = cv.c.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top, i = artistAt(mx, my);
        if (i >= 0) { selA = i; focus = { f: -1, g: -1, u: -1 }; setHL(); renderPanel(); draw(); openArtist(i); return; }
        const r = regionAt(mx, my); if (r) setFocus(r); else setFocus({}); });
      ready = true;
    }
    return {
      el,
      show(opt = {}) {
        if (!ready) { const ld = loading(el, "Gathering every genre…<small>first open only</small>");
          loadGenre().then(() => { init(); ld.hidden = true; this.show(opt); }).catch(err => { console.error(err); ld.hidden = false; ld.innerHTML = `Couldn’t load the genre data.<small>${esc(err.message)} · try again</small>`; }); return; }
        cv.size(); colors();
        if (opt.genre != null) { const g = GEN.byName.get(nrm(opt.genre)); if (g != null) { setFocus({ g }); return; } }
        if (opt.underrated != null) { const f = GEN.FAM.findIndex(F => nrm(F.name) === nrm(opt.underrated)); if (f >= 0 && GEN.und?.fam.has(f)) { setFocus({ u: f }); return; } }
        if (opt.family != null) { const f = GEN.FAM.findIndex(F => nrm(F.name) === nrm(opt.family)); if (f >= 0) { setFocus({ f }); return; } }
        if (opt.artist != null) { this.pick(opt.artist); return; }
        setHash("/genres" + (focus.g >= 0 ? "/" + encodeURIComponent(GEN.G[focus.g].name) : focus.u >= 0 ? "/underrated/" + encodeURIComponent(GEN.FAM[focus.u].name) : ""));
        renderPanel(); draw();
      },
      pick(i) { if (!ready) return; selA = i; focus = { f: -1, g: -1, u: -1 }; setHL(); renderPanel(); openArtist(i); if (!isNaN(L.pos[i * 3])) flyToArtist(i); draw(); },
      fit() { if (ready) setFocus({}); },
      resize() { if (!ready) return; cv.size(); draw(); },
      redraw: () => draw(),
      onMode() { if (selA >= 0) { renderPanel(); draw(); } },
    };
  })();

  // =====================================================================================================
  // RIVER: sourced links between genre families as a Sankey. Click a family to open its genres.
  // =====================================================================================================
  V.river = (() => {
    const el = mkView("v-river");
    el.innerHTML = `<div class="rhead"><div class="eyebrow"><span class="s">Genre river</span>· how sounds cross over</div><div class="big" id="rtitle"></div><div class="rctl" id="rctl"></div></div>
      <svg class="sk" id="rsk" aria-label="Genre river"></svg><div class="lp" id="rp"></div>`;
    const svgEl = el.querySelector("#rsk"), panel = el.querySelector("#rp"), tip = mkTip(el);
    const S = { left: -1, right: -1, cross: true, era: 0, sel: null };
    let ready = false, flows = null, hovKey = null;
    const SUBN = 10;
    function subKey(i, f) { const g = GEN.ps[i]; return g >= 0 && topSubs(f).has(g) ? "g" + g : "o" + f; }
    const tsCache = new Map();
    function topSubs(f) { if (!tsCache.has(f)) tsCache.set(f, new Set(GEN.G.filter(g => g.fam === f && g.prim > 0).sort((a, b) => b.prim - a.prim).slice(0, SUBN).map(g => g.id))); return tsCache.get(f); }
    const label = k => k[0] === "f" ? GEN.FAM[+k.slice(1)].name : k[0] === "g" ? GEN.G[+k.slice(1)].name : "Other " + GEN.FAM[+k.slice(1)].name.toLowerCase();
    const famOfKey = k => k[0] === "g" ? GEN.G[+k.slice(1)].fam : +k.slice(1);

    function compute() {
      const { pf } = GEN, [, lo, hi] = ERAS[S.era], L = new Map(), R = new Map(), F = new Map(); let total = 0;
      for (const e of E) {
        if (e.teach) continue; const a = pf[e.from], b = pf[e.to]; if (a < 0 || b < 0) continue;
        if (S.cross && a === b) continue;
        if (S.era) { const y = A[e.to].from; if (!y || y < lo || y > hi) continue; }
        if (S.left >= 0 && a !== S.left) continue; if (S.right >= 0 && b !== S.right) continue;
        const lk = S.left >= 0 ? subKey(e.from, a) : "f" + a, rk = S.right >= 0 ? subKey(e.to, b) : "f" + b, fk = lk + ">" + rk;
        L.set(lk, (L.get(lk) || 0) + 1); R.set(rk, (R.get(rk) || 0) + 1);
        let fl = F.get(fk); if (!fl) F.set(fk, fl = { key: fk, l: lk, r: rk, v: 0, ks: [] }); fl.v++; fl.ks.push(e.k); total++;
      }
      return { L, R, F: [...F.values()], total };
    }
    function title() {
      const t = el.querySelector("#rtitle"), fn = f => `<em>${esc(GEN.FAM[f].name)}</em>`;
      t.innerHTML = S.left >= 0 && S.right >= 0 ? `${fn(S.left)} into ${fn(S.right)}` : S.right >= 0 ? `What ${fn(S.right)} is made of` : S.left >= 0 ? `Where ${fn(S.left)} went` : `Where genres <em>borrow</em> from`;
      const c = el.querySelector("#rctl");
      c.innerHTML = `${S.left >= 0 || S.right >= 0 ? `<button class="chip2" data-back>← All families</button><span class="sep"></span>` : ""}
        <button class="chip2" data-cross="1" aria-pressed="${S.cross}">Across genres</button><button class="chip2" data-cross="0" aria-pressed="${!S.cross}">Including within</button><span class="sep"></span>
        ${ERAS.map(([n], k) => `<button class="chip2" data-era="${k}" aria-pressed="${S.era === k}">${n}</button>`).join("")}`;
      c.querySelector("[data-back]")?.addEventListener("click", () => { S.left = S.right = -1; S.sel = null; render(); });
      c.querySelectorAll("[data-cross]").forEach(b => b.onclick = () => { S.cross = b.dataset.cross === "1"; S.sel = null; render(); });
      c.querySelectorAll("[data-era]").forEach(b => b.onclick = () => { S.era = +b.dataset.era; S.sel = null; render(); });
    }
    function render() {
      if (!ready) return;
      title(); flows = compute(); draw(); renderPanel();
      setHash("/river" + (S.left >= 0 ? "/from/" + encodeURIComponent(GEN.FAM[S.left].name) : "") + (S.right >= 0 ? "/into/" + encodeURIComponent(GEN.FAM[S.right].name) : ""));
    }
    function draw() {
      if (!ready || el.hidden) return;
      const head = el.querySelector(".rhead"), narrow = el.clientWidth <= 860;
      svgEl.style.top = (head.offsetTop + head.offsetHeight + (narrow ? 14 : 34)) + "px";
      svgEl.style.height = narrow ? `calc(64% - ${head.offsetTop + head.offsetHeight + 22}px)` : `calc(100% - ${head.offsetTop + head.offsetHeight + 54}px)`;
      svgEl.classList.toggle("narrow", narrow);
      const W = svgEl.clientWidth, H = svgEl.clientHeight; if (W < 50 || H < 50) return;
      const { L, R, F, total } = flows, top = 26, gap = narrow ? 3 : 7, colW = narrow ? Math.round(W * 0.34) : Math.max(110, Math.min(170, W * 0.2));
      if (!total) { svgEl.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle" class="rhd">No sourced links for this filter</text>`; return; }
      const sortSide = (M) => [...M].sort((a, b) => (a[0][0] === "o") - (b[0][0] === "o") || b[1] - a[1]);
      const ln = sortSide(L), rn = sortSide(R), n = Math.max(ln.length, rn.length);
      // every node gets a legible minimum height; ribbon widths stay proportional to link counts
      const MINH = narrow ? 10 : 15, avail = H - top - gap * (n - 1);
      const kFor = list => { let k = avail / total; for (let it = 0; it < 4; it++) { let small = 0, bigV = 0; for (const [, v] of list) if (v * k < MINH) small++; else bigV += v; k = bigV ? (avail - small * MINH) / bigV : k; } return k; };
      const k = Math.min(kFor(ln), kFor(rn));
      const pos = (list) => { let y = top; const m = new Map(); for (const [key, v] of list) { const h = Math.max(MINH, v * k); m.set(key, { key, v, y, h, o: 0 }); y += h + gap; } return m; };
      const LP = pos(ln), RP = pos(rn), x0 = colW, x1 = W - colW;
      const fl = [...F].sort((a, b) => LP.get(a.l).y - LP.get(b.l).y || RP.get(a.r).y - RP.get(b.r).y);
      // stack at the right node in the order of the left nodes, at the left node in the order of the right nodes
      const lo = new Map(), ro = new Map();
      [...fl].sort((a, b) => RP.get(a.r).y - RP.get(b.r).y).forEach(f => { const p = LP.get(f.l), h = f.v * k; f.ya = p.y + (lo.get(f.l) || 0) + h / 2; lo.set(f.l, (lo.get(f.l) || 0) + h); });
      fl.forEach(f => { const p = RP.get(f.r), h = f.v * k; f.yb = p.y + (ro.get(f.r) || 0) + h / 2; ro.set(f.r, (ro.get(f.r) || 0) + h); f.h = h; });
      const sel = S.sel, hk = hovKey, mid = (x0 + x1) / 2;
      const op = f => sel ? (f.key === sel ? 0.85 : 0.08) : hk ? (f.l === hk || f.r === hk || f.key === hk ? 0.75 : 0.08) : 0.32;
      let s = `<text class="rhd" x="${x0 - 12}" y="12" text-anchor="end">Influencer’s genre</text><text class="rhd" x="${x1 + 12}" y="12">Influenced genre</text><g>`;
      for (const f of fl) s += `<path class="rib2" data-k="${f.key}" d="M${x0 + 7},${f.ya}C${mid},${f.ya} ${mid},${f.yb} ${x1 - 7},${f.yb}" stroke="${famVar(famOfKey(f.l))}" stroke-width="${Math.max(1, f.h - 0.6)}" opacity="${op(f)}"/>`;
      s += `</g>`;
      const node = (p, side) => { const x = side === "L" ? x0 : x1 - 7, f = famOfKey(p.key), tx = side === "L" ? x0 - 12 : x1 + 12, anc = side === "L" ? "end" : "start", showLab = p.h >= 10;
        const drill = p.key[0] === "f" ? (side === "L" ? S.left < 0 : S.right < 0) : false;
        return `<g class="rnode" data-n="${p.key}" data-side="${side}" tabindex="0" role="button" aria-label="${esc(label(p.key))}: ${p.v} links"><rect x="${x}" y="${p.y}" width="7" height="${p.h}" rx="2" fill="${famVar(f)}"/>
          <rect x="${side === "L" ? 0 : x1}" y="${p.y - 2}" width="${colW}" height="${Math.max(p.h + 4, 14)}" fill="transparent"/>
          ${showLab ? `<text class="nl2" x="${tx}" y="${p.y + Math.min(p.h / 2, 16) + 5}" text-anchor="${anc}">${esc(label(p.key))}</text>${p.h >= 30 ? `<text class="nc2" x="${tx}" y="${p.y + Math.min(p.h / 2, 16) + 20}" text-anchor="${anc}">${fmt(p.v)}${drill ? "" : ""}</text>${drill && p.h >= 44 ? `<text class="dr" x="${tx}" y="${p.y + Math.min(p.h / 2, 16) + 34}" text-anchor="${anc}">open genres ›</text>` : ""}` : ""}` : ""}</g>`; };
      s += [...LP.values()].map(p => node(p, "L")).join("") + [...RP.values()].map(p => node(p, "R")).join("");
      svgEl.innerHTML = s;
      svgEl.querySelectorAll(".rib2").forEach(p => {
        const f = flows.F.find(x => x.key === p.dataset.k);
        p.onmouseenter = ev => { hovKey = f.key; restyle(); const b = el.getBoundingClientRect(); tip.show(`<b>${esc(label(f.l))} → ${esc(label(f.r))}</b><small>${fmt(f.v)} sourced links · ${pct(f.v, flows.R.get(f.r))}% of what ${esc(label(f.r))} draws from here · click to list them</small>`, ev.clientX - b.left, ev.clientY - b.top); };
        p.onmousemove = ev => { const b = el.getBoundingClientRect(); tip.show(tip && el.querySelector(".ltip").innerHTML, ev.clientX - b.left, ev.clientY - b.top); };
        p.onmouseleave = () => { hovKey = null; restyle(); tip.hide(); };
        p.onclick = () => { S.sel = S.sel === f.key ? null : f.key; tip.hide(); restyle(); renderPanel(); };
      });
      svgEl.querySelectorAll(".rnode").forEach(g => {
        const key = g.dataset.n, side = g.dataset.side, act = () => {
          if (key[0] === "f") { const f = +key.slice(1); if (side === "L" && S.left < 0) S.left = f; else if (side === "R" && S.right < 0) S.right = f; else return; S.sel = null; render(); }
          else if (key[0] === "g") go("genres", { genre: GEN.G[+key.slice(1)].name });
        };
        g.onclick = act; g.onkeydown = ev => { if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); act(); } };
        g.onmouseenter = ev => { hovKey = key; restyle(); const b = el.getBoundingClientRect(); tip.show(`<b>${esc(label(key))}</b><small>${fmt((side === "L" ? flows.L : flows.R).get(key))} links ${side === "L" ? "out" : "in"}${key[0] === "f" && (side === "L" ? S.left < 0 : S.right < 0) ? " · click to open its genres" : key[0] === "g" ? " · click to open in Genres" : ""}</small>`, ev.clientX - b.left, ev.clientY - b.top); };
        g.onmouseleave = () => { hovKey = null; restyle(); tip.hide(); };
      });
    }
    function restyle() { svgEl.querySelectorAll(".rib2").forEach(p => { const f = flows.F.find(x => x.key === p.dataset.k); p.setAttribute("opacity", S.sel ? (f.key === S.sel ? 0.85 : 0.08) : hovKey ? (f.l === hovKey || f.r === hovKey || f.key === hovKey ? 0.75 : 0.08) : 0.32); }); }
    function renderPanel() {
      const { F, total, R } = flows, top = [...F].sort((a, b) => b.v - a.v);
      const sel = S.sel && F.find(f => f.key === S.sel);
      const ERA = S.era ? ` · artists who started in ${ERAS[S.era][0].replace("Before", "before").replace(" on", " or later")}` : "";
      if (sel) {
        const ks = sel.ks.map(k => E[k]).sort((a, b) => b.n - a.n || (deg[b.from] + deg[b.to]) - (deg[a.from] + deg[a.to]));
        panel.innerHTML = `<div class="crumb"><button data-clear>All crossings</button></div><div class="eyebrow">Crossing</div><h2>${esc(label(sel.l))} <em>→</em> ${esc(label(sel.r))}</h2>
          <div class="big2">${fmt(sel.v)}<small>sourced links${ERA}</small></div>${radioBtn(ks.flatMap(e => [e.from, e.to]), `${label(sel.l)} → ${label(sel.r)}`, "Play this crossing")}
          <div class="sub" style="margin-top:6px">${pct(sel.v, R.get(sel.r))}% of everything ${esc(label(sel.r))} draws from ${S.cross && S.right < 0 ? "outside itself" : "these genres"} in this view.</div>
          <h3><span>The links</span><span>sources</span></h3>
          ${ks.slice(0, 60).map(e => `<button class="arow" data-art="${e.to}" data-from="${e.from}"><b>${esc(A[e.from].name)}<span class="ar">→</span>${esc(A[e.to].name)}</b><small>${esc([GEN.ps[e.from] >= 0 ? GEN.G[GEN.ps[e.from]].name : "", GEN.ps[e.to] >= 0 ? GEN.G[GEN.ps[e.to]].name : ""].join(" → "))}</small><em>${e.n}</em></button>`).join("")}
          ${ks.length > 60 ? `<div class="sub" style="margin-top:6px">…and ${fmt(ks.length - 60)} more.</div>` : ""}`;
      } else {
        panel.innerHTML = `<div class="eyebrow">${S.left >= 0 || S.right >= 0 ? "In this view" : "All families"}</div><div class="big2">${fmt(total)}<small>sourced links${ERA}</small></div>
          <h3><span>Biggest crossings</span><span>links</span></h3>
          ${top.slice(0, 12).map(f => `<button class="gr2" data-k="${f.key}"><span class="gdot" style="background:${famVar(famOfKey(f.l))}"></span><span class="nm2">${esc(label(f.l))} → ${esc(label(f.r))}</span><em>${fmt(f.v)}</em><span class="bar3"><i style="width:${Math.max(2, f.v / top[0].v * 100)}%;background:${famVar(famOfKey(f.l))}"></i></span></button>`).join("")}
          <div class="note2">Each ribbon is a set of sourced influence links: the left side is the influencer's genre family, the right side the influenced artist's. ${S.cross ? "Links inside the same family are left out; switch to “Including within” to see them." : ""} Click a family to open the genres inside it, or a ribbon to read every link. ${fmt(A.length - GEN.tagged)} artists have no genre tags yet and aren't counted.</div>`;
      }
      panel.querySelector("[data-clear]")?.addEventListener("click", () => { S.sel = null; restyle(); renderPanel(); });
      panel.querySelectorAll("[data-k]").forEach(b => b.onclick = () => { S.sel = b.dataset.k; restyle(); renderPanel(); });
      wireArtists(panel, openArtist);
      panel.scrollTop = 0;
    }
    return {
      el,
      show(opt = {}) {
        if (!ready) { const ld = loading(el, "Measuring the river…");
          loadGenre().then(() => { colors(); ready = true; ld.hidden = true; this.show(opt); }).catch(err => { console.error(err); ld.hidden = false; ld.innerHTML = `Couldn’t load the genre data.<small>${esc(err.message)}</small>`; }); return; }
        if (opt.from != null) S.left = GEN.FAM.findIndex(F => nrm(F.name) === nrm(opt.from));
        if (opt.into != null) S.right = GEN.FAM.findIndex(F => nrm(F.name) === nrm(opt.into));
        render();
      },
      pick(i) { openArtist(i); },
      fit() { S.left = S.right = -1; S.sel = null; render(); },
      resize() { if (ready) draw(); },
      redraw() { if (ready) draw(); },
    };
  })();

  // =====================================================================================================
  // ATLAS: where artists come from, and how influence crossed borders.
  // =====================================================================================================
  V.atlas = (() => {
    const el = mkView("v-atlas");
    el.innerHTML = `<div class="lp" id="ap"></div><div class="lpill" role="group" aria-label="Which links"><b>Links</b><button data-dom="0" aria-pressed="true">Across borders</button><button data-dom="1" aria-pressed="false">All, including domestic</button></div>`;
    const panel = el.querySelector("#ap"), tip = mkTip(el);
    let cv = null, proj = null, paths = null, T = d3.zoomIdentity, zoom = null, ready = false, TOPO = null;
    let fam = -1, domestic = false, sel = null, hov = -1, shown = [];
    const arcCache = new Map(), featC = new Map();
    el.querySelectorAll("[data-dom]").forEach(b => b.onclick = () => { domestic = b.dataset.dom === "1"; el.querySelectorAll("[data-dom]").forEach(x => x.setAttribute("aria-pressed", x === b)); refresh(); });

    function project() {
      const wide = cv.w > 860, pw = wide ? 372 : 0, ph = wide ? 0 : cv.h * 0.42;
      proj = d3.geoNaturalEarth1().rotate([-11, 0]).fitExtent([[16, 16], [cv.w - pw - 16, cv.h - ph - 16]], { type: "Sphere" });
      const gp = d3.geoPath(proj);
      paths = { sphere: new Path2D(gp({ type: "Sphere" })), grat: new Path2D(gp(d3.geoGraticule10())), land: new Path2D(gp(TOPO.land)), borders: new Path2D(gp(TOPO.borders)) };
      for (const p of GEO.P) { const xy = proj([p.lon, p.lat]) || [NaN, NaN]; p.x = xy[0]; p.y = xy[1]; }
      arcCache.clear();
    }
    function arcPath(r) {
      let p = arcCache.get(r.key); if (p) return p;
      const a = GEO.P[r.a], b = GEO.P[r.b];
      p = new Path2D(d3.geoPath(proj)({ type: "LineString", coordinates: [[a.lon, a.lat], [b.lon, b.lat]] }) || ""); arcCache.set(r.key, p); return p;
    }
    const keep = k => { if (fam < 0) return true; const e = E[k]; return GEN.pf[e.from] === fam || GEN.pf[e.to] === fam; };
    const artistOk = i => fam < 0 || GEN.pf[i] === fam;
    // which routes are on the map right now
    function refresh() {
      const { routes, P, pa } = GEO; let list;
      if (sel?.t === "artist") {
        const i = sel.i, me = pa[i], M = new Map();
        if (me >= 0) for (const e of RN.mode === "by" ? inn[i] : out[i]) { if (!infl(e)) continue; const j = RN.mode === "by" ? e.from : e.to, pj = pa[j]; if (pj < 0 || pj === me) continue;
          const [a, b] = RN.mode === "by" ? [pj, me] : [me, pj], key = a * 65536 + b; let r = M.get(key); if (!r) M.set(key, r = { key, a, b, cross: P[a].c !== P[b].c, ks: [], n: 0 }); r.ks.push(e.k); r.n++; }
        list = [...M.values()];
      } else {
        list = [];
        for (const r of routes) {
          if (sel?.t === "place") { if (RN.mode === "by" ? r.b !== sel.p : r.a !== sel.p) continue; }
          else if (sel?.t === "country") { if (RN.mode === "by" ? P[r.b].c !== sel.c : P[r.a].c !== sel.c) continue; if (!r.cross) continue; }
          else if (sel?.t === "route") { if (P[r.a].c !== sel.a || P[r.b].c !== sel.b) continue; }
          else if (!domestic && !r.cross) continue;
          const n = fam < 0 ? r.ks.length : r.ks.filter(keep).length; if (n) list.push({ ...r, n });
        }
      }
      list.sort((a, b) => a.n - b.n);
      shown = list.slice(-1600);
      renderPanel(); draw();
      setHash("/atlas" + (sel?.t === "place" ? "/" + encodeURIComponent(P[sel.p].name) : sel?.t === "country" ? "/country/" + encodeURIComponent(GEO.C[sel.c].name) : ""));
    }
    function placeN(p) { return fam < 0 ? p.arts.length : p.arts.reduce((t, i) => t + (GEN.pf[i] === fam), 0); }
    function draw() {
      if (!ready || el.hidden) return;
      const { ctx, dpr } = cv, k = T.k;
      ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.c.width, cv.c.height);
      ctx.setTransform(dpr * k, 0, 0, dpr * k, dpr * T.x, dpr * T.y); ctx.globalAlpha = 1;
      ctx.fillStyle = COL.panel; ctx.fill(paths.sphere);
      ctx.strokeStyle = COL.rule; ctx.lineWidth = 0.5 / k; ctx.globalAlpha = 0.7; ctx.stroke(paths.grat); ctx.globalAlpha = 1;
      ctx.fillStyle = COL.paper2; ctx.fill(paths.land);
      if (sel?.t === "country" || sel?.t === "route") { for (const c of sel.t === "route" ? [sel.a, sel.b] : [sel.c]) { const f = featureOf(c); if (f) { ctx.fillStyle = COL.acc; ctx.globalAlpha = 0.1; ctx.fill(new Path2D(d3.geoPath(proj)(f))); } } ctx.globalAlpha = 1; }
      ctx.strokeStyle = COL.rule; ctx.lineWidth = 0.6 / k; ctx.stroke(paths.borders); ctx.stroke(paths.sphere);
      // arcs
      const mx = shown.length ? shown[shown.length - 1].n : 1, focused = !!sel;
      ctx.lineCap = "round";
      for (const r of shown) {
        const t = Math.sqrt(r.n / mx);
        ctx.strokeStyle = fam >= 0 ? COL.fam[fam] : COL.acc; ctx.globalAlpha = focused ? 0.3 + t * 0.55 : 0.035 + t * 0.45;
        ctx.lineWidth = (0.45 + t * (focused ? 4 : 3.2)) / k; ctx.stroke(arcPath(r));
      }
      ctx.globalAlpha = 1;
      // places (screen space)
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const sz = Math.pow(k, 0.32), onRoute = new Set(); if (sel) shown.forEach(r => { onRoute.add(r.a); onRoute.add(r.b); });
      const ps = GEO.P.filter(p => !isNaN(p.x)).map(p => [p, placeN(p)]).filter(x => x[1]).sort((a, b) => a[1] - b[1]);
      for (const [p, n] of ps) {
        const sx = T.applyX(p.x), sy = T.applyY(p.y); if (sx < -20 || sx > cv.w + 20 || sy < -20 || sy > cv.h + 20) continue;
        const r = (1.1 + Math.sqrt(n) * 0.55) * sz, isSel = (sel?.t === "place" && sel.p === p.k) || (sel?.t === "artist" && GEO.pa[sel.i] === p.k);
        const f = fam >= 0 ? fam : p.fam; ctx.beginPath(); ctx.arc(sx, sy, isSel ? r + 2 : r, 0, Math.PI * 2);
        ctx.globalAlpha = sel && !onRoute.has(p.k) && !isSel ? 0.25 : 0.9;
        if (p.cl) { ctx.strokeStyle = f >= 0 ? COL.fam[f] : COL.mu; ctx.lineWidth = 1; ctx.setLineDash([2, 2]); ctx.stroke(); ctx.setLineDash([]); }
        else { ctx.fillStyle = isSel ? COL.acc : f >= 0 ? COL.fam[f] : COL.mu; ctx.fill(); ctx.strokeStyle = COL.panel; ctx.lineWidth = 0.8; ctx.stroke(); }
        if (p.k === hov) { ctx.globalAlpha = 1; ctx.strokeStyle = COL.ink; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.arc(sx, sy, r + 3, 0, Math.PI * 2); ctx.stroke(); }
      }
      // labels: biggest places first, more as you zoom in
      ctx.globalAlpha = 1; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
      const boxes = [], free = (x, y, w, h) => { for (const b of boxes) if (x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]) return false; boxes.push([x, y, w, h]); return true; };
      const want = clamp(Math.round(18 * Math.pow(k, 1.1)), 18, 160); let c = 0;
      const lab = [...ps].reverse().filter(([p]) => !p.cl); if (sel) lab.sort((a, b) => onRoute.has(b[0].k) - onRoute.has(a[0].k) || b[1] - a[1]);
      for (const [p, n] of lab) {
        if (c >= want) break; const sx = T.applyX(p.x), sy = T.applyY(p.y); if (sx < 0 || sx > cv.w || sy < 0 || sy > cv.h) continue;
        if (sel && !onRoute.has(p.k) && c > 10) continue;
        const r = (1.1 + Math.sqrt(n) * 0.55) * sz, big = n > 150; ctx.font = `${big ? 500 : 400} ${big ? 13 : 11.5}px "Instrument Sans", system-ui, sans-serif`;
        const w = ctx.measureText(p.name).width; if (!free(sx + r + 3, sy - 8, w + 4, 16)) continue;
        ctx.strokeStyle = COL.paper; ctx.lineWidth = 3.5; ctx.strokeText(p.name, sx + r + 4, sy); ctx.fillStyle = COL.ink; ctx.fillText(p.name, sx + r + 4, sy); c++;
      }
      ctx.textBaseline = "alphabetic";
    }
    function placeAt(mx, my) {
      let best = -1, bd = 1e9; const sz = Math.pow(T.k, 0.32);
      for (const p of GEO.P) { if (isNaN(p.x)) continue; const n = placeN(p); if (!n) continue; const d = Math.hypot(T.applyX(p.x) - mx, T.applyY(p.y) - my), r = (1.1 + Math.sqrt(n) * 0.55) * sz + 4; if (d < r && d < bd) { bd = d; best = p.k; } }
      return best;
    }
    function featureOf(c) {
      if (featC.has(c)) return featC.get(c);
      const C = GEO.C[c]; let best = null, bn = 0;
      const pts = C.places.slice(0, 12).map(k => GEO.P[k]).filter(p => !p.cl);
      for (const f of TOPO.countries) { let n = 0; for (const p of pts) if (d3.geoContains(f, [p.lon, p.lat])) n++; if (n > bn) { bn = n; best = f; } }
      featC.set(c, best); return best;
    }
    function countryAt(mx, my) {
      const ll = proj.invert([(mx - T.x) / T.k, (my - T.y) / T.k]); if (!ll || isNaN(ll[0])) return -1;
      const f = TOPO.countries.find(f => d3.geoContains(f, ll)); if (!f) return -1;
      let best = -1, bn = 0;
      for (const C of GEO.C) { if (!C.places.length) continue; let n = 0; for (const k of C.places.slice(0, 8)) { const p = GEO.P[k]; if (!p.cl && d3.geoContains(f, [p.lon, p.lat])) n++; } if (n > bn) { bn = n; best = C.k; } }
      if (best >= 0) featC.set(best, f); return best;
    }
    function flyTo(lon, lat, k) { const xy = proj([lon, lat]); if (!xy) return; const wide = cv.w > 860, aw = cv.w - (wide ? 372 : 0), ah = cv.h - (wide ? 0 : cv.h * 0.42);
      d3.select(cv.c).transition().duration(800).call(zoom.transform, d3.zoomIdentity.translate(aw / 2, ah / 2).scale(k).translate(-xy[0], -xy[1])); }

    // ---- panel
    function agg(list, side) { // routes -> {place counts, country counts}
      const pl = new Map(), co = new Map();
      for (const r of list) { const p = side === "a" ? r.a : r.b, c = GEO.P[p].c; pl.set(p, (pl.get(p) || 0) + r.n); co.set(c, (co.get(c) || 0) + r.n); }
      return { pl: [...pl].sort((a, b) => b[1] - a[1]), co: [...co].sort((a, b) => b[1] - a[1]) };
    }
    function routesFor(pred) { const out2 = []; for (const r of GEO.routes) if (pred(r)) { const n = fam < 0 ? r.ks.length : r.ks.filter(keep).length; if (n) out2.push({ ...r, n }); } return out2; }
    const placeRow = (p, n, unit = "links") => `<button class="gr2" data-p="${p}"><span class="gdot" style="background:${GEO.P[p].fam >= 0 ? famVar(GEO.P[p].fam) : "var(--mu)"}"></span><span class="nm2">${esc(GEO.P[p].name)}${GEO.P[p].cl ? "" : `, <span style="color:var(--mu)">${esc(GEO.C[GEO.P[p].c].name)}</span>`}</span><em>${fmt(n)} ${unit}</em></button>`;
    const countryRow = (c, n, unit = "links") => `<button class="gr2" data-c="${c}"><span class="gdot" style="background:var(--acc)"></span><span class="nm2">${esc(GEO.C[c].name)}</span><em>${fmt(n)} ${unit}</em></button>`;
    const famSelect = () => `<select id="afam" aria-label="Genre family"><option value="-1">All genres</option>${GEN.FAM.map((F, f) => `<option value="${f}" ${f === fam ? "selected" : ""}>${esc(F.name)}</option>`).join("")}</select>`;
    const DIRN = () => `<div class="sub" style="margin-top:8px">Lines show ${RN.mode === "by" ? "where influence <b>came from</b>" : "where influence <b>went</b>"}. Flip with <i>Influenced by / Influenced</i> at the top.</div>`;
    const NOTE = () => `<div class="note2">An artist's place is where the band formed or the artist was born, from Wikidata (dashed rings: only the country is known). Lines join sourced influence links between artists from different places. ${fmt(A.length - GEO.placed)} artists aren't placed yet.</div>`;
    function renderPanel() {
      const { P, C } = GEO, bad = fam >= 0 ? ` · ${esc(GEN.FAM[fam].name)}` : "";
      let h = "";
      if (sel?.t === "artist") {
        const i = sel.i, p = GEO.pa[i], list = shown, ag2 = agg(list, RN.mode === "by" ? "a" : "b"), total = list.reduce((t, r) => t + r.n, 0);
        const basis = ["", "formed in", "born in", "from"][GEO.basis[i]];
        h = `<div class="crumb"><button data-home>World</button>›<span>${esc(A[i].name)}</span></div><h2>${esc(A[i].name)}</h2>
          <div class="sub">${p >= 0 ? `${basis} <button class="eyl" data-p="${p}">${esc(P[p].name)}</button>${P[p].cl ? "" : `, ${esc(C[P[p].c].name)}`}` : "No place on record yet."}</div>${artistPlay(i)}${DIRN()}
          <h3><span>${RN.mode === "by" ? "Its influences came from" : "Its influence reached"}</span><span>${fmt(total)} placed</span></h3>${ag2.co.slice(0, 8).map(([c, n]) => countryRow(c, n)).join("") || `<div class="sub">No placed ${RN.mode === "by" ? "influences" : "descendants"}.</div>`}
          <h3><span>Cities</span></h3>${ag2.pl.slice(0, 10).map(([q, n]) => placeRow(q, n)).join("")}
          <h3><span>${RN.mode === "by" ? "Influenced by" : "Influenced"}</span></h3>${list.flatMap(r => r.ks).map(k => RN.mode === "by" ? E[k].from : E[k].to).sort((a, b) => deg[b] - deg[a]).slice(0, 30).map(j => artRow(j, GEO.pa[j] >= 0 ? P[GEO.pa[j]].name + (P[GEO.pa[j]].cl ? "" : ", " + C[P[GEO.pa[j]].c].name) : "")).join("")}`;
      } else if (sel?.t === "place") {
        const p = P[sel.p], arts = p.arts.filter(artistOk), inR = routesFor(r => r.b === p.k), outR = routesFor(r => r.a === p.k), fr = agg(inR, "a"), to = agg(outR, "b");
        h = `<div class="crumb"><button data-home>World</button>›<button data-c="${p.c}">${esc(C[p.c].name)}</button>›<span>${esc(p.name)}</span></div>
          <h2>${esc(p.name)}</h2><div class="big2">${fmt(arts.length)}<small>artists formed or born here${bad}</small></div>${radioBtn(byDeg(arts), `Sounds of ${p.name}`, `Play ${esc(p.name)}`)}${mixHTML(arts)}${DIRN()}
          <h3><span>Influence arrived from</span><span>${fmt(inR.reduce((t, r) => t + r.n, 0))}</span></h3>${fr.pl.slice(0, 6).map(([q, n]) => placeRow(q, n)).join("") || `<div class="sub">Nothing placed yet.</div>`}
          <h3><span>Influence went to</span><span>${fmt(outR.reduce((t, r) => t + r.n, 0))}</span></h3>${to.pl.slice(0, 6).map(([q, n]) => placeRow(q, n)).join("") || `<div class="sub">Nothing placed yet.</div>`}
          <h3><span>Artists from here</span><span>links</span></h3>${arts.slice(0, 40).map(i => artRow(i, GEN.pf[i] >= 0 ? GEN.FAM[GEN.pf[i]].name : "")).join("")}${arts.length > 40 ? `<div class="sub">…and ${fmt(arts.length - 40)} more.</div>` : ""}`;
      } else if (sel?.t === "country") {
        const c = C[sel.c], arts = c.places.flatMap(k => P[k].arts).filter(artistOk).sort((a, b) => deg[b] - deg[a]);
        const inR = routesFor(r => r.cross && P[r.b].c === c.k), outR = routesFor(r => r.cross && P[r.a].c === c.k), fr = agg(inR, "a"), to = agg(outR, "b");
        h = `<div class="crumb"><button data-home>World</button>›<span>${esc(c.name)}</span></div>
          <h2>${esc(c.name)}</h2><div class="big2">${fmt(arts.length)}<small>artists${bad}</small></div>${radioBtn(arts, `Sounds of ${c.name}`, `Play ${esc(c.name)}`)}${mixHTML(arts)}${DIRN()}
          <h3><span>Took influence from</span><span>${fmt(inR.reduce((t, r) => t + r.n, 0))}</span></h3>${fr.co.slice(0, 6).map(([q, n]) => countryRow(q, n)).join("") || `<div class="sub">Nothing placed yet.</div>`}
          <h3><span>Gave influence to</span><span>${fmt(outR.reduce((t, r) => t + r.n, 0))}</span></h3>${to.co.slice(0, 6).map(([q, n]) => countryRow(q, n)).join("") || `<div class="sub">Nothing placed yet.</div>`}
          <h3><span>Scenes</span><span>artists</span></h3>${c.places.filter(k => !P[k].cl).map(k => [k, P[k].arts.filter(artistOk).length]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).slice(0, 10).map(([k, n]) => placeRow(k, n, "")).join("")}
          <h3><span>Most connected</span><span>links</span></h3>${arts.slice(0, 25).map(i => artRow(i)).join("")}`;
      } else if (sel?.t === "route") {
        const ks = shown.flatMap(r => r.ks.filter(keep)).map(k => E[k]).sort((a, b) => b.n - a.n || (deg[b.from] + deg[b.to]) - (deg[a.from] + deg[a.to]));
        const pl = e => { const p = P[GEO.pa[e.from]], q = P[GEO.pa[e.to]]; return `${p.name} → ${q.name}`; };
        h = `<div class="crumb"><button data-home>World</button>›<span>Route</span></div><h2>${esc(C[sel.a].name)} <em>→</em> ${esc(C[sel.b].name)}</h2>
          <div class="big2">${fmt(ks.length)}<small>sourced links${bad}</small></div>${radioBtn(ks.flatMap(e => [e.from, e.to]), `${C[sel.a].name} → ${C[sel.b].name}`, "Play this route")}
          <h3><span>The links</span><span>sources</span></h3>${ks.slice(0, 60).map(e => `<button class="arow" data-art="${e.to}"><b>${esc(A[e.from].name)}<span class="ar">→</span>${esc(A[e.to].name)}</b><small>${esc(pl(e))}</small><em>${e.n}</em></button>`).join("")}`;
      } else {
        const cr = new Map(); let cross = 0;
        for (const r of GEO.routes) { if (!r.cross) continue; const n = fam < 0 ? r.ks.length : r.ks.filter(keep).length; if (!n) continue; cross += n; const k = P[r.a].c * 1024 + P[r.b].c; cr.set(k, (cr.get(k) || 0) + n); }
        const top = [...cr].sort((a, b) => b[1] - a[1]).slice(0, 8), mx = top[0]?.[1] || 1;
        const scenes = P.filter(p => !p.cl).map(p => [p, p.arts.filter(artistOk)]).filter(x => x[1].length).sort((a, b) => b[1].length - a[1].length).slice(0, 10);
        h = `<div class="eyebrow"><span class="s">Atlas</span>· where influence travels</div><h2>Music crosses <em>borders</em></h2>
          <div class="sub">${fmt(GEO.placed)} artists placed where they formed or were born. ${fmt(cross)} sourced links join artists from different countries${bad}.</div>
          ${famSelect()}
          <h3><span>Busiest routes</span><span>links</span></h3>
          ${top.map(([k, n]) => `<button class="gr2" data-route="${k}"><span class="gdot" style="background:${fam >= 0 ? famVar(fam) : "var(--acc)"}"></span><span class="nm2">${esc(C[Math.floor(k / 1024)].name)} → ${esc(C[k % 1024].name)}</span><em>${fmt(n)}</em><span class="bar3"><i style="width:${n / mx * 100}%;background:${fam >= 0 ? famVar(fam) : "var(--acc)"}"></i></span></button>`).join("")}
          <h3><span>Scenes</span><span>artists</span></h3>
          ${scenes.map(([p, arts]) => `<button class="gr2" data-p="${p.k}" style="grid-template-columns:1fr auto"><span class="nm2">${esc(p.name)}, <span style="color:var(--mu)">${esc(C[p.c].name)}</span></span><em>${fmt(arts.length)}</em><span class="mix" style="grid-column:1/3;margin:2px 0 0;height:5px">${(() => { const { c, t } = famMix(arts); return c.map((n, f) => [f, n]).filter(x => x[1]).sort((a, b) => b[1] - a[1]).map(([f, n]) => `<i style="width:${n / t * 100}%;background:${famVar(f)}"></i>`).join(""); })()}</span></button>`).join("")}
          ${NOTE()}`;
      }
      panel.innerHTML = h + (sel ? `<h3><span>Filter by genre</span></h3>${famSelect()}` : "");
      panel.querySelector("#afam").onchange = ev => { fam = +ev.target.value; refresh(); };
      panel.querySelectorAll("[data-home]").forEach(b => b.onclick = () => { sel = null; refresh(); fitAll(); });
      panel.querySelectorAll("[data-p]").forEach(b => b.onclick = () => selPlace(+b.dataset.p));
      panel.querySelectorAll("[data-c]").forEach(b => b.onclick = () => selCountry(+b.dataset.c));
      panel.querySelectorAll("[data-route]").forEach(b => b.onclick = () => { const k = +b.dataset.route; sel = { t: "route", a: Math.floor(k / 1024), b: k % 1024 }; refresh(); });
      wireArtists(panel, i => { openArtist(i); });
      panel.scrollTop = 0;
    }
    function selPlace(p) { sel = { t: "place", p }; refresh(); const P = GEO.P[p]; flyTo(P.lon, P.lat, Math.max(T.k, P.cl ? 2.5 : 4)); }
    function selCountry(c) { sel = { t: "country", c }; refresh(); const f = featureOf(c); if (f) { const [[x0, y0], [x1, y1]] = d3.geoPath(proj).bounds(f), wide = cv.w > 860, aw = cv.w - (wide ? 372 : 0), ah = cv.h - (wide ? 0 : cv.h * 0.42);
      const k = clamp(0.8 / Math.max((x1 - x0) / aw, (y1 - y0) / ah), 1, 12); d3.select(cv.c).transition().duration(800).call(zoom.transform, d3.zoomIdentity.translate(aw / 2, ah / 2).scale(k).translate(-(x0 + x1) / 2, -(y0 + y1) / 2)); } }
    function fitAll() { d3.select(cv.c).transition().duration(700).call(zoom.transform, d3.zoomIdentity); }
    function init() {
      cv = mkCanvas(el); cv.size(); colors(); project();
      zoom = d3.zoom().scaleExtent([1, 40]).on("zoom", ev => { T = ev.transform; draw(); });
      d3.select(cv.c).call(zoom).on("dblclick.zoom", null);
      cv.c.addEventListener("mousemove", ev => { const b = cv.c.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top, p = placeAt(mx, my);
        if (p !== hov) { hov = p; draw(); } cv.c.className = p >= 0 ? "pt" : "grab";
        if (p >= 0) { const P = GEO.P[p], arts = P.arts.filter(artistOk); tip.show(`<b>${esc(P.name)}${P.cl ? "" : ", " + esc(GEO.C[P.c].name)}</b><i>${esc(arts.slice(0, 4).map(i => A[i].name).join(" · "))}</i><small>${fmt(arts.length)} artist${arts.length > 1 ? "s" : ""}${P.fam >= 0 ? " · mostly " + esc(GEN.FAM[P.fam].name) : ""}</small>`, mx, my); } else tip.hide(); });
      cv.c.addEventListener("mouseleave", () => { hov = -1; tip.hide(); draw(); });
      cv.c.addEventListener("click", ev => { const b = cv.c.getBoundingClientRect(), mx = ev.clientX - b.left, my = ev.clientY - b.top, p = placeAt(mx, my);
        if (p >= 0) { sel = { t: "place", p }; refresh(); return; }
        const c = countryAt(mx, my); if (c >= 0) { sel = { t: "country", c }; refresh(); return; }
        if (sel) { sel = null; refresh(); } });
      ready = true;
    }
    return {
      el,
      show(opt = {}) {
        if (!ready) { const ld = loading(el, "Unfolding the map…<small>first open only</small>");
          Promise.all([loadGeo(), loadTopo()]).then(([, t]) => { TOPO = t; init(); ld.hidden = true; this.show(opt); }).catch(err => { console.error(err); ld.hidden = false; ld.innerHTML = `Couldn’t load the map.<small>${esc(err.message)}</small>`; }); return; }
        cv.size(); colors(); project();
        if (opt.artist != null) { this.pick(opt.artist); return; }
        if (opt.place != null) { const p = GEO.P.filter(p => nrm(p.name) === nrm(opt.place)).sort((a, b) => b.arts.length - a.arts.length)[0]; if (p) { selPlace(p.k); return; } }
        if (opt.country != null) { const c = GEO.C.find(c => nrm(c.name) === nrm(opt.country)); if (c) { selCountry(c.k); return; } }
        refresh();
      },
      pick(i) { if (!ready) return; sel = { t: "artist", i }; refresh(); openArtist(i); const p = GEO.pa[i]; if (p >= 0) flyTo(GEO.P[p].lon, GEO.P[p].lat, Math.max(T.k, 2)); },
      fit() { if (!ready) return; sel = null; refresh(); fitAll(); },
      resize() { if (!ready) return; cv.size(); project(); draw(); },
      redraw: () => draw(),
      onMode() { if (sel) refresh(); },
    };
  })();

  // =====================================================================================================
  // Graph: optional colour by genre family (off by default; the graph is otherwise untouched)
  // =====================================================================================================
  const gcol = $("gcol"), legend = document.querySelector(".legend"), legendHTML = legend ? legend.innerHTML : "";
  function setGenreColour(on) {
    gcol.setAttribute("aria-pressed", on);
    try { localStorage.setItem("rootnote-gcol", on ? "1" : ""); } catch (e) {}
    if (!on) { RN.nodeColor = null; RN.repaint(); if (legend) legend.innerHTML = legendHTML; return; }
    loadGenre().then(() => {
      RN.nodeColor = i => GEN.pf[i] >= 0 ? famVar(GEN.pf[i]) : null; RN.repaint();
      if (legend) { legend.innerHTML = `<span><span class="lgc">${ORDER.slice(0, 8).map(f => `<i style="background:${famVar(f)}"></i>`).join("")}</span>coloured by genre family</span><button id="glegend">See the key in Genres ›</button>`; $("glegend").onclick = () => go("genres"); }
    }).catch(() => { gcol.setAttribute("aria-pressed", false); });
  }
  if (gcol) { gcol.onclick = () => setGenreColour(gcol.getAttribute("aria-pressed") !== "true"); try { if (localStorage.getItem("rootnote-gcol") === "1") setGenreColour(true); } catch (e) {} }

  // ---------- deep links: #/genres[/Name | /family/Name | /underrated/Family], #/river[/from/F][/into/F], #/atlas[/Place | /country/Name]
  const h = decodeURIComponent(location.hash.slice(1));
  if (h[0] === "/") {
    const [, v, a, b, c, d] = h.split("/");
    if (v === "genres") go("genres", a === "family" ? { family: b } : a === "underrated" ? { underrated: b } : a ? { genre: a } : {});
    else if (v === "river") { const o = {}; [[a, b], [c, d]].forEach(([k, val]) => { if (k === "from") o.from = val; if (k === "into") o.into = val; }); go("river", o); }
    else if (v === "atlas") go("atlas", a === "country" ? { country: b } : a ? { place: a } : {});
  }
  else if (!h) go("genres"); // Genres is the default view; "#/graph" or "#Artist Name" opens the graph
})();
