// Sample world — Tabletop campaign kit: "The Brinewake" (original content).
import { SampleWorld, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

/** Dedent template-literal markup so bullets / headings start at column 0. */
const dd = (s: string) => s.replace(/^[ \t]+/gm, "").trim();

// Bahasa Indonesia: shared property labels / select option labels (canonical English values stay the same).
const ID_CHAR = {
  Player: { name: "Pemain" },
  Class: { name: "Kelas" },
  Faction: { name: "Faksi" },
  Location: { name: "Lokasi" },
  Attitude: { name: "Sikap", options: { Friendly: "Bersahabat", Neutral: "Netral", Hostile: "Bermusuhan", Unknown: "Tidak diketahui" } },
};
const ID_QUEST = {
  Status: { name: "Status", options: { Hook: "Pancingan", Active: "Aktif", Completed: "Selesai", Failed: "Gagal" } },
  "Quest giver": { name: "Pemberi misi" },
  Location: { name: "Lokasi" },
  Reward: { name: "Imbalan" },
};
const ID_PLACE = {
  Region: { name: "Wilayah" },
  Danger: { name: "Bahaya", options: { Safe: "Aman", Low: "Rendah", Moderate: "Sedang", High: "Tinggi", Deadly: "Mematikan" } },
  "Controlled by": { name: "Dikuasai oleh" },
};
const ID_FACTION = {
  Leader: { name: "Pemimpin" },
  Base: { name: "Markas" },
  "Attitude to the party": { name: "Sikap terhadap party", options: { Friendly: "Bersahabat", Neutral: "Netral", Hostile: "Bermusuhan" } },
};

/** The Reckoning of Tides: 13 months × 28 days, counted from the night the Vigil sank. */
const TIDES = {
  id: "reckoning-of-tides",
  name: "Reckoning of Tides",
  hoursPerDay: 24,
  months: ["Deepfrost", "Thawmoon", "Seedtide", "Rainwake", "Bloomrise", "Highsun", "Longlight", "Goldreap", "Harvestide", "Leaffall", "Mistmoon", "Stormturn", "Yearsend"].map((name) => ({ name, days: 28 })),
  suffixBefore: "BS",
  suffixAfter: "AS",
  mode: "linear",
  eras: [],
};

const BELL_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 480 400" width="480" height="400"><rect width="480" height="400" fill="#e9e1cf"/><g fill="none" stroke="#3b3024" stroke-width="3" stroke-linecap="round"><path d="M180 90 Q240 40 300 90 L320 250 Q240 275 160 250 Z"/><path d="M150 262 Q240 292 330 262"/><path d="M240 60 V30 M220 30 H260"/><circle cx="240" cy="280" r="14"/><path d="M60 360 Q140 330 240 350 T420 350" stroke-width="2"/><path d="M40 380 Q160 350 260 372 T460 372" stroke-width="2"/></g><g fill="#3b3024" font-family="Georgia, serif" font-size="18" font-style="italic"><text x="24" y="40">the Tidebell, as Pell drew it</text><text x="300" y="300">clapper — packed with wax</text></g></svg>`;

const RUBBING_SVG = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 360 480" width="360" height="480"><rect width="360" height="480" fill="#d9d2c3"/><path d="M60 460 V160 Q180 20 300 160 V460" fill="#2b2622" opacity=".85"/><g stroke="#d9d2c3" stroke-width="3" fill="none" opacity=".75"><path d="M120 200 l20 -30 l20 30 M180 170 v60 M210 190 q20 -20 40 0 q-20 20 -40 0 M110 260 h140 M130 300 l100 40 M230 300 l-100 40 M180 360 a24 24 0 1 0 1 0"/></g><text x="180" y="430" text-anchor="middle" font-family="Georgia, serif" font-size="17" fill="#d9d2c3" letter-spacing="2">WHO RINGS FOR THE DROWNED</text></svg>`;

const def: SampleDef = {
  kit: "ttrpg",
  name: "The Brinewake",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "ttrpg",
      name: "The Brinewake",
      description: "A level 3–8 campaign of salt, bells and drowned saints on the coasts of the Twin Reaches.",
      genres: ["Fantasy"],
      palette: { hue: 20, sat: 58, light: 50, dark: 10, motif: "rings", font: "Georgia, serif" },
      theme: "ember",
      iconGlyph: "⚓",
    });
    await w.languages(["id"]);
    await w.vocabulary("id", {
      world: { one: "Kampanye", many: "Kampanye" },
      wiki: { one: "Panduan Pemain", many: "Panduan Pemain" },
      canvas: { one: "Papan Sesi", many: "Papan Sesi" },
    });
    await w.calendar(TIDES);

    // ── Cards ───────────────────────────────────────────────────────────────
    await w.cards([
      // player characters
      {
        key: "brannoc",
        title: "Brannoc Ashvale",
        i18n: {
          id: {
            props: ID_CHAR,
            blocks: {
              Overview: { title: "Ringkasan", text: "Mantan pemburu paus, anggota baru Penjaga Lentera, dan selalu yang pertama menerobos setiap pintu, terkunci atau tidak. Membawa [[harpoon]] yang tak pernah mau dia jelaskan." },
              Appearance: { title: "Penampilan", text: "Bahunya lebar, kulitnya legam terbakar matahari, dan tubuhnya bertato nama tiga kapal yang pernah karam di bawah kakinya." },
              Motivations: { title: "Motivasi", text: "Ingin mendapatkan pengangkatan resmi sebagai Penjaga dari [[hesper]] — dan mencari tahu siapa yang menyewa kapal yang menenggelamkan *Merrow's Due* bersama saudaranya di atasnya." },
              Secrets: { title: "Rahasia", text: "!secret *Merrow's Due* sengaja ditenggelamkan oleh [[giltanchor|Kongsi Jangkar Emas]] demi uang asuransi. [[gant]] yang menandatangani perintahnya." },
            },
          },
        },
        type: "Player character",
        aliases: ["Brannoc"],
        folder: "The Party",
        props: { Player: "Sam", Class: "Fighter", Level: 5, Faction: ["@wardens"], Location: "@saltcross", Attitude: "Friendly" },
        blocks: [
          { title: "Overview", text: "Ex-whaler, new Lantern Warden, and the first through every door whether or not it's locked. Carries a [[harpoon]] he refuses to explain." },
          { title: "Appearance", text: "Broad, sunburnt, tattooed with the names of three ships that sank under him." },
          { title: "Motivations", text: "Wants to earn a Warden's commission from [[hesper]] — and to find out who hired the ship that sank the *Merrow's Due* with his brother aboard." },
          { title: "Secrets", text: "!secret The *Merrow's Due* was scuttled by the [[giltanchor|Gilt Anchor Company]] for the insurance. [[gant]] signed the order." },
        ],
      },
      {
        key: "isolde",
        title: "Isolde Fenwick",
        i18n: {
          id: {
            props: ID_CHAR,
            blocks: {
              Overview: { title: "Ringkasan", text: "Halfling tukang kunci, pencopet, dan bendahara party yang mengangkat dirinya sendiri. Punya pendapat tentang setiap gembok di [[saltcross]]." },
              Motivations: { title: "Motivasi", text: "Berutang dalam jumlah sangat besar kepada seseorang di [[giltanchor|Kongsi Jangkar Emas]]. Ingin lepas dari utang itu, dengan cara apa pun yang ada." },
              Secrets: { title: "Rahasia", text: "Utang itu langsung kepada [[gant]] secara pribadi. ||Dia menawarkan untuk menghapusnya sebagai ganti [[reliquarykey]].||" },
            },
          },
        },
        type: "Player character",
        aliases: ["Isolde", "Izzy"],
        folder: "The Party",
        props: { Player: "Priya", Class: "Rogue", Level: 5, Location: "@saltcross", Attitude: "Friendly" },
        blocks: [
          { title: "Overview", text: "Halfling locksmith, pickpocket and self-appointed treasurer of the party. Has opinions about every lock in [[saltcross]]." },
          { title: "Motivations", text: "Owes a very large sum to someone in the [[giltanchor|Gilt Anchor Company]]. Would like to stop owing it, by any means available." },
          { title: "Secrets", text: "The debt is to [[gant]] personally. ||He has offered to cancel it in exchange for the [[reliquarykey]].||", hidden: true },
        ],
      },
      {
        key: "tobiah",
        title: "Brother Tobiah Marsh",
        i18n: {
          id: {
            title: "Bruder Tobiah Marsh",
            aliases: ["Tobiah", "Bruder Tobiah"],
            props: ID_CHAR,
            blocks: {
              Overview: { title: "Ringkasan", text: "Novis terakhir dari ordo [[orrin]] yang telah tercerai-berai, sekaligus penulis kronik party. Jurnalnya adalah [[journal|Kronik Brinewake]]." },
              Motivations: { title: "Motivasi", text: "Melihat [[vigil]] dengan mata kepala sendiri, dan mengerti mengapa santonya membiarkan biara itu tenggelam." },
            },
          },
        },
        type: "Player character",
        aliases: ["Tobiah", "Brother Tobiah"],
        folder: "The Party",
        props: { Player: "Marcus", Class: "Cleric", Level: 5, Faction: ["@wardens"], Location: "@saltcross", Attitude: "Friendly" },
        blocks: [
          { title: "Overview", text: "The last novice of the scattered order of [[orrin]], and the party's chronicler. His journal is [[journal|The Brinewake Chronicle]]." },
          { title: "Motivations", text: "To see the [[vigil]] with his own eyes, and to learn why his saint let it sink." },
        ],
      },
      {
        key: "nessa",
        title: "Nessa of Thornwick",
        i18n: {
          id: {
            title: "Nessa dari Thornwick",
            props: ID_CHAR,
            blocks: {
              Overview: { title: "Ringkasan", text: "Druid elf pendiam dari hutan di sekitar [[thornwick]], yang hutan keramatnya layu dalam semalam ketika [[tidebell|Lonceng Pasang]] berhenti berbunyi." },
              Secrets: { title: "Rahasia", text: "!secret Nessa-lah, dalam wujud kucing, yang menjatuhkan lentera di gudang [[giltanchor|Kongsi Jangkar Emas]]. Dengan sengaja. Buku besar itu juga menyebut hutan keramatnya." },
            },
          },
        },
        type: "Player character",
        aliases: ["Nessa"],
        folder: "The Party",
        props: { Player: "Jo", Class: "Druid", Level: 5, Location: "@thornwick", Attitude: "Friendly" },
        blocks: [
          { title: "Overview", text: "A quiet elf druid from the forests around [[thornwick]], whose sacred grove withered overnight when the [[tidebell|Tidebell]] went silent." },
          { title: "Secrets", text: "!secret It was Nessa, in the shape of a cat, who knocked over the lantern in the [[giltanchor|Gilt Anchor Company]] warehouse. On purpose. The ledger also named her grove." },
        ],
      },
      // NPCs & villains
      {
        key: "hesper",
        title: "Warden-Captain Hesper Vale",
        i18n: {
          id: {
            title: "Kapten Penjaga Hesper Vale",
            aliases: ["Hesper", "Sang Kapten Penjaga"],
            props: ID_CHAR,
            blocks: {
              Overview: { title: "Ringkasan", text: "Komandan [[wardens|Penjaga Lentera]] di [[saltcross]]. Rambutnya dikepang kelabu, matanya tinggal satu, dan dia mustahil dibohongi. Dialah yang membagikan pekerjaan untuk party, sekaligus sebagian besar omelannya." },
              Motivations: { title: "Motivasi", text: "Menjaga pesisir tetap aman; menjauhkan [[duchy|Kadipaten Ostmere]] dari urusan Penjaga; mencari tahu apa yang tidak diceritakan ayahnya, [[pell]], kepadanya." },
              Secrets: { title: "Rahasia", text: "Semasa gadis, Hesper pernah bertugas sebagai pengawal kuil sang kepala biara lama. Dia mengenali himne [[corra]] dalam laporan party — dan memilih diam." },
            },
          },
        },
        type: "NPC",
        aliases: ["Hesper", "the Warden-Captain"],
        props: { Class: "Fighter (veteran)", Level: 9, Faction: ["@wardens"], Location: "@saltcross", Attitude: "Friendly" },
        blocks: [
          { title: "Overview", text: "Commander of the [[wardens|Lantern Wardens]] in [[saltcross]]. Grey-braided, one-eyed, and impossible to lie to. Hands out the party's jobs and most of its scoldings." },
          { title: "Motivations", text: "Keep the coast safe; keep the [[duchy|Duchy of Ostmere]] out of Warden business; find out what her father [[pell]] isn't telling her." },
          { title: "Secrets", text: "Hesper served under the old abbess's shrine-guard as a girl. She recognised [[corra]]'s hymn in the party's report — and said nothing.", hidden: true },
        ],
      },
      {
        key: "pell",
        title: "Old Pell",
        i18n: {
          id: {
            title: "Pell Tua",
            aliases: ["Pell", "si penjaga lonceng"],
            props: ID_CHAR,
            blocks: {
              Overview: { title: "Ringkasan", text: "Penjaga [[tidebell|Lonceng Pasang]] selama lima puluh tahun. Mendayung ke batu karang setiap pagi, berdebat dengan burung camar, dan hafal setiap lagu pasang di sepanjang pesisir. Ayah [[hesper]]." },
              Appearance: { title: "Penampilan", text: "Mungil, bungkuk, janggutnya mirip kain pel basah. Berbau ter dan asap pipa." },
              "Bell sketch": { title: "Sketsa lonceng", caption: "Gambar lonceng buatan Pell, diberikan kepada party di sesi 1." },
            },
          },
        },
        type: "NPC",
        aliases: ["Pell", "the bellkeeper"],
        props: { Class: "Commoner", Level: 1, Location: "@tidebell", Attitude: "Friendly" },
        blocks: [
          { title: "Overview", text: "Keeper of the [[tidebell|Tidebell]] for fifty years. Rows out to the rock every morning, argues with gulls, and knows every tide-song on the coast. Father of [[hesper]]." },
          { title: "Appearance", text: "Tiny, bent, beard like a wet mop. Smells of tar and pipe-smoke." },
          { title: "Bell sketch", media: { svg: BELL_SVG, caption: "Pell's drawing of the bell, given to the party in session 1." } },
        ],
      },
      {
        key: "gant",
        title: "Silas Gant",
        i18n: {
          id: {
            aliases: ["Gant", "si agen dagang"],
            props: { ...ID_CHAR, Class: { name: "Kelas", value: "Noble (saudagar)" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Agen dagang senior [[giltanchor|Kongsi Jangkar Emas]] di [[saltcross]]. Tangannya halus, suaranya lembut, tawarannya keras. Kehilangan sebuah gudang karena kebakaran di sesi 2, dan sejak itu sangat sopan kepada party." },
              Motivations: { title: "Motivasi", text: "Uang, lalu keselamatan, lalu lebih banyak uang." },
              Secrets: { title: "Rahasia", text: "!secret Gant menjual lilin garam dan tumpangan kapal kepada sekte [[undertow]] pimpinan [[corra]], dan dijanjikan akan diselamatkan saat Biara Jaga bangkit. Janji itu tidak akan ditepati." },
            },
          },
        },
        type: "NPC",
        aliases: ["Gant", "the factor"],
        props: { Class: "Noble (merchant)", Level: 4, Faction: ["@giltanchor"], Location: "@saltcross", Attitude: "Unknown" },
        blocks: [
          { title: "Overview", text: "Senior factor of the [[giltanchor|Gilt Anchor Company]] in [[saltcross]]. Soft hands, soft voice, hard bargains. Lost a warehouse to a fire in session 2 and has been very polite to the party ever since." },
          { title: "Motivations", text: "Money, then safety, then more money." },
          { title: "Secrets", text: "!secret Gant sells salt-wax and passage to [[corra]]'s [[undertow]] cult, and has been promised he will be spared when the Vigil rises. He will not be." },
        ],
      },
      {
        key: "corra",
        title: "Abbess Corra Vane",
        i18n: {
          id: {
            title: "Kepala Biara Corra Vane",
            aliases: ["Sang Kepala Biara", "Bunda Pasang"],
            props: { ...ID_CHAR, Class: { name: "Kelas", value: "Pendeta tenggelam" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Kepala biara terakhir [[vigil|Biara Jaga Orrin]], yang tenggelam bersama biaranya tiga ratus tahun lalu — dan tak mau tetap terbaring di dasar laut. Pemimpin [[undertow|Arus Bawah]]." },
              Motivations: { title: "Motivasi", text: "Menuntaskan ritus yang dia mulai pada malam Biara Jaga tenggelam: membangunkan laut di bawah teluk dan membiarkannya menelan pesisir. Dia yakin itu sebuah belas kasih." },
              Secrets: { title: "Rahasia", text: "Corra adalah saudari pendiri ordo Tobiah. ||Himne yang dia nyanyikan adalah himne yang dulu diajarkan nenek Tobiah kepadanya.||" },
            },
          },
        },
        type: "Villain",
        aliases: ["the Abbess", "the Tide-Mother"],
        icon: "skull",
        props: { Class: "Drowned priest", Level: 11, Faction: ["@undertow"], Location: "@vigil", Attitude: "Hostile" },
        blocks: [
          { title: "Overview", text: "Last abbess of [[vigil|Orrin's Vigil]], who drowned with it three hundred years ago — and did not stay drowned. Leader of the [[undertow|Undertow]]." },
          { title: "Motivations", text: "To finish the rite she began the night the Vigil sank: to wake the sea beneath the bay and let it take the coast. She believes it will be a mercy." },
          { title: "Secrets", text: "Corra was Tobiah's order's founder's sister. ||The hymn she sings is the one Tobiah's grandmother taught him.||", hidden: true },
        ],
      },
      // quests
      {
        key: "silentbell",
        title: "The Silent Bell",
        i18n: {
          id: {
            title: "Lonceng yang Bisu",
            props: { ...ID_QUEST, Reward: { name: "Imbalan", value: "150 gp · rasa terima kasih Pell · jimat pecahan lonceng" } },
            blocks: {
              Hook: { title: "Pancingan", text: "[[tidebell|Lonceng Pasang]] sudah sebulan tidak berbunyi dan [[pell]] ketakutan. Laut yang sunyi adalah laut yang lapar." },
              Steps: { title: "Langkah", text: "- Dayung ke batu karang\n- Daki tangga Pell (seekor [[reefmauler]] bersarang di bordes ketiga)\n- Bersihkan lilin garam dari bandul lonceng\n- Bunyikan loncengnya" },
              Outcome: { title: "Hasil", text: "Diselesaikan di [[s1]]. Lilin itu bercap jangkar bersepuh emas, yang menunjuk ke [[giltanchor|Kongsi Jangkar Emas]]. Berlanjut ke [[ledger]]." },
            },
          },
        },
        type: "Main",
        icon: "bell",
        props: { Status: "Completed", "Quest giver": "@pell", Location: "@tidebell", Reward: "150 gp · Pell's gratitude · a bell-shard charm" },
        blocks: [
          { title: "Hook", text: "The [[tidebell|Tidebell]] hasn't rung in a month and [[pell]] is frightened. Quiet sea's a hungry sea." },
          { title: "Steps", text: "- Row out to the rock\n- Climb Pell's stair (a [[reefmauler]] nests on the third landing)\n- Clear the salt-wax from the clapper\n- Ring the bell" },
          { title: "Outcome", text: "Completed in [[s1]]. The wax bore a gilded-anchor stamp, pointing at the [[giltanchor|Gilt Anchor Company]]. Leads to [[ledger]]." },
        ],
      },
      {
        key: "ledger",
        title: "Gant's Ledger",
        type: "Side",
        icon: "book-open",
        props: { Status: "Failed", "Quest giver": "@hesper", Location: "@saltcross", Reward: "200 gp (forfeit)" },
        blocks: [
          { title: "Hook", text: "[[hesper]] wants proof that the [[giltanchor|Gilt Anchor Company]] is selling to the cult: Gant's private ledger." },
          { title: "Outcome", text: "Failed in [[s2]]: the warehouse burned and the ledger with it. The party saved one page naming a buyer called *the Abbess*. ||Failing forward: that page is the hook for [[crypts]].||" },
        ],
      },
      {
        key: "crypts",
        title: "Into the Sunken Crypts",
        i18n: {
          id: {
            title: "Turun ke Kripta Tenggelam",
            props: { ...ID_QUEST, Reward: { name: "Imbalan", value: "500 gp · pengangkatan resmi sebagai Penjaga" } },
            blocks: {
              Hook: { title: "Pancingan", text: "Halaman yang hangus itu menyebut *sang Kepala Biara*. [[hesper]] menyerahkan peta laut menuju pintu masuk [[vigil]] dari arah darat: Tangga Ratapan." },
              Steps: {
                title: "Langkah",
                text: "- Turuni Tangga Ratapan ✔\n- Seberangi Osarium Pilar ✔\n- Arungi Galeri Tergenang (sedang berlangsung)\n- Ambil kembali [[reliquarykey]]\n- Hadapi [[corra]] di Makam Kepala Biara",
              },
              "Dungeon map": { title: "Peta dungeon" },
            },
          },
        },
        type: "Main",
        icon: "skull",
        props: { Status: "Active", "Quest giver": "@hesper", Location: "@vigil", Reward: "500 gp · Warden commissions" },
        blocks: [
          { title: "Hook", text: "The scorched page names *the Abbess*. [[hesper]] hands over a chart to the [[vigil]]'s landward entrance, the Weeping Stair." },
          { title: "Steps", text: dd(`- Descend the Weeping Stair ✔
          - Cross the Ossuary of Pillars ✔
          - Wade the Flooded Gallery (in progress)
          - Recover the [[reliquarykey]]
          - Face [[corra]] in the Tomb of the Abbess`) },
          { title: "Dungeon map", embed: "cryptmap" },
        ],
      },
      {
        key: "grove",
        title: "The Withered Grove",
        type: "Personal",
        icon: "tree-pine",
        props: { Status: "Active", "Quest giver": "@nessa", Location: "@thornwick", Reward: "Nessa's circle restored" },
        blocks: [
          { title: "Hook", text: "[[nessa]]'s grove near [[thornwick]] died the same night the [[tidebell|Tidebell]] fell silent." },
          { title: "Steps", text: "- Find what connects the bell to the grove\n- ||Plant the seed Pell's grandmother left in the bell tower||" },
        ],
      },
      {
        key: "choirquest",
        title: "The Drowned Choir",
        type: "Main",
        props: { Status: "Hook", Location: "@saltcross", Reward: "Unknown" },
        blocks: [
          { title: "Hook", text: "Fishermen in [[saltcross]] swear they hear singing under Gullwater Bay at low tide. The [[undertow|Undertow]] have started preaching on the docks." },
        ],
      },
      // sessions
      {
        key: "s1",
        title: "Session 1 — The Bell That Didn't Ring",
        type: "Session",
        props: { "Played on": "6 June 2026", "Players present": ["Sam", "Priya", "Marcus", "Jo"], Featured: ["@pell", "@tidebell", "@silentbell", "@reefmauler"] },
        blocks: [
          { title: "Recap", text: "The party met in [[saltcross]], hired [[pell]]'s boat, and climbed the [[tidebell|Tidebell]]. [[brannoc]] harpooned a [[reefmauler]] off the third landing; [[isolde]] found the salt-wax in the clapper. The bell rang for the first time in a month and every gull on the coast went quiet." },
          { title: "Loot & rewards", text: "- 150 gp from Pell\n- Bell-shard charm (Brannoc)\n- Wax seal with a gilded anchor" },
          { title: "Hooks for next time", text: "Who sells salt-wax? The [[giltanchor|Gilt Anchor Company]] does." },
        ],
      },
      {
        key: "s2",
        title: "Session 2 — Fire at the Gilt Anchor",
        type: "Session",
        props: { "Played on": "20 June 2026", "Players present": ["Sam", "Priya", "Jo"], Featured: ["@gant", "@ledger", "@giltanchor"] },
        blocks: [
          { title: "Recap", text: "Marcus was away, so Tobiah was 'abed with a fever'. The others broke into the [[giltanchor|Gilt Anchor Company]] warehouse for [[gant]]'s ledger. A lantern went over. The warehouse went up. [[ledger|The quest]] failed — but one page survived, naming *the Abbess*." },
          { title: "Loot & rewards", text: "- Scorched ledger page\n- 2 casks of salt-wax (evidence)\n- Isolde's eyebrows (lost)" },
          { title: "Hooks for next time", text: "[[hesper]] recognises the word *Abbess*. She produces a very old chart." },
        ],
      },
      {
        key: "s3",
        title: "Session 3 — Down the Weeping Stair",
        type: "Session",
        props: { "Played on": "4 July 2026", "Players present": ["Sam", "Priya", "Marcus", "Jo"], Featured: ["@vigil", "@brineghoul", "@crypts"] },
        blocks: [
          { title: "Recap", text: "Into the [[vigil]]. Three [[brineghoul|brine ghouls]] in the Ossuary of Pillars nearly killed [[isolde]]; [[tobiah]]'s channel divinity turned the fight. In the Flooded Gallery the water rose to their waists — and somewhere ahead, a woman began to sing." },
          { title: "Loot & rewards", text: "- 84 gp in drowned offerings\n- A rubbing from the crypt door ([[board|see the session board]])" },
          { title: "Hooks for next time", text: "Start mid-gallery, water rising. Tobiah knows the hymn." },
        ],
      },
      // locations
      {
        key: "calder",
        title: "Calder",
        type: "Region",
        props: { Danger: "Moderate" },
        blocks: [
          { title: "Overview", text: "The western reach: fir forests, fishing coves and the ice-capped Hoarfang Peaks at its heart. Home of [[thornwick]], the [[tidebell|Tidebell]] and the drowned [[vigil]]." },
          { title: "Encounters", text: "Wolves in the passes, [[reefmauler|reef maulers]] on the coast, and the occasional hermit who is definitely a druid." },
        ],
      },
      {
        key: "ostmere",
        title: "Ostmere",
        type: "Region",
        props: { Danger: "Low", "Controlled by": "@duchy" },
        blocks: [
          { title: "Overview", text: "The eastern reach, ruled by the [[duchy|Duchy of Ostmere]]: terraced vineyards, rust-red mountains and the Narrows, where [[saltcross]] guards the land bridge to [[calder]]." },
        ],
      },
      {
        key: "saltcross",
        title: "Saltcross",
        i18n: {
          id: {
            props: ID_PLACE,
            blocks: {
              Overview: { title: "Ringkasan", text: "Kota pelabuhan persimpangan di Selat Sempit, di antara kedua tanah. Ada pasar ikan, balai Penjaga, tiga kuil, dan terlalu banyak kedai minum. Markas party." },
              Encounters: { title: "Pertemuan", text: "- Pengkhotbah Arus Bawah di dermaga\n- Juru tulis [[gant]], di mana-mana\n- [[hesper]], biasanya sedang kesal" },
              Treasure: { title: "Harta", text: "Tak ada yang tidak dipaku. Isolde sudah memeriksa pakunya." },
            },
          },
        },
        type: "Settlement",
        icon: "anchor",
        props: { Region: "@ostmere", Danger: "Safe", "Controlled by": "@wardens" },
        blocks: [
          { title: "Overview", text: "A crossroads port on the Narrows between the two reaches. Fish market, Warden hall, three temples and too many taverns. The party's home base." },
          { title: "Encounters", text: "- Undertow preachers on the docks\n- [[gant]]'s clerks, everywhere\n- [[hesper]], usually annoyed" },
          { title: "Treasure", text: "Nothing that isn't nailed down. Isolde has checked the nails." },
        ],
      },
      {
        key: "thornwick",
        title: "Thornwick",
        type: "Settlement",
        props: { Region: "@calder", Danger: "Low" },
        blocks: [{ title: "Overview", text: "A forest village of charcoal-burners and hunters on Calder's west coast. [[nessa]]'s withered grove stands a mile north of it." }],
      },
      {
        key: "tidebell",
        title: "The Tidebell",
        i18n: {
          id: {
            title: "Lonceng Pasang",
            props: ID_PLACE,
            blocks: {
              Overview: { title: "Ringkasan", text: "Lonceng perunggu raksasa di dalam menara batu hijau, di puncak tiang karang laut di utara Calder. Lonceng itu berbunyi sebelum setiap badai — dan, kata lagu-lagu lama, membuat sesuatu di bawah teluk tetap tertidur." },
              Encounters: { title: "Pertemuan", text: "Seekor [[reefmauler]] bersarang di bordes ketiga tangga Pell." },
            },
          },
        },
        type: "Landmark",
        icon: "bell",
        props: { Region: "@calder", Danger: "Moderate" },
        blocks: [
          { title: "Overview", text: "A great bronze bell in a green-stone tower on a sea-stack north of Calder. It rings before every storm — and, the old songs say, it keeps something beneath the bay asleep." },
          { title: "Encounters", text: "A [[reefmauler]] nests on the third landing of Pell's stair." },
        ],
      },
      {
        key: "vigil",
        title: "Orrin's Vigil (The Sunken Crypts)",
        i18n: {
          id: {
            title: "Biara Jaga Orrin (Kripta Tenggelam)",
            aliases: ["Biara Jaga", "Kripta Tenggelam"],
            props: ID_PLACE,
            blocks: {
              Overview: { title: "Ringkasan", text: "Biara [[orrin]] yang tenggelam ke laut dalam satu malam, 312 tahun silam. Kriptanya masih bertahan di bawah garis pasang, dicapai lewat Tangga Ratapan. Kini menjadi sarang [[corra]] dan [[undertow|Arus Bawah]]." },
              Encounters: {
                title: "Pertemuan",
                text: "1. **Tangga Ratapan** — licin, Akrobatik DC 12 atau tergelincir 20 kaki.\n2. **Osarium Pilar** — 3 [[brineghoul|ghoul air asin]]\n3. **Galeri Tergenang** — air naik 1 kaki per ronde\n4. **Relikuari** — [[reliquarykey]], berjebak\n5. **Makam Kepala Biara** — [[corra]]\n6. **Kapel Tenggelam** — seekor [[tidewraith]]",
              },
              Treasure: { title: "Harta", text: "Persembahan orang-orang tenggelam (≈300 gp), [[reliquarykey]], dan apa pun yang dibawa sang kepala biara ke dasar laut bersamanya." },
              Map: { title: "Peta" },
            },
          },
        },
        type: "Dungeon",
        aliases: ["the Vigil", "the Sunken Crypts"],
        icon: "castle",
        props: { Region: "@calder", Danger: "Deadly", "Controlled by": "@undertow" },
        blocks: [
          { title: "Overview", text: "An abbey of [[orrin]] that sank into the sea in a single night, 312 years ago. Its crypts survive beneath the tide-line, reached by the Weeping Stair. Now the lair of [[corra]] and the [[undertow|Undertow]]." },
          { title: "Encounters", text: dd(`1. **Weeping Stair** — slippery, DC 12 Acrobatics or slide 20 ft.
          2. **Ossuary of Pillars** — 3 [[brineghoul|brine ghouls]]
          3. **Flooded Gallery** — water rising 1 ft. per round
          4. **Reliquary** — the [[reliquarykey]], trapped
          5. **Tomb of the Abbess** — [[corra]]
          6. **Drowned Chapel** — a [[tidewraith]]`) },
          { title: "Treasure", text: "Drowned offerings (≈300 gp), the [[reliquarykey]], and whatever the abbess took down with her." },
          { title: "Map", embed: "cryptmap" },
        ],
      },
      // factions
      {
        key: "wardens",
        title: "The Lantern Wardens",
        i18n: {
          id: {
            title: "Penjaga Lentera",
            aliases: ["Para Penjaga"],
            props: ID_FACTION,
            blocks: {
              Overview: { title: "Ringkasan", text: "Pemburu monster sekaligus penjaga pantai, dibayar oleh kota-kota yang mereka lindungi. Anggota party masih berstatus anggota percobaan." },
              Goals: { title: "Tujuan", text: "Menjaga pesisir tetap aman. Mencegah [[duchy|Kadipaten Ostmere]] menjadikan mereka tentara." },
              Resources: { title: "Sumber daya", text: "- Sebuah balai dan gudang senjata di [[saltcross]]\n- Enam kapal patroli dan serangkaian mercusuar\n- Ingatan [[hesper]] yang sangat panjang" },
            },
          },
        },
        type: "Guild",
        aliases: ["the Wardens"],
        props: { Leader: "@hesper", Base: "@saltcross", "Attitude to the party": "Friendly" },
        blocks: [
          { title: "Overview", text: "Monster-hunters and coast-guards, paid by the towns they protect. The party are probationary members." },
          { title: "Goals", text: "Keep the coast safe. Keep the [[duchy|Duchy of Ostmere]] from turning them into soldiers." },
          { title: "Resources", text: "- A hall and armoury in [[saltcross]]\n- Six cutters and a lighthouse chain\n- [[hesper]]'s very long memory" },
        ],
      },
      {
        key: "duchy",
        title: "The Duchy of Ostmere",
        type: "Nation",
        props: { Base: "@ostmere", "Attitude to the party": "Neutral" },
        blocks: [
          { title: "Overview", text: "The eastern reach's ruling house: wealthy, cautious and very interested in who controls [[saltcross]]." },
          { title: "Goals", text: "Tax the Narrows. Absorb the [[wardens|Lantern Wardens]]. Avoid anything involving the word *drowned*." },
        ],
      },
      {
        key: "undertow",
        title: "The Undertow",
        i18n: {
          id: {
            title: "Arus Bawah",
            props: ID_FACTION,
            blocks: {
              Overview: { title: "Ringkasan", text: "Sekte kaum tenggelam yang berkhotbah bahwa laut akan segera menelan pesisir dan hanya yang beriman yang akan mengapung. Dipimpin oleh [[corra]] sendiri, tanpa sepengetahuan para pengkhotbahnya di dermaga." },
              Goals: { title: "Tujuan", text: "Membungkam [[tidebell|Lonceng Pasang]]. Menuntaskan ritus. Membangunkan apa yang tidur di bawah teluk." },
              Resources: { title: "Sumber daya", text: "Pengikut baru dari kalangan dermaga, [[brineghoul|ghoul air asin]], dan lilin garam dari [[giltanchor|Kongsi Jangkar Emas]] (lewat [[gant]])." },
            },
          },
        },
        type: "Cult",
        icon: "waves-horizontal",
        props: { Leader: "@corra", Base: "@vigil", "Attitude to the party": "Hostile" },
        blocks: [
          { title: "Overview", text: "A cult of the drowned, preaching that the sea will soon take the coast and only the faithful will float. Led, unknown to its dockside preachers, by [[corra]] herself." },
          { title: "Goals", text: "Silence the [[tidebell|Tidebell]]. Finish the rite. Wake what sleeps beneath the bay." },
          { title: "Resources", text: "Dockside converts, [[brineghoul|brine ghouls]], salt-wax from the [[giltanchor|Gilt Anchor Company]] (via [[gant]])." },
        ],
      },
      {
        key: "giltanchor",
        title: "The Gilt Anchor Company",
        i18n: {
          id: {
            title: "Kongsi Jangkar Emas",
            props: ID_FACTION,
            blocks: {
              Overview: { title: "Ringkasan", text: "Rumah dagang dengan armada kapal kargo, sebuah gudang (dulunya) di [[saltcross]], dan cap jangkar bersepuh emas pada semua barang yang dijualnya." },
              Goals: { title: "Tujuan", text: "Memonopoli perdagangan di Selat Sempit. ||Selamat dari apa pun yang hendak dilakukan Arus Bawah.||" },
            },
          },
        },
        type: "Company",
        props: { Leader: "@gant", Base: "@saltcross", "Attitude to the party": "Neutral" },
        blocks: [
          { title: "Overview", text: "Merchant house with a fleet of cogs, a (former) warehouse in [[saltcross]], and a stamp of a gilded anchor on everything it sells." },
          { title: "Goals", text: "Monopolise the Narrows trade. ||Survive whatever the Undertow is about to do.||" },
        ],
      },
      // bestiary
      {
        key: "reefmauler",
        title: "Reef Mauler",
        type: "Beast",
        props: { Threat: "Moderate", Habitat: ["@tidebell", "@calder"] },
        blocks: [
          { title: "Description", text: "A crab the size of a pony, crusted in barnacles, with one crushing claw and a very bad temper." },
          { title: "Tactics", text: "Waits under the stair's waterline, grabs the last climber and drags them into the surf." },
          { title: "Loot", text: "Claw meat (feeds six), a pearl in one mauler in four." },
        ],
      },
      {
        key: "brineghoul",
        title: "Brine Ghoul",
        type: "Monster",
        props: { Threat: "Dangerous", Habitat: ["@vigil"] },
        blocks: [
          { title: "Description", text: "The drowned monks of the [[vigil]], salt-crusted and hungry, still wearing the rags of their habits." },
          { title: "Tactics", text: "Fight in the water, flank, drag the weakest under." },
          { title: "Loot", text: "Drowned offerings: silver bells, tarnished coins (2d10 gp each)." },
        ],
      },
      {
        key: "tidewraith",
        title: "Tidewraith",
        type: "Spirit",
        props: { Threat: "Deadly", Habitat: ["@vigil"] },
        blocks: [
          { title: "Description", text: "The ghost of a novice who drowned praying in the Drowned Chapel, now a whirl of cold water shaped like grief." },
          { title: "Tactics", text: "Stays over deep water, targets whoever is holding a light." },
          { title: "Loot", text: "The novice's prayer-bell; ringing it lays the wraith to rest." },
        ],
      },
      // items
      {
        key: "harpoon",
        title: "Brinesteel Harpoon",
        type: "Weapon",
        props: { Rarity: "Rare", Owner: "@brannoc" },
        blocks: [
          { title: "Description", text: "A whaler's harpoon forged from blue-grey steel that never rusts. [[brannoc]] pulled it from the wreck of the *Merrow's Due*." },
          { title: "Properties", text: "- +1 weapon (1d8 piercing, thrown 20/60)\n- Returns to its wielder's hand at the end of the turn\n- *Tidebound:* +1d6 cold damage against creatures standing in water" },
        ],
      },
      {
        key: "reliquarykey",
        title: "Reliquary Key of Saint Orrin",
        type: "Treasure",
        props: { Rarity: "Very rare" },
        blocks: [
          { title: "Description", text: "A bronze key shaped like a bell's clapper, kept in the Reliquary of the [[vigil]]." },
          { title: "Properties", text: "!secret Turning the key in [[corra]]'s sarcophagus ends her Bound to the Vigil trait forever. Ringing the [[tidebell|Tidebell]] with it as the clapper would seal the bay for another three centuries." },
        ],
      },
      // lore
      {
        key: "orrin",
        title: "Saint Orrin of the Vigil",
        type: "Religion",
        props: { Related: ["@vigil", "@tobiah", "@tidebell"] },
        blocks: [
          { title: "Overview", text: "Patron saint of sailors and bell-ringers, who is said to have *sung the sea to sleep* beneath Gullwater Bay. His order kept watch at the [[vigil]] until it sank." },
          { title: "Details", text: "> Ring for the drowned, and the drowned will rest.\n\n— carved above the Weeping Stair" },
        ],
      },
      {
        key: "sinking",
        title: "The Night the Vigil Sank",
        type: "History",
        props: { Related: ["@vigil", "@corra", "@orrin"] },
        blocks: [
          { title: "Overview", text: "On the 13th of Stormturn, 0 AS, the abbey of [[vigil|Orrin's Vigil]] slid into the sea with every soul inside. The coast counts its years from that night." },
          { title: "Details", text: "The songs say the abbess rang the wrong bell. ||She rang the right bell for the wrong reason.||" },
        ],
      },
      {
        key: "gmtruth",
        title: "GM: What Sleeps Beneath the Bay",
        type: "Legend",
        hidden: true,
        props: { Related: ["@corra", "@undertow", "@tidebell", "@reliquarykey"] },
        blocks: [
          { title: "Overview", text: "!secret There is no god under Gullwater Bay — only a very old, very large, very hungry leviathan that Orrin lulled to sleep. [[corra]] thinks it is divine. It is not. If the [[tidebell|Tidebell]] stays silent through the spring tide, it wakes in session 8." },
          { title: "Details", text: dd(`- Clock: 4 segments left (one per silent week)
          - [[gant]] betrays the party in session 5 unless [[isolde]]'s debt is cleared
          - [[hesper]] will die defending [[saltcross]] if the party isn't there`) },
        ],
      },
    ]);

    // ── Maps (dungeon first, so the world map can link to it) ───────────────
    await w.imageMap({
      key: "cryptmap",
      title: "The Sunken Crypts",
      i18n: { id: { title: "Kripta Tenggelam" } },
      template: "sunken-crypts",
      folder: "Maps",
      layers: ["Party route", "GM only"],
      pins: [
        { at: [0.54, 0.44], label: "1 · Weeping Stair (entrance)", i18n: { id: "1 · Tangga Ratapan (pintu masuk)" }, card: "vigil", icon: "footprints", color: "#fbbf24", size: "lg" },
        { at: [0.83, 0.37], label: "2 · Ossuary of Pillars", i18n: { id: "2 · Osarium Pilar" }, card: "brineghoul", icon: "skull", color: "#f87171" },
        { at: [0.4, 0.13], label: "3 · Flooded Gallery", i18n: { id: "3 · Galeri Tergenang" }, icon: "waves-horizontal", color: "#60a5fa" },
        { at: [0.34, 0.59], label: "4 · Reliquary", i18n: { id: "4 · Relikuari" }, card: "reliquarykey", icon: "key-round", color: "#c4b5fd", layer: "GM only" },
        { at: [0.68, 0.79], label: "5 · Tomb of the Abbess", i18n: { id: "5 · Makam Kepala Biara" }, card: "corra", icon: "skull", color: "#dc2626", size: "lg", layer: "GM only" },
        { at: [0.11, 0.51], label: "6 · Drowned Chapel", i18n: { id: "6 · Kapel Tenggelam" }, card: "tidewraith", icon: "ghost", color: "#a5b4fc", layer: "GM only" },
      ],
      zones: [
        { points: [[0.3, 0.06], [0.5, 0.06], [0.5, 0.19], [0.3, 0.19]], label: "Flooded — difficult terrain", i18n: { id: "Tergenang — medan sulit" }, color: "#3b82f6", opacity: 0.3, pattern: "hatch" },
        { points: [[0.04, 0.38], [0.18, 0.38], [0.18, 0.64], [0.04, 0.64]], label: "Drowned Chapel (deep water)", i18n: { id: "Kapel Tenggelam (air dalam)" }, card: "tidewraith", color: "#1d4ed8", opacity: 0.35, pattern: "hatch", layer: "GM only" },
        { points: [[0.24, 0.54], [0.44, 0.54], [0.44, 0.64], [0.24, 0.64]], label: "Pressure-plate trap", i18n: { id: "Jebakan pelat tekan" }, color: "#ef4444", opacity: 0.25, pattern: "cross", layer: "GM only" },
      ],
      paths: [
        { points: [[0.54, 0.44], [0.62, 0.38], [0.62, 0.21], [0.52, 0.17], [0.4, 0.15], [0.29, 0.15], [0.29, 0.35]], label: "Party route (session 3)", i18n: { id: "Rute party (sesi 3)" }, card: "s3", color: "#fbbf24", width: 4, dash: "dashed", layer: "Party route" },
      ],
      labels: [
        { at: [0.14, 0.14], text: "The Sunken Crypts", i18n: { id: "Kripta Tenggelam" }, size: "lg", color: "#fde68a", italic: true },
        { at: [0.14, 0.2], text: "one square = 5 ft.", i18n: { id: "satu kotak = 5 kaki" }, size: "sm", color: "#d6d3d1" },
      ],
    });

    await w.imageMap({
      key: "worldmap",
      title: "The Twin Reaches",
      i18n: { id: { title: "Tanah Kembar" } },
      template: "twin-reaches",
      folder: "Maps",
      layers: ["Travel", "GM secrets"],
      pins: [
        { at: [0.5, 0.64], label: "Saltcross", card: "saltcross", icon: "anchor", color: "#fbbf24", size: "lg" },
        { at: [0.15, 0.45], label: "Thornwick", card: "thornwick", icon: "tree-pine", color: "#86efac" },
        { at: [0.33, 0.23], label: "The Tidebell", i18n: { id: "Lonceng Pasang" }, card: "tidebell", icon: "bell", color: "#fde68a" },
        { at: [0.3, 0.77], label: "Orrin's Vigil (open dungeon)", i18n: { id: "Biara Jaga Orrin (buka peta dungeon)" }, card: "vigil", icon: "castle", color: "#f87171", size: "lg", childMap: "cryptmap" },
        { at: [0.72, 0.27], label: "Ducal seat", i18n: { id: "Istana Adipati" }, card: "duchy", icon: "crown", color: "#c4b5fd" },
        { at: [0.535, 0.47], label: "Singing under the bay", i18n: { id: "Nyanyian di bawah teluk" }, card: "gmtruth", icon: "waves-horizontal", color: "#38bdf8", size: "sm", layer: "GM secrets" },
      ],
      zones: [
        { points: [[0.2, 0.44], [0.3, 0.42], [0.39, 0.47], [0.4, 0.6], [0.34, 0.68], [0.22, 0.67], [0.16, 0.6]], label: "Hoarfang Peaks", i18n: { id: "Puncak Hoarfang" }, card: "calder", color: "#e0f2fe", opacity: 0.15, pattern: "dots" },
        { points: [[0.6, 0.35], [0.85, 0.32], [0.86, 0.55], [0.78, 0.66], [0.62, 0.64], [0.58, 0.5]], label: "Rustback Range", i18n: { id: "Pegunungan Rustback" }, card: "ostmere", color: "#fb923c", opacity: 0.15, pattern: "hatch" },
        { points: [[0.46, 0.56], [0.6, 0.55], [0.6, 0.7], [0.47, 0.7]], label: "The Narrows", i18n: { id: "Selat Sempit" }, card: "saltcross", color: "#fbbf24", opacity: 0.2 },
      ],
      paths: [
        { points: [[0.15, 0.45], [0.18, 0.6], [0.28, 0.72], [0.4, 0.7], [0.5, 0.64]], label: "Pilgrim Road", i18n: { id: "Jalan Peziarah" }, color: "#fde68a", width: 3, layer: "Travel" },
        { points: [[0.52, 0.55], [0.49, 0.38], [0.42, 0.24], [0.35, 0.23]], label: "Pell's ferry", i18n: { id: "Perahu tambang Pell" }, card: "pell", color: "#7dd3fc", width: 3, dash: "dashed", layer: "Travel" },
        { points: [[0.5, 0.64], [0.42, 0.74], [0.3, 0.77]], label: "Coast path to the Vigil", i18n: { id: "Jalan pesisir ke Biara Jaga" }, card: "crypts", color: "#f87171", width: 3, dash: "dotted", layer: "Travel" },
      ],
      labels: [
        { at: [0.26, 0.36], text: "CALDER", size: "lg", color: "#fef3c7", bold: true },
        { at: [0.73, 0.24], text: "OSTMERE", size: "lg", color: "#fef3c7", bold: true },
        { at: [0.535, 0.43], text: "Gullwater Bay", i18n: { id: "Teluk Gullwater" }, size: "sm", color: "#bae6fd", italic: true },
        { at: [0.5, 0.9], text: "The Brinewake", size: "lg", color: "#fde68a", italic: true },
      ],
    });

    // ── Timeline ────────────────────────────────────────────────────────────
    await w.timeline({
      key: "chronicle",
      title: "Campaign Timeline",
      i18n: { id: { title: "Linimasa Kampanye" } },
      calendar: TIDES,
      granularity: "month",
      lanes: ["Campaign", "Villains", "History"],
      items: [
        { title: "The Night the Vigil Sank", i18n: { id: { title: "Malam Biara Jaga Tenggelam" } }, start: { year: 0, month: 12, day: 13 }, color: "#ef4444", icon: "waves-horizontal", cards: ["sinking", "vigil", "orrin"], lane: "History" },
        { title: "Lantern Wardens founded", i18n: { id: { title: "Penjaga Lentera didirikan" } }, start: { year: 41, month: 3 }, color: "#fbbf24", icon: "lamp", cards: ["wardens"], lane: "History" },
        { title: "Corra Vane rises", i18n: { id: { title: "Corra Vane bangkit" } }, start: { year: 309, month: 11 }, color: "#dc2626", icon: "skull", cards: ["corra", "undertow"], lane: "Villains" },
        { title: "Undertow preachers in Saltcross", i18n: { id: { title: "Pengkhotbah Arus Bawah di Saltcross" } }, start: { year: 311, month: 4 }, color: "#f87171", icon: "megaphone", cards: ["undertow", "choirquest"], lane: "Villains" },
        { title: "The Tidebell falls silent", i18n: { id: { title: "Lonceng Pasang membisu" } }, start: { year: 312, month: 3, day: 20 }, color: "#94a3b8", icon: "bell-off", cards: ["tidebell", "grove"], lane: "Villains" },
        { type: "age", title: "The Brinewake campaign", i18n: { id: { title: "Kampanye Brinewake" } }, start: { year: 312, month: 4, day: 1 }, end: { year: 312, month: 8, day: 28 }, color: "#fdba74", icon: "dice-5", lane: "Campaign" },
        { title: "Session 1 — The Bell That Didn't Ring", i18n: { id: { title: "Sesi 1 — Lonceng yang Tak Berbunyi" } }, start: { year: 312, month: 4, day: 3 }, color: "#fde68a", icon: "bell", cards: ["s1", "silentbell"], lane: "Campaign" },
        { title: "Session 2 — Fire at the Gilt Anchor", i18n: { id: { title: "Sesi 2 — Kebakaran di Jangkar Emas" } }, start: { year: 312, month: 4, day: 10 }, color: "#fb923c", icon: "flame", cards: ["s2", "ledger"], lane: "Campaign" },
        { title: "Gant's shipment to the Vigil", i18n: { id: { title: "Kiriman Gant ke Biara Jaga" } }, start: { year: 312, month: 4, day: 12 }, color: "#a16207", icon: "ship", cards: ["gant", "giltanchor"], lane: "Villains" },
        { title: "Session 3 — Down the Weeping Stair", i18n: { id: { title: "Sesi 3 — Menuruni Tangga Ratapan" } }, start: { year: 312, month: 4, day: 14 }, color: "#f87171", icon: "footprints", cards: ["s3", "crypts"], lane: "Campaign" },
        { title: "Spring tide (the leviathan wakes)", i18n: { id: { title: "Pasang purnama (leviatan terbangun)" } }, start: { year: 312, month: 6, day: 1 }, color: "#38bdf8", icon: "triangle-alert", cards: ["gmtruth"], lane: "Villains" },
      ],
    });

    // ── Relationships ───────────────────────────────────────────────────────
    await w.tree({
      key: "web",
      title: "Allies & Enemies",
      variants: ["GM truth"],
      nodes: [
        { id: "brannoc", card: "brannoc", at: [-300, 0] },
        { id: "isolde", card: "isolde", at: [-100, 220] },
        { id: "tobiah", card: "tobiah", at: [120, 0] },
        { id: "nessa", card: "nessa", at: [320, 220] },
        { id: "hesper", card: "hesper", at: [-100, -260] },
        { id: "pell", card: "pell", at: [-100, -520] },
        { id: "gant", card: "gant", at: [-520, 260] },
        { id: "corra", card: "corra", at: [520, -200] },
        { id: "wardens", card: "wardens", at: [-520, -260] },
        { id: "undertow", card: "undertow", at: [760, 40] },
      ],
      edges: [
        { from: "brannoc", to: "tobiah", rel: "Ally of" },
        { from: "brannoc", to: "isolde", rel: "Ally of" },
        { from: "tobiah", to: "nessa", rel: "Ally of" },
        { from: "isolde", to: "nessa", rel: "Ally of" },
        { from: "hesper", to: "brannoc", rel: "Patron of" },
        { from: "hesper", to: "tobiah", rel: "Patron of" },
        { from: "pell", to: "hesper", rel: "Parent of" },
        { from: "hesper", to: "wardens", rel: "Serves", label: "Leads" },
        { from: "isolde", to: "gant", rel: "Rival of", label: "Owes money to" },
        { from: "corra", to: "tobiah", rel: "Enemy of" },
        { from: "corra", to: "undertow", rel: "Patron of" },
        { from: "gant", to: "corra", rel: "Serves", variant: "GM truth" },
        { from: "gant", to: "brannoc", rel: "Enemy of", label: "Sank his brother's ship", variant: "GM truth" },
        { from: "hesper", to: "corra", rel: "Serves", label: "Once guarded her shrine", variant: "GM truth" },
      ],
      notes: [{ at: [240, -440], text: "Switch to 'GM truth' for what the players don't know yet." }],
    });

    // ── Session board ───────────────────────────────────────────────────────
    await w.canvas({
      key: "board",
      title: "Session 4 Prep",
      nodes: [
        { id: "s1", type: "section", at: [-40, -60], w: 520, h: 620, title: "Where we left off", color: "#fdba74" },
        { id: "s2", type: "section", at: [520, -60], w: 520, h: 620, title: "Session 4 plan", color: "#f87171" },
        { id: "s3", type: "section", at: [1080, -60], w: 520, h: 620, title: "Loose threads", color: "#c4b5fd" },
        { id: "a1", type: "card", card: "s3", at: [0, 0], parent: "s1" },
        { id: "a2", type: "text", at: [240, 0], w: 220, h: 160, text: "Open mid-gallery. Water at waist height, rising 1 ft/round. Singing ahead.", color: "#fde68a", sticky: true, parent: "s1" },
        { id: "a3", type: "image", at: [240, 190], w: 200, h: 266, svg: RUBBING_SVG, parent: "s1" },
        { id: "b1", type: "card", card: "tidewraith", at: [560, 0], parent: "s2" },
        { id: "b2", type: "card", card: "corra", at: [800, 0], parent: "s2" },
        { id: "b3", type: "text", at: [560, 320], w: 440, text: "Marcus is back → give Tobiah a vision of Orrin when the hymn starts. Priya wants a heist: let Isolde crack the Reliquary.", color: "#bbf7d0", sticky: true, parent: "s2" },
        { id: "c1", type: "card", card: "gant", at: [1120, 0], parent: "s3" },
        { id: "c2", type: "card", card: "grove", at: [1360, 0], parent: "s3" },
        { id: "c3", type: "text", at: [1120, 320], w: 440, text: "Clock: the bell has been rung once. Three silent weeks until the spring tide.", color: "#bae6fd", sticky: true, parent: "s3" },
      ],
      edges: [
        { from: "a1", to: "b1", label: "next room" },
        { from: "b1", to: "b2", label: "if they win", color: "#f87171" },
        { from: "c1", to: "b2", label: "secretly serves", style: "dashed", color: "#a78bfa" },
        { from: "c2", to: "a3", label: "same symbol?", style: "dotted", arrow: "both" },
      ],
    });

    // ── Dialogue ────────────────────────────────────────────────────────────
    await w.dialogue({
      key: "pelltalk",
      title: "Old Pell at the Bell",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "pell", at: [0, 0], line: "You came. The bell's mouth is stuffed and the sea's gone quiet. Quiet sea's a hungry sea.", choices: [{ text: "What happened to the bell?", to: "n2" }, { text: "Pay him for the story (5 sp)", to: "n3" }, { text: "Intimidate him", to: "n4" }] },
        { id: "n2", speaker: "pell", at: [-340, 200], line: "Someone climbed my stair by night and packed the clapper with salt-wax. Nobody but cultists pray to silence.", choices: [{ text: "Continue", to: "n5" }] },
        { id: "n3", speaker: "pell", at: [0, 200], line: "Generous. Then I'll tell you the rest: the wax had a stamp in it. An anchor, gilded.", choices: [{ text: "Continue", to: "n5" }] },
        { id: "n4", speaker: "pell", at: [340, 200], line: "Threaten an old man on a rock in the sea? Go on, then. The bell won't ring for bullies neither.", choices: [{ text: "Continue", to: "n5" }] },
        { id: "n5", speaker: "pell", at: [0, 400], line: "Ring it before the spring tide or the Vigil wakes. My grandmother said so, and she was never wrong about the sea.", choices: [{ text: "Accept the job", to: "n6" }, { text: "Refuse", to: "n7" }] },
        { id: "n6", speaker: "pell", at: [-240, 600], line: "Good. Take the stair slow. Mind the third landing — it bites.", choices: [] },
        { id: "n7", speaker: "pell", at: [240, 600], line: "Then I'll ring it with my own two hands, and you can listen for it from wherever you run to.", choices: [] },
      ],
    });

    // ── Notes ───────────────────────────────────────────────────────────────
    await w.note(
      "prep",
      "GM Prep — Session 4",
      dd(`## Scenes

      - Flooded Gallery escape (skill challenge: 3 successes before 2 failures)
      - The Drowned Chapel: [[tidewraith]], or ring its prayer-bell to lay it to rest
      - Reliquary heist for [[isolde]]

      ## NPC voices

      - [[corra]]: calm, maternal, never raises her voice
      - [[pell]]: sea-shanty rhythm, calls everyone *lad*

      !secret If the party takes the [[reliquarykey]], [[gant]] learns of it within a day (he pays a Warden clerk).`),
      {
        folder: "GM",
        i18n: {
          id: {
            title: "Persiapan GM — Sesi 4",
            text: dd(`## Adegan

            - Kabur dari Galeri Tergenang (tantangan keterampilan: 3 sukses sebelum 2 gagal)
            - Kapel Tenggelam: [[tidewraith]], atau bunyikan lonceng doanya untuk menenangkan arwahnya
            - Pencurian di Relikuari untuk [[isolde]]

            ## Suara NPC

            - [[corra]]: tenang, keibuan, tak pernah meninggikan suara
            - [[pell]]: berirama lagu pelaut, memanggil semua orang *nak*

            !secret Jika party mengambil [[reliquarykey]], [[gant]] akan tahu dalam sehari (dia menyuap seorang juru tulis Penjaga).`),
          },
        },
      },
    );
    // Mentions the Manuscript story (created below), so write it once everything exists.
    w.later(async () => {
      await w.note(
        "rules",
        "House Rules & Table Agreements",
        dd(`- Lines & veils: no harm to children; drowning described off-screen
        - Inspiration for great in-character journal entries (see [[journal|Tobiah's chronicle]])
        - Potions as a bonus action; drinking someone else's potion is an action
        - Absent player's character is 'abed with a fever' and gains no XP
        - Critical fumbles: none. The sea is dangerous enough.`),
        {
          folder: "GM",
          i18n: {
            id: {
              title: "Aturan Rumah & Kesepakatan Meja",
              text: dd(`- Lines & veils: tidak ada kekerasan terhadap anak-anak; adegan tenggelam terjadi di luar layar
              - Inspirasi untuk entri jurnal dalam karakter yang bagus (lihat [[journal|kronik Tobiah]])
              - Minum ramuan adalah bonus action; meminum ramuan milik orang lain adalah satu action
              - Karakter pemain yang absen sedang 'terbaring demam' dan tidak mendapat XP
              - Critical fumble: tidak ada. Laut sudah cukup berbahaya.`),
            },
          },
        },
      );
    });

    // ── Manuscript: in-world journal ─────────────────────────────────────────────
    await w.story({
      key: "journal",
      title: "The Brinewake Chronicle",
      subtitle: "As kept by Brother Tobiah Marsh",
      author: "Marcus (as Tobiah)",
      cover: { style: "hardcover", color: "#7c2d12", texture: "leather" },
      chapters: [
        {
          title: "Of the Bell That Would Not Ring",
          text: dd(`*Set down by Brother Tobiah Marsh, of the scattered order of Saint Orrin, in the month of Rainwake, 312 AS.*

          We were four strangers when [[pell|Old Pell]] rowed us out to the [[tidebell|Tidebell]], and I will not pretend we were friends by the time we reached the rock. [[brannoc|Brannoc]] complained about the boat. [[isolde|Isolde]] complained about Brannoc. [[nessa|Nessa]] said nothing and watched the water, which I have since learned is the wiser course.

          The bell hangs in a tower of green stone on a sea-stack no wider than a chapel. It has rung before every great storm in living memory. It had not rung in a month.

          We climbed Pell's stair, and on the third landing something climbed up to meet us — a [[reefmauler|reef mauler]], all barnacle and claw. Brannoc met it with his harpoon. I met it with a prayer. Isolde, I am told, met it from behind, which she assures me counts.

          Inside the bell's mouth we found the clapper packed in salt-wax, and pressed into the wax, the mark of a gilded anchor.`),
        },
        {
          title: "Of Fire in the Gilt Anchor's House",
          text: dd(`I was not present for what follows, being abed with a fever that Nessa insists came from eating Saltcross oysters in the wrong month. I set it down as the others told it to me, and I have removed the swearing.

          They went to the warehouse of the [[giltanchor|Gilt Anchor Company]] by night, to find the ledger that would tie [[gant|Silas Gant]] to the wax. Isolde opened the lock. Brannoc then opened the door, which did not need opening, because Isolde had already opened it.

          The ledger was there, in Gant's own hand: casks of salt-wax, sold to a buyer named only as *the Abbess*. It was also there a moment later, on fire, because somebody knocked over a lantern. No one will tell me who. Nessa smiles when I ask.

          They came home with scorched eyebrows, one page, and a name. [[hesper|Warden-Captain Vale]] said a great many things about subtlety. Then she unrolled a very old chart, and put her finger on the drowned abbey of my order.`),
        },
        {
          title: "Of the Weeping Stair",
          publish: false,
          text: dd(`The [[vigil|Vigil]] sank three hundred and twelve years ago, in a single night, with every soul inside it. My order was founded by the few who were not. I have wanted to see it all my life.

          I did not want to see it like this.

          The stair goes down beneath the tide-line, and the walls weep brine the whole way. At the bottom there is a hall of pillars where something had been eating, and beyond it a gallery where the water reached our knees and then, without a sound, our waists.

          In the dark past the gallery, someone was singing a hymn I know. My grandmother sang it to me. It is a hymn to [[orrin|Saint Orrin]].

          The voice was a woman's, and it was coming closer.`),
        },
      ],
      notes: [
        { title: "Keep the chronicle voice", text: "Tobiah is dry, pious and funnier than he thinks. He never writes down anything that makes Nessa look bad.", chapter: 0 },
        { title: "Who knocked over the lantern?", text: "Nessa, as a cat, on purpose. Tobiah must never find out in the journal — only at the table.", chapter: 1 },
      ],
    });

    // ── Start here ──────────────────────────────────────────────────────────
    await w.cards([
      {
        key: "welcome",
        title: "Welcome to the Brinewake",
        i18n: {
          id: {
            title: "Selamat Datang di Brinewake",
            props: { Related: { name: "Terkait" } },
            blocks: {
              "Start here": {
                title: "Mulai di sini",
                text: "Kampanye contoh ini menampilkan penyiapan **Kampanye tabletop** yang lengkap: empat karakter pemain dengan lembar 5e, NPC dan seorang penjahat utama dengan blok stat, misi di setiap status (Pancingan, Aktif, Selesai, Gagal), rekap sesi, bestiari, peta dunia yang bisa dibuka ke peta dungeon, linimasa kampanye pada kalender kustom, serta papan sesi.\n\n- Mulailah dari sesi terbaru: [[s3]]\n- Misi yang sedang berjalan: [[crypts]]\n- Materi khusus GM disembunyikan dari Panduan Pemain — lihat [[gmtruth]]",
              },
              "Party standing": { title: "Kedudukan party" },
              "The Twin Reaches": { title: "Tanah Kembar" },
              Timeline: { title: "Linimasa" },
              "Allies & enemies": { title: "Sekutu & musuh" },
              "The coast (real-world stand-in)": { title: "Pesisir (padanan dunia nyata)" },
              "The Drowned Bell Inn & the lower crypts": { title: "Penginapan Lonceng Tenggelam & kripta bawah" },
            },
          },
        },
        type: "Lore",
        cover: "⚓",
        icon: "dice-5",
        props: { Related: ["@saltcross", "@crypts", "@brannoc", "@s3"] },
        blocks: [
          { title: "Start here", text: dd(`This sample campaign shows a complete **Tabletop campaign** setup: four player characters, NPCs and a villain, quests in every state (Hook, Active, Completed, Failed), session recaps, a bestiary, a world map that opens into a dungeon map, a campaign timeline on a custom calendar and a session board.

          - Start with the latest session: [[s3]]
          - Current quest: [[crypts]]
          - GM-only material is hidden from the Player guide — see [[gmtruth]]`) },
          { title: "Party standing", tool: "radar-chart", data: { max: 10, color: "#fdba74", axes: [["Wardens", 8], ["Saltcross", 7], ["Thornwick", 6], ["Duchy", 4], ["Gilt Anchor", 2], ["Undertow", 0]].map(([label, value], i) => ({ id: `a${i}`, label, value })) } },
          { title: "The Twin Reaches", embed: "worldmap" },
          { title: "Timeline", embed: "chronicle" },
          { title: "Allies & enemies", embed: "web" },
          { title: "The coast (real-world stand-in)", embed: "coastmap" },
          { title: "The Drowned Bell Inn & the lower crypts", embed: "innplan" },
        ],
      },
    ]);

    // ── Real-world stand-in: West Cornwall as the Brinewake coast ───────────
    await w.worldMap({
      key: "coastmap",
      title: "The Brinewake Coast",
      preset: "parchment",
      style: { textures: true, coastline: 1.2, labelCase: "upper" },
      camera: { center: [-5.47, 50.125], zoom: 10.4 },
      folder: "Maps",
      layers: ["Travel", "GM secrets"],
      pins: [
        { at: [-5.5372, 50.1188], label: "Saltcross", card: "saltcross", icon: "anchor", color: "#b45309", size: "lg" },
        { at: [-5.4777, 50.1167], label: "The Tidebell", card: "tidebell", icon: "bell", color: "#a16207" },
        { at: [-5.48, 50.2105], label: "Thornwick", card: "thornwick", icon: "tree-pine", color: "#15803d" },
        { at: [-5.551, 50.048], label: "Orrin's Vigil (drowned)", card: "vigil", icon: "castle", color: "#b91c1c", size: "lg" },
        { at: [-5.051, 50.2632], label: "Ducal seat", card: "duchy", icon: "crown", color: "#6d28d9" },
        { at: [-5.7155, 50.0663], label: "The Westmost Light", card: "calder", icon: "lamp", color: "#a16207", size: "sm" },
        { at: [-5.43, 50.07], label: "Singing under the bay", card: "gmtruth", icon: "waves-horizontal", color: "#0369a1", size: "sm", layer: "GM secrets" },
      ],
      zones: [
        { points: [[-5.53, 50.1], [-5.43, 50.108], [-5.3, 50.085], [-5.26, 50.03], [-5.45, 50.035], [-5.54, 50.065]], label: "Gullwater Bay", card: "choirquest", color: "#0284c7", opacity: 0.18, pattern: "dots" },
        { points: [[-5.715, 50.075], [-5.68, 50.16], [-5.53, 50.215], [-5.45, 50.2], [-5.47, 50.13], [-5.55, 50.075], [-5.64, 50.045]], label: "Calder", card: "calder", color: "#15803d", opacity: 0.12 },
      ],
      paths: [
        { points: [[-5.48, 50.2105], [-5.5, 50.17], [-5.5372, 50.1188]], label: "Pilgrim Road", color: "#92400e", width: 3, layer: "Travel" },
        { points: [[-5.53, 50.114], [-5.5, 50.111], [-5.4777, 50.1167]], label: "Pell's ferry", card: "pell", color: "#0369a1", width: 3, dash: "dashed", layer: "Travel" },
        { points: [[-5.5372, 50.1188], [-5.5395, 50.0836], [-5.5646, 50.0617]], label: "Coast path to the Vigil", card: "crypts", color: "#b91c1c", width: 3, dash: "dotted", layer: "Travel" },
      ],
      labels: [
        { at: [-5.42, 50.06], text: "Gullwater Bay", size: "md", color: "#0c4a6e", italic: true },
        { at: [-5.62, 50.13], text: "Calder", size: "lg", color: "#3f2d1c", bold: true },
      ],
    });

    // ── Indoor plan: the party's inn + the lower crypts ─────────────────────
    await w.indoorPlan({
      key: "innplan",
      title: "The Drowned Bell Inn & the Lower Crypts",
      templates: ["tavern", "dungeon"],
      renameFloors: ["Drowned Bell Inn · ground floor", "Drowned Bell Inn · upstairs", "Orrin's Vigil · lower crypts"],
      folder: "Maps",
      rooms: {
        "Common room": "saltcross",
        "Guest room 1": "brannoc",
        "Guest room 2": "isolde",
        "Guest room 3": "tobiah",
        "Guest room 4": "nessa",
        "Entry hall": "vigil",
        Shrine: "orrin",
        Crypt: "brineghoul",
        "Throne room": "corra",
        Vault: "reliquarykey",
      },
    });

    // ── Interactive story: a solo one-shot that leans on dice ───────────────
    w.interactiveStory({
      key: "oneshot",
      title: "The Weeping Stair",
      subtitle: "A solo Brinewake one-shot",
      author: "Demo Author",
      cover: { style: "hardcover", color: "#7c2d12", texture: "leather" },
      chapters: ["The Tidebell", "The Sunken Crypts"],
      variables: [
        { key: "name", name: "Your name", kind: "text", initial: "Recruit", visible: false, group: "You" },
        { key: "grit", name: "Grit", initial: 2, min: 0, max: 5, group: "You", description: "Added to every d20 roll you make." },
        { key: "hp", name: "Hit points", initial: 12, min: 0, max: 12, group: "You", description: "At 0 the tide takes you." },
        { key: "pell", name: "Pell's trust", initial: 3, min: 0, max: 10, display: "hearts", group: "Allies", bind: { card: "pell", prop: "Trust" } },
      ],
      start: "start",
      scenes: [
        {
          key: "start",
          title: "Saltcross docks",
          text: dd(`[[hesper|Warden-Captain Vale]] looks you over with her one good eye. "The [[tidebell|Tidebell]]'s gone quiet and the old man who keeps it is frightened. The Wardens don't have anyone spare. We have you."

          She hands you a lantern and a Warden's token. "Name, recruit?"`),
        },
        {
          key: "boat",
          title: "Pell's boat",
          text: dd(`"{{Your name}}, is it?" [[pell|Old Pell]] rows like the sea owes him money. "Quiet sea's a hungry sea. Remember that."

          He hums as he rows — an old hymn, slow and sad.`),
        },
        { key: "stair", title: "Pell's stair", text: "The stair winds up the sea-stack, slick with spray. On the third landing, something with a great many legs shifts under the waterline." },
        { key: "bitten", title: "Barnacles and claws", text: "A [[reefmauler|reef mauler]] clamps onto your boot and drags. You tear free, bleeding, and scramble up the last flight with the sea snapping at your heels.\n\n{{Hit points}} hit points left." },
        {
          key: "bell",
          title: "The silent bell",
          text: dd(`The bell's mouth is packed with grey wax, hard as stone. Pressed into it is a stamp: a gilded anchor.

          !if pell >= 5: Pell has climbed up behind you. "Take the hymn with you, if you go down to the Vigil," he says. "It's the only thing down there that'll listen." He sings it for you, twice.`),
        },
        {
          key: "rung",
          title: "The bell rings",
          text: "You chip the wax free and haul on the rope. The Tidebell booms across the water, and every gull on the coast falls silent.\n\nFar out in the bay, something vast turns over in its sleep.",
          ending: { kind: "continue", title: "End of chapter one" },
        },
        {
          key: "descent",
          chapter: 1,
          title: "The Weeping Stair",
          text: dd(`Hesper's chart leads you to a stair under the cliff, carved with the words *Ring for the drowned, and the drowned will rest.* The walls weep brine.

          At the bottom, in a hall of pillars, three hunched shapes are eating.`),
        },
        { key: "ghoulfight", chapter: 1, title: "The Ossuary of Pillars", text: "A [[brineghoul|brine ghoul]] turns, and the others follow. You fight with your back to a pillar and your lantern swinging. When it's over you're alone, and bleeding." },
        { key: "gallery", chapter: 1, title: "The Flooded Gallery", text: "The water is at your knees. Then your waist. Somewhere ahead, past the arch, a woman is singing." },
        {
          key: "drowning",
          chapter: 1,
          title: "Under",
          text: dd(`The water closes over your head. It's so cold it feels warm.

          !if pell >= 5: And then — faintly — you remember Pell's hymn. You sing it into the dark, bubble by bubble.`),
        },
        {
          key: "reliquary",
          chapter: 1,
          title: "The Reliquary",
          text: "A small dry chamber, and on a stone shelf a bronze key shaped like a bell's clapper: the [[reliquarykey|Reliquary Key of Saint Orrin]]. You take it. It hums in your hand.",
          onEnter: [{ give: "reliquarykey" }],
        },
        {
          key: "tomb",
          chapter: 1,
          title: "Tomb of the Abbess",
          text: dd(`[[corra|Abbess Corra Vane]] sits on her own sarcophagus with water pouring from her sleeves. "Another Warden. Come to ring for the drowned, {{Your name}}?" She smiles. "We are not asleep. We are *waiting*."

          !if has reliquarykey: The key in your hand is humming louder. There is a keyhole in the sarcophagus, shaped like a bell.`),
        },
        {
          key: "rest",
          chapter: 1,
          title: "The drowned rest",
          text: "The key turns. The abbess stops singing mid-note and looks, for the first time in three hundred years, surprised. Then she is gone, and the water drains away through the floor like a long breath out.",
          ending: { kind: "good", title: "The Drowned Rest" },
        },
        {
          key: "duet",
          chapter: 1,
          title: "The abbess listens",
          text: "You sing Pell's hymn. After a moment, so does she. When it's over she is weeping salt water. \"Go,\" she says. \"Before I remember what I am.\" You climb back to the light with the tide at your heels. She will wait — but not forever.",
          ending: { kind: "neutral", title: "The Abbess Listens" },
        },
        {
          key: "victory",
          chapter: 1,
          title: "A temporary peace",
          text: "Your lantern shatters against her censer and she comes apart like foam. You know — everyone in Saltcross will know — that she'll be back at the next high tide. But tonight the Wardens drink to {{Your name}}.",
          ending: { kind: "neutral", title: "A Temporary Peace" },
        },
        { key: "fallen", chapter: 1, title: "Taken by the tide", text: "The water is kind, at the end. Somewhere above, very far away, a bell is ringing.", ending: { kind: "bad", title: "Taken by the Tide" } },
      ],
      choices: [
        { from: "start", label: "Give your name", to: "boat", input: { var: "name", placeholder: "Your name" } },
        { from: "boat", label: "Ask him about the hymn", to: "stair", effects: [{ add: ["pell", 2] }] },
        { from: "boat", label: "Ask about the pay", to: "stair" },
        { from: "stair", label: "Climb past the third landing (Grit, d20 vs 11)", to: "bell", check: { var: "grit", formula: "d20", dc: 11, fail: "bitten", failEffects: [{ add: ["hp", -3] }] } },
        { from: "bitten", label: "Keep climbing", to: "bell" },
        { from: "bell", label: "Chip out the wax and ring the bell", to: "rung", effects: [{ setProp: ["tidebell", "Status", "Ringing"] }, { add: ["pell", 1] }] },
        { from: "rung", label: "Follow Hesper's chart to the Vigil", to: "descent" },
        { from: "descent", label: "Sneak between the pillars (Grit, d20 vs 13)", to: "gallery", check: { var: "grit", formula: "d20", dc: 13, fail: "ghoulfight", failEffects: [{ add: ["hp", -4] }] } },
        { from: "ghoulfight", label: "You fall", to: "fallen", kind: "auto", when: { var: "hp", op: "lte", value: 0 } },
        { from: "ghoulfight", label: "Stagger on", to: "gallery", kind: "auto" },
        { from: "gallery", label: "Swim for the far arch (needs 6+ hit points)", to: "reliquary", check: { var: "hp", formula: "threshold", dc: 6, fail: "drowning" } },
        { from: "drowning", label: "The hymn carries you through", to: "reliquary", kind: "auto", when: { var: "pell", op: "gte", value: 5 } },
        { from: "drowning", label: "The dark closes in", to: "fallen", kind: "auto" },
        { from: "reliquary", label: "Follow the singing", to: "tomb" },
        {
          from: "tomb",
          label: "Turn the Reliquary Key in her sarcophagus",
          to: "rest",
          when: { item: "reliquarykey" },
          lockedHint: "There's a keyhole, but you have nothing to put in it.",
          effects: [{ take: "reliquarykey" }, { setProp: ["vigil", "Danger", "Moderate"] }, { setProp: ["corra", "Attitude", "Neutral"] }],
        },
        { from: "tomb", label: "Sing Pell's hymn with her", to: "duet", when: { var: "pell", op: "gte", value: 5 }, lockedHint: "You'd need to know the hymn — Pell might teach it.", effects: [{ setProp: ["corra", "Attitude", "Unknown"] }] },
        { from: "tomb", label: "Fight her (Grit, d20 vs 16)", to: "victory", check: { var: "grit", formula: "d20", dc: 16, fail: "fallen" } },
      ],
    });

    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    // (The party radar above already covers the card blocks.)
    await w.installTools("all");
    await w.table({
      key: "encounters",
      title: "Gullwater Bay Encounters (d8)",
      columns: [["d8", "number"], ["Encounter"], ["Who or what", "card"], ["Danger", "select", ["Low", "Moderate", "Deadly"]], ["Low tide only", "check"]],
      rows: [
        [1, "A curious seal follows the boat for a mile", null, "Low", false],
        [2, "Singing under the water, just below hearing", "@choirquest", "Moderate", true],
        [3, "A reef mauler guarding its rock", "@reefmauler", "Moderate", false],
        [4, "Undertow preachers drifting on a raft", "@undertow", "Moderate", false],
        [5, "Brine ghouls wading ashore in the fog", "@brineghoul", "Deadly", true],
        [6, "Pell rowing past, arguing with gulls", "@pell", "Low", false],
        [7, "A tidewraith rising from a sunken chapel window", "@tidewraith", "Deadly", true],
        [8, "The Tidebell rings once, with no storm coming", "@tidebell", "Moderate", false],
      ],
    });
    await w.dictionary({
      key: "coastspeech",
      title: "Tide-songs & Undertow Cant",
      language: "Brinewake coast-speech",
      notes: "Words the party has picked up in Saltcross, and a few the Undertow would rather they hadn't. Pell carves the old tide-songs on the bell-stone in ogham.",
      script: { name: "Bell-stone ogham", map: "b=ᚁ l=ᚂ f=ᚃ s=ᚄ n=ᚅ h=ᚆ d=ᚇ t=ᚈ c=ᚉ m=ᚋ g=ᚌ r=ᚏ a=ᚐ o=ᚑ u=ᚒ e=ᚓ i=ᚔ" },
      entries: [
        { word: "quiet sea", pos: "phrase", senses: [["a hungry sea; a bad omen", "Quiet sea's a hungry sea.", ""]], card: "silentbell" },
        { word: "float", pos: "verb", senses: ["(Undertow cant) to be saved when the sea rises"], card: "undertow" },
        { word: "the drowned", pos: "noun", senses: ["the Undertow's faithful", "the dead of the Vigil"], card: "brineghoul" },
        { word: "Stormturn", pos: "noun", senses: ["the month the Vigil sank; years are counted from it"], card: "sinking" },
        { word: "clapper", pos: "noun", senses: ["the Reliquary Key (literally, the bell's tongue)"], card: "reliquarykey" },
        { word: "warden", pos: "noun", senses: ["a Lantern Warden: monster-hunter and coast-guard"], card: "wardens" },
        { word: "probie", pos: "noun", senses: ["a probationary warden (the party, currently)"], etym: "from probation", from: "warden" },
        { word: "gilt", pos: "adjective", senses: ["(of goods) stamped with the Gilt Anchor; hence, suspiciously cheap"], card: "giltanchor" },
        { word: "mauled", pos: "adjective", senses: ["(of a boat) holed by a reef mauler"], card: "reefmauler" },
      ],
    });
    await w.embed({
      key: "bellwav",
      title: "The Tidebell Rings (table audio)",
      caption: "Play it when the bell rings out of season.",
      wav: { seconds: 9, seed: 13, noise: { gain: 0.25, kind: "wind" }, notes: [{ at: 0.2, freq: 110, dur: 6, gain: 0.7 }, { at: 3.2, freq: 146.83, dur: 5.5, gain: 0.5 }] },
    });
    await w.soundscape({
      key: "tablesounds",
      title: "At the Table: Brinewake",
      scenes: [
        { name: "Saltcross Fish Market", category: "Settlements", layers: [["crowd", 0.6], ["surf", 0.3], ["birds", 0.3]] },
        { name: "The Weeping Stair", category: "Dark places", layers: [["cave-drips", 0.6], ["dark-drone", 0.4], ["stream", 0.2]] },
        { name: "Gullwater Bay at Low Tide", category: "Nature", layers: [["surf", 0.6], ["wind", 0.3], ["chimes", 0.1]] },
        { name: "The Drowned Bell Inn", category: "Community", layers: [["crowd", 0.5], ["fire", 0.5]] },
      ],
      pads: [["The Tidebell", "bell"], ["War horn", "horn"], ["Coins", "coins"], ["Splash", "splash"], ["Thunderclap", "thunder"], ["Crow call", "crow"], ["Sting", "sting"], ["Heartbeat", "heartbeat"]],
    });
    await w.tradeNetwork({
      key: "reachtrade",
      title: "Trade of the Twin Reaches",
      goods: [
        { id: "fish", name: "Salt fish", icon: "fish", price: 3, color: "#93c5fd" },
        { id: "wine", name: "Ostmere wine", icon: "wine", price: 10, color: "#be185d", seasons: [0.6, 0.8, 1.8, 0.8] },
        { id: "timber", name: "Calder timber", icon: "trees", price: 6, color: "#65a30d" },
        { id: "charcoal", name: "Charcoal", icon: "flame", price: 4, color: "#57534e" },
        { id: "brinesteel", name: "Brinesteel", icon: "hammer", price: 40, color: "#64748b" },
      ],
      markets: [
        { id: "m-saltcross", name: "Saltcross", at: [420, 240], card: "saltcross", demand: { fish: 3, wine: 2, timber: 2, charcoal: 2 } },
        { id: "m-thornwick", name: "Thornwick", at: [80, 100], card: "thornwick", supply: { timber: 5, charcoal: 4 }, demand: { wine: 1, fish: 1 } },
        { id: "m-calder", name: "Calder fishing coves", at: [80, 440], card: "calder", supply: { fish: 8 }, demand: { charcoal: 1, timber: 1 } },
        { id: "m-ostmere", name: "Ostmere vineyards", at: [780, 100], card: "ostmere", supply: { wine: 5 }, demand: { fish: 2, timber: 1 } },
        { id: "m-gilt", name: "Gilt Anchor warehouse", at: [760, 420], card: "giltanchor", supply: { wine: 1 }, demand: { brinesteel: 1, wine: 2 } },
        { id: "m-vigil", name: "Salvage from the Vigil", at: [420, 560], card: "vigil", supply: { brinesteel: 1 } },
      ],
      routes: [
        ["m-thornwick", "m-saltcross", 3, 0.05],
        ["m-calder", "m-saltcross", 2, 0.04],
        ["m-ostmere", "m-saltcross", 2, 0.03, 6],
        ["m-saltcross", "m-gilt", 1, 0.02],
        ["m-vigil", "m-gilt", 2, 0.3, 1],
        ["m-calder", "m-thornwick", 2, 0.03],
        ["m-vigil", "m-saltcross", 2, 0.25, 1],
      ],
    });
    await w.conversation({
      key: "coldopen",
      title: "Session 4 Cold Open (table talk)",
      lines: [
        ["GM", "The Weeping Stair goes down further than the chart says. The water's at your knees."],
        ["isolde", "I check the ceiling for traps. And the floor. And Brannoc."],
        ["brannoc", "I'm not a trap."],
        ["isolde", "You're a trap with a harpoon."],
        ["tobiah", "Let the record show we are already arguing and nothing has attacked us."],
        ["nessa", "Something is singing. Below us. Everyone, quiet."],
        ["GM", "Roll Perception. All of you."],
      ],
    });
    await w.chat({
      key: "tablechat",
      title: "Chat: Brinewake Saturdays",
      skin: "server",
      name: "Brinewake Saturdays",
      members: [
        { name: "GM", handle: "@gm", role: "DM" },
        { card: "brannoc", handle: "@sam", role: "Player" },
        { card: "isolde", handle: "@priya", role: "Player" },
        { card: "tobiah", handle: "@marcus", role: "Player" },
        { card: "nessa", handle: "@jo", role: "Player" },
      ],
      pov: "isolde",
      theme: "dark",
      accent: "#fdba74",
      channels: [
        ["scheduling", "scheduling", "Out of character: dates, snacks, who's hosting"],
        ["in-character", "in-character", "Stay in voice. The sea is listening."],
        ["loot", "party-fund", "Isolde keeps the books. Allegedly."],
      ],
      messages: [
        ["day", "Tuesday, 14 July 2026"],
        ["GM", "Session 4 is Saturday the 18th, 6pm, my place. Thumbs up if you're in.", { time: "19:02", id: "s4", react: { "👍": ["brannoc", "isolde", "nessa"] } }],
        ["tobiah", "Brother Tobiah's fever has broken. Medically AND spiritually. I'm in.", { time: "19:05", react: { "🙏": ["nessa"], "🎉": ["GM", "brannoc"] } }],
        ["system", "GM pinned a message."],
        ["isolde", "In. I'll bring sourdough. Someone else do crisps, I did crisps last time", { time: "19:11", id: "crisps" }],
        ["brannoc", "I did crisps last time", { time: "19:12", reply: "crisps", id: "didcrisps" }],
        ["isolde", "You brought ONE bag and ate it in the car", { time: "19:12", reply: "didcrisps", react: { "💀": ["tobiah", "nessa"] } }],
        ["nessa", "Can we do 6:30? Late shift. I'll bring the good tea to make up for it", { time: "19:40", id: "late" }],
        ["GM", "6:30 works. We open mid-gallery with the water rising, so have your spells picked before you sit down.", { time: "19:44", reply: "late", edited: true }],
        ["GM", "Also Priya, you're getting your heist. That's all I'm saying.", { time: "19:45", react: { "👀": ["isolde", "brannoc"] } }],
        ["GM", "The Flooded Gallery. Cold water at your waists, one lantern each, and somewhere ahead a woman is singing a hymn.", { time: "20:10", channel: "in-character" }],
        ["isolde", "Right. Nobody sing along. Especially you, Brother.", { time: "20:12", channel: "in-character", id: "nosing" }],
        ["tobiah", "I would never. (I know every word. That is the problem.)", { time: "20:13", channel: "in-character", reply: "nosing", react: { "😬": ["brannoc", "nessa"] } }],
        ["brannoc", "If it sings, it breathes. If it breathes, I can put a harpoon in it.", { time: "20:15", channel: "in-character", id: "harpoon" }],
        ["nessa", "Or, for once, we listen before we stab.", { time: "20:16", channel: "in-character", reply: "harpoon", react: { "🌿": ["tobiah"] } }],
        ["isolde", "Also. Someone still owes me eyebrows.", { time: "20:20", channel: "in-character", id: "brows" }],
        ["nessa", "The warehouse had cats. Cats knock things over.", { time: "20:21", channel: "in-character", reply: "brows", react: { "🤨": ["isolde", "brannoc"] } }],
        ["isolde", "Fund after the Ossuary: 84 gp in drowned offerings, minus 12 for Brannoc's new rope, minus expenses.", { time: "21:02", channel: "loot", id: "fund" }],
        ["brannoc", "What expenses", { time: "21:03", channel: "loot", reply: "fund" }],
        ["isolde", "Undisclosed.", { time: "21:03", channel: "loot", react: { "🤨": ["brannoc", "tobiah"] } }],
      ],
    });
    await w.worldGraph({ key: "campaigngraph", title: "Allies & Enemies (graph)", hideDocs: true });
    await w.clocks({
      key: "fronts",
      title: "Campaign Fronts",
      clocks: [
        { name: "The Abbess finishes the rite", segments: 8, filled: 4, color: "#a78bfa", card: "corra" },
        { name: "The Duchy moves on Saltcross", segments: 6, filled: 2, color: "#fcd34d", card: "duchy" },
        { name: "The Gilt Anchor is exposed", segments: 4, filled: 3, color: "#fdba74", card: "giltanchor", note: "Gant's ledger is one clue away." },
        { name: "Nessa's grove recovers", segments: 6, filled: 1, color: "#86efac", card: "grove" },
      ],
    });
    w.appendBlocks("gant", [{ title: "How far the party trusts him", tool: "radar-chart", data: radarData("#fdba74", [["Honesty", 2], ["Usefulness", 8], ["Coin", 9], ["Nerve", 3], ["Loyalty", 1], ["Charm", 7]]) }]);
    w.appendBlocks("s3", [{ title: "Group chat before session 4", embed: "tablechat" }]);
    w.toolsTour("welcome", {
      notes: {
        embed: "An audio file from the world's media, for the table.",
        chat: "The group's server: sorting out session 4 and snacks, and the party bantering in character.",
      },
    });

    const r = await w.finish({
      wiki: { visibility: "unlisted", layout: "default", title: "The Brinewake — Player Guide", description: "Everything the party knows (and a little they don't) about the Twin Reaches.", featured: ["welcome", "saltcross", "wardens", "crypts"], banner: true, colorPreset: "dusk" },
    });
    return { worldId: w.worldId, ...r };
  },
};

export default def;
