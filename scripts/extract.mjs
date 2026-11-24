// Parse Wikipedia wikitext into (a) artist metadata and (b) influence-claim candidates.
// Every candidate keeps the verbatim sentence (plain text) and the reference(s) attached to it.

const MUSIC_DESC = /\b(band|musician|singer|songwriter|rapper|composer|producer|dj|disc jockey|group|duo|trio|quartet|guitarist|pianist|drummer|bassist|vocalist|record producer|hip[- ]hop|electronic music|musical|orchestra|ensemble|conductor|saxophonist|trumpeter|keyboardist|violinist|crooner|chanteuse|music artist|multi-instrumentalist)\b/i;
const NOT_ARTIST_DESC = /\b(album|song|single|record label|genre|film|television|novel|book|magazine|festival|venue|city|town|instrument|music genre|style of music|soundtrack album|EP by|studio album|compilation)\b/i;

export function stripComments(t) { return t.replace(/<!--[\s\S]*?-->/g, ""); }

export function removeTemplates(s, keep) {
  // innermost-first removal; keep text of a few inline templates
  let prev;
  do {
    prev = s;
    s = s.replace(/\{\{([^{}]*)\}\}/g, (m, inner) => {
      const parts = inner.split("|"), name = parts[0].trim().toLowerCase();
      if (keep && /^(nowrap|lang|lang-[a-z]+|transl|small|nobr|not a typo|sic|ill|interlanguage link)$/.test(name)) return parts[parts.length - 1].replace(/^[a-z0-9-]+=/i, "");
      if (keep && name === "'") return "'";
      return "";
    });
  } while (s !== prev);
  return s;
}

