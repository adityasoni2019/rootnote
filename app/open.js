/* "Open in": take the song that is playing to Spotify, YouTube Music or Apple Music. The listener picks a service once; after
   that one press (or O) opens every song there, and the arrow beside it changes the choice. Real links, so phones hand over to
   the installed app and nothing is blocked as a popup. Opening pauses the preview: two versions never play at once.
   Talks to the player only through RN.onTrack and RN.player. */
(function () {
  const RN = window.RN, L = window.RNLinks, host = document.getElementById("plOpen"); if (!RN || !L || !RN.player || !host) return;
  const { esc } = RN, KEY = "rn-open-in";
  const LOGO = {
    spotify: "M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z",
    ytm: "M12 0C5.376 0 0 5.376 0 12s5.376 12 12 12 12-5.376 12-12S18.624 0 12 0zm0 19.104c-3.924 0-7.104-3.18-7.104-7.104S8.076 4.896 12 4.896s7.104 3.18 7.104 7.104-3.18 7.104-7.104 7.104zm0-13.332c-3.432 0-6.228 2.796-6.228 6.228S8.568 18.228 12 18.228s6.228-2.796 6.228-6.228S15.432 5.772 12 5.772zM9.684 15.54V8.46L15.816 12l-6.132 3.54z",
    apple: "M23.994 6.124a9.23 9.23 0 00-.24-2.19c-.317-1.31-1.062-2.31-2.18-3.043a5.022 5.022 0 00-1.877-.726 10.496 10.496 0 00-1.564-.15c-.04-.003-.083-.01-.124-.013H5.986c-.152.01-.303.017-.455.026-.747.043-1.49.123-2.193.4-1.336.53-2.3 1.452-2.865 2.78-.192.448-.292.925-.363 1.408-.056.392-.088.785-.1 1.18 0 .032-.007.062-.01.093v12.223c.01.14.017.283.027.424.05.815.154 1.624.497 2.373.65 1.42 1.738 2.353 3.234 2.801.42.127.856.187 1.293.228.555.053 1.11.06 1.667.06h11.03a12.5 12.5 0 001.57-.1c.822-.106 1.596-.35 2.295-.81a5.046 5.046 0 001.88-2.207c.186-.42.293-.87.37-1.324.113-.675.138-1.358.137-2.04-.002-3.8 0-7.595-.003-11.393zm-6.423 3.99v5.712c0 .417-.058.827-.244 1.206-.29.59-.76.962-1.388 1.14-.35.1-.706.157-1.07.173-.95.045-1.773-.6-1.943-1.536a1.88 1.88 0 011.038-2.022c.323-.16.67-.25 1.018-.324.378-.082.758-.153 1.134-.24.274-.063.457-.23.51-.516a.904.904 0 00.02-.193c0-1.815 0-3.63-.002-5.443a.725.725 0 00-.026-.185c-.04-.15-.15-.243-.304-.234-.16.01-.318.035-.475.066-.76.15-1.52.303-2.28.456l-2.325.47-1.374.278c-.016.003-.032.01-.048.013-.277.077-.377.203-.39.49-.002.042 0 .086 0 .13-.002 2.602 0 5.204-.003 7.805 0 .42-.047.836-.215 1.227-.278.64-.77 1.04-1.434 1.233-.35.1-.71.16-1.075.172-.96.036-1.755-.6-1.92-1.544-.14-.812.23-1.685 1.154-2.075.357-.15.73-.232 1.108-.31.287-.06.575-.116.86-.177.383-.083.583-.323.6-.714v-.15c0-2.96 0-5.922.002-8.882 0-.123.013-.25.042-.37.07-.285.273-.448.546-.518.255-.066.515-.112.774-.165.733-.15 1.466-.296 2.2-.444l2.27-.46c.67-.134 1.34-.27 2.01-.403.22-.043.442-.088.663-.106.31-.025.523.17.554.482.008.073.012.148.012.223.002 1.91.002 3.822 0 5.732z",
  };
  const logo = id => `<svg class="oplogo" viewBox="0 0 24 24" aria-hidden="true"><path d="${LOGO[id]}"/></svg>`;
  const OUT = '<svg class="opline" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6h9v9M18 6L6.5 17.5"/></svg>', CARET = '<svg class="opline" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14l5-5 5 5"/></svg>', TICK = '<svg class="opline" viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 12.5l4.2 4.2 8.8-9.4"/></svg>';
  const phone = () => matchMedia("(pointer:coarse)").matches;
  let mem = null; // the choice, when the browser keeps nothing
  const choice = () => { let id = mem; try { id = localStorage.getItem(KEY) || mem; } catch (e) {} return L.SERVICES.find(s => s.id === id) || null; };
  const choose = id => { mem = id; try { localStorage.setItem(KEY, id); } catch (e) {} };
  let song = null, menu = null; // menu: { el, song }

  // ---------- the button: "Open in…" until a service is chosen, then one press opens there
  function paint() {
    const s = choice(), had = host.contains(document.activeElement) ? document.activeElement.dataset.op : null;
    host.hidden = !song; if (!song) return;
    host.innerHTML = s
      ? `<a class="op-go" data-op="go" href="${esc(s.url(song, phone()))}" target="_blank" rel="noopener" title="${esc(tipOf(s, song))} (O)" aria-label="${esc(tipOf(s, song))}">${logo(s.id)}<span><em>Open in </em>${s.name}</span></a><button class="op-more" data-op="more" type="button" aria-haspopup="menu" aria-expanded="${!!menu}" aria-label="Choose another service" title="Choose another service">${CARET}</button>`
      : `<button class="op-go solo" data-op="more" type="button" aria-haspopup="menu" aria-expanded="${!!menu}" title="Open this song in Spotify, YouTube Music or Apple Music (O)" aria-label="Open this song in a music service">${OUT}<span>Open in…</span></button>`;
    if (had) { const b = host.querySelector(`[data-op="${had}"]`); if (b) b.focus({ preventScroll: true }); }
  }
  const tipOf = (s, x) => s.exact(x) ? `Open “${x.title}” in ${s.name}` : `Find “${x.title}” on ${s.name}`;
  function leaving() { RN.player.pause(); }

  // ---------- the menu
  function openMenu() {
    if (!song) return;
    const x = song, now = choice(), el = document.createElement("div"); // the song stays the one it was opened for, even if the next one starts
    el.className = "op-menu"; el.id = "plOpenMenu"; el.setAttribute("role", "menu"); el.setAttribute("aria-label", `Open ${x.title} in`);
    el.innerHTML = `<div class="op-h"><small>Open in</small><b>${esc(x.title)}</b></div>` + L.SERVICES.map(s => `<a role="menuitem" tabindex="-1" data-s="${s.id}"${now === s ? ' class="on"' : ""} href="${esc(s.url(x, phone()))}" target="_blank" rel="noopener">${logo(s.id)}<span>${s.name}<small>${s.exact(x) ? "Goes straight to the song" : "Searches for the song"}</small></span>${now === s ? `<i title="Your choice">${TICK}</i>` : `<i class="go">${OUT}</i>`}</a>`).join("") + `<p>Rootnote remembers what you pick.</p>`;
    closeMenu(); document.body.append(el); menu = { el, song: x }; mark(true); place(); requestAnimationFrame(() => el.classList.add("in"));
    const items = [...el.querySelectorAll("a")]; (el.querySelector("a.on") || items[0]).focus({ preventScroll: true });
    el.addEventListener("click", e => { const a = e.target.closest("a[data-s]"); if (!a) return; choose(a.dataset.s); leaving(); setTimeout(() => { closeMenu(true); paint(); }); }); // after the browser has followed the link
    el.addEventListener("keydown", e => {
      const k = items.indexOf(document.activeElement), to = e.key === "ArrowDown" ? (k + 1) % items.length : e.key === "ArrowUp" ? (k + items.length - 1) % items.length : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : -1;
      if (to >= 0) { e.preventDefault(); items[to].focus(); }
      else if (e.key === " " && k >= 0) { e.preventDefault(); items[k].click(); }
      else if (e.key === "Tab") closeMenu();
    });
  }
  function place() {
    if (!menu) return; const a = host.getBoundingClientRect(), w = menu.el.offsetWidth;
    menu.el.style.bottom = Math.round(innerHeight - document.getElementById("player").getBoundingClientRect().top + 8) + "px";
    menu.el.style.left = Math.round(Math.max(12, Math.min(innerWidth - w - 12, a.right - w))) + "px";
  }
  const mark = on => host.querySelectorAll("[aria-expanded]").forEach(b => b.setAttribute("aria-expanded", on));
  function closeMenu(refocus) { if (!menu) return; const m = menu; menu = null; m.el.remove(); mark(false); if (refocus) { const b = host.querySelector('[data-op="more"]'); if (b) b.focus({ preventScroll: true }); } }

  host.addEventListener("click", e => {
    const b = e.target.closest("[data-op]"); if (!b) return;
    if (b.dataset.op === "go") { if (host.classList.contains("off")) e.preventDefault(); else leaving(); return; }
    menu ? closeMenu(true) : openMenu();
  });
  document.addEventListener("pointerdown", e => { if (menu && !menu.el.contains(e.target) && !host.contains(e.target)) closeMenu(); }, true);
  addEventListener("resize", place);
  addEventListener("keydown", e => { if (e.key === "Escape" && menu) { e.stopPropagation(); closeMenu(true); } }, true);
  addEventListener("keydown", e => {
    if (e.key.toLowerCase() !== "o" || e.metaKey || e.ctrlKey || e.altKey || e.repeat || !song || menu || host.classList.contains("off")) return;
    const t = e.target; if (t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== "range" || t.isContentEditable)) return;
    e.preventDefault(); const a = host.querySelector('a[data-op="go"]'); a ? a.click() : openMenu();
  });
  addEventListener("storage", e => { if (e.key === KEY) paint(); });

  // while the next song loads, the button keeps its place but waits: it must never open the song before
  RN.onTrack.push((x, loading) => { host.classList.toggle("off", !!loading); if (loading) return; song = x; paint(); if (!x) closeMenu(); });
})();
