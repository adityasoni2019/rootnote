/* Feature-mock kit: Rootnote chrome + a static graph renderer. Relationships shown in these mocks come from the real
   dataset (data/influences.json, 2026-11-20). Anything about users (names, streaks, follower counts) is illustrative. */
(function () {
  const fonts = document.createElement("link"); fonts.rel = "stylesheet";
  fonts.href = "https://fonts.googleapis.com/css2?family=Newsreader:ital,opsz,wght@0,6..72,300;0,6..72,400;0,6..72,500;1,6..72,300;1,6..72,400&family=Instrument+Sans:wght@400;500;600&family=JetBrains+Mono:wght@400;500&display=swap";
  document.head.append(fonts);
  for (const h of ["base.css", "kit.css"]) { const l = document.createElement("link"); l.rel = "stylesheet"; l.href = h; document.head.append(l); }
  const esc = s => String(s ?? "").replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
  let mk = 0;
  window.K = {
    esc,
    bar(o = {}) {
      return `<header class="bar"><div class="mark"><b>Root<i>note</i></b><span>${o.stats ?? "33,889 artists · 63,651 sourced influences · 14,902 teacher links"}</span></div>
      ${o.mode ? `<div class="dir"><button aria-pressed="${o.mode === "by"}">← Influenced by</button><button aria-pressed="${o.mode === "on"}">Influenced →</button></div>` : ""}
      ${o.mid || ""}
      <div class="search"><input type="search" placeholder="${o.ph || "Search any artist"}" value="${esc(o.q || "")}"><kbd>⌘K</kbd></div>
      <button class="ic">↺</button><button class="ic">◐</button></header>`;
    },
    /* nodes: {n, x, y, r=6, c:'seed sel nb fade more', col, left, lab:false, sub} ; links: [a, b, cls, col] */
    graph(N, L = [], o = {}) {
      const w = o.w || 1000, h = o.h || 700, id = mk++, ix = {};
      N.forEach(n => ix[n.k || n.n] = n);
      let s = `<svg class="kg" viewBox="0 0 ${w} ${h}" preserveAspectRatio="${o.par || "xMidYMid meet"}"><defs>
        <marker id="a${id}" viewBox="0 -4 8 8" refX="4" refY="0" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,-3.2L7,0L0,3.2" fill="var(--edge)"/></marker>
        <marker id="h${id}" viewBox="0 -4 8 8" refX="4" refY="0" markerWidth="7" markerHeight="7" orient="auto"><path d="M0,-3.2L7,0L0,3.2" fill="var(--edge-hi)"/></marker></defs>${o.under || ""}<g>`;
      for (const [a, b, c = "", col] of L) {
        const p = ix[a], q = ix[b]; if (!p || !q) continue;
        const rp = p.r ?? 6, rq = q.r ?? 6, dx = q.x - p.x, dy = q.y - p.y, D = Math.hypot(dx, dy) || 1;
        const sx = p.x + dx / D * rp, sy = p.y + dy / D * rp, tx = q.x - dx / D * (rq + 2), ty = q.y - dy / D * (rq + 2);
        const hi = c.includes("hi");
        s += `<path class="link ${c}" d="M${sx},${sy}L${(sx + tx) / 2},${(sy + ty) / 2}L${tx},${ty}" marker-mid="url(#${hi ? "h" : "a"}${id})"${col ? ` style="stroke:${col}"` : ""}/>`;
      }
      s += `</g><g>`;
      for (const n of N) {
        const r = n.r ?? 6, st = n.col ? ` style="fill:${n.c?.includes("hollow") ? "var(--node-fill)" : n.col};stroke:${n.col}"` : "";
        s += `<g class="node ${n.c || ""}" transform="translate(${n.x},${n.y})">${n.c?.includes("more") ? `<circle class="more" r="${r + 4.5}" style="display:block"/>` : ""}
          <circle class="c" r="${r}"${st}/>${n.cnt ? `<text class="cnt" x="${-(r + 6)}" y="${-(r + 3)}" text-anchor="end">${n.cnt}</text>` : ""}
          ${n.lab === false ? "" : `<text class="lab" ${n.left ? `x="${-(r + 6)}" text-anchor="end"` : `x="${r + 6}"`} dy="0.33em">${esc(n.n)}</text>`}
          ${n.sub ? `<text class="sublab" ${n.left ? `x="${-(r + 6)}" text-anchor="end"` : `x="${r + 6}"`} dy="1.75em">${esc(n.sub)}</text>` : ""}</g>`;
      }
      return s + `</g>${o.over || ""}</svg>`;
    },
    /* scatter a cloud of anonymous small nodes (for density) with a seeded RNG */
    cloud(cx, cy, rx, ry, n, col, seed = 1, cls = "") {
      let x = seed * 9301 + 49297; const rnd = () => (x = (x * 9301 + 49297) % 233280) / 233280;
      const out = [];
      for (let i = 0; i < n; i++) { const t = rnd() * Math.PI * 2, d = Math.sqrt(rnd()); out.push({ k: `_${seed}_${i}`, n: "", lab: false, x: cx + Math.cos(t) * rx * d, y: cy + Math.sin(t) * ry * d, r: 1.6 + rnd() * 3.4, col, c: cls }); }
      return out;
    },
  };
})();
