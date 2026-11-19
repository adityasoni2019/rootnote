/* ILLUSTRATIVE PLACEHOLDER DATA, FOR LOOK-AND-FEEL MOCKUPS ONLY.
   Artist names, origins, start years and key records are general knowledge, used for realism.
   The INFLUENCE EDGES and SOURCES are placeholders and NOT verified. Never copy them into /data.
   Excerpts are written as obvious placeholders, never as quotes attributed to real people. */
(function () {
  const nodes = {
    cas:     { name: "Cigarettes After Sex", kind: "Band", from: 2008, origin: "El Paso, TX", genre: "Dream pop", record: "Cigarettes After Sex", ry: 2017 },
    mazzy:   { name: "Mazzy Star", kind: "Band", from: 1989, origin: "Santa Monica, CA", genre: "Dream pop", record: "So Tonight That I Might See", ry: 1993 },
    cocteau: { name: "Cocteau Twins", kind: "Band", from: 1979, origin: "Grangemouth, Scotland", genre: "Ethereal wave", record: "Heaven or Las Vegas", ry: 1990 },
    rhp:     { name: "Red House Painters", kind: "Band", from: 1988, origin: "San Francisco, CA", genre: "Slowcore", record: "Down Colorful Hill", ry: 1992 },
    hardy:   { name: "Françoise Hardy", kind: "Singer", from: 1962, origin: "Paris, France", genre: "Yé-yé", record: "Tous les garçons et les filles", ry: 1962 },
    cruise:  { name: "Julee Cruise", kind: "Singer", from: 1989, origin: "Creston, IA", genre: "Dream pop", record: "Floating into the Night", ry: 1989 },
    vu:      { name: "The Velvet Underground", kind: "Band", from: 1964, origin: "New York, NY", genre: "Art rock", record: "The Velvet Underground & Nico", ry: 1967 },
    doors:   { name: "The Doors", kind: "Band", from: 1965, origin: "Los Angeles, CA", genre: "Psychedelic rock", record: "The Doors", ry: 1967 },
    siouxsie:{ name: "Siouxsie and the Banshees", kind: "Band", from: 1976, origin: "London, UK", genre: "Post-punk", record: "Juju", ry: 1981 },
    drake:   { name: "Nick Drake", kind: "Singer-songwriter", from: 1969, origin: "Tanworth-in-Arden, UK", genre: "Folk", record: "Pink Moon", ry: 1972 },
    gains:   { name: "Serge Gainsbourg", kind: "Singer-songwriter", from: 1958, origin: "Paris, France", genre: "Chanson", record: "Histoire de Melody Nelson", ry: 1971 },
    bada:    { name: "Angelo Badalamenti", kind: "Composer", from: 1960, origin: "Brooklyn, NY", genre: "Film score", record: "Soundtrack from Twin Peaks", ry: 1990 },
    dylan:   { name: "Bob Dylan", kind: "Singer-songwriter", from: 1961, origin: "Duluth, MN", genre: "Folk rock", record: "Highway 61 Revisited", ry: 1965 },
    shang:   { name: "The Shangri-Las", kind: "Group", from: 1963, origin: "Queens, NY", genre: "Girl group", record: "Leader of the Pack", ry: 1964 },
    satie:   { name: "Erik Satie", kind: "Composer", from: 1887, origin: "Honfleur, France", genre: "Impressionism", record: "Gymnopédies", ry: 1888 }
  };
  const OUT = { Interview: "Print interview", Podcast: "Podcast episode", "Video interview": "Video interview", Review: "Album review", Feature: "Magazine feature", Book: "Biography", Reference: "Reference entry" };
  const S = (type, year, tier, ts) => ({ type, outlet: "Outlet name", title: OUT[type] + ", headline placeholder", year, tier, ts: ts || null, url: "#" });
  const edges = [
    { from: "mazzy", to: "cas", aspect: "Mood · vocals", src: [S("Interview", 2017, "A"), S("Review", 2017, "B")] },
    { from: "cocteau", to: "cas", aspect: "Texture", src: [S("Podcast", 2020, "A", "00:41:12")] },
    { from: "rhp", to: "cas", aspect: "Tempo · songwriting", src: [S("Interview", 2016, "A"), S("Feature", 2019, "B"), S("Interview", 2022, "A")] },
    { from: "hardy", to: "cas", aspect: "Romanticism", src: [S("Video interview", 2018, "A", "00:06:48")] },
    { from: "cruise", to: "cas", aspect: "Atmosphere", src: [S("Feature", 2017, "B")] },
    { from: "vu", to: "mazzy", aspect: "Drone", src: [S("Interview", 1994, "A")] },
    { from: "doors", to: "mazzy", aspect: "Psychedelia", src: [S("Feature", 1996, "B")] },
    { from: "siouxsie", to: "cocteau", aspect: "Atmosphere", src: [S("Interview", 1984, "A")] },
    { from: "vu", to: "siouxsie", aspect: "Attitude", src: [S("Book", 2003, "A")] },
    { from: "drake", to: "rhp", aspect: "Songwriting", src: [S("Interview", 1995, "A")] },
    { from: "vu", to: "rhp", aspect: "Minimalism", src: [S("Review", 1993, "B")] },
    { from: "gains", to: "hardy", aspect: "Chanson", src: [S("Reference", 2010, "C")] },
    { from: "bada", to: "cruise", aspect: "Production", src: [S("Interview", 1990, "A")] },
    { from: "dylan", to: "drake", aspect: "Folk form", src: [S("Book", 1998, "B")] },
    { from: "dylan", to: "vu", aspect: "Lyricism", src: [S("Book", 2001, "B")] },
    { from: "shang", to: "vu", aspect: "Vocal harmony", src: [S("Interview", 1987, "A")] },
    { from: "satie", to: "bada", aspect: "Harmony", src: [S("Interview", 2005, "A")] }
  ];
  edges.forEach(e => e.src.forEach(s => s.excerpt = `Sample excerpt. The exact words from this ${s.type.toLowerCase()} naming ${nodes[e.from].name} as an influence on ${nodes[e.to].name} appear here, verbatim.`));
  const seed = "cas";
  const gen = { [seed]: 0 }; const q = [seed];
  while (q.length) { const id = q.shift(); for (const e of edges) if (e.to === id && gen[e.from] === undefined) { gen[e.from] = gen[id] + 1; q.push(e.from); } }
  const byGen = []; for (const id in gen) (byGen[gen[id]] ||= []).push(id);
  const parents = id => edges.filter(e => e.to === id);
  const children = id => edges.filter(e => e.from === id);
  const down = id => children(id).filter(e => gen[e.to] < gen[id]);
  const edge = (f, t) => edges.find(e => e.from === f && e.to === t);
  const genName = g => ["Focus", "Parents", "Grandparents", "Great-grandparents", "2× great-grandparents"][g] || g + "th generation";
  const roman = g => ["0", "I", "II", "III", "IV", "V"][g];
  const path = id => { const on = new Set([id]); let fr = [id]; while (fr.length) { const nx = []; for (const x of fr) for (const e of down(x)) if (!on.has(e.to)) { on.add(e.to); nx.push(e.to); } fr = nx; } return on; };
  const srcCount = id => id === seed ? 0 : down(id).reduce((a, e) => a + e.src.length, 0);
  const hash = s => [...s].reduce((a, c) => Math.imul(a ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261);
  const rng = seedStr => { let a = hash(seedStr); return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
  const stats = { artists: Object.keys(gen).length - 1, edges: edges.length, sources: edges.reduce((a, e) => a + e.src.length, 0), depth: byGen.length - 1 };
  const layout = function (w, h, dir = "ltr", pad = 60) {
    const G = byGen.length - 1, pos = {};
    byGen.forEach((ids, g) => { const t = G ? g / G : 0; ids.forEach((id, i) => { const u = (i + 1) / (ids.length + 1);
      if (dir === "ltr") pos[id] = { x: w - pad - t * (w - 2 * pad), y: pad + u * (h - 2 * pad) };
      else if (dir === "ttb") pos[id] = { x: pad + u * (w - 2 * pad), y: h - pad - t * (h - 2 * pad) };
      else pos[id] = { x: pad + u * (w - 2 * pad), y: pad + t * (h - 2 * pad) }; }); });
    return pos;
  };
  window.SAMPLE = { nodes, edges, seed, gen, byGen, parents, children, down, edge, genName, roman, path, srcCount, hash, rng, stats, layout };
})();
