// Regression tests for influence-direction rules. Run: node scripts/test-extract.mjs
// Each case is one sentence on page `page`; `expect` maps a linked title to "fwd" (link influenced page),
// "rev" (page influenced link) or null (must NOT be extracted).
import { influenceCandidates } from "./extract.mjs";
const R = "<ref>{{cite web |url=https://example.org/a |title=T |website=W}}</ref>";
const cases = [
  ["Prince (musician)", "Many artists have cited Prince as an influence and inspiration, including [[Beyoncé]] and [[Justin Timberlake]]." + R, { "Beyoncé": "rev", "Justin Timberlake": "rev" }],
  ["Basement (band)", "Basement have cited numerous bands as influences, including [[the Ataris]] and [[Mineral (band)|Mineral]]." + R, { "the Ataris": "fwd", "Mineral (band)": "fwd" }],
  ["Kyuss", "The band cited influences including [[Black Sabbath]] and [[Cream (band)|Cream]]." + R, { "Black Sabbath": "fwd", "Cream (band)": "fwd" }],
  ["Arctic Monkeys", "He cited [[John Lennon]] and [[Nick Cave]] as major influences lyrically." + R, { "John Lennon": "fwd", "Nick Cave": "fwd" }],
  ["Depeche Mode", "Many major artists have cited the band as an influence, including: [[Arcade Fire]], [[the Killers]]." + R, { "Arcade Fire": "rev", "the Killers": "rev" }],
  ["Rush (band)", "Rush has been cited as an influence or inspiration by artists including [[Alice in Chains]]." + R, { "Alice in Chains": "rev" }],
  ["Deftones", "The phrase refers to bands making music indebted to Deftones, including [[Glare (band)|Glare]]." + R, { "Glare (band)": "rev" }],
  ["Slowdive", "Reynolds wrote that Halstead was more influenced by [[Pink Floyd]] than by the [[Sex Pistols]]." + R, { "Pink Floyd": "fwd", "Sex Pistols": null }],
  ["Beach House", "The film, directed by the band, was inspired by [[Pink Floyd]]'s concert film." + R, { "Pink Floyd": null }],
  ["Orchestral Manoeuvres in the Dark", "The record was largely inspired by the passing of [[Ian Curtis]]." + R, { "Ian Curtis": null }],
  ["Cigarettes After Sex", "The band also includes [[Julee Cruise]] and [[Cocteau Twins]] as influences." + R, { "Julee Cruise": "fwd", "Cocteau Twins": "fwd" }],
  ["Cigarettes After Sex", "A blog compares it to [[Mazzy Star]]." + R, { "Mazzy Star": null }],
  ["SZA", "Many of her contemporaries like [[Summer Walker]] have been influenced by her songwriting; [[Baby Rose]] described her as a light." + R, { "Baby Rose": null }],
  ["Radiohead", "Among Radiohead's earliest influences were [[Queen (band)|Queen]] and [[Bob Dylan]]." + R, { "Queen (band)": "fwd", "Bob Dylan": "fwd" }],
  ["Joy Division", "Joy Division have influenced many bands, including [[U2]] and [[the Cure]]." + R, { "U2": "rev", "the Cure": "rev" }],
  ["Radiohead", "Yorke named [[Neil Young]] as an influence." /* no ref: must be dropped */, { "Neil Young": null }],
  // audit 2026-11-20: "the biggest influence on him ... is X" is X -> subject, not subject -> X
  ["Marko Hietala", "Hietala has stated that the biggest influence on him as a bassist is [[Geezer Butler]] and [[Bob Daisley]]." + R, { "Geezer Butler": "fwd", "Bob Daisley": "fwd" }],
  // audit 2026-11-20: "hip hop-influenced artists such as X" is a description, not the subject influencing X
  ["Lorde", "Lorde was also inspired by hip hop-influenced artists such as [[Jay-Z]] and [[Kanye West]]." + R, { "Jay-Z": "fwd", "Kanye West": "fwd" }],
  // audit 2026-11-20: a sentence tagged {{citation needed}} must not borrow the next sentence's reference
  ["Passenger (singer)", "Phillips and Rosenberg pooled their musical influences (from [[Simon & Garfunkel]] to [[DJ Shadow]]).{{citation needed|date=November 2020}} They started writing songs at home." + R, { "Simon & Garfunkel": null, "DJ Shadow": null }],
  // guru–shishya / ustad–shagird phrasing (user request 2026-11-24: Indian, Sufi and ghazal lineages)
  ["Jagjit Singh", "He learnt music from [[Chaganlal Sharma]] and later from [[Jamal Khan (musician)|Ustad Jamal Khan]]." + R, { "Chaganlal Sharma": "fwd", "Jamal Khan (musician)": "fwd" }],
  ["Mehdi Hassan", "He received his early training in music from his father [[Azim Khan]]." + R, { "Azim Khan": "fwd" }],
  ["Pandit Jasraj", "Jasraj was initiated into vocal music by his father [[Motiram]]." + R, { "Motiram": "fwd" }],
  ["Kishori Amonkar", "She became a disciple of [[Anjanibai Malpekar]]." + R, { "Anjanibai Malpekar": "fwd" }],
  ["Rashid Khan (musician)", "He received his training from his maternal grand-uncle [[Nissar Hussain Khan]]." + R, { "Nissar Hussain Khan": "fwd" }],
  ["Some Singer", "She learnt from her mistakes after touring with [[Lata Mangeshkar]]." + R, { "Lata Mangeshkar": null }],
  ["Some Singer", "He learned the songs from the radio, where [[Mohammed Rafi]] was a regular." + R, { "Mohammed Rafi": null }],
  ["Malika Pukhraj", "Malika Pukhraj received her traditional musical training from Ustad Ali Baksh Kasuri, the father of legendary singers [[Bade Ghulam Ali Khan]] and [[Barkat Ali Khan]]." + R, { "Bade Ghulam Ali Khan": null, "Barkat Ali Khan": null }],
  ["Amjad Ali Khan", "Hafiz Ali Khan received training from the descendants of [[Tansen]], the magical musician." + R, { "Tansen": null }],
  ["Nooran Sisters", "They trained from early childhood under their father, Ustad Gulshan Mir, son of [[Swarn Noora|Swarn Nooran]], a Sufi singer." + R, { "Swarn Noora": null }],
  ["Fareed Ayaz", "Their roots can be traced to one of the earliest disciples of [[Amir Khusrau|Amir Khusro]]." + R, { "Amir Khusrau": null }],
  ["Manna Dey", "Dey began taking music lessons from Krishna Chandra Dey and Ustad [[Dabir Khan]]." + R, { "Dabir Khan": "fwd" }],
  ["Gangubai Hangal", "She also learned from Dattopant Desai, who taught Smt Gangubai Hangal for several years and later passed the baton to [[Sawai Gandharva]]." + R, { "Sawai Gandharva": null }],
  ["Jasraj", "His disciples include [[Sanjeev Abhyankar]] and [[Kala Ramnath]]." + R, { "Sanjeev Abhyankar": "rev", "Kala Ramnath": "rev" }],
  ["Pere Ubu", "Pere Ubu have been cited as an influence by artists such as Joy Division, [[Guided by Voices]], [[R.E.M.]] and [[Superchunk]]." + R, { "Guided by Voices": "rev", "R.E.M.": "rev", "Superchunk": "rev" }],
  ["Lee Konitz", "He received classical training from Lou Honig who also taught [[Johnny Griffin]] and [[Eddie Harris]]." + R, { "Johnny Griffin": null, "Eddie Harris": null }],
  ["Lenny McBrowne", "A disciple of [[Max Roach]], McBrowne was often compared to [[Chico Hamilton]]." + R, { "Max Roach": "fwd", "Chico Hamilton": null }],
  ["Scott Joss", "Joss learned to play fiddle from Jana Jae, the one-time wife and fiddle player for Buck Owens' [[The Buckaroos|Buckaroos]]." + R, { "The Buckaroos": null }],
  ["Jimmy Chamberlin", "His early instruction focused on jazz, under the tutelage of Charlie Adams, known for working with [[Yanni]]." + R, { "Yanni": null }],
  ["Anusheh Anadil", "Anusheh married Seth Blumberg, a disciple of Pandit [[Ravi Shankar]], on 16 December 2016." + R, { "Ravi Shankar": null }],
  ["Gajananrao Joshi", "His other gurus were Vazebuwa of Gwalior gharana and Bhurji Khan from [[Jaipur-Atrauli gharana]]." + R, { "Jaipur-Atrauli gharana": null }],
  ["Some Singer", "She received her early piano training in Yerevan and continued her studies at the [[Moscow Conservatory]]." + R, { "Moscow Conservatory": null }],
  ["Ali Akbar Khan", "His disciples include [[Rajeev Taranath]]." + R, { "Rajeev Taranath": "rev" }],
  ["Rajeev Taranath", "Taranath was a disciple of [[Ali Akbar Khan]]." + R, { "Ali Akbar Khan": "fwd" }],
  ["Nagaraja Rao Havaldar", "He is also a disciple of Panchakshari Swami Mattigatti, a senior disciple of [[Mallikarjun Mansur]], of the Jaipur-Atrauli Gharana." + R, { "Mallikarjun Mansur": null }],
  ["Nagaraja Rao Havaldar", "Havaldar is a disciple of [[Madhava Gudi]], himself a prime disciple of the Kirana scion [[Bhimsen Joshi]]." + R, { "Madhava Gudi": "fwd", "Bhimsen Joshi": null }],
  ["Don Rigsby", "At age 5, Rigsby learned to sing from a 1959 tape of [[Ralph Stanley]] singing." + R, { "Ralph Stanley": null }],
  ["Josef Gingold", "His pupils included [[Joshua Bell]], Arnold Steinhardt (who wrote about Gingold for the Strad), [[Corey Cerovsek]] and [[Gwen Thompson]]." + R, { "Joshua Bell": "rev", "Corey Cerovsek": "rev", "Gwen Thompson": "rev" }],
  ["Some Band", "The band was initiated by guitarist [[Ravi Kumar (guitarist)|Ravi Kumar]] in 1998." + R, { "Ravi Kumar (guitarist)": null }],
  ["Some Singer", "He learned guitar from watching [[Jimi Hendrix]] on television." + R, { "Jimi Hendrix": null }],
  // teachers/mentors count as influences (user decision 2026-11-20)
  ["Philip Glass", "Glass studied composition under [[Nadia Boulanger]] in Paris." + R, { "Nadia Boulanger": "fwd" }],
  ["Quincy Jones", "Jones studied with [[Nadia Boulanger]] and [[Olivier Messiaen]] in Paris." + R, { "Nadia Boulanger": "fwd", "Olivier Messiaen": "fwd" }],
  ["Wynton Marsalis", "As a teenager he was a student of [[Art Blakey]], whose band he later joined." + R, { "Art Blakey": "fwd" }],
  ["Herbie Hancock", "Hancock was mentored by [[Donald Byrd]] early in his career." + R, { "Donald Byrd": "fwd" }],
  ["Nadia Boulanger", "Her students included [[Aaron Copland]], [[Philip Glass]] and [[Quincy Jones]]." + R, { "Aaron Copland": "rev", "Philip Glass": "rev", "Quincy Jones": "rev" }],
  ["Joe Satriani", "Satriani taught guitar to [[Steve Vai]] and [[Kirk Hammett]] in the 1970s and 1980s." + R, { "Steve Vai": "rev", "Kirk Hammett": "rev" }],
  ["Kamasi Washington", "He studied at [[University of California, Los Angeles|UCLA]] alongside [[Thundercat (musician)|Thundercat]]." + R, { "Thundercat (musician)": null }],
  ["Esperanza Spalding", "Her teachers included [[Gary Burton]] at Berklee." + R, { "Gary Burton": "fwd" }],
  ["Ian Munro (pianist)", "His training was with Rodney Hurst and Roy Shepherd (a pupil of [[Alfred Cortot]])." + R, { "Alfred Cortot": null }],
  ["Cal Massey", "Massey studied trumpet under [[Freddie Webster]], and following this played in the big bands of [[Jay McShann]]." + R, { "Freddie Webster": "fwd", "Jay McShann": null }],
  ["Doja Cat", "She taught herself to sing using [[GarageBand]] and admired [[Nicki Minaj]]." + R, { "GarageBand": null }],
  // teacher audit 2026-11-20
  ["Eduard Steuermann", "Among the prominent performers who studied with Steuermann were [[Alfred Brendel]] and [[Jakob Gimpel]]." + R, { "Alfred Brendel": "rev", "Jakob Gimpel": "rev" }],
  ["Kyoji Yamamoto", "Yamamoto received lessons from his classmate Shirō Sano, who taught him guitar chords and songs by [[Led Zeppelin]] and [[Cream (band)|Cream]]." + R, { "Led Zeppelin": null, "Cream (band)": null }],
  ["Wilhelm Mayer (composer)", "He taught [[Luigi Cherubini]]'s methods for counterpoint, and used [[Hector Berlioz]]'s orchestral treatise." + R, { "Luigi Cherubini": null, "Hector Berlioz": null }],
  ["Frederick Fennell", "Fennell also studied conducting with [[Serge Koussevitzky]] at Tanglewood in 1942 (with classmates [[Leonard Bernstein]] and [[Walter Hendl]])." + R, { "Serge Koussevitzky": "fwd", "Leonard Bernstein": null, "Walter Hendl": null }],
  ["Sergei Rachmaninoff", "His paternal grandfather, Arkady, was a musician who had taken lessons from Irish composer [[John Field (composer)|John Field]]." + R, { "John Field (composer)": null }],
  ["Wilhelm Kempff", "He studied piano with [[Karl Heinrich Barth]] (with whom [[Arthur Rubinstein]] also studied)." + R, { "Karl Heinrich Barth": "fwd", "Arthur Rubinstein": null }],
  ["Olav Roots", "He studied composition under [[Heino Eller]] with musicians such as [[Eduard Tubin]] and [[Alfred Karindi]]." + R, { "Heino Eller": "fwd", "Eduard Tubin": null, "Alfred Karindi": null }],
  ["Renna Kellaway", "She later studied with [[Franz Osborn]] (1905–1955, a student of [[Artur Schnabel]]) in London." + R, { "Franz Osborn": "fwd", "Artur Schnabel": null }],
  ["Muriel Anderson", "At DePaul she took mandolin lessons from [[Jethro Burns]], who introduced her to his brother-in-law, [[Chet Atkins]]." + R, { "Jethro Burns": "fwd", "Chet Atkins": null }],
  ["Andrew Manze", "He studied violin and worked with [[Ton Koopman]], his director in the orchestra." + R, { "Ton Koopman": null }],
  // audit 2026-11-20: bare "a fan of X" (no "was") is still X -> subject
  ["Banshee (musician)", "Initially a fan of emo artists like [[Chiodos]] and [[Alesana]], she was drawn to metal after seeing [[Lamb of God (band)|Lamb of God]]." + R, { "Chiodos": "fwd", "Alesana": "fwd" }],
  // audit 2026-11-20: a link in a later clause where the subject does something else is not an influence
  ["Adriano Celentano", "Heavily influenced by [[Elvis Presley]] and the 1950s rock scene, Celentano started playing in a rock and roll band with [[Giorgio Gaber]] and [[Enzo Jannacci]]." + R, { "Elvis Presley": "fwd", "Giorgio Gaber": null, "Enzo Jannacci": null }],
];
let fail = 0;
for (const [title, sentence, expect] of cases) {
  const got = {}; for (const c of influenceCandidates({ title, wikitext: sentence + "\n" })) got[c.target] = c.dir;
  for (const [t, d] of Object.entries(expect)) {
    const g = got[t] ?? null;
    if (g !== d) { fail++; console.log(`FAIL  [${title}] ${t}: expected ${d}, got ${g}\n      ${sentence.slice(0, 120)}`); }
  }
}
console.log(fail ? `${fail} failing` : `all ${cases.length} cases pass`);
process.exit(fail ? 1 : 0);
