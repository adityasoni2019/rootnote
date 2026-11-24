// Influence claims from other-language Wikipedias (French, Italian, ...), with the SAME rules as the English pipeline:
// an explicit influence (or teacher) statement, in a sentence that carries a <ref> citation, linking to a page that is
// a musician (music infobox on that wiki, or a musician already known to the English crawl via Wikidata QID).
// The sentence is stored verbatim in its own language, with a link to the exact section and the cited source.
//
// usage: node scripts/xwiki.mjs <lang> [list|fetch|extract|all]      (default all; every step is resumable/cached)
//   list     find musician pages that mention influence/teaching words (CirrusSearch, several queries)
//   fetch    download their wikitext (+ Wikidata QID, English title) into data/cache/xwiki/<lang>/ (gzipped)
//   extract  claims -> resolve linked pages (QID, musician check, English title) -> data/cache/xwiki-<lang>.json
// build.mjs merges data/cache/xwiki-*.json: artists are matched by Wikidata QID, so Édith Piaf on fr and en is one node.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { removeTemplates, plainWithLinks } from "./extract.mjs";
const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
const UA = "RootnoteResearch/0.2 (https://rootnote-music.netlify.app; https://github.com/adityasoni2019/rootnote) node-fetch";
const W = "[\\p{L}\\p{N}'’-]+"; // a word, accents included

