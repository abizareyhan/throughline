// Sample world — Historical kit: "The Chronicle of Vellmark" (original, fictional city and people).
import { SampleWorld, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

/** Dedent template-literal markup so bullets / headings start at column 0. */
const dd = (s: string) => s.replace(/^[ \t]+/gm, "").trim();

/**
 * The Reckoning of Vellmark: years of Grace until the Bridge Charter (1390), then Charter Years.
 * Era mode counts years from 0, so absolute year 1388 reads "1388 YG" and 1395 reads "5 CY".
 */
const VELLMARK = {
  id: "reckoning-of-vellmark",
  name: "Reckoning of Vellmark",
  hoursPerDay: 24,
  months: [
    ["Wintermonth", 31],
    ["Candlemonth", 28],
    ["Lentmonth", 31],
    ["Seedmonth", 30],
    ["Blossommonth", 31],
    ["Haymonth", 30],
    ["Harvestmonth", 31],
    ["Reapmonth", 31],
    ["Winemonth", 30],
    ["Slaughtermonth", 31],
    ["Fogmonth", 30],
    ["Yulemonth", 31],
  ].map(([name, days]) => ({ name, days })),
  suffixBefore: "",
  suffixAfter: "",
  mode: "eras",
  eras: [
    { id: "grace", name: "Years of Grace", suffix: "YG", length: 1390 },
    { id: "charter", name: "Charter Years", suffix: "CY", length: null },
  ],
};

const ARMS_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 460" width="400" height="460"><rect width="400" height="460" fill="#f3ead7"/><path d="M80 60 H320 V240 Q320 380 200 430 Q80 380 80 240 Z" fill="#7f1d1d" stroke="#3b2f22" stroke-width="6"/><path d="M80 250 H320" stroke="#e7c873" stroke-width="10"/><path d="M110 330 Q200 250 290 330" fill="none" stroke="#e7c873" stroke-width="12"/><path d="M125 330 V360 M200 290 V360 M275 330 V360" stroke="#e7c873" stroke-width="8"/><path d="M170 110 h60 v90 h-60 z M165 100 h14 v14 h-14 z M193 100 h14 v14 h-14 z M221 100 h14 v14 h-14 z" fill="#e7c873"/><text x="200" y="452" text-anchor="middle" font-family="Georgia, serif" font-size="18" fill="#3b2f22" font-style="italic">Tower over bridge, gules and or</text></svg>`;

const SEAL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 320" width="320" height="320"><rect width="320" height="320" fill="#efe4cf"/><circle cx="160" cy="160" r="120" fill="#9f1239"/><circle cx="160" cy="160" r="100" fill="none" stroke="#fecdd3" stroke-width="3"/><path d="M95 190 Q160 120 225 190" fill="none" stroke="#fecdd3" stroke-width="8"/><path d="M110 190 V210 M160 160 V210 M210 190 V210" stroke="#fecdd3" stroke-width="6"/><path d="M60 200 Q160 230 260 200" fill="none" stroke="#fecdd3" stroke-width="3"/><text x="160" y="120" text-anchor="middle" font-family="Georgia, serif" font-size="15" fill="#fecdd3" letter-spacing="3">SIGILLVM PONTIS</text></svg>`;

/** Indonesian labels for the kit's "Reliability" select on sources (values stay canonical). */
const RELIABILITY_ID = { name: "Keandalan", options: { Primary: "Primer", Secondary: "Sekunder", Legendary: "Legendaris", Disputed: "Diperdebatkan" } };

const def: SampleDef = {
  kit: "historical",
  name: "The Chronicle of Vellmark",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "historical",
      name: "The Chronicle of Vellmark",
      description: "A walled river city, a weavers' revolt and the charter signed on a bridge — Vellmark, 1369 to 1402.",
      genres: ["Historical"],
      palette: { hue: 25, sat: 45, light: 55, dark: 16, motif: "bars", font: "Georgia, serif" },
      theme: "parchment",
      iconGlyph: "V",
    });
    await w.languages(["id"]);
    await w.vocabulary("id", { timeline: { one: "Kronik", many: "Kronik" } });
    await w.calendar(VELLMARK);

    // ── Cards ───────────────────────────────────────────────────────────────
    await w.cards([
      // people
      {
        key: "adelheid",
        title: "Countess Adelheid Vell",
        type: "Ruler",
        aliases: ["Adelheid", "the Countess"],
        folder: "House Vell",
        props: { Born: "1338 YG", Died: "1 CY (1391)", Title: "Countess of the Ambrel March", Allegiance: ["@housevell"] },
        i18n: {
          id: {
            title: "Countess Adelheid Vell",
            aliases: ["Adelheid", "sang Countess"],
            props: { Title: { name: "Gelar", value: "Countess Perbatasan Ambrel" } },
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Memerintah [[march|Perbatasan Ambrel]] sejak suaminya wafat pada 1359 hingga putranya, [[otmar]], cukup umur. Pelindung sang penulis kronik [[anselm]], pembangun Gerbang Bendung, dan satu-satunya anggota keluarga Vell yang pernah dipercaya para penenun.",
              },
              Life: {
                title: "Riwayat Hidup",
                text: "- 1357 YG — menikah dengan Konrad Vell\n- 1359 YG — menjanda; memerintah sebagai wali bagi [[otmar]]\n- 1369–70 YG — membiarkan gerbang kota tetap terbuka sepanjang [[grey]]\n- 1381 YG — menyerahkan kekuasaan kepada Otmar; menyepi di kompleks [[cathedral]]",
              },
              Legacy: { title: "Warisan", text: "Dikenang dalam [[chronicle|kronik Anselm]] sebagai *sang Countess yang tetap tinggal*." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Ruled the [[march|Ambrel March]] from her husband's death in 1359 until her son [[otmar]] came of age. Patron of the chronicler [[anselm]], builder of the Weir Gate, and the only Vell the weavers ever trusted." },
          { title: "Life", text: dd(`- 1357 YG — marries Konrad Vell
          - 1359 YG — widowed; rules as regent for [[otmar]]
          - 1369–70 YG — keeps the city gates open through [[grey]]
          - 1381 YG — hands the county to Otmar; retires to the [[cathedral]] close`) },
          { title: "Legacy", text: "Remembered in [[chronicle|Anselm's chronicle]] as *the Countess who stayed*." },
        ],
      },
      {
        key: "otmar",
        title: "Count Otmar Vell",
        type: "Ruler",
        aliases: ["Otmar", "the Count"],
        folder: "House Vell",
        props: { Born: "1361 YG", Title: "Count of the Ambrel March", Allegiance: ["@housevell"] },
        i18n: {
          id: {
            title: "Count Otmar Vell",
            aliases: ["Otmar", "sang Count"],
            props: { Title: { name: "Gelar", value: "Count Perbatasan Ambrel" } },
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Putra [[adelheid]]. Menumpas [[rising|Pemberontakan Penenun]] pada 1382, kalah dalam pertempuran [[harlenbattle|Arungan Harlen]] pada 1388, dan melepaskan hak bea kota lewat [[charterdoc|Piagam Jembatan]] pada 1390 demi mempertahankan wilayahnya.",
              },
              Profile: { title: "Profil" },
              Life: { title: "Riwayat Hidup", text: "Kejam saat menang, sabar saat kalah. Anselm menyebutnya *orang yang tidak kalah, hanya menunggu*." },
              Legacy: { title: "Warisan", text: "Keluarga Vell masih memerintah Perbatasan itu dua generasi lagi. Mereka tak pernah lagi memerintah [[vellmark]]." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Son of [[adelheid]]. Crushed the [[rising|Weavers' Rising]] in 1382, lost the battle of [[harlenbattle|Harlen Ford]] in 1388, and signed away the city's tolls in the [[charterdoc|Bridge Charter]] of 1390 to keep his county." },
          { title: "Profile", tool: "radar-chart", data: { max: 10, color: "#7f1d1d", axes: [["Martial", 7], ["Piety", 4], ["Learning", 5], ["Cunning", 8], ["Wealth", 6], ["Popularity", 2]].map(([label, value], i) => ({ id: `a${i}`, label, value })) } },
          { title: "Life", text: "Harsh in victory, patient in defeat. Anselm calls him *a man who has not lost, only waited*." },
          { title: "Legacy", text: "The Vells ruled the March for two more generations. They never ruled [[vellmark]] again." },
        ],
      },
      {
        key: "anselm",
        title: "Brother Anselm of Rade",
        type: "Scholar",
        aliases: ["Anselm"],
        props: { Born: "1342 YG", Died: "12 CY (1402)", Title: "Chronicler of the Chapter", Allegiance: ["@chapter"] },
        i18n: {
          id: {
            title: "Bruder Anselm dari Rade",
            aliases: ["Anselm"],
            props: { Title: { name: "Gelar", value: "Penulis kronik Kapitel" } },
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Kanonik [[chapter|Kapitel Santa Ysolde]] dan penulis [[chronicle|Kronik Anselm]], sumber utama kita untuk masa ini. Ia menulis di bawah perlindungan [[adelheid]], dan itu kentara sekali.",
              },
              Life: { title: "Riwayat Hidup", text: "Lahir di sebuah desa penggilingan di hulu sungai; masuk Kapitel pada usia dua belas; menjaga perpustakaannya selama empat puluh tahun." },
              Legacy: { title: "Warisan", text: "Setiap sejarah Vellmark yang ditulis sesudahnya, disadari atau tidak, adalah tafsir atas Anselm." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Canon of the [[chapter|Chapter of Saint Ysolde]] and author of [[chronicle|the Chronicle of Anselm]], our main source for the period. Wrote under the patronage of [[adelheid]], and it shows." },
          { title: "Life", text: "Born in a mill village upriver; entered the Chapter at twelve; kept its library for forty years." },
          { title: "Legacy", text: "Every later history of Vellmark is, knowingly or not, a commentary on Anselm." },
        ],
      },
      {
        key: "brauer",
        title: "Mechthild Brauer",
        type: "Commoner",
        aliases: ["Mechthild", "the Guildmistress"],
        props: { Born: "1349 YG", Died: "9 CY (1399)", Title: "Guildmistress of the Weavers; first Burgomaster", Allegiance: ["@weavers", "@council"] },
        i18n: {
          id: {
            title: "Mechthild Brauer",
            aliases: ["Mechthild", "sang Ketua Gilda"],
            props: { Title: { name: "Gelar", value: "Ketua Gilda Penenun; wali kota pertama" } },
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Penenun, pengorganisir, dan — setelah 1390 — wali kota pertama [[vellmark]] yang merdeka. Memimpin [[rising|Pemberontakan Penenun]] pada 1382, mempertahankan [[bridge|Jembatan Ambrel]] pada 1388, dan menulis [[letter|surat]] yang sampai sekarang masih diperdebatkan para sejarawan.",
              },
              Profile: { title: "Profil" },
              Life: {
                title: "Riwayat Hidup",
                text: "- 1382 YG — mengibarkan [[banner|Panji Penenun]] dan menggerakkan Kampung Penenun\n- 1382–86 YG — dipenjara di [[keep|Kastel Vell]], lalu dibebaskan\n- 1388 YG — mempertahankan jembatan dalam pertempuran [[harlenbattle|Arungan Harlen]]\n- 1390 YG — memeteraikan [[charterdoc|Piagam]] di atas jembatan",
              },
              Legacy: { title: "Warisan", text: "Patungnya berdiri di depan [[clothhall|Balai Kain]]. Wajahnya sama sekali tidak mirip; tak seorang pun yang mengenalnya mau duduk menjadi model bagi pematungnya." },
              "Disputed parentage": {
                title: "Asal-usul yang diperdebatkan",
                text: "[[letter|Surat itu]] menyatakan bahwa ia anak di luar nikah Konrad Vell — yang berarti ia saudari seayah [[otmar]]. ||Anselm sama sekali tidak pernah menyebut siapa ayahnya.||",
              },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Weaver, organiser and — after 1390 — the first Burgomaster of free [[vellmark]]. Led the [[rising|Weavers' Rising]] of 1382, held the [[bridge|Ambrel Bridge]] in 1388, and wrote the [[letter]] that historians still argue about." },
          { title: "Profile", tool: "radar-chart", data: { max: 10, color: "#b45309", axes: [["Martial", 5], ["Piety", 6], ["Learning", 6], ["Cunning", 9], ["Wealth", 3], ["Popularity", 9]].map(([label, value], i) => ({ id: `a${i}`, label, value })) } },
          { title: "Life", text: dd(`- 1382 YG — raises the [[banner|Weavers' Banner]] and the Weavers' Quarter
          - 1382–86 YG — imprisoned in [[keep|Castle Vell]], then released
          - 1388 YG — holds the bridge at [[harlenbattle|Harlen Ford]]
          - 1390 YG — seals the [[charterdoc|Charter]] on the bridge`) },
          { title: "Legacy", text: "Her statue stands in front of the [[clothhall|Cloth Hall]]. It looks nothing like her; nobody who knew her would sit for it." },
          { title: "Disputed parentage", text: "The [[letter]] claims she was the natural daughter of Konrad Vell — which would make her [[otmar]]'s half-sister. ||Anselm never names her father at all.||", collapsed: true },
        ],
      },
      {
        key: "stamm",
        title: "Gerlach Stamm",
        type: "Soldier",
        aliases: ["Captain Stamm"],
        props: { Born: "c. 1345 YG", Died: "1388 YG", Title: "Captain of the Grey Company", Allegiance: ["@housevell"] },
        blocks: [
          { title: "Overview", text: "Mercenary captain in the pay of [[housevell|House Vell]]. Put down the [[rising|Weavers' Rising]] in 1382; died holding the ford at [[harlen]] in 1388." },
          { title: "Legacy", text: "The [[inscription|Harlen Ford Stone]] names him first among the fallen. The weavers never forgave him, and never forgot that he died for the city anyway." },
        ],
      },
      {
        key: "varnier",
        title: "Bishop Ludo Varnier",
        type: "Scholar",
        aliases: ["Bishop Varnier"],
        props: { Born: "1330 YG", Died: "1384 YG", Title: "Bishop of Vellmark", Allegiance: ["@chapter"] },
        blocks: [
          { title: "Overview", text: "Bishop through [[grey]] and the [[rising|Weavers' Rising]]. Oversaw the [[reliquary|finding of the Ysolde Reliquary]] in 1374, and sheltered weavers in the [[cathedral]] in 1382." },
          { title: "Legacy", text: "Anselm's teacher, and the reason the Chapter sided — quietly — with the city." },
        ],
      },
      {
        key: "ostrow",
        title: "Hanne Ostrow",
        type: "Commoner",
        aliases: ["Hanne", "the ferrywoman"],
        props: { Born: "c. 1366 YG", Title: "Ferrywoman of the Ambrel", Allegiance: [] },
        blocks: [
          { title: "Overview", text: "Ferrywoman on the Ambrel below the [[bridge|Ambrel Bridge]]. Invented narrator of [[novel|The Ferrywoman's Account]]; not mentioned in any source — which is the point." },
          { title: "Life", text: "Takes [[brauer]] across to the reed-beds the night the [[banner|Weavers' Banner]] is hidden (1382); watches [[harlenbattle|Harlen Ford]] from the bridge (1388)." },
        ],
      },
      // places
      {
        key: "march",
        title: "The Ambrel March",
        type: "Realm",
        aliases: ["the March"],
        props: { "Ruled by": "@housevell" },
        i18n: {
          id: {
            title: "Perbatasan Ambrel",
            aliases: ["Perbatasan"],
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Sebuah wilayah perbatasan di sepanjang Sungai Ambrel, diperintah dari [[keep|Kastel Vell]] oleh [[housevell|Wangsa Vell]]. Wol, gandum, dan bea sungai; tetangga yang bermusuhan di Morvaine, di sebelah utara.",
              },
              Geography: { title: "Geografi", text: "Datar, basah, dan subur: padang rumput tepi sungai, rawa-rawa dedalu, dan satu arungan yang baik di [[harlen]]." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "A border county along the river Ambrel, ruled from [[keep|Castle Vell]] by [[housevell|House Vell]]. Wool, grain and river tolls; hostile neighbours in Morvaine to the north." },
          { title: "Geography", text: "Flat, wet and fertile: water-meadows, willow carrs and one good ford at [[harlen]]." },
        ],
      },
      {
        key: "vellmark",
        title: "Vellmark",
        type: "City",
        props: { "Part of": "@march", "Ruled by": "@council" },
        i18n: {
          id: {
            title: "Vellmark",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Kota sungai bertembok dengan sekitar sebelas ribu jiwa, pusat kekuasaan [[housevell|Wangsa Vell]] dan — sejak 1390 — kota merdeka di bawah [[council|Dewan Sembilan]]. Dibangun di atas kain.",
              },
              Arms: { title: "Lambang", caption: "Lambang kota setelah 1390: menara Vell di atas jembatan Ambrel." },
              Geography: {
                title: "Geografi",
                text: "Tembok berbentuk lonjong mengelilingi pasar di tengah kota, dengan [[keep|kastel]] di barat laut, [[cathedral]] di timur, dan Kampung Penenun di tenggara, di tepi sungai.",
              },
              History: { title: "Sejarah", text: "Lihat [[timeline|Kronik]] dan [[citymap|denah kota]]." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Walled river city of about eleven thousand souls, seat of [[housevell|House Vell]] and — from 1390 — a free city under the [[council|Council of Nine]]. Built on cloth." },
          { title: "Arms", media: { svg: ARMS_SVG, caption: "Arms of the city after 1390: the Vell tower set over the Ambrel bridge." } },
          { title: "Geography", text: "An oval of walls around a central market, with [[keep|the keep]] in the north-west, [[cathedral]] to the east, and the Weavers' Quarter in the south-east by the river." },
          { title: "History", text: "See [[timeline|the Chronicle]] and [[citymap|the city plan]]." },
        ],
      },
      {
        key: "keep",
        title: "Castle Vell",
        type: "Building",
        aliases: ["the keep"],
        parent: "vellmark",
        props: { "Part of": "@vellmark", "Ruled by": "@housevell" },
        i18n: {
          id: {
            title: "Kastel Vell",
            aliases: ["kastel"],
            blocks: {
              Overview: { title: "Ringkasan", text: "Menara benteng batu berdenah persegi di balik tembok barat laut. Kediaman para Count; penjara [[brauer]] dari 1382 hingga 1386." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Square stone keep inside the north-west wall. Seat of the counts; prison of [[brauer]] from 1382 to 1386." },
        ],
      },
      {
        key: "cathedral",
        title: "Cathedral of Saint Ysolde",
        type: "Building",
        parent: "vellmark",
        props: { "Part of": "@vellmark", "Ruled by": "@chapter" },
        i18n: {
          id: {
            title: "Katedral Santa Ysolde",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Katedral berdenah salib di sebelah timur pasar, rumah bagi [[chapter|Kapitel Santa Ysolde]] dan [[reliquaryobj|Relikuarium Ysolde]]. Lonceng-loncengnya menandai pergantian jam dalam setiap peristiwa di kronik ini.",
              },
              History: { title: "Sejarah", text: "Menjadi tempat suaka bagi para penenun selama [[rising|Pemberontakan Penenun]], atas perintah Uskup [[varnier|Varnier]]." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Cruciform cathedral east of the market, home of the [[chapter|Chapter of Saint Ysolde]] and the [[reliquaryobj|Ysolde Reliquary]]. Its bells rang the hour through every event in this chronicle." },
          { title: "History", text: "Sanctuary for weavers during the [[rising|Weavers' Rising]], on the orders of Bishop [[varnier]]." },
        ],
      },
      {
        key: "clothhall",
        title: "The Cloth Hall",
        type: "Building",
        parent: "vellmark",
        props: { "Part of": "@vellmark", "Ruled by": "@council" },
        i18n: {
          id: {
            title: "Balai Kain",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Balai pasar berbentuk bundar di jantung kota, tempat kain diukur dan diberi segel. Tempat bersidang [[council|Dewan Sembilan]] dan [[weavers|Gilda Penenun]].",
              },
              History: { title: "Sejarah", text: "Diserbu para penenun pada pagi hari [[rising|Pemberontakan Penenun]]." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Round market hall at the city's heart, where cloth was measured and sealed. Seat of the [[council|Council of Nine]] and the [[weavers|Weavers' Guild]]." },
          { title: "History", text: "Stormed by the weavers on the morning of the [[rising|Weavers' Rising]]." },
        ],
      },
      {
        key: "bridge",
        title: "The Ambrel Bridge",
        type: "Building",
        parent: "vellmark",
        props: { "Part of": "@vellmark", "Ruled by": "@council" },
        i18n: {
          id: {
            title: "Jembatan Ambrel",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Jembatan batu berlengkung lima yang membawa jalan selatan melintasi Sungai Ambrel. Bea yang dipungut di sana membiayai tembok kota; pertahanannya pada 1388 menebus kemerdekaan kota.",
              },
              History: { title: "Sejarah", text: "[[charterdoc|Piagam Jembatan]] dimeteraikan di puncak lengkungnya pada 1 Seedmonth 1390. Lihat [[bridgeright]]." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Five-arched stone bridge carrying the south road over the Ambrel. Its tolls paid for the walls; its defence in 1388 paid for the city's freedom." },
          { title: "History", text: "The [[charterdoc|Bridge Charter]] was sealed on its crown on 1 Seedmonth 1390. See [[bridgeright]]." },
        ],
      },
      {
        key: "harlen",
        title: "Harlen Ford",
        type: "Battlefield",
        props: { "Part of": "@march" },
        i18n: {
          id: {
            title: "Arungan Harlen",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Satu-satunya titik Sungai Ambrel yang bisa diarungi dalam jarak sepuluh mil, di sebelah barat kota. Di puncak musim panas, orang bisa menyeberanginya sambil berjalan kaki.",
              },
              History: { title: "Sejarah", text: "Lokasi [[harlenbattle|pertempuran tahun 1388]]. [[inscription|Batu Arungan Harlen]] berdiri di tepi selatannya." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "The only fordable crossing of the Ambrel for ten miles, west of the city. Crossable at a walk in high summer." },
          { title: "History", text: "Site of the [[harlenbattle|battle of 1388]]. The [[inscription|Harlen Ford Stone]] stands on the south bank." },
        ],
      },
      // institutions
      {
        key: "housevell",
        title: "House Vell",
        type: "Dynasty",
        props: { Founded: "1211 YG", Seat: "@keep", Head: "@otmar" },
        i18n: {
          id: {
            title: "Wangsa Vell",
            blocks: {
              Overview: { title: "Ringkasan", text: "Para Count penguasa [[march|Perbatasan Ambrel]] sejak 1211. Kaya tanah, miskin uang, dan kian bergantung pada bea [[vellmark]]." },
              Structure: { title: "Struktur", text: "Sang Count, rumah tangga berisi empat puluh orang, sebuah kompi bayaran (Kompi Kelabu pimpinan [[stamm]]), dan sepupu yang tak terhitung banyaknya." },
              "Family tree": { title: "Silsilah keluarga" },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Counts of the [[march|Ambrel March]] since 1211. Rich in land, poor in coin, and increasingly dependent on [[vellmark]]'s tolls." },
          { title: "Structure", text: "The count, a household of forty, a hired company ([[stamm]]'s Grey Company) and a great many cousins." },
          { title: "Family tree", embed: "tree" },
        ],
      },
      {
        key: "council",
        title: "The Council of Nine",
        type: "State",
        props: { Founded: "1301 YG", Seat: "@clothhall", Head: "@brauer" },
        i18n: {
          id: {
            title: "Dewan Sembilan",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Dewan yang memerintah kota: enam saudagar, dua ketua gilda, dan satu orang utusan sang Count — sampai 1390, ketika kursi sang Count diserahkan kepada [[weavers|Gilda Penenun]].",
              },
              History: { title: "Sejarah", text: "Selama sembilan puluh tahun hanya badan penasihat; menjadi pemerintah sejak hari [[charterdoc|Piagam]] dimeteraikan." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "The city's governing council: six merchants, two guild masters and a count's man — until 1390, when the count's seat went to the [[weavers|Weavers' Guild]]." },
          { title: "History", text: "An advisory body for ninety years; a government from the day of the [[charterdoc|Charter]]." },
        ],
      },
      {
        key: "chapter",
        title: "The Chapter of Saint Ysolde",
        type: "Church",
        props: { Founded: "1144 YG", Seat: "@cathedral", Head: "@varnier" },
        i18n: {
          id: {
            title: "Kapitel Santa Ysolde",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Para kanonik katedral [[vellmark]]: penjaga [[reliquaryobj|relikuarium]], perpustakaan, dan — melalui [[anselm]] — ingatan kota.",
              },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "The cathedral canons of [[vellmark]]: keepers of the [[reliquaryobj|reliquary]], the library and — through [[anselm]] — the city's memory." },
        ],
      },
      {
        key: "weavers",
        title: "The Weavers' Guild",
        type: "Guild",
        props: { Founded: "1288 YG", Seat: "@clothhall", Head: "@brauer" },
        i18n: {
          id: {
            title: "Gilda Penenun",
            blocks: {
              Overview: { title: "Ringkasan", text: "Gilda terbesar di kota: penenun, pengempa kain, dan pencelup — sepertiga kaum pekerja Vellmark." },
              Structure: {
                title: "Struktur",
                text: "Para master, para tukang, dan murid magang yang tak terhitung banyaknya, yang bercakap dalam [[cant|Sandi Ambrel]] setiap kali para master tidak mendengarkan.",
              },
              History: { title: "Sejarah", text: "Bangkit pada 1382, mempertahankan jembatan pada 1388, memenangkan satu kursi di [[council|Dewan Sembilan]] pada 1390." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "The largest guild in the city: weavers, fullers and dyers, a third of Vellmark's working people." },
          { title: "Structure", text: "Masters, journeymen and a great many apprentices who speak [[cant|Ambrel Cant]] when the masters aren't listening." },
          { title: "History", text: "Rose in 1382, held the bridge in 1388, won a seat on the [[council|Council of Nine]] in 1390." },
        ],
      },
      // events
      {
        key: "grey",
        title: "The Grey Summer",
        type: "Event",
        props: { Date: "Haymonth 1369 – Winemonth 1370 YG", Location: "@vellmark", Participants: ["@adelheid", "@varnier", "@chapter"] },
        i18n: {
          id: {
            title: "Musim Panas Kelabu",
            blocks: {
              Summary: {
                title: "Ringkasan",
                text: "Wabah yang barangkali menewaskan satu dari lima penduduk kota. [[adelheid]] menjaga pasar tetap buka; [[varnier]] menjaga pintu katedral tetap terbuka. Anselm kehilangan kedua saudara laki-lakinya.",
              },
              Aftermath: { title: "Akibat", text: "Tenaga kerja menjadi langka dan upah naik — sampai Dewan membekukannya pada 1380. Para penenun tidak lupa." },
            },
          },
        },
        blocks: [
          { title: "Summary", text: "A pestilence that killed perhaps one in five of the city. [[adelheid]] kept the markets open; [[varnier]] kept the cathedral open. Anselm lost both his brothers." },
          { title: "Aftermath", text: "Labour grew scarce and wages rose — until the Council froze them in 1380. The weavers remembered." },
        ],
      },
      {
        key: "reliquary",
        title: "Finding of the Ysolde Reliquary",
        type: "Discovery",
        props: { Date: "Blossommonth 1374 YG", Location: "@cathedral", Participants: ["@varnier", "@anselm", "@chapter"] },
        blocks: [
          { title: "Summary", text: "Masons repairing the cathedral crypt found a sealed silver casket said to hold the veil of Saint Ysolde. Pilgrims followed, and pilgrims pay tolls." },
          { title: "Causes", text: "Earth movement after the floods of 1373." },
          { title: "Aftermath", text: "The [[reliquaryobj|reliquary]] made the Chapter rich — and gave it a reason to want the bridge tolls lowered." },
        ],
      },
      {
        key: "rising",
        title: "The Weavers' Rising",
        type: "Revolution",
        props: { Date: "11 Lentmonth 1382 YG", Location: "@clothhall", Participants: ["@brauer", "@weavers", "@otmar", "@stamm"] },
        i18n: {
          id: {
            title: "Pemberontakan Penenun",
            blocks: {
              Summary: {
                title: "Ringkasan",
                text: "Saat fajar, para penenun berbaris keluar dari kampung mereka di belakang sebuah [[banner|panji]] yang selama ini disembunyikan, merebut [[clothhall|Balai Kain]], dan menuntut agar pembekuan upah dicabut. Menjelang malam, Kompi Kelabu pimpinan [[stamm]] sudah merebutnya kembali.",
              },
              Causes: { title: "Penyebab", text: "- Pembekuan upah tahun 1380\n- Pajak alat tenun yang baru\n- Penolakan sang Count untuk menemui gilda" },
              Aftermath: { title: "Akibat", text: "Sebelas orang digantung; [[brauer]] dipenjara; panji itu hilang — atau begitulah yang diyakini sang Count." },
            },
          },
        },
        blocks: [
          { title: "Summary", text: "At dawn, the weavers marched from their quarter behind a hidden [[banner]], took the [[clothhall|Cloth Hall]] and demanded the wage freeze be lifted. By evening [[stamm]]'s Grey Company had retaken it." },
          { title: "Causes", text: "- The wage freeze of 1380\n- A new loom tax\n- The Count's refusal to meet the guild" },
          { title: "Aftermath", text: "Eleven hanged; [[brauer]] imprisoned; the banner lost — or so the Count believed." },
        ],
      },
      {
        key: "harlenbattle",
        title: "Battle of Harlen Ford",
        type: "Battle",
        props: { Date: "4 Haymonth 1388 YG", Location: "@harlen", Participants: ["@otmar", "@stamm", "@brauer", "@weavers", "@housevell"] },
        i18n: {
          id: {
            title: "Pertempuran Arungan Harlen",
            blocks: {
              Summary: {
                title: "Ringkasan",
                text: "Pasukan berkuda Morvaine menyeberangi Sungai Ambrel di [[harlen]]. Pasukan sang Count kocar-kacir; [[stamm]] tewas di tengah arungan. Milisi penenun mempertahankan [[bridge|Jembatan Ambrel]] sampai para penyintas selamat masuk ke balik tembok.",
              },
              Causes: { title: "Penyebab", text: "Sengketa perbatasan soal bea sungai, dan musim panas yang sangat kering." },
              Aftermath: { title: "Akibat", text: "Morvaine mundur dalam sebulan. Sang Count berutang nyawa kepada kota, dan kota berniat menagihnya." },
            },
          },
        },
        blocks: [
          { title: "Summary", text: "Morvaine riders crossed the Ambrel at [[harlen]]. The Count's army broke; [[stamm]] died in the ford. The weavers' militia held the [[bridge|Ambrel Bridge]] until the survivors were inside the walls." },
          { title: "Causes", text: "A border quarrel over river tolls, and a very dry summer." },
          { title: "Aftermath", text: "Morvaine withdrew within the month. The Count owed the city his life, and the city meant to collect." },
        ],
      },
      {
        key: "charter",
        title: "The Sealing of the Charter",
        type: "Treaty",
        props: { Date: "1 Seedmonth 1390 YG (0 CY)", Location: "@bridge", Participants: ["@otmar", "@brauer", "@council", "@housevell"] },
        blocks: [
          { title: "Summary", text: "On the crown of the [[bridge|Ambrel Bridge]], [[otmar]] sealed the [[charterdoc|Bridge Charter]] granting [[vellmark]] self-government and its own tolls. The Council declared a new reckoning: Charter Years." },
          { title: "Aftermath", text: "Free Vellmark lasted a hundred and forty years." },
        ],
      },
      // artifacts
      {
        key: "charterdoc",
        title: "The Bridge Charter",
        type: "Artifact",
        props: { Owner: "@council", Made: "1 Seedmonth 1390 YG" },
        i18n: {
          id: {
            title: "Piagam Jembatan",
            blocks: {
              Description: { title: "Deskripsi", text: "Selembar perkamen, 14 pasal, dengan meterai sang Count dan meterai Dewan. Disimpan dalam peti besi di [[clothhall|Balai Kain]]." },
              Provenance: { title: "Asal-usul", text: "Tak pernah meninggalkan kota. Lilin meterainya diperbarui pada tahun 1500-an, itulah sebabnya ia tampak baru." },
            },
          },
        },
        blocks: [
          { title: "Description", text: "A single sheet of vellum, 14 clauses, with the Count's seal and the Council's. Kept in an iron chest in the [[clothhall|Cloth Hall]]." },
          { title: "Provenance", text: "Never left the city. The seal was re-waxed in the 1500s, which is why it looks new." },
        ],
      },
      {
        key: "reliquaryobj",
        title: "Reliquary of Saint Ysolde",
        type: "Artifact",
        props: { Owner: "@chapter", Made: "c. 1150 YG" },
        blocks: [
          { title: "Description", text: "A silver-gilt casket the size of a book, enamelled with a woman holding a bridge. Found in 1374 ([[reliquary]])." },
          { title: "Provenance", text: "Probably made for the cathedral's consecration. ||The veil inside is linen woven in Vellmark around 1370.||" },
        ],
      },
      {
        key: "banner",
        title: "The Weavers' Banner",
        type: "Artifact",
        props: { Owner: "@weavers", Made: "Lentmonth 1382 YG" },
        i18n: {
          id: {
            title: "Panji Penenun",
            blocks: {
              Description: { title: "Deskripsi", text: "Wol biru, sebuah teropong tenun berwarna putih, dan kata-kata *Dengan Tangan Kami Sendiri*. Diperintahkan untuk dibakar pada 1382. Tidak dibakar." },
              Provenance: {
                title: "Asal-usul",
                text: "Disembunyikan di rumpun alang-alang Sungai Ambrel oleh [[brauer]] (diseberangkan oleh [[ostrow]]); diusung di [[bridge|Jembatan Ambrel]] pada 1388; kini tergantung di Balai Kain.",
              },
            },
          },
        },
        blocks: [
          { title: "Description", text: "Blue wool, a white shuttle and the words *By Our Own Hands*. Ordered burned in 1382. Not burned." },
          { title: "Provenance", text: "Hidden in the Ambrel reed-beds by [[brauer]] (ferried by [[ostrow]]); carried at the [[bridge|Ambrel Bridge]] in 1388; hangs in the Cloth Hall today." },
        ],
      },
      // sources
      {
        key: "chronicle",
        title: "The Chronicle of Anselm",
        type: "Chronicle",
        props: { Author: "@anselm", Date: "2–12 CY (1392–1402)", Reliability: "Primary" },
        i18n: {
          id: {
            title: "Kronik Anselm",
            props: { Reliability: RELIABILITY_ID },
            blocks: {
              Summary: {
                title: "Ringkasan",
                text: "Kronik prosa berbahasa Latin tentang [[vellmark]] dari 1359 hingga 1401, ditulis oleh [[anselm]] di perpustakaan [[chapter|Kapitel Santa Ysolde]]. Sumber terlengkap yang kita miliki.",
              },
              "What it tells us": {
                title: "Apa yang diungkapkannya",
                text: "- Catatan hari demi hari tentang [[rising|Pemberontakan Penenun]] dan [[harlenbattle|Arungan Harlen]]\n- Murah hati terhadap [[adelheid]], dingin terhadap [[otmar]]\n- Bungkam soal keluarga [[brauer]] — dan kebungkaman itu mencolok",
              },
            },
          },
        },
        blocks: [
          { title: "Summary", text: "Latin prose chronicle of [[vellmark]] from 1359 to 1401, written by [[anselm]] in the [[chapter|Chapter of Saint Ysolde]] library. Our fullest source." },
          { title: "What it tells us", text: dd(`- A day-by-day account of the [[rising|Weavers' Rising]] and [[harlenbattle|Harlen Ford]]
          - Generous to [[adelheid]], cool towards [[otmar]]
          - Silent on [[brauer]]'s family — conspicuously so`) },
        ],
      },
      {
        key: "letter",
        title: "Letter of Mechthild Brauer to the Council",
        type: "Letter",
        props: { Author: "@brauer", Date: "Fogmonth 1389 YG", Reliability: "Disputed" },
        i18n: {
          id: {
            title: "Surat Mechthild Brauer kepada Dewan",
            props: { Reliability: RELIABILITY_ID },
            blocks: {
              Summary: {
                title: "Ringkasan",
                text: "Sepucuk surat yang meminta Dewan mendukung sebuah piagam, di mana penulisnya menyebut Konrad Vell *ayahku, yang pasti malu melihat kelakuan putranya*.",
              },
              "What it tells us": {
                title: "Apa yang diungkapkannya",
                text: "Jika asli: [[brauer]] adalah saudari seayah [[otmar]], dan Piagam itu sesungguhnya penyelesaian urusan keluarga. Jika palsu: ada seseorang pada tahun 1400-an yang ingin orang memercayainya.",
              },
            },
          },
        },
        blocks: [
          { title: "Summary", text: "A letter asking the Council to back a charter, in which the writer calls Konrad Vell *my father, who would have been ashamed of his son*." },
          { title: "What it tells us", text: "If genuine: that [[brauer]] was [[otmar]]'s half-sister, and the Charter was a family settlement. If forged: that someone in the 1400s wanted it to be." },
        ],
      },
      {
        key: "inscription",
        title: "The Harlen Ford Stone",
        type: "Inscription",
        props: { Date: "1389 YG", Reliability: "Primary" },
        blocks: [
          { title: "Summary", text: "A memorial stone on the south bank at [[harlen]], listing forty-one names beginning with [[stamm]]." },
          { title: "What it tells us", text: "> Here the Grey Company stood in the water. Here the city stood on the bridge.\n\n— the stone's last line, added in 1391" },
        ],
      },
      {
        key: "plan",
        title: "Plan of Vellmark",
        type: "Map",
        props: { Date: "c. 1400", Reliability: "Secondary" },
        blocks: [
          { title: "Summary", text: "A bird's-eye plan of the city drawn for the Council. Basis of [[citymap|our map]]." },
          { title: "What it tells us", text: "Shows the Weavers' Quarter walled off from the rest of the city — a wall that no longer exists and no other source mentions." },
        ],
      },
      // culture & ideas
      {
        key: "ysoldecult",
        title: "The Cult of Saint Ysolde",
        type: "Religion",
        props: { Related: ["@cathedral", "@reliquaryobj", "@chapter"] },
        blocks: [
          { title: "Overview", text: "Local veneration of Ysolde, a legendary ferrywoman-saint who carried pilgrims across the Ambrel for free. Patron of bridges, weavers and anyone who can't pay the toll." },
          { title: "Details", text: "Her feast (1 Seedmonth) became the date of the [[charter|Sealing of the Charter]] — no coincidence." },
        ],
      },
      {
        key: "bridgeright",
        title: "Bridge-right",
        type: "Custom",
        props: { Related: ["@bridge", "@ostrow", "@charterdoc"] },
        i18n: {
          id: {
            title: "Hak Jembatan",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Adat lama bahwa siapa pun boleh menyeberangi [[bridge|Jembatan Ambrel]] tanpa membayar pada hari raya Ysolde. Tukang perahu tambangan seperti [[ostrow]] kehilangan penghasilan sehari setiap tahun, dan tak pernah mengeluh secara tertulis.",
              },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "The old custom that anyone may cross the [[bridge|Ambrel Bridge]] free on Ysolde's feast. Ferrymen like [[ostrow]] lost a day's trade every year, and never complained in writing." },
        ],
      },
      {
        key: "cant",
        title: "Ambrel Cant",
        type: "Language",
        props: { Related: ["@weavers", "@rising"] },
        blocks: [
          { title: "Overview", text: "A weavers' trade-jargon built from loom terms and backwards words, used to organise the [[rising|Weavers' Rising]] under the noses of the Count's men." },
          { title: "Details", text: "- *to warp* — to gather\n- *the shuttle flies* — tonight\n- *weft-cut* — informer" },
        ],
      },
      {
        key: "secret",
        title: "Author's Secret: Who Opened the Gate",
        type: "Idea",
        hidden: true,
        props: { Related: ["@harlenbattle", "@otmar", "@brauer", "@stamm"] },
        i18n: {
          id: {
            title: "Rahasia Pengarang: Siapa yang Membuka Gerbang",
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "!secret Dalam novel, pasukan berkuda Morvaine dibiarkan menyeberangi Arungan Harlen oleh pengurus istana [[otmar]] sendiri, yang dibayar agar pertempuran itu kalah sehingga sang Count bisa menyalahkan kota dan merampas bea-beanya. [[stamm]] mengetahuinya dan mati karenanya.",
              },
              Details: { title: "Rincian", text: "Satu-satunya petunjuk dalam sumber-sumber: tembok misterius pada [[plan|denah kota]] — dibangun untuk mengurung para penenun, bukan untuk menahan musuh." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "!secret In the novel, the Morvaine riders were let across Harlen Ford by [[otmar]]'s own steward, paid to lose the battle so the Count could blame the city and seize its tolls. [[stamm]] found out and died for it." },
          { title: "Details", text: "The only hint in the sources: [[plan|the plan]]'s mysterious wall — built to keep the weavers in, not the enemy out." },
        ],
      },
    ]);

    // ── City plan ───────────────────────────────────────────────────────────
    await w.imageMap({
      key: "citymap",
      title: "Vellmark, c. 1400",
      i18n: { id: { title: "Vellmark, sekitar 1400" } },
      template: "walled-hold",
      layers: ["1382 Rising", "1388 Siege"],
      pins: [
        { at: [0.37, 0.34], label: "Castle Vell", card: "keep", icon: "castle", color: "#7f1d1d", size: "lg", i18n: { id: "Kastel Vell" } },
        { at: [0.59, 0.43], label: "Cathedral of Saint Ysolde", card: "cathedral", icon: "church", color: "#6d28d9", i18n: { id: "Katedral Santa Ysolde" } },
        { at: [0.5, 0.48], label: "The Cloth Hall", card: "clothhall", icon: "landmark", color: "#b45309", size: "lg", i18n: { id: "Balai Kain" } },
        { at: [0.5, 0.7], label: "The Ambrel Bridge", card: "bridge", icon: "waves-horizontal", color: "#1d4ed8", i18n: { id: "Jembatan Ambrel" } },
        { at: [0.515, 0.155], label: "North Gate (Morvaine road)", icon: "door-open", color: "#57534e", size: "sm", i18n: { id: "Gerbang Utara (jalan ke Morvaine)" } },
        { at: [0.248, 0.49], label: "Weir Gate", card: "adelheid", icon: "door-open", color: "#57534e", size: "sm", i18n: { id: "Gerbang Bendung" } },
        { at: [0.15, 0.66], label: "Harlen Ford", card: "harlen", icon: "swords", color: "#991b1b", layer: "1388 Siege", i18n: { id: "Arungan Harlen" } },
        { at: [0.86, 0.72], label: "Ostrow's ferry landing", card: "ostrow", icon: "sailboat", color: "#0e7490", i18n: { id: "Tambatan perahu tambangan Ostrow" } },
        { at: [0.66, 0.6], label: "Weavers' muster", card: "rising", icon: "flag", color: "#b91c1c", layer: "1382 Rising", i18n: { id: "Titik kumpul penenun" } },
      ],
      zones: [
        { points: [[0.6, 0.5], [0.77, 0.5], [0.72, 0.7], [0.6, 0.76], [0.55, 0.63]], label: "Weavers' Quarter", card: "weavers", color: "#b45309", opacity: 0.25, pattern: "hatch", i18n: { id: "Kampung Penenun" } },
        { points: [[0.33, 0.29], [0.42, 0.29], [0.42, 0.4], [0.33, 0.4]], label: "Keep ward", card: "housevell", color: "#7f1d1d", opacity: 0.2, i18n: { id: "Lingkungan kastel" } },
        { points: [[0.555, 0.37], [0.635, 0.37], [0.635, 0.48], [0.555, 0.48]], label: "Cathedral close", card: "chapter", color: "#6d28d9", opacity: 0.2, pattern: "dots", i18n: { id: "Kompleks katedral" } },
      ],
      paths: [
        { points: [[0.66, 0.6], [0.58, 0.53], [0.5, 0.48], [0.43, 0.41], [0.38, 0.35]], label: "March of the Rising, 1382", card: "rising", color: "#b91c1c", width: 5, dash: "dashed", layer: "1382 Rising", i18n: { id: "Barisan Pemberontakan, 1382" } },
        { points: [[0.08, 0.5], [0.15, 0.62], [0.3, 0.84], [0.5, 0.9], [0.7, 0.87], [0.86, 0.76]], label: "Morvaine siege lines, 1388", card: "harlenbattle", color: "#1f2937", width: 3, dash: "dotted", layer: "1388 Siege", i18n: { id: "Garis kepungan Morvaine, 1388" } },
        { points: [[0.5, 0.6], [0.5, 0.79], [0.36, 0.76], [0.18, 0.67]], label: "Relief across the bridge", card: "harlenbattle", color: "#1d4ed8", width: 4, layer: "1388 Siege", i18n: { id: "Bala bantuan lewat jembatan" } },
      ],
      labels: [
        { at: [0.5, 0.06], text: "VELLMARK", size: "lg", color: "#3b2f22", font: "Cinzel", bold: true },
        { at: [0.12, 0.72], text: "River Ambrel", size: "md", color: "#1e3a5f", italic: true, rotation: -3, i18n: { id: "Sungai Ambrel" } },
        { at: [0.9, 0.66], text: "River Ambrel", size: "sm", color: "#1e3a5f", italic: true, rotation: -4, i18n: { id: "Sungai Ambrel" } },
        { at: [0.3, 0.92], text: "Harlen meadows", size: "sm", color: "#3f3f2a", italic: true, layer: "1388 Siege", i18n: { id: "Padang rumput Harlen" } },
      ],
    });

    // ── The Chronicle (timeline with eras) ──────────────────────────────────
    await w.timeline({
      key: "timeline",
      title: "The Chronicle of Vellmark",
      i18n: { id: { title: "Kronik Vellmark" } },
      calendar: VELLMARK,
      granularity: "year",
      lanes: ["House Vell", "City & guilds", "Church", "War"],
      items: [
        { type: "age", title: "Regency of Adelheid", start: { year: 1359 }, end: { year: 1381 }, color: "#b91c1c", icon: "crown", cards: ["adelheid"], lane: "House Vell", i18n: { id: { title: "Masa perwalian Adelheid" } } },
        { type: "age", title: "Count Otmar", start: { year: 1381 }, end: { year: 1402 }, color: "#7f1d1d", icon: "crown", cards: ["otmar"], lane: "House Vell", i18n: { id: { title: "Masa Count Otmar" } } },
        { type: "age", title: "The Grey Summer", start: { year: 1369, month: 6 }, end: { year: 1370, month: 9 }, color: "#57534e", icon: "skull", cards: ["grey"], lane: "City & guilds", i18n: { id: { title: "Musim Panas Kelabu" } } },
        { title: "Reliquary found", start: { year: 1374, month: 5 }, color: "#6d28d9", icon: "gem", cards: ["reliquary", "reliquaryobj"], lane: "Church", i18n: { id: { title: "Relikuarium ditemukan" } } },
        { title: "Wage freeze", start: { year: 1380, month: 10 }, color: "#a16207", icon: "scale", cards: ["council"], lane: "City & guilds", i18n: { id: { title: "Pembekuan upah" } } },
        { title: "The Weavers' Rising", start: { year: 1382, month: 3, day: 11 }, color: "#dc2626", icon: "flag", cards: ["rising", "brauer", "banner"], lane: "City & guilds", i18n: { id: { title: "Pemberontakan Penenun" } } },
        { title: "Death of Bishop Varnier", start: { year: 1384, month: 2 }, color: "#7c3aed", icon: "church", cards: ["varnier"], lane: "Church", i18n: { id: { title: "Wafatnya Uskup Varnier" } } },
        { title: "Battle of Harlen Ford", start: { year: 1388, month: 6, day: 4 }, color: "#1f2937", icon: "swords", cards: ["harlenbattle", "stamm"], lane: "War", i18n: { id: { title: "Pertempuran Arungan Harlen" } } },
        { title: "Mechthild's letter", start: { year: 1389, month: 11 }, color: "#b45309", icon: "mail", cards: ["letter"], lane: "City & guilds", i18n: { id: { title: "Surat Mechthild" } } },
        { title: "The Charter sealed on the bridge", start: { year: 1390, month: 4, day: 1 }, color: "#9f1239", icon: "stamp", cards: ["charter", "charterdoc"], lane: "City & guilds", i18n: { id: { title: "Piagam dimeteraikan di atas jembatan" } } },
        { title: "Death of Countess Adelheid", start: { year: 1391, month: 1 }, color: "#b91c1c", icon: "flower", cards: ["adelheid"], lane: "House Vell", i18n: { id: { title: "Wafatnya Countess Adelheid" } } },
        { title: "Anselm begins the Chronicle", start: { year: 1392 }, color: "#6d28d9", icon: "feather", cards: ["chronicle", "anselm"], lane: "Church", i18n: { id: { title: "Anselm mulai menulis Kronik" } } },
        { title: "Anselm's last entry", start: { year: 1401, month: 12 }, color: "#6d28d9", icon: "book-open", cards: ["chronicle"], lane: "Church", i18n: { id: { title: "Catatan terakhir Anselm" } } },
      ],
    });

    // ── Periods (temporal mode): reigns and the Rising ────────────────────────
    await w.periods({
      periods: [
        { key: "konrad", name: "Count Konrad", start: [1350], color: "#78716c" },
        { key: "regency", name: "Regency of Adelheid", start: [1359], color: "#b91c1c" },
        { key: "otmar", name: "Count Otmar", start: [1381], color: "#7f1d1d" },
        { key: "rising", name: "The Weavers' Rising", start: [1382], color: "#dc2626" },
        { key: "charter", name: "The Charter", start: [1390], color: "#9f1239" },
        { key: "chronicle", name: "Anselm's Chronicle", start: [1392], end: [1402], color: "#6d28d9" },
      ],
    });

    // ── Family tree ─────────────────────────────────────────────────────────
    await w.tree({
      key: "tree",
      title: "House Vell & the City",
      variants: ["If the letter is genuine"],
      nodes: [
        { id: "konrad", name: "Konrad Vell", at: [-200, -260], deceased: true },
        { id: "adelheid", card: "adelheid", at: [200, -260], deceased: true },
        { id: "otmar", card: "otmar", at: [0, 0] },
        { id: "irmgard", name: "Irmgard Vell", at: [300, 0] },
        { id: "anselm", card: "anselm", at: [560, -260] },
        { id: "varnier", card: "varnier", at: [860, -260], deceased: true },
        { id: "brauer", card: "brauer", at: [-360, 40] },
        { id: "stamm", card: "stamm", at: [0, 260], deceased: true },
        { id: "ostrow", card: "ostrow", at: [-640, 260] },
      ],
      edges: [
        { from: "konrad", to: "adelheid", rel: "Married to", until: "konrad" },
        { from: "konrad", to: "otmar", rel: "Parent of" },
        { from: "adelheid", to: "otmar", rel: "Parent of" },
        { from: "adelheid", to: "irmgard", rel: "Parent of" },
        { from: "otmar", to: "irmgard", rel: "Sibling" },
        { from: "otmar", to: "adelheid", rel: "Succeeded", since: "otmar" },
        { from: "adelheid", to: "anselm", rel: "Patron of", until: "charter" },
        { from: "varnier", to: "anselm", rel: "Patron of", label: "Teacher of" },
        { from: "otmar", to: "stamm", rel: "Ally of", since: "otmar", until: "rising" },
        // periods: enemies through the Rising, allies once the Charter is sealed on the bridge
        { from: "otmar", to: "brauer", rel: "Enemy of", since: "rising", until: "rising" },
        { from: "otmar", to: "brauer", rel: "Ally of", label: "Sealed the Charter together", since: "charter" },
        { from: "brauer", to: "ostrow", rel: "Ally of", since: "rising" },
        { from: "konrad", to: "brauer", rel: "Parent of", variant: "If the letter is genuine" },
        { from: "brauer", to: "otmar", rel: "Sibling", label: "Half-sister", variant: "If the letter is genuine" },
      ],
      notes: [
        { at: [-700, -120], text: "Anselm never names Mechthild's father. The letter does. Switch variants to compare." },
        {
          at: [-700, -340],
          text: "Temporal mode: pick a period in the toolbar — Otmar and Mechthild go from enemies to Charter allies. The graph view has a time slider.",
          color: "#c4b5fd",
          i18n: { id: "Mode temporal: pilih periode di toolbar — Otmar dan Mechthild berubah dari musuh menjadi sekutu Piagam. Graf punya penggeser waktu." },
        },
      ],
    });

    // Values per period: titles and allegiances follow the reigns.
    await w.propsOverTime("adelheid", { Title: { konrad: "Countess consort", regency: "Regent of the Ambrel March", otmar: "Dowager Countess" } });
    await w.propsOverTime("otmar", { Title: { regency: "Heir of House Vell", otmar: "Count of the Ambrel March" } });
    await w.propsOverTime("brauer", {
      Title: { konrad: "A weaver's daughter", regency: "Journeyman weaver", otmar: "Guildmistress of the Weavers", charter: "Guildmistress of the Weavers; first Burgomaster" },
      Allegiance: { konrad: [], regency: ["@weavers"], charter: ["@weavers", "@council"] },
    });

    // ── Research board ──────────────────────────────────────────────────────
    await w.canvas({
      key: "research",
      title: "Research Board: Sources & Conflicts",
      folder: "Research",
      nodes: [
        { id: "s1", type: "section", at: [-40, -60], w: 520, h: 620, title: "Sources agree", color: "#86efac" },
        { id: "s2", type: "section", at: [520, -60], w: 520, h: 620, title: "Sources disagree", color: "#fca5a5" },
        { id: "s3", type: "section", at: [1080, -60], w: 520, h: 620, title: "Open questions", color: "#fde68a" },
        { id: "a1", type: "card", card: "inscription", at: [0, 0], parent: "s1" },
        { id: "a2", type: "card", card: "harlenbattle", at: [240, 0], parent: "s1" },
        { id: "a3", type: "text", at: [0, 320], w: 440, text: "Date, place and outcome of Harlen Ford are secure: the stone and Anselm match to the day.", color: "#bbf7d0", sticky: true, parent: "s1" },
        { id: "b1", type: "card", card: "chronicle", at: [560, 0], parent: "s2" },
        { id: "b2", type: "card", card: "letter", at: [800, 0], parent: "s2" },
        { id: "b3", type: "text", at: [560, 320], w: 440, text: "Mechthild's father: Anselm is silent, the letter says Konrad Vell. Handwriting matches her guild signature — but so would a good forger's.", color: "#fecaca", sticky: true, parent: "s2" },
        { id: "c1", type: "card", card: "plan", at: [1120, 0], parent: "s3" },
        { id: "c2", type: "image", at: [1360, 0], w: 200, h: 200, svg: SEAL_SVG, parent: "s3" },
        { id: "c3", type: "text", at: [1120, 320], w: 440, text: "Why does the c. 1400 plan show a wall around the Weavers' Quarter? Built after the Charter — or before the Rising?", color: "#fef3c7", sticky: true, parent: "s3" },
      ],
      edges: [
        { from: "a1", to: "a2", label: "confirms" },
        { from: "b1", to: "b2", label: "contradicts", style: "dashed", color: "#dc2626", arrow: "both" },
        { from: "c1", to: "b3", label: "same question?", style: "dotted" },
      ],
    });

    // ── Dialogue ────────────────────────────────────────────────────────────
    await w.dialogue({
      key: "councilscene",
      title: "Before the Council, Fogmonth 1389",
      folder: "Research",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "otmar", at: [0, 0], line: "You come to my council under a banner your guild was ordered to burn.", choices: [{ text: "Unfurl the banner", to: "n2" }, { text: "Kneel and present the letter", to: "n3" }] },
        { id: "n2", speaker: "brauer", at: [-280, 200], line: "It was ordered burned, my lord. It was not burned. Much like your promises.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n3", speaker: "brauer", at: [280, 200], line: "I bring a letter, my lord. Read it before you read me.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n4", speaker: "An alderman", at: [0, 400], line: "The bridge tolls pay for the walls. If the weavers stop, the tolls stop — and Morvaine is only one dry summer away.", choices: [{ text: "Offer the militia for a charter", to: "n5" }, { text: "Threaten a second rising", to: "n6" }] },
        { id: "n5", speaker: "otmar", at: [-280, 600], line: "A charter. For cloth-makers. …Write it. And pray I never need to read it twice.", choices: [] },
        { id: "n6", speaker: "otmar", at: [280, 600], line: "Then you may have your second rising, Guildmistress, and I will have a second scaffold.", choices: [] },
      ],
    });

    // ── Notes ───────────────────────────────────────────────────────────────
    await w.note(
      "research-notes",
      "Research Notes",
      dd(`## What we know

      - Dates come from [[chronicle|Anselm]] and the [[inscription|Harlen Ford Stone]]
      - Two reckonings are in use: Years of Grace, and after 1390 the city's Charter Years (see the Chronicle timeline)

      ## What we don't

      - Who [[brauer]]'s father was ([[letter]])
      - Why the [[plan]] shows an extra wall

      !secret For the novel: the steward did it. See [[secret]].`),
      {
        folder: "Research",
        i18n: {
          id: {
            title: "Catatan Riset",
            text: "## Yang kita ketahui\n\n- Tanggal-tanggal berasal dari [[chronicle|Anselm]] dan [[inscription|Batu Arungan Harlen]]\n- Ada dua sistem penanggalan: Years of Grace (Tahun Rahmat), dan sejak 1390 Charter Years (Tahun Piagam) milik kota (lihat Kronik Vellmark)\n\n## Yang belum kita ketahui\n\n- Siapa ayah [[brauer]] ([[letter]])\n- Mengapa [[plan|denah kota]] menampilkan satu tembok tambahan\n\n!secret Untuk novelnya: pelakunya si pengurus istana. Lihat [[secret]].",
          },
        },
      },
    );
    await w.note(
      "anachronisms",
      "Anachronism Checklist",
      dd(`- No potatoes, tomatoes or tobacco
      - Clocks: church bells only; nobody knows the minute
      - Money: silver pennies and clipped foreign coin, no paper
      - Names: surnames by trade or place ([[brauer|Brauer]], [[anselm|of Rade]])
      - Everyone is a little bit wet`),
      {
        folder: "Research",
        i18n: {
          id: {
            title: "Daftar Periksa Anakronisme",
            text: "- Tidak ada kentang, tomat, atau tembakau\n- Jam: hanya lonceng gereja; tak ada yang tahu menitnya\n- Uang: keping perak dan koin asing yang pinggirnya sudah digunting, tanpa uang kertas\n- Nama: nama keluarga diambil dari pekerjaan atau tempat asal ([[brauer|Brauer]], [[anselm|dari Rade]])\n- Semua orang selalu agak basah",
          },
        },
      },
    );

    // ── Manuscript manuscript ────────────────────────────────────────────────────
    await w.story({
      key: "novel",
      title: "The Ferrywoman's Account",
      subtitle: "A novel of Vellmark",
      author: "Demo Author",
      cover: { style: "hardcover", color: "#7f1d1d", texture: "linen" },
      chapters: [
        {
          title: "The Banner in the Reeds",
          text: dd(`*Vellmark, Lentmonth 1382*

          I was sixteen the spring the weavers rose, and I thought it was the most exciting thing that had ever happened in [[vellmark|Vellmark]]. I was a fool. I was also the only one with a boat.

          [[brauer|Mechthild Brauer]] came down to the landing after curfew with her sleeves rolled and a bundle under her arm the size of a sleeping child. She paid me with a coin I had never seen, a Morvaine silver with a clipped edge, and asked me to take her across to the reed-beds and wait.

          I waited. The Ambrel was black and low. Across the water I could hear the bells of [[cathedral|Saint Ysolde]] ring the hour and, beneath them, the tramp of the Count's men walking the wall.

          When she came back the bundle was gone, and her hands were green with river-mud.

          "If anyone asks," she said, "you took a widow across to pray."

          "Who would ask?"

          She looked up at [[keep|Castle Vell]], where a single window was lit. "Someone always asks, Hanne."

          Eleven days later the banner came out of the reeds, and the city rose behind it.`),
        },
        {
          title: "Harlen Ford",
          text: dd(`*Haymonth 1388*

          The Morvaine riders came in Haymonth, when the river was lowest and the ford at [[harlen|Harlen]] could be crossed at a walk.

          The Count rode out to meet them with [[stamm|Captain Stamm]] and the Grey Company, and every man in Vellmark who could hold a bill-hook watched them go from the walls. My mother made me stay in the house. I did not stay in the house.

          From the bridge you could see all of it: the water churned brown, the banners going down one by one, and Stamm's grey cloak in the middle of the ford until, all at once, it wasn't.

          It was the weavers who held the bridge. Mechthild's people, with loom-beams and dyers' poles and the old banner from the reeds, and they held it until the Count came back across on foot, with half his company and no horse.

          He stopped at the Bridge Gate and looked at her for a long time.

          I have heard many versions of what he said. Mine is the only one from someone close enough to hear. He said, "What do you want?"

          And she said, "Paper."`),
        },
        {
          title: "What the Bridge Remembers",
          publish: false,
          text: dd(`*Seedmonth 1390*

          They sealed the Charter on the bridge itself, on Saint Ysolde's day, because Mechthild said a promise made on stone would outlast one made in a hall.

          Brother [[anselm|Anselm]] wrote it down. I watched him from my boat beneath the second arch, the river pulling at the pole, and wondered what he would leave out.

          Afterwards the bells rang, and the Council changed the year. The priests said it was still thirteen hundred and ninety. The weavers said it was the first year of the Charter, and nothing before it counted. I was twenty-four, and I found I did not much mind which of them was right.

          What I minded was the Count's face as he pressed the seal. It was the face of a man who has not lost, only waited.`),
        },
      ],
      notes: [
        { title: "Hanne is not in the sources", text: "Hanne is invented, and deliberately absent from Anselm's chronicle: the story is about who gets written down.", chapter: 0 },
        { title: "The Morvaine coin", text: "Chapter 1's clipped Morvaine silver pays off in the steward reveal. Mechthild got it from the same paymaster — she knew about the ford before anyone.", chapter: 1 },
      ],
    });

    // ── Start here ──────────────────────────────────────────────────────────
    await w.cards([
      {
        key: "welcome",
        title: "Welcome to Vellmark",
        type: "Idea",
        cover: "⚜",
        icon: "landmark",
        props: { Related: ["@vellmark", "@brauer", "@otmar", "@chronicle"] },
        i18n: {
          id: {
            title: "Selamat Datang di Vellmark",
            blocks: {
              "Start here": {
                title: "Mulai di sini",
                text: "Dunia contoh ini menampilkan penyiapan **Sejarah** yang lengkap untuk sebuah kota rekaan di era yang terasa nyata: tokoh-tokoh seperti [[brauer]] dan [[otmar]], tempat-tempat, wangsa dan gilda, peristiwa, artefak, sumber-sumber tempat kita mengenal semua itu (beserta seberapa andal sumber tersebut), sebuah kronik pada kalender khusus dengan dua era, silsilah keluarga dengan satu varian yang diperdebatkan, dan sebuah novel yang sedang ditulis.\n\n- Mulailah dari [[rising|Pemberontakan Penenun]], lalu ikuti tautannya\n- Bandingkan [[chronicle]] dengan [[letter]] di papan riset\n- Rahasia pengarang disembunyikan dari Kronik yang diterbitkan — lihat [[secret]]",
              },
              "City plan": { title: "Denah kota" },
              "The Chronicle": { title: "Kronik" },
              "House Vell & the city": { title: "Wangsa Vell & kota" },
              "Vellmark on a real river (stand-in)": { title: "Vellmark di sungai sungguhan (pengganti)" },
              "The Cloth Hall": { title: "Balai Kain" },
            },
          },
        },
        blocks: [
          { title: "Start here", text: dd(`This sample world shows a complete **Historical** setup for an invented city in a real-feeling era: people such as [[brauer]] and [[otmar]], places, dynasties and guilds, events, artifacts, the sources we know them from (and how reliable they are), a chronicle on a custom calendar with two eras, a family tree with a disputed variant, and a novel in progress.

          - Start with the [[rising|Weavers' Rising]] and follow the links
          - Compare [[chronicle]] with [[letter]] on the research board
          - The author's secrets are hidden from the published Chronicle — see [[secret]]`) },
          { title: "City plan", embed: "citymap" },
          { title: "The Chronicle", embed: "timeline" },
          { title: "House Vell & the city", embed: "tree" },
          { title: "Vellmark on a real river (stand-in)", embed: "rivermap" },
          { title: "The Cloth Hall", embed: "hallplan" },
        ],
      },
    ]);

    // ── Real-world stand-in: Durham's river meander as Vellmark on the Ambrel ─
    await w.worldMap({
      key: "rivermap",
      title: "Vellmark on the Ambrel",
      preset: "ink-wash",
      style: { textures: true, labelCase: "upper" },
      camera: { center: [-1.5725, 54.7735], zoom: 14.4, pitch: 20 },
      layers: ["1382 Rising", "1388 Siege"],
      pins: [
        { at: [-1.5754, 54.775], label: "Castle Vell", card: "keep", icon: "castle", color: "#7f1d1d", size: "lg" },
        { at: [-1.5762, 54.7734], label: "Cathedral of Saint Ysolde", card: "cathedral", icon: "church", color: "#6d28d9" },
        { at: [-1.576, 54.7765], label: "The Cloth Hall", card: "clothhall", icon: "landmark", color: "#b45309" },
        { at: [-1.5793, 54.7764], label: "The Ambrel Bridge", card: "bridge", icon: "waves-horizontal", color: "#1d4ed8" },
        { at: [-1.5776, 54.7722], label: "Ostrow's ferry", card: "ostrow", icon: "sailboat", color: "#0e7490", size: "sm" },
        { at: [-1.569, 54.7738], label: "Weavers' muster", card: "rising", icon: "flag", color: "#b91c1c", layer: "1382 Rising" },
        { at: [-1.5595, 54.7665], label: "Harlen Ford", card: "harlen", icon: "swords", color: "#1f2937", layer: "1388 Siege" },
      ],
      zones: [
        { points: [[-1.5712, 54.776], [-1.5655, 54.776], [-1.5655, 54.7725], [-1.5712, 54.7725]], label: "Weavers' Quarter", card: "weavers", color: "#b45309", opacity: 0.22, pattern: "hatch" },
        { points: [[-1.5775, 54.7758], [-1.574, 54.7758], [-1.574, 54.7722], [-1.5775, 54.7722]], label: "Keep & cathedral ward", card: "housevell", color: "#7f1d1d", opacity: 0.15 },
      ],
      paths: [
        { points: [[-1.569, 54.7738], [-1.5712, 54.7746], [-1.5745, 54.776], [-1.576, 54.7765], [-1.5754, 54.775]], label: "March of the Rising, 1382", card: "rising", color: "#b91c1c", width: 5, dash: "dashed", layer: "1382 Rising" },
        { points: [[-1.5595, 54.7665], [-1.566, 54.769], [-1.5712, 54.7746]], label: "Retreat from the ford, 1388", card: "harlenbattle", color: "#1f2937", width: 4, dash: "dotted", layer: "1388 Siege" },
      ],
      labels: [
        { at: [-1.5745, 54.7795], text: "Vellmark", size: "lg", color: "#1f2937", font: "Cinzel", bold: true },
        { at: [-1.5808, 54.7738], text: "River Ambrel", size: "sm", color: "#1e3a5f", italic: true },
      ],
    });

    // ── Indoor plan: the Cloth Hall, drawn by hand (40 units ≈ 1 m) ──────────
    await w.indoorPlan({
      key: "hallplan",
      title: "The Cloth Hall",
      theme: "paper",
      draw: (b) => {
        b.floor("Ground floor · Market hall");
        b.room(200, 200, 1000, 700, "Market hall");
        b.room(1200, 200, 400, 350, "Measuring room");
        b.room(1200, 550, 400, 350, "Council chamber");
        b.room(200, 900, 250, 250, "Bell stair");
        b.room(450, 900, 300, 250, "Treasury");
        b.room(750, 900, 450, 250, "Market porch");
        b.grid("column", 400, 420, 4, 2, 200, 260);
        for (let i = 0; i < 5; i++) b.add("counter", 330 + i * 180, 290, { label: "cloth stall" });
        b.row("barrel", 300, 820, 4, 70, 0);
        b.add("counter", 1400, 280, { w: 300, label: "measuring bench" });
        b.add("table", 1400, 440, { label: "the ell-rule" });
        b.add("round-table", 1400, 725);
        b.row("chair", 1330, 640, 3, 70, 0);
        b.row("chair", 1330, 810, 3, 70, 0, { rot: 180 });
        b.add("fireplace", 1585, 725, { rot: 270 });
        b.add("stairs", 325, 1025);
        b.add("chest", 600, 1025, { label: "charter chest" });
        b.row("bench", 850, 1070, 3, 130, 0);
        b.door(975, 900, 180, { kind: "double-door", w: 120 });
        b.door(1200, 375, 90);
        b.door(1200, 725, 90);
        b.door(325, 900, 180);
        b.door(600, 900, 180);
        b.door(975, 1150, 0, { kind: "archway", w: 160 });
        b.label(700, 170, "Cloth Hall, Vellmark · c. 1390", { size: "md" });

        b.floor("Upper floor · Guild loft");
        b.room(200, 200, 1000, 700, "Weavers' loft");
        b.room(1200, 200, 400, 350, "Dye store");
        b.room(1200, 550, 400, 350, "Archive");
        b.room(200, 900, 250, 250, "Bell stair (upper)");
        b.room(450, 900, 300, 250, "Bell loft");
        for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) b.add("table", 380 + c * 220, 360 + r * 190, { label: "loom" });
        b.row("barrel", 1280, 300, 4, 90, 0);
        b.row("crate", 1280, 450, 3, 110, 0);
        b.row("shelf", 1280, 600, 3, 110, 0);
        b.add("desk", 1400, 780, { label: "Anselm's copy desk" });
        b.add("stairs", 325, 1025);
        b.door(1200, 375, 90);
        b.door(1200, 725, 90);
        b.door(325, 900, 180);
        b.door(600, 900, 180);
      },
      rooms: { "Market hall": "clothhall", "Council chamber": "council", Treasury: "charterdoc", "Weavers' loft": "weavers", Archive: "chronicle" },
      pins: [
        { at: [600, 1025], label: "The charter chest", card: "charterdoc", icon: "stamp", floor: 0 },
        { at: [700, 540], label: "Where the banner hung after 1390", card: "banner", icon: "flag", floor: 1 },
      ],
    });

    // ── Interactive story: the reader is a weaver's apprentice ───────────────
    w.interactiveStory({
      key: "bannerstory",
      title: "The Banner and the Bridge",
      subtitle: "An interactive Vellmark story",
      author: "Demo Author",
      cover: { style: "hardcover", color: "#1e3a8a", texture: "linen" },
      chapters: ["Lentmonth 1382", "Haymonth 1388"],
      variables: [
        { key: "name", name: "Your name", kind: "text", initial: "Apprentice", visible: false, group: "You" },
        { key: "courage", name: "Courage", initial: 2, min: 0, max: 5, group: "You", description: "Added to your roll when you defy the Count's men." },
        { key: "suspicion", name: "Suspicion", initial: 0, min: 0, max: 5, group: "You", description: "How closely the Count's watch has its eye on you." },
        { key: "trust", name: "Mechthild's trust", initial: 3, min: 0, max: 10, display: "hearts", group: "The guild", bind: { card: "brauer", prop: "Trust" } },
      ],
      start: "start",
      scenes: [
        {
          key: "start",
          title: "The dye-yard",
          text: dd(`The vats in the Weavers' Quarter steam blue in the cold. [[brauer|Mechthild Brauer]] watches you wring out a bolt of cloth and says nothing for a long time.

          "You've good hands and a closed mouth," she says at last. "I need both tonight. What do they call you?"`),
        },
        {
          key: "errand",
          title: "A bundle under her arm",
          text: dd(`"{{Your name}}. Good." She lifts a bundle the size of a sleeping child. "This has to be across the Ambrel before the bells ring compline, and nobody may know what it is."

          Down at the landing, [[ostrow|Hanne Ostrow]]'s boat is waiting.`),
        },
        {
          key: "reeds",
          title: "The reed-beds",
          text: dd(`In the reeds Mechthild unwraps the bundle: blue wool, a white shuttle, and the words *By Our Own Hands*. The [[banner|Weavers' Banner]].

          "If they take me, you'll know where it is. Only you." She wraps it in oilcloth and gives it into your keeping.

          The Count's watch is walking the wall above the landing.`),
          onEnter: [{ give: "banner" }],
        },
        { key: "caught", title: "The watch", text: "A lantern swings into your face. \"Out after curfew, weaver?\" The watchman's hand closes on your collar." },
        { key: "freed", title: "A clipped coin", text: "Mechthild appears out of the dark and presses a clipped Morvaine silver into the watchman's glove. He lets you go and looks the other way. You wonder, later, where she got a Morvaine coin." },
        {
          key: "rising",
          title: "Eleven days later",
          text: dd(`At dawn on the 11th of Lentmonth the Weavers' Quarter empties into the street. Mechthild walks at the front.

          !if has banner: Everyone is looking for the banner. Only you know where it is.

          !if suspicion >= 2: A watchman on the corner is staring at you — the same one from the landing.`),
        },
        {
          key: "aftermath",
          title: "The scaffold",
          text: dd(`By evening [[stamm|Captain Stamm]]'s Grey Company holds the [[clothhall|Cloth Hall]] again. Eleven weavers hang. Mechthild is taken to [[keep|Castle Vell]].

          !if has banner: The banner is still safe in the reeds. You tell no one. Not even Hanne.

          Six years pass.`),
          ending: { kind: "continue", title: "Six years pass" },
        },
        { key: "cell", title: "The Count's guest", text: "They find the banner on you. The cell under Castle Vell is dry, at least. You have a long time to wonder whether Mechthild would have come for you, if you had been someone she trusted.", ending: { kind: "bad", title: "The Count's Guest" } },
        {
          key: "ford",
          chapter: 1,
          title: "Harlen Ford",
          text: dd(`Haymonth, 1388. The river is low and the Morvaine riders are at the ford. From the bridge you watch the Count's line bend, then break, and Captain Stamm's grey cloak go down in the water.

          Behind you, someone shouts for the weavers.`),
        },
        {
          key: "bridge",
          chapter: 1,
          title: "The bridge",
          text: dd(`Mechthild is back — thinner, greyer, released two years ago and never quiet since. The weavers crowd the [[bridge|Ambrel Bridge]] with loom-beams and dyers' poles.

          "{{Your name}}," she says. "Tell me you still know where it is."`),
        },
        { key: "broken", chapter: 1, title: "The line breaks", text: "The riders hit the bridge and the line of weavers folds like wet cloth. You are carried backwards into the city with the crowd, and the gates close on everyone left outside.", ending: { kind: "bad", title: "The Bridge Falls" } },
        {
          key: "held",
          chapter: 1,
          title: "The Count on foot",
          text: dd(`The bridge holds. The riders turn back at dusk. [[otmar|Count Otmar]] walks across on foot, with half his company and no horse, and stops in front of Mechthild.

          !if trust >= 6: She reaches back without looking and takes your hand.

          "What do you want?" he asks.`),
        },
        {
          key: "charter",
          chapter: 1,
          title: "Paper",
          text: "\"Paper,\" says Mechthild. Two years later they seal the [[charterdoc|Charter]] on the crown of the bridge, and you are standing beside her when the wax cools.",
          onEnter: [{ setProp: ["charterdoc", "Status", "Sealed on the bridge"] }],
          ending: { kind: "good", title: "Paper" },
        },
        { key: "crowd", chapter: 1, title: "Somebody else's history", text: "You step back into the crowd. Brother Anselm will write it all down one day, and he will not write down your name. You find you don't much mind.", ending: { kind: "neutral", title: "Somebody Else's History" } },
        { key: "home", chapter: 1, title: "Behind closed shutters", text: "You run home and bar the shutters. By morning the city is saved, and you hear about it from the neighbours like everyone else.", ending: { kind: "neutral", title: "Behind Closed Shutters" } },
      ],
      choices: [
        { from: "start", label: "Tell her your name", to: "errand", input: { var: "name", placeholder: "Your name" } },
        { from: "errand", label: "Carry the bundle without a word", to: "reeds", effects: [{ add: ["trust", 2] }] },
        { from: "errand", label: "Ask what's in it", to: "reeds", effects: [{ add: ["courage", 1] }] },
        { from: "reeds", label: "Slip back past the watch (Courage, d20 vs 12)", to: "rising", check: { var: "courage", formula: "d20", dc: 12, fail: "caught", failEffects: [{ add: ["suspicion", 2] }] } },
        { from: "caught", label: "Mechthild comes for you", to: "freed", kind: "auto", when: { var: "trust", op: "gte", value: 5 }, effects: [{ add: ["trust", 1] }] },
        { from: "caught", label: "Nobody comes", to: "cell", kind: "auto" },
        { from: "freed", label: "Home before dawn", to: "rising" },
        { from: "rising", label: "March with the weavers", to: "aftermath", effects: [{ setProp: ["clothhall", "Status", "Stormed by the weavers"] }, { add: ["suspicion", 2] }, { add: ["courage", 1] }] },
        { from: "rising", label: "Stay back and keep the banner hidden", to: "aftermath", effects: [{ add: ["trust", 1] }] },
        { from: "aftermath", label: "Haymonth, 1388", to: "ford" },
        { from: "ford", label: "Run to the bridge", to: "bridge" },
        { from: "ford", label: "Run home", to: "home" },
        {
          from: "bridge",
          label: "Bring the banner out of the reeds",
          to: "held",
          when: { item: "banner" },
          lockedHint: "You'd need the Weavers' Banner — and to have kept it all these years.",
          effects: [{ take: "banner" }, { setProp: ["bridge", "Held by", "The weavers"] }, { add: ["trust", 2] }],
        },
        { from: "bridge", label: "Hold the line with a dyer's pole (Courage, 2d6 vs 8)", to: "held", check: { var: "courage", formula: "2d6", dc: 8, fail: "broken" }, effects: [{ setProp: ["bridge", "Held by", "The weavers"] }] },
        { from: "held", label: "Stand beside Mechthild", to: "charter", when: { var: "trust", op: "gte", value: 6 }, lockedHint: "She'd have to trust you with her life." },
        { from: "held", label: "Step back into the crowd", to: "crowd" },
      ],
    });

    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    await w.installTools("all");
    await w.table({
      key: "tolls",
      title: "Bridge Tolls, 1389",
      columns: [["Goods"], ["Toll (pennies)", "number"], ["Per"], ["Collected by", "card"], ["Free on Ysolde's feast", "check"]],
      rows: [
        ["Raw wool", 2, "sack", "@council", true],
        ["Finished cloth", 6, "bolt", "@council", true],
        ["Wine", 4, "cask", "@housevell", true],
        ["Salt", 3, "cartload", "@housevell", true],
        ["Pilgrim on foot", 1, "head", "@chapter", true],
        ["Armed rider", 12, "horse", "@housevell", false],
      ],
    });
    await w.dictionary({
      key: "cantlexicon",
      title: "Ambrel Cant Lexicon",
      language: "Ambrel Cant",
      notes: "The weavers' trade-jargon: loom words and backwards words, used to organise the Rising under the Council's nose. Notes were knotted in loom-knot script.",
      script: { name: "Loom-knot script", map: "a=⊞ e=⊟ i=⊠ o=⊡ u=⋈ n=╫ d=╪ h=┼ l=╬ s=⧖ t=⊤ w=⩚ r=⩛ f=⊥ p=⊢" },
      entries: [
        { word: "shuttle", pos: "noun", senses: ["a messenger between the weavers' houses"], card: "weavers" },
        { word: "warp", pos: "noun", senses: ["the plan; the long threads that hold"], card: "rising" },
        { word: "weft", pos: "noun", senses: ["the people who fill the plan in"], etym: "set against warp", from: "warp" },
        { word: "nwad", pos: "noun", senses: [["dawn; the signal to march", "At nwad, the Hall.", "At dawn, take the Cloth Hall."]], etym: "dawn, backwards", card: "rising" },
        { word: "dnah", pos: "noun", senses: ["a pledge; a vote", "(in the plural) the banner's motto"], etym: "hand, backwards", card: "banner" },
        { word: "llah", pos: "noun", senses: ["the Cloth Hall"], etym: "hall, backwards", card: "clothhall" },
        { word: "full", pos: "verb", senses: ["to beat cloth to thicken it", "(cant) to beat a debt-collector"] },
        { word: "seal", pos: "verb", senses: ["(cant) to agree for good, past arguing"], card: "charterdoc" },
      ],
    });
    await w.embed({
      key: "charterpdf",
      title: "The Bridge Charter (transcription, PDF)",
      caption: "Our working transcription of the six legible clauses.",
      pdf: {
        title: "The Bridge Charter (transcription)",
        subtitle: "Sealed on the crown of the Ambrel Bridge, 1390 · fourteen clauses, six legible",
        stamp: "WORKING COPY",
        body: [
          "## Preamble",
          "Otmar, Count of the Ambrel March, to all who shall see or hear these letters, greeting. Know that we have granted, and by this our charter confirmed, to the citizens of Vellmark the liberties written below.",
          "## Clauses (legible)",
          "- I. The citizens shall choose nine of their number to govern the city, and the Count shall have no seat among them.",
          "- II. The tolls of the bridge shall be the city's, save a tenth, which shall be the Count's for his lifetime.",
          "- IV. No weaver, fuller or dyer shall be forbidden to meet in the Cloth Hall.",
          "- VII. On the feast of Saint Ysolde any person may cross the bridge without toll, as has been the custom.",
          "- IX. The city shall keep its own walls and its own watch.",
          "- XIV. This charter shall be kept in the Cloth Hall, in a chest with two locks: one key for the Council and one for the Guild.",
          "## Editor's note",
          "Clauses III, V, VI, VIII and X–XIII are water-damaged. Anselm's chronicle paraphrases clause V as concerning 'the ferry', which may explain why no ferryman signed.",
        ],
        footer: "Vellmark city archive, box 3",
      },
    });
    await w.soundscape({
      key: "citysounds",
      title: "Vellmark Through the Year",
      scenes: [
        { name: "Market Day at the Cloth Hall", category: "Settlements", layers: [["crowd", 0.6], ["bells", 0.2], ["birds", 0.2]] },
        { name: "Cathedral Vespers", category: "Community", layers: [["bells", 0.4], ["drone", 0.35], ["fire", 0.1]] },
        { name: "The Grey Summer", category: "Dark places", layers: [["dark-drone", 0.4], ["wind", 0.3], ["bells", 0.08]] },
        { name: "Harlen Ford at Dawn", category: "Nature", layers: [["stream", 0.6], ["birds", 0.3], ["wind", 0.2]] },
      ],
      pads: [["Cathedral bell", "bell"], ["War horn", "horn"], ["War drum", "drum"], ["Coins", "coins"], ["Crow call", "crow"], ["Splash", "splash"]],
    });
    await w.tradeNetwork({
      key: "woolroad",
      title: "The Wool Road",
      goods: [
        { id: "wool", name: "Raw wool", icon: "shirt", price: 4, color: "#f5f5f4", seasons: [1.6, 1.0, 0.6, 0.4] },
        { id: "woad", name: "Woad dye", icon: "flask-conical", price: 9, color: "#1d4ed8" },
        { id: "cloth", name: "Vellmark cloth", icon: "scroll", price: 14, color: "#60a5fa" },
        { id: "grain", name: "Grain", icon: "wheat", price: 3, color: "#facc15", seasons: [0.8, 1.3, 1.6, 0.3] },
        { id: "salt", name: "River salt", icon: "gem", price: 5, color: "#e5e7eb" },
      ],
      markets: [
        { id: "m-hall", name: "The Cloth Hall", at: [420, 200], card: "clothhall", supply: { cloth: 6 }, demand: { wool: 6, woad: 2, grain: 3 } },
        { id: "m-march", name: "Villages of the March", at: [60, 100], card: "march", supply: { wool: 8, grain: 6 }, demand: { cloth: 1, salt: 1 } },
        { id: "m-keep", name: "Castle Vell", at: [780, 100], card: "keep", demand: { grain: 2, cloth: 1, salt: 1 } },
        { id: "m-bridge", name: "Ambrel Bridge toll-house", at: [420, 460], card: "bridge", supply: { salt: 3 } },
        { id: "m-harlen", name: "Harlen Ford market", at: [80, 460], card: "harlen", supply: { woad: 3 }, demand: { grain: 1, salt: 1 } },
        { id: "m-morvaine", name: "Morvaine border fair", at: [780, 440], supply: { salt: 4, woad: 2 }, demand: { cloth: 3 } },
      ],
      routes: [
        ["m-march", "m-hall", 2, 0.03],
        ["m-hall", "m-keep", 1, 0.01],
        ["m-hall", "m-bridge", 1, 0.02],
        ["m-bridge", "m-harlen", 2, 0.05],
        ["m-bridge", "m-morvaine", 4, 0.2, 3],
        ["m-harlen", "m-march", 2, 0.04],
        ["m-keep", "m-march", 3, 0.02],
      ],
    });
    await w.conversation({
      key: "ferry",
      title: "At the Ferry, the Morning of the Rising",
      lines: [
        ["ostrow", "You're early. The bridge is shut till the bell."],
        ["brauer", "That's why I'm here and not there."],
        ["ostrow", "One penny. Two if you're carrying something the Count wants."],
        ["brauer", "It's only wool."],
        ["ostrow", "Wool doesn't sit that stiff, Mechthild. Blue wool, is it?"],
        ["brauer", "If anyone asks, you took a fuller across to Harlen."],
        ["ostrow", "Nobody asks a ferrywoman anything. Sit down. Keep it dry."],
      ],
    });
    await w.worldGraph({ key: "sourcesgraph", title: "Houses, Guilds & Sources (graph)", hideDocs: true });
    await w.clocks({
      key: "ford1388",
      title: "Vellmark, 1388",
      clocks: [
        { name: "Morvaine riders cross the Ambrel", segments: 6, filled: 4, color: "#f87171", card: "harlen" },
        { name: "The bridge holds", segments: 8, filled: 5, color: "#60a5fa", card: "bridge" },
        { name: "The Charter is sealed", segments: 4, filled: 1, color: "#fcd34d", card: "charterdoc" },
        { name: "The banner is unfurled", segments: 4, filled: 3, color: "#1d4ed8", card: "banner", note: "Ordered burned in 1382. Not burned." },
      ],
    });
    w.appendBlocks("rising", [{ title: "Sources: how far to trust them", tool: "radar-chart", data: radarData("#b45309", [["Anselm's chronicle", 7], ["Brauer's letter", 8], ["Harlen Stone", 5], ["Council plan", 6], ["Ballads", 3], ["The novel", 1]]) }]);
    await w.chat({
      key: "bridgenotes",
      title: "Notes Passed During the Battle of Harlen Ford",
      skin: "messenger",
      name: "Notes of the Bridge, 1388",
      members: [
        { card: "brauer", role: "On the bridge" },
        { card: "anselm", role: "North tower, Saint Ysolde" },
        { card: "stamm", role: "At the ford" },
        { card: "ostrow", role: "Under the second arch" },
        { card: "adelheid", role: "Cathedral close" },
        { card: "otmar", role: "The ford road" },
      ],
      pov: "brauer",
      theme: "light",
      accent: "#1d4ed8",
      messages: [
        ["system", "Wax tablets and scraps of linen paper carried by runners, and by Hanne Ostrow's ferry, between the bridge, the cathedral tower and the ford. Mechthild Brauer kept them all. Set out here in the order they reached her."],
        ["day", "4 Haymonth 1388 YG"],
        ["anselm", "From the north tower of Saint Ysolde. Dust on the Harlen road, a great deal of it. The Count's banners are going down to the ford. I count forty horse behind the Grey Company, no more.", { id: "a1", time: "Prime" }],
        ["brauer", "Forty horse against Morvaine. Brother, how many are they?", { id: "b1", reply: "a1", time: "Prime" }],
        ["anselm", "I stopped counting at two hundred. Saint Ysolde forgive me, I stopped counting.", { reply: "b1", time: "Terce" }],
        ["stamm", "Stamm to the Guildmistress. The ford is lower than it has been in thirty years. The watch on the south bank was moved last night, and not on my order. If we break, keep the bridge. Do not wait for us.", { id: "s1", time: "Terce" }],
        ["brauer", "Who moved the watch?", { reply: "s1", time: "Terce" }],
        ["system", "The Grey Company's runner did not come back across the ford."],
        ["ostrow", "Hanne, under the second arch. I have pulled three of the Count's men out of the water. The river is full of cloaks. Grey ones.", { time: "Sext" }],
        ["anselm", "The Captain's standard is down in the middle of the ford. I cannot see him.", { time: "Sext" }],
        ["adelheid", "Adelheid to Mechthild Brauer. The cathedral doors are open for the wounded, as they were in the Grey Summer. Send them to me, whoever's they are.", { id: "ad1", time: "Sext" }],
        ["brauer", "Loom-beams across the crown of the bridge, dyers' poles behind. The banner is up. Tell the Countess she shall have every man who can still walk.", { reply: "ad1", time: "None" }],
        ["ostrow", "Riders on the south road. They are coming at the bridge, not the walls.", { time: "None" }],
        ["brauer", "Then they will find us on it.", { time: "None" }],
        ["otmar", "Otmar Vell to whoever holds the Ambrel Bridge. I am on foot on the ford road with what is left. Hold it until we are through. I will remember who held it.", { id: "o1", time: "Vespers" }],
        ["brauer", "It is held, my lord. Come across. We shall both remember.", { reply: "o1", time: "Vespers" }],
        ["day", "5 Haymonth, before Prime"],
        ["anselm", "The riders drew off towards Morvaine at dusk. Forty-one did not come home, Captain Stamm first among them. I have begun to write it down.", { id: "a9", time: "Matins" }],
        ["brauer", "Write that the city stood on the bridge, Brother.", { reply: "a9", time: "Matins" }],
      ],
    });
    w.appendBlocks("harlenbattle", [{ title: "Notes from the bridge", embed: "bridgenotes", i18n: { id: "Catatan dari jembatan" } }]);
    w.toolsTour("welcome", {
      notes: {
        chat: "The battle told through the hurried notes runners carried between the bridge, the tower and the ford.",
        embed: "A PDF transcription from the world's media.",
        "trade-routes": "Wool goes in, cloth comes out; war doubles the risk on the Morvaine road.",
      },
    });

    const r = await w.finish({
      wiki: { visibility: "unlisted", layout: "default", title: "The Chronicle of Vellmark", description: "People, places and sources of a free river city, 1369–1402.", featured: ["welcome", "brauer", "rising", "charterdoc"], banner: true, colorPreset: "vellum" },
    });
    return { worldId: w.worldId, ...r };
  },
};

export default def;
