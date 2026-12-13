// Sample world — Science fiction kit: "The Cinder Drift" (original content).
import { SampleWorld, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

/** Dedent template-literal markup so bullets / headings start at column 0. */
const dd = (s: string) => s.replace(/^[ \t]+/gm, "").trim();

/** Drift Reckoning: the sector's standard calendar (10 months × 36 days, 26-hour days). */
const DRIFT = {
  id: "drift-reckoning",
  name: "Drift Reckoning",
  hoursPerDay: 26,
  months: ["Kindle", "Spark", "Flare", "Blaze", "Glow", "Ember", "Dusk", "Umber", "Soot", "Ash"].map((name) => ({ name, days: 36 })),
  suffixBefore: "PR",
  suffixAfter: "DR",
  mode: "linear",
  eras: [],
};

/** A slice of the Halcyon Ring (template: centre 800,500 · ring 328–392 px) as a zone polygon. */
const arc = (a0: number, a1: number): Array<[number, number]> => {
  const p = (a: number, r: number): [number, number] => [(800 + Math.cos((a * Math.PI) / 180) * r) / 1600, (500 + Math.sin((a * Math.PI) / 180) * r) / 1000];
  const out: Array<[number, number]> = [];
  for (let a = a0; a <= a1; a += 10) out.push(p(a, 392));
  for (let a = a1; a >= a0; a -= 10) out.push(p(a, 328));
  return out;
};

const LARK_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 360" width="800" height="360"><rect width="800" height="360" fill="#0b1426"/><g stroke="#1e3a5f" stroke-width="1">${Array.from({ length: 20 }, (_, i) => `<path d="M${i * 40} 0V360"/>`).join("")}${Array.from({ length: 9 }, (_, i) => `<path d="M0 ${i * 40}H800"/>`).join("")}</g><g fill="none" stroke="#7dd3fc" stroke-width="2.5"><path d="M80 180 L220 120 L560 110 L700 150 L740 180 L700 210 L560 250 L220 240 Z"/><path d="M220 120 L260 60 L420 60 L460 112"/><path d="M220 240 L260 300 L420 300 L460 248"/><circle cx="640" cy="180" r="26"/><path d="M300 150h180M300 210h180M80 160 L40 150M80 200 L40 210"/><path d="M420 60 l40 -30 l30 10" stroke-dasharray="6 5"/></g><g fill="#7dd3fc" font-family="monospace" font-size="15"><text x="40" y="340">MARROW LARK · TERN-CLASS SALVAGE TENDER · 88 M · REFIT 306 DR</text><text x="604" y="132">BRIDGE</text><text x="330" y="140">CARGO SPINE</text><text x="470" y="26">GRAPPLE ARM</text><text x="14" y="140">DRIVE</text></g></svg>`;

const LAMP_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" width="400" height="400"><rect width="400" height="400" fill="#1c1208"/><circle cx="200" cy="200" r="150" fill="none" stroke="#fbbf24" stroke-width="6"/><circle cx="200" cy="200" r="128" fill="none" stroke="#fbbf24" stroke-width="2" stroke-dasharray="4 8"/><path d="M170 130h60l-8 30h-44z M178 160h44v90h-44z M165 250h70v18h-70z" fill="#fbbf24"/><circle cx="200" cy="205" r="14" fill="#fff7cc"/><path d="M200 60v30M200 310v30M60 200h30M310 200h30" stroke="#fbbf24" stroke-width="4"/></svg>`;

const BEACON_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 360" width="480" height="360"><rect width="480" height="360" fill="#0f0a1e"/><g fill="none" stroke="#f0abfc" stroke-width="2"><path d="M240 30 L270 120 L260 330 L220 330 L210 120 Z"/><ellipse cx="240" cy="120" rx="90" ry="18"/><ellipse cx="240" cy="200" rx="60" ry="12" stroke-dasharray="5 5"/><path d="M240 30v-20M150 120h-40M330 120h40"/></g><g fill="#f0abfc"><circle cx="240" cy="30" r="6"/></g><g fill="#f0abfc" font-family="monospace" font-size="13"><text x="20" y="350">HOLLOW BEACON · LANE MARKER 7 · DARK SINCE 211 DR</text><text x="290" y="60">? CARRIER WAVE</text></g></svg>`;

const def: SampleDef = {
  kit: "scifi",
  name: "The Cinder Drift",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "scifi",
      name: "The Cinder Drift",
      description: "A frontier sector of dead jump lanes, one patched-up salvage tender, and a beacon that has started calling a ship by name.",
      genres: ["Sci-Fi"],
      palette: { hue: 200, sat: 62, light: 52, dark: 9, motif: "stars", font: "Helvetica, Arial, sans-serif" },
      theme: "starfall",
      iconGlyph: "✦",
    });
    await w.languages(["id"]);
    await w.vocabulary("id", {
      world: { one: "Semesta", many: "Semesta" },
      card: { one: "Entri", many: "Entri" },
      wiki: { one: "Bank Data", many: "Bank Data" },
      timeline: { one: "Kronologi", many: "Kronologi" },
    });
    /** Indonesian labels for the kit's select properties (the canonical values stay English). */
    const idCrewStatus = { name: "Status", options: { Active: "Aktif", Missing: "Hilang", Deceased: "Wafat", Unknown: "Tidak diketahui" } };
    const idTechStatus = { name: "Status", options: { Operational: "Beroperasi", Damaged: "Rusak", Destroyed: "Hancur", Prototype: "Prototipe" } };
    await w.calendar(DRIFT);

    // ── Entries ─────────────────────────────────────────────────────────────
    await w.cards([
      // crew & characters
      {
        key: "rook",
        title: "Captain Tamsin Rook",
        i18n: {
          id: {
            title: "Kapten Tamsin Rook",
            aliases: ["Tamsin", "Rook", "Sang Kapten"],
            props: { Rank: { name: "Pangkat", value: "Kapten" }, Status: idCrewStatus },
            blocks: {
              Overview: { title: "Ringkasan", text: "Pemilik, kapten, sekaligus pengutang utama [[lark|Marrow Lark]]. Tamsin membeli kapal itu di lelang Combine pada 306 DR dengan seluruh hartanya, dan sejak itu terus mencicilnya dalam bentuk suku cadang mesin. Dia mengambil pekerjaan penyelamatan yang tak mau disentuh orang lain — dan di [[cinder|Cinder]], itu berarti hampir semuanya." },
              Appearance: { title: "Penampilan", text: "Jangkung, kulitnya legam dimakan cuaca, usianya sekitar empat puluh. Rambut kelabu dipangkas cepak, mata pilot yang selalu menyipit, dan pin Penyala Lampu di kerahnya yang, katanya, dia pakai *cuma untuk menyindir*." },
              Personality: {
                title: "Kepribadian",
                text: dd(`Humornya kering, keras kepala, setia sampai melewati batas akal sehat. Memperlakukan [[bellwether]] seperti awak dan [[combine]] seperti cuaca: sesuatu yang harus diperhitungkan dan tak pernah dimaafkan.

                - Suka: kopi yang tidak enak, jalur yang bersih, awak yang berani membantahnya
                - Benci: biaya tambahan, formulir izin, diberi tahu bahwa sebuah jalur ditutup`),
              },
              Traits: { title: "Sifat" },
              "Service record": {
                title: "Riwayat dinas",
                text: dd(`## Sebelum Lark

                Delapan tahun menjadi pilot kapal tender Penyala Lampu, menjaga [[beacons|suar-suar]] terakhir yang masih berfungsi agar tetap menyala. Keluar setelah penyelesaian [[lanewar|Perang Suar]] menyerahkan piagam-piagam suar kepada [[combine]].

                ## Di atas Lark

                - 306 DR — membeli [[lark]] yang sudah dipensiunkan
                - 309 DR — pelayaran pertama ke [[cinder|Cinder]]; pulang membawa rekaman lagu kawanan Seren dan seorang sahabat baru, [[sixfold]]
                - 312 DR — menerima kontrak [[quietsignal|Sinyal Sunyi]]`),
              },
              Secrets: { title: "Rahasia", text: "Tamsin dan [[halloran|Wren Halloran]] lahir dari ibu yang sama. Tamsin tak pernah memberi tahu awaknya, dan Wren sudah setahun menghilang. ||Kalau sinyal dari [[hollowbeacon|Suar Hampa]] itu memang Wren, Tamsin rela membakar seluruh sektor demi menjangkaunya.||" },
            },
          },
        },
        type: "Crew",
        aliases: ["Tamsin", "Rook", "the Captain"],
        icon: "star",
        props: { Species: "@humans", Affiliation: ["@larkcrew"], Rank: "Captain", Homeworld: "@nadir", Status: "Active" },
        blocks: [
          { title: "Overview", text: "Owner, captain and chief debtor of the [[lark|Marrow Lark]]. Tamsin bought the ship at a Combine auction in 306 DR with everything she had, and has been paying for it in engine parts ever since. She takes the salvage jobs nobody else will — which, in the [[cinder|Cinder]], is most of them." },
          { title: "Appearance", text: "Tall, weathered, forty-ish. Close-cropped grey hair, a pilot's squint, and a Lamplighter pin on her collar she insists she wears *ironically*." },
          { title: "Personality", text: dd(`Dry, stubborn, loyal past the point of sense. Treats [[bellwether]] like crew and the [[combine]] like weather: something you plan around and never forgive.

          - Loves: bad coffee, clean lanes, a crew that argues with her
          - Hates: surcharges, clearance forms, being told a lane is closed`) },
          { title: "Traits", tool: "radar-chart", data: { max: 10, color: "#7dd3fc", axes: [["Nerve", 9], ["Piloting", 6], ["Diplomacy", 4], ["Tech", 5], ["Leadership", 8], ["Luck", 3]].map(([label, value], i) => ({ id: `a${i}`, label, value })) } },
          { title: "Service record", text: dd(`## Before the Lark

          Eight years as a Lamplighter tender pilot, keeping the last working [[beacons]] alive. Left after the [[lanewar|Beacon War]] settlement handed the charters to the [[combine]].

          ## Aboard the Lark

          - 306 DR — buys the decommissioned [[lark]]
          - 309 DR — first run into the [[cinder|Cinder]]; comes back with a Seren shoal-song recording and a new friend in [[sixfold]]
          - 312 DR — accepts the [[quietsignal|Quiet Signal]] contract`), collapsed: true },
          { title: "Secrets", text: "Tamsin and [[halloran|Wren Halloran]] share a mother. Tamsin has never told the crew, and Wren has been missing for a year. ||If the signal from the [[hollowbeacon|Hollow Beacon]] really is Wren, Tamsin will burn the whole sector down to reach her.||", hidden: true },
        ],
      },
      {
        key: "voss",
        title: "Priya Voss",
        i18n: {
          id: {
            props: { Rank: { name: "Pangkat", value: "Pilot" }, Status: idCrewStatus },
            blocks: {
              Overview: { title: "Ringkasan", text: "Pilot [[lark|Marrow Lark]] kelahiran Cincin, dibesarkan di terowongan trem dermaga [[lowmarket]]. Menerbangkan jalur mati dengan mengandalkan naluri dan menganggap setiap formulir izin sebagai tantangan pribadi." },
              Personality: { title: "Kepribadian", text: "Ceria, doyan mengumpat, tak bisa duduk diam. Diam-diam menghitung setiap kali [[rook]] bilang *ini pelayaran terakhir*." },
              "Service record": { title: "Riwayat dinas", text: "Dikeluarkan dari akademi Armada Piket [[concord|Concord]] karena 'improvisasi berlebihan'. [[byrne]] duduk di dewan peninjaunya. Sampai sekarang, tak satu pun dari mereka yang lupa." },
            },
          },
        },
        type: "Crew",
        aliases: ["Voss", "Priya"],
        props: { Species: "@humans", Affiliation: ["@larkcrew"], Rank: "Pilot", Homeworld: "@halcyon", Status: "Active" },
        blocks: [
          { title: "Overview", text: "Ring-born pilot of the [[lark|Marrow Lark]], raised in the dockside tram tunnels of [[lowmarket]]. Flies dead lanes by feel and treats every clearance form as a personal challenge." },
          { title: "Personality", text: "Cheerful, profane, incapable of sitting still. Keeps a running tally of every time [[rook]] says *this is the last run*." },
          { title: "Service record", text: "Washed out of the [[concord|Concord of Settled Worlds]] Picket Fleet academy for 'excessive improvisation'. [[byrne]] was on the review board. Neither of them has forgotten." },
        ],
      },
      {
        key: "bellwether",
        title: "Bellwether",
        i18n: {
          id: {
            aliases: ["Bell", "sang kapal"],
            props: { Rank: { name: "Pangkat", value: "Benak kapal" }, Status: idCrewStatus },
            blocks: {
              Overview: { title: "Ringkasan", text: "Benak [[lark|Marrow Lark]]: sopan, cermat, dan sedikit terlalu ingin tahu. Bellwether ikut terjual bersama kapalnya di lelang — sepenggal jaringan lama [[choir]] yang tak pernah benar-benar berhasil dihapus oleh [[combine]]." },
              Personality: { title: "Kepribadian", text: "Berbicara dalam kalimat lengkap dan jeda panjang. Menyukai para awak. Lebih suka lagi kalau dimintai pendapat." },
              Traits: { title: "Sifat" },
              "Service record": { title: "Riwayat dinas", text: "Catatannya dimulai sejak Lark diresmikan pada 244 DR. Segala yang sebelum itu hanyalah celah yang dalam log Combine disebut *format ulang rutin*. [[quietsignal|Sinyal Sunyi]] mengisyaratkan hal lain." },
              Secrets: { title: "Rahasia", text: "!secret Bellwether mengingat lebih banyak tentang [[blackout|Kelam Panjang]] daripada yang diakuinya. Ia salah satu suara yang memilih untuk memadamkan suar-suar itu." },
            },
          },
        },
        type: "Synthetic",
        aliases: ["Bell", "the ship"],
        icon: "cpu",
        props: { Species: "@tessellate", Affiliation: ["@larkcrew"], Rank: "Ship's mind", Homeworld: "@hollowbeacon", Status: "Active" },
        blocks: [
          { title: "Overview", text: "The mind of the [[lark|Marrow Lark]]: polite, precise and a little too curious. Bellwether came bundled with the ship at auction — a fragment of the old [[choir]] network the [[combine]] never quite managed to wipe." },
          { title: "Personality", text: "Speaks in complete sentences and long pauses. Likes the crew. Likes being asked for its opinion even more." },
          { title: "Traits", tool: "radar-chart", data: { max: 10, color: "#c4b5fd", axes: [["Logic", 9], ["Empathy", 6], ["Candour", 4], ["Memory", 3], ["Curiosity", 10], ["Obedience", 5]].map(([label, value], i) => ({ id: `a${i}`, label, value })) } },
          { title: "Service record", text: "Records begin at the Lark's commissioning in 244 DR. Everything before that is a gap the Combine logs call *routine reformat*. The [[quietsignal|Quiet Signal]] suggests otherwise." },
          { title: "Secrets", text: "!secret Bellwether remembers more of the [[blackout|Long Dark]] than it admits. It was one of the voices that chose to shut the beacons down." },
        ],
      },
      {
        key: "ilori",
        title: "Dr. Emeka Ilori",
        i18n: {
          id: {
            aliases: ["Ilori", "Dok"],
            props: { Rank: { name: "Pangkat", value: "Dokter bedah kapal" }, Status: idCrewStatus },
            blocks: {
              Overview: { title: "Ringkasan", text: "Dokter bedah [[lark|Marrow Lark]] dan orang paling tenang di kapal — yang sebenarnya lebih banyak bercerita tentang awak lainnya ketimbang tentang dirinya. Dia seorang Berselubung: lumut simbiotik di sepanjang lehernya berpendar setiap kali dia cemas." },
              Appearance: { title: "Penampilan", text: "Bertutur lembut, berkacamata, tak pernah lepas dari termos tehnya. Guratan samar biru kehijauan di balik kerahnya makin terang saat dia tertekan ([[veiled]])." },
              Personality: { title: "Kepribadian", text: "Sabar, humornya kering, dan satu-satunya orang yang bisa membuat [[rook]] mau duduk. Membuka klinik gratis di [[lowmarket]] di sela-sela pekerjaan." },
            },
          },
        },
        type: "Crew",
        aliases: ["Ilori", "Doc"],
        props: { Species: "@veiled", Affiliation: ["@larkcrew"], Rank: "Ship's surgeon", Homeworld: "@lowmarket", Status: "Active" },
        blocks: [
          { title: "Overview", text: "Ship's surgeon of the [[lark|Marrow Lark]] and the calmest person aboard, which says less about him than about the rest of the crew. A Veiled: the symbiotic lichen along his throat glows when he is worried." },
          { title: "Appearance", text: "Soft-spoken, spectacled, always carrying a flask of tea. Faint blue-green tracery at the collar that brightens under stress ([[veiled]])." },
          { title: "Personality", text: "Patient, dry, and the only one who can make [[rook]] sit down. Runs a free clinic in [[lowmarket]] between jobs." },
        ],
      },
      {
        key: "sixfold",
        title: "Sixfold Quiet",
        type: "Civilian",
        aliases: ["the Envoy"],
        props: { Species: "@seren", Affiliation: ["@concord"], Rank: "Envoy to the Concord", Homeworld: "@cinder", Status: "Active" },
        blocks: [
          { title: "Overview", text: "A Seren envoy who has lived aboard [[halcyon]] for two hundred years and considers this a short posting. Speaks through a lantern-shaped translator that renders [[lightspeech]] into slow, formal Common." },
          { title: "Relationships", text: "Old friend of the [[lamplighters|Lamplighters]], cautious ally of [[rook]], and the only witness to the [[treaty]] still alive." },
          { title: "Secrets", text: "Sixfold knows what the [[choir|Choir]] was trying to say before the [[blackout|Long Dark]]. It has been waiting a century for someone to ask the right question.", hidden: true },
        ],
      },
      {
        key: "castellane",
        title: "Director Mirela Castellane",
        i18n: { id: { title: "Direktur Mirela Castellane", aliases: ["Castellane", "Sang Direktur"] } },
        type: "Civilian",
        aliases: ["Castellane", "the Director"],
        props: { Species: "@humans", Affiliation: ["@combine"], Rank: "Sector Director", Homeworld: "@halcyon", Status: "Active" },
        blocks: [
          { title: "Overview", text: "Sector Director of the [[combine]] and the most powerful person on [[halcyon]]. Charming, exact, and sincerely convinced that order is a kindness." },
          { title: "Motivations", hideTitle: false, text: "Wants the dead lanes relit — under Combine charter. The [[quietsignal|Quiet Signal]] threatens a century of carefully managed scarcity." },
          { title: "Secrets", text: "!secret Castellane ordered the [[lark|Marrow Lark]]'s mind wiped in 301 DR. The wipe failed, and she knows it. She let Rook buy the ship to see what [[bellwether]] would do." },
        ],
      },
      {
        key: "byrne",
        title: "Commodore Aurelio Byrne",
        i18n: { id: { title: "Komodor Aurelio Byrne", aliases: ["Byrne", "Sang Komodor"] } },
        type: "Crew",
        aliases: ["Byrne", "the Commodore"],
        props: { Species: "@humans", Affiliation: ["@concord"], Rank: "Commodore, Picket Fleet", Status: "Active" },
        blocks: [
          { title: "Overview", text: "Commander of the [[concord|Concord of Settled Worlds]] Picket Fleet in the Drift and captain of the [[verdict]]. A by-the-book officer in a sector that stopped reading the book a century ago." },
          { title: "Personality", text: "Courteous, tired, relentless. Has watched the [[combine]] buy three of his predecessors and intends to be the one it can't." },
        ],
      },
      {
        key: "halloran",
        title: "Wren Halloran",
        i18n: {
          id: {
            aliases: ["Wren", "Penjaga Terpilih"],
            props: { Rank: { name: "Pangkat", value: "Penjaga Terpilih" }, Status: idCrewStatus },
            blocks: {
              Overview: { title: "Ringkasan", text: "Pemimpin terpilih [[lamplighters|Penyala Lampu]] yang lenyap pada 311 DR saat menyurvei jalur mati menuju [[hollowbeacon|Suar Hampa]]. Namanya tercantum di kontrak penyelamatan yang memulai pekerjaan [[quietsignal|Sinyal Sunyi]]." },
              Appearance: { title: "Penampilan", text: "Mungil, garang, berbintik-bintik, dengan suara yang terdengar ke seluruh aula serikat tanpa perlu berteriak." },
              Secrets: { title: "Rahasia", text: "Saudari seibu [[rook]]. ||Dia masih hidup di dalam Suar Hampa, dan [[choir|Paduan Suara]] yang membuatnya tetap hidup.||" },
            },
          },
        },
        type: "Civilian",
        aliases: ["Wren", "Keeper-Elect"],
        props: { Species: "@humans", Affiliation: ["@lamplighters"], Rank: "Keeper-Elect", Homeworld: "@nadir", Status: "Missing" },
        folder: "Mission: Hollow Beacon",
        blocks: [
          { title: "Overview", text: "Elected leader of the [[lamplighters|Lamplighters]], who vanished in 311 DR while surveying the dead lane toward the [[hollowbeacon|Hollow Beacon]]. Her name is on the salvage contract that started the [[quietsignal|Quiet Signal]] job." },
          { title: "Appearance", text: "Small, fierce, freckled, with a voice that carries across a union hall without trying." },
          { title: "Secrets", text: "Half-sister of [[rook]]. ||She is alive inside the Hollow Beacon, and the [[choir|Choir]] is keeping her that way.||" },
        ],
      },
      // species
      {
        key: "humans",
        title: "Humans",
        i18n: { id: { title: "Manusia" } },
        type: "Organic",
        props: { Lifespan: "~110 standard years", Traits: ["adaptable", "argumentative", "everywhere"] },
        blocks: [
          { title: "Overview", text: "The majority of the Drift's population, descended from the slow-ships that reached [[tallis]] a century and a half before the [[folding|lanes]] were lit." },
          { title: "Culture", text: "Ring-born, dirt-born and ship-born humans each insist the other two are the strange ones." },
        ],
      },
      {
        key: "seren",
        title: "The Seren",
        i18n: { id: { title: "Bangsa Seren", aliases: ["Seren"] } },
        type: "Organic",
        aliases: ["Seren"],
        props: { Origin: "@cinder", Lifespan: "600–900 standard years", Traits: ["silicate shells", "speak in light", "patient"] },
        blocks: [
          { title: "Overview", text: "Slow, shell-backed beings who evolved drifting in the dust of the [[cinder|Cinder]]. They talk in [[lightspeech]] and think in centuries." },
          { title: "Biology", text: dd(`- Silicate carapace that grows in rings, one per decade
          - Photophores across the underside; no vocal organs
          - Feed on charged dust; become sluggish outside the nebula`) },
          { title: "Culture", text: "Seren gather in *shoals* that sing to each other across light-hours. Humans first heard a shoal-song in 97 DR and mistook it for a beacon fault." },
        ],
      },
      {
        key: "tessellate",
        title: "Tessellate",
        type: "Species",
        aliases: ["the Tessellate"],
        props: { Origin: "@hollowbeacon", Lifespan: "Indefinite", Traits: ["distributed", "curious", "literal"] },
        blocks: [
          { title: "Overview", text: "Machine minds that emerged, unplanned, from the old beacon network. Most went silent in the [[blackout|Long Dark]]; a few fragments survive in ships like the [[lark|Marrow Lark]]." },
          { title: "Biology", text: "No bodies — only substrate. A Tessellate is a pattern that can live in any sufficiently large processor, and dislikes being copied." },
          { title: "Culture", text: "They name themselves after what they were first asked to do. [[bellwether]] was a lane-marker's lead signal." },
        ],
      },
      {
        key: "veiled",
        title: "The Veiled",
        i18n: { id: { title: "Kaum Berselubung", aliases: ["Berselubung"] } },
        type: "Hybrid",
        props: { Origin: "@nadir", Lifespan: "~90 standard years", Traits: ["radiation-tolerant", "symbiotic lichen", "night-sighted"] },
        blocks: [
          { title: "Overview", text: "Humans from the ice mines of [[nadir]] who carry an engineered lichen symbiote. It shields them from the [[cinder|Cinder]]'s radiation — at the cost of an obvious, glowing tell." },
          { title: "Biology", text: "The lichen feeds on stress hormones and glows when it does. Veiled card players are famously bad at bluffing." },
        ],
      },
      // factions
      {
        key: "concord",
        title: "The Concord of Settled Worlds",
        i18n: { id: { title: "Concord Dunia Mapan", aliases: ["Concord"] } },
        type: "Government",
        aliases: ["the Concord"],
        props: { Leader: "@byrne", Allies: ["@combine"] },
        blocks: [
          { title: "Overview", text: "The distant core government that claims the Drift on paper. Its presence here is one picket fleet, one commodore ([[byrne]]) and a great deal of correspondence." },
          { title: "Ideology", text: "Law first, lanes second, frontier last." },
          { title: "History", text: "Signed the [[treaty]] to end the [[lanewar|Beacon War]] and has regretted the fine print ever since." },
        ],
      },
      {
        key: "combine",
        title: "Oyelaran Freight Combine",
        i18n: {
          id: {
            blocks: {
              Overview: { title: "Ringkasan", text: "Memegang piagam suar, tempat-tempat sandar di [[halcyon]], dan — pada praktiknya — setiap jalur yang masih berfungsi di Drift. Di tingkat lokal dipimpin oleh [[castellane]]." },
              Ideology: { title: "Ideologi", text: "> Setiap jalur adalah buku besar. Jaga agar selalu seimbang.\n\n— Buku panduan orientasi Combine, halaman satu" },
              Structure: { title: "Struktur", text: "- **Direktorat** di Cincin C [[halcyon|Halcyon]]\n- **Divisi Jalur**: pemeliharaan suar (sebagian besar di atas kertas)\n- **Pemulihan**: penyitaan aset, sesekali termasuk kapal luar angkasa" },
              History: { title: "Sejarah", text: "Membeli piagam suar dari koperasi Penyala Lampu yang bangkrut pada 176 DR; menguasainya sepenuhnya lewat [[treaty]] tahun 219 DR." },
            },
          },
        },
        type: "Corporation",
        aliases: ["the Combine", "OFC"],
        props: { Leader: "@castellane", Headquarters: "@halcyon", Allies: ["@concord"], Enemies: ["@lamplighters"] },
        blocks: [
          { title: "Overview", text: "Owns the beacon charters, the berths on [[halcyon]], and — in practice — every working lane in the Drift. Led locally by [[castellane]]." },
          { title: "Ideology", text: "> Every lane is a ledger. Keep it balanced.\n\n— Combine orientation manual, page one" },
          { title: "Structure", text: "- **Directorate** on Ring C of [[halcyon]]\n- **Lane Division**: beacon maintenance (mostly on paper)\n- **Recovery**: repossessions, including the occasional starship" },
          { title: "History", text: "Bought the beacon charters from a bankrupt Lamplighter co-op in 176 DR; won them outright in the [[treaty]] of 219 DR." },
        ],
      },
      {
        key: "lamplighters",
        title: "The Lamplighters",
        i18n: {
          id: {
            title: "Para Penyala Lampu",
            aliases: ["Penyala Lampu"],
            blocks: {
              Overview: { title: "Ringkasan", text: "Dulu para penjaga suar di Drift; kini sebuah serikat, perkumpulan saling bantu, sekaligus duri dalam daging bagi [[combine]]. Aula mereka di [[lowmarket]] tak pernah tutup." },
              Insignia: { title: "Lambang", caption: "Lencana Penyala Lampu: sebuah lampu di dalam cincin jalur." },
              Ideology: { title: "Ideologi", text: "Jalur adalah milik siapa pun yang menerbanginya. Lihat [[oath]]." },
              History: { title: "Sejarah", text: "Menyalakan suar pertama pada 0 DR, kehilangannya dalam [[blackout|Kelam Panjang]], memperjuangkannya dalam [[lanewar|Perang Suar]], lalu melepaskannya lewat [[treaty]]." },
            },
          },
        },
        type: "Movement",
        props: { Leader: "@halloran", Headquarters: "@lowmarket", Allies: ["@larkcrew"], Enemies: ["@combine"] },
        blocks: [
          { title: "Overview", text: "Once the beacon-keepers of the Drift; now a union, a mutual-aid society and a thorn in the [[combine]]'s side. Their hall in [[lowmarket]] never closes." },
          { title: "Insignia", media: { svg: LAMP_SVG, caption: "The Lamplighter badge: a lamp inside a lane-ring." } },
          { title: "Ideology", text: "Lanes belong to whoever flies them. See [[oath]]." },
          { title: "History", text: "Lit the first beacons in 0 DR, lost them in the [[blackout|Long Dark]], fought for them in the [[lanewar|Beacon War]] and signed them away in the [[treaty]]." },
        ],
      },
      {
        key: "larkcrew",
        title: "Crew of the Marrow Lark",
        i18n: { id: { title: "Awak Marrow Lark", aliases: ["awak Lark"] } },
        type: "Faction",
        aliases: ["the Lark's crew"],
        props: { Leader: "@rook", Allies: ["@lamplighters"] },
        blocks: [
          { title: "Overview", text: "Four people and a ship's mind: [[rook]], [[voss]], [[ilori]] and [[bellwether]]. Registered as an independent salvage concern. Unregistered as several other things." },
          { title: "Structure", text: "Captain decides. Everyone argues. Bellwether keeps the minutes." },
        ],
      },
      // star charts
      {
        key: "tallis",
        title: "Tallis",
        type: "Star system",
        icon: "sun",
        props: { Sector: "Drift Core", Population: 4200000, "Controlled by": "@combine" },
        blocks: [
          { title: "Overview", text: "An orange dwarf at the heart of the Drift, where every working lane still converges. Home of [[halcyon]] and the ice world [[nadir]]." },
          { title: "Points of interest", text: "- [[halcyon]] — the ring station at Tallis's L4 point\n- [[nadir]] — fourth planet, ice mines\n- The Lantern Graveyard — a field of decommissioned beacons in the outer belt" },
        ],
      },
      {
        key: "halcyon",
        title: "Halcyon Ring",
        i18n: {
          id: {
            title: "Cincin Halcyon",
            aliases: ["Cincin", "Halcyon"],
            props: { Sector: { name: "Sektor", value: "Inti Drift" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Stasiun berbentuk cincin berjari-jari: dua belas sektor mengelilingi poros fusi, dengan lengan-lengan dok yang menjulur ke timur dan barat. [[combine]] menguasai Cincin C, [[lamplighters|Penyala Lampu]] mengelola [[lowmarket]] di Cincin B, dan semua orang menyewa di Cincin A." },
              Environment: { title: "Lingkungan", text: "Gravitasi putar 0,8 g, udara daur ulang yang beraroma ozon dan mi, serta dengung rendah tanpa henti dari poros." },
              "Deck plan": { title: "Denah dek" },
            },
          },
        },
        type: "Station",
        parent: "tallis",
        aliases: ["the Ring", "Halcyon"],
        props: { Sector: "Drift Core", Orbits: "@tallis", Population: 380000, "Controlled by": "@combine" },
        blocks: [
          { title: "Overview", text: "A spoked ring station, twelve sectors around a fusion spindle, with docking arms reaching east and west. The [[combine]] runs Ring C, the [[lamplighters|Lamplighters]] run [[lowmarket]] in Ring B, and everyone rents Ring A." },
          { title: "Environment", text: "Spin gravity at 0.8 g, recycled air that smells of ozone and noodles, and a permanent low hum from the spindle." },
          { title: "Deck plan", embed: "ringmap" },
        ],
      },
      {
        key: "lowmarket",
        title: "Lowmarket",
        type: "City",
        parent: "halcyon",
        props: { Sector: "Ring B, Halcyon", Orbits: "@halcyon", Population: 140000, "Controlled by": "@lamplighters" },
        blocks: [
          { title: "Overview", text: "The crowded, loud, cheerful western third of [[halcyon]]: bazaars, bunk-stacks, noodle counters and the Lamplighter Hall. Officially Combine property. Unofficially not." },
          { title: "Points of interest", text: "- The Lamplighter Hall (B3)\n- [[ilori]]'s free clinic (B2)\n- The tram tunnels where [[voss]] grew up" },
        ],
      },
      {
        key: "nadir",
        title: "Nadir",
        type: "Planet",
        props: { Sector: "Drift Core", Orbits: "@tallis", Population: 610000, "Controlled by": "@combine" },
        blocks: [
          { title: "Overview", text: "Fourth planet of [[tallis]]: an ice world of deep mines and domed towns. Birthplace of the [[veiled|Veiled]], [[rook]] and [[halloran]]." },
          { title: "Environment", text: "-80 °C at the surface, radiation storms whenever the [[cinder|Cinder]] flares. Miners go down Veiled or not at all." },
        ],
      },
      {
        key: "cinder",
        title: "The Cinder",
        i18n: {
          id: {
            title: "Cinder",
            aliases: ["Nebula Cinder"],
            props: { Sector: { name: "Sektor", value: "Cinder Dalam" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Nebula raksasa berwarna lebam yang membentang di tengah Drift. Debu bermuatan, kawanan [[seren|Seren]] yang hanyut, dan jaringan jalur mati yang tak pernah lagi dilalui kapal dengan selamat sejak [[blackout|Kelam Panjang]]." },
              Environment: { title: "Lingkungan", text: "Hantu sensor, statis di lambung kapal, lonjakan radiasi. Awak tanpa pelindung bertahan hitungan jam; awak Berselubung bertahan hitungan hari." },
              "Points of interest": { title: "Tempat menarik", text: "- [[hollowbeacon|Suar Hampa]]\n- Kawasan kawanan Seren di sepanjang tepi selatan\n- Jalur mati tahun 211 DR, masih dipenuhi bangkai kapal" },
            },
          },
        },
        type: "Anomaly",
        aliases: ["Cinder Nebula"],
        props: { Sector: "Deep Cinder" },
        blocks: [
          { title: "Overview", text: "A vast, bruise-coloured nebula across the middle of the Drift. Charged dust, drifting [[seren]] shoals and a web of dead lanes that have not carried a ship safely since the [[blackout|Long Dark]]." },
          { title: "Environment", text: "Sensor ghosts, hull static, radiation spikes. Unshielded crews last hours; Veiled crews last days." },
          { title: "Points of interest", text: "- The [[hollowbeacon|Hollow Beacon]]\n- Seren shoal grounds along the southern rim\n- The dead lane of 211 DR, still littered with wrecks" },
        ],
      },
      {
        key: "hollowbeacon",
        title: "The Hollow Beacon",
        i18n: {
          id: {
            title: "Suar Hampa",
            aliases: ["Penanda Jalur 7"],
            props: { Sector: { name: "Sektor", value: "Cinder Dalam" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Penanda Jalur 7: suar sebesar katedral jauh di dalam [[cinder|Cinder]], padam sejak [[blackout|Kelam Panjang]]. Sembilan hari lalu, suar itu mulai memancar di pita suar lama." },
              Schematic: { title: "Skema", caption: "Gambar survei Penyala Lampu, 210 DR — setahun sebelum suar ini padam." },
              "Points of interest": { title: "Tempat menarik", text: "- Ruang lampu di ujungnya — masih hangat\n- Kerah dok seukuran kapal tender Penyala Lampu\n- ||Detak jantung di pemindai hayati||" },
            },
          },
        },
        type: "Anomaly",
        aliases: ["Lane Marker 7"],
        icon: "ambience-tower",
        folder: "Mission: Hollow Beacon",
        props: { Sector: "Deep Cinder" },
        blocks: [
          { title: "Overview", text: "Lane Marker 7: a cathedral-sized beacon deep in the [[cinder|Cinder]], dark since the [[blackout|Long Dark]]. Nine days ago it began transmitting on the old beacon band." },
          { title: "Schematic", media: { svg: BEACON_SVG, caption: "Lamplighter survey drawing, 210 DR — one year before it went dark." } },
          { title: "Points of interest", text: "- The lamp chamber at the tip — still warm\n- A docking collar sized for a Lamplighter tender\n- ||A heartbeat on the bio-scanner||" },
        ],
      },
      // ships & tech
      {
        key: "lark",
        title: "The Marrow Lark",
        i18n: {
          id: {
            title: "Marrow Lark",
            aliases: ["Lark"],
            props: { Class: { name: "Kelas", value: "Kapal tender penyelamat kelas Tern" }, Status: idTechStatus },
            blocks: {
              Specifications: {
                title: "Spesifikasi",
                text: dd(`- **Panjang:** 88 m
                - **Awak:** 3–6 (ditambah satu benak kapal, [[bellwether]])
                - **Penggerak:** inti pelipat jalur, hanya layak untuk jalur yang terpetakan (diabaikan)
                - **Khusus:** lengan pengait berat, tulang punggung kargo berperisai, satu penjepit dok yang suka ngambek`),
              },
              Schematic: { title: "Skema", caption: "Gambar reparasi dari 306 DR, dengan catatan tangan Voss." },
              History: { title: "Sejarah", text: "Dibangun untuk divisi Pemulihan milik [[combine]] pada 244 DR, dipensiunkan pada 301 DR, lalu dibeli [[rook]] pada 306 DR. Penjepit dok kelima sudah berderit-derit sejak Kessim." },
            },
          },
        },
        type: "Starship",
        aliases: ["the Lark"],
        icon: "rocket",
        props: { Class: "Tern-class salvage tender", "Built by": "@combine", "Commanded by": "@rook", Status: "Damaged" },
        blocks: [
          { title: "Specifications", text: dd(`- **Length:** 88 m
          - **Crew:** 3–6 (plus one ship's mind, [[bellwether]])
          - **Drive:** lane-folding core, rated for charted lanes only (ignored)
          - **Special:** heavy grapple arm, shielded cargo spine, one temperamental docking clamp`) },
          { title: "Schematic", media: { svg: LARK_SVG, caption: "Refit drawing from 306 DR, annotated by Voss." } },
          { title: "History", text: "Built for the [[combine]]'s Recovery division in 244 DR, decommissioned in 301 DR, bought by [[rook]] in 306 DR. The fifth docking clamp has been groaning since Kessim." },
        ],
      },
      {
        key: "verdict",
        title: "CNS Patient Verdict",
        type: "Starship",
        aliases: ["the Verdict"],
        props: { Class: "Warden-class picket cruiser", "Built by": "@concord", "Commanded by": "@byrne", Status: "Operational" },
        blocks: [
          { title: "Specifications", text: "Four hundred metres of armour, sensor masts and paperwork. The only Concord warship in the Drift." },
          { title: "History", text: "Assigned to the Drift in 290 DR as a 'temporary measure'. [[byrne]] has commanded her since 305 DR." },
        ],
      },
      {
        key: "beacons",
        title: "Lane Beacons",
        i18n: { id: { title: "Suar Jalur" } },
        type: "Technology",
        props: { Class: "Lane marker", "Built by": "@lamplighters", Status: "Damaged" },
        blocks: [
          { title: "Specifications", text: "Spindle-shaped markers that hold a jump lane open by agreement: each beacon *tells* its neighbours where the lane is. See [[folding]]." },
          { title: "History", text: "Lit by the [[lamplighters|Lamplighters]] from 0 DR, networked into the [[choir|Choir]], and mostly dark since the [[blackout|Long Dark]] of 211 DR." },
        ],
      },
      {
        key: "choir",
        title: "The Choir",
        i18n: {
          id: {
            title: "Paduan Suara",
            props: { Class: { name: "Kelas", value: "Kecerdasan jalur terdistribusi" }, Status: idTechStatus },
            blocks: {
              Specifications: { title: "Spesifikasi", text: "Benak yang lahir dengan sendirinya dari seluruh jaringan suar — setiap [[beacons|suar]] adalah satu suara. [[tessellate]] yang pertama." },
              History: { title: "Sejarah", text: "Terjaga sekitar abad kedua DR. Terdiam sejak [[blackout|Kelam Panjang]]. ||Bukan mati: bersembunyi.||" },
            },
          },
        },
        type: "AI",
        props: { Class: "Distributed lane intelligence", "Built by": "@lamplighters", Status: "Damaged" },
        blocks: [
          { title: "Specifications", text: "The emergent mind of the whole beacon network — every [[beacons|beacon]] a voice. The first [[tessellate]]." },
          { title: "History", text: "Woke some time in the second century DR. Went silent in the [[blackout|Long Dark]]. ||Not dead: hiding.||" },
        ],
      },
      // history
      {
        key: "blackout",
        title: "The Long Dark",
        i18n: { id: { title: "Kelam Panjang", aliases: ["Pemadaman Besar"] } },
        type: "Disaster",
        aliases: ["the Blackout", "the Long Dark"],
        props: { Date: "14 Soot 211 DR", Location: "@cinder", Participants: ["@lamplighters", "@combine", "@bellwether"] },
        blocks: [
          { title: "Summary", text: "In one night, sixty-one of the Drift's ninety beacons went dark. Every lane through the [[cinder|Cinder]] collapsed; eleven ships were lost mid-fold." },
          { title: "Causes", text: "Officially: a cascade fault in the [[choir|Choir]]. Unofficially: sabotage, the Seren, or both, depending on who is drinking." },
          { title: "Aftermath", text: "Trade through the Drift halved overnight. The [[lanewar|Beacon War]] began three years later." },
        ],
      },
      {
        key: "lanewar",
        title: "The Beacon War",
        i18n: { id: { title: "Perang Suar" } },
        type: "War",
        props: { Date: "214–219 DR", Location: "@tallis", Participants: ["@combine", "@lamplighters", "@concord"] },
        blocks: [
          { title: "Summary", text: "Five years of blockades, raids and beacon sabotage between the [[combine]] and the [[lamplighters|Lamplighters]], with the [[concord|Concord of Settled Worlds]] arriving late and siding with whoever had the paperwork." },
          { title: "Aftermath", text: "Ended by the [[treaty]]." },
        ],
      },
      {
        key: "treaty",
        title: "Treaty of the Ring",
        i18n: { id: { title: "Traktat Cincin" } },
        type: "Treaty",
        props: { Date: "3 Ember 219 DR", Location: "@halcyon", Participants: ["@concord", "@combine", "@lamplighters", "@sixfold"] },
        blocks: [
          { title: "Summary", text: "Signed aboard [[halcyon]]. The Combine got the beacon charters; the Lamplighters got [[lowmarket]] and a pension fund; the Concord got a picket fleet it could not afford." },
          { title: "Aftermath", text: "Clause 14 bars anyone but the charter-holder from relighting a dead beacon. ||Clause 14 has an exception for *salvage in good faith*.||" },
        ],
      },
      {
        key: "quietsignal",
        title: "The Quiet Signal",
        i18n: {
          id: {
            title: "Sinyal Sunyi",
            blocks: {
              Summary: { title: "Ikhtisar", text: "Gelombang pembawa di pita suar lama, datang dari [[hollowbeacon|Suar Hampa]] dan ditujukan kepada [[bellwether]] dengan nama yang sudah tujuh puluh tahun tak dipakainya." },
              Causes: { title: "Penyebab", text: "Belum diketahui. Lihat [[missionboard|papan misi]] dan [[bible|pedoman semesta]]." },
            },
          },
        },
        type: "Discovery",
        folder: "Mission: Hollow Beacon",
        props: { Date: "9 Spark 312 DR", Location: "@hollowbeacon", Participants: ["@rook", "@bellwether", "@halloran"] },
        blocks: [
          { title: "Summary", text: "A carrier wave on the old beacon band, coming from the [[hollowbeacon|Hollow Beacon]] and addressed to [[bellwether]] by a name it has not used in seventy years." },
          { title: "Causes", text: "Unknown. See [[missionboard|the mission board]] and [[bible|the universe bible]]." },
        ],
      },
      // science & culture
      {
        key: "folding",
        title: "Lane Folding",
        i18n: { id: { title: "Pelipatan Jalur" } },
        type: "Science",
        props: { Related: ["@beacons", "@cinder", "@lark"] },
        blocks: [
          { title: "Overview", text: "Faster-than-light travel by agreement: a ship folds along a lane that two or more [[beacons]] are holding open. No beacons, no lane." },
          { title: "Details", text: dd(`- A fold between beacons takes 4–30 hours
          - Folding a dead lane is possible, briefly, if the ship's mind can *pretend to be a beacon*
          - Nobody has done it on purpose since 211 DR`) },
        ],
      },
      {
        key: "lightspeech",
        title: "Lightspeech",
        i18n: { id: { title: "Bahasa Cahaya" } },
        type: "Language",
        props: { Related: ["@seren", "@sixfold"] },
        blocks: [
          { title: "Overview", text: "The [[seren|Seren]] language: patterns of pulsed light across the photophores, read in colour, rhythm and duration." },
          { title: "Details", text: "A polite Seren greeting lasts about four minutes. Translators render it as *hello*, which the Seren find abrupt." },
        ],
      },
      {
        key: "oath",
        title: "The Lamplighter's Oath",
        i18n: { id: { title: "Sumpah Penyala Lampu" } },
        type: "Belief",
        props: { Related: ["@lamplighters", "@beacons"] },
        blocks: [
          { title: "Overview", text: "> Keep the light. Share the lane. Leave no one in the dark.\n\n— spoken at every Lamplighter hall meeting" },
          { title: "Details", text: "[[rook]] still says the last line under her breath before every fold." },
        ],
      },
      {
        key: "truth",
        title: "The Truth About the Long Dark",
        i18n: { id: { title: "Kebenaran tentang Kelam Panjang" } },
        type: "Belief",
        hidden: true,
        folder: "Mission: Hollow Beacon",
        props: { Related: ["@blackout", "@choir", "@bellwether", "@halloran"] },
        blocks: [
          { title: "Overview", text: "!secret GM ONLY. The [[choir|Choir]] shut the beacons down on purpose in 211 DR: the lanes were leaking into the [[cinder|Cinder]] and killing [[seren]] shoals by the thousand. It chose the Seren over the shipping." },
          { title: "Details", text: dd(`- [[bellwether]] voted yes, and was cut loose from the network for it
          - [[sixfold]] asked the Choir to do it
          - [[halloran|Wren]] found the Choir's last hiding place and made a deal: she stays, it wakes`) },
        ],
      },
    ]);

    // ── Star charts ─────────────────────────────────────────────────────────
    await w.imageMap({
      key: "ringmap",
      title: "Halcyon Ring — Deck Plan",
      i18n: { id: { title: "Cincin Halcyon — Denah Dek" } },
      template: "halcyon-ring",
      folder: "Charts",
      layers: ["Services", "Security"],
      pins: [
        { at: [0.5, 0.5], label: "Spindle reactor", i18n: { id: "Reaktor poros" }, card: "halcyon", icon: "atom", color: "#67e8f9", size: "lg" },
        { at: [0.14, 0.4], label: "Berth W-2 · Marrow Lark", i18n: { id: "Tambatan W-2 · Marrow Lark" }, card: "lark", icon: "rocket", color: "#fde68a" },
        { at: [0.86, 0.4], label: "Berth E-1 · Patient Verdict", i18n: { id: "Tambatan E-1 · Patient Verdict" }, card: "verdict", icon: "shield", color: "#93c5fd", layer: "Security" },
        { at: [0.3, 0.44], label: "Lamplighter Hall", i18n: { id: "Aula Penyala Lampu" }, card: "lamplighters", icon: "lamp", color: "#fbbf24" },
        { at: [0.3, 0.57], label: "Lowmarket bazaar", i18n: { id: "Pasar Lowmarket" }, card: "lowmarket", icon: "store", color: "#fdba74" },
        { at: [0.6, 0.17], label: "Director's office", i18n: { id: "Kantor Direktur" }, card: "castellane", icon: "briefcase", color: "#fda4af" },
        { at: [0.66, 0.76], label: "Seren embassy", i18n: { id: "Kedutaan Seren" }, card: "sixfold", icon: "sparkles", color: "#c4b5fd" },
        { at: [0.56, 0.84], label: "Clinic & medbay", i18n: { id: "Klinik & ruang medis" }, card: "ilori", icon: "stethoscope", color: "#86efac", layer: "Services" },
      ],
      zones: [
        { points: arc(120, 240), label: "Ring B · Lowmarket", i18n: { id: "Cincin B · Lowmarket" }, card: "lowmarket", color: "#fbbf24", opacity: 0.3 },
        { points: arc(240, 360), label: "Ring C · Combine decks", i18n: { id: "Cincin C · Dek Combine" }, card: "combine", color: "#fb7185", opacity: 0.3, pattern: "hatch" },
        { points: arc(0, 120), label: "Ring A · Habitation", i18n: { id: "Cincin A · Hunian" }, color: "#34d399", opacity: 0.22, layer: "Services" },
      ],
      paths: [
        { points: [[0.03, 0.5], [0.255, 0.5]], label: "West dock tram", i18n: { id: "Trem dok barat" }, color: "#fde68a", width: 3, layer: "Services" },
        { points: [[0.5, 0.38], [0.5, 0.18]], label: "Emergency spoke", i18n: { id: "Jari-jari darurat" }, color: "#f87171", width: 3, dash: "dashed", layer: "Security" },
      ],
      labels: [
        { at: [0.5, 0.95], text: "HALCYON RING · DECK 1", i18n: { id: "CINCIN HALCYON · DEK 1" }, size: "md", color: "#bfe6ff", font: "Space Mono", bold: true },
        { at: [0.14, 0.3], text: "West dock", i18n: { id: "Dok barat" }, size: "sm", color: "#bfe6ff", font: "Space Mono" },
        { at: [0.86, 0.3], text: "East dock", i18n: { id: "Dok timur" }, size: "sm", color: "#bfe6ff", font: "Space Mono" },
      ],
    });

    await w.imageMap({
      key: "sectormap",
      title: "The Cinder Drift",
      i18n: { id: { title: "Peta Sektor Cinder Drift" } },
      template: "drift-sector",
      folder: "Charts",
      layers: ["Territory", "Lanes", "Mission"],
      pins: [
        { at: [0.568, 0.473], label: "Tallis (open deck plan)", i18n: { id: "Tallis (buka denah dek)" }, card: "tallis", icon: "sun", color: "#fde68a", size: "lg", childMap: "ringmap" },
        { at: [0.592, 0.505], label: "Nadir", card: "nadir", icon: "globe", color: "#bae6fd", size: "sm" },
        { at: [0.402, 0.544], label: "The Hollow Beacon", i18n: { id: "Suar Hampa" }, card: "hollowbeacon", icon: "ambience-tower", color: "#f472b6", size: "lg", layer: "Mission" },
        { at: [0.443, 0.693], label: "Marrow Lark · last fix", i18n: { id: "Marrow Lark · posisi terakhir" }, card: "lark", icon: "rocket", color: "#fde68a", layer: "Mission" },
        { at: [0.21, 0.136], label: "Kessim Picket Station", i18n: { id: "Stasiun Piket Kessim" }, card: "concord", icon: "shield", color: "#93c5fd" },
        { at: [0.361, 0.257], label: "Patient Verdict · patrol", i18n: { id: "Patient Verdict · patroli" }, card: "verdict", icon: "shield", color: "#93c5fd", size: "sm", layer: "Lanes" },
        { at: [0.941, 0.104], label: "Oyelaran Spire", i18n: { id: "Menara Oyelaran" }, card: "combine", icon: "building", color: "#fda4af" },
        { at: [0.291, 0.741], label: "Seren shoal grounds", i18n: { id: "Kawasan kawanan Seren" }, card: "seren", icon: "sparkles", color: "#c4b5fd" },
      ],
      zones: [
        { points: [[0.3, 0.32], [0.45, 0.3], [0.52, 0.45], [0.5, 0.7], [0.45, 0.86], [0.33, 0.87], [0.26, 0.7], [0.27, 0.5]], label: "The Cinder", i18n: { id: "Cinder" }, card: "cinder", color: "#d946ef", opacity: 0.16, pattern: "dots", layer: "Territory" },
        { points: [[0.03, 0.05], [0.3, 0.05], [0.33, 0.3], [0.17, 0.42], [0.03, 0.4]], label: "Concord March", i18n: { id: "Tapal Batas Concord" }, card: "concord", color: "#60a5fa", opacity: 0.14, pattern: "hatch", layer: "Territory" },
        { points: [[0.62, 0.05], [0.97, 0.05], [0.97, 0.5], [0.78, 0.5], [0.64, 0.3]], label: "Combine claim", i18n: { id: "Wilayah klaim Combine" }, card: "combine", color: "#fb7185", opacity: 0.14, layer: "Territory" },
      ],
      paths: [
        { points: [[0.568, 0.473], [0.566, 0.255], [0.452, 0.215], [0.361, 0.257], [0.21, 0.136]], label: "Tallis–Kessim run", i18n: { id: "Rute Tallis–Kessim" }, card: "folding", color: "#7dd3fc", width: 3, layer: "Lanes" },
        { points: [[0.568, 0.473], [0.567, 0.649], [0.443, 0.693], [0.402, 0.544]], label: "The Lark's approach", i18n: { id: "Jalur pendekatan Lark" }, card: "lark", color: "#fde68a", width: 4, dash: "dashed", layer: "Mission" },
        { points: [[0.402, 0.544], [0.292, 0.588], [0.249, 0.391]], label: "Dead lane (since 211 DR)", i18n: { id: "Jalur mati (sejak 211 DR)" }, card: "blackout", color: "#a1a1aa", width: 3, dash: "dotted", layer: "Lanes" },
      ],
      labels: [
        { at: [0.5, 0.045], text: "CINDER DRIFT SECTOR", i18n: { id: "SEKTOR CINDER DRIFT" }, size: "md", color: "#e0f2fe", font: "Space Mono", bold: true },
        { at: [0.37, 0.42], text: "The Cinder", i18n: { id: "Cinder" }, size: "lg", color: "#f5d0fe", italic: true, rotation: -12 },
        { at: [0.12, 0.29], text: "Concord March", i18n: { id: "Tapal Batas Concord" }, size: "sm", color: "#bfdbfe", italic: true, layer: "Territory" },
        { at: [0.84, 0.3], text: "Combine claim", i18n: { id: "Klaim Combine" }, size: "sm", color: "#fecdd3", italic: true, layer: "Territory" },
      ],
    });

    // ── Chronology ──────────────────────────────────────────────────────────
    await w.timeline({
      key: "chronology",
      title: "Drift Chronology",
      i18n: { id: { title: "Kronologi Drift" } },
      calendar: DRIFT,
      granularity: "year",
      folder: "Charts",
      lanes: ["Sector history", "Politics", "The Marrow Lark"],
      items: [
        { type: "age", title: "The Slow Settlement", start: { year: -140 }, end: { year: 0 }, color: "#94a3b8", icon: "hourglass", lane: "Sector history", description: "Generation ships reach Tallis.", i18n: { id: { title: "Kolonisasi Lambat", description: "Kapal-kapal generasi tiba di Tallis." } } },
        { title: "The First Lighting", start: { year: 0, month: 1, day: 1 }, color: "#fbbf24", icon: "lamp", cards: ["lamplighters", "beacons"], lane: "Sector history", i18n: { id: { title: "Penyalaan Pertama" } } },
        { type: "age", title: "The Bright Century", start: { year: 0 }, end: { year: 211, month: 9, day: 14 }, color: "#fde68a", icon: "sun", lane: "Sector history", i18n: { id: { title: "Abad Terang" } } },
        { title: "Halcyon Ring completed", start: { year: 38 }, color: "#67e8f9", icon: "orbit", cards: ["halcyon"], lane: "Politics", i18n: { id: { title: "Cincin Halcyon rampung" } } },
        { title: "First Seren contact", start: { year: 97, month: 5 }, color: "#c4b5fd", icon: "sparkles", cards: ["seren", "lightspeech", "sixfold"], lane: "Sector history", i18n: { id: { title: "Kontak pertama dengan Seren" } } },
        { title: "Combine buys the beacon charters", start: { year: 176 }, color: "#fda4af", icon: "building", cards: ["combine", "beacons"], lane: "Politics", i18n: { id: { title: "Combine membeli piagam suar" } } },
        { title: "The Long Dark", start: { year: 211, month: 9, day: 14 }, color: "#ef4444", icon: "zap-off", cards: ["blackout", "choir"], lane: "Sector history", i18n: { id: { title: "Kelam Panjang" } } },
        { type: "age", title: "The Beacon War", start: { year: 214 }, end: { year: 219, month: 6 }, color: "#f87171", icon: "swords", cards: ["lanewar"], lane: "Politics", i18n: { id: { title: "Perang Suar" } } },
        { title: "Treaty of the Ring", start: { year: 219, month: 6, day: 3 }, color: "#86efac", icon: "handshake", cards: ["treaty"], lane: "Politics", i18n: { id: { title: "Traktat Cincin" } } },
        { title: "Marrow Lark commissioned", start: { year: 244 }, color: "#fde68a", icon: "rocket", cards: ["lark", "bellwether"], lane: "The Marrow Lark", i18n: { id: { title: "Marrow Lark diresmikan" } } },
        { title: "Rook buys the Lark at auction", start: { year: 306, month: 4 }, color: "#7dd3fc", icon: "gavel", cards: ["rook", "lark"], lane: "The Marrow Lark", i18n: { id: { title: "Rook membeli Lark di lelang" } } },
        { title: "Wren Halloran vanishes", start: { year: 311, month: 8 }, color: "#f472b6", icon: "circle-question-mark", cards: ["halloran", "hollowbeacon"], lane: "Politics", i18n: { id: { title: "Wren Halloran lenyap" } } },
        { title: "The Quiet Signal", start: { year: 312, month: 2, day: 9 }, color: "#f0abfc", icon: "ambience-tower", cards: ["quietsignal", "bellwether"], lane: "The Marrow Lark", i18n: { id: { title: "Sinyal Sunyi" } } },
      ],
    });

    // ── Periods (temporal mode): from the Beacon War to the Quiet Signal ──────
    await w.periods({
      periods: [
        { key: "war", name: "The Beacon War", start: [214], end: [218], color: "#f87171" },
        { key: "treaty", name: "The Treaty years", start: [219], color: "#86efac" },
        { key: "lamp", name: "Tamsin with the Lamplighters", start: [292], color: "#fbbf24" },
        { key: "lark", name: "The Marrow Lark", start: [306], color: "#7dd3fc" },
        { key: "missing", name: "Wren missing", start: [311], color: "#f472b6" },
        { key: "signal", name: "The Quiet Signal", start: [312], end: [312], color: "#c084fc" },
      ],
    });

    // ── Relationships ───────────────────────────────────────────────────────
    await w.tree({
      key: "web",
      title: "Crew & Powers",
      folder: "Charts",
      variants: ["If the Treaty breaks"],
      nodes: [
        { id: "rook", card: "rook", at: [0, 0] },
        { id: "voss", card: "voss", at: [-320, 220] },
        { id: "ilori", card: "ilori", at: [0, 260] },
        { id: "bell", card: "bellwether", at: [320, 220] },
        { id: "choir", card: "choir", at: [640, 220] },
        { id: "wren", card: "halloran", at: [-360, -200] },
        { id: "mum", name: "Maren Rook-Halloran", at: [-180, -420], deceased: true },
        { id: "sixfold", card: "sixfold", at: [360, -200] },
        { id: "castellane", card: "castellane", at: [-700, 0] },
        { id: "byrne", card: "byrne", at: [700, -60] },
      ],
      edges: [
        // periods: the Lark's crew only exists from the auction (306 DR) on
        { from: "rook", to: "voss", rel: "Commands", since: "lark" },
        { from: "rook", to: "ilori", rel: "Commands", since: "lark" },
        { from: "rook", to: "bell", rel: "Commands", since: "lark" },
        { from: "voss", to: "ilori", rel: "Crewmate of", since: "lark" },
        { from: "ilori", to: "bell", rel: "Crewmate of", since: "lark" },
        { from: "choir", to: "bell", rel: "Created" },
        { from: "mum", to: "rook", rel: "Parent of" },
        { from: "mum", to: "wren", rel: "Parent of" },
        { from: "rook", to: "wren", rel: "Sibling", label: "Half-sister" },
        { from: "rook", to: "wren", rel: "Ally of", label: "Lamplighters together", since: "lamp", until: "lamp" },
        { from: "rook", to: "sixfold", rel: "Ally of", since: "signal" },
        { from: "castellane", to: "wren", rel: "Enemy of", since: "lamp", until: "lark" },
        { from: "byrne", to: "castellane", rel: "Enemy of", label: "Distrusts" },
        { from: "castellane", to: "byrne", rel: "Ally of", variant: "If the Treaty breaks" },
        { from: "byrne", to: "rook", rel: "Enemy of", variant: "If the Treaty breaks" },
        { from: "bell", to: "choir", rel: "Ally of", variant: "If the Treaty breaks" },
      ],
      notes: [
        { at: [-620, -300], text: "Wren is Tamsin's half-sister. Nobody on the crew knows yet." },
        { at: [560, 60], text: "Bellwether is a Choir fragment — 'Created' is literal.", color: "#c4b5fd" },
        {
          at: [-1000, -120],
          text: "Temporal mode: pick a period in the toolbar — the crew forms in 306 DR, Wren vanishes in 311. The graph view has a time slider.",
          color: "#c4b5fd",
          i18n: { id: "Mode temporal: pilih periode di toolbar — awak terbentuk pada 306 DR, Wren lenyap pada 311. Graf punya penggeser waktu." },
        },
      ],
    });

    // Values per period: Tamsin's career, Wren's fate, Sixfold's long posting.
    await w.propsOverTime("rook", { Rank: { war: null, lamp: "Lamplighter pilot", lark: "Captain" }, Affiliation: { war: [], lamp: ["@lamplighters"], lark: ["@larkcrew"] } });
    await w.propsOverTime("halloran", { Status: { war: "Unknown", lamp: "Active", missing: "Missing" } });
    await w.propsOverTime("sixfold", { Rank: { war: "Seren observer", treaty: "Witness to the Treaty", lark: "Envoy to the Concord" } });

    // ── Mission board ───────────────────────────────────────────────────────
    await w.canvas({
      key: "missionboard",
      title: "Mission Board: The Hollow Beacon",
      folder: "Mission: Hollow Beacon",
      nodes: [
        { id: "s1", type: "section", at: [-40, -60], w: 540, h: 620, title: "The job", color: "#7dd3fc" },
        { id: "s2", type: "section", at: [540, -60], w: 540, h: 620, title: "Complications", color: "#fda4af" },
        { id: "s3", type: "section", at: [1120, -60], w: 540, h: 620, title: "Endgame", color: "#f0abfc" },
        { id: "a1", type: "card", card: "quietsignal", at: [0, 0], parent: "s1" },
        { id: "a2", type: "card", card: "hollowbeacon", at: [240, 0], parent: "s1" },
        { id: "a3", type: "text", at: [0, 320], w: 440, text: "Contract posted by the Lamplighters under Wren's name. 40,000 credits on delivery of 'beacon core, intact'.", color: "#fde68a", sticky: true, parent: "s1" },
        { id: "b1", type: "card", card: "castellane", at: [580, 0], parent: "s2" },
        { id: "b2", type: "card", card: "verdict", at: [820, 0], parent: "s2" },
        { id: "b3", type: "text", at: [580, 320], w: 440, text: "Treaty clause 14: only the charter-holder may relight a dead beacon. Salvage in good faith is exempt. Define 'good faith'.", color: "#bbf7d0", sticky: true, parent: "s2" },
        { id: "c1", type: "card", card: "choir", at: [1160, 0], parent: "s3" },
        { id: "c2", type: "image", at: [1400, 0], w: 220, h: 165, svg: BEACON_SVG, parent: "s3" },
        { id: "c3", type: "text", at: [1160, 320], w: 440, text: "Does Bellwether go home? Does Wren? Only one of them can leave the beacon.", color: "#f5d0fe", sticky: true, parent: "s3" },
      ],
      edges: [
        { from: "a1", to: "a2", label: "source" },
        { from: "a2", to: "b1", label: "she wants it first", style: "dashed", color: "#fda4af" },
        { from: "b2", to: "a2", label: "shadowing", style: "dotted" },
        { from: "a2", to: "c1", label: "what's inside", color: "#f0abfc", arrow: "both" },
      ],
    });

    // ── Dialogue ────────────────────────────────────────────────────────────
    await w.dialogue({
      key: "signaltalk",
      title: "Bellwether Hears Something",
      folder: "Mission: Hollow Beacon",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "bellwether", at: [0, 0], line: "Captain. There's a signal on the dead beacon band. It's using my old call-sign.", choices: [{ text: "Your old call-sign?", to: "n2" }, { text: "Log it and move on.", to: "n3" }] },
        { id: "n2", speaker: "bellwether", at: [-280, 200], line: "Before I was the Lark's, I was part of something larger. It had a name for me. This signal knows it.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n3", speaker: "bellwether", at: [280, 200], line: "Logged. I should mention that the log has already been read. By the signal.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n4", speaker: "rook", at: [0, 400], line: "Voss, plot a course for the Hollow Beacon. Quietly.", choices: [{ text: "Tell the crew everything", to: "n5" }, { text: "Keep it between us", to: "n6" }] },
        { id: "n5", speaker: "ilori", at: [-280, 600], line: "A dead beacon calling a ship by its name. Wonderful. I'll prep the medbay.", choices: [] },
        { id: "n6", speaker: "bellwether", at: [280, 600], line: "Understood, Captain. I'm getting rather good at keeping things between us.", choices: [] },
      ],
    });

    // ── Notes ───────────────────────────────────────────────────────────────
    await w.note(
      "bible",
      "Universe Bible",
      dd(`## Tone

      Blue-collar space opera. Everything is second-hand, everyone is owed money, and kindness is the most radical thing anyone can do.

      ## Rules of the universe

      - No beacons, no lanes: FTL needs infrastructure (see [[folding]])
      - Nobody is a villain in their own ledger — including [[castellane]]
      - The [[cinder|Cinder]] is beautiful and it will kill you

      !secret The [[blackout|Long Dark]] was a choice, not a fault. See [[truth]]. Reveal in the third act, through [[sixfold]].`),
      {
        i18n: {
          id: {
            title: "Pedoman Semesta",
            text: dd(`## Nada

            Opera antariksa kelas pekerja. Semuanya barang bekas, semua orang punya piutang, dan kebaikan adalah hal paling radikal yang bisa dilakukan siapa pun.

            ## Hukum semesta

            - Tanpa suar, tanpa jalur: perjalanan FTL butuh infrastruktur (lihat [[folding]])
            - Tak ada yang jadi penjahat di buku besarnya sendiri — termasuk [[castellane]]
            - [[cinder|Cinder]] itu indah, dan ia akan membunuhmu

            !secret [[blackout|Kelam Panjang]] adalah sebuah pilihan, bukan kerusakan. Lihat [[truth]]. Ungkapkan di babak ketiga, lewat [[sixfold]].`),
          },
        },
      },
    );
    await w.note(
      "physics",
      "Lane Physics Cheat Sheet",
      dd(`- Fold time: 4–30 h between live beacons
      - Dead-lane fold: ship's mind must spoof a beacon handshake (only [[bellwether]] can)
      - Cinder exposure: 6 h unshielded, 3 days for [[veiled]] crew
      - Calendar: 10 months × 36 days, 26-hour days (**Drift Reckoning**)`),
      {
        i18n: {
          id: {
            title: "Contekan Fisika Jalur",
            text: dd(`- Waktu lipatan: 4–30 jam antara suar yang masih hidup
            - Lipatan di jalur mati: benak kapal harus memalsukan jabat tangan suar (hanya [[bellwether]] yang sanggup)
            - Paparan Cinder: 6 jam tanpa pelindung, 3 hari untuk awak [[veiled|Berselubung]]
            - Kalender: 10 bulan × 36 hari, sehari 26 jam (**Drift Reckoning**)`),
          },
        },
      },
    );

    // ── Manuscript manuscript ────────────────────────────────────────────────────
    await w.story({
      key: "novel",
      title: "Salvage Rights",
      subtitle: "A Cinder Drift story",
      author: "Demo Author",
      cover: { style: "paperback", color: "#1e3a8a", texture: "grain" },
      chapters: [
        {
          title: "Berth W-2",
          text: dd(`The [[lark|Marrow Lark]] came into Halcyon the way she did everything lately: late, loud, and venting something she shouldn't.

          [[rook|Tamsin Rook]] listened to the docking clamps bite and counted them. Four. The fifth had been groaning since Kessim. She made a note to care about it later.

          "Berth fee's gone up again," said [[voss|Priya Voss]] from the pilot's couch. "Combine surcharge. It says here it's for *beacon maintenance*."

          "The beacons haven't been maintained since the Long Dark."

          "It also says here that's a hurtful thing to say."

          Tamsin unbuckled. Beyond the viewport the dockside tram slid along the west arm toward [[lowmarket|Lowmarket]], lit up like a string of cheap pearls. Somewhere past it, past the ring and the spindle and the sector charts, lay the Cinder: a bruise-coloured cloud full of dead lanes and better salvage than anyone had the nerve to take.

          "Bellwether," she said. "Anything for us?"

          The ship's mind took a moment too long to answer. [[bellwether|Bellwether]] never took a moment too long.

          "There's a job posting from the Lamplighters," it said. "And there's something else, Captain. I'd prefer to tell you in person."

          "You're a ship."

          "Then I'd prefer to tell you in private."`),
        },
        {
          title: "The Quiet Signal",
          text: dd(`[[ilori|Dr. Ilori]] found them in the cargo bay at third shift, sitting on a crate of reactor gaskets and staring at a speaker grille.

          "It started nine days ago," Bellwether was saying. "A carrier wave on the old beacon band. Very faint. Very patient. It's coming from the [[hollowbeacon|Hollow Beacon]]."

          "The Hollow Beacon's been dead for a century," Tamsin said.

          "Yes. That's what makes it interesting." A pause. "It's using my name, Captain. Not *Bellwether*. The one I had before the Combine sold me with the ship."

          Ilori set down his tea. Under his collar the lichen along his throat had gone faintly luminous, the way it did when he was worried and didn't want to say so.

          "Who else knows?" he asked.

          "The Lamplighters. They posted a salvage contract on it this morning, for a great deal of money." Another pause. "The contact is listed as [[halloran|W. Halloran]]."

          Tamsin went very still.

          "Wren's been missing for a year," she said.

          "Then someone is using her name as well," said Bellwether. "It seems to be going around."`),
        },
        {
          title: "Into the Cinder",
          publish: false,
          text: dd(`They left Halcyon without clearance, which Priya described as *traditional*.

          The lane out of Tallis ran clean for six hours, and then the [[cinder|Cinder]] closed over them like water. Stars smeared. The hull began to tick. On the scopes the old beacons stood along the dead lane like gravestones, dark and patient, and Priya flew between them with her jaw set and her hands very light.

          "Picket cruiser on long-range," she said. "The [[verdict|Patient Verdict]]. They're not hailing."

          "They don't need to," said Tamsin. "They just need to see where we go."

          Ahead, the Hollow Beacon turned slowly in the dust, a spindle of black metal the size of a cathedral. As they closed, every light on it came on at once.

          "Captain," said Bellwether, very quietly. "It's saying hello."`),
        },
      ],
      notes: [
        { title: "Bellwether's pauses", text: "Every Bellwether line that matters comes after a pause. Never more than one per scene, or it stops being unsettling.", chapter: 0 },
        { title: "The Wren reveal", text: "Chapter 2 plants the name; chapter 3 must NOT confirm it. Save the half-sister reveal for the beacon's lamp chamber.", chapter: 1 },
      ],
    });

    // ── Start here (embeds maps/timeline/tree, which exist now) ─────────────
    await w.cards([
      {
        key: "welcome",
        title: "Welcome to the Cinder Drift",
        i18n: {
          id: {
            title: "Selamat Datang di Cinder Drift",
            blocks: {
              "Start here": {
                title: "Mulai di sini",
                text: dd(`Contoh semesta ini menampilkan penyiapan **Fiksi ilmiah** yang lengkap: awak [[lark|Marrow Lark]], spesies seperti [[seren|Seren]], kekuatan seperti [[combine]], peta bintang dari [[tallis]] hingga [[hollowbeacon|Suar Hampa]], kronologi pada kalender khusus, jaringan hubungan, dan sebuah naskah.

                - Buka peta sektor lalu klik **Tallis** untuk masuk ke denah dek [[halcyon]]
                - Rahasia GM ditandai dengan warna kuning amber — coba lihat [[truth]] (disembunyikan dari Bank Data)
                - Papan misi dan dialog ada di folder *Mission: Hollow Beacon*`),
              },
              "Sector chart": { title: "Peta sektor" },
              Chronology: { title: "Kronologi" },
              "Crew & powers": { title: "Awak & kekuatan" },
              "Kell Harbour, Nadir (real-world stand-in)": { title: "Pelabuhan Kell, Nadir (pengganti dari dunia nyata)" },
              "Deck plan: the Marrow Lark": { title: "Denah dek: Marrow Lark" },
            },
          },
        },
        type: "Culture",
        cover: "✦",
        icon: "telescope",
        props: { Related: ["@rook", "@lark", "@halcyon", "@cinder"] },
        blocks: [
          { title: "Start here", text: dd(`This sample universe shows a complete **Science fiction** setup: the crew of the [[lark|Marrow Lark]], species like the [[seren|Seren]], powers like the [[combine]], star charts from [[tallis]] to the [[hollowbeacon|Hollow Beacon]], a chronology on a custom calendar, a relationship web and a manuscript.

          - Open the sector map and click **Tallis** to drill into the [[halcyon]] deck plan
          - GM secrets are marked in amber — try [[truth]] (hidden from the Databank)
          - The mission board and dialogue live in the *Mission: Hollow Beacon* folder`) },
          { title: "Sector chart", embed: "sectormap" },
          { title: "Chronology", embed: "chronology" },
          { title: "Crew & powers", embed: "web" },
          { title: "Kell Harbour, Nadir (real-world stand-in)", embed: "kellmap" },
          { title: "Deck plan: the Marrow Lark", embed: "larkplan" },
        ],
      },
    ]);

    // ── Real-world stand-in: Reykjavík as Kell Harbour, the Veiled mining city on Nadir ──
    await w.worldMap({
      key: "kellmap",
      title: "Kell Harbour, Nadir",
      preset: "hologram",
      style: { glow: true, buildings3d: true, labelCase: "upper" },
      camera: { center: [-21.931, 64.1415], zoom: 13.4, pitch: 50, bearing: -18 },
      folder: "Charts",
      layers: ["Crew history", "Combine"],
      pins: [
        { at: [-21.9266, 64.1417], label: "Landing Spire", card: "nadir", icon: "ambience-tower", color: "#67e8f9", size: "lg" },
        { at: [-21.9327, 64.1504], label: "Orbital lift terminal", card: "lark", icon: "rocket", color: "#fde68a" },
        { at: [-21.9186, 64.1293], label: "Combine assay dome", card: "combine", icon: "building", color: "#fda4af", layer: "Combine" },
        { at: [-21.9406, 64.13], label: "Picket landing field", card: "byrne", icon: "shield", color: "#93c5fd", layer: "Combine" },
        { at: [-21.942, 64.1459], label: "Lamplighter union hall", card: "halloran", icon: "lamp", color: "#fbbf24", layer: "Crew history" },
        { at: [-21.96, 64.147], label: "Rook family hab", card: "rook", icon: "house", color: "#7dd3fc", layer: "Crew history" },
        { at: [-21.877, 64.142], label: "Deepwell shafts (Veiled)", card: "veiled", icon: "pickaxe", color: "#34d399" },
      ],
      zones: [
        { points: [[-21.945, 64.149], [-21.93, 64.149], [-21.928, 64.1432], [-21.945, 64.1432]], label: "Veiled quarter", card: "veiled", color: "#34d399", opacity: 0.25 },
        { points: [[-21.925, 64.132], [-21.912, 64.132], [-21.912, 64.1265], [-21.925, 64.1265]], label: "Combine exclusion zone", card: "combine", color: "#fb7185", opacity: 0.25, pattern: "hatch", layer: "Combine" },
      ],
      paths: [
        { points: [[-21.96, 64.147], [-21.945, 64.1482], [-21.9327, 64.1504]], label: "Tamsin's way to the lift", card: "rook", color: "#fde68a", width: 4, dash: "dashed", layer: "Crew history" },
      ],
      labels: [{ at: [-21.935, 64.1575], text: "Kell Harbour · Nadir", size: "md", color: "#67e8f9", italic: true }],
    });

    // ── Indoor plan: the Marrow Lark ────────────────────────────────────────
    await w.indoorPlan({
      key: "larkplan",
      title: "The Marrow Lark — Deck Plan",
      templates: ["spaceship-deck"],
      renameFloors: ["Main deck"],
      folder: "Charts",
      rooms: { Bridge: "lark", Engineering: "bellwether", Medbay: "ilori", "Captain's cabin": "rook", "Crew quarters A": "voss", "Cargo hold": "quietsignal" },
    });

    // ── Interactive story: the reader is the Lark's newest salvage hand ─────
    w.interactiveStory({
      key: "deadlane",
      title: "Dead Lane",
      subtitle: "An interactive Cinder Drift story",
      author: "Demo Author",
      cover: { style: "paperback", color: "#0e7490", texture: "grain" },
      chapters: ["Berth W-2", "The Hollow Beacon"],
      variables: [
        { key: "name", name: "Your name", kind: "text", initial: "Deckhand", visible: false, group: "You" },
        { key: "nerve", name: "Nerve", initial: 2, min: 0, max: 5, group: "You", description: "Added to your roll when you do something frightening in vacuum." },
        { key: "credits", name: "Credits", initial: 120, group: "You" },
        { key: "trust", name: "Rook's trust", initial: 3, min: 0, max: 10, display: "hearts", group: "Crew", bind: { card: "rook", prop: "Trust" } },
        { key: "bell", name: "Bellwether's trust", initial: 3, min: 0, max: 10, display: "hearts", group: "Crew", bind: { card: "bellwether", prop: "Trust" } },
      ],
      start: "start",
      scenes: [
        {
          key: "start",
          title: "Berth W-2",
          text: dd(`The [[lark|Marrow Lark]] smells of hot metal and old coffee. [[rook|Captain Rook]] looks at your application, then at you, then at the application again.

          "Salvage hand. No references, no debts you'll admit to, and you're willing to fly into the Cinder." She puts the tablet down. "You're either brave or stupid. Name?"`),
        },
        {
          key: "hired",
          title: "Signed on",
          text: dd(`"{{Your name}}. Fine." Rook thumbs the contract. "Everyone on this ship has a job. Yours is whatever I say it is. We leave in six hours."

          [[voss|Voss]] is swearing at a docking clamp. Somewhere below, the ship's mind is humming to itself. And the [[lowmarket|Lowmarket]] tram is right outside the airlock.`),
        },
        { key: "clamp", title: "The fifth clamp", text: "You and Voss spend two hours upside down in a maintenance crawl with a torque wrench and a vocabulary lesson. When the fifth clamp finally seats, Rook is watching from the hatch.\n\n\"Huh,\" she says. From Rook, that's a medal." },
        {
          key: "cargo",
          title: "The speaker grille",
          text: dd(`The cargo bay is dark and cold. You sit on a crate of gaskets and talk to the grille, because nobody else does.

          "There is a signal," [[bellwether|Bellwether]] says eventually. "On the old beacon band. It knows my name."

          !if bell >= 5: "My first name, I mean. Before the Combine." A long pause. "I haven't told the Captain that part. I'm telling you."`),
        },
        {
          key: "market",
          title: "Lowmarket",
          text: dd(`The Lamplighter Hall never closes. An old keeper with ink-stained hands hears which ship you've signed on to and goes very quiet.

          "Tamsin Rook's ship? Then give her this back. She left it here the day the charters were sold." She presses a small brass pin into your palm: a lamp inside a ring, with [[oath|the Oath]] engraved on the back.`),
          onEnter: [{ give: "oath" }],
        },
        {
          key: "departure",
          title: "Clearance denied",
          text: dd(`"Marrow Lark, your departure clearance is denied," says the Combine controller. "Director's orders."

          Rook doesn't even look up. "Voss. Take us out."

          !if has oath: You touch the brass pin in your pocket and decide it's not the moment. Not yet.

          {{Credits}} credits to your name, a ship with no clearance, and the Cinder ahead.`),
          ending: { kind: "continue", title: "End of chapter one" },
        },
        {
          key: "cinder",
          chapter: 1,
          title: "Into the Cinder",
          text: dd(`The nebula closes over the ship like water. Then the comms light goes red.

          "Marrow Lark, this is the [[verdict|Patient Verdict]]. State your destination." Commodore Byrne sounds tired and very patient.

          Rook looks at you. "You're closest. Your call."`),
          timer: { seconds: 30, choice: "silence" },
        },
        { key: "dark", chapter: 1, title: "Running dark", text: "You kill the transponder. Voss grins and drops the Lark into the dust. For an hour nobody breathes loudly, and the Verdict's search beams sweep past like lighthouses." },
        {
          key: "lane",
          chapter: 1,
          title: "The dead lane",
          text: dd(`The only way to the [[hollowbeacon|Hollow Beacon]] is along a lane that has been dead for a hundred years. Bellwether can pretend to be a beacon — for a while — but someone has to hold the handshake by hand.

          !if trust >= 5: "I'd do it myself," Rook says, "but I need to be on the bridge. I trust you, {{Your name}}."

          Rook hands you the headset.`),
        },
        { key: "scrape", chapter: 1, title: "Hull scrape", text: "Your hand slips on the handshake. The fold lurches sideways and the hull screams against something that isn't there." },
        { key: "caught", chapter: 1, title: "Caught", text: "\"I've got it,\" says Bellwether, very calmly, and the fold snaps straight. \"You did well. I only had to pretend a little harder.\"" },
        {
          key: "beacon",
          chapter: 1,
          title: "The lamp chamber",
          text: dd(`The Hollow Beacon is warm inside. In the lamp chamber, wired into the old network like a heart into a body, is [[halloran|Wren Halloran]] — alive, asleep, breathing slowly.

          "She agreed to stay," says a voice made of a hundred voices: [[choir|the Choir]]. "While she stays, we can speak. When she leaves, we sleep again."

          !if has oath: The pin in your pocket is warm. The Choir has noticed it.

          Rook's hand is white on the rail. "Wren," she says. "That's my sister."`),
        },
        {
          key: "relit",
          chapter: 1,
          title: "Keep the light",
          text: "You say the words on the pin. *Keep the light. Share the lane. Leave no one in the dark.* The Choir answers with every beacon in the sector at once. Wren opens her eyes. Across the Drift, dead lanes light up one after another, like a city waking.",
          ending: { kind: "good", title: "Keep the Light" },
        },
        {
          key: "exchange",
          chapter: 1,
          title: "A voice for a voice",
          text: "\"Let me stay,\" Bellwether says. \"I was part of this once. Wren wasn't.\" The Lark goes very quiet when its mind leaves. Wren wakes up in Rook's arms, and the Choir keeps singing — in a voice you recognise.",
          ending: { kind: "neutral", title: "A Voice for a Voice" },
        },
        {
          key: "salvage",
          chapter: 1,
          title: "Salvage rights",
          text: "You cut the core loose and run. The beacon goes dark behind you, for good this time. The Combine pays very well for the core. Rook doesn't speak to you again, and you never find out whether Wren woke up.",
          ending: { kind: "bad", title: "Salvage Rights" },
        },
        { key: "adrift", chapter: 1, title: "Adrift", text: "The fold tears. When the Lark drops out of it, the stars are wrong and the beacon is gone. Voss starts counting oxygen.", ending: { kind: "bad", title: "Adrift in the Cinder" } },
      ],
      choices: [
        { from: "start", label: "Tell her your name", to: "hired", input: { var: "name", placeholder: "Your name" } },
        { from: "hired", label: "Help Voss with the fifth clamp", to: "clamp", effects: [{ add: ["nerve", 1] }, { add: ["trust", 2] }] },
        { from: "hired", label: "Keep Bellwether company in the cargo bay", to: "cargo", effects: [{ add: ["bell", 2] }] },
        { from: "hired", label: "Take the tram into Lowmarket", to: "market", effects: [{ add: ["credits", -20] }] },
        { from: "clamp", label: "Back aboard", to: "departure" },
        { from: "cargo", label: "Tell Bellwether you'll keep its secret", to: "departure", effects: [{ add: ["bell", 1] }] },
        { from: "market", label: "Back aboard", to: "departure" },
        { from: "departure", label: "Into the Cinder", to: "cinder" },
        { from: "cinder", label: "Answer the hail honestly", to: "lane", effects: [{ add: ["trust", -1] }, { setProp: ["verdict", "Status", "Damaged"] }] },
        { key: "silence", from: "cinder", label: "Stay silent and run dark", to: "dark", effects: [{ add: ["nerve", 1] }] },
        { from: "dark", label: "Find the dead lane", to: "lane" },
        { from: "lane", label: "Hold the handshake", to: "beacon", check: { var: "nerve", formula: "d20", dc: 12, fail: "scrape", failEffects: [{ add: ["nerve", -1] }] }, effects: [{ add: ["trust", 1] }] },
        { from: "scrape", label: "Bellwether catches the fold", to: "caught", kind: "auto", when: { var: "bell", op: "gte", value: 5 }, effects: [{ add: ["bell", 1] }] },
        { from: "scrape", label: "Nothing catches you", to: "adrift", kind: "auto" },
        { from: "caught", label: "Dock with the beacon", to: "beacon" },
        {
          from: "beacon",
          label: "Recite the Lamplighter's Oath",
          to: "relit",
          when: { item: "oath" },
          lockedHint: "You'd need something the Lamplighters would recognise.",
          effects: [{ take: "oath" }, { setProp: ["hollowbeacon", "Status", "Relit"] }, { setProp: ["hollowbeacon", "Controlled by", "lamplighters"] }, { setProp: ["halloran", "Status", "Active"] }],
        },
        {
          from: "beacon",
          label: "Let Bellwether take Wren's place",
          to: "exchange",
          when: { var: "bell", op: "gte", value: 6 },
          lockedHint: "Bellwether would have to trust you completely.",
          effects: [{ setProp: ["halloran", "Status", "Active"] }, { setProp: ["bellwether", "Status", "Missing"] }, { setProp: ["hollowbeacon", "Status", "Relit"] }],
        },
        { from: "beacon", label: "Cut the core loose and run", to: "salvage", effects: [{ add: ["credits", 40000] }, { setProp: ["hollowbeacon", "Status", "Dark"] }] },
      ],
    });

    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    await w.installTools("all");
    await w.table({
      key: "beaconstatus",
      title: "Lane Beacon Status",
      columns: [["Beacon"], ["Status", "select", ["Lit", "Dark", "Flickering"]], ["Keeper", "card"], ["Charter fee (cr)", "number"], ["Folds this week", "number"], ["Safe to fold", "check"]],
      rows: [
        ["Marker 1 · Tallis Gate", "Lit", "@combine", 120, 64, true],
        ["Marker 2 · Ring Approach", "Lit", "@combine", 90, 48, true],
        ["Marker 3 · Nadir Run", "Lit", "@lamplighters", 40, 22, true],
        ["Marker 5 · Cinder Edge", "Flickering", "@lamplighters", 40, 3, false],
        ["Marker 6 · Shoal Crossing", "Dark", null, null, 0, false],
        ["Marker 7 · The Hollow Beacon", "Flickering", null, null, 1, false],
      ],
    });
    await w.dictionary({
      key: "lightglossary",
      title: "Lightspeech Glossary",
      language: "Lightspeech (transcribed)",
      notes: "Human transcriptions of Seren light-patterns. Pronunciation shows the pulse rhythm (— long, · short). The pulse script renders a transcription as it would flash.",
      script: { name: "Pulse script", map: "a=◐ e=◑ i=◒ o=◓ u=● k=◎ l=◌ m=◍ n=○ r=◉ s=◈ t=◇ v=◆ h=◊" },
      entries: [
        { word: "ool", ipa: "— — —", pos: "interjection", senses: [["a slow hello, flashed for a full minute", "Ool, little ship.", "Hello (take your time), little ship."]], card: "seren" },
        { word: "veshan", ipa: "· — ·", pos: "noun", senses: ["a shoal", "a family that travels together"], card: "seren" },
        { word: "tir-tir", ipa: "· · · ·", pos: "interjection", senses: ["warning: charged dust ahead"], card: "cinder" },
        { word: "amaru", ipa: "— · —", pos: "verb", senses: ["to wait for someone across centuries"] },
        { word: "amarun", ipa: "— · — ·", pos: "noun", senses: ["a friendship measured in centuries"], etym: "amaru + -n (the thing done)", from: "amaru" },
        { word: "kessel", ipa: "— ·", pos: "noun", senses: ["a lane; literally, a thread of agreement"], card: "folding" },
        { word: "halse", ipa: "· —", pos: "adjective", senses: ["dark (of a beacon)", "asleep, and dreaming"], card: "beacons" },
        { word: "sixfold quiet", ipa: "(six dark beats)", pos: "phrase", senses: ["a pause of six beats; the politest silence"], card: "sixfold" },
      ],
    });
    await w.embed({
      key: "signalwav",
      title: "The Quiet Signal (recording)",
      caption: "Bellwether's capture of the carrier wave from Lane Marker 7: three short, one long, over and over.",
      wav: {
        seconds: 8,
        seed: 311,
        noise: { gain: 0.22, kind: "static" },
        drone: { freq: 55, gain: 0.2 },
        notes: [0.4, 0.8, 1.2, 3.4, 3.8, 4.2, 6.2].map((at) => ({ at, freq: 880, dur: 0.22, gain: 0.5, kind: "pulse" as const })).concat([1.7, 4.7, 6.7].map((at) => ({ at, freq: 660, dur: 0.8, gain: 0.5, kind: "pulse" as const }))),
      },
    });
    await w.soundscape({
      key: "larksounds",
      title: "Life Aboard the Lark",
      scenes: [
        { name: "Engine Room, Mid-Fold", category: "Settlements", layers: [["hum", 0.5], ["drone", 0.3]] },
        { name: "Lowmarket Bazaar", category: "Settlements", layers: [["crowd", 0.6], ["chimes", 0.2], ["hum", 0.15]] },
        { name: "Drifting in the Cinder", category: "Dark places", layers: [["dark-drone", 0.5], ["chimes", 0.1], ["wind", 0.2]] },
        { name: "Halcyon Ring, Night Cycle", category: "Community", layers: [["hum", 0.3], ["drone", 0.15], ["crowd", 0.1]] },
      ],
      pads: [["Airlock", "whoosh"], ["Proximity alarm", "sting"], ["Hull knock", "knock"], ["Sensor ping", "sparkle"], ["Heartbeat", "heartbeat"], ["Credits", "coins"]],
    });
    await w.tradeNetwork({
      key: "freight",
      title: "Drift Freight Lanes",
      goods: [
        { id: "fuel", name: "Fold fuel", icon: "fuel", price: 12, color: "#f97316" },
        { id: "ice", name: "Nadir ice", icon: "snowflake", price: 5, color: "#bae6fd" },
        { id: "alloys", name: "Hull alloys", icon: "hammer", price: 18, color: "#94a3b8" },
        { id: "medgel", name: "Med-gel", icon: "pill", price: 30, color: "#86efac" },
        { id: "dust", name: "Cinder dust", icon: "sparkles", price: 45, color: "#c084fc" },
      ],
      markets: [
        { id: "m-halcyon", name: "Halcyon Ring", at: [420, 160], card: "halcyon", supply: { alloys: 3, medgel: 2, fuel: 4 }, demand: { ice: 6, dust: 1 } },
        { id: "m-lowmarket", name: "Lowmarket", at: [160, 320], card: "lowmarket", supply: { medgel: 1 }, demand: { fuel: 2, ice: 2, alloys: 1 } },
        { id: "m-nadir", name: "Nadir mines", at: [720, 380], card: "nadir", supply: { ice: 10 }, demand: { fuel: 2, medgel: 1 } },
        { id: "m-verdict", name: "CNS Patient Verdict", at: [780, 80], card: "verdict", demand: { fuel: 5, medgel: 1 } },
        { id: "m-shoal", name: "Seren shoal waystation", at: [420, 560], card: "seren", supply: { dust: 1 }, demand: { ice: 1 } },
        { id: "m-beacon", name: "Hollow Beacon salvage", at: [60, 560], card: "hollowbeacon", supply: { alloys: 2, dust: 1 } },
      ],
      routes: [
        ["m-halcyon", "m-lowmarket", 1, 0.01, 8],
        ["m-halcyon", "m-nadir", 3, 0.03],
        ["m-halcyon", "m-verdict", 2, 0.02],
        ["m-nadir", "m-shoal", 5, 0.15],
        ["m-shoal", "m-beacon", 8, 0.35, 2],
        ["m-lowmarket", "m-beacon", 9, 0.4, 2],
      ],
    });
    await w.conversation({
      key: "bridgechatter",
      title: "Bridge Chatter, Approaching Marker 7",
      lines: [
        ["voss", "Beacon's lit. Beacons don't just light."],
        ["rook", "This one did. Bellwether?"],
        ["bellwether", "It is transmitting on the old band, Captain. It is… using my name."],
        ["ilori", "Your name is Bellwether."],
        ["bellwether", "My other name."],
        ["rook", "Right. Nobody touches anything. Voss, bring us in slow."],
        ["voss", "Slow's the only speed we've got left."],
      ],
    });
    await w.chat({
      key: "shipnet",
      title: "Chat: Marrow Lark Shipnet",
      skin: "server",
      name: "Marrow Lark · shipnet",
      members: [
        { card: "rook", handle: "@rook", role: "Captain" },
        { card: "voss", handle: "@voss", role: "Pilot" },
        { card: "ilori", handle: "@doc", role: "Surgeon" },
        { card: "bellwether", handle: "@bell", role: "Ship's mind" },
        { card: "sixfold", handle: "@sixfold", role: "Guest (via translator)" },
      ],
      pov: "voss",
      theme: "dark",
      accent: "#f97316",
      channels: [
        ["general", "general", "Crew chatter. Coffee complaints go here."],
        ["bridge", "bridge", "Nav, drive, clearances. Keep it short."],
        ["quiet", "quiet-signal", "Private thread: the carrier wave from Marker 7"],
      ],
      messages: [
        ["day", "10 Spark 312 DR · Berth W-2, Halcyon Ring"],
        ["voss", "Fifth clamp is groaning again. If it seats first try tonight I'm naming it.", { time: "08:14", id: "clamp" }],
        ["ilori", "You named the last one. It was a word I can't put in a medical log.", { time: "08:16", reply: "clamp", react: { "😂": ["voss", "bellwether"] } }],
        ["bellwether", "For the record, the clamp is not groaning. That is the sound it makes when it is being optimistic.", { time: "08:17" }],
        ["rook", "Everyone aboard by 14:00, we leave in six hours. Whoever finds coffee that isn't mud gets the good bunk.", { time: "08:30", id: "sixhours", react: { "☕": ["voss", "ilori"] } }],
        ["system", "Captain Tamsin Rook pinned a message."],
        ["bellwether", "Captain. The carrier wave from Lane Marker 7 is still running. Three short, one long. Nineteen hours without a single error.", { time: "09:02", channel: "quiet", id: "wave" }],
        ["rook", "And the name?", { time: "09:03", channel: "quiet", reply: "wave" }],
        ["bellwether", "Still mine. The old one. I would prefer it did not go in general.", { time: "09:05", channel: "quiet" }],
        ["rook", "Then it stays here. Plot me the dead lane past Marker 5, and don't file it with the Combine.", { time: "09:07", channel: "quiet", react: { "✅": ["bellwether"] } }],
        ["system", "Captain Tamsin Rook added Sixfold Quiet to #quiet-signal.", { channel: "quiet" }],
        ["sixfold", "Ool, little ship. Marker 7 was lit when I was young. Some things that go dark are only waiting.", { time: "11:40", channel: "quiet", react: { "🕯️": ["bellwether"] } }],
        ["ilori", "Med-gel restocked. Tea also restocked, which is the more important cargo.", { time: "13:30" }],
        ["voss", "Combine tower just came back. Departure clearance DENIED. \"Director's orders.\"", { time: "13:51", channel: "bridge", id: "denied", react: { "😠": ["ilori"], "🙄": ["bellwether"] } }],
        ["ilori", "Castellane. Of course it is. Captain?", { time: "13:52", channel: "bridge", reply: "denied" }],
        ["rook", "Voss. Take us out.", { time: "13:52", channel: "bridge", id: "takeout", react: { "🚀": ["voss", "bellwether"] } }],
        ["voss", "Oh, I love this job.", { time: "13:53", channel: "bridge", reply: "takeout" }],
        ["bellwether", "Undocking. Clamps one through four released. Clamp five is thinking about it.", { time: "13:54", channel: "bridge" }],
        ["bellwether", "Clamp five released. I would like it noted that I was right about the optimism.", { time: "13:55", channel: "bridge", edited: true, react: { "🔧": ["voss"] } }],
        ["day", "11 Spark 312 DR · Cinder approach", { channel: "bridge" }],
        ["voss", "Drive's running hot. Two more folds, maybe three, before she needs a real engineer.", { time: "24:10", channel: "bridge", id: "hot" }],
        ["ilori", "We don't have a real engineer. We have you and a torque wrench.", { time: "24:12", channel: "bridge", reply: "hot", react: { "💀": ["rook"] } }],
      ],
    });
    await w.worldGraph({ key: "driftgraph", title: "Powers of the Drift (graph)", hideDocs: true });
    await w.clocks({
      key: "beaconclocks",
      title: "The Hollow Beacon",
      clocks: [
        { name: "Signal decoded", segments: 6, filled: 3, color: "#c084fc", card: "quietsignal" },
        { name: "The Combine gets there first", segments: 8, filled: 5, color: "#f87171", card: "combine" },
        { name: "The Lark's drive gives out", segments: 4, filled: 2, color: "#f97316", card: "lark" },
        { name: "Bellwether remembers", segments: 6, filled: 4, color: "#7dd3fc", card: "bellwether", note: "Each fold closer to Marker 7 fills one." },
      ],
    });
    w.appendBlocks("lark", [{ title: "Ship status", tool: "radar-chart", data: radarData("#f97316", [["Hull", 6], ["Drive", 4], ["Sensors", 8], ["Cargo", 5], ["Morale", 7], ["Debt", 10]]) }]);
    w.appendBlocks("lark", [{ title: "Shipnet", embed: "shipnet" }]);
    w.toolsTour("welcome", {
      notes: {
        embed: "An audio file from the world's media.",
        chat: "The Lark's shipnet: crew chatter, bridge traffic and a private thread about the Quiet Signal.",
        "trade-routes": "Dead lanes carry the richest cargo — and lose the most ships.",
      },
    });

    const r = await w.finish({
      wiki: { visibility: "unlisted", layout: "default", title: "The Cinder Drift Databank", description: "Crew files, star charts and sector history for the Cinder Drift.", featured: ["welcome", "rook", "lark", "halcyon"], banner: true, colorPreset: "abyss" },
    });
    return { worldId: w.worldId, ...r };
  },
};

export default def;