function citeFields(refText) {
  const t = refText.replace(/\n/g, " ");
  const get = k => { const m = t.match(new RegExp("\\|\\s*(?:" + k + ")\\s*=\\s*([^|}]*)", "i")); return m ? m[1].trim() : null; };
  const clean = v => v && v.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/''+/g, "").replace(/\[https?:[^\s\]]+\s?([^\]]*)\]/g, "$1").trim() || null;
  let url = get("url") || (t.match(/\[(https?:\/\/[^\s\]]+)/) || [])[1] || (t.match(/(https?:\/\/[^\s|}<]+)/) || [])[1] || null;
  const author = clean(get("author1|author")) || [clean(get("first1|first")), clean(get("last1|last"))].filter(Boolean).join(" ") || null;
  return {
    url, title: clean(get("title")), outlet: clean(get("website|work|newspaper|magazine|journal|publisher|via|agency|network|station|program")),
    date: clean(get("date|year|publication-date")), author: author || null, archiveUrl: get("archive-url|archiveurl"),
    kind: (t.match(/\{\{\s*cite\s+([a-z ]+)/i) || [])[1]?.trim().toLowerCase() || (url ? "web" : "other"),
    quote: clean(get("quote")), raw: url ? null : (clean(removeTemplates(t, true)) || "").slice(0, 200)
  };
}

export function infobox(wt) {
  const m = wt.match(/\{\{\s*Infobox\s+([^\n|]+)/i);
  if (!m) return null;
  // extract the full balanced template
  let i = m.index, d = 0, j = i;
  for (; j < wt.length - 1; j++) { if (wt[j] === "{" && wt[j + 1] === "{") { d++; j++; } else if (wt[j] === "}" && wt[j + 1] === "}") { d--; j++; if (!d) break; } }
  const body = wt.slice(i, j + 1);
  const field = k => { const r = body.match(new RegExp("\\n\\s*\\|\\s*" + k + "\\s*=([\\s\\S]*?)(?=\\n\\s*\\|\\s*[a-z_ ]+\\s*=|\\n\\}\\}|$)", "i")); return r ? r[1] : null; };
  return { type: m[1].trim().toLowerCase(), field };
}

// short descriptions of concept/work pages that the music-word test lets through ("Musical ornament", "Musical by Rodgers and Hammerstein")
export const conceptDesc = sd => /^(?:musical|music)\b|^(?:a |the )?(?:form|technique|composition|style|term|genre|type|practice|method|class|brand|way|linear succession|particular combination|spontaneous|changes in)\b|\b(?:musical|music) (?:form|composition|work|technique|term|instrument|instruments|ornament|symbol|tuning|structure|style|trend|tradition|traditions|rhythms|idea|part|adaptation|melody|play)\b|^\d{4} musical\b/i.test(sd)
  && !/\b(band|group|duo|trio|quartet|artist|singer|musician|rapper|composer|producer|orchestra|act|project|collective|performer|family|ensemble|collaboration|DJ|songwriter)\b/i.test(sd);
export function artistMeta(page) {
  const wt = stripComments(page.wikitext);
  const sd = (wt.match(/\{\{\s*short description\s*\|([^}]*)\}\}/i) || [])[1]?.trim() || "";
  const ib = infobox(wt);
  const ibType = ib?.type || "";
  const generic = /^(?:.*\b(?:group|duo|trio|quartet|ensemble|orchestra)\b.*)$/i.test(sd) && !/\b(band|musician|singer|songwriter|rapper|composer|producer|dj|vocal|music|musical|pop|rock|hip[- ]hop|jazz|folk|punk|metal|electronic|soul|r&b|country|indie)\b/i.test(sd);
  let isArtist = /musical artist|band|musician|singer/.test(ibType) || (MUSIC_DESC.test(sd) && !NOT_ARTIST_DESC.test(sd) && !generic);
  if (/\b(genres?|form of|style of|movement|scene|technique|techniques|methods?|controversy|type of|subgenre|tradition|era|period|concept|term|nightlife|personalities|collective of artists)\b/i.test(sd) && !/\b(band|singer|musician|rapper|duo|composer|producer|songwriter)\b/i.test(sd)) isArtist = false;
  if (/album|song|single|film|television|genre|music genre|record label|company|festival|instrument/.test(ibType)) isArtist = false;
  if (/\b(television|film|theatre|theater|stage|talent|tv)\s+(producer|executive|presenter|host)\b|\b(record|music)\s+(executive|presenter|host)\b|\bcomedian|\bactor\b|\bactress\b|\bpolitician|\bjournalist|\bwriter\b|\bcritic\b/i.test(sd) && !/\b(singer|musician|rapper|band|songwriter|composer|guitarist|drummer|dj)\b/i.test(sd)) isArtist = false;
  if (page.disambig || /^(list of|lists of)/i.test(page.title)) isArtist = false;
  if (conceptDesc(sd)) isArtist = false;
  if (/\(album\)|\(song\)|\(film\)|\(EP\)|\(soundtrack\)/i.test(page.title)) isArtist = false;
  if (/genre|style of music|record label|album|song/i.test(sd) && !/(band|singer|musician|rapper|group|duo|composer|producer)/i.test(sd)) isArtist = false;
  const plain = v => v ? removeTemplates(v.replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, ""), true).replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/<br\s*\/?>/gi, ", ").replace(/<[^>]+>/g, "").replace(/''+/g, "").replace(/\s+/g, " ").replace(/^[\s,*]+|[\s,*]+$/g, "").trim() : "";
  let genres = [];
  const gf = (ib?.field("genre") || "").replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "");
  if (gf) genres = [...gf.matchAll(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g)].map(x => x[1].trim()).filter(g => g && g.length < 40).slice(0, 4);
  const ya = plain(ib?.field("years_active") || "");
  const born = ib?.field("birth_date") || ib?.field("born") || "";
  const yrs = (ya.match(/\b(1[6-9]\d\d|20\d\d)\b/g) || []).map(Number);
  const by = (born.match(/\b(1[6-9]\d\d|20\d\d)\b/) || [])[1];
  const bg = (ib?.field("background") || "").toLowerCase();
  let kind = /group_or_band|band|ensemble|orchestra/.test(bg) || /\b(band|group|duo|trio|quartet|ensemble|orchestra)\b/i.test(sd) ? "group" : "person";
  const origin = plain(ib?.field("origin") || ib?.field("birth_place") || "").replace(/\s*,\s*/g, ", ").slice(0, 60);
  return { isArtist, shortDesc: sd, kind, origin: origin || null, activeFrom: yrs.length ? Math.min(...yrs) : (by ? +by + 18 : null), born: by ? +by : null, genres };
}

