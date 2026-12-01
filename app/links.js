/* Where a song lives on each music service. Pure functions: no network, no DOM (tests: scripts/test-links.mjs).
   Apple Music: previews come from there, so its link is the exact song. Spotify and YouTube Music have no open lookup a web
   page can use (and Odesli closed its free API in 2026), so they open a search with the song filled in. The interface says
   which is which and never calls a search the song. */
(function (root) {
  const fold = s => String(s || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/^the\s+/, "").trim();
  const tidyTitle = t => String(t || "").replace(/\s*[([]\s*(feat\.?|ft\.?|featuring|with)\s[^)\]]*[)\]]/gi, "").replace(/\s+(feat\.|ft\.)\s.*$/i, "").replace(/["“”]/g, " ").replace(/\s+/g, " ").trim();
  // A long credit list narrows a search to nothing. The graph's own artist is kept whole ("Earth, Wind & Fire"); otherwise the first two names.
  const credit = s => fold(s.artist) === fold(s.node) ? s.artist : String(s.artist || s.node || "").split(/\s*(?:,|&)\s*/).filter(Boolean).slice(0, 2).join(" ");
  const query = s => `${tidyTitle(s.title)} ${credit(s)}`.replace(/\s+/g, " ").trim();
  const enc = s => encodeURIComponent(s).replace(/'/g, "%27");
  const apple = s => /^https:\/\/(music|itunes|geo\.music)\.apple\.com\//.test(s.apple || "") ? s.apple : "";
  const SERVICES = [
    { id: "spotify", name: "Spotify", exact: () => false, url: (s, phone) => "https://open.spotify.com/search/" + enc(query(s)) + (phone ? "" : "/tracks") }, // the web player's song list; the phone app takes the plain search
    { id: "ytm", name: "YouTube Music", exact: () => false, url: s => "https://music.youtube.com/search?q=" + enc(query(s)) },
    { id: "apple", name: "Apple Music", exact: s => !!apple(s), url: s => apple(s) || "https://music.apple.com/us/search?term=" + enc(query(s)) },
  ];
  root.RNLinks = { SERVICES, query };
})(typeof window !== "undefined" ? window : globalThis);
