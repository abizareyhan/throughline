// Sample world — Fantasy kit: "The Ashen Reach" (original content; rebuilt from the first demo world).
import { seedInteractiveDemo } from "~/features/story/demo.server";
import { SampleWorld, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

function coastSvg() {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1600" height="1000" viewBox="0 0 1600 1000">
  <defs>
    <linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1d4b63"/><stop offset="1" stop-color="#123447"/></linearGradient>
    <linearGradient id="land" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#b9a26f"/><stop offset="1" stop-color="#8a7a4c"/></linearGradient>
    <filter id="rough"><feTurbulence baseFrequency=".015" numOctaves="4" seed="7"/><feDisplacementMap in="SourceGraphic" scale="38"/></filter>
    <pattern id="waves" width="40" height="16" patternUnits="userSpaceOnUse"><path d="M0 8 q10 -8 20 0 t20 0" stroke="#3d7390" fill="none" stroke-width="1.2" opacity=".6"/></pattern>
  </defs>
  <rect width="1600" height="1000" fill="url(#sea)"/>
  <rect width="1600" height="1000" fill="url(#waves)"/>
  <g filter="url(#rough)">
    <path d="M120 180 C360 90 620 140 760 260 C880 360 1010 300 1180 340 C1360 380 1480 520 1450 700 C1420 860 1220 900 1010 860 C820 820 720 900 520 880 C300 860 170 760 150 600 C130 440 60 300 120 180 Z" fill="url(#land)" stroke="#e7d9ae" stroke-width="6"/>
    <path d="M1200 120 C1300 90 1420 110 1470 180 C1510 240 1440 280 1360 270 C1270 260 1180 210 1200 120 Z" fill="url(#land)" stroke="#e7d9ae" stroke-width="5"/>
  </g>
  <g fill="#6f6a4a" opacity=".55">${Array.from({ length: 26 }, (_, i) => {
    const x = 300 + (i % 9) * 60 + (i % 3) * 13;
    const y = 380 + Math.floor(i / 9) * 55;
    return `<path d="M${x} ${y} l18 -34 l18 34 z"/>`;
  }).join("")}</g>
  <g fill="#3f6b3a" opacity=".6">${Array.from({ length: 40 }, (_, i) => `<circle cx="${820 + (i % 10) * 34}" cy="${560 + Math.floor(i / 10) * 30}" r="13"/>`).join("")}</g>
  <path d="M640 300 C700 420 760 520 900 600 C1000 660 1080 700 1150 820" stroke="#4d8fb0" stroke-width="7" fill="none" opacity=".85"/>
  <circle cx="1310" cy="190" r="26" fill="#d8572a" opacity=".85"/>
  <text x="800" y="960" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="30" fill="#cfe3ec" opacity=".7">~ drawn for the Ashen Reach ~</text>
</svg>`;
}

const RECKONING = {
  id: "reach",
  name: "Reach Reckoning",
  hoursPerDay: 24,
  months: ["Ashwane", "Tidecall", "Saltmoon", "Brightfall", "Embertide", "Longdark", "Glassmere", "Harrowing", "Lanternfast", "Coldvent"].map((name) => ({ name, days: 36 })),
  suffixBefore: "BF",
  suffixAfter: "AF",
  mode: "linear",
  eras: [],
};

// Bahasa Indonesia labels for the Fantasy kit's fields (every card carries all fields of its type).
const ID_STATUS = { name: "Status", options: { Alive: "Hidup", Deceased: "Wafat", Missing: "Hilang", Unknown: "Tidak diketahui" } };
const ID_RARITY = { name: "Kelangkaan", options: { Common: "Umum", Uncommon: "Tidak umum", Rare: "Langka", Legendary: "Legendaris" } };
const idCharacter = (role: string) => ({ Role: { name: "Peran", value: role }, Faction: { name: "Faksi" }, Home: { name: "Tempat tinggal" }, Status: ID_STATUS });
const ID_LOCATION = { Region: { name: "Wilayah" }, Population: { name: "Populasi" }, Ruler: { name: "Penguasa" } };
const ID_FACTION = { Leader: { name: "Pemimpin" }, Headquarters: { name: "Markas" }, Allies: { name: "Sekutu" } };
const ID_ITEM = { Owner: { name: "Pemilik" }, Origin: { name: "Asal" }, Rarity: ID_RARITY };
const ID_EVENT = { Date: { name: "Tanggal" }, Location: { name: "Lokasi" }, Participants: { name: "Peserta" } };
const ID_LORE = { Related: { name: "Terkait" } };
const idEcology = (diet?: string) => ({ Habitat: { name: "Habitat" }, Diet: diet ? { name: "Makanan", value: diet } : { name: "Makanan" } });

const def: SampleDef = {
  kit: "fantasy",
  name: "The Ashen Reach",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "fantasy",
      name: "The Ashen Reach",
      genres: ["Fantasy", "Mythology"],
      description: "A volcanic coastline where salt merchants, lantern-priests and tide rebels fight over the last safe harbour.",
      palette: { hue: 10, sat: 55, light: 55, dark: 12, motif: "rings" },
      theme: "ember",
      iconGlyph: "A",
    });
    await w.languages(["id"]);
    await w.vocabulary("id", { card: { one: "Kartu", many: "Kartu" }, map: { one: "Peta", many: "Peta" }, timeline: { one: "Linimasa", many: "Linimasa" } });
    await w.calendar(RECKONING);

    await w.cards([
      // people
      {
        key: "maelis",
        title: "Maelis Vantorre",
        type: "Character",
        aliases: ["Mae", "the Mapwright"],
        i18n: {
          id: {
            title: "Maelis Vantorre",
            aliases: ["Mae", "Sang Juru Peta"],
            props: idCharacter("Kepala juru peta"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Maelis menyimpan satu-satunya peta lengkap [[cinder]]. [[council]] membayarnya dengan garam dan kebisuan." },
              Appearance: { title: "Penampilan", text: "Jari bernoda tinta, kaca pembesar kuningan yang tergantung pada rantai, dan mantel bertambal kain layar tua." },
              Personality: { title: "Kepribadian", text: "Sabar, cermat, dan diam-diam murka karena peta dipakai untuk menentukan siapa yang dibiarkan tenggelam." },
              Traits: { title: "Sifat" },
              History: { title: "Riwayat", text: "Semasa magang di [[hollowmere]], dia selamat dari [[ashfall]] dengan membaca arah hanyutan abu seperti membaca tabel pasang. Gurunya adalah [[vantorre]]." },
              Secrets: { title: "Rahasia", text: "Dia sudah menemukan pelabuhan keempat, dan menyembunyikannya dari semua orang." },
            },
          },
        },
        props: { Role: "Chief cartographer", Faction: ["@council"], Home: "@grayharrow", Status: "Alive" },
        blocks: [
          { title: "Overview", text: "Maelis keeps the only complete chart of [[cinder]]. [[council]] pays her in salt and silence." },
          { title: "Appearance", text: "Ink-stained fingers, a brass loupe on a chain, and a coat patched with old sailcloth." },
          { title: "Personality", text: "Patient, exacting, and quietly furious that maps are used to decide who drowns." },
          { title: "Traits", tool: "radar-chart", data: { max: 10, color: "#fdba74", axes: [["Might", 3], ["Cunning", 9], ["Grace", 5], ["Lore", 9], ["Resolve", 8], ["Charm", 4]].map(([label, value], i) => ({ id: `a${i}`, label, value })) } },
          { title: "History", text: "Apprenticed in [[hollowmere]], she survived the [[ashfall]] by reading the ash drifts like a tide table. Her mentor was [[vantorre]]." },
          { title: "Secrets", text: "She has already found the fourth harbour — and hidden it from everyone.", hidden: true },
        ],
      },
      {
        key: "oren",
        title: "Oren Duskmere",
        type: "Character",
        aliases: ["Duskmere"],
        i18n: {
          id: {
            title: "Oren Duskmere",
            aliases: ["Duskmere"],
            props: idCharacter("Kapten buangan"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Dulu penerobos blokade andalan Dewan, kini juru bicara [[tide]] yang setengah hati." },
              History: { title: "Riwayat", text: "Kapalnya dirampas setelah dia menolak menenggelamkan sampan-sampan pengungsi di luar [[grayharrow]]. Ke mana pun pergi, dia selalu membawa [[hook]]." },
              Secrets: { title: "Rahasia", text: "!secret Diam-diam dia masih menerima tunjangan dari salah satu dari sembilan rumah garam, yakni rumah yang ingin delapan lainnya lenyap." },
            },
          },
        },
        props: { Role: "Exiled captain", Faction: ["@tide"], Home: "@hollowmere", Status: "Alive" },
        blocks: [
          { title: "Overview", text: "Once the Council's best blockade-runner, now the reluctant voice of [[tide]]." },
          { title: "History", text: "Stripped of his ship after refusing to sink refugee skiffs outside [[grayharrow]]. Carries [[hook]] everywhere." },
          { title: "Secrets", text: "!secret He still takes a quiet stipend from one of the nine salt houses — the one that wants the other eight gone." },
        ],
      },
      {
        key: "ilva",
        title: "Sister Ilva",
        type: "Character",
        aliases: ["Ilva of the Lantern"],
        i18n: {
          id: {
            title: "Suster Ilva",
            aliases: ["Ilva sang Lentera"],
            props: idCharacter("Peramal"),
            blocks: { Overview: { title: "Ringkasan", text: "Menjaga api di puncak [[spire]] dan mengaku mendengar [[ashsong]] dalam setiap letusan. Bersaing dengan [[maelis]] sejak mereka masih gadis kecil." } },
          },
        },
        props: { Role: "Oracle", Faction: ["@lantern"], Home: "@spire", Status: "Alive" },
        blocks: [{ title: "Overview", text: "Tends the flame atop [[spire]] and claims to hear [[ashsong]] in the eruptions. Rival to [[maelis]] since they were girls." }],
      },
      {
        key: "kestrin",
        title: "Kestrin Vale",
        type: "Character",
        i18n: {
          id: {
            title: "Kestrin Vale",
            props: idCharacter("Pandai besi yang beralih jadi penyabot"),
            blocks: { Overview: { title: "Ringkasan", text: "Dialah yang menempa rantai pelabuhan, dan dia tahu persis di mana titik terlemahnya. Terakhir terlihat di [[boomtowers]]." } },
          },
        },
        props: { Role: "Smith turned saboteur", Faction: ["@tide"], Home: "@grayharrow", Status: "Missing" },
        blocks: [{ title: "Overview", text: "Forged the chains of the harbour boom — and knows exactly where they are weakest. Last seen at [[boomtowers]]." }],
      },
      {
        key: "vantorre",
        title: "Old Master Vantorre",
        type: "Character",
        i18n: {
          id: {
            title: "Guru Tua Vantorre",
            props: idCharacter("Juru peta"),
            blocks: { Overview: { title: "Ringkasan", text: "Menggambar peta pertama [[varr]] sebelum [[ashfall]] menguburnya. Mengajari [[maelis]] segalanya, kecuali kapan harus berhenti." } },
          },
        },
        props: { Role: "Cartographer", Home: "@varr", Status: "Deceased" },
        blocks: [{ title: "Overview", text: "Drew the first charts of [[varr]] before the [[ashfall]] buried it. Taught [[maelis]] everything except when to stop." }],
      },
      {
        key: "sella",
        title: "Sella Grain-Ninth",
        type: "Character",
        i18n: {
          id: {
            title: "Sella Grain-Ninth",
            props: idCharacter("Ibu kepala rumah garam"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Kepala rumah garam kesembilan dan yang terkecil, sekaligus satu-satunya anggota dewan yang datang sendiri ke [[hollowmere]]." },
              Secrets: { title: "Rahasia", text: "Dialah yang membayar [[oren]]. ||Dia juga ingin rantai itu dibuka, hanya saja tidak secara cuma-cuma.||" },
            },
          },
        },
        props: { Role: "Salt house matriarch", Faction: ["@council"], Home: "@grayharrow", Status: "Alive" },
        blocks: [{ title: "Overview", text: "Head of the ninth and smallest salt house, and the only councillor who visits [[hollowmere]] in person." }, { title: "Secrets", text: "She is the one paying [[oren]]. ||She wants the boom opened too — just not for free.||" }],
      },
      // places
      { key: "cinder", title: "The Cinder Coast", i18n: { id: { title: "Pesisir Bara", props: ID_LOCATION, blocks: { Overview: { title: "Ringkasan", text: "Lengkung pantai berpasir abu dan tebing sehitam kaca, yang pada malam hari diterangi [[spire]]." }, Geography: { title: "Geografi", text: "Tanjung-tanjung basal, [[marsh]] di selatan, dan reruntuhan [[varr]] yang tenggelam di dasar teluk." } } } }, type: "Region", aliases: ["Cinder Coast"], props: { Population: 180000, Ruler: "@council" }, blocks: [{ title: "Overview", text: "A crescent of ash beaches and glass-black cliffs, lit at night by [[spire]]." }, { title: "Geography", text: "Basalt headlands, the [[marsh]] in the south, and the drowned ruins of [[varr]] under the bay." }] },
      { key: "grayharrow", title: "Grayharrow", i18n: { id: { title: "Grayharrow", aliases: ["Pelabuhan Kelabu"], props: ID_LOCATION, blocks: { Overview: { title: "Ringkasan", text: "Pelabuhan laut dalam terakhir di pesisir ini, dikelilingi tembok basal hitam dan diperintah oleh buku besar." }, Geography: { title: "Geografi", text: "Dibangun di dalam kaldera yang tenggelam; setiap senja, rantai pelabuhan ditutup dari [[boomtowers]]." }, "Notable places": { title: "Tempat penting", text: "- Bursa Garam\n- Tangga Lentera\n- [[boomtowers]]" } } } }, type: "City", aliases: ["the Gray Port"], props: { Region: "@cinder", Population: 42000, Ruler: "@council" }, blocks: [{ title: "Overview", text: "The last deep-water harbour on the coast, walled in black basalt and ruled by ledgers." }, { title: "Geography", text: "Built into a drowned caldera; the harbour boom closes at dusk from [[boomtowers]]." }, { title: "Notable places", text: "- The Salt Exchange\n- The Lantern steps\n- [[boomtowers]]" }] },
      { key: "hollowmere", title: "Hollowmere", i18n: { id: { title: "Hollowmere", props: ID_LOCATION, blocks: { Overview: { title: "Ringkasan", text: "Kota rumah panggung di tengah [[marsh]], setia kepada siapa pun yang membawa air tawar. Markas [[tide]]." } } } }, type: "City", props: { Region: "@cinder", Population: 6000 }, blocks: [{ title: "Overview", text: "A stilt town in the brackish [[marsh]], loyal to whoever brings fresh water. Headquarters of [[tide]]." }] },
      { key: "spire", title: "Emberfall Spire", i18n: { id: { title: "Menara Emberfall", props: ID_LOCATION, blocks: { Overview: { title: "Ringkasan", text: "Mercusuar yang dipahat di dalam kawah yang masih hidup. Apinya tak pernah padam selama tiga ratus tahun. Pusat [[lantern]]." } } } }, type: "Landmark", props: { Region: "@cinder" }, blocks: [{ title: "Overview", text: "A lighthouse carved into a living vent. Its flame has not gone out in three hundred years. Seat of the [[lantern]]." }] },
      { key: "boomtowers", title: "The Boom Towers", i18n: { id: { title: "Menara Rantai", props: ID_LOCATION, blocks: { Overview: { title: "Ringkasan", text: "Tiga menara basal yang menaikkan dan menurunkan rantai raksasa yang membentang di mulut [[grayharrow]]." }, Secrets: { title: "Rahasia", text: "Jangkar menara ketiga dicor ulang oleh [[kestrin]], dan sengaja dibuat cacat." } } } }, type: "Landmark", props: { Region: "@cinder" }, blocks: [{ title: "Overview", text: "Three basalt towers that raise and lower the great chain across the mouth of [[grayharrow]]." }, { title: "Secrets", text: "The third tower's anchor was recast by [[kestrin]] — badly, on purpose.", hidden: true }] },
      { key: "marsh", title: "The Brackwater", i18n: { id: { title: "Rawa Payau", props: ID_LOCATION, blocks: { Overview: { title: "Ringkasan", text: "Dataran alang-alang dan ladang garam di selatan pelabuhan. Rumah bagi [[moth]] dan orang-orang rumah panggung di [[hollowmere]]." } } } }, type: "Region", props: { Population: 9000 }, blocks: [{ title: "Overview", text: "Reed-flats and salt pans south of the harbour. Home of the [[moth]] and the stilt folk of [[hollowmere]]." }] },
      { key: "varr", title: "Old Varr", i18n: { id: { title: "Varr Lama", props: ID_LOCATION, blocks: { Overview: { title: "Ringkasan", text: "Ibu kota lama yang terkubur oleh [[ashfall]]. Menara-menaranya masih menyembul ke permukaan saat air surut paling rendah." } } } }, type: "Kingdom", props: { Population: 0 }, blocks: [{ title: "Overview", text: "The old capital, buried by the [[ashfall]]. Its towers still break the surface at the lowest tides." }] },
      // factions
      { key: "council", title: "The Salt Council", i18n: { id: { title: "Dewan Garam", props: ID_FACTION, blocks: { Overview: { title: "Ringkasan", text: "Sembilan rumah garam yang memiliki pelabuhan, rantai pelabuhan, dan, menurut kontrak, pasang-surutnya juga." }, Structure: { title: "Struktur", text: "Sembilan kursi, masing-masing satu suara, dan satu suara penentu yang tak pernah dipakai lagi sejak [[treaty]]." } } } }, type: "Guild", aliases: ["Salt Council"], props: { Leader: "@sella", Headquarters: "@grayharrow" }, blocks: [{ title: "Overview", text: "Nine salt houses who own the harbour, the boom and — by contract — the tides." }, { title: "Structure", text: "Nine seats, one vote each, and a tie-breaker nobody has used since the [[treaty]]." }] },
      { key: "lantern", title: "Lantern Order", i18n: { id: { title: "Ordo Lentera", aliases: ["Para Lentera"], props: ID_FACTION, blocks: { Beliefs: { title: "Keyakinan", text: "Setiap nyala api adalah janji bahwa gunung akan tertidur satu malam lagi. Lihat [[ashsong]] dan [[emberbinding]]." } } } }, type: "Religion", aliases: ["the Lanterns"], props: { Leader: "@ilva", Headquarters: "@spire" }, blocks: [{ title: "Beliefs", text: "Every flame is a promise that the mountain will sleep one more night. See [[ashsong]] and [[emberbinding]]." }] },
      { key: "tide", title: "The Tidebreakers", i18n: { id: { title: "Pendobrak Pasang", aliases: ["Para Pendobrak"], props: ID_FACTION, blocks: { Overview: { title: "Ringkasan", text: "Penyelundup, buruh dermaga, dan para pandai besi anak buah [[kestrin|Kestrin]], yang bersumpah membuka rantai pelabuhan untuk selamanya." } } } }, type: "Organization", aliases: ["Tidebreakers"], props: { Leader: "@oren", Headquarters: "@hollowmere", Allies: ["@lantern"] }, blocks: [{ title: "Overview", text: "Smugglers, dockhands and [[kestrin|Kestrin]]'s smiths, sworn to open the boom for good." }] },
      // items
      { key: "astrolabe", title: "The Ember Astrolabe", i18n: { id: { title: "Astrolab Bara", aliases: ["Astrolab"], props: ID_ITEM, blocks: { Description: { title: "Deskripsi", text: "Instrumen kuningan yang tidak menunjuk ke utara, melainkan ke arah letusan berikutnya." }, History: { title: "Sejarah", text: "Ditemukan kembali dari [[varr]] oleh [[vantorre]] setahun sebelum [[ashfall]]." } } } }, type: "Artifact", aliases: ["Astrolabe"], props: { Owner: "@maelis", Origin: "@spire", Rarity: "Legendary" }, blocks: [{ title: "Description", text: "A brass instrument that points not north, but toward the next eruption." }, { title: "History", text: "Recovered from [[varr]] by [[vantorre]] a year before the [[ashfall]]." }] },
      { key: "hook", title: "Tidebreaker's Hook", i18n: { id: { title: "Kait Sang Pendobrak", props: ID_ITEM, blocks: { Description: { title: "Deskripsi", text: "Galah kait perahu dengan mata yang diasah tajam dan sembilan torehan, satu untuk setiap rumah garam." } } } }, type: "Weapon", props: { Owner: "@oren", Origin: "@hollowmere", Rarity: "Uncommon" }, blocks: [{ title: "Description", text: "A boat-hook with a filed edge and nine notches — one for every salt house." }] },
      { key: "wick", title: "The First Wick", i18n: { id: { title: "Sumbu Pertama", props: ID_ITEM, blocks: { Description: { title: "Deskripsi", text: "Sumbu yang menghitam, disimpan di bawah sungkup kaca. Para Lentera percaya sumbu inilah yang menyalakan [[spire]]." } } } }, type: "Relic", props: { Owner: "@lantern", Origin: "@spire", Rarity: "Rare" }, blocks: [{ title: "Description", text: "A blackened wick kept under glass. The Lanterns say it lit [[spire]]." }] },
      // ecology
      { key: "moth", title: "Ash Moth", i18n: { id: { title: "Ngengat Abu", props: idEcology("Kerak garam dan minyak lampu"), blocks: { Overview: { title: "Ringkasan", text: "Ngengat bersayap kelabu yang berkerumun sebelum letusan. Para pelaut membaca arah terbangnya seperti membaca cuaca." } } } }, type: "Fauna", props: { Habitat: ["@marsh", "@cinder"], Diet: "Salt crust and lamp oil" }, blocks: [{ title: "Overview", text: "Grey-winged moths that swarm before eruptions. Sailors read their flight like weather." }] },
      { key: "saltbloom", title: "Saltbloom", i18n: { id: { title: "Kembang Garam", props: idEcology(), blocks: { Overview: { title: "Ringkasan", text: "Bunga putih yang hanya tumbuh di ladang garam; diseduh menjadi teh pahit kegemaran Dewan." } } } }, type: "Flora", props: { Habitat: ["@marsh"], Diet: "—" }, blocks: [{ title: "Overview", text: "A white flower that grows only on salt pans; brewed into the Council's bitter tea." }] },
      // events
      { key: "ashfall", title: "Night of Falling Ash", i18n: { id: { title: "Malam Hujan Abu", props: ID_EVENT, blocks: { Summary: { title: "Ringkasan", text: "Letusan yang mengubur [[varr]] dan menjadikan [[grayharrow]] satu-satunya pelabuhan yang aman." }, Aftermath: { title: "Dampak", text: "[[treaty]], rantai pelabuhan, dan empat puluh tahun Damai Garam." } } } }, type: "Disaster", props: { Date: "12 Embertide, 0 AF", Location: "@varr", Participants: ["@vantorre"] }, blocks: [{ title: "Summary", text: "The eruption that buried [[varr]] and made [[grayharrow]] the only safe port." }, { title: "Aftermath", text: "The [[treaty]], the boom, and forty years of the Salt Peace." }] },
      { key: "treaty", title: "Treaty of Grayharrow", i18n: { id: { title: "Perjanjian Grayharrow", props: ID_EVENT, blocks: { Summary: { title: "Ringkasan", text: "Kesepakatan yang menyerahkan pelabuhan kepada [[council]] sebagai ganti pasokan gandum." } } } }, type: "Event", props: { Date: "1 Tidecall, 3 AF", Location: "@grayharrow", Participants: ["@council"] }, blocks: [{ title: "Summary", text: "The accord that handed the harbour to [[council]] in exchange for grain." }] },
      { key: "siege", title: "Siege of the Boom", i18n: { id: { title: "Pengepungan Rantai", props: ID_EVENT, blocks: { Summary: { title: "Ringkasan", text: "Tiga malam kapal-kapal api menggempur rantai. Rantainya bertahan. [[oren]] tidak." } } } }, type: "Battle", props: { Date: "20 Harrowing, 38 AF", Location: "@boomtowers", Participants: ["@oren", "@tide", "@council"] }, blocks: [{ title: "Summary", text: "Three nights of fire-ships against the chain. The chain held. [[oren]] did not." }] },
      { key: "lanternnight", title: "Night of Lanterns", i18n: { id: { title: "Malam Lentera", props: ID_EVENT, blocks: { Summary: { title: "Ringkasan", text: "Setiap keluarga membawa pelita menaiki tangga [[spire]]. Inilah satu-satunya malam rantai pelabuhan dibiarkan terbuka." } } } }, type: "Festival", props: { Date: "1 Lanternfast", Location: "@spire", Participants: ["@lantern"] }, blocks: [{ title: "Summary", text: "Every household carries a lamp up the steps of [[spire]]. The one night the boom stays open." }] },
      // lore
      { key: "ashsong", title: "The Ashsong", i18n: { id: { title: "Kidung Abu", props: ID_LORE, blocks: { Overview: { title: "Ringkasan", text: "Himne yang konon dinyanyikan oleh gunung itu sendiri sebelum ia terbangun." } } } }, type: "Myth", props: { Related: ["@spire", "@lantern"] }, blocks: [{ title: "Overview", text: "A hymn said to be sung by the mountain itself before it wakes." }] },
      { key: "emberbinding", title: "Emberbinding", i18n: { id: { title: "Pengikatan Bara", props: ID_LORE, blocks: { Overview: { title: "Ringkasan", text: "Praktik Ordo Lentera untuk menyimpan panas di dalam kuningan dan kaca. Lambat, mahal, dan tak pernah benar-benar aman." }, Details: { title: "Rincian", text: "- Satu ikatan bertahan satu musim\n- Kuningan paling kuat menahannya\n- Setiap ikatan mengikis penglihatan si pengikat" } } } }, type: "Magic System", props: { Related: ["@lantern", "@astrolabe"] }, blocks: [{ title: "Overview", text: "The Lantern practice of holding heat in brass and glass. Slow, costly, and never quite safe." }, { title: "Details", text: "- A binding lasts a season\n- Brass holds it best\n- Every binding shortens the binder's sight" }] },
      { key: "cant", title: "Harbour Cant", i18n: { id: { title: "Sandi Pelabuhan", props: ID_LORE, blocks: { Overview: { title: "Ringkasan", text: "Bahasa gaul dermaga yang disusun dari angka-angka tabel pasang. *\"Low nine\"* berarti rantai pelabuhan sedang lemah malam ini." } } } }, type: "Language", props: { Related: ["@grayharrow", "@tide"] }, blocks: [{ title: "Overview", text: "Dockside slang built from tide-table numbers. *\"Low nine\"* means the boom is weak tonight." }] },
    ]);

    await w.imageMap({
      key: "coastmap",
      title: "The Cinder Coast",
      i18n: { id: { title: "Pesisir Bara" } },
      svg: { svg: coastSvg(), width: 1600, height: 1000 },
      layers: ["Politics", "Routes"],
      pins: [
        { at: [0.44, 0.3], label: "Grayharrow", card: "grayharrow", icon: "castle", size: "lg" },
        { at: [0.72, 0.82], label: "Hollowmere", card: "hollowmere", icon: "house" },
        { at: [0.82, 0.19], label: "Emberfall Spire", card: "spire", icon: "flame", color: "#f97316", i18n: { id: "Menara Emberfall" } },
        { at: [0.5, 0.24], label: "Boom Towers", card: "boomtowers", icon: "tower-control", color: "#94a3b8", size: "sm", i18n: { id: "Menara Rantai" } },
        { at: [0.25, 0.55], label: "Old Varr (drowned)", card: "varr", icon: "skull", color: "#a1a1aa", size: "sm", i18n: { id: "Varr Lama (tenggelam)" } },
      ],
      zones: [
        { points: [[0.35, 0.22], [0.55, 0.24], [0.56, 0.46], [0.39, 0.48]], label: "Salt Council waters", card: "council", color: "#60a5fa", layer: "Politics", i18n: { id: "Perairan Dewan Garam" } },
        { points: [[0.6, 0.7], [0.85, 0.72], [0.8, 0.9], [0.58, 0.88]], label: "The Brackwater", card: "marsh", color: "#86efac", pattern: "dots", layer: "Politics", i18n: { id: "Rawa Payau" } },
      ],
      paths: [{ points: [[0.72, 0.82], [0.62, 0.62], [0.5, 0.42], [0.44, 0.3]], label: "Smugglers' run", card: "tide", color: "#fbbf24", dash: "dashed", layer: "Routes", i18n: { id: "Jalur penyelundup" } }],
      labels: [{ at: [0.19, 0.09], text: "Sea of Glass", size: "lg", color: "#cfe3ec", font: "Fraunces", italic: true, i18n: { id: "Laut Kaca" } }],
    });

    await w.timeline({
      key: "history",
      title: "History of the Reach",
      calendar: RECKONING,
      i18n: { id: { title: "Sejarah Ashen Reach" } },
      lanes: ["The Mountain", "The Harbour", "The Rebels"],
      items: [
        { type: "age", title: "Age of Vents", start: { year: -310 }, end: { year: 0 }, color: "#f97316", icon: "flame", cards: ["spire"], lane: "The Mountain", i18n: { id: { title: "Zaman Kawah" } } },
        { title: "Night of Falling Ash", start: { year: 0, month: 5, day: 12 }, color: "#ef4444", icon: "cloud-lightning", cards: ["ashfall", "varr"], lane: "The Mountain", i18n: { id: { title: "Malam Hujan Abu" } } },
        { title: "Treaty of Grayharrow", start: { year: 3, month: 2, day: 1 }, color: "#60a5fa", icon: "scroll-text", cards: ["treaty", "council"], lane: "The Harbour", i18n: { id: { title: "Perjanjian Grayharrow" } } },
        { type: "age", title: "The Salt Peace", start: { year: 3 }, end: { year: 41 }, color: "#94a3b8", icon: "coins", cards: ["council"], lane: "The Harbour", i18n: { id: { title: "Damai Garam" } } },
        { title: "Siege of the Boom", start: { year: 38, month: 8, day: 20 }, color: "#fbbf24", icon: "anchor", cards: ["siege", "oren"], lane: "The Rebels", i18n: { id: { title: "Pengepungan Rantai" } } },
        { title: "Kestrin disappears", start: { year: 41, month: 3, day: 2 }, color: "#a78bfa", icon: "user-x", cards: ["kestrin"], lane: "The Rebels", i18n: { id: { title: "Kestrin menghilang" } } },
      ],
    });

    // Periods (temporal mode): from Vantorre's last years to Kestrin's disappearance.
    await w.periods({
      periods: [
        { key: "before", name: "Before the Ashfall", start: [-12], color: "#f97316" },
        { key: "ashfall", name: "The Ashfall", start: [0], color: "#ef4444" },
        { key: "peace", name: "The Salt Peace", start: [3], color: "#94a3b8" },
        { key: "siege", name: "The Siege of the Boom", start: [38], color: "#fbbf24" },
        { key: "now", name: "Kestrin's disappearance", start: [41], end: [42], color: "#a78bfa" },
      ],
    });

    await w.tree({
      key: "webs",
      title: "Webs of Grayharrow",
      variants: ["Before the Ashfall"],
      nodes: [
        { id: "maelis", card: "maelis", at: [0, 0] },
        { id: "oren", card: "oren", at: [340, 0] },
        { id: "kestrin", card: "kestrin", at: [170, 240] },
        { id: "ilva", card: "ilva", at: [-320, 220] },
        { id: "vantorre", card: "vantorre", at: [-320, -220], deceased: true },
        { id: "sella", card: "sella", at: [640, 200] },
        { id: "vantorre2", card: "vantorre", at: [0, -260], variant: "Before the Ashfall" },
        { id: "maelis2", card: "maelis", at: [0, 0], variant: "Before the Ashfall" },
      ],
      edges: [
        { from: "maelis", to: "oren", rel: "Ally of", since: "siege" },
        { from: "oren", to: "kestrin", rel: "Ally of", since: "siege", until: "siege" },
        { from: "ilva", to: "maelis", rel: "Rival of" },
        { from: "vantorre", to: "maelis", rel: "Mentor of", until: "before" },
        // periods: Oren runs the Council's blockade in the Salt Peace; after the Siege he serves Sella in secret
        { from: "oren", to: "sella", rel: "Serves", label: "Blockade-runner for the Council", since: "peace", until: "peace" },
        { from: "oren", to: "sella", rel: "Serves", label: "Serves (secretly)", since: "siege" },
        { from: "vantorre2", to: "maelis2", rel: "Mentor of", variant: "Before the Ashfall" },
      ],
      notes: [
        {
          at: [640, -120],
          text: "Temporal mode: pick a period in the toolbar — watch Oren change sides after the Siege. The graph view has a time slider.",
          color: "#c4b5fd",
          i18n: { id: "Mode temporal: pilih periode di toolbar — lihat Oren berpindah pihak setelah Pengepungan. Graf punya penggeser waktu." },
        },
      ],
    });

    // Values per period: who is alive, and whose side Oren is on.
    await w.propsOverTime("vantorre", { Status: { before: "Alive", ashfall: "Deceased" } });
    await w.propsOverTime("kestrin", { Status: { before: "Alive", now: "Missing" } });
    await w.propsOverTime("oren", { Role: { peace: "Council blockade-runner", siege: "Exiled captain" }, Faction: { peace: ["@council"], siege: ["@tide"] } });
    await w.propsOverTime("maelis", { Role: { before: "Apprentice cartographer", peace: "Chief cartographer" } });

    await w.canvas({
      key: "heist",
      title: "Harbour Heist Board",
      nodes: [
        { id: "sec", type: "section", at: [-40, -60], w: 900, h: 620, title: "Opening the boom", color: "#fb923c" },
        { id: "k", type: "card", card: "kestrin", at: [0, 0], parent: "sec" },
        { id: "t", type: "card", card: "boomtowers", at: [300, 0], w: 260, h: 200, parent: "sec" },
        { id: "o", type: "card", card: "oren", at: [600, 0], parent: "sec" },
        { id: "n1", type: "text", at: [0, 340], text: "Boom chain weak point: third tower, low tide.", color: "#fde68a", sticky: true, parent: "sec" },
        { id: "n2", type: "text", at: [300, 260], text: "Who warned Oren? Maybe Ilva.", color: "#fecaca", sticky: true, parent: "sec" },
      ],
      edges: [
        { from: "k", to: "t", label: "sabotages" },
        { from: "o", to: "t", label: "leads the crews", style: "dashed" },
      ],
    });

    await w.dialogue({
      key: "towertalk",
      title: "At the Third Tower",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "oren", at: [0, 0], line: "Tide's turning. If the anchor's as bad as you say, we have one hour.", choices: [{ text: "It's worse.", to: "n2" }, { text: "Show him the chart.", to: "n3" }] },
        { id: "n2", speaker: "maelis", at: [-260, 200], line: "It's worse. Kestrin cast it hollow. One good pull and the chain drops.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n3", speaker: "maelis", at: [260, 200], line: "Here — the shelf, the soundings. One crossing. Then I burn it.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n4", speaker: "oren", at: [0, 400], line: "And if the Council finds out who drew it?", choices: [{ text: "They won't.", to: null }, { text: "Then I'll need your hook.", to: null }] },
      ],
    });

    await w.note("sessionideas", "Session Ideas", "- Open with the boom closing on the refugees' skiffs.\n- Who warned [[oren]]? Maybe [[ilva]].\n- The [[moth]] swarm as an eruption warning.\n\n!secret Endgame: [[sella]] opens the boom herself and takes the credit.", {
      i18n: {
        id: {
          title: "Ide Sesi",
          text: "- Buka dengan rantai pelabuhan yang menutup tepat di depan sampan-sampan pengungsi.\n- Siapa yang memperingatkan [[oren]]? Mungkin [[ilva]].\n- Kerumunan [[moth]] sebagai pertanda letusan.\n\n!secret Akhir cerita: [[sella]] sendiri yang membuka rantai itu, lalu mengklaim jasanya.",
        },
      },
    });
    await w.note("glossary", "Harbour Cant Glossary", "- **Low nine** — the boom is weak tonight\n- **Salt-quiet** — bribed\n- **Lantern-late** — after the boom has closed\n\nSee [[cant]].", {
      i18n: {
        id: {
          title: "Glosarium Sandi Pelabuhan",
          text: "- **Low nine** — rantai pelabuhan sedang lemah malam ini\n- **Salt-quiet** — sudah disuap\n- **Lantern-late** — setelah rantai pelabuhan ditutup\n\nLihat [[cant]].",
        },
      },
    });

    await w.story({
      key: "novel",
      title: "Ash Upon the Water",
      subtitle: "A tale of the Cinder Coast",
      author: "Demo Author",
      cover: { style: "hardcover", color: "#4a2231", texture: "leather" },
      chapters: [
        {
          title: "The Boom at Dusk",
          text: "The boom closed at dusk, as it always did, and the whole harbour of [[grayharrow|Grayharrow]] seemed to exhale.\n\n[[maelis|Maelis]] stood at the window of the chart-room with ink drying on her fingers. Out past the chain, three skiffs waited with their lanterns hooded.\n\nShe knew the tide tables by heart. In an hour the water would drop far enough to show the old basalt shelf — and a small boat could slip over it, if someone guided it.\n\nOn the far cliff, [[spire|Emberfall Spire]] burned steady and red, the way it had every night for three hundred years.",
        },
        {
          title: "The Lower Steps",
          text: "[[oren|Oren]] found her on the lower steps, where the Lantern priests left their spent wicks.\n\n\"You've drawn it,\" he said. It wasn't a question.\n\nShe unrolled the chart just enough to show the shelf, the soundings in her small neat hand, and a pencil line that ended nowhere a Council map had ever marked.\n\n\"One crossing,\" she said. \"Then I burn it.\"\n\nAbove them the mountain made a sound like a held breath.",
        },
        {
          title: "Low Nine",
          text: "By the time the [[moth|ash moths]] came, the skiffs were already moving.\n\nMaelis counted the towers. One, two — and the third, where [[kestrin|Kestrin]] had left his mark in the iron.",
          publish: false,
        },
      ],
      notes: [
        { title: "Chart as a character", text: "Every chapter, the chart changes hands once.", chapter: 1 },
        { title: "Ilva's warning", text: "Plant [[ilva]]'s prophecy in chapter 2 so chapter 3 can pay it off." },
      ],
    });

    // ── The Bay of Naples, redrawn as the Cinder Coast (real-world map, parchment style) ──
    await w.cards([
      {
        key: "lownine",
        title: "The Low Nine",
        type: "Landmark",
        aliases: ["Low Nine tavern"],
        i18n: {
          id: {
            title: "The Low Nine",
            aliases: ["Kedai Low Nine"],
            props: ID_LOCATION,
            blocks: {
              Overview: { title: "Ringkasan", text: "Kedai di dermaga [[grayharrow]] yang namanya diambil dari istilah [[cant]] untuk rantai yang lemah. Kamar-kamar di lantai atas disewakan per pasang, bukan per malam." },
              "Notable places": { title: "Tempat penting", text: "Ruang utama, tempat [[oren]] menerima para pengikutnya; gudang, tempat [[tide]] menyimpan minyak untuk kapal api." },
            },
          },
        },
        props: { Region: "@cinder", Ruler: "@tide" },
        blocks: [
          { title: "Overview", text: "A dockside tavern in [[grayharrow]] named after the [[cant]] for a weak boom. Upstairs rooms rent by the tide, not the night." },
          { title: "Notable places", text: "The common room, where [[oren]] holds court; the storeroom, where [[tide]] keeps the fire-ship oil." },
        ],
      },
    ]);
    await w.worldMap({
      key: "realcoast",
      title: "The Coast, on a Real Map",
      preset: "parchment",
      style: { labelCase: "upper", labelSpacing: 0.12, coastline: 1.4 },
      camera: { center: [14.28, 40.8], zoom: 10.2, pitch: 20 },
      layers: ["Politics", "Routes"],
      pins: [
        { at: [14.268, 40.838], label: "Grayharrow", card: "grayharrow", icon: "castle", size: "lg" },
        { at: [14.426, 40.821], label: "Emberfall Spire", card: "spire", icon: "flame", color: "#c2410c", size: "lg" },
        { at: [14.248, 40.829], label: "The Boom Towers", card: "boomtowers", icon: "tower-control", color: "#57534e", size: "sm" },
        { at: [14.53, 40.74], label: "Hollowmere", card: "hollowmere", icon: "house" },
        { at: [14.07, 40.815], label: "Old Varr (drowned)", card: "varr", icon: "skull", color: "#78716c", size: "sm" },
      ],
      zones: [
        { points: [[14.2, 40.84], [14.3, 40.845], [14.33, 40.79], [14.22, 40.77]], label: "Salt Council waters", card: "council", color: "#1d4ed8", opacity: 0.18, pattern: "hatch", layer: "Politics" },
        { points: [[14.47, 40.78], [14.6, 40.78], [14.6, 40.7], [14.47, 40.7]], label: "The Brackwater", card: "marsh", color: "#15803d", opacity: 0.2, pattern: "dots", layer: "Politics" },
      ],
      paths: [{ points: [[14.53, 40.74], [14.42, 40.76], [14.32, 40.8], [14.268, 40.838]], label: "Smugglers' run", card: "tide", color: "#b45309", width: 4, dash: "dashed", layer: "Routes" }],
      labels: [{ at: [14.12, 40.72], text: "Sea of Glass", size: "lg", color: "#44403c", italic: true, font: "IM Fell English" }],
    });
    await w.indoorPlan({ key: "tavern", title: "The Low Nine", templates: ["tavern"], rooms: { "Common room": "lownine" } });
    await w.indoorPlan({ key: "vaults", title: "The Drowned Vaults of Old Varr", templates: ["dungeon"], rooms: { "Throne room": "varr", Vault: "astrolabe" } });

    await w.cards([
      {
        key: "guide",
        title: "Welcome to the Reach",
        type: "Region",
        i18n: {
          id: {
            title: "Selamat Datang di Ashen Reach",
            props: ID_LOCATION,
            blocks: {
              "Start here": { title: "Mulai di sini", text: "Dunia contoh ini memperlihatkan penyiapan **Fantasi** yang lengkap: tokoh seperti [[maelis]] dan [[oren]], faksi seperti [[council]], tempat, pusaka, ekologi, peristiwa, lore, dan sebuah naskah, semuanya saling terhubung." },
              "The coast": { title: "Pesisir" },
              "The coast on a real map": { title: "Pesisir di peta dunia nyata" },
              "The Low Nine (floor plan)": { title: "The Low Nine (denah)" },
              History: { title: "Sejarah" },
              "Who's who": { title: "Daftar tokoh" },
            },
          },
        },
        cover: "✦",
        blocks: [
          { title: "Start here", text: "This sample world shows a complete **Fantasy** setup: people like [[maelis]] and [[oren]], factions such as [[council]], places, relics, ecology, events, lore and a manuscript — all linked." },
          { title: "The coast", embed: "coastmap" },
          { title: "The coast on a real map", embed: "realcoast" },
          { title: "The Low Nine (floor plan)", embed: "tavern" },
          { title: "History", embed: "history" },
          { title: "Who's who", embed: "webs" },
        ],
      },
    ]);


    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    await w.installTools("all");
    await w.table({
      key: "tolls",
      title: "Harbour Tolls",
      columns: [["Cargo"], ["Toll (salt marks)", "number"], ["Collecting house", "select", ["First House", "Fourth House", "Ninth House"]], ["Collected at", "card"], ["Contraband", "check"]],
      rows: [
        ["Grain, per sack", 2, "First House", "@boomtowers", false],
        ["Ash-glass, per crate", 9, "Fourth House", "@grayharrow", false],
        ["Lamp oil, per cask", 4, "First House", "@boomtowers", false],
        ["Saltbloom tea, per chest", 6, "Ninth House", "@hollowmere", false],
        ["Passage past the boom", 30, "Fourth House", "@boomtowers", true],
        ["Charts of the coast", 50, "Ninth House", "@grayharrow", true],
      ],
    });
    await w.dictionary({
      key: "cantlexicon",
      title: "Harbour Cant Lexicon",
      language: "Harbour Cant",
      notes: "Dock-talk of the Cinder Coast, chalked on pilings in tide-marks so the Council's clerks walk past it. See the Harbour Cant card.",
      script: { name: "Tide-marks", map: "a=ᚫ b=ᛒ d=ᛞ e=ᛖ g=ᚷ h=ᚺ i=ᛁ k=ᚲ l=ᛚ m=ᛗ n=ᚾ o=ᛟ r=ᚱ s=ᛊ t=ᛏ u=ᚢ w=ᚹ" },
      entries: [
        { word: "low nine", pos: "phrase", senses: [["the boom is weak tonight", "Low nine, lantern-late.", "The chain is slack; come after it closes."]], card: "lownine" },
        { word: "salt-quiet", pos: "adjective", senses: ["bribed", "(of a guard) looking the other way"], card: "council" },
        { word: "lantern-late", pos: "adverb", senses: ["after the boom has closed for the night"], card: "lantern" },
        { word: "harrow", pos: "noun", senses: ["the harbour chain", "any debt you can't sail past"], card: "boomtowers" },
        { word: "ashwater", pos: "noun", senses: ["rain after an eruption; bad luck for a voyage"], card: "ashfall" },
        { word: "moth-read", pos: "verb", senses: [["to forecast by the flight of ash moths", "She moth-read the bay and turned back.", ""]], card: "moth" },
        { word: "tidebreak", pos: "verb", senses: ["to run the blockade"], card: "tide" },
        { word: "tidebreaker", ipa: "/ˈtaɪdˌbreɪkər/", pos: "noun", senses: ["one who runs the blockade"], etym: "tidebreak + -er", from: "tidebreak" },
        { word: "grain-ninth", pos: "noun", senses: ["a small player with large plans"], etym: "after the ninth salt house", card: "sella" },
      ],
    });
    await w.embed({
      key: "wanted",
      title: "Wanted Poster: Oren Duskmere",
      caption: "Posted on every piling in Grayharrow after the Siege of the Boom.",
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="600" height="800" viewBox="0 0 600 800">
        <defs><filter id="p"><feTurbulence baseFrequency=".9" numOctaves="3"/><feColorMatrix values="0 0 0 0 .45 0 0 0 0 .35 0 0 0 0 .2 0 0 0 .18 0"/></filter></defs>
        <rect width="600" height="800" fill="#e8d9b0"/><rect width="600" height="800" filter="url(#p)"/>
        <rect x="24" y="24" width="552" height="752" fill="none" stroke="#5b4630" stroke-width="4"/>
        <text x="300" y="120" text-anchor="middle" font-family="Georgia, serif" font-size="92" font-weight="bold" fill="#3b2a1a" letter-spacing="8">WANTED</text>
        <text x="300" y="170" text-anchor="middle" font-family="Georgia, serif" font-size="26" fill="#5b4630" font-style="italic">for running the boom &amp; burning Council ships</text>
        <rect x="150" y="200" width="300" height="320" fill="#d6c294" stroke="#5b4630" stroke-width="3"/>
        <circle cx="300" cy="320" r="62" fill="#5b4630"/><path d="M190 520 C200 420 400 420 410 520 Z" fill="#5b4630"/>
        <path d="M245 300 h110" stroke="#d6c294" stroke-width="10"/>
        <text x="300" y="590" text-anchor="middle" font-family="Georgia, serif" font-size="44" fill="#3b2a1a">OREN DUSKMERE</text>
        <text x="300" y="640" text-anchor="middle" font-family="Georgia, serif" font-size="22" fill="#5b4630">called "Duskmere" · carries a notched boat-hook</text>
        <text x="300" y="705" text-anchor="middle" font-family="Georgia, serif" font-size="34" font-weight="bold" fill="#7c2d12">REWARD: 300 SALT MARKS</text>
        <text x="300" y="748" text-anchor="middle" font-family="Georgia, serif" font-size="16" fill="#5b4630">By order of the Salt Council of Grayharrow</text>
      </svg>`,
    });
    await w.soundscape({
      key: "coastsounds",
      title: "Cinder Coast Ambience",
      scenes: [
        { name: "Grayharrow Docks", category: "Settlements", layers: [["surf", 0.45], ["crowd", 0.35], ["bells", 0.15], ["wind", 0.2]] },
        { name: "The Spire's Flame", category: "Community", layers: [["fire", 0.6], ["drone", 0.25], ["wind", 0.3]] },
        { name: "Night of Falling Ash", category: "Dark places", layers: [["dark-drone", 0.55], ["wind", 0.5], ["thunder", 0.5]] },
        { name: "The Brackwater at Dusk", category: "Nature", layers: [["frogs", 0.45], ["crickets", 0.35], ["stream", 0.3]] },
      ],
      pads: [["Boom horn", "horn"], ["War drum", "drum"], ["Lantern bell", "bell"], ["Salt marks", "coins"], ["Splash", "splash"], ["Temple gong", "gong"]],
    });
    await w.tradeNetwork({
      key: "salttrade",
      title: "Salt & Ash Trade",
      goods: [
        { id: "salt", name: "Salt", icon: "gem", price: 6, color: "#e5e7eb" },
        { id: "grain", name: "Grain", icon: "wheat", price: 4, color: "#facc15", seasons: [0.8, 1.3, 1.6, 0.3] },
        { id: "glass", name: "Ash-glass", icon: "sparkles", price: 15, color: "#94a3b8" },
        { id: "oil", name: "Lamp oil", icon: "flame", price: 8, color: "#fb923c" },
        { id: "tea", name: "Saltbloom tea", icon: "leaf", price: 11, color: "#86efac", seasons: [1.4, 1.2, 0.8, 0.2] },
      ],
      markets: [
        { id: "m-gray", name: "Grayharrow", at: [420, 200], card: "grayharrow", supply: { salt: 2 }, demand: { grain: 5, oil: 2, tea: 1 } },
        { id: "m-hollow", name: "Hollowmere", at: [120, 420], card: "hollowmere", supply: { tea: 3, grain: 2 }, demand: { salt: 1, oil: 1 } },
        { id: "m-pans", name: "Brackwater salt pans", at: [420, 540], card: "marsh", supply: { salt: 8 }, demand: { grain: 2 } },
        { id: "m-spire", name: "Emberfall Spire", at: [800, 100], card: "spire", supply: { glass: 2 }, demand: { oil: 5, grain: 1 } },
        { id: "m-varr", name: "Old Varr (salvage)", at: [860, 460], card: "varr", supply: { glass: 4 }, demand: { oil: 1 } },
      ],
      routes: [
        ["m-gray", "m-hollow", 4, 0.08],
        ["m-hollow", "m-pans", 2, 0.02],
        ["m-pans", "m-gray", 3, 0.05],
        ["m-gray", "m-spire", 3, 0.04],
        ["m-spire", "m-varr", 6, 0.25, 3],
        ["m-varr", "m-pans", 5, 0.15],
      ],
    });
    await w.conversation({
      key: "lownineconvo",
      title: "At the Low Nine",
      lines: [
        ["kestrin", "The third tower's winch slips on the ninth turn. Always has."],
        ["oren", "You forged it that way."],
        ["kestrin", "I forged it the way I was paid to."],
        ["sella", "Gentlemen. The Council can hear a whisper through basalt."],
        ["oren", "Then the Council knows we're thirsty. Low nine, Sella?"],
        ["sella", "Low nine. Lantern-late. And you never saw me."],
      ],
    });
    await w.worldGraph({ key: "powergraph", title: "Powers of the Coast (graph)", hideTypes: ["Event"], hideDocs: true });
    await w.clocks({
      key: "threats",
      title: "Harbour Threats",
      clocks: [
        { name: "The mountain wakes", segments: 8, filled: 3, color: "#f97316", card: "spire", note: "Every ember charge spent adds a segment." },
        { name: "The boom fails", segments: 6, filled: 4, color: "#94a3b8", card: "boomtowers" },
        { name: "The Council finds the fourth harbour", segments: 4, filled: 1, color: "#fcd34d", card: "maelis" },
        { name: "Fire-ships ready", segments: 6, filled: 5, color: "#fb7185", card: "tide" },
      ],
    });
    w.appendBlocks("sella", [{ title: "Leverage", tool: "radar-chart", data: radarData("#fcd34d", [["Salt", 4], ["Ships", 2], ["Secrets", 9], ["Allies", 3], ["Coin", 7], ["Nerve", 8]]) }]);
    await w.chat({
      key: "tidestone",
      title: "Chat: The Tidestone (Crier's Board)",
      skin: "feed",
      name: "The Tidestone",
      members: [
        { card: "maelis", handle: "@mapwright" },
        { name: "Salt Exchange Clerk", handle: "@saltexchange", role: "Council notices" },
        { card: "oren", handle: "@duskmere" },
        { card: "sella", handle: "@grainninth", role: "Ninth House" },
        { card: "kestrin", handle: "@anvil" },
        { card: "ilva", handle: "@spireflame", role: "Lantern Order" },
        { name: "Third Tower Warden", handle: "@thirdtower", role: "Boom Towers" },
        { name: "Tessaly of the Low Nine", handle: "@lownine" },
      ],
      pov: "maelis",
      theme: "dark",
      accent: "#f97316",
      messages: [
        ["system", "An in-world feed: the Tidestone, an ember-bound slate in the Salt Exchange. Chalk a notice on it and it shows on every copy-stone from Grayharrow to Hollowmere. 28 Harrowing, 41 AF."],
        ["Salt Exchange Clerk", "BY ORDER OF THE SALT COUNCIL: 300 salt marks for OREN DUSKMERE, who ran the boom and burned Council ships. Carries a notched boat-hook. Word to the Boom Towers, not the taverns.", { id: "p1", time: "dawn bell", likes: 41, likedBy: ["sella"] }],
        ["oren", "Three hundred? It was four hundred after the Siege. Somebody on the Council has been trimming my price.", { parent: "p1", id: "c1", time: "dawn bell" }],
        ["sella", "Salt is dear this season, Captain. Everyone's price is falling.", { parent: "p1", reply: "c1", id: "c2", likes: 12 }],
        ["kestrin", "Low nine.", { parent: "p1", id: "c3", time: "lantern-late" }],
        ["maelis", "…Kestrin? Where are you chalking from?", { parent: "p1", reply: "c3", id: "c4" }],
        ["ilva", "Nine days to the Night of Lanterns. Every household carries a lamp up the Spire steps, and the boom stays open until the last flame is down. The Ashsong has been louder this month. Bring two lamps.", { id: "p2", time: "noon bell", likes: 212, likedBy: ["sella", "oren"] }],
        ["Third Tower Warden", "The boom stays open on Lanternfast because the Treaty says so. It does not stay open for louder humming.", { parent: "p2", id: "c5" }],
        ["ilva", "The mountain doesn't read treaties, Warden.", { parent: "p2", reply: "c5", id: "c6", likes: 58 }],
        ["maelis", "Ash moths over the Brackwater at first light. Flying east.", { parent: "p2", id: "c7" }],
        ["ilva", "So you do listen, Mae.", { parent: "p2", reply: "c7", id: "c8", likes: 9 }],
        ["Tessaly of the Low Nine", "Rumour from the upstairs rooms: somebody has found a fourth harbour. Drinks on the house for whoever brings me the chart.", { id: "p3", time: "lantern-late", likes: 96, likedBy: ["oren"] }],
        ["sella", "Charts of the coast are contraband. Fifty marks toll, should anyone ask.", { parent: "p3", id: "c9" }],
        ["Salt Exchange Clerk", "The Council pays twice what the Low Nine pours.", { parent: "p3", reply: "c9", id: "c10" }],
        ["oren", "Nobody has found anything. Go to bed, Tessaly.", { parent: "p3", id: "c11", likes: 3 }],
      ],
    });
    w.appendBlocks("grayharrow", [{ title: "The Tidestone (crier's board)", embed: "tidestone", i18n: { id: "Tidestone (papan pengumuman)" } }]);
    w.toolsTour("guide", {
      notes: {
        chat: "The Tidestone, an ember-bound notice slate, shown as a feed of bounties, prophecies and tavern rumours.",
        embed: "An SVG handout from the world's media.",
        "trade-routes": "Press play and watch grain prices climb every winter.",
        "progress-clocks": "A Extensions (sandbox) tool — the same SDK any user can build with.",
      },
    });

    const r = await w.finish({
      wiki: { visibility: "unlisted", layout: "default", title: "The Ashen Reach", description: "Salt, ash and the last safe harbour.", featured: ["grayharrow", "maelis", "astrolabe", "council"], banner: true, colorPreset: "ember" },
    });
    // The interactive demo ("The Crossing at Low Tide"): Oren's trust bound to his card, Grayharrow's status changed per reader.
    const demo = await seedInteractiveDemo({ worldId: w.worldId, userId });
    await w.stableStorySlug(demo.storyId, "The Crossing at Low Tide");
    return { worldId: w.worldId, ...r };
  },
};

export default def;