// --- influence sentences ---
const TRIG = [
  // forward: links that follow are the subject's influences
  { re: /\b(?:influenced|inspired|informed|shaped)\s+(?:heavily\s+|greatly\s+|largely\s+|strongly\s+|partly\s+|primarily\s+|mainly\s+|deeply\s+)?by\b/gi, dir: "fwd", passive: true },
  { re: /\b(?:his|her|their|its|the band's|the group's|the duo's)\s+(?:main\s+|major\s+|primary\s+|chief\s+|biggest\s+|early\s+|key\s+|stated\s+|musical\s+|own\s+|initial\s+|formative\s+|greatest\s+|principal\s+|other\s+|earliest\s+|biggest\s+|strongest\s+)*(?:influences|inspirations|idols|heroes)\b/gi, dir: "fwd" },
  { re: /\b(?:influences|inspirations)\s+(?:include|included|including|are|were|ranged|range|such as|like|from|consist|span|spanning|cited)\b/gi, dir: "fwd" },
  { re: /\b(?:cited|cites|citing|named|names|listed|lists|credited|credits|acknowledged|acknowledges|mentioned|mentions|identified|identifies|singled out|pointed to|points to|referred to|includes|included|include|considers|considered|regards|regarded|counts|counted)\b/gi, dir: "cite" },
  { re: /\bamong\s+(?:his|her|their|its)\s+(?:\w+\s+)?(?:influences|inspirations|favou?rites)\b/gi, dir: "fwd" },
  { re: /\b(?:favou?rite|favou?rites)\s+(?:band|bands|singer|singers|artist|artists|musician|musicians|group|groups|songwriter|songwriters|composer|composers|rapper|rappers|act|acts|records|albums)\b/gi, dir: "fwd" },
  { re: /\bgrew up (?:listening to|on|idoli[sz]ing|hearing|admiring)\b/gi, dir: "fwd" },
  { re: /\b(?:idoli[sz]ed|idoli[sz]es|admired|admires|revered|reveres|worshipped|was a (?:big |huge |great )?fan of|(?:^|,\s*|\b(?:initially|originally|always|long|also|first|once|early)\s+)an? (?:big |huge |great |avid |devoted )?fan of|were (?:big |huge |great )?fans of|is a (?:big |huge |great )?fan of|are (?:big |huge |great )?fans of)\b/gi, dir: "fwd" },
  { re: /\b(?:influence|influences|inspiration)\s+of\b/gi, dir: "fwd" },
  { re: /\b(?:drew|draws|drawing|drawn)\s+(?:heavily\s+|inspiration\s+|influence\s+)?(?:from|on)\b/gi, dir: "fwd" },
  { re: /\b(?:indebted to|owes? a (?:great |huge )?debt to|paid homage to|pays homage to|paying homage to|modell?ed (?:himself|herself|themselves|their sound|his sound|her sound)? ?(?:on|after))\b/gi, dir: "fwd" },
  // teachers and mentors (the user counts teacher -> student as lineage/influence)
  { re: /\b(?:studied|studies|studying|trained|training)\s+(?:\w+\s+){0,4}?(?:under|with)\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:a|an|the)?\s*(?:student|pupil|protégée?|protege|apprentice|disciple)\s+of\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:mentored|tutored|taught|coached|trained|discovered and mentored)\s+by\b/gi, dir: "fwd", passive: true, teach: true },
  { re: /\bunder\s+the\s+(?:tutelage|guidance|mentorship|instruction|wing)\s+of\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:took|taking|received|had)\s+(?:\w+\s+){0,3}?lessons\s+(?:from|with)\b/gi, dir: "fwd", teach: true },
  { re: /\bapprenticed\s+(?:himself\s+|herself\s+)?(?:to|with|under)\b/gi, dir: "fwd", teach: true },
  // Indian / Pakistani classical, Sufi and ghazal lineages (guru–shishya, ustad–shagird): user request 2026-11-24
  { re: /\b(?:learnt|learned|learning|learns|learn)\s+(?:\w+\s+){0,5}?from\b(?!\s+(?:watching|listening|hearing|copying|imitating|playing|studying|reading|records|recordings|albums|the radio|radio)\b)(?!\s+(?:his|her|their|the|a|an|this|that|these|those|its|my|our)\s+(?:mistakes|experience|records|recordings|albums|radio|films?|movies|books|scratch|listening))/gi, dir: "fwd", teach: true },
  { re: /\b(?:received|receiving|got|getting|took|taking|had|began|started|continued|underwent)\s+(?:\w+\s+){0,4}?(?:training|tutelage|taleem|talim|instruction|grounding|lessons|education)\s+(?:\w+\s+){0,3}?(?:from|under)\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:training|taleem|talim)\s+(?:\w+\s+){0,3}?(?:was\s+)?(?:from|under)\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:shagird|shishya|disciple|ganda[\s-]?bandh(?:an)?)\s+(?:of|with|to|under)\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:became|become|becoming|was|is)\s+(?:a\s+|the\s+)?(?:\w+\s+)?(?:disciple|shagird|shishya|student|pupil)\s+of\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:groomed|nurtured|initiated\s+into)\s+(?:\w+\s+){0,4}?by\b/gi, dir: "fwd", passive: true, teach: true },
  { re: /\b(?:his|her|their)\s+(?:\w+\s+)?(?:guru|gurus|ustad|ustads|guruji)\s+(?:was|is|were|included|include)\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:his|her|their)\s+(?:\w+\s+)?(?:teachers|mentors|instructors)\s+(?:included|include|were|are)\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:his|her|their)\s+(?:\w+\s+)?(?:teacher|mentor|instructor)\s+(?:was|is)\b/gi, dir: "fwd", teach: true },
  { re: /\b(?:his|her|their)\s+(?:\w+\s+)?(?:students|pupils|protégés|proteges|mentees|disciples|shagirds|shishyas)\s+(?:included|include|were|are|have included)\b/gi, dir: "rev", teach: true },
  { re: /\btaught\s+(?!(?:him|her|them|me|us|himself|herself|themselves|myself)\b)(?:\w+\s+){0,3}?to\b/gi, dir: "rev", teach: true },
  { re: /\b(?:taught|mentored|tutored|coached)\s+(?:students\s+(?:such as|including)\s+|(?:many|numerous|several)\s+(?:\w+\s+)?(?:students|musicians|artists)[^.]{0,30}?(?:including|such as)\s+)?(?=[⟪\[A-Z])/g, dir: "rev", teach: true },
  // reverse: links that follow were influenced BY the subject
  { re: /\b(?:has|have|had|would)\s+(?:since\s+|also\s+|later\s+|subsequently\s+|gone on to\s+)?(?:influenced|inspired)\b/gi, dir: "rev" },
  { re: /\b(?:went on to|go on to|continues to|continued to|would)\s+influence\b/gi, dir: "rev" },
  { re: /\binfluenced\s+(?:many|numerous|a number of|several|countless|later|subsequent|a generation|generations|contemporary|modern|other|future|bands|artists|musicians|acts|groups|performers|singers|rappers|producers|such)\b/gi, dir: "rev" },
  { re: /\b(?:cited|named|listed|credited|acknowledged|mentioned|recognized|recognised)\s+as\s+(?:an?\s+|a key\s+|a major\s+|one of the\s+)?(?:\w+\s+)?(?:influence|inspiration)s?(?:\s+(?:or|and)\s+(?:an?\s+)?(?:influence|inspiration)s?)?\s+(?:by|on|for|among)\b/gi, dir: "rev" },
  { re: /\b(?:influence|impact)\s+(?:on|upon)\b/gi, dir: "rev" },
  { re: /\b(?:artists|musicians|bands|acts|groups|singers|performers|rappers|producers)\s+(?:who\s+have\s+|that\s+have\s+)?(?:cited|influenced by|inspired by|citing)\b/gi, dir: "rev", list: true },
  { re: /\b(?:influential|inspirational)\s+(?:on|to|for|among|upon)\b/gi, dir: "rev" },
];
const INF_WORD = /learn[ted]|training|tutelage|taleem|talim|shagird|shishya|ganda|guru|ustad|groomed|initiated into|nurtured|disciples?|influen|inspir|idol|hero|favou?rite|fan of|grew up|admire|revere|homage|indebted|debt to|drew from|draws from|drawn from|modell?ed|studie[ds] (?:\w+ ){0,3}(?:under|with)|studying (?:\w+ ){0,3}(?:under|with)|pupil|student of|disciple|apprentice|protégée?|protege|mentor|tutelage|lessons (?:from|with)|apprenticed|teachers? (?:included|include|were|was)|students (?:included|include)|taught/i;
const CITE_TAIL = /\bas\s+(?:an?\s+|one of (?:his|her|their|the)\s+|his\s+|her\s+|their\s+|the\s+)?(?:(?:main|major|primary|key|big|biggest|early|strong|significant|important|formative|direct|huge|chief|favou?rite|personal|musical|greatest|important|lasting|seminal|initial|primary|principal|enormous|profound|crucial|particular)\s+)*(?:influences?|inspirations?|idols?|heroes|hero|favou?rites?|favou?rite\s+\w+)\b|\bamong\s+(?:his|her|their)\s+(?:\w+\s+)?(?:influences|inspirations|favou?rites)\b|\bfor\s+(?:inspiring|influencing)\b|\bas\s+having\s+(?:a\s+)?(?:great|big|huge|major|strong|profound|significant|lasting)?\s*(?:impact|influence)\b|\bas\s+influential\b/i;