export const LANGS = {
  fr: {
    name: "French", outlet: "Wikipédia (français)",
    infobox: ["Infobox Musique (artiste)", "Infobox Musique classique (personnalité)"], tplNs: "Modèle", // NOT "Infobox Artiste": that one is for painters
    search: ['"influencé par"', '"influencée par"', '"influencés par"', '"inspiré par"', '"ses influences"', '"leurs influences"', '"comme influence"', '"comme influences"', '"a influencé"', '"ont influencé"', '"élève de"', '"disciple de"', '"étudie avec"', '"auprès de"', '"s\'inspire"', '"ses idoles"', '"grandi en écoutant"', '"cours avec"'],
    skipSection: /^(références|notes|notes et références|liens externes|voir aussi|discographie|bibliographie|membres|composition du groupe|filmographie|annexes|articles connexes|distinctions|récompenses|tournées)/i,
    cn: /^(?:référence nécessaire|refnec|réf\.? nécessaire|référence souhaitée|refsou|quand|qui|lesquels|lequel|source secondaire souhaitée|non neutre|interprétation personnelle|travail inédit|pas clair|douteux)$/i,
    keepTpl: /^(?:lang|langue|citation|nobr|nobr\s*|guil|«|japonais|unité|nombre|s-|-s-|sp|souverain|nom|pc|abréviation|lien|ill)$/i,
    word: /influenc|inspir|élève|disciple|étudi|cours|formé|idole|admir|fan|écoutant|modèle|s'inspire/i,
    TRIG: [
      { re: /\b(?:influencé|influencée|influencés|influencées|inspiré|inspirée|inspirés|inspirées)\s+(?:[\p{L}'’-]+\s+){0,2}?par\b/giu, dir: "fwd", passive: true },
      { re: /\b(?:ses|leurs|sa|leur)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:influences|inspirations|idoles|modèles|références musicales)\b/giu, dir: "fwd" },
      { re: /\bparmi\s+(?:ses|leurs)\s+(?:[\p{L}'’-]+\s+)?(?:influences|inspirations|idoles|modèles)\b/giu, dir: "fwd" },
      { re: /\b(?:influences|inspirations)\s+(?:principales\s+|majeures\s+|musicales\s+|revendiquées\s+)?(?:sont|incluent|comprennent|vont|figurent|citées)\b/giu, dir: "fwd" },
      { re: /\b(?:cite|citent|citait|citaient|cité|citée|cités|revendique|revendiquent|reconnaît|reconnaissent|mentionne|mentionnent|nomme|nomment|considère|considèrent)\b/giu, dir: "cite" },
      { re: /\bs['’](?:inspire|inspirent|inspirait|inspiraient|inspira|inspirèrent|est\s+inspiré|est\s+inspirée|sont\s+inspirés|inspirant)\s+(?:notamment\s+|beaucoup\s+|largement\s+)?(?:de|du|des|d['’])/giu, dir: "fwd" },
      { re: /\b(?:admirateur|admiratrice|admirateurs|grand\s+fan|fan|fans)\s+(?:inconditionnel\w*\s+|absolu\w*\s+)?(?:de|du|des|d['’])/giu, dir: "fwd" },
      { re: /\b(?:a|ont|avoir|avait)\s+grandi\s+en\s+écoutant\b|\bgrandit\s+en\s+écoutant\b/giu, dir: "fwd" },
      // teachers
      { re: /\b(?:élève|disciple)\s+(?:de|du|des|d['’])/giu, dir: "fwd", teach: true },
      { re: /\b(?:étudie|étudié|étudia|étudient|étudièrent|étudiant|étudier)\s+(?:[\p{L}'’-]+\s+){0,4}?(?:avec|auprès\s+(?:de|du|des|d['’])|sous\s+la\s+direction\s+(?:de|du|d['’]))/giu, dir: "fwd", teach: true },
      { re: /\b(?:prend|prit|pris|prenant|suit|suivit|suivi|reçoit|reçut|reçu)\s+(?:des\s+|ses\s+premiers\s+|les\s+)?(?:cours|leçons|enseignements|conseils)\s+(?:[\p{L}'’-]+\s+){0,3}?(?:avec|auprès\s+(?:de|du|des|d['’])|de|du|d['’]|chez)/giu, dir: "fwd", teach: true },
      { re: /\b(?:formé|formée|formés)\s+par\b/giu, dir: "fwd", passive: true, teach: true },
      // reverse: the links that follow were influenced by / taught by the subject
      { re: /\b(?:a|ont|avait|avaient|aurait|auraient)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:influencé|inspiré)\b/giu, dir: "rev" },
      { re: /\b(?:son|sa|leur)\s+influence\s+(?:[\p{L}'’-]+\s+){0,2}?sur\b/giu, dir: "rev" },
      { re: /\b(?:cité|citée|cités|citées|revendiqué|revendiquée|revendiqués)\s+comme\s+(?:une\s+|l['’]une\s+des\s+)?(?:influence|influences|inspiration|référence)\s+(?:[\p{L}'’-]+\s+){0,2}?par\b/giu, dir: "rev" },
      { re: /\b(?:parmi\s+ses\s+élèves|ses\s+élèves\s+(?:[\p{L}'’-]+\s+)?(?:figurent|comptent|sont|incluent)|a\s+eu\s+(?:pour|comme)\s+élèves?)\b/giu, dir: "rev", teach: true },
    ],
    citeTail: /\bcomme\s+(?:une\s+|l['’]une\s+(?:de\s+ses|des)\s+|ses\s+|leurs\s+|sa\s+|leur\s+|principales?\s+|une\s+de\s+ses\s+)?(?:[\p{L}-]+\s+)?(?:influences?|inspirations?|modèles?|références?|idoles?|maîtres?)\b|\bparmi\s+(?:ses|leurs)\s+influences/iu,
    compare: /\b(?:compar[ée]\w*|rappelle\w*|évoque\w*|à la manière d|dans la lignée d|dans la veine d|proche d|similaire\w*|ressembl\w*|à l['’]image d)/iu,
    negate: /\b(?:ne|n['’])\s+[^.]{0,30}\b(?:pas|jamais|guère|plus)\b|\bplutôt que\b|\bcontrairement\b|\bsans\b|\bnon\b/iu,
    breakers: /[;:]|\s[–—]\s|\.\s|\b(?:mais|tandis|alors que|cependant|toutefois|puis|ensuite|avant de|après avoir)\b|\bet\s+(?:est|a|sont|ont|se|s['’]|il|elle|ils|devient|commence|sort|fonde|rejoint)\b/iu,
    newClause: /,\s+(?:il|elle|ils|elles|le groupe|la chanteuse|le chanteur|lui|celui-ci|celle-ci)\s+[\p{L}]+/iu,
    works: /\b(?:album|albums|chanson|chansons|titre|titres|morceau|morceaux|film|films|clip|clips|pochette|nom|tournée|livre|disque|disques|single|singles|EP|spectacle|opéra|roman|œuvre|oeuvre|paroles|texte|textes|projet|concept|pseudonyme|pièce|ballet|série|émission|logo|comédie musicale|mixtape|mixtapes|maxi|45 tours|compilation)\b/iu,
    events: /^\s*(?:la|le|l['’]|les|sa|son|ses)?\s*(?:mort|décès|disparition|suicide|assassinat|séparation|divorce|naissance|guerre|attentat|accident|maladie|rupture|relation|mariage|amour|vie|enfance|voyage|expérience|histoire|rencontre)\b/iu,
    relatives: /\b(?:père|mère|fils|fille|frère|sœur|soeur|oncle|tante|épouse|mari|femme|grand-père|grand-mère|cousin|cousine|petit-fils|descendant|descendants|ancêtre|élève|élèves|disciple|disciples|fondateur)\s+(?:de|du|des|d['’])|\b(?:qui|dont|lequel|laquelle|lesquels)\b/iu,
    appositive: /,\s+(?:un|une|le|la|l['’]|lui-même|elle-même)\s*(?:[\p{L}'’-]+\s+){0,2}$/iu,
    teachBetween: /\b(?:joue|joué|jouait|rejoint|rejoignit|fonde|fondé|forme|formé|enregistre|enregistré|tourne|rencontre|rencontré|épouse|épousé|comparé|cité|influencé|inspiré|membre|membres|conservatoire|école|académie|disques?|enregistrements?|radio|télévision)\b/iu,
    selfWords: /^\s*(?:du|de|d['’])?\s*(?:groupe|la formation|la chanteuse|le chanteur|lui|elle|eux|celui-ci|celle-ci)\b/iu,
  },
  it: {
    name: "Italian", outlet: "Wikipedia (italiano)",
    infobox: ["Artista musicale", "Musicista"], tplNs: "Template",
    search: ['"influenzato da"', '"influenzata da"', '"influenzati da"', '"ispirato da"', '"ispirandosi"', '"si ispira"', '"le sue influenze"', '"tra le influenze"', '"come influenza"', '"come influenze"', '"ha influenzato"', '"hanno influenzato"', '"allievo di"', '"allieva di"', '"studiò con"', '"sotto la guida di"', '"punto di riferimento"', '"cresciuto ascoltando"'],
    skipSection: /^(note|collegamenti esterni|voci correlate|discografia|bibliografia|formazione|filmografia|altri progetti|premi|riconoscimenti|tournée|videografia)/i,
    cn: /^(?:senza fonte|citazione necessaria|cn|fonte|chiarire|dubbio|non chiaro|neutralità|f|senza fonti|ricerca originale|fonti assenti)$/i,
    keepTpl: /^(?:lang|lingua|nowrap|citazione|ill|tt|sic|small)$/i,
    word: /influenz|ispir|allievo|allieva|discepol|studi|lezion|guida|idol|ammir|fan\b|ascoltando|modell|riferimento/i,
    TRIG: [
      { re: /\b(?:influenzat[oaie]|ispirat[oaie])\s+(?:[\p{L}'’-]+\s+){0,2}?(?:da|dal|dalla|dai|dagli|dalle|dallo|dall['’])/giu, dir: "fwd", passive: true },
      { re: /\b(?:le\s+sue|le\s+loro|sue|loro|i\s+suoi|i\s+loro)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:influenze|ispirazioni|idoli|modelli|ispiratori|punti di riferimento)\b/giu, dir: "fwd" },
      { re: /\btra\s+(?:le|i)\s+(?:sue|suoi|loro)\s+(?:[\p{L}'’-]+\s+)?(?:influenze|ispirazioni|idoli|modelli|ispiratori|fonti\s+di\s+ispirazione)\b/giu, dir: "fwd" },
      { re: /\b(?:influenze|ispirazioni)\s+(?:principali\s+|musicali\s+|dichiarate\s+)?(?:sono|includono|comprendono|vanno|spaziano|citate|annoverano)\b/giu, dir: "fwd" },
      { re: /\b(?:cita|citano|citava|citavano|citato|citata|citati|indica|indicano|indicato|riconosce|riconoscono|considera|considerano|annovera|annoverano|dichiara|dichiarano)\b/giu, dir: "cite" },
      { re: /\b(?:si\s+(?:ispira|ispirano|ispirò|ispirarono|ispirava|ispiravano|è\s+ispirato|è\s+ispirata|sono\s+ispirati)|ispirandosi)\s+(?:molto\s+|soprattutto\s+|principalmente\s+)?(?:a|al|alla|ai|agli|alle|allo|all['’])/giu, dir: "fwd" },
      { re: /\b(?:grande\s+fan|fan|ammiratore|ammiratrice|ammiratori|estimatore)\s+(?:[\p{L}'’-]+\s+)?(?:di|del|della|dei|degli|delle|dello|dell['’])/giu, dir: "fwd" },
      { re: /\b(?:è\s+|sono\s+)?cresciut[oaie]\s+ascoltando\b/giu, dir: "fwd" },
      // teachers
      { re: /\b(?:allievo|allieva|discepolo|discepola)\s+(?:prediletto\s+|prediletta\s+)?(?:di|del|della|dei|dello|dell['’])/giu, dir: "fwd", teach: true },
      { re: /\b(?:studi(?:ò|a|ato|ava|are|ando|arono))\s+(?:[\p{L}'’-]+\s+){0,4}?(?:con|sotto\s+la\s+guida\s+(?:di|del|della|dello|dell['’]))/giu, dir: "fwd", teach: true },
      { re: /\bsotto\s+la\s+(?:guida|direzione)\s+(?:di|del|della|dello|dell['’])/giu, dir: "fwd", teach: true },
      { re: /\b(?:prese|prende|prendendo|ricevette|riceve|seguì|segue)\s+(?:le\s+)?(?:prime\s+)?lezioni\s+(?:[\p{L}'’-]+\s+){0,3}?(?:da|con|di|del|della|dal|dalla)/giu, dir: "fwd", teach: true },
      // reverse
      { re: /\b(?:ha|hanno|aveva|avevano|avrebbe|avrebbero)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:influenzato|ispirato)\b/giu, dir: "rev" },
      { re: /\b(?:la\s+sua|la\s+loro)\s+influenza\s+(?:[\p{L}'’-]+\s+){0,2}?(?:su|sul|sulla|sui|sugli)\b/giu, dir: "rev" },
      { re: /\bcitat[oaie]\s+come\s+(?:un['’]?\s*)?(?:influenza|ispirazione|modello)\s+(?:[\p{L}'’-]+\s+){0,2}?da\b/giu, dir: "rev" },
      { re: /\b(?:tra\s+i\s+(?:suoi|loro)\s+allievi|(?:i\s+)?suoi\s+allievi\s+(?:[\p{L}'’-]+\s+)?(?:furono|sono|includono|annoverano|figurano))\b/giu, dir: "rev", teach: true },
    ],
    citeTail: /\bcome\s+(?:una\s+|le\s+sue\s+|sue\s+|loro\s+|principali\s+|propri\s+|proprie\s+|uno\s+dei\s+(?:suoi\s+)?|una\s+delle\s+(?:sue\s+)?)?(?:[\p{L}-]+\s+)?(?:influenz[ae]|ispirazion[ei]|modell[oi]|punt[oi]\s+di\s+riferimento|ispirator[ei]|idol[oi]|maestr[oi])\b|\btra\s+le\s+(?:sue|loro)\s+influenze/iu,
    compare: /\b(?:paragonat\w*|paragon\w*|ricorda\w*|alla maniera di|nella scia di|simil\w*|somigli\w*|accostat\w*|richiam\w*)/iu,
    negate: /\bnon\b|\bpiuttosto che\b|\bpiù che\b|\ba differenza\b|\bsenza\b|\bné\b/iu,
    breakers: /[;:]|\s[–—]\s|\.\s|\b(?:ma|mentre|tuttavia|però|poi|quindi|invece|prima di|dopo aver)\b|\be\s+(?:è|ha|sono|hanno|si|diventa|inizia|pubblica|fonda|entra)\b/iu,
    newClause: /,\s+(?:egli|lui|lei|essi|il gruppo|la band|il cantante|la cantante)\s+[\p{L}]+/iu,
    works: /\b(?:album|canzone|canzoni|brano|brani|titolo|film|video|videoclip|copertina|nome|tour|libro|disco|dischi|singolo|singoli|EP|spettacolo|opera|romanzo|testo|testi|progetto|pseudonimo|serie|programma|logo|musical|commedia musicale|mixtape|compilation|raccolta)\b/iu,
    events: /^\s*(?:la|il|lo|l['’]|i|gli|le|sua|suo)?\s*(?:morte|scomparsa|suicidio|omicidio|separazione|divorzio|nascita|guerra|attentato|incidente|malattia|relazione|matrimonio|amore|vita|infanzia|viaggio|esperienza|storia|rapporto|incontro)\b/iu,
    relatives: /\b(?:padre|madre|figlio|figlia|fratello|sorella|zio|zia|moglie|marito|nonno|nonna|cugino|cugina|nipote|discendente|discendenti|antenato|allievo|allieva|allievi|discepolo|fondatore)\s+(?:di|del|della|dei|dello|dell['’])|\b(?:che|cui|il quale|la quale|i quali)\b/iu,
    appositive: /,\s+(?:un|uno|una|un['’]|il|lo|la|l['’]|egli stesso|lui stesso|lei stessa)\s*(?:[\p{L}'’-]+\s+){0,2}$/iu,
    teachBetween: /\b(?:suon\w+|entr\w+|fond\w+|form\w+|incis\w+|registr\w+|conobbe|conosce|spos\w+|paragon\w+|citat\w+|influenz\w+|ispir\w+|membro|membri|conservatorio|scuola|accademia|dischi|disco|registrazioni|radio|televisione)\b/iu,
    selfWords: /^\s*(?:del|della|dei|di)?\s*(?:gruppo|band|cantante|lui|lei|loro|duo)\b/iu,
  },
  es: {
    name: "Spanish", outlet: "Wikipedia (español)",
    infobox: ["Ficha de artista musical", "Ficha de grupo musical"], tplNs: "Plantilla",
    search: ['"influenciado por"', '"influenciada por"', '"influenciados por"', '"influido por"', '"inspirado por"', '"sus influencias"', '"entre sus influencias"', '"como influencia"', '"como influencias"', '"ha influenciado"', '"han influenciado"', '"alumno de"', '"alumna de"', '"discípulo de"', '"estudió con"', '"se inspira en"', '"creció escuchando"', '"bajo la tutela"'],
    skipSection: /^(referencias|notas|enlaces externos|véase también|discografía|bibliografía|miembros|integrantes|filmografía|premios|giras)/i,
    cn: /^(?:cita requerida|cr|sin referencias|referencias|hechos|dudoso|no neutralidad|fuente primaria|investigación original)$/i,
    keepTpl: /^(?:lang|nowrap|sic|small|ill)$/i,
    word: /influenc|influid|inspir|alumn|discípul|estudi|clases|tutela|ídolo|admir|fan\b|escuchando|referente/i,
    TRIG: [
      { re: /\b(?:influenciad[oa]s?|influid[oa]s?|inspirad[oa]s?)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:por|en)\b/giu, dir: "fwd", passive: true },
      { re: /\b(?:sus)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:influencias|inspiraciones|ídolos|referentes|modelos)\b/giu, dir: "fwd" },
      { re: /\bentre\s+sus\s+(?:[\p{L}'’-]+\s+)?(?:influencias|inspiraciones|ídolos|referentes)\b/giu, dir: "fwd" },
      { re: /\b(?:influencias|inspiraciones)\s+(?:principales\s+|musicales\s+)?(?:son|incluyen|fueron|van|abarcan|citadas)\b/giu, dir: "fwd" },
      { re: /\b(?:cita|citan|citó|citaron|citado|citada|citados|nombra|nombran|reconoce|reconocen|considera|consideran|menciona|mencionan)\b/giu, dir: "cite" },
      { re: /\b(?:se\s+(?:inspira|inspiran|inspiró|inspiraron|inspiraba)|inspirándose)\s+(?:sobre\s+todo\s+|principalmente\s+)?(?:en|por)\b/giu, dir: "fwd" },
      { re: /\b(?:gran\s+fan|fan|admirador|admiradora|admiradores)\s+(?:[\p{L}'’-]+\s+)?(?:de|del)\b/giu, dir: "fwd" },
      { re: /\bcreci(?:ó|eron|endo)\s+escuchando\b/giu, dir: "fwd" },
      { re: /\b(?:alumno|alumna|discípulo|discípula|pupilo|pupila)\s+(?:de|del)\b/giu, dir: "fwd", teach: true },
      { re: /\b(?:estudi(?:ó|a|aba|ar|ando|aron))\s+(?:[\p{L}'’-]+\s+){0,4}?(?:con|bajo\s+la\s+(?:tutela|dirección|guía)\s+(?:de|del))\b/giu, dir: "fwd", teach: true },
      { re: /\bbajo\s+la\s+(?:tutela|dirección|guía)\s+(?:de|del)\b/giu, dir: "fwd", teach: true },
      { re: /\b(?:tomó|toma|recibió|recibe)\s+(?:sus\s+primeras\s+|las\s+)?(?:clases|lecciones)\s+(?:[\p{L}'’-]+\s+){0,3}?(?:con|de|del)\b/giu, dir: "fwd", teach: true },
      { re: /\b(?:ha|han|había|habían|habría)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:influenciado|influido|inspirado)\b/giu, dir: "rev" },
      { re: /\b(?:su)\s+influencia\s+(?:[\p{L}'’-]+\s+){0,2}?(?:en|sobre)\b/giu, dir: "rev" },
      { re: /\bcitad[oa]s?\s+como\s+(?:una\s+)?(?:influencia|inspiración|referente)\s+(?:[\p{L}'’-]+\s+){0,2}?por\b/giu, dir: "rev" },
      { re: /\b(?:entre\s+sus\s+alumnos|sus\s+alumnos\s+(?:[\p{L}'’-]+\s+)?(?:fueron|son|incluyen|figuran))\b/giu, dir: "rev", teach: true },
    ],
    citeTail: /\bcomo\s+(?:una\s+|sus\s+|su\s+|principales?\s+|una\s+de\s+sus\s+|uno\s+de\s+sus\s+)?(?:[\p{L}-]+\s+)?(?:influencias?|inspiraci(?:ón|ones)|referentes?|modelos?|ídolos?|maestros?)\b|\bentre\s+sus\s+influencias/iu,
    compare: /\b(?:comparad\w*|compar\w*|recuerda\w*|a la manera de|en la línea de|similar\w*|parecid\w*|se asemeja\w*|evoca\w*)/iu,
    negate: /\bno\b|\bmás que\b|\ben lugar de\b|\ba diferencia\b|\bsin\b|\bni\b/iu,
    breakers: /[;:]|\s[–—]\s|\.\s|\b(?:pero|mientras|sin embargo|aunque|luego|después|antes de)\b|\by\s+(?:es|ha|fue|son|han|se|comienza|publica|funda)\b/iu,
    newClause: /,\s+(?:él|ella|ellos|ellas|el grupo|la banda|el cantante|la cantante)\s+[\p{L}]+/iu,
    works: /\b(?:álbum|álbumes|canción|canciones|tema|temas|título|película|video|vídeo|videoclip|portada|nombre|gira|libro|disco|discos|sencillo|sencillos|EP|espectáculo|ópera|novela|letra|letras|proyecto|seudónimo|serie|programa|logo|musical|obra|mixtape|recopilatorio)\b/iu,
    events: /^\s*(?:la|el|los|las|su|sus)?\s*(?:muerte|fallecimiento|suicidio|asesinato|separación|divorcio|nacimiento|guerra|atentado|accidente|enfermedad|relación|matrimonio|amor|vida|infancia|viaje|experiencia|historia|encuentro)\b/iu,
    relatives: /\b(?:padre|madre|hijo|hija|hermano|hermana|tío|tía|esposa|esposo|marido|mujer|abuelo|abuela|primo|prima|nieto|descendiente|descendientes|antepasado|alumno|alumna|alumnos|discípulo|fundador)\s+(?:de|del)\b|\b(?:que|quien|quienes|cuyo|cuya|el cual|la cual)\b/iu,
    appositive: /,\s+(?:un|una|el|la|él mismo|ella misma)\s*(?:[\p{L}'’-]+\s+){0,2}$/iu,
    teachBetween: /\b(?:toc\w+|ingres\w+|fund\w+|form\w+|grab\w+|conoci\w+|cas\w+|compar\w+|citad\w+|influenc\w+|inspir\w+|miembro|miembros|conservatorio|escuela|academia|discos|grabaciones|radio|televisión)\b/iu,
    selfWords: /^\s*(?:del|de la|de)?\s*(?:grupo|banda|cantante|él|ella|ellos|dúo)\b/iu,
  },
  pt: {
    name: "Portuguese", outlet: "Wikipédia (português)",
    infobox: ["Info/Música/artista", "Info/Banda", "Info/Música/Artista"], tplNs: "Predefinição",
    search: ['"influenciado por"', '"influenciada por"', '"influenciados por"', '"inspirado por"', '"inspirado em"', '"suas influências"', '"entre suas influências"', '"como influência"', '"como influências"', '"influenciou"', '"influenciaram"', '"aluno de"', '"aluna de"', '"discípulo de"', '"estudou com"', '"se inspira em"', '"cresceu ouvindo"', '"fã de"'],
    skipSection: /^(referências|notas|ligações externas|links externos|ver também|discografia|bibliografia|integrantes|membros|filmografia|prêmios|prémios|turnês|digressões)/i,
    cn: /^(?:carece de fontes|cf|sem fontes|fontes|dubious|duvidoso|parcial|pesquisa inédita|carece de fontes\/bloco)$/i,
    keepTpl: /^(?:lang|nowrap|sic|small|ill|lknb)$/i,
    word: /influenc|inspir|alun|discípul|estud|aulas|ídolo|admir|fã\b|ouvindo|referência/i,
    TRIG: [
      { re: /\b(?:influenciad[oa]s?|inspirad[oa]s?)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:por|pel[oa]s?|em|no|na|nos|nas)\b/giu, dir: "fwd", passive: true },
      { re: /\b(?:suas|seus)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:influências|inspirações|ídolos|referências)\b/giu, dir: "fwd" },
      { re: /\bentre\s+(?:as\s+|os\s+)?(?:suas|seus)\s+(?:[\p{L}'’-]+\s+)?(?:influências|inspirações|ídolos|referências)\b/giu, dir: "fwd" },
      { re: /\b(?:influências|inspirações)\s+(?:principais\s+|musicais\s+)?(?:são|incluem|foram|vão|abrangem|citadas)\b/giu, dir: "fwd" },
      { re: /\b(?:cita|citam|citou|citaram|citado|citada|citados|nomeia|reconhece|reconhecem|considera|consideram|menciona|mencionam)\b/giu, dir: "cite" },
      { re: /\b(?:se\s+(?:inspira|inspiram|inspirou|inspiraram|inspirava)|inspirando-se|inspirou-se|inspira-se)\s+(?:sobretudo\s+|principalmente\s+)?(?:em|no|na|nos|nas)\b/giu, dir: "fwd" },
      { re: /\b(?:grande\s+fã|fã|fãs|admirador|admiradora|admiradores)\s+(?:[\p{L}'’-]+\s+)?(?:de|do|da|dos|das)\b/giu, dir: "fwd" },
      { re: /\bcresce(?:u|ram|ndo)\s+ouvindo\b/giu, dir: "fwd" },
      { re: /\b(?:aluno|aluna|discípulo|discípula|pupilo|pupila)\s+(?:de|do|da)\b/giu, dir: "fwd", teach: true },
      { re: /\b(?:estud(?:ou|a|ava|ar|ando|aram))\s+(?:[\p{L}'’-]+\s+){0,4}?(?:com|sob\s+a\s+(?:orientação|tutela|direção)\s+(?:de|do|da))\b/giu, dir: "fwd", teach: true },
      { re: /\bsob\s+a\s+(?:orientação|tutela|direção)\s+(?:de|do|da)\b/giu, dir: "fwd", teach: true },
      { re: /\b(?:teve|tomou|recebeu)\s+(?:as\s+primeiras\s+|suas\s+primeiras\s+)?aulas\s+(?:[\p{L}'’-]+\s+){0,3}?(?:com|de|do|da)\b/giu, dir: "fwd", teach: true },
      { re: /\b(?:influenciou|influenciaram|inspirou|inspiraram|(?:tem|têm|teria|havia)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:influenciado|inspirado))\b/giu, dir: "rev" },
      { re: /\b(?:sua)\s+influência\s+(?:[\p{L}'’-]+\s+){0,2}?(?:sobre|em|no|na|nos|nas)\b/giu, dir: "rev" },
      { re: /\bcitad[oa]s?\s+como\s+(?:uma\s+)?(?:influência|inspiração|referência)\s+(?:[\p{L}'’-]+\s+){0,2}?(?:por|pel[oa]s?)\b/giu, dir: "rev" },
      { re: /\b(?:entre\s+(?:os\s+)?seus\s+alunos|seus\s+alunos\s+(?:[\p{L}'’-]+\s+)?(?:foram|são|incluem|figuram))\b/giu, dir: "rev", teach: true },
    ],
    citeTail: /\bcomo\s+(?:uma\s+|suas\s+|sua\s+|seus\s+|principais?\s+|uma\s+das\s+suas\s+|um\s+de\s+seus\s+)?(?:[\p{L}-]+\s+)?(?:influências?|inspiraç(?:ão|ões)|referências?|modelos?|ídolos?|mestres?)\b|\bentre\s+(?:as\s+)?suas\s+influências/iu,
    compare: /\b(?:comparad\w*|compar\w*|lembra\w*|à maneira de|na linha de|semelhante\w*|parecid\w*|assemelha\w*|evoca\w*)/iu,
    negate: /\bnão\b|\bmais do que\b|\bem vez de\b|\bao contrário\b|\bsem\b|\bnem\b/iu,
    breakers: /[;:]|\s[–—]\s|\.\s|\b(?:mas|enquanto|porém|contudo|entretanto|depois|antes de)\b|\be\s+(?:é|foi|tem|são|se|começa|lança|funda)\b/iu,
    newClause: /,\s+(?:ele|ela|eles|elas|o grupo|a banda|o cantor|a cantora)\s+[\p{L}]+/iu,
    works: /\b(?:álbum|álbuns|canção|canções|faixa|faixas|título|filme|vídeo|videoclipe|capa|nome|turnê|digressão|livro|disco|discos|single|singles|EP|espetáculo|ópera|romance|letra|letras|projeto|pseudônimo|série|programa|logo|musical|peça|novela|mixtape|coletânea)\b/iu,
    events: /^\s*(?:a|o|os|as|sua|seu)?\s*(?:morte|falecimento|suicídio|assassinato|separação|divórcio|nascimento|guerra|atentado|acidente|doença|relação|relacionamento|casamento|amor|vida|infância|viagem|experiência|história|encontro)\b/iu,
    relatives: /\b(?:pai|mãe|filho|filha|irmão|irmã|tio|tia|esposa|esposo|marido|mulher|avô|avó|primo|prima|neto|descendente|descendentes|antepassado|aluno|aluna|alunos|discípulo|fundador)\s+(?:de|do|da)\b|\b(?:que|quem|cujo|cuja|o qual|a qual)\b/iu,
    appositive: /,\s+(?:um|uma|o|a|ele próprio|ela própria)\s*(?:[\p{L}'’-]+\s+){0,2}$/iu,
    teachBetween: /\b(?:toc\w+|ingress\w+|fund\w+|form\w+|grav\w+|conhec\w+|cas\w+|compar\w+|citad\w+|influenc\w+|inspir\w+|membro|membros|conservatório|escola|academia|discos|gravações|rádio|televisão)\b/iu,
    selfWords: /^\s*(?:do|da|de)?\s*(?:grupo|banda|cantor|cantora|ele|ela|eles|duo|dupla)\b/iu,
  },
};

const lang = process.argv[2], step = process.argv[3] || "all";
const C = LANGS[lang];
if (!C) { console.error("usage: node scripts/xwiki.mjs <" + Object.keys(LANGS).join("|") + "> [list|fetch|extract|all]"); process.exit(1); }
const API = `https://${lang}.wikipedia.org/w/api.php`;
const DIR = path.join(ROOT, "data/cache/xwiki", lang); fs.mkdirSync(DIR, { recursive: true });
const LIST = path.join(DIR, "_titles.json"), OUT = path.join(ROOT, `data/cache/xwiki-${lang}.json`), RES = path.join(DIR, "_resolved.json");
const sleep = ms => new Promise(r => setTimeout(r, ms));
let last = 0;
async function api(params, post = false) {
  const body = new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params });
  for (let i = 0; i < 30; i++) {
    const wait = Math.max(0, last + 450 - Date.now()); if (wait) await sleep(wait); last = Date.now();
    try {
      const r = post ? await fetch(API, { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded" }, body })
                     : await fetch(API + "?" + body, { headers: { "User-Agent": UA } });
      if (r.ok) { const j = await r.json(); if (j.error?.code === "maxlag") { await sleep(5000); continue; } if (j.error) throw new Error(j.error.info); return j; }
      await sleep(Math.max(+(r.headers.get("retry-after") || 0) * 1000, r.status === 429 ? 60000 : 3000 * (i + 1)));
    } catch (e) { if (/Search request is longer|invalid/i.test(e.message)) throw e; await sleep(3000 * (i + 1)); }
  }
  throw new Error("API failed");
}
const fileOf = t => path.join(DIR, t.replace(/[\/\\:*?"<>|]/g, "_").slice(0, 160) + ".json.gz");
const readPage = t => { const f = fileOf(t); return fs.existsSync(f) ? JSON.parse(zlib.gunzipSync(fs.readFileSync(f))) : null; };

// ---------- 1. list
async function list() {
  const have = new Set(fs.existsSync(LIST) ? JSON.parse(fs.readFileSync(LIST, "utf8")) : []);
  for (const tpl of C.infobox) for (const kw of C.search) {
    let off = 0, n0 = have.size;
    while (off < 10000) {
      const j = await api({ action: "query", list: "search", srsearch: `hastemplate:"${tpl}" ${kw}`, srnamespace: "0", srlimit: "500", sroffset: String(off), srprop: "", srinfo: "totalhits" });
      for (const r of j.query.search) have.add(r.title);
      if (!j.continue) break; off = j.continue.sroffset;
    }
    console.log(`${lang} list: ${tpl} ${kw} -> +${have.size - n0} (total ${have.size})`);
    fs.writeFileSync(LIST, JSON.stringify([...have]));
  }
  return [...have];
}
// ---------- 2. fetch
async function fetchAll(titles) {
  const todo = titles.filter(t => !fs.existsSync(fileOf(t)));
  console.log(`${lang} fetch: ${todo.length} of ${titles.length} pages to download`);
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const j = await api({ action: "query", prop: "revisions|pageprops|langlinks", rvprop: "content", rvslots: "main", ppprop: "wikibase_item|disambiguation", lllang: "en", lllimit: "max", titles: batch.join("|"), redirects: "1" }, true);
    const norm = {}; for (const x of [...(j.query.normalized || []), ...(j.query.redirects || [])]) norm[x.from] = x.to;
    const byT = {}; for (const p of j.query.pages || []) byT[p.title] = p;
    for (const t of batch) {
      let tt = t; for (let k = 0; k < 3 && norm[tt]; k++) tt = norm[tt];
      const p = byT[tt]; const rec = p && !p.missing && p.revisions ? { title: p.title, qid: p.pageprops?.wikibase_item || null, en: p.langlinks?.[0]?.title || null, disambig: p.pageprops && "disambiguation" in p.pageprops, wikitext: p.revisions[0].slots.main.content } : { title: t, missing: true };
      fs.writeFileSync(fileOf(t), zlib.gzipSync(JSON.stringify(rec)));
    }
    if ((i / 50) % 20 === 0) console.log(`  ${Math.min(i + 50, todo.length)}/${todo.length}`);
  }
}

// ---------- 3. extract
function stripComments(t) { return t.replace(/<!--[\s\S]*?-->/g, ""); }
function cite(refText) {
  const t = refText.replace(/\n/g, " ");
  const get = k => { const m = t.match(new RegExp("\\|\\s*(?:" + k + ")\\s*=\\s*([^|}]*)", "i")); return m ? m[1].trim() : null; };
  const clean = v => v && v.replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/''+/g, "").replace(/\[https?:[^\s\]]+\s?([^\]]*)\]/g, "$1").replace(/\{\{[^{}]*\}\}/g, "").trim() || null;
  const url = get("url|lire en ligne|URL|url originale") || (t.match(/\[(https?:\/\/[^\s\]]+)/) || [])[1] || (t.match(/(https?:\/\/[^\s|}<\]]+)/) || [])[1] || null;
  const author = clean(get("author1|author|auteur1|auteur|autore|autore1")) || [clean(get("prénom1|prénom|first|nome")), clean(get("nom1|nom|last|cognome"))].filter(Boolean).join(" ") || null;
  return { url, title: clean(get("title|titre|titolo")), outlet: clean(get("website|work|newspaper|magazine|publisher|site|périodique|journal|éditeur|sito|pubblicazione|editore|rivista|giornale|opera|agenzia")),
    date: clean(get("date|year|data|année|anno")), author: author || null, archiveUrl: get("archive-url|archiveurl|archive url|urlarchivio|archivio") || null,
    raw: url ? null : shortCite(t).slice(0, 200) };
}
// short-form citations ({{harvsp|Besse|2012|p=59-61}}, {{sfn|...}}, {{Ouvrage|...}} without a URL) rendered as readable text
function shortCite(t) {
  const txt = t.replace(/\{\{\s*([^{}|]+)\|([^{}]*)\}\}/g, (m, name, body) => {
    const parts = body.split("|").map(x => x.trim()).filter(Boolean), pos = parts.filter(x => !/=/.test(x));
    const kv = Object.fromEntries(parts.filter(x => /=/.test(x)).map(x => [x.split("=")[0].trim().toLowerCase(), x.slice(x.indexOf("=") + 1).trim()]));
    const who = kv["auteur1"] || kv["auteur"] || kv["autore"] || kv["author"] || kv["nom1"] || kv["nom"] || kv["cognome"] || pos[0] || "";
    const title = kv["titre"] || kv["titolo"] || kv["title"] || kv["título"] || "";
    const year = kv["année"] || kv["anno"] || kv["year"] || kv["date"] || pos.find(x => /^\d{4}$/.test(x)) || "";
    const page = kv["p"] || kv["page"] || kv["pages"] || kv["passage"] || kv["pp"] || "";
    return [who, title, year, page && "p. " + page].filter(Boolean).join(", ");
  }).replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/''+/g, "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim().replace(/^[.,;\s]+|[,;\s]+$/g, "");
  return txt.replace(/[^\p{L}\p{N}]/gu, "").length >= 3 ? txt : "";
}
function sentences(wt) {
  wt = stripComments(wt);
  const defs = {}; wt.replace(/<ref([^>\/]*)>([\s\S]*?)<\/ref>/gi, (m, a, body) => { const n = (a.match(/name\s*=\s*"?([^"\/>]+?)"?\s*(?:$|group)/i) || a.match(/name\s*=\s*"?([^"\/>]+)"?/i) || [])[1]; if (n) defs[n.trim()] = body; return m; });
  const refs = [];
  let t = wt.replace(/<ref([^>\/]*)>([\s\S]*?)<\/ref>/gi, (m, a, body) => { refs.push(body); return `⟦${refs.length - 1}⟧`; })
    .replace(/<ref\s+([^>]*?)\/>/gi, (m, a) => { const n = (a.match(/name\s*=\s*"?([^"\/>]+)"?/i) || [])[1]?.trim(); refs.push(defs[n] || ""); return `⟦${refs.length - 1}⟧`; });
  // {{sfn|...}} / {{Harvsp|...}} short citations count as references
  t = t.replace(/\{\{\s*(?:sfn|sfnp|harvsp|harvnb|harv|référence harvard|cita\s+libro\s+breve)\s*\|([^{}]*)\}\}/gi, (m, b) => { refs.push(b.replace(/\|/g, ", ")); return `⟦${refs.length - 1}⟧`; });
  t = t.replace(/\[\[(?:File|Image|Fichier|Immagine|Image|Catégorie|Categoria|Category):[^\[\]]*(?:\[\[[^\]]*\]\][^\[\]]*)*\]\]/gi, "");
  // citation-needed templates mark the text they sit in; the marker survives template removal
  t = t.replace(/\{\{\s*([^{}|]+?)\s*(\|[^{}]*)?\}\}/g, (m, name, rest) => C.cn.test(name.trim()) ? "⟪CN⟫" + (rest ? rest.split("|").filter(x => !/=/.test(x)).join(" ") : "") : m);
  // keep the display text of a few inline templates, drop the rest
  let prev; do { prev = t; t = t.replace(/\{\{([^{}]*)\}\}/g, (m, inner) => { const parts = inner.split("|"), name = parts[0].trim(); if (C.keepTpl.test(name)) { const pos = parts.slice(1).filter(x => !/^\s*[\p{L}\d_ -]+\s*=/u.test(x)); return pos.length ? pos[pos.length - 1] : ""; } return ""; }); } while (t !== prev);
  t = t.replace(/<\/?(?:small|span|div|sup|sub|i|b|em|strong|blockquote|poem|center|br)[^>]*>/gi, " ").replace(/<gallery[\s\S]*?<\/gallery>/gi, "");
  const out = []; let section = "";
  for (const para of t.split(/\n+/)) {
    const h = para.match(/^(=+)\s*(.*?)\s*\1\s*$/); if (h) { section = h[2].replace(/''+/g, ""); continue; }
    if (!para.trim() || /^[\s{|!:;]/.test(para)) continue;
    if (C.skipSection.test(section)) continue;
    const body = para.replace(/^[*#]+\s*/, "");
    const parts = body.split(/(?<=[.!?…]["»”’']?(?:⟦\d+⟧|⟪CN⟫)*)\s+(?=[«"“(\[\p{Lu}0-9])/u);
    parts.forEach((s, k) => out.push({ raw: s, section, rest: parts.slice(k + 1).join(" ") }));
  }
  return { sents: out, refs };
}
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export function candidates(page) {
  const { sents, refs } = sentences(page.wikitext);
  const subj = page.title.replace(/\s*\(.*\)$/, ""), sur = subj.split(" ").pop();
  const subjRe = new RegExp("(?<![\\p{L}])(?:" + esc(subj) + "|" + esc(sur) + ")(?![\\p{L}])", "iu");
  const out = [];
  for (const s of sents) {
    if (!C.word.test(s.raw)) continue;
    const { plain, links } = plainWithLinks(s.raw.replace(/⟪CN⟫/g, ""));
    if (!links.length || plain.length < 25 || plain.length > 900) continue;
    if (s.raw.includes("⟪CN⟫")) continue;
    let own = [...s.raw.matchAll(/⟦(\d+)⟧/g)].map(x => +x[1]), inferred = false;
    if (!own.length) { const nx = [...s.rest.matchAll(/⟦(\d+)⟧/g)][0]; if (nx) { own = [+nx[1]]; inferred = true; } }
    const cites = own.map(k => cite(refs[k] || "")).filter(c => c.url || c.title || c.raw);
    if (!cites.length) continue; // policy: the claim must carry a reference
    const hits = [];
    for (const tr of C.TRIG) { tr.re.lastIndex = 0; let m; while ((m = tr.re.exec(plain))) hits.push({ at: m.index, end: m.index + m[0].length, ...tr, txt: m[0] }); }
    if (!hits.length) continue;
    hits.sort((a, b) => a.at - b.at || b.end - a.end);
    for (let k = hits.length - 1; k >= 0; k--) if (hits.some((o, m) => m !== k && o.at <= hits[k].at && o.end >= hits[k].end && (o.end - o.at) > (hits[k].end - hits[k].at))) hits.splice(k, 1);
    const tailOK = C.citeTail.test(plain);
    for (const l of links) {
      if (!l.target || /^[a-z]{2,3}:|^(?:wikt|w|commons|s|d):/i.test(l.target)) continue;
      const before = hits.filter(h => h.end <= l.at + 1); if (!before.length) continue;
      const h = before[before.length - 1], between = plain.slice(h.end, l.at), preTrig = plain.slice(Math.max(0, h.at - 60), h.at);
      if (between.length > 130) continue;
      if (C.breakers.test(between) || C.newClause.test(between) || C.compare.test(between) || C.negate.test(between) || C.negate.test(preTrig.slice(-30))) continue;
      if (C.compare.test(plain.slice(Math.max(0, h.at - 40), h.end))) continue;
      let dir = h.dir;
      if (h.dir === "cite") { // "cite [[X]] comme influence": the tail must come after the link, the subject must be the one citing
        const after = plain.slice(l.at + l.label.length, l.at + l.label.length + 90);
        if (!tailOK || !C.citeTail.test(after) || C.citeTail.test(between)) continue;
        dir = "fwd";
      }
      if (subjRe.test(between)) continue;
      if (dir === "fwd" && C.selfWords.test(between.slice(0, 22))) continue;
      if (dir === "fwd" && h.passive && /^\s*(?:la|le|les|l['’]|il|lo|gli|el|los|las|o|a|os|as|del|della|dello|dal|dalla|dallo|do|da|pela|pelo)\s+\p{Ll}[\p{L}-]*(?:\s+\p{Ll}[\p{L}-]*)?\s*,/u.test(between)) continue; // "influencés par la compositrice, notamment X": the object is a noun (often the subject), X are others // "fan du groupe / del gruppo, parmi lesquels X": the object is the subject itself, X are the fans
      if (dir === "rev" && /(?:\b(?:qui|que|che|cui|dont|lesquels|i quali|le quali)\s+(?:[\p{L}'’-]+\s+){0,2})$/iu.test(preTrig)) continue; // "des artistes qui ont influencé son style, dont X": X influenced the subject; ambiguous, drop // the subject in the gap: a different clause or a reversed construction; drop, don't guess
      if (h.passive || dir === "rev") { if (C.works.test(between)) continue; if (C.events.test(between)) continue; } // "a inspiré des chansons comme…", "ispirato dal singolo…": works, not artists
      if (h.passive && /\b(?:un|une|una|uno)\s+(?:gruppo|band|groupe|formation|collettivo|collectif)\b/iu.test(preTrig.slice(-70))) continue; // "…, un gruppo punk di Göteborg, influenzato da X": describes another band
      if (h.passive) { const near = preTrig.slice(-40).split(/[;:]|\.\s/).pop(); if (C.works.test(near)) continue; } // "the tour (inspired by…)": the thing right before the trigger is a work
      if (h.teach) {
        if (/[\p{Lu}][\p{L}.'’-]+\s*,\s*$/u.test(preTrig)) continue; // "con Edgar Valcárcel, alumno de [[Messiaen]]": the phrase describes the previous name
        if (C.relatives.test(between) || C.teachBetween.test(between) || C.appositive.test(preTrig)) continue;
        if (dir === "fwd" && /\b(?:père|mère|frère|sœur|fils|fille|épouse|mari|padre|madre|fratello|sorella|figlio|figlia|moglie|marito|qui|che)\b/iu.test(preTrig.split(/[.;]\s/).pop())) continue;
      } else if (C.appositive.test(preTrig)) continue;
      else if (dir === "fwd" && /\b(?:père|mère|frère|sœur|soeur|épouse|mari|padre|madre|fratello|sorella|moglie|marito|hermano|hermana|esposa|esposo|pai|mãe|irmão|irmã|marido)\b[^,.;]{0,40}$/iu.test(preTrig)) continue; // "(son père est un chanteur admirateur de X)": someone else's taste
      out.push({ target: l.target, label: l.label, dir, why: h.txt.trim(), sentence: plain, section: s.section, refs: cites, refInferred: inferred, ...(h.teach ? { rel: "teacher" } : {}) });
    }
  }
  return out;
}
function infoboxMeta(wt) {
  const m = new RegExp("\\{\\{\\s*(?:" + C.infobox.map(esc).join("|") + ")\\s*\\n?([\\s\\S]*?)\\n\\}\\}", "i").exec(stripComments(wt)); if (!m) return {};
  const f = k => { const r = new RegExp("\\|\\s*(?:" + k + ")\\s*=\\s*([^\\n]*)", "i").exec(m[1]); return r ? r[1].replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, "").replace(/\[\[(?:[^\]|]*\|)?([^\]]*)\]\]/g, "$1").replace(/\{\{[^{}]*\}\}/g, "").replace(/<[^>]+>/g, " ").trim() : ""; };
  const yrs = (f("années actives|anno inizio attività|anni di attività|période d'activité") .match(/\b(1[6-9]\d\d|20\d\d)\b/g) || []).map(Number);
  const grp = /groupe|gruppo|band|ensemble|orchestre|orchestra|duo|trio/i.test(f("charte|tipo artista|tipo") + " " + f("gruppo"));
  return { kind: grp ? "group" : "person", activeFrom: yrs.length ? Math.min(...yrs) : null, genres: f("genre|genere").split(/,|<br|\n/).map(x => x.trim()).filter(x => x && x.length < 40).slice(0, 4), origin: f("pays d'origine|origine|nazione|luogo d'origine").slice(0, 60) || null };
}
async function resolve(targets, cache) {
  const todo = [...new Set(targets)].filter(t => !(t in cache));
  console.log(`${lang} resolve: ${todo.length} linked pages to check`);
  const tpls = C.infobox.map(x => C.tplNs + ":" + x).join("|");
  for (let i = 0; i < todo.length; i += 50) {
    const batch = todo.slice(i, i + 50);
    const j = await api({ action: "query", prop: "pageprops|templates|langlinks", ppprop: "wikibase_item|disambiguation", tltemplates: tpls, tllimit: "max", lllang: "en", lllimit: "max", titles: batch.join("|"), redirects: "1" }, true);
    const norm = {}; for (const x of [...(j.query.normalized || []), ...(j.query.redirects || [])]) norm[x.from] = x.to;
    const byT = {}; for (const p of j.query.pages || []) byT[p.title] = p;
    for (const t of batch) {
      let tt = t; for (let k = 0; k < 3 && norm[tt]; k++) tt = norm[tt];
      const p = byT[tt];
      cache[t] = p && !p.missing ? { title: p.title, qid: p.pageprops?.wikibase_item || null, music: !!(p.templates || []).length, disambig: !!p.pageprops && "disambiguation" in p.pageprops, en: p.langlinks?.[0]?.title || null } : null;
    }
    if ((i / 50) % 40 === 0) { console.log(`  ${Math.min(i + 50, todo.length)}/${todo.length}`); fs.writeFileSync(RES, JSON.stringify(cache)); }
  }
  fs.writeFileSync(RES, JSON.stringify(cache));
}
async function extract(titles) {
  // musicians the English crawl already knows (by QID) also count as valid targets
  const knownQ = new Set(JSON.parse(fs.readFileSync(path.join(ROOT, "data/artists.json"), "utf8")).filter(a => a.wikiTitle && !/^[a-z]{2,3}:/.test(a.wikiTitle)).map(a => a.ids?.wikidata).filter(Boolean));
  const pages = {}, raw = [];
  const MUSIC_TPL = new RegExp("\\{\\{\\s*(?:" + C.infobox.map(x => esc(x).replace(/ /g, "[ _]")).join("|") + ")\\s*[|}\\n]", "i");
  for (const t of titles) { const p = readPage(t); if (!p || p.missing || p.disambig || !p.qid || !MUSIC_TPL.test(p.wikitext)) continue; pages[p.title] = p; for (const c of candidates(p)) raw.push({ ...c, page: p.title }); }
  console.log(`${lang} extract: ${Object.keys(pages).length} pages, ${raw.length} raw candidates`);
  const cache = fs.existsSync(RES) ? JSON.parse(fs.readFileSync(RES, "utf8")) : {};
  await resolve(raw.map(c => c.target), cache);
  const artists = {}, claims = [];
  const addArtist = (q, title, en, meta) => { const a = (artists[q] ||= { qid: q, title, en: en || null, label: title.replace(/\s*\(.*\)$/, "") }); if (meta) Object.assign(a, meta); };
  for (const c of raw) {
    const r = cache[c.target], p = pages[c.page];
    if (!r || !r.qid || r.disambig || r.qid === p.qid) continue;
    if (!r.music && !knownQ.has(r.qid)) continue; // the link must be a musician
    addArtist(p.qid, p.title, p.en, infoboxMeta(p.wikitext)); addArtist(r.qid, r.title, r.en);
    const [from, to] = c.dir === "fwd" ? [r.qid, p.qid] : [p.qid, r.qid];
    claims.push({ from, to, lang, page: c.page, section: c.section, sentence: c.sentence, refs: c.refs, refInferred: c.refInferred, why: c.why, ...(c.rel ? { rel: c.rel } : {}) });
  }
  fs.writeFileSync(OUT, JSON.stringify({ lang, outlet: C.outlet, built: new Date().toISOString(), artists, claims }));
  const pairs = new Set(claims.map(c => c.from + ">" + c.to)), newQ = Object.keys(artists).filter(q => !knownQ.has(q));
  console.log({ lang, claims: claims.length, edges: pairs.size, teacher: claims.filter(c => c.rel).length, artists: Object.keys(artists).length, notInEnglishCrawl: newQ.length });
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) {
  const titles = step === "list" || step === "all" ? await list() : JSON.parse(fs.readFileSync(LIST, "utf8"));
  if (step === "fetch" || step === "all") await fetchAll(titles);
  if (step === "extract" || step === "all") await extract(titles);
}
