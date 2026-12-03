// Regression tests for scripts/audience.mjs (the Underrated circle). Offline: fixed page snippets, no network.
//   node scripts/test-audience.mjs      run after ANY change to audience.mjs; add a case for every mistake found in a review
import { parseSpotify, parseYouTube, parseCount, sameName, idsInText, verdictOf, THRESHOLD } from "./audience.mjs";
let pass = 0, fail = 0;
const eq = (name, got, want) => { const ok = JSON.stringify(got) === JSON.stringify(want); ok ? pass++ : fail++; if (!ok) console.log("FAIL", name, "\n  got ", JSON.stringify(got), "\n  want", JSON.stringify(want)); };

// ---- Spotify artist page (server-rendered for our research user agent)
const sp = `<meta property="og:title" content="Richmond Fontaine"/><meta property="og:type" content="profile"/><meta property="og:description" content="Artist · 6.7K monthly listeners."/>
<span data-testid="monthly-listeners-label">6,665 monthly listeners</span> … <div><p class="x" data-encore-id="text">14,979</p><p class="y" data-encore-id="text">Followers</p></div>`;
eq("spotify page", parseSpotify(sp), { name: "Richmond Fontaine", followers: 14979, monthly: 6665, isArtist: true });
eq("spotify: one follower", parseSpotify(`<meta property="og:title" content="X"/><p>1</p><p class="y">Follower</p>`).followers, 1);
eq("spotify: no count on the page", parseSpotify(`<meta property="og:title" content="X"/>`).followers, null);
eq("spotify: html entities in the name", parseSpotify(`<meta property="og:title" content="Cap&#x27;n Jazz"/>`).name, "Cap'n Jazz");

// ---- YouTube channel page
const rows = (handle, sub) => `"contentMetadataViewModel":{"metadataRows":[{"metadataParts":[{"text":{"content":"${handle}","styleRuns":[]},"enableTruncation":true}]},{"metadataParts":[${sub ? `{"text":{"content":"${sub}"},"accessibilityLabel":"x"},` : ""}{"text":{"content":"46 videos"}}]}]}`;
const hdr = (handle, sub) => `"pageHeaderViewModel":{"title":{},"image":{},"metadata":{${rows(handle, sub)}}}`;
const yt = `<meta property="og:title" content="Robert Wyatt - Topic"><link rel="canonical" href="https://www.youtube.com/channel/UCr7lcc9jtJX2q7Nd2EtyGwQ"> ${hdr("@robertwyatt", "8.8K subscribers")}`;
eq("youtube page", (({ title, channel, subs, subsText }) => ({ title, channel, subs, subsText }))(parseYouTube(yt)), { title: "Robert Wyatt - Topic", channel: "UCr7lcc9jtJX2q7Nd2EtyGwQ", subs: 8800, subsText: "8.8K" });
// found in review (2026-12-03): A Perfect Circle's page lists featured channels (291K, 9.69K) before its own 550K
const apc = `<meta property="og:title" content="A Perfect Circle"> "subscriberCountText":{"accessibility":{"accessibilityData":{"label":"291 thousand subscribers"}},"simpleText":"291K subscribers"}
  {"metadataParts":[{"text":{"content":"12K subscribers"}}]} ${hdr("@APerfectCircleTV", "550K subscribers")}`;
eq("youtube: the header's count, never a featured channel's", parseYouTube(apc).subs, 550000);
eq("youtube: header with no count = hidden", parseYouTube(`<meta property="og:title" content="Band"> ${hdr("@band", null)} {"content":"77K subscribers"}`).subs, null);
eq("youtube: a video card's metadata isn't the header", parseYouTube(`"contentMetadataViewModel":{"metadataRows":[{"metadataParts":[{"text":{"content":"1.2M views"}}]}]} ${hdr("@x", "834 subscribers")}`).subs, 834);
// found in review (2026-12-03): Arlo Parks / Ash / Ann Wilson pages had an earlier block starting with the @handle and no count
eq("youtube: an earlier @handle block outside the header", parseYouTube(`"pageHeaderViewModel","lockupViewModel", ${rows("@ArloParks", null)} ${hdr("@ArloParks", "111K subscribers")}`).subs, 111000);
eq("youtube: one subscriber", parseYouTube(hdr("@x", "1 subscriber")).subs, 1);
eq("youtube: older header layout", parseYouTube(`"c4TabbedHeaderRenderer":{"title":"X","subscriberCountText":{"accessibility":{"accessibilityData":{"label":"5.49 million subscribers"}},"simpleText":"5.49M subscribers"}}`).subs, 5490000);
eq("youtube: no header at all", parseYouTube(`<meta property="og:title" content="Band"> "simpleText":"291K subscribers"`).subs, null);

// ---- counts
eq("counts", ["2.82K", "1.2M", "834", "14,600", "5.49M", "1B", "abc"].map(parseCount), [2820, 1200000, 834, 14600, 5490000, 1000000000, null]);

// ---- names: the profile we read must be this artist
const same = [["Siouxsie and the Banshees", "Siouxsie And The Banshees"], ["The Jam", "Jam"], ["Bruce Foxton", "Bruce Foxton Official Channel"], ["Robert Wyatt", "Robert Wyatt - Topic"],
  ["Low (band)", "Low"], ["AC/DC", "ACDC"], ["Guns N' Roses", "Guns N’ Roses"], ["!!!", "!!!"], ["Björk", "Bjork"], ["Simon & Garfunkel", "Simon and Garfunkel"], ["Sigur Rós", "Sigur Ros"],
  ["Cap'n Jazz", "Cap'n Jazz"], ["The Smiths", "TheSmithsVEVO"]];
