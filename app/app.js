/* Rootnote: the influence graph. No generations, just nodes. Click a node to reveal its links in the chosen
   direction ("Influenced by" = who inspired it, "Influenced" = who it inspired). Every link shows its source. */
(function () {
  // Lazy data (scripts/lazy.mjs): data/core.js has what the canvas, search and lists need. Genres, links out, source
  // excerpts and verified passages live in data/d/<bucket>.json and load when an artist or a link is opened.
  const R = window.ROOTNOTE, BK = R.bucket || 16;
  const A = R.a.map((x, i) => ({ i, name: x[0], group: !!x[1], origin: x[2], from: x[3] || null, seed: !!x[4], desc: x[5], genres: "", wiki: "", qid: "", listen: null, aud: null, det: false }));
  const E = R.e.map((x, k) => ({ k, from: x[0], to: x[1], n: x[2], t: x[3] || "", teach: false, taught: x[4] === 1, src: null, ver: null })); // teachers count as influences (user decision 2026-11-25); taught: the evidence is a teaching statement, kept for wording only. teach is always false. Teacher -> student, shown apart from influences
  const S = []; // filled from shards as they load
  const toS = x => ({ page: x[0], section: x[1], excerpt: x[2], cites: x[3].map(c => ({ outlet: c[0], title: c[1], date: c[2], url: c[3], archive: c[4], author: c[5], note: c[6] })), para: !!x[4], kind: x[5] || "wp", url: x[6], ver: x[7] || null });
  const shardP = new Map();
  function loadShard(b) {
    if (!shardP.has(b)) shardP.set(b, fetch(`data/d/${b}.json?v=${encodeURIComponent(R.built)}`).then(r => { if (!r.ok) throw new Error("shard " + b + ": " + r.status); return r.json(); }).then(d => {
      for (const [i, x] of Object.entries(d.a)) Object.assign(A[i], { genres: x[0] || "", wiki: x[1] || "", qid: x[2] || "", listen: x[3] || null, aud: x[4] || null, det: true });
      for (const [si, x] of Object.entries(d.s)) if (!S[si]) S[si] = toS(x);
      for (const [k, x] of Object.entries(d.e)) if (!E[k].src) { E[k].src = x[0]; E[k].ver = x[1] || []; }
    }).catch(err => { shardP.delete(b); throw err; }));
    return shardP.get(b);
  }
  const loadArtist = i => loadShard(Math.floor(i / BK));
  const loadEdge = e => e.src ? Promise.resolve() : loadArtist(e.to);
  // e.ver = [[excerpt, url, outlet, tier], ...]: passages found verbatim in the cited article itself; e.t = best of their tiers
  const edgeTier = e => e.t || "C";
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
  const ranked = (i, m = mode) => neigh(i, m).sort((a, b) => b.e.n - a.e.n || deg[b.j] - deg[a.j]);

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
      const gc = RN.nodeColor && RN.nodeColor(d.i); g.classed("gc", !!gc); g.select(".c").style("--gc", gc || null);
      g.classed("playing", RN.playing === d.i);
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
  let tipE = null;
  function drawTipLink(e) { const s = e.src && S[e.src[0]]; tip.innerHTML = `<b>${esc(A[e.from].name)} ${e.taught ? "taught" : "→"} ${esc(A[e.to].name)}</b>${s ? `<i>“${esc(s.excerpt.length > 180 ? s.excerpt.slice(0, 180) + "…" : s.excerpt)}”</i>` : ""}<small>${e.n} source${e.n > 1 ? "s" : ""} · click to open</small>`; }
  function tipLink(ev, e) { tipE = e; drawTipLink(e); tip.style.opacity = 1; moveTip(ev); if (!e.src) loadEdge(e).then(() => { if (tipE === e) drawTipLink(e); }).catch(() => {}); }
  function moveTip(ev) { const b = stage.getBoundingClientRect(); let x = ev.clientX - b.left + 14, y = ev.clientY - b.top + 14; if (x > b.width - 350) x -= 360; tip.style.left = x + "px"; tip.style.top = y + "px"; }
  function hideTip() { tipE = null; tip.style.opacity = 0; }
  const card = $("edge");
  function showEdge(ev, e) {
    if (!e.src) { const pt = { clientX: ev.clientX, clientY: ev.clientY }; loadEdge(e).then(() => showEdge(pt, e)).catch(() => {}); return; }
    const b = stage.getBoundingClientRect();
    card.innerHTML = `<button class="x" id="ex" aria-label="Close">✕</button><div class="eyebrow">${e.taught ? "Influence · teacher / mentor" : "Influence"} · ${e.n} source${e.n > 1 ? "s" : ""}</div>
      <h2><button class="lnk" data-go="${e.from}">${esc(A[e.from].name)}</button> <span>${e.taught ? "taught" : "→"}</span> <button class="lnk" data-go="${e.to}">${esc(A[e.to].name)}</button></h2>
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
    if (RN.view === "graph") try { history.replaceState(null, "", "#" + encodeURIComponent(A[i].name)); } catch (e) {}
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
    RN.onMode.forEach(f => f(m));
  }

  // ---------- inspector (liner notes)
  const insp = $("insp");
  let inspMore = 0;
  function inspect(i, more = 0) {
    inspMore = more;
    if (!A[i].det) loadArtist(i).then(() => { if (selected === i) inspect(i, inspMore); }).catch(() => { const n = insp.querySelector(".loadsrc"); if (n && selected === i) n.textContent = "Couldn’t load the sources. Check your connection, then select the artist again."; });
    const a = A[i], all = ranked(i), notes = [], noteNo = new Map();
    const inf = all.filter(x => !x.e.teach), tch = all.filter(x => x.e.teach), list = [...inf, ...tch];
    const SHOW = 120, rows = [...inf.slice(0, SHOW), ...tch.slice(0, 40)];
    const nInf = k => (mode === k ? inf : (k === "by" ? inn[i] : out[i]).filter(e => !(e.e || e).teach)).length;
    rows.forEach(({ e }) => (e.src || []).forEach(s => { if (!noteNo.has(s)) { noteNo.set(s, notes.length + 1); notes.push(s); } }));
    const meta = [a.seed ? '<span class="s">Seed</span>' : "", `<span>${a.group ? "Band / group" : "Artist"}</span>`, a.origin ? `<button class="eyl" data-atlas="${i}" title="Show on the Atlas">${esc(a.origin)}</button>` : "", a.from ? `<span>Since ${a.from}</span>` : ""].join("");
    const showN = notes.slice(0, 60);
    const edgesOfNote = s => rows.filter(x => (x.e.src || []).includes(s)).map(x => { const [f, t] = mode === "by" ? [A[x.j].name, a.name] : [a.name, A[x.j].name]; return `${f} ${x.e.taught ? "taught" : "→"} ${t}`; });
    const rowHTML = ({ e, j }) => `<button class="row" data-go="${j}"><span class="nm">${esc(A[j].name)}<sup>${(e.src || []).map(s => noteNo.get(s)).join(",")}</sup></span><small>${esc([e.taught ? (mode === "by" ? "teacher" : "student") : "", A[j].origin, A[j].from].filter(Boolean).join(" · "))}</small><em>${edgeTier(e) !== "C" ? `<b class="tb t${edgeTier(e)}">${edgeTier(e)}</b> ` : ""}${deg[j]}</em></button>`;
    const tchHTML = tch.length ? `<div class="grp"><span>${mode === "by" ? "Teachers &amp; mentors" : "Students"}</span><span>${tch.length}</span></div>` + tch.slice(0, 40).map(rowHTML).join("") : "";
    insp.innerHTML = `<button class="x" id="close" aria-label="Close panel">✕</button>
      <div class="ih"><div class="eyebrow">${meta}</div><h1>${esc(a.name)}</h1>${a.desc ? `<div class="desc">${esc(a.desc)}</div>` : ""}
        ${a.genres ? `<div class="chips">${a.genres.split(", ").map(g => `<button class="chip" data-genre="${esc(g)}" title="Open ${esc(g.toLowerCase())} in Genres">${esc(g.toLowerCase())}</button>`).join("")}</div>` : ""}
        ${audHTML(a)}
        <div class="acts"><button class="btn pri" id="rev">${more ? `Reveal all ${list.length}` : expanded[mode].has(i) ? "Revealed on canvas" : "Reveal on canvas"}</button><button class="btn" id="hide">Hide what it revealed</button>${a.wiki ? `<a class="btn" href="${wikiUrl(a.wiki)}" target="_blank" rel="noopener">Wikipedia${/^[a-z]{2,3}:/.test(a.wiki) ? " (" + a.wiki.slice(0, a.wiki.indexOf(":")) + ")" : ""} ↗</a>` : a.qid ? `<a class="btn" href="https://www.wikidata.org/wiki/${a.qid}" target="_blank" rel="noopener">Wikidata ↗</a>` : ""}</div></div>
      <div class="tabs" role="tablist"><button role="tab" data-mode="by" aria-selected="${mode === "by"}">Influenced by<span>${nInf("by")}</span></button><button role="tab" data-mode="on" aria-selected="${mode === "on"}">Influenced<span>${nInf("on")}</span></button></div>
      <div class="ib">${list.length ? inf.slice(0, SHOW).map(rowHTML).join("") + (inf.length > SHOW ? `<div class="empty">…and ${inf.length - SHOW} more. Use search to jump to any of them.</div>` : "") + (!inf.length ? `<div class="empty">No sourced ${mode === "by" ? "influences" : "descendants"} recorded yet.</div>` : "") + tchHTML
        : `<div class="empty">No sourced ${mode === "by" ? "influences" : "descendants"} recorded yet.${(mode === "by" ? out[i] : inn[i]).length ? `<button class="btn" id="flip">See ${mode === "by" ? "who it influenced" : "its influences"} (${(mode === "by" ? out[i] : inn[i]).length})</button>` : ""}</div>`}
        ${(() => { const vr = rows.filter(x => (x.e.ver || []).length); return vr.length ? `<div class="notes"><h3><span>Confirmed in the original articles</span><span>${vr.length}</span></h3>${vr.slice(0, 40).map(({ e, j }) => `<div class="note"><span class="n"><span class="tier t${edgeTier(e)}">${edgeTier(e)}</span></span><div><div class="who">${esc(mode === "by" ? A[j].name + " → " + a.name : a.name + " → " + A[j].name)}</div>${verHTML(e)}</div></div>`).join("")}</div>` : ""; })()}
        ${!a.det ? `<div class="notes"><h3><span>Notes &amp; sources</span><span></span></h3><div class="empty loadsrc">Loading sources…</div></div>` : showN.length ? `<div class="notes"><h3><span>Notes &amp; sources</span><span>${notes.length}</span></h3>${showN.map((s, k) => { const src = S[s], c = src.cites[0] || {};
          return `<div class="note"><span class="n">${k + 1}</span><div><p>“${esc(src.excerpt)}”</p><div class="who">${esc(edgesOfNote(s).slice(0, 4).join(" · "))}${edgesOfNote(s).length > 4 ? ` · +${edgesOfNote(s).length - 4}` : ""}</div>
          ${srcHTML(src)}</div></div>`; }).join("")}
          ${notes.length > showN.length ? `<div class="empty">${notes.length - showN.length} more notes. Open a row to see its sources.</div>` : ""}</div>` : ""}
        <div class="method"><b>How this is sourced.</b> Each link comes from a sentence that explicitly states the influence and carries a citation. The sentence is quoted word for word and linked, along with the article it cites, so you can check it yourself. Tier C means a cited reference work. Links get upgraded to A (the artist's own words) or B (press) as the underlying interviews are opened and quoted. Teachers and mentors count as influences: when the source says who taught whom, the row is marked teacher or student.</div></div>`;
    insp.classList.remove("closed");
    $("close").onclick = () => { insp.classList.add("closed"); };
    $("rev").onclick = () => { expand(i, mode, true); render(0.5); inspect(i, 0); };
    $("hide").onclick = () => { collapse(i); render(0.4); inspect(i, 0); };
    insp.querySelectorAll("[role=tab]").forEach(b => b.onclick = () => setMode(b.dataset.mode));
    insp.querySelectorAll("[data-genre]").forEach(b => b.onclick = () => RN.go && RN.go("genres", { genre: b.dataset.genre, artist: i }));
    insp.querySelectorAll("[data-atlas]").forEach(b => b.onclick = () => RN.go && RN.go("atlas", { artist: i }));
    insp.querySelectorAll("[data-und]").forEach(b => b.onclick = () => RN.go && RN.go("genres", { underrated: b.dataset.und, artist: i }));
    if ($("flip")) $("flip").onclick = () => setMode(mode === "by" ? "on" : "by");
    RN.onInspect.forEach(f => f(i, insp));
    insp.querySelectorAll("[data-go]").forEach(b => {
      const j = +b.dataset.go;
      b.onclick = () => select(j, { near: i });
      b.onmouseenter = () => { if (vis.has(j)) { hover = j; paint(); } };
      b.onmouseleave = () => { hover = null; paint(); };
    });
  }
  // "fr:Noir Désir" -> French Wikipedia; plain titles are English
  // audience (scripts/audience.mjs): what Spotify and YouTube showed when we checked, linked, with the underrated verdict
  // compact counts, cut off rather than rounded: 14,960 reads 14.9K, never "15K" (which would look like it breaks the 15,000 line)
  const cut = (x, d) => (Math.floor(x * 10 ** d) / 10 ** d).toFixed(d).replace(/\.0$/, "");
  const kfmt = n => n < 1000 ? String(n) : n < 1e5 ? cut(n / 1e3, 1) + "K" : n < 1e6 ? cut(n / 1e3, 0) + "K" : n < 1e8 ? cut(n / 1e6, 1) + "M" : cut(n / 1e6, 0) + "M";
  const PLAT = { x: "X (Twitter)", youtube: "YouTube", instagram: "Instagram", facebook: "Facebook", tiktok: "TikTok", mastodon: "Mastodon", spotify: "Spotify", soundcloud: "SoundCloud", threads: "Threads", bluesky: "Bluesky", unspecified: "social media", other: "social media" };
  function audHTML(a) {
    const u = a.aud; if (!u) return "";
    const [v, sf, sm, sid, ys, ych, ytop, at, band, wd, fam] = u, bits = [];
    if (sf >= 0) bits.push(`<a href="https://open.spotify.com/artist/${esc(sid)}" target="_blank" rel="noopener" title="${fmt(sf)} followers${sm >= 0 ? ` · ${fmt(sm)} monthly listeners` : ""}"><b>${kfmt(sf)}</b> Spotify followers</a>`);
    if (ys >= 0) bits.push(`<a href="https://www.youtube.com/channel/${esc(ych)}" target="_blank" rel="noopener" title="${ytop ? "YouTube's auto-generated Topic channel" : "YouTube channel"}"><b>${kfmt(ys)}</b> YouTube${ytop ? " (Topic)" : ""} subscribers</a>`);
    if (!bits.length && wd.length) { const w = wd.slice().sort((x, y) => y[0] - x[0])[0]; bits.push(`<a href="https://www.wikidata.org/wiki/${esc(a.qid)}#P8687" target="_blank" rel="noopener"><b>${kfmt(w[0])}</b> ${esc(PLAT[w[1]] || w[1])} followers${w[2] ? ` (${esc(w[2].slice(0, 4))})` : ""}</a>`); }
    const when = at ? new Date(at + "T00:00:00Z").toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }) : "";
    const tag = v === "u" ? `<button class="undtag" data-und="${esc(fam || "Rock & indie")}" title="Fewer than 15,000 followers or subscribers on every platform we found. Open the Underrated circle of ${esc(fam || "Rock & indie")}">Underrated</button>` : "";
    const note = v === "m" && !bits.length ? `<span class="audm">No Spotify or YouTube audience we could confirm</span>` : band ? `<span class="audm">Known through ${esc(band)}</span>` : "";
    if (!bits.length && !tag && !note) return "";
    return `<div class="aud">${tag}${bits.join('<span class="dot">·</span>')}${note ? (bits.length ? '<span class="dot">·</span>' : "") + note : ""}${when && bits.length ? `<span class="audt">checked ${esc(when)}</span>` : ""}</div>`;
  }
  const wikiUrl = t => { const m = /^([a-z]{2,3}):(.+)$/.exec(t); return `https://${m ? m[1] : "en"}.wikipedia.org/wiki/${encodeURIComponent((m ? m[2] : t).replace(/ /g, "_"))}`; };
  const LANG = { fr: "French", it: "Italian", es: "Spanish", pt: "Portuguese", de: "German", ne: "Nepali" };
  function srcHTML(src) {
    const cites = src.cites.map(c => c.url ? `<a href="${esc(c.url)}" target="_blank" rel="noopener">${esc(c.outlet || hostOf(c.url))}${c.date ? ", " + esc(c.date) : ""}</a>${c.title && c.title !== c.outlet ? ` “${esc(c.title)}”` : ""}${c.archive ? ` · <a href="${esc(c.archive)}" target="_blank" rel="noopener">archive</a>` : ""}` : esc([c.outlet, c.title, c.date, c.note].filter(Boolean).join(", ") || "offline source")).join("; ");
    if (src.kind === "yt" || src.kind === "web") { const t = (src.url.match(/[?&]t=(\d+)s/) || [])[1]; const mmss = t ? ` at ${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}` : "";
      return `<div class="src">${src.kind === "yt" ? "YouTube" : "Web"} · <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc((src.cites[0] && src.cites[0].outlet) || hostOf(src.url))}${src.page ? ": " + esc(src.page) : ""}${mmss} ↗</a></div>`; }
    const where = src.kind === "wd" ? `Wikidata, <a href="${esc(src.url)}" target="_blank" rel="noopener">statement ↗</a>` : `Wikipedia${(() => { const l = (/^https:\/\/([a-z]{2,3})\.wikipedia/.exec(src.url) || [])[1]; return l && l !== "en" ? ` (${LANG[l] || l})` : ""; })()}, <a href="${esc(src.url)}" target="_blank" rel="noopener">${esc(src.page)}${src.section ? " § " + esc(src.section) : ""}</a>`;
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
  function pick(i) { res.hidden = true; q.value = ""; q.blur(); if (RN.view !== "graph" && RN.onPick) { RN.onPick(i); return; } select(i, { near: selected ?? undefined }); }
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
  $("reset").onclick = () => { if (RN.view !== "graph" && RN.go) RN.go("graph"); vis.clear(); expanded.by.clear(); expanded.on.clear(); selected = null; seedLayout(); render(0.9); insp.classList.add("closed"); center(); try { history.replaceState(null, "", location.pathname); } catch (e) {} };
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
    else if (e.key.toLowerCase() === "f") { if (RN.view !== "graph" && RN.lensFit) RN.lensFit(); else fit(); }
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

  // ---------- shared with lens.js (Genres, River and Atlas views). The graph never depends on it.
  const RN = window.RN = { A, E, inn, out, deg, fmt, kfmt, esc, norm, built: R.built, view: "graph", onMode: [], onInspect: [], playing: null, onPick: null, lensFit: null, nodeColor: null, go: null,
    get mode() { return mode; }, setMode, select, loadArtist, repaint: () => paint(), showEdge, isOnCanvas: i => vis.has(i) };

  // ---------- boot
  const nConf = E.filter(e => e.t).length;
  const nTeach = E.filter(e => e.teach).length;
  $("stats").textContent = `${fmt(A.length)} artists · ${fmt(E.length - nTeach)} sourced influences${nConf ? ` · ${fmt(nConf)} confirmed in original articles` : ""}`;
  seedLayout(); center(); render(0.6); sim.tick(160); tick(); setMode("by");
  const h = decodeURIComponent(location.hash.slice(1));
  if (h && h[0] !== "/") { const i = A.findIndex(a => a.name === h); if (i >= 0) setTimeout(() => select(i), 300); } // "#/genres", "#/river", "#/atlas" belong to lens.js
  addEventListener("resize", () => sim.alpha(0.2).restart());
})();
