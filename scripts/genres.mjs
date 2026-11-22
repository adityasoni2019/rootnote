// Genre taxonomy for the Genres, River and Atlas views.
// Raw infobox tags (2,500+ spellings) -> a canonical tag -> one of 15 families.
// Rule of thumb: a compound genre belongs to its HEAD noun ("blues rock" is rock, "pop punk" is punk, "jazz rap" is
// hip hop, "folk metal" is metal), with explicit overrides where musical lineage says otherwise (dream pop and jangle
// pop are indie-rock lineage, not chart pop; jazz-funk is jazz; post-punk is rock lineage).
export const FAMILIES = [
  // [name, css token]
  ["Rock & indie", "rock"], ["Punk & hardcore", "punk"], ["Metal", "metal"], ["Pop", "pop"], ["Hip hop", "hip"],
  ["R&B, soul & funk", "soul"], ["Electronic", "elec"], ["Jazz", "jazz"], ["Blues", "blues"], ["Folk & country", "folk"],
  ["Classical & stage", "class"], ["Latin", "latin"], ["Reggae & Caribbean", "reggae"], ["World & traditional", "world"], ["Experimental", "exp"]];
const F = Object.fromEntries(FAMILIES.map(([n, k], i) => [k, i]));

export function canon(t) {
  let s = String(t || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[’`]/g, "'").replace(/\[.*?\]|\(.*?\)/g, "")
    .replace(/&nbsp;|\u00a0/g, " ").replace(/[-_/]+/g, " ").replace(/\s+/g, " ").trim().replace(/^(?:the )/, "");
  s = s.replace(/ music$/, "").replace(/ \(music\)$/, "").trim();
  const AL = { "synthpop": "synth pop", "hiphop": "hip hop", "rnb": "r&b", "r and b": "r&b", "r'n'b": "r&b", "rock n roll": "rock and roll", "rock 'n' roll": "rock and roll",
    "rock & roll": "rock and roll", "rock'n'roll": "rock and roll", "electronic dance": "edm", "electronic dance music": "edm", "drum n bass": "drum and bass", "drum & bass": "drum and bass",
    "dnb": "drum and bass", "triphop": "trip hop", "kpop": "k pop", "jpop": "j pop", "alt rock": "alternative rock", "avantgarde": "avant garde", "avant garde music": "avant garde",
    "nu metal": "nu metal", "electronica": "electronica", "singer songwriter": "singer songwriter", "contemporary r&b": "r&b", "doo wop": "doo wop", "afro beat": "afrobeat",
    "classic rock": "rock", "rhythm & blues": "rhythm and blues", "hip hop soul": "hip hop soul", "alternative": "alternative rock", "indie": "indie rock", "rap": "hip hop", "dance": "dance" };
  return AL[s] || s;
}
const EXACT = {
  // rock & indie lineage that happens to end in "pop", plus rock-family one-worders
  "dream pop": "rock", "jangle pop": "rock", "power pop": "rock", "noise pop": "rock", "indie pop": "rock", "twee pop": "rock", "chamber pop": "rock", "baroque pop": "rock",
  "psychedelic pop": "rock", "sunshine pop": "rock", "britpop": "rock", "shoegaze": "rock", "grunge": "rock", "post grunge": "rock", "psychedelia": "rock", "neo psychedelia": "rock",
  "new wave": "rock", "post punk": "rock", "post punk revival": "rock", "no wave": "rock", "rock and roll": "rock", "rockabilly": "rock", "surf": "rock", "lo fi": "rock", "slowcore": "rock",
  "sadcore": "rock", "madchester": "rock", "krautrock": "rock", "beat": "rock", "merseybeat": "rock", "freakbeat": "rock", "mod": "rock", "math rock": "rock", "gothic rock": "rock", "darkwave": "rock",
  "coldwave": "rock", "post rock": "rock", "visual kei": "rock", "c86": "rock", "bedroom pop": "rock", "midwest emo": "punk",
  // jazz exceptions
  "jazz funk": "jazz", "jazz fusion": "jazz", "acid jazz": "jazz", "nu jazz": "jazz", "jazz rock": "jazz", "jazz pop": "jazz", "vocal jazz": "jazz", "bebop": "jazz", "bop": "jazz", "hard bop": "jazz",
  "post bop": "jazz", "cool jazz": "jazz", "swing": "jazz", "big band": "jazz", "ragtime": "jazz", "dixieland": "jazz", "stride": "jazz", "third stream": "jazz", "free improvisation": "exp",
  // soul / r&b
  "rhythm and blues": "soul", "r&b": "soul", "gospel": "soul", "doo wop": "soul", "motown": "soul", "new jack swing": "soul", "quiet storm": "soul", "disco": "soul", "post disco": "soul",
  "boogie": "soul", "go go": "soul", "hip hop soul": "soul", "alternative r&b": "soul", "neo soul": "soul", "urban contemporary": "soul", "philadelphia soul": "soul", "pbr&b": "soul",
  // hip hop
  "hip hop": "hip", "trap": "hip", "grime": "hip", "drill": "hip", "uk drill": "hip", "horrorcore": "hip", "boom bap": "hip", "crunk": "hip", "g funk": "hip", "cloud rap": "hip", "turntablism": "hip",
  "bounce": "hip", "hyphy": "hip", "phonk": "hip", "chopped and screwed": "hip", "plugg": "hip",
  // electronic
  "electronic": "elec", "electronica": "elec", "edm": "elec", "dance": "elec", "house": "elec", "techno": "elec", "trance": "elec", "ambient": "elec", "idm": "elec", "dubstep": "elec",
  "drum and bass": "elec", "jungle": "elec", "breakbeat": "elec", "downtempo": "elec", "trip hop": "elec", "chillwave": "elec", "vaporwave": "elec", "synthwave": "elec", "electro": "elec",
  "uk garage": "elec", "2 step garage": "elec", "big beat": "elec", "hardstyle": "elec", "eurodance": "elec", "industrial": "elec", "ebm": "elec", "electronic body": "elec", "glitch": "elec",
  "footwork": "elec", "future bass": "elec", "witch house": "elec", "new age": "elec", "chiptune": "elec", "hi nrg": "elec", "italo disco": "elec", "nu disco": "elec", "french house": "elec",
  "hardcore techno": "elec", "gabber": "elec", "happy hardcore": "elec", "uk hardcore": "elec", "breakcore": "elec", "electroclash": "elec", "space disco": "elec", "berlin school": "elec",
  "electroacoustic": "exp", "electronic rock": "rock", "folktronica": "elec", "trip hop": "elec", "wonky": "elec", "bass": "elec", "uk bass": "elec", "moombahton": "elec", "dub techno": "elec",
  // pop
  "pop": "pop", "k pop": "pop", "j pop": "pop", "c pop": "pop", "mandopop": "pop", "cantopop": "pop", "city pop": "pop", "opm": "pop", "teen pop": "pop", "bubblegum": "pop", "bubblegum pop": "pop",
  "europop": "pop", "schlager": "pop", "chanson": "pop", "cabaret": "pop", "easy listening": "pop", "lounge": "pop", "traditional pop": "pop", "adult contemporary": "pop", "vocal": "pop",
  "kayokyoku": "pop", "enka": "pop", "contemporary christian": "pop", "christian": "pop", "worship": "pop", "hyperpop": "pop", "exotica": "pop", "novelty": "pop", "comedy": "pop", "children's": "pop",
  "a cappella": "pop", "show tunes": "class", "musical theatre": "class", "musical theater": "class", "tin pan alley": "pop", "crooner": "pop", "yacht rock": "rock", "soft rock": "rock",
  "laiko": "world", "turbo folk": "world", "dangdut": "world", "trot": "pop", "kawaii metal": "metal",
  // blues
  "blues": "blues", "boogie woogie": "blues", "delta blues": "blues", "chicago blues": "blues", "electric blues": "blues", "country blues": "blues", "piedmont blues": "blues",
  // folk & country
  "folk": "folk", "country": "folk", "americana": "folk", "bluegrass": "folk", "singer songwriter": "folk", "honky tonk": "folk", "western swing": "folk", "cajun": "folk", "zydeco": "folk",
  "old time": "folk", "nashville sound": "folk", "bakersfield sound": "folk", "red dirt": "folk", "outlaw country": "folk", "country pop": "folk", "bro country": "folk", "texas country": "folk",
  "celtic": "folk", "skiffle": "folk", "anti folk": "folk", "freak folk": "folk", "acoustic": "folk", "roots": "folk", "appalachian": "folk", "sea shanty": "folk", "western": "folk",
  // classical & stage
  "classical": "class", "opera": "class", "baroque": "class", "romantic": "class", "contemporary classical": "class", "minimalism": "class", "minimal": "class", "film score": "class",
  "soundtrack": "class", "chamber": "class", "chamber music": "class", "choral": "class", "art song": "class", "early": "class", "renaissance": "class", "neoclassical": "class",
  "video game": "class", "film": "class", "orchestral": "class", "post minimalism": "class", "modern classical": "class", "operetta": "class", "sacred": "class", "symphony": "class", "lieder": "class",
  "21st century classical": "class", "20th century classical": "class", "incidental": "class", "library": "class", "march": "class", "brass band": "class", "light": "class", "zarzuela": "class",
  "hindustani classical": "class", "carnatic": "class", "indian classical": "class",
  // latin
  "latin": "latin", "reggaeton": "latin", "salsa": "latin", "bachata": "latin", "merengue": "latin", "cumbia": "latin", "tango": "latin", "bossa nova": "latin", "samba": "latin", "mpb": "latin",
  "mariachi": "latin", "ranchera": "latin", "norteno": "latin", "banda": "latin", "bolero": "latin", "son": "latin", "son cubano": "latin", "tropical": "latin", "tropicalia": "latin", "vallenato": "latin",
  "nueva cancion": "latin", "nueva trova": "latin", "regional mexican": "latin", "corrido": "latin", "corridos tumbados": "latin", "tejano": "latin", "boogaloo": "latin", "mambo": "latin",
  "cha cha cha": "latin", "forro": "latin", "sertanejo": "latin", "axe": "latin", "pagode": "latin", "funk carioca": "latin", "brazilian funk": "latin", "dembow": "latin", "trap latino": "latin",
  "rock en espanol": "latin", "latin trap": "latin", "musica popular brasileira": "latin", "bossa": "latin", "choro": "latin", "frevo": "latin", "baiao": "latin", "guaracha": "latin", "nueva ola": "latin",
  // reggae & caribbean
  "reggae": "reggae", "ska": "reggae", "dancehall": "reggae", "dub": "reggae", "rocksteady": "reggae", "calypso": "reggae", "soca": "reggae", "mento": "reggae", "lovers rock": "reggae",
  "roots reggae": "reggae", "ragga": "reggae", "reggae fusion": "reggae", "kompa": "reggae", "zouk": "reggae", "punta": "reggae", "two tone": "reggae", "2 tone": "reggae",
  // world
  "world": "world", "afrobeat": "world", "afrobeats": "world", "highlife": "world", "juju": "world", "soukous": "world", "mbalax": "world", "fado": "world", "flamenco": "world", "rai": "world",
  "qawwali": "world", "ghazal": "world", "filmi": "world", "bhangra": "world", "gamelan": "world", "traditional": "world", "traditional folk": "folk", "klezmer": "world", "rebetiko": "world",
  "arabic": "world", "arabic pop": "world", "mizrahi": "world", "sufi": "world", "kwaito": "world", "amapiano": "world", "gqom": "world", "mbaqanga": "world", "isicathamiya": "world", "chimurenga": "world",
  "taarab": "world", "gnawa": "world", "desert blues": "world", "tuareg": "world", "assouf": "world", "makossa": "world", "bongo flava": "world", "genge": "world", "benga": "world", "afropop": "world",
  "afro pop": "world", "afro fusion": "world", "afroswing": "world", "alte": "world", "fuji": "world", "apala": "world", "palm wine": "world", "coupe decale": "world", "ndombolo": "world",
  "sega": "world", "maloya": "world", "polka": "world", "volksmusik": "world", "joik": "world", "throat singing": "world", "khoomei": "world", "pansori": "world", "minyo": "world",
  "bollywood": "world", "indipop": "world", "indian pop": "world", "sufi rock": "rock", "carnatic classical": "class", "devotional": "world", "bhajan": "world", "punjabi": "world", "lavani": "world",
  "nordic folk": "folk", "irish folk": "folk", "scottish folk": "folk", "english folk": "folk", "british folk": "folk", "manele": "world", "chalga": "world", "sevdalinka": "world", "musette": "world",
  // experimental
  "experimental": "exp", "avant garde": "exp", "noise": "exp", "drone": "exp", "musique concrete": "exp", "sound art": "exp", "sound collage": "exp", "plunderphonics": "exp", "harsh noise": "exp",
  "power electronics": "exp", "dark ambient": "exp", "lowercase": "exp", "spectral": "class", "tape": "exp", "outsider": "exp", "free": "exp", "art": "exp", "fluxus": "exp", "microtonal": "exp",
  // long tail seen in the data (2026-11-23 coverage pass)
  "electropop": "pop", "crossover thrash": "metal", "indietronica": "elec", "psychedelic": "rock", "ccm": "pop", "congolese rumba": "world", "rage": "hip", "shoegazing": "rock",
  "ballad": "pop", "death doom": "metal", "spoken word": "exp", "electro industrial": "elec", "instrumental": null, "worldbeat": "world", "psychobilly": "punk", "contemporary": null,
  "playback singing": "world", "neofolk": "folk", "freestyle": "elec", "electropunk": "punk", "khayal": "class", "electronicore": "metal", "jam band": "rock", "aor": "rock",
  "irish traditional": "folk", "anison": "pop", "traditional irish": "folk", "post industrial": "exp", "dark cabaret": "pop", "thumri": "class", "contemporary worship": "pop",
  "popular": "pop", "mod revival": "rock", "urban": "soul", "egyptian": "world", "queercore": "punk", "cowpunk": "punk", "deathrock": "rock", "persian traditional": "world", "jam": "rock",
  "urbano": "latin", "microhouse": "elec", "digicore": "hip", "broadway": "class", "deathgrind": "metal", "shibuya kei": "pop", "hawaiian": "world", "blackgaze": "metal", "thrashcore": "punk",
  "descarga": "latin", "mugham": "world", "futurepop": "elec", "jewish": "world", "protest": "folk", "grungegaze": "rock", "andean": "latin", "orchestra": "class", "neue deutsche welle": "rock",
  "rabindra sangeet": "world", "post progressive": "rock", "rapcore": "metal", "emocore": "punk", "film and television scores": "class", "symphonic": "class", "musical comedy": "class",
  "tarana": "class", "sass": "punk", "drumstep": "elec", "music hall": "pop", "goregrind": "metal", "middle eastern": "world", "jerk": "hip", "american primitive guitar": "folk",
  "paisley underground": "rock", "glitch hop": "elec", "hiplife": "world", "ghazals": "world", "film scores": "class", "sludge": "metal", "stoner": "metal", "doom": "metal", "nwobhm": "metal",
  "new wave of british heavy metal": "metal", "heavy": "metal", "thrash": "metal", "power": "metal", "hardcore": "punk", "post hardcore": "punk", "melodic hardcore": "punk", "screamo": "punk",
  "avant prog": "rock", "rio": "rock", "zeuhl": "rock", "canterbury scene": "rock", "progressive": "rock",
};
// head nouns (last word or two of a compound tag)
const HEAD = [
  [/(?:^| )(?:metal|metalcore|deathcore|grindcore|djent|mathcore|nintendocore|crust)$/, "metal"],
  [/(?:^| )(?:hip hop|rap|trap|drill|grime)$/, "hip"],
  [/(?:^| )(?:punk|hardcore|emo|screamo|oi!?|crust punk|riot grrrl|powerviolence)$/, "punk"],
  [/(?:^| )(?:rock|rock and roll|grunge|garage|surf|shoegaze|britpop|psychedelia|new wave|wave|beat|prog)$/, "rock"],
  [/(?:^| )(?:jazz|bop|swing|fusion)$/, "jazz"],
  [/(?:^| )(?:soul|r&b|funk|disco|gospel)$/, "soul"],
  [/(?:^| )(?:house|techno|trance|ambient|step|bass|edm|electronica|electronic|electro|breaks|breakbeat|garage|dance|hardstyle|wave|core)$/, "elec"],
  [/(?:^| )(?:blues)$/, "blues"],
  [/(?:^| )(?:folk|country|bluegrass|americana)$/, "folk"],
  [/(?:^| )(?:classical|opera|symphony|score|soundtrack|choral|chamber)$/, "class"],
  [/(?:^| )(?:reggae|ska|dancehall|dub|calypso)$/, "reggae"],
  [/(?:^| )(?:pop)$/, "pop"],
];
const PREFIX = [[/^latin /, "latin"], [/^(?:afro|african) /, "world"], [/^(?:brazilian|mexican|cuban|colombian|puerto rican|argentine|dominican) /, "latin"], [/^experimental /, null]];
const memo = new Map();
export function familyOf(t) {
  const c = canon(t); if (memo.has(c)) return memo.get(c);
  let k = c in EXACT ? EXACT[c] : undefined; if (k === null) { memo.set(c, -1); return -1; }
  if (k === undefined) for (const [re, f] of PREFIX) if (re.test(c) && f) { k = f; break; }
  if (k === undefined) for (const [re, f] of HEAD) if (re.test(c)) { k = f; break; }
  if (k === undefined) { // single-keyword fallbacks anywhere in the tag
    if (/\bmetal\b/.test(c)) k = "metal"; else if (/\bpunk\b/.test(c)) k = "punk"; else if (/\bhip hop\b|\brap\b/.test(c)) k = "hip";
    else if (/\bjazz\b/.test(c)) k = "jazz"; else if (/\brock\b/.test(c)) k = "rock"; else if (/\bfolk\b|\bcountry\b/.test(c)) k = "folk";
    else if (/\bclassical\b|\bopera\b/.test(c)) k = "class"; else if (/\bsoul\b|\bfunk\b/.test(c)) k = "soul"; else if (/\breggae\b/.test(c)) k = "reggae";
    else if (/\bhouse\b|\btechno\b|\belectronic\b|\bambient\b/.test(c)) k = "elec"; else if (/\bpop\b/.test(c)) k = "pop"; else if (/\bblues\b/.test(c)) k = "blues";
    else if (/\bexperimental\b|\bavant\b|\bnoise\b/.test(c)) k = "exp";
  }
  const r = k == null ? -1 : F[k]; memo.set(c, r); return r;
}
// Primary family of an artist: infobox genres are listed most-defining first, so earlier tags weigh more.
export function primaryFamily(tags) {
  const w = new Array(FAMILIES.length).fill(0);
  tags.forEach((t, k) => { const f = familyOf(t); if (f >= 0) w[f] += 1 / (k + 1); });
  let best = -1, bw = 0; w.forEach((x, f) => { if (x > bw) { bw = x; best = f; } });
  return best;
}