for (const [a, b] of same) eq(`same name: ${a} / ${b}`, sameName(a, b), true);
const differ = [["Low", "Lower"], ["!!!", "Chk Chk Chk"], ["Yes", "Yesterday"], ["The Jam", "Pearl Jam"], ["Bruce Foxton", "The Jam"], ["Can", "Canned Heat"], ["Love", "Courtney Love"]];
for (const [a, b] of differ) eq(`different name: ${a} / ${b}`, sameName(a, b), false);
eq("alias from Wikidata", sameName("Boris (band)", "ボリス", ["ボリス"]), true);

// ---- links in text: only artist profiles and channels
eq("ids in text", idsInText(`https://open.spotify.com/intl-de/artist/4Z8W4fKeB5YxbusRsdQVPb?si=1 youtube.com/channel/UCJZq91UeNi8FU9u00WIXqYg https://www.youtube.com/@foo.bar/videos
  https://open.spotify.com/album/1bt6q2SruMsBtcerNVtpZB https://www.youtube.com/watch?v=dQw4w9WgXcQ https://www.youtube.com/user/radiohead`),
  { sp: ["4Z8W4fKeB5YxbusRsdQVPb"], yt: ["channel/UCJZq91UeNi8FU9u00WIXqYg", "@foo.bar", "user/radiohead"] });

// ---- verdicts
const M = o => ({ spotify: [], youtube: [], wikidata: [], mismatch: [], tried: [], ...o });
const v = (m, b = []) => verdictOf(M(m), b).v;
eq("threshold is the user's 15,000", THRESHOLD, 15000);
eq("small on Spotify -> underrated", v({ spotify: [{ n: 3104 }] }), "underrated");
eq("exactly 15,000 is not under", v({ spotify: [{ n: 15000 }] }), "known");
eq("small on Spotify, big on YouTube -> known", v({ spotify: [{ n: 3104 }], youtube: [{ n: 220000, topic: false }] }), "known");
eq("Topic channel alone never makes an artist underrated", v({ youtube: [{ n: 800, topic: true }] }), "unmeasured");
eq("a big Topic channel still counts against", v({ spotify: [{ n: 900 }], youtube: [{ n: 40000, topic: true }] }), "known");
eq("Wikidata's X count above the line -> known", v({ spotify: [{ n: 4000 }], wikidata: [{ n: 1934701, platform: "x" }] }), "known");
eq("Wikidata's X count alone isn't a Spotify/YouTube measure", v({ wikidata: [{ n: 900, platform: "x" }] }), "unmeasured");
eq("Wikidata's YouTube count is", v({ wikidata: [{ n: 900, platform: "youtube" }] }), "underrated");
eq("small solo profile, famous band -> known", v({ spotify: [{ n: 2820 }] }, [{ name: "The Jam", all: [["Spotify followers", 900000]] }]), "known");
eq("small solo profile, small band -> underrated", v({ spotify: [{ n: 2820 }] }, [{ name: "Tiny Band", all: [["Spotify followers", 700]] }]), "underrated");
eq("no profile at all -> unmeasured, never guessed", v({}), "unmeasured");
eq("only a mismatched profile -> unmeasured", v({ mismatch: [{ p: "spotify", name: "Someone Else" }] }), "unmeasured");

// found in review (2026-12-03): Swervedriver was called underrated from an old Wikidata YouTube count while its Spotify page was still unread
eq("an unread profile blocks an underrated verdict", v({ wikidata: [{ n: 7720, platform: "youtube" }], unread: 2 }), "unmeasured");
eq("an unread profile doesn't block a known verdict", v({ spotify: [{ n: 90000 }], unread: 1 }), "known");
eq("a band's unread profile blocks it too", v({ spotify: [{ n: 300 }] }, [{ name: "B", all: [], unread: 1 }]), "unmeasured");

eq("a famous member makes a band known", v({ spotify: [{ n: 4000 }] }, [{ name: "John Lennon", all: [["Spotify followers", 6000000]] }]), "known");
eq("a big profile under another name is left for review", v({ spotify: [{ n: 900 }], mismatch: [{ p: "spotify", name: "Other", n: 80000 }] }), "unmeasured");
eq("a small profile under another name is just ignored", v({ spotify: [{ n: 900 }], mismatch: [{ p: "spotify", name: "Other", n: 300 }] }), "underrated");

import { performer } from "./audience.mjs";
eq("a record producer isn't a performer", performer({ kind: "person", desc: "British record producer (born 1949)" }), false);
eq("a musician and producer is", performer({ kind: "person", desc: "American musician, producer and record company executive (born 1952)" }), true);
eq("a songwriter is", performer({ kind: "person", desc: "American songwriter and producer (born 1953)" }), true);
eq("no description: kept", performer({ kind: "person", desc: null }), true);
eq("a group always performs", performer({ kind: "group", desc: "record label" }), true);

eq("spotify: an empty page is parsed as it is (the measure step skips it)", parseSpotify(`<meta property="og:title" content="X"/><span data-testid="monthly-listeners-label">0 monthly listeners</span><p>24</p><p class="y">Followers</p>`).monthly, 0);

console.log(`${pass} passed, ${fail} failed`); if (fail) process.exit(1);