function sentencesOf(wt) {
  wt = stripComments(wt);
  // collect named ref definitions
  const defs = {};
  wt.replace(/<ref([^>\/]*)>([\s\S]*?)<\/ref>/gi, (m, attrs, body) => { const n = (attrs.match(/name\s*=\s*"?([^"\/>]+?)"?\s*(?:$|group)/i) || attrs.match(/name\s*=\s*"?([^"\/>]+)"?/i) || [])[1]; if (n) defs[n.trim()] = body; return m; });
  const refs = [];
  let t = wt.replace(/<ref([^>\/]*)>([\s\S]*?)<\/ref>/gi, (m, a, body) => { refs.push(body); return `⟦${refs.length - 1}⟧`; })
            .replace(/<ref\s+([^>]*?)\/>/gi, (m, a) => { const n = (a.match(/name\s*=\s*"?([^"\/>]+)"?/i) || [])[1]?.trim(); refs.push(defs[n] || ""); return `⟦${refs.length - 1}⟧`; });
  t = t.replace(/\[\[(?:File|Image):[^\[\]]*(?:\[\[[^\]]*\]\][^\[\]]*)*\]\]/gi, "").replace(/\[\[Category:[^\]]*\]\]/gi, "");
  t = t.replace(/\{\{\s*(?:citation needed|cn|fact|according to whom|by whom|who\?|dubious|unreliable source\??|failed verification|better source needed)\s*(?:\|[^{}]*)?\}\}/gi, "⟪CN⟫"); // marker survives template removal
  t = removeTemplates(t, true);
  t = t.replace(/<\/?(?:small|span|div|sup|sub|i|b|em|strong|blockquote|poem|center|br)[^>]*>/gi, " ").replace(/<gallery[\s\S]*?<\/gallery>/gi, "");
  const out = []; let section = "";
  for (const para of t.split(/\n/)) {
    const h = para.match(/^(=+)\s*(.*?)\s*\1\s*$/);
    if (h) { section = h[2].replace(/''+/g, ""); continue; }
    if (!para.trim() || /^[\s{|!:;]/.test(para) || /^\s*\*\s*\[\[/.test(para) && para.length < 80) continue;
    if (/^(references|external links|see also|discography|bibliography|filmography|notes|further reading|sources|band members|members|personnel|tours|awards)/i.test(section)) continue;
    const body = para.replace(/^[*#]+\s*/, "");
    const parts = body.split(/(?<=[.!?]["”’']?(?:⟦\d+⟧|⟪CN⟫)*)\s+(?=["“'(\[A-Z0-9])/u);
    parts.forEach((s, k) => out.push({ raw: s, section, rest: parts.slice(k + 1).join(" ") }));
  }
  return { sents: out, refs };
}

export function plainWithLinks(raw) {
  const links = []; let plain = "";
  let i = 0; const re = /\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, s = raw.replace(/⟦\d+⟧/g, "");
  let m;
  while ((m = re.exec(s))) {
    plain += s.slice(i, m.index); const label = (m[2] ?? m[1]).replace(/''+/g, "");
    links.push({ target: m[1].trim(), label, at: plain.length }); plain += label; i = m.index + m[0].length;
  }
  plain += s.slice(i);
  const clean = plain.replace(/''+/g, "").replace(/\[https?:[^\s\]]+\s?([^\]]*)\]/g, "$1").replace(/\s+/g, " ").trim();
  // positions shift slightly after cleaning quotes; recompute by label search order
  let pos = 0; for (const l of links) { const p = clean.indexOf(l.label, pos); l.at = p < 0 ? pos : p; pos = p < 0 ? pos : p + l.label.length; }
  return { plain: clean, links };
}

/** Returns candidate claims: {target, dir:'fwd'|'rev', sentence, section, refs:[cite], refInferred} */
export function influenceCandidates(page, opts = {}) {
  const { sents, refs } = sentencesOf(page.wikitext);
  const subj = page.title.replace(/\s*\(.*\)$/, ""), subjShort = subj.replace(/^The\s+/i, "");
  const out = [];
  for (const s of sents) {
    if (!INF_WORD.test(s.raw) && !/\bcit(ed|es|ing)\b/i.test(s.raw)) continue;
    const { plain, links } = plainWithLinks(s.raw);
    if (!links.length || plain.length < 25 || plain.length > 900) continue;
    if (!INF_WORD.test(plain) && !CITE_TAIL.test(plain)) continue;
    if (/\bas (?:influential|important|inspirational)\b[^.]{0,80}\bas\b/i.test(plain)) continue; // "as influential on X as Y was on Z" is a comparison
    if (/\binspired by (?:the |his |her |their )?(?:death|passing|loss|murder|suicide|illness|breakup|divorce|birth|life|relationship|romance|marriage|funeral)\b/i.test(plain)) continue;
    // find trigger positions
    const hits = [];
    for (const tr of TRIG) { tr.re.lastIndex = 0; let m; while ((m = tr.re.exec(plain))) if (plain[m.index - 1] !== "-") hits.push({ at: m.index, end: m.index + m[0].length, dir: tr.dir, passive: tr.passive, teach: tr.teach, txt: m[0] }); }
    if (!hits.length) continue;
    hits.sort((a, b) => a.at - b.at || b.end - a.end);
    // a trigger contained inside a longer, more specific trigger is dropped
    for (let k = hits.length - 1; k >= 0; k--) if (hits.some((o, m) => m !== k && o.at <= hits[k].at && o.end >= hits[k].end && (o.end - o.at) > (hits[k].end - hits[k].at))) hits.splice(k, 1);
    // "cite" triggers count only if the cite tail ("as an influence") follows within the sentence
    const tailOK = CITE_TAIL.test(plain);
    let own = [...s.raw.matchAll(/⟦(\d+)⟧/g)].map(x => +x[1]), inferred = false;
    if (!own.length) { const nx = [...s.rest.matchAll(/⟦(\d+)⟧/g)][0]; if (nx) { own = [+nx[1]]; inferred = true; } }
    if (s.raw.includes("⟪CN⟫")) continue; // tagged {{citation needed}} etc.: never borrow a citation for it
    const cites = own.map(k => citeFields(refs[k] || "")).filter(c => c.url || c.title || c.raw);
    if (!cites.length) continue; // policy: the claim must carry a reference
    const selfRef = txt => new RegExp("\\b(" + subjShort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "|the band|the group|the duo|the trio|the singer|the rapper|the musician|the artist|them|him|her|it|his work|her work|their work|their music|his music|her music)\\b", "i").test(txt);
    const mentionsSubj = txt => new RegExp("\\b(" + subjShort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "|the band|the group|the duo|them|him|her)\\b", "i").test(txt);
    for (const l of links) {
      if (!l.target || /^(wikt|w|commons|wiktionary|s):/i.test(l.target)) continue;
      const before = hits.filter(h => h.end <= l.at + 1);
      let dir = null, why = "";
      if (before.length) {
        const h = before[before.length - 1];
        // a link sitting after a later trigger that belongs to a different clause is handled by nearest-trigger rule
        if (h.dir === "cite") {
          if (!tailOK) continue; why = h.txt;
          const between = plain.slice(h.end, l.at), after = plain.slice(l.at + l.label.length);
          // "X cited <subject> as an influence, including <link>"  ->  the tail sits BETWEEN trigger and link: link is the citer (rev)
          // "<subject> cited <link> as an influence"                ->  the tail comes AFTER the link: link is the influence (fwd)
          const tailBetween = CITE_TAIL.test(between) || /\bas\s+(?:an?\s+)?(?:\w+\s+){0,3}(?:influence|inspiration)s?\b/i.test(between) || /\b(?:influences|inspirations)\b/i.test(between);
          if (tailBetween) {
            // the object of "cited" decides: "cited <subject|the band|them> as an influence, including <link>" -> rev;
            // "<subject> cited (numerous bands as) influences, including <link>" -> fwd
            const obj = between.split(/\bas\b|\binfluences?\b|\binspirations?\b/i)[0];
            dir = selfRef(obj) ? "rev" : "fwd";
          } else if (CITE_TAIL.test(after)) dir = "fwd";
          else continue;
        }
        else {
          dir = h.dir; why = h.txt;
          const between = plain.slice(h.end, l.at);
          if (/\bthan\b|\bnot\b|\brather\b|\bunlike\b/i.test(between)) continue;
          if (/[;:]|\s[–—]\s/.test(between)) continue;
          // a new clause in which the subject acts ("…, Celentano started playing in a band with X") ends the trigger's reach
          if (new RegExp(",\\s+(?:" + subjShort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "|" + subjShort.split(" ").pop().replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "|he|she|they|the band|the group)\\s+(?!(?:was|were|is|are|has|had|have|also|and)\\b)[a-z]+(?:ed|s)?\\b", "i").test(between)) continue;
          const between0 = between;
          if (h.teach) {
            const between = between0.replace(/\([^)]*\)/g, " "); // a bracketed aside inside a list ("(who wrote about him)") says nothing about who taught whom
            { const pre = plain.slice(0, h.at); if ((pre.match(/\(/g) || []).length > (pre.match(/\)/g) || []).length) continue; } // inside brackets: "(1905–1955, a pupil of X)" describes someone else
            if (/\b(?:played|joined|performed|recorded|toured|worked|formed|founded|became|went on|moved|met|married|appeared|used|introduced|recommended|referred|brother-in-law|sister-in-law|patterned|modell?ed|compared|cited|influenced|inspired|idoli[sz]ed|admired|carries|carried|tradition|member|members|known|working|married|conservatoire|conservatory|tapes?|records?|recordings?|albums?|videos?|cds?|cassettes?|radio|youtube|television|tv)\b/i.test(between)) continue;
            if (/,\s+(?:a|an|the|himself|herself|itself|themselves)(?:\s+(?:a|an|the))?(?:\s+[\w-]+){0,2}\s*$/i.test(plain.slice(Math.max(0, h.at - 50), h.at))) continue; // "a disciple of P, a senior disciple of [[X]]": the phrase describes P, not the subject
            if (/,\s+(?:the|a|an)\s+[^,]*\b(?:for|of|in|with|at|to)\b/i.test(between)) continue; // "from Jana Jae, the one-time wife of / player for [[X]]": an appositive about someone else
            if (/\b(?:conservato(?:ry|ire)|academy|school|college|university|institute|orchestra|choir|festival|gharana|style|music)\b/i.test(l.label) || /^(?:charanga|gharana)\b/i.test(l.target)) continue; // institutions, schools of style and genres are not teachers
            if (h.dir === "rev" && /\bwho\b/i.test(plain.slice(Math.max(0, h.at - 120), h.at).split(/[.;]\s/).pop())) continue; // "Lou Honig, who also taught [[X]]": a third person did the teaching
            if (/\s(?:and|then)\s/i.test(h.txt)) continue; // "studied violin and worked with X": the phrase spans two verbs // a later clause about something else
            if (/\b(?:classmates?|fellow|alongside|together with|with whom|contemporaries|peers|musicians such as|students such as|such musicians as|songs by|music (?:of|by)|works (?:of|by)|pieces by|methods?|treatise|repertoire)\b/i.test(between)) continue; // classmates, repertoire or methods, not teachers
            if (/\b(?:father|mother|son|daughter|grandson|granddaughter|grandfather|grandmother|descendants?|ancestors?|nephew|niece|brother|sister|wife|husband|uncle|aunt|cousin|disciples?|students?|pupils?|founder|lineage|family)\s+of\b|\b(?:whose|who|which)\b/i.test(between)) continue; // "trained by X, the father of [[Y]]" / "descendants of [[Tansen]]": Y is a relative or ancestor, not the teacher
            if (/^['’]s\b/.test(plain.slice(l.at + l.label.length))) continue; // "taught Cherubini's methods": a possessive is a thing, not a person taught
            const sur = subjShort.split(" ").pop();
            { const sm = h.dir === "fwd" ? new RegExp("(?<!(?!(?:Pandit|Ustad|Smt|Shri|Sri|Begum|Guru|Vidwan|Sir|Dr|Mr|Mrs|Ms|Madame|Maestro)\\b)[A-Z][\\w.'’-]*\\s)\\b(?:" + subjShort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "|" + sur.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")\\b").exec(between) : null;
              if (sm) { if (sm.index <= 24) dir = "rev"; else continue; } } // "who studied with <Subject> were X": X is the student. "a disciple of Roach, <Subject> was compared to X": a new clause, drop
            if (h.dir === "rev" && new RegExp("\\b" + sur.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b").test(plain.slice(h.at, h.at + h.txt.length + 40))) continue; // "who taught <Subject>": the subject is the one taught // "who studied with <Subject> were X": X is the student
            const clause = plain.slice(Math.max(0, h.at - 120), h.at).split(/[.;]\s/).pop();
            if (dir === "fwd" && /\b(?:grand(?:father|mother)|father|mother|brother|sister|uncle|aunt|wife|husband|son|daughter|cousin|parents?|who|married|spouse|partner)\b/i.test(clause)) continue; // someone else (a relative, "who …") took the lessons
          }
          // "the biggest influence on him (as a bassist) is X": the object of "influence on" is the subject, so X influenced the subject
          if (h.dir === "rev" && /\binfluence\s+on\b/i.test(h.txt) && /^\s*(?:him|her|them|me|us|his|their)\b[^.]{0,60}?\b(?:is|was|were|are|has been|have been)\b/i.test(between)) dir = "fwd";
          if (new RegExp("\\b" + subjShort.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "\\b", "i").test(between)) dir = dir === "fwd" ? "rev" : "fwd";
          if (h.passive) { const pre = plain.slice(Math.max(0, h.at - 90), h.at); const clause = pre.split(/[;:]|\.\s/).pop(); if ((opts.album ? /\b(film|video|title|name|cover|artwork|tour|logo|design|book|show|documentary|music video|stage|outfit|costume|image|photo|poster|sleeve|play|musical|novel|series|episode|label|venue|club|festival|game)s?\b/i : /\b(film|video|album|song|single|title|name|cover|artwork|track|record|EP|lyrics|tour|logo|design|book|show|documentary|music video|stage|outfit|costume|image|aesthetic|photo|poster|sleeve|play|musical|novel|series|episode|label|venue|club|festival|game)s?\b/i).test(clause)) continue; } // album pages: "the album was influenced by X" is the point
        }
      } else {
        // link precedes every trigger: "X and Y were influenced by <subject>" / "X cited <subject> as an influence"
        const h = hits[0];
        if (h.teach) continue; // teacher links only from links that follow the teaching phrase
        const tail = plain.slice(h.end);
        if ((h.passive || h.dir === "cite") && mentionsSubj(tail) && !links.some(o => o.at > h.end)) { dir = "rev"; why = "pre:" + h.txt; }
        else if (h.dir === "cite" && tailOK && mentionsSubj(tail)) { dir = "rev"; why = "pre:" + h.txt; }
      }
      if (!dir) continue;
      // skip comparisons
      if (/compar|reminiscent|likened|similar to|sounds? like|in the vein of|evok/i.test(plain) && !INF_WORD.test(plain)) continue;
      const usedHit = before.length ? before[before.length - 1] : hits[0];
      out.push({ target: l.target, label: l.label, dir, why, sentence: plain, section: s.section, refs: cites, refInferred: inferred, ...(usedHit?.teach ? { rel: "teacher" } : {}) });
    }
  }
  return out;
}
