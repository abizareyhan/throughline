// Sample world — Horror kit: "The Lamps of Ostrell" (original content; atmospheric, not gory).
import { installTool } from "~/features/tools/catalog.server";
import { SampleWorld, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

const radar = (color: string, axes: Array<[string, number]>) => ({ max: 10, color, axes: axes.map(([label, value], i) => ({ id: `a${i}`, label, value })) });

/** The village's own reckoning: twelve months named for the fishing year, counted from the first Long Lamp. */
const OSTRELL_CALENDAR = {
  id: "ostrell",
  name: "Ostrell Reckoning",
  hoursPerDay: 24,
  months: [
    ["Thaw", 31],
    ["Seeding", 30],
    ["Long Light", 31],
    ["Midsummer", 30],
    ["Gutting", 31],
    ["Harvest", 30],
    ["First Frost", 31],
    ["Lampfall", 30],
    ["Deepdark", 31],
    ["Stillwater", 31],
    ["Hollowing", 28],
    ["Last Ice", 31],
  ].map(([name, days]) => ({ name, days })),
  suffixBefore: "BL",
  suffixAfter: "AL",
  mode: "linear",
  eras: [],
};

const WINDOW_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <defs><radialGradient id="glow" cx="50%" cy="55%" r="40%"><stop offset="0" stop-color="#fde68a" stop-opacity=".9"/><stop offset="1" stop-color="#fde68a" stop-opacity="0"/></radialGradient></defs>
  <rect width="800" height="450" fill="#0b1020"/>
  <rect x="250" y="60" width="300" height="330" fill="#111827" stroke="#334155" stroke-width="14"/>
  <path d="M400 60 V390 M250 225 H550" stroke="#334155" stroke-width="10"/>
  <circle cx="400" cy="270" r="160" fill="url(#glow)"/>
  <rect x="380" y="270" width="40" height="60" rx="6" fill="#b45309"/>
  <path d="M392 270 Q400 236 408 270" fill="#fcd34d"/>
  <g fill="#e2e8f0" opacity=".5"><circle cx="90" cy="80" r="2"/><circle cx="700" cy="120" r="2"/><circle cx="640" cy="40" r="1.5"/><circle cx="140" cy="200" r="1.5"/></g>
  <path d="M0 420 H800" stroke="#cbd5e1" stroke-width="2" opacity=".3"/>
</svg>`;

const def: SampleDef = {
  kit: "horror",
  name: "The Lamps of Ostrell",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "horror",
      name: "The Lamps of Ostrell",
      description: "A fjord village where every window burns a lamp all winter, and something on the ice knows your name.",
      genres: ["Horror"],
      palette: { hue: 225, sat: 22, light: 42, dark: 7, motif: "stars", font: "Georgia, serif" },
      theme: "ashen",
      iconGlyph: "O",
    });
    await w.languages(["id"]);
    await w.vocabulary("id", { wiki: { one: "Arsip", many: "Arsip" } });
    /** Indonesian labels for the kit's select properties (the canonical values stay English). */
    const idStatus = { name: "Status", options: { Alive: "Hidup", Dead: "Meninggal", Missing: "Hilang", Changed: "Berubah", Unknown: "Tidak diketahui" } };
    const idDanger = { name: "Bahaya", options: { Safe: "Aman", Uneasy: "Meresahkan", Dangerous: "Berbahaya", Deadly: "Mematikan" } };
    // Horror ships Soundscapes; Dialogue and the radar chart come from the tool catalog.
    await installTool(w.worldId, "tool_dialogue");
    await installTool(w.worldId, "tool_radar-chart");
    await w.calendar(OSTRELL_CALENDAR);

    await w.cards([
      // ── People ──
      {
        key: "isolde",
        title: "Isolde Marr",
        i18n: {
          id: {
            props: { Status: idStatus, "Greatest fear": { name: "Ketakutan terbesar", value: "Melupakan nama yang penting" }, Sanity: { name: "Kewarasan" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Dua puluh sembilan tahun, arsiparis suara dari kota, kembali ke [[ostrell]] untuk pertama kalinya sejak berumur dua belas, demi membereskan [[marrhouse]] setelah [[agathe]] meninggal. Rencananya dia hanya seminggu di sana. Tapi embun beku pertama datang lebih awal." },
              Personality: { title: "Kepribadian", text: "Teliti, skeptis, memberi label pada segala hal. Dia juga merekam segala hal, dan begitulah dia akhirnya menyimpan empat puluh menit rekaman pita berisi angin yang menyebut namanya ([[voices]])." },
              "Survival instincts": { title: "Naluri bertahan hidup" },
              "What they've seen": { title: "Yang pernah dilihatnya", text: "- Setiap jendela di desa menyala, semalam suntuk, di bulan Oktober\n- Aturan-aturan neneknya ditempel di balik pintu lemari makanan ([[rules]])\n- Jejak kaki di atas es [[sound]] yang bermula di tengah-tengah dan tak menuju ke mana pun" },
              Secrets: { title: "Rahasia", text: "Dia pernah mendengarnya sekali, saat berumur dua belas. ||Dia menjawab. [[agathe]] memadamkan lampunya sendiri tiga malam berturut-turut agar Sang Pemanggil kehilangan jejak namanya. Itulah musim dingin ketika rambut Agathe memutih.||" },
            },
          },
        },
        aliases: ["Isolde", "Issy"],
        type: "Character",
        props: { Status: "Alive", "Greatest fear": "Forgetting a name that matters", Sanity: 74 },
        blocks: [
          { title: "Overview", text: "Twenty-nine, a sound archivist from the city, back in [[ostrell]] for the first time since she was twelve to clear out [[marrhouse]] after [[agathe]] died. She meant to stay a week. The first frost came early." },
          { title: "Personality", text: "Precise, sceptical, labels everything. Records everything too, which is how she ends up with forty minutes of tape of the wind saying her name ([[voices]])." },
          { title: "Survival instincts", tool: "radar-chart", data: radar("#a78bfa", [["Nerve", 6], ["Curiosity", 9], ["Faith", 3], ["Stubbornness", 8], ["Luck", 4], ["Lamp discipline", 7]]) },
          { title: "What they've seen", text: "- Every window in the village lit, all night, in October\n- Her grandmother's rules taped inside the pantry door ([[rules]])\n- Footprints on the ice of [[sound]] that start in the middle and go nowhere" },
          { title: "Secrets", text: "She heard it once before, aged twelve. ||She answered. [[agathe]] put out her own lamp for three nights so the Caller would lose her name. That was the winter Agathe went grey.||", hidden: true },
        ],
      },
      {
        key: "agathe",
        title: "Agathe Marr",
        i18n: {
          id: {
            aliases: ["Agathe", "Nenek"],
            props: { Status: idStatus, "Greatest fear": { name: "Ketakutan terbesar", value: "Musim dingin ketujuh" }, Sanity: { name: "Kewarasan" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Nenek Isolde. Menjaga lampu di [[marrhouse]] selama lima puluh satu musim dingin tanpa pernah absen semalam pun. Ditemukan pada Lampfall lalu, duduk di dekat jendelanya, lampunya dingin, wajahnya tampak damai ([[coldlamp]])." },
              Personality: { title: "Kepribadian", text: "Cekatan, lucu, dan percaya takhayul dengan cara khas orang-orang yang tahu persis alasannya." },
              "What they've seen": { title: "Yang pernah dilihatnya", text: "Lebih banyak daripada yang pernah dia tuliskan. Yang sempat dia tulis terlipat kecil di dalam dasar [[lantern]]." },
            },
          },
        },
        aliases: ["Agathe", "Granny"],
        type: "Character",
        props: { Status: "Dead", "Greatest fear": "The seventh winter", Sanity: 61 },
        blocks: [
          { title: "Overview", text: "Isolde's grandmother. Kept the lamp at [[marrhouse]] for fifty-one winters without missing a night. Found last Lampfall sitting at her window, lamp cold, looking peaceful ([[coldlamp]])." },
          { title: "Personality", text: "Brisk, funny, and superstitious in the specific way of people who know exactly why." },
          { title: "What they've seen", text: "More than she ever wrote down. What she did write down is folded small inside the base of [[lantern]]." },
        ],
      },
      {
        key: "ansel",
        title: "Ansel Brekke",
        i18n: {
          id: {
            aliases: ["Sang Penjaga"],
            props: { Status: idStatus, "Greatest fear": { name: "Ketakutan terbesar", value: "Cahaya padam saat dia tertidur" }, Sanity: { name: "Kewarasan" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Penjaga [[hollin]] hingga musim dingin ketujuh yang terakhir, tujuh tahun silam. Pukul dua dini hari dia berjalan keluar ke atas es hanya berkemeja. Lampunya masih menyala ketika orang-orang mendapati pintunya terbuka ([[keeperlost]])." },
              "What they've seen": { title: "Yang pernah dilihatnya", text: "[[logbook]] miliknya mencatat empat puluh malam berisi *suara di bawah galeri, sangat sopan, minta dibiarkan masuk*." },
            },
          },
        },
        aliases: ["the Keeper"],
        type: "Character",
        props: { Status: "Missing", "Greatest fear": "The light going out while he slept", Sanity: 40 },
        blocks: [
          { title: "Overview", text: "Keeper of [[hollin]] until the last seventh winter, seven years ago. Walked out onto the ice at two in the morning in his shirtsleeves. His lamp was still burning when they found the door open ([[keeperlost]])." },
          { title: "What they've seen", text: "His [[logbook]] records forty nights of *a voice below the gallery, very polite, asking to be let in*." },
        ],
      },
      {
        key: "tove",
        title: "Tove Brekke",
        i18n: {
          id: {
            props: { Status: idStatus, "Greatest fear": { name: "Ketakutan terbesar", value: "Keheningan: sunyi setelah sebuah suara berhenti" }, Sanity: { name: "Kewarasan" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Tujuh belas tahun, putri [[ansel]]. Mengemudikan perahu pos ke pulau-pulau dengan nyali yang lebih besar daripada akalnya. Menolak memasang lampu. Belum mendengar apa pun. Belum." },
              Personality: { title: "Kepribadian", text: "Lidahnya tajam, pemberani, kesepian. Satu-satunya orang di [[ostrell]] yang berani mengucapkan kata *Pemanggil* keras-keras." },
            },
          },
        },
        aliases: ["Tove"],
        type: "Character",
        props: { Status: "Alive", "Greatest fear": "Silence: the quiet after a voice stops", Sanity: 58 },
        blocks: [
          { title: "Overview", text: "Seventeen, [[ansel]]'s daughter. Runs the post boat to the islands with more nerve than sense. Refuses to keep a lamp. Hasn't heard anything. Yet." },
          { title: "Personality", text: "Sharp-tongued, brave, lonely. The only person in [[ostrell]] who says the word *Caller* out loud." },
        ],
      },
      {
        key: "mathis",
        title: "Elder Mathis Grue",
        i18n: { id: { title: "Tetua Mathis Grue" } },
        aliases: ["Mathis"],
        type: "Character",
        props: { Status: "Alive", "Greatest fear": "Every lamp going out at once", Sanity: 66 },
        blocks: [
          { title: "Overview", text: "Elder of [[wick]] and keeper of [[chapel]]. Gentle-voiced, tall, always slightly cold to the touch. Sells lamp oil at cost." },
          { title: "What they've seen", text: "!secret Mathis reads [[ledger]] every Lampfall and chooses the name for [[tithe]]. He has done it twice. This winter will be the third." },
        ],
      },
      {
        key: "petra",
        title: "Dr. Petra Solheim",
        aliases: ["Petra", "the doctor"],
        type: "Character",
        props: { Status: "Alive", "Greatest fear": "Being wrong about all of it", Sanity: 81 },
        blocks: [
          { title: "Overview", text: "The village doctor, from the south, eleven years in [[ostrell]]. Keeps her lamp lit *for the neighbours' comfort*. Writes 'hypothermia' on every certificate." },
          { title: "What they've seen", text: "Agathe's death certificate. She didn't write hypothermia on that one. She didn't write anything." },
        ],
      },
      {
        key: "hessel",
        title: "Old Hessel",
        i18n: { id: { title: "Hessel Tua" } },
        aliases: ["Hessel"],
        type: "Character",
        props: { Status: "Changed", "Greatest fear": "That the nets will stop being mended", Sanity: 23 },
        blocks: [
          { title: "Overview", text: "An old fisherman who sleeps in a shed at the end of [[pier]]. Talks to [[netmender]] every night and leaves it fish heads. The children say he hasn't aged since their parents were children." },
          { title: "What they've seen", text: "Everything. He'll tell you, too, for tobacco. The trouble is that every answer is true and none of them are useful." },
        ],
      },
      {
        key: "jonah",
        title: "Jonah Vik",
        aliases: ["Jonah"],
        type: "Character",
        props: { Status: "Unknown", "Greatest fear": "Being the one who's left behind", Sanity: 49 },
        blocks: [
          { title: "Overview", text: "Isolde's childhood friend, who now runs [[store]]. Laughs at the lamps in daylight; checks his own three times after dark." },
          { title: "What they've seen", text: "The store was found empty on the first night of Deepdark ([[emptystore]]): till open, kettle warm, lamp out, boots by the door." },
        ],
      },

      // ── Entities ──
      {
        key: "caller",
        title: "The Caller on the Ice",
        i18n: {
          id: {
            title: "Sang Pemanggil di Atas Es",
            aliases: ["Sang Pemanggil"],
            props: { Weakness: { name: "Kelemahan", value: "Cahaya lampu yang tak pernah putus. Ia tak bisa memanggil nama yang belum pernah didengarnya diucapkan setelah gelap." } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Sesuatu di bawah es musim dingin [[sound]] yang berbicara dengan suara orang-orang yang telah pergi darimu. Sabar, santun, tak pernah meninggikan suara. Belum pernah ada yang melihatnya." },
              "The rules": { title: "Aturannya", text: "- Ia hanya berbicara setelah embun beku pertama\n- Ia hanya tahu nama-nama yang pernah didengarnya diam-diam\n- Ia tak bisa melintasi cahaya lampu, tapi ia bisa menunggu sampai minyaknya habis\n- Kalau kamu menjawab, kamu miliknya\n\n!secret Ia tidak berada di bawah es. Es hanyalah tempat suaranya bisa terdengar. Ia ada di mana pun ada yang merindukan sebuah nama." },
              Encounters: { title: "Perjumpaan", text: "[[ansel]], tujuh musim dingin lalu. [[agathe]], Lampfall lalu. [[jonah]], musim dingin ini. [[isolde]], dua kali." },
            },
          },
        },
        aliases: ["the Caller"],
        type: "Spirit",
        props: { Weakness: "Unbroken lamplight. It cannot call a name it hasn't heard spoken after dark.", Haunts: "@sound", Victims: ["@ansel", "@agathe", "@jonah"] },
        blocks: [
          { title: "Overview", text: "Something under the winter ice of [[sound]] that speaks in the voices of people you've lost. Patient, courteous, never raises its voice. Nobody has ever seen it." },
          { title: "The rules", text: "- It only speaks after the first frost\n- It only knows the names it has overheard\n- It cannot cross lamplight, but it can wait for the oil to run out\n- If you answer, it has you\n\n!secret It isn't under the ice. The ice is only where it can be heard. It is wherever someone is missing a name." },
          { title: "Encounters", text: "[[ansel]], seven winters ago. [[agathe]], last Lampfall. [[jonah]], this winter. [[isolde]], twice." },
        ],
      },
      {
        key: "tithe",
        title: "The Pale Tithe",
        i18n: {
          id: {
            title: "Upeti Pucat",
            props: { Weakness: { name: "Kelemahan", value: "Seseorang yang dengan sukarela menyerahkan diri menggantikan yang terpilih." } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Perjanjian di balik [[firsttithe]]: setiap musim dingin ketujuh, satu lampu di [[ostrell]] sengaja dipadamkan, dan Sang Pemanggil pun diam selama enam tahun." },
              "The rules": { title: "Aturannya", text: "Dipilih oleh [[wick]]. Dicatat dalam [[ledger]]. Rumah yang terpilih tak pernah diberi tahu." },
              Encounters: { title: "Perjumpaan", text: "!secret Agathe tidak dipilih. Dia menawarkan diri, demi menjauhkan upeti itu dari nama [[isolde]]." },
            },
          },
        },
        type: "Curse",
        props: { Weakness: "Someone offering themselves freely in the chosen one's place.", Haunts: "@ostrell", Victims: ["@agathe"] },
        blocks: [
          { title: "Overview", text: "The bargain behind [[firsttithe]]: every seventh winter one lamp in [[ostrell]] is put out on purpose, and the Caller stays quiet for six years." },
          { title: "The rules", text: "Chosen by [[wick]]. Written in [[ledger]]. The chosen house is never told." },
          { title: "Encounters", text: "!secret Agathe wasn't chosen. She volunteered, to keep the tithe away from [[isolde]]'s name." },
        ],
      },
      {
        key: "wick",
        title: "The Keepers of the Wick",
        i18n: {
          id: {
            title: "Para Penjaga Sumbu",
            props: { Weakness: { name: "Kelemahan", value: "Pertanyaan yang diajukan di siang hari, di depan saksi." } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Tujuh tetua desa yang menjaga [[longlamp]], menjual minyak lampu dan, diam-diam, mengurus [[tithe]]. Dipimpin oleh [[mathis]]." },
              "The rules": { title: "Aturannya", text: "Mereka yakin sedang menyelamatkan desa. Bagian yang paling mengerikan: mereka benar." },
            },
          },
        },
        type: "Cult",
        props: { Weakness: "Questions asked in daylight, in front of witnesses.", Haunts: "@chapel", Victims: [] },
        blocks: [
          { title: "Overview", text: "Seven village elders who keep [[longlamp]], sell the lamp oil and, privately, keep [[tithe]]. Led by [[mathis]]." },
          { title: "The rules", text: "They believe they are saving the village. The terrible part is that they are right." },
        ],
      },
      {
        key: "netmender",
        title: "The Netmender",
        i18n: { id: { title: "Sang Penambal Jala" } },
        type: "Creature",
        props: { Weakness: "Indifference. Never thank it; never watch it work.", Haunts: "@pier", Victims: [] },
        blocks: [
          { title: "Overview", text: "Something that mends the village's torn nets under [[pier]] at night. By morning they are perfect, knotted with long pale hair that belongs to no one in [[ostrell]]." },
          { title: "The rules", text: "- Leave the torn net and a fish head\n- Don't watch\n- Don't thank it. Thanks is a debt" },
          { title: "Encounters", text: "[[hessel]] thanked it once, forty years ago." },
        ],
      },

      // ── Places ──
      {
        key: "ostrell",
        title: "Ostrell",
        i18n: {
          id: {
            props: { Danger: idDanger },
            blocks: {
              Overview: { title: "Ringkasan", text: "Enam puluh rumah di pantai curam yang menghadap [[sound]], satu jalan keluar yang tertutup begitu salju pertama turun, dan sebuah lampu di setiap jendela dari First Frost hingga Last Ice ([[longlamp]])." },
              "What happened here": { title: "Apa yang terjadi di sini", text: "Tidak ada apa-apa, secara resmi. Desa ini punya angka kejahatan terendah di provinsi, dan daftar orang hilang sepanjang pintu kapel." },
            },
          },
        },
        type: "Town",
        props: { Danger: "Uneasy" },
        blocks: [
          { title: "Overview", text: "Sixty houses on a steep shore facing [[sound]], one road out that closes with the first snow, and a lamp in every window from First Frost to Last Ice ([[longlamp]])." },
          { title: "What happened here", text: "Nothing, officially. The village has the lowest crime rate in the province and a missing-persons list as long as the chapel door." },
        ],
      },
      {
        key: "hollin",
        title: "The Hollin Light",
        i18n: {
          id: {
            title: "Mercusuar Hollin",
            props: { Danger: idDanger },
            blocks: {
              Overview: { title: "Ringkasan", text: "Mercusuar di Tanjung Hollin. Tak berpenjaga sejak [[ansel]] berjalan keluar, tapi pada malam-malam musim dingin lampunya masih menyala dengan sendirinya." },
              "What happened here": { title: "Apa yang terjadi di sini", text: "[[keeperlost]]. Sejak itu tak seorang pun naik ke galeri." },
            },
          },
        },
        type: "Haunted site",
        props: { Danger: "Deadly", "Part of": "@ostrell" },
        blocks: [
          { title: "Overview", text: "The lighthouse on Hollin Head. Unmanned since [[ansel]] walked out, yet on winter nights the lamp still lights itself." },
          { title: "What happened here", text: "[[keeperlost]]. Nobody has climbed to the gallery since." },
        ],
      },
      {
        key: "marrhouse",
        title: "Marr House",
        i18n: {
          id: {
            title: "Rumah Marr",
            props: { Danger: idDanger },
            blocks: {
              Overview: { title: "Ringkasan", text: "Rumah sempit berlapis ter di puncak desa, dengan pemandangan terbaik ke arah es — dan itu, kata [[agathe]] dulu, memang tujuannya." },
              "The window": { title: "Jendela", caption: "Bangku jendela di Rumah Marr, menghadap Teluk." },
              "What happened here": { title: "Apa yang terjadi di sini", text: "[[coldlamp]]. Bangku jendela itu masih menyisakan cekungan bekas tempat dia duduk." },
            },
          },
        },
        type: "Safe place",
        props: { Danger: "Safe", "Part of": "@ostrell" },
        blocks: [
          { title: "Overview", text: "A narrow tarred house at the top of the village with the best view of the ice, which, [[agathe]] used to say, is the point." },
          { title: "The window", media: { svg: WINDOW_SVG, caption: "The window seat at Marr House, facing the Sound." } },
          { title: "What happened here", text: "[[coldlamp]]. The window seat still has the dent where she sat." },
        ],
      },
      {
        key: "sound",
        title: "Skarrow Sound",
        i18n: {
          id: {
            title: "Teluk Skarrow",
            aliases: ["Teluk"],
            props: { Danger: idDanger },
            blocks: {
              Overview: { title: "Ringkasan", text: "Teluk sempit di bawah desa. Membeku padat menjelang Deepdark, dan bernyanyi ketika retak." },
              "What happened here": { title: "Apa yang terjadi di sini", text: "[[voices]]. Jejak kaki yang bermula di tengah-tengah es." },
            },
          },
        },
        aliases: ["the Sound"],
        type: "Haunted site",
        props: { Danger: "Deadly", "Part of": "@ostrell" },
        blocks: [
          { title: "Overview", text: "The inlet below the village. Frozen solid by Deepdark, and it sings when it cracks." },
          { title: "What happened here", text: "[[voices]]. Footprints that begin in the middle of the ice." },
        ],
      },
      {
        key: "chapel",
        title: "Chapel of the Wick",
        i18n: { id: { title: "Kapel Sumbu" } },
        type: "Safe place",
        props: { Danger: "Uneasy", "Part of": "@ostrell" },
        blocks: [
          { title: "Overview", text: "Whitewashed, windowless on the sea side, with a hundred brass lamp-hooks in the ceiling. The oil for [[longlamp]] is blessed here each First Frost." },
          { title: "What happened here", text: "Beneath the altar, a stair goes down to [[undercroft]]." },
        ],
      },
      {
        key: "undercroft",
        title: "The Undercroft",
        i18n: { id: { title: "Ruang Bawah Tanah" } },
        type: "Haunted site",
        parent: "chapel",
        props: { Danger: "Dangerous", "Part of": "@chapel" },
        blocks: [
          { title: "Overview", text: "Seven low chambers under [[chapel]], older than the village. Candles won't stay lit in the eastern rooms." },
          { title: "What happened here", text: "!secret [[ledger]] is kept in the niche behind the second tomb. Every name in it is also carved, very small, into the chamber walls." },
        ],
      },
      {
        key: "store",
        title: "The Harbour Store",
        i18n: { id: { title: "Toko Pelabuhan" } },
        type: "Safe place",
        props: { Danger: "Uneasy", "Part of": "@ostrell" },
        blocks: [
          { title: "Overview", text: "Groceries, rope, paraffin and gossip. [[jonah]]'s, since his father retired." },
          { title: "What happened here", text: "[[emptystore]]. Nobody has turned the sign to CLOSED." },
        ],
      },
      {
        key: "pier",
        title: "The Old Pier",
        i18n: { id: { title: "Dermaga Tua" } },
        type: "Haunted site",
        props: { Danger: "Uneasy", "Part of": "@ostrell" },
        blocks: [
          { title: "Overview", text: "Black timber on iron legs, half of it gone. [[hessel]]'s shed is at the far end." },
          { title: "What happened here", text: "[[nets]]." },
        ],
      },

      // ── Objects ──
      {
        key: "lantern",
        title: "Agathe's Storm Lantern",
        i18n: { id: { title: "Lentera Badai Agathe" } },
        type: "Protective",
        icon: "lamp",
        props: { Owner: "@isolde", "Found at": "@marrhouse" },
        blocks: [
          { title: "Description", text: "Brass, dented, with a red glass chimney. Burns the chapel's oil at a low, steady flame." },
          { title: "History", text: "Lit every night for fifty-one winters. Folded inside the base is a note in Agathe's hand: *If you're reading this, it's your turn. Don't answer.*" },
        ],
      },
      {
        key: "ledger",
        title: "The Tithe Ledger",
        i18n: { id: { title: "Buku Catatan Upeti" } },
        type: "Cursed",
        props: { Owner: "@mathis", "Found at": "@undercroft" },
        blocks: [
          { title: "Description", text: "A narrow book bound in grey sealskin. Thirty names, one every seventh winter, all the way back to [[firsttithe]]." },
          { title: "History", text: "!secret The last entry is Agathe Marr. The next line has already been started. It says *I—*" },
        ],
      },
      {
        key: "logbook",
        title: "The Keeper's Logbook",
        i18n: { id: { title: "Buku Log Sang Penjaga" } },
        type: "Mundane",
        props: { Owner: "@ansel", "Found at": "@hollin" },
        blocks: [
          { title: "Description", text: "Weather, oil, passing ships. Then, for forty nights: *Voice below the gallery. Polite. Asked to come in.*" },
          { title: "History", text: "[[tove]] has read it a hundred times. The last entry is in a different hand." },
        ],
      },
      {
        key: "net",
        title: "The Hair-Knotted Net",
        i18n: { id: { title: "Jala Bersimpul Rambut" } },
        type: "Cursed",
        props: { Owner: "@hessel", "Found at": "@pier" },
        blocks: [
          { title: "Description", text: "A herring net mended overnight, with knots no fisherman uses and hair that is long, pale and faintly warm." },
          { title: "History", text: "[[petra]] sent a strand to the city for analysis. The reply said the sample had been *mislaid*." },
        ],
      },

      // ── Incidents ──
      {
        key: "keeperlost",
        title: "The Keeper Walks Out",
        i18n: { id: { title: "Sang Penjaga Berjalan Keluar" } },
        type: "Disappearance",
        props: { When: "14 Deepdark, 205 AL", Where: "@hollin", Witnesses: ["@tove"] },
        blocks: [
          { title: "What happened", text: "At two in the morning [[ansel]] opened the door of [[hollin]] and walked out onto the ice in his shirtsleeves. [[tove]], aged ten, watched from the gallery." },
          { title: "What was left behind", text: "The lamp, still burning. [[logbook]], open. A single line of footprints that stopped a hundred metres out." },
        ],
      },
      {
        key: "coldlamp",
        title: "The Night Agathe's Lamp Went Out",
        i18n: { id: { title: "Malam Lampu Agathe Padam" } },
        type: "Attack",
        props: { When: "3 Lampfall, 211 AL", Where: "@marrhouse", Witnesses: ["@petra"] },
        blocks: [
          { title: "What happened", text: "Last Lampfall, the window of [[marrhouse]] went dark at 3 a.m. for the first time in fifty-one years. [[petra]] found [[agathe]] at dawn, sitting upright, smiling at the ice." },
          { title: "What was left behind", text: "A cold lamp with a full reservoir of oil. It had been put out, not burned out." },
        ],
      },
      {
        key: "voices",
        title: "Voices on the Sound",
        i18n: { id: { title: "Suara-Suara di Teluk" } },
        type: "Sighting",
        props: { When: "9 Lampfall, 212 AL", Where: "@sound", Witnesses: ["@isolde", "@tove"] },
        blocks: [
          { title: "What happened", text: "On the ninth night of Lampfall, [[isolde]] records the wind off [[sound]] for her archive. On playback, at 2:14, it says her name in her grandmother's voice." },
          { title: "What was left behind", text: "Forty minutes of tape. Isolde has not listened to the rest of it." },
        ],
      },
      {
        key: "nets",
        title: "The Mended Nets",
        i18n: { id: { title: "Jala-Jala yang Ditambal" } },
        type: "Sighting",
        props: { When: "Every autumn storm", Where: "@pier", Witnesses: ["@hessel", "@tove"] },
        blocks: [
          { title: "What happened", text: "Every net torn in the autumn storms is perfect by morning. [[tove]] once stayed up to watch, and remembers nothing after midnight." },
          { title: "What was left behind", text: "[[net]]." },
        ],
      },
      {
        key: "emptystore",
        title: "The Empty Store",
        i18n: { id: { title: "Toko yang Kosong" } },
        type: "Disappearance",
        props: { When: "1 Deepdark, 212 AL", Where: "@store", Witnesses: ["@isolde"] },
        blocks: [
          { title: "What happened", text: "First night of Deepdark. At ten past one, [[jonah]]'s lamp goes out. By morning the store is open, the kettle warm, his boots by the door." },
          { title: "What was left behind", text: "Bare footprints from the back step onto [[sound]]. They go out forty metres and stop." },
        ],
      },

      // ── Lore ──
      {
        key: "longlamp",
        title: "The Long Lamp",
        i18n: { id: { title: "Lampu Panjang" } },
        type: "Ritual",
        props: { Related: ["@chapel", "@wick", "@lantern"] },
        blocks: [
          { title: "Overview", text: "From First Frost to Last Ice, every house in [[ostrell]] keeps one lamp burning in the window that faces [[sound]]." },
          { title: "Details", text: "- Oil blessed at [[chapel]]\n- Wick trimmed at dusk and again at midnight\n- A house whose lamp goes out may not borrow a neighbour's flame that night\n- Nobody walks the ice after dark. Nobody." },
        ],
      },
      {
        key: "firsttithe",
        title: "The First Tithe",
        i18n: { id: { title: "Upeti Pertama" } },
        type: "Legend",
        props: { Related: ["@tithe", "@caller", "@ledger"] },
        blocks: [
          { title: "Overview", text: "A story told to children as a warning and to elders as a job description." },
          {
            title: "Details",
            text: "In the first winter of [[ostrell]], the Caller took one villager a night for forty nights. On the forty-first, a widow named Brenna put out her own lamp and walked onto the ice to talk to it. She came back at dawn with the terms. She was never warm again.\n\n!secret Brenna's name is the first in [[ledger]]. The second name is also Brenna's.",
          },
        ],
      },
      {
        key: "rules",
        title: "The Rules of Ostrell",
        i18n: {
          id: {
            title: "Aturan Ostrell",
            blocks: {
              Overview: { title: "Ringkasan", text: "Tujuh aturan, diketik [[agathe]] di sebuah kartu indeks dan ditempel di balik pintu lemari makanan di [[marrhouse]]." },
              Details: {
                title: "Rincian",
                text: "- Jaga lampu tetap menyala\n- Jangan pernah menjawab suara dari atas es, sekalipun itu suaraku\n- Jangan sebut nama orang-orang yang hilang setelah gelap\n- Tinggalkan kepala ikan untuk Sang Penambal Jala, lalu pergi\n- Kalau lonceng kapel berbunyi di malam hari, tetaplah di dalam\n- Jangan turun ke ruang bawah tanah sendirian\n- Kalau kamu mendengar namamu sendiri, hitung sampai empat puluh sebelum bergerak",
              },
            },
          },
        },
        type: "Document",
        props: { Related: ["@longlamp", "@caller", "@netmender"] },
        blocks: [
          { title: "Overview", text: "Seven rules, typed on an index card by [[agathe]] and taped inside the pantry door at [[marrhouse]]." },
          {
            title: "Details",
            text: "- Keep the lamp lit\n- Never answer a voice from the ice, even if it's mine\n- Don't say the names of the lost after dark\n- Leave the Netmender a fish head, then leave\n- If the chapel bell rings at night, stay in\n- Don't go down to the undercroft alone\n- If you hear your own name, count to forty before you move",
          },
        ],
      },
    ]);

    // ── Maps: the undercroft (child) and the village ───────────────────────
    await w.imageMap({
      key: "undercroftmap",
      title: "The Undercroft",
      i18n: { id: { title: "Ruang Bawah Tanah" } },
      template: "sunken-crypts",
      layers: ["Graves", "Warnings"],
      pins: [
        { at: [0.55, 0.43], label: "The stair up", i18n: { id: "Tangga naik" }, card: "chapel", icon: "arrow-up", color: "#fde68a" },
        { at: [0.54, 0.8], label: "Ledger niche", i18n: { id: "Ceruk buku catatan" }, card: "ledger", icon: "book-open", color: "#a78bfa", size: "lg" },
        { at: [0.15, 0.8], label: "Brenna's tomb", i18n: { id: "Makam Brenna" }, card: "firsttithe", icon: "cross", color: "#e5e5e5", layer: "Graves" },
        { at: [0.34, 0.59], label: "Agathe's niche", i18n: { id: "Ceruk Agathe" }, card: "agathe", icon: "flower-2", color: "#fecdd3", layer: "Graves" },
        { at: [0.11, 0.5], label: "The carved names", i18n: { id: "Nama-nama yang terpahat" }, card: "tithe", icon: "scroll-text", color: "#c4b5fd" },
        { at: [0.68, 0.8], label: "The cold room", i18n: { id: "Ruang dingin" }, icon: "snowflake", color: "#bae6fd", size: "sm", layer: "Warnings" },
      ],
      zones: [
        { points: [[0.76, 0.28], [0.9, 0.28], [0.9, 0.48], [0.76, 0.48]], label: "Candles go out here", i18n: { id: "Lilin padam di sini" }, card: "caller", color: "#6d28d9", opacity: 0.3, pattern: "hatch", layer: "Warnings" },
        { points: [[0.78, 0.54], [0.94, 0.54], [0.94, 0.64], [0.78, 0.64]], label: "Candles go out here", i18n: { id: "Lilin padam di sini" }, card: "caller", color: "#6d28d9", opacity: 0.3, pattern: "hatch", layer: "Warnings" },
      ],
      paths: [
        { points: [[0.55, 0.45], [0.63, 0.36], [0.63, 0.2], [0.5, 0.15], [0.36, 0.14]], label: "Mathis's Lampfall walk", i18n: { id: "Rute Mathis setiap Lampfall" }, card: "mathis", color: "#fbbf24", dash: "dotted" },
        { points: [[0.55, 0.45], [0.6, 0.6], [0.62, 0.8], [0.56, 0.8]], label: "To the ledger", i18n: { id: "Menuju buku catatan" }, card: "ledger", color: "#a78bfa", dash: "dashed" },
      ],
      labels: [
        { at: [0.5, 0.95], text: "THE UNDERCROFT OF THE WICK", i18n: { id: "RUANG BAWAH TANAH KAPEL SUMBU" }, size: "md", color: "#d6d3d1", font: "IM Fell English" },
        { at: [0.83, 0.25], text: "no light holds here", i18n: { id: "tak ada cahaya yang bertahan di sini" }, size: "sm", color: "#c4b5fd", font: "IM Fell English", italic: true, layer: "Warnings" },
      ],
    });

    await w.imageMap({
      key: "ostrellmap",
      title: "Ostrell & Skarrow Sound",
      i18n: { id: { title: "Ostrell & Teluk Skarrow" } },
      template: "frostmarch",
      layers: ["Lamps", "Sightings"],
      pins: [
        { at: [0.5, 0.6], label: "Ostrell", card: "ostrell", icon: "house", color: "#fbbf24", size: "lg" },
        { at: [0.555, 0.655], label: "Chapel of the Wick (go below)", i18n: { id: "Kapel Sumbu (turun ke bawah)" }, card: "chapel", icon: "church", color: "#e5e5e5", childMap: "undercroftmap" },
        { at: [0.585, 0.54], label: "Marr House", i18n: { id: "Rumah Marr" }, card: "marrhouse", icon: "lamp", color: "#fde68a", layer: "Lamps" },
        { at: [0.45, 0.665], label: "The Harbour Store", i18n: { id: "Toko Pelabuhan" }, card: "store", icon: "store", color: "#93c5fd", size: "sm" },
        { at: [0.405, 0.585], label: "The Old Pier", i18n: { id: "Dermaga Tua" }, card: "pier", icon: "fish", color: "#94a3b8", size: "sm" },
        { at: [0.3, 0.705], label: "The Hollin Light", i18n: { id: "Mercusuar Hollin" }, card: "hollin", icon: "lighthouse", color: "#fca5a5" },
        { at: [0.475, 0.405], label: "Skarrow Sound", i18n: { id: "Teluk Skarrow" }, card: "sound", icon: "snowflake", color: "#c7d2fe" },
        { at: [0.505, 0.448], label: "Voice on the tape (2:14)", i18n: { id: "Suara di rekaman (2:14)" }, card: "voices", icon: "audio-lines", color: "#a78bfa", size: "sm", layer: "Sightings" },
        { at: [0.45, 0.478], label: "Footprints stop here", i18n: { id: "Jejak kaki berhenti di sini" }, card: "emptystore", icon: "footprints", color: "#f87171", size: "sm", layer: "Sightings" },
        { at: [0.35, 0.785], label: "Where the Keeper's trail ends", i18n: { id: "Tempat jejak Sang Penjaga berakhir" }, card: "keeperlost", icon: "footprints", color: "#94a3b8", size: "sm", layer: "Sightings" },
      ],
      zones: [
        { points: [[0.44, 0.37], [0.5, 0.36], [0.52, 0.42], [0.52, 0.5], [0.47, 0.5], [0.44, 0.45]], label: "the ice", i18n: { id: "hamparan es" }, card: "sound", color: "#a5b4fc", opacity: 0.25, pattern: "dots" },
        { points: [[0.43, 0.53], [0.6, 0.5], [0.62, 0.66], [0.52, 0.7], [0.43, 0.68]], label: "Lamplight", i18n: { id: "Cahaya lampu" }, card: "longlamp", color: "#fbbf24", opacity: 0.15, layer: "Lamps" },
        { points: [[0.27, 0.68], [0.37, 0.68], [0.37, 0.735], [0.27, 0.735]], label: "Hollin Head: stay away", i18n: { id: "Tanjung Hollin: jangan mendekat" }, card: "hollin", color: "#ef4444", opacity: 0.18, pattern: "hatch" },
      ],
      paths: [
        { points: [[0.5, 0.6], [0.45, 0.665], [0.4, 0.695], [0.34, 0.705], [0.3, 0.705]], label: "The lighthouse road", i18n: { id: "Jalan ke mercusuar" }, card: "hollin", color: "#e2e8f0", dash: "dashed" },
        { points: [[0.3, 0.705], [0.32, 0.745], [0.35, 0.785]], label: "Ansel's last walk", i18n: { id: "Langkah terakhir Ansel" }, card: "ansel", color: "#94a3b8", dash: "dotted", layer: "Sightings" },
        { points: [[0.45, 0.665], [0.44, 0.56], [0.45, 0.478]], label: "Jonah's footprints", i18n: { id: "Jejak kaki Jonah" }, card: "jonah", color: "#f87171", dash: "dotted", layer: "Sightings" },
      ],
      labels: [
        { at: [0.53, 0.725], text: "OSTRELL", size: "md", color: "#1e293b", font: "IM Fell English", bold: true },
        { at: [0.2, 0.45], text: "The Grey Sea", i18n: { id: "Laut Kelabu" }, size: "lg", color: "#94a3b8", font: "IM Fell English", italic: true },
        { at: [0.3, 0.66], text: "Hollin Head", i18n: { id: "Tanjung Hollin" }, size: "sm", color: "#e2e8f0", font: "IM Fell English", italic: true },
        { at: [0.8, 0.58], text: "the high fells", i18n: { id: "perbukitan tinggi" }, size: "sm", color: "#475569", font: "IM Fell English", italic: true },
      ],
    });

    // ── Timeline on the village calendar ───────────────────────────────────
    await w.timeline({
      key: "winters",
      title: "The Winters of Ostrell",
      i18n: { id: { title: "Musim-Musim Dingin Ostrell" } },
      calendar: OSTRELL_CALENDAR,
      granularity: "year",
      lanes: ["The village", "The Marrs", "The Caller"],
      items: [
        { title: "The First Tithe", start: { year: 1, month: 9 }, color: "#a78bfa", icon: "scroll-text", cards: ["firsttithe", "tithe"], lane: "The Caller", i18n: { id: { title: "Upeti Pertama" } } },
        { type: "age", title: "The Long Lamp is kept", start: { year: 1, month: 7 }, end: { year: 212, month: 12 }, color: "#fbbf24", icon: "flame", cards: ["longlamp"], lane: "The village", i18n: { id: { title: "Lampu Panjang dijaga" } } },
        { title: "Agathe lights her first lamp", start: { year: 160, month: 7 }, color: "#fde68a", icon: "lamp", cards: ["agathe", "lantern"], lane: "The Marrs", i18n: { id: { title: "Agathe menyalakan lampu pertamanya" } } },
        { title: "Isolde answers", start: { year: 195, month: 8 }, color: "#f9a8d4", icon: "ear", cards: ["isolde", "agathe"], lane: "The Marrs", description: "Aged twelve. Agathe puts out her own lamp for three nights.", i18n: { id: { title: "Isolde menjawab", description: "Umurnya dua belas. Agathe memadamkan lampunya sendiri selama tiga malam." } } },
        { title: "The Keeper walks out", start: { year: 205, month: 9, day: 14 }, color: "#94a3b8", icon: "footprints", cards: ["keeperlost", "ansel", "hollin"], lane: "The Caller", i18n: { id: { title: "Sang Penjaga berjalan keluar" } } },
        { title: "Agathe's lamp goes out", start: { year: 211, month: 8, day: 3 }, color: "#cbd5e1", icon: "moon", cards: ["coldlamp", "agathe"], lane: "The Marrs", i18n: { id: { title: "Lampu Agathe padam" } } },
        { type: "age", title: "The Seventh Winter", start: { year: 212, month: 7 }, end: { year: 212, month: 12 }, color: "#e0e7ff", icon: "snowflake", cards: ["tithe"], lane: "The village", i18n: { id: { title: "Musim Dingin Ketujuh" } } },
        { title: "Isolde comes home", start: { year: 212, month: 7, day: 2 }, color: "#fde68a", icon: "house", cards: ["isolde", "marrhouse"], lane: "The Marrs", i18n: { id: { title: "Isolde pulang" } } },
        { title: "Voices on the Sound", start: { year: 212, month: 8, day: 9 }, color: "#a78bfa", icon: "audio-lines", cards: ["voices", "sound"], lane: "The Caller", i18n: { id: { title: "Suara-Suara di Teluk" } } },
        { title: "The Empty Store", start: { year: 212, month: 9, day: 1 }, color: "#f87171", icon: "store", cards: ["emptystore", "jonah", "store"], lane: "The Caller", i18n: { id: { title: "Toko yang Kosong" } } },
      ],
    });

    // ── Relation tree ──────────────────────────────────────────────────────
    await w.tree({
      key: "bonds",
      title: "Bound & Hunted",
      variants: ["If the lamp goes out"],
      nodes: [
        { id: "caller", card: "caller", at: [0, -340] },
        { id: "agathe", card: "agathe", at: [-640, 0], deceased: true },
        { id: "liv", name: "Liv Marr", at: [-320, 0], deceased: true },
        { id: "isolde", card: "isolde", at: [0, 0] },
        { id: "tove", card: "tove", at: [320, 0] },
        { id: "ansel", card: "ansel", at: [320, -300] },
        { id: "petra", card: "petra", at: [640, 0] },
        { id: "jonah", card: "jonah", at: [-320, 300] },
        { id: "mathis", card: "mathis", at: [320, 300] },
        { id: "wick", card: "wick", at: [640, 300] },
        { id: "hessel", card: "hessel", at: [-640, 300] },
        { id: "netmender", card: "netmender", at: [-960, 300] },
      ],
      edges: [
        { from: "agathe", to: "liv", rel: "Parent of" },
        { from: "liv", to: "isolde", rel: "Parent of" },
        { from: "ansel", to: "tove", rel: "Parent of" },
        { from: "caller", to: "ansel", rel: "Hunts" },
        { from: "caller", to: "isolde", rel: "Hunts" },
        { from: "agathe", to: "isolde", rel: "Protects", label: "Put out her own lamp" },
        { from: "isolde", to: "tove", rel: "Survived with" },
        { from: "jonah", to: "isolde", rel: "Survived with", label: "The winter they were twelve" },
        { from: "petra", to: "tove", rel: "Protects" },
        { from: "mathis", to: "wick", rel: "Bound to" },
        { from: "wick", to: "caller", rel: "Bound to", label: "Keeps the bargain" },
        { from: "hessel", to: "netmender", rel: "Bound to" },
        { from: "caller", to: "tove", rel: "Hunts", variant: "If the lamp goes out" },
        { from: "caller", to: "jonah", rel: "Hunts", label: "Took", variant: "If the lamp goes out" },
        { from: "isolde", to: "tove", rel: "Protects", variant: "If the lamp goes out" },
        { from: "mathis", to: "isolde", rel: "Hunts", label: "Writes her name in the ledger", variant: "If the lamp goes out" },
      ],
      notes: [{ at: [360, -360], text: "Every line to the Caller is a name it has heard." }],
    });

    // ── Canvas ─────────────────────────────────────────────────────────────
    await w.canvas({
      key: "board",
      title: "Winter Board",
      nodes: [
        { id: "s1", type: "section", at: [-40, -60], w: 520, h: 560, title: "First Frost · Arrival", color: "#e5e5e5" },
        { id: "s2", type: "section", at: [520, -60], w: 520, h: 560, title: "Lampfall · Names", color: "#a78bfa" },
        { id: "s3", type: "section", at: [1080, -60], w: 520, h: 560, title: "Deepdark · The seventh winter", color: "#64748b" },
        { id: "a1", type: "card", card: "marrhouse", at: [0, 0], parent: "s1" },
        { id: "a2", type: "text", at: [240, 20], text: "The lamp is filled and trimmed but unlit. Who got it ready?", color: "#fde68a", sticky: true, parent: "s1" },
        { id: "a3", type: "image", at: [250, 200], w: 200, h: 200, svg: WINDOW_SVG, parent: "s1" },
        { id: "b1", type: "card", card: "voices", at: [560, 0], parent: "s2" },
        { id: "b2", type: "card", card: "caller", at: [800, 0], parent: "s2" },
        { id: "b3", type: "text", at: [560, 320], text: "Rule two: never answer, even if it's me.", color: "#e9d5ff", sticky: true, parent: "s2" },
        { id: "c1", type: "card", card: "emptystore", at: [1120, 0], parent: "s3" },
        { id: "c2", type: "card", card: "tithe", at: [1360, 0], parent: "s3" },
        { id: "c3", type: "text", at: [1120, 320], text: "Count the lamps. Sixty in chapter one, fifty-nine by chapter three.", color: "#cbd5e1", sticky: true, parent: "s3" },
      ],
      edges: [
        { from: "a1", to: "b1", label: "the tape" },
        { from: "b1", to: "b2", style: "dashed" },
        { from: "b2", to: "c1", label: "takes", color: "#f87171" },
        { from: "c2", to: "a1", label: "Agathe volunteered", style: "dotted", color: "#fca5a5" },
      ],
    });

    // ── Soundscape (Horror ships the Soundscapes tool) ─────────────────────
    const scene = (id: string, name: string, category: string, layers: Array<[string, number]>, sort: number) => ({
      id,
      name,
      category,
      sort,
      layers: layers.map(([source, volume], i) => ({ id: `l${i}`, source, volume })),
    });
    await w.doc(
      "sounds",
      "soundscape",
      "Ostrell by Night",
      {
        scenes: {
          sc1: scene("sc1", "Lampfall in the Village", "Settlements", [["wind", 0.45], ["surf", 0.25], ["bells", 0.06], ["fire", 0.15]], 0),
          sc2: scene("sc2", "Voices on the Ice", "Dark places", [["wind", 0.7], ["dark-drone", 0.45], ["chimes", 0.12]], 1),
          sc3: scene("sc3", "The Undercroft", "Dark places", [["cave-drips", 0.6], ["dark-drone", 0.5], ["hum", 0.12]], 2),
          sc4: scene("sc4", "Hessel's Shed", "Community", [["fire", 0.5], ["surf", 0.35], ["wind", 0.3]], 3),
        },
        pads: {},
      },
      { toolSlug: "soundscapes" },
    );

    // ── Dialogue ───────────────────────────────────────────────────────────
    await w.dialogue({
      key: "icevoice",
      title: "Voices on the Ice",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "caller", at: [0, 0], line: "Isolde? Issy, love, it's cold out here. Bring the lamp down to the ice so I can see you.", choices: [{ text: "Answer her", to: "n2" }, { text: "Stay silent", to: "n3" }, { text: "Raise the lantern", to: "n4" }] },
        { id: "n2", speaker: "isolde", at: [-420, 220], line: "Granny? Granny, I'm—", choices: [{ text: "Continue", to: "n5" }] },
        { id: "n5", speaker: "caller", at: [-420, 440], line: "There you are. Now I know where you are.", choices: [] },
        { id: "n3", speaker: "caller", at: [0, 220], line: "You always were the quiet one. I'll wait. The oil won't last forever, and I have all winter.", choices: [{ text: "Count to forty", to: "n6" }, { text: "Check the oil", to: "n7" }] },
        { id: "n7", speaker: "isolde", at: [200, 440], line: "Half a reservoir. Enough until dawn, if I trim the wick.", choices: [{ text: "Continue", to: "n6" }] },
        { id: "n6", speaker: "isolde", at: [0, 660], line: "…thirty-eight, thirty-nine, forty. (The ice is silent. Down by the harbour, the lamp in the store goes out.)", choices: [] },
        { id: "n4", speaker: "isolde", at: [420, 220], line: "Whatever you are, you're not her. She'd have told me to go to bed.", choices: [{ text: "Continue", to: "n8" }] },
        { id: "n8", speaker: "caller", at: [420, 440], line: "…She did. Every night, for fifty-one years. Goodnight, Issy.", choices: [] },
      ],
    });

    // ── Notes ──────────────────────────────────────────────────────────────
    await w.note(
      "pacing",
      "Scare Pacing",
      "## Principles\n\n- Never show [[caller|the Caller]]. Voices, footprints, lamps going out, never a shape\n- Every scare needs an ordinary object: a kettle, a pair of boots, an index card\n- Daylight is not safe, only quieter\n\n## Escalation\n\n- First Frost: rules and lamps ([[rules]])\n- Lampfall: names ([[voices]])\n- Deepdark: absences ([[emptystore]])\n\n!secret The finale: [[isolde]] reads [[ledger]], finds the half-written line and understands that the name was going to be hers. She finishes it with her own hand, then walks out and lights the [[hollin]] instead.",
      {
        i18n: {
          id: {
            title: "Tempo Teror",
            text: "## Prinsip\n\n- Jangan pernah perlihatkan [[caller|Sang Pemanggil]]. Suara, jejak kaki, lampu yang padam, tapi tak pernah wujudnya\n- Setiap momen seram butuh benda sehari-hari: ketel, sepasang sepatu bot, sebuah kartu indeks\n- Siang hari tidak aman, hanya lebih sunyi\n\n## Eskalasi\n\n- First Frost: aturan dan lampu ([[rules]])\n- Lampfall: nama-nama ([[voices]])\n- Deepdark: ketiadaan ([[emptystore]])\n\n!secret Klimaks: [[isolde]] membaca [[ledger]], menemukan baris yang baru setengah tertulis, dan sadar bahwa nama itu semestinya namanya. Dia menyelesaikan baris itu dengan tangannya sendiri, lalu berjalan keluar dan menyalakan [[hollin]] sebagai gantinya.",
          },
        },
      },
    );
    await w.note("questions", "Unanswered Questions", "- Who trimmed the wick of [[lantern]] after Agathe died?\n- Why does the [[hollin]] light itself?\n- Whose hand wrote the last line of [[logbook]]?\n- What did [[hessel]] get in return for his thanks?", {
      i18n: {
        id: {
          title: "Pertanyaan yang Belum Terjawab",
          text: "- Siapa yang memangkas sumbu [[lantern]] setelah Agathe meninggal?\n- Mengapa [[hollin]] menyala dengan sendirinya?\n- Tangan siapa yang menulis baris terakhir di [[logbook]]?\n- Apa yang didapat [[hessel]] sebagai balasan atas ucapan terima kasihnya?",
        },
      },
    });

    // ── Manuscript manuscript ───────────────────────────────────────────────────
    await w.story({
      key: "novel",
      title: "Lampfall",
      subtitle: "Tales from Ostrell",
      author: "Demo Author",
      cover: { style: "hardcover", color: "#1f2937", texture: "leather" },
      chapters: [
        {
          title: "First Frost",
          text: `The bus left Isolde at the top of the only road into [[ostrell|Ostrell]] and turned round in the snow without stopping, as if the driver didn't want to be seen to have come this far.

It was four in the afternoon and already dark. Below her the village fell away to the water in steps of tarred roofs, and in every window, every single one, a lamp was burning.

She had forgotten that. Or she had remembered it as something from a picture book, the whole shore lit up like a birthday cake. It didn't look like a birthday cake. It looked like sixty houses holding their breath.

[[marrhouse|Marr House]] was the last one at the top. Its window was dark.

Inside, it smelled of cold paraffin and her grandmother's soap. [[lantern|The storm lantern]] stood on the window seat with a full reservoir and a trimmed wick, exactly as if somebody had got it ready and then decided not to light it.

Taped inside the pantry door was an index card, typed, the ribbon nearly dry. [[rules|Seven rules.]] The first said *Keep the lamp lit.*

The second said *Never answer a voice from the ice, even if it's mine.*

Isolde read it three times. Then she went looking for the matches.`,
        },
        {
          title: "Names",
          text: `She recorded everything. It was her job, and it was the only thing that made the silence of Ostrell bearable. At night she set the microphone on the sill beside the lamp and let the tape run while the ice of [[sound|the Sound]] ticked and groaned below.

On the ninth night of Lampfall she played it back over breakfast.

Wind. The long, low singing of ice settling. A dog somewhere. At two minutes past two, a crack like a rifle shot. At fourteen minutes past, wind again, and in the wind, very close to the microphone, as though someone had put their mouth to the glass:

*Issy.*

Only one person had ever called her that.

She stopped the tape. She sat very still at [[agathe|her grandmother]]'s table with her hands flat on the oilcloth. The house ticked, and the lamp, which she had not put out, burned on in the daylight like an argument nobody had won.

When [[tove|Tove Brekke]] brought the post up at ten, Isolde asked her, as casually as she could manage, what people in Ostrell did when they heard their name.

Tove put the letters down on the step.

"The sensible ones count to forty and don't go outside," she said. "My dad got to thirty-nine."`,
        },
        {
          title: "The Seventh Winter",
          publish: false,
          text: `The chapel bell rang at one in the morning on the first night of Deepdark.

Rule five: *If the chapel bell rings at night, stay in.* Isolde stayed in. She sat at the window with the lantern trimmed and watched the lamps of Ostrell burning down the hill in their neat tarred rows, the way her grandmother must have watched them for fifty-one winters.

She counted them. Sixty.

At ten past one, down by the harbour, the lamp in [[store|the Harbour Store]] went out.

She knew whose window it was. She had bought bread there that afternoon, and [[jonah|Jonah]] had laughed at her for buying three boxes of matches.

On the ice below the store, very faintly, someone began to call his name in his mother's voice.

Isolde put her hand on the latch. Then she took it away again, sat back down, and began, out loud, to count.`,
        },
      ],
      notes: [
        { title: "Never show it", text: "Voices, footprints, lamps going out. Never a shape. The reader's imagination is worse than anything we could describe." },
        { title: "Count the lamps", text: "Sixty lamps in chapter one, fifty-nine by chapter three. Keep count, and make sure the reader can too.", chapter: 2 },
      ],
    });

    // ── Start-here card ────────────────────────────────────────────────────
    await w.cards([
      {
        key: "guide",
        title: "Welcome to Ostrell",
        i18n: {
          id: {
            title: "Selamat Datang di Ostrell",
            blocks: {
              "Read this first": {
                title: "Baca ini dulu",
                text: "Contoh dunia ini menampilkan penyiapan **Horor** yang lengkap: para penyintas dengan skor *Kewarasan*, empat entitas (satu per subtipe) lengkap dengan aturan dan kelemahannya, tempat-tempat angker yang diberi peringkat *Bahaya*, insiden beserta saksinya, dan legenda yang merangkai semuanya, dimulai dari [[rules]].\n\n- Peta desa punya peta anak: klik kapel untuk turun ke [[undercroft]]\n- Linimasa berjalan di atas kalender milik desa sendiri, *Ostrell Reckoning*\n- *Ostrell by Night* adalah lanskap suara untuk Anda putar sambil membaca\n\n> Jaga lampu tetap menyala. Jangan menjawab.",
              },
              "The village": { title: "Desa" },
              "The winters": { title: "Musim-musim dingin" },
              "Bound & hunted": { title: "Terikat & diburu" },
              "Location scouting (real-world map)": { title: "Survei lokasi (peta dunia nyata)" },
              "The Hollin Light, floor by floor": { title: "Mercusuar Hollin, lantai demi lantai" },
              "Unanswered questions": { title: "Pertanyaan yang belum terjawab" },
            },
          },
        },
        type: "Lore",
        cover: "☾",
        props: { Related: ["@ostrell", "@rules", "@isolde"] },
        blocks: [
          {
            title: "Read this first",
            text: "This sample world shows a complete **Horror** setup: survivors with a *Sanity* score, four entities (one per subtype) with their rules and weaknesses, haunted places rated for *Danger*, incidents with witnesses, and the lore that holds it together, starting with [[rules]].\n\n- The village map has a child map: click the chapel to go down into [[undercroft]]\n- The timeline runs on the village's own calendar, the *Ostrell Reckoning*\n- *Ostrell by Night* is a soundscape to play while you read\n\n> Keep the lamp lit. Don't answer.",
          },
          { title: "The village", embed: "ostrellmap" },
          { title: "The winters", embed: "winters" },
          { title: "Bound & hunted", embed: "bonds" },
          { title: "Location scouting (real-world map)", embed: "scouting" },
          { title: "The Hollin Light, floor by floor", embed: "lighthouse" },
          { title: "Unanswered questions", embed: "questions" },
        ],
      },
    ]);

    // ── Real-world location scouting (Reine, Lofoten, stands in for Ostrell) ──
    await w.worldMap({
      key: "scouting",
      title: "Location Scouting: Ostrell",
      preset: "ink-wash",
      style: { coastline: 1.4, labelCase: "upper", labelSpacing: 0.12 },
      camera: { center: [13.0905, 67.9325], zoom: 14.2, pitch: 30, bearing: 0 },
      layers: ["Lamps", "Sightings"],
      pins: [
        { at: [13.0892, 67.9322], label: "Ostrell (Reine stand-in)", card: "ostrell", icon: "house", color: "#ca8a04", size: "lg" },
        { at: [13.0876, 67.9335], label: "Chapel of the Wick", card: "chapel", icon: "church", color: "#44403c" },
        { at: [13.085, 67.9345], label: "Marr House", card: "marrhouse", icon: "lamp", color: "#d97706", layer: "Lamps" },
        { at: [13.0905, 67.9313], label: "The Harbour Store", card: "store", icon: "store", color: "#1d4ed8" },
        { at: [13.0918, 67.9305], label: "The Old Pier", card: "pier", icon: "fish", color: "#475569" },
        { at: [13.1, 67.939], label: "Skarrow Sound (Reinefjorden)", card: "sound", icon: "snowflake", color: "#6366f1" },
        { at: [13.098, 67.927], label: "The Hollin Light", card: "hollin", icon: "lighthouse", color: "#b91c1c" },
        { at: [13.097, 67.9375], label: "Voices on the tape", card: "voices", icon: "audio-lines", color: "#7c3aed", size: "sm", layer: "Sightings" },
      ],
      zones: [{ points: [[13.092, 67.936], [13.108, 67.936], [13.11, 67.942], [13.094, 67.943]], label: "The ice (after Deepdark)", card: "sound", color: "#64748b", opacity: 0.25, pattern: "dots" }],
      paths: [{ points: [[13.0892, 67.9322], [13.093, 67.93], [13.098, 67.927]], label: "The lighthouse road", card: "hollin", color: "#44403c", width: 4, dash: "dashed" }],
      labels: [{ at: [13.087, 67.9362], text: "Ostrell, as scouted", size: "md", color: "#1c1917", italic: true }],
    });

    // ── The lighthouse, drawn floor by floor ───────────────────────────────
    const oct = (cx: number, cy: number, r: number) =>
      Array.from({ length: 8 }, (_, i) => {
        const a = Math.PI / 8 + (i * Math.PI) / 4;
        return [Math.round(cx + r * Math.cos(a)), Math.round(cy + r * Math.sin(a))] as [number, number];
      });
    const flat = (r: number) => Math.round(r * Math.cos(Math.PI / 8));
    await w.indoorPlan({
      key: "lighthouse",
      title: "The Hollin Light",
      theme: "night",
      // Drawn large enough to fill the default 2000 × 1400 plan canvas.
      draw: (b) => {
        const cx = 600;
        const cy = 650;
        b.floor("Ground · Oil store & cottage");
        b.poly(oct(cx, cy, 300), "Oil store", { thickness: 16 });
        b.add("stairs", cx, cy - 200, { w: 120, h: 80 });
        b.row("barrel", cx - 120, cy + 130, 4, 70, 0);
        b.add("crate", cx + 140, cy - 10);
        b.add("crate", cx + 140, cy + 70);
        b.door(cx + flat(300), cy, 90, { thickness: 16, w: 80 });
        b.room(cx + flat(300), 470, 600, 360, "Keeper's cottage", { thickness: 16 });
        b.add("fireplace", 1180, 500);
        b.add("bed", 1380, 650, { rot: 90 });
        b.add("table", 1080, 680, { w: 120, h: 70 });
        b.add("chair", 1080, 740, { rot: 180 });
        b.add("chair", 1080, 620);
        b.door(1300, 830, 180, { thickness: 16, w: 80 });
        for (const x of [1000, 1350]) b.window(x, 470, 0, { thickness: 16, w: 80 });
        b.label(cx, 1010, "salt on every sill", { color: "#fca5a5", size: "md" });

        b.floor("Watch room");
        b.poly(oct(cx, cy, 300), "Watch room", { thickness: 16 });
        b.add("stairs", cx, cy - 200, { w: 120, h: 80 });
        b.add("desk", cx, cy + 90, { w: 140, h: 70, label: "logbook" });
        b.add("chair", cx, cy + 150, { rot: 180 });
        b.add("shelf", cx - 200, cy, { rot: 90, w: 160 });
        b.add("armchair", cx + 180, cy - 90);
        for (const x of [cx - flat(300), cx + flat(300)]) b.window(x, cy, 90, { thickness: 16, w: 80 });

        b.floor("Lamp room & gallery");
        b.poly(oct(cx, cy, 420), "Gallery", { opacity: 0.25, thickness: 6 });
        b.poly(oct(cx, cy, 230), "Lamp room", { thickness: 16 });
        b.add("lamp", cx, cy, { w: 140, h: 140 });
        b.door(cx + flat(230), cy, 90, { thickness: 16, w: 80 });
        b.label(cx, 200, "the gallery rail: nobody since Ansel", { color: "#cbd5e1", size: "md" });
      },
      rooms: { "Oil store": "longlamp", "Keeper's cottage": "ansel", "Watch room": "logbook", "Lamp room": "hollin" },
      pins: [{ at: [600, 650], label: "The lamp that lights itself", card: "hollin", icon: "flame", color: "#fbbf24", floor: 2 }],
    });

    // ── Interactive story: the reader is Isolde's lodger ───────────────────
    w.interactiveStory({
      key: "seventh",
      title: "The Seventh Winter",
      subtitle: "An interactive Ostrell story",
      author: "Demo Author",
      cover: { style: "hardcover", color: "#111827", texture: "leather" },
      chapters: ["First Frost", "Deepdark"],
      variables: [
        { key: "name", name: "Your name", kind: "text", initial: "Stranger", visible: false, group: "You" },
        { key: "nerve", name: "Nerve", initial: 3, min: 0, max: 6, group: "You", description: "Added to your roll when you do something frightening." },
        { key: "oil", name: "Lamp oil", initial: 2, min: 0, max: 5, display: "bar", group: "You", description: "Nights of oil you have left." },
        { key: "isolde", name: "Isolde's trust", initial: 3, min: 0, max: 10, display: "hearts", group: "Ostrell", bind: { card: "isolde", prop: "Trust" } },
      ],
      start: "start",
      scenes: [
        {
          key: "start",
          title: "The last bus",
          text: "The bus leaves you at the top of the only road into [[ostrell|Ostrell]] and turns round in the snow without stopping. Below you, sixty windows burn with sixty lamps.\n\nAt the top house, a woman with a storm lantern opens the door before you knock. \"You'll be the lodger,\" says [[isolde|Isolde Marr]]. \"What do I call you?\"",
        },
        { key: "marr", title: "Marr House", text: "\"{{Your name}}. Right.\" She shows you a narrow room with a window onto the ice. \"House rules are on the pantry door. They're not a joke. I thought they were a joke, once.\"" },
        {
          key: "rules",
          title: "Seven rules",
          text: "[[rules|The rules]] are typed on an index card, the ribbon nearly dry. *Keep the lamp lit. Never answer a voice from the ice, even if it's mine.*\n\n!if nerve >= 4: You laugh. Then you stop, because Isolde isn't laughing.",
          onEnter: [{ reveal: "rules" }],
        },
        {
          key: "lamps",
          title: "The lamps",
          text: "\"Every house keeps one burning from First Frost to Last Ice,\" Isolde says. \"Don't ask me to explain. Just keep it lit.\"\n\nShe puts [[lantern|her grandmother's storm lantern]] in your hands, brass and dented, warm from use. \"Take Granny's. I'll use the kitchen lamp.\"",
          onEnter: [{ give: "lantern" }],
        },
        { key: "store", title: "The Harbour Store", text: "[[store|The Harbour Store]] smells of rope and paraffin. [[jonah|Jonah Vik]] rings up your matches and laughs. \"She's got you scared already. Three boxes? It's a lamp, not a lighthouse.\"" },
        { key: "warn", title: "A promise", text: "\"Keep yours lit tonight,\" you tell him. \"Please.\"\n\nJonah stops laughing. \"Always do,\" he says. \"Three times after dark. Don't tell anyone.\"\n\nYou're halfway up the hill before you realise you never bought the oil." },
        {
          key: "night",
          title: "First Frost",
          text: "Your first night in Ostrell is silent except for the ice, which ticks and sings below the window like a house settling.\n\n!if has lantern: The storm lantern burns low and steady on the sill. You find you can't take your eyes off it.\n\nYou don't hear anything. Not yet.",
          ending: { kind: "continue", title: "End of chapter one" },
        },
        {
          key: "bell",
          chapter: 1,
          title: "The chapel bell",
          text: "Deepdark. At one in the morning the chapel bell rings, once, and down by the harbour the lamp in the Harbour Store goes out.\n\n!if visited warn: He promised you. Three times after dark.\n\nOn the ice below the store, very faintly, someone begins to call Jonah's name.",
          timer: { seconds: 25, choice: "stayin" },
        },
        { key: "wait", chapter: 1, title: "Rule five", text: "*If the chapel bell rings at night, stay in.* You stay in. You trim the wick. You count the lamps down the hill, over and over: fifty-nine, fifty-nine, fifty-nine.\n\nThe calling goes on until nearly dawn." },
        { key: "together", chapter: 1, title: "Two lamps", text: "Isolde is already dressed, boots laced, the kitchen lamp in her hand. \"I was hoping you'd knock,\" she says. \"I've never had anyone to knock.\"" },
        {
          key: "ice",
          chapter: 1,
          title: "Skarrow Sound",
          text: "[[sound|The Sound]] is white and enormous and silent under the stars. Forty metres out, a line of bare footprints ends in the middle of nothing.\n\nThe voice is closer now. It isn't calling Jonah any more. It's calling {{Your name}}, in a voice you haven't heard since you were small.\n\n!if isolde >= 6: Isolde's hand closes on your sleeve. \"Don't,\" she whispers. \"It isn't them.\"",
        },
        { key: "answered", chapter: 1, title: "You answered", text: "You say *yes*. Just that. You couldn't help it; it sounded so much like home.\n\nThe ice goes quiet, the way a room goes quiet when someone has finally found what they came in for.", ending: { kind: "bad", title: "It Knows Your Name" } },
        {
          key: "saved",
          chapter: 1,
          title: "Lamplight on the ice",
          text: "You lift the storm lantern high, and the voice stops mid-word, courteous, as if interrupted at dinner.\n\nOut in the dark, somebody turns toward the light. It's Jonah, barefoot, blue-lipped and furious with himself, walking back across the ice with his eyes on your flame.\n\nBy morning his lamp is burning again, checked three times.",
          onEnter: [{ setProp: ["jonah", "Status", "Alive"] }, { setProp: ["store", "Danger", "Safe"] }],
          ending: { kind: "good", title: "Two Lamps on the Ice" },
        },
        {
          key: "dawnalone",
          chapter: 1,
          title: "Dawn",
          text: "Dawn comes grey and late. Your lamp is still burning. So are fifty-eight others.\n\nThe Harbour Store's sign still says OPEN. Nobody turns it round. You kept the rules, the rules kept you, and that is all they have ever promised anyone.",
          onEnter: [{ setProp: ["store", "Danger", "Deadly"] }],
          ending: { kind: "neutral", title: "You Kept the Rules" },
        },
        { key: "dark", chapter: 1, title: "The oil runs out", text: "At four the flame gutters blue, then smaller, then goes out. You sit in the dark with the empty lamp in your lap.\n\nSomeone taps, very gently, on the glass. \"{{Your name}},\" says a kind voice. \"Let me in. It's so cold out here.\"", ending: { kind: "bad", title: "The Lamp Goes Out" } },
      ],
      choices: [
        { from: "start", label: "Tell her your name", to: "marr", input: { var: "name", placeholder: "Your name" } },
        { from: "marr", label: "Read the rules on the pantry door", to: "rules", effects: [{ add: ["nerve", 1] }] },
        { from: "marr", label: "Ask why every window is lit", to: "lamps", effects: [{ add: ["isolde", 1] }] },
        { from: "rules", label: "Ask why every window is lit", to: "lamps", effects: [{ add: ["isolde", 1] }] },
        { from: "rules", label: "Walk down to the harbour", to: "store" },
        { from: "lamps", label: "Walk down to the harbour", to: "store" },
        { from: "store", label: "Warn Jonah to keep his lamp lit", to: "warn", effects: [{ add: ["isolde", 1] }] },
        { from: "store", label: "Buy a can of lamp oil", to: "night", effects: [{ add: ["oil", 2] }] },
        { from: "warn", label: "Go home", to: "night" },
        { from: "night", label: "Deepdark", to: "bell" },
        { key: "stayin", from: "bell", label: "Stay in (rule five)", to: "wait" },
        { from: "bell", label: "Go down to the ice alone", to: "ice", check: { var: "nerve", formula: "d20", dc: 12, fail: "answered", failEffects: [{ add: ["nerve", -1] }] } },
        { from: "bell", label: "Wake Isolde", to: "together", when: { var: "isolde", op: "gte", value: 5 }, lockedHint: "She'd have to trust you first." },
        { from: "together", label: "Go down to the ice together", to: "ice", effects: [{ add: ["nerve", 2] }, { add: ["isolde", 1] }] },
        { from: "ice", label: "Raise the storm lantern", to: "saved", when: { item: "lantern" }, lockedHint: "You'd need a light it can't wait out.", effects: [{ take: "lantern" }] },
        { from: "ice", label: "Answer the voice", to: "answered" },
        { from: "wait", label: "Dawn", to: "dawnalone", kind: "auto", when: { var: "oil", op: "gte", value: 3 } },
        { from: "wait", label: "The oil runs out", to: "dark", kind: "auto" },
      ],
    });

    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    // (The soundscape "Ostrell by Night" above already covers Soundscapes.)
    await w.installTools("all");
    await w.table({
      key: "oilledger",
      title: "Lamp Oil Ledger (Harbour Store)",
      columns: [["Household"], ["Lamp keeper", "card"], ["Oil this winter (L)", "number"], ["Lit tonight", "check"], ["Notes"]],
      rows: [
        ["Marr House", "@isolde", 14, true, "Agathe's lamp, relit by her granddaughter"],
        ["The Harbour Store", "@jonah", 22, true, "Checked three times after dark"],
        ["Brekke cottage", "@tove", 0, false, "Refuses to keep one"],
        ["The surgery", "@petra", 9, true, "For the neighbours' comfort"],
        ["Chapel of the Wick", "@mathis", 60, true, "The Long Lamp"],
        ["Hessel's shed", "@hessel", 2, false, "Says the Netmender doesn't like the light"],
      ],
    });
    await w.dictionary({
      key: "ostrellwords",
      title: "Ostrell Words",
      language: "Ostrell village speech",
      notes: "Words the village uses and the city has forgotten. Agathe wrote the important ones on the pantry door.",
      entries: [
        { word: "lampfall", pos: "noun", senses: ["the first night the lamps are lit each winter"], card: "longlamp" },
        { word: "deepdark", pos: "noun", senses: ["midwinter, when the Sound freezes solid"], card: "sound" },
        { word: "answer", pos: "verb", senses: [["to reply to a voice from the ice (forbidden)", "Whatever you do, don't answer.", ""]], card: "caller" },
        { word: "seventh", pos: "noun", senses: ["the seventh winter; the tithe year"], card: "tithe" },
        { word: "wick-kept", pos: "adjective", senses: ["blessed by the Keepers of the Wick", "(of a person) owing the Keepers a favour"], card: "wick" },
        { word: "mended", pos: "adjective", senses: ["(of a net) repaired overnight by something under the pier"], card: "netmender" },
        { word: "ice-song", pos: "noun", senses: ["the sound the Sound makes when it cracks"], card: "sound" },
        { word: "unlit", pos: "adjective", senses: ["(of a house) with its lamp out", "(of a person) taken"], card: "emptystore" },
        { word: "unlighting", pos: "noun", senses: ["the putting-out of one lamp on purpose, every seventh winter"], etym: "un- + lit + -ing", from: "unlit", card: "tithe" },
      ],
    });
    await w.embed({
      key: "nightnine",
      title: "Isolde's Recording, Night Nine",
      caption: "Wind off Skarrow Sound, recorded for the archive. Listen for the bell. Don't listen for anything else.",
      wav: { seconds: 9, seed: 214, noise: { gain: 0.55, kind: "wind" }, drone: { freq: 98, gain: 0.12 }, notes: [{ at: 2.2, freq: 196, dur: 3, gain: 0.3 }, { at: 5.9, freq: 185, dur: 3, gain: 0.25 }] },
    });
    await w.tradeNetwork({
      key: "provisions",
      title: "Winter Provisions",
      goods: [
        { id: "oil", name: "Lamp oil", icon: "flame", price: 6, color: "#fbbf24" },
        { id: "peat", name: "Peat", icon: "leaf", price: 2, color: "#92400e", seasons: [0.5, 1.5, 1, 0.2] },
        { id: "fish", name: "Salt fish", icon: "fish", price: 4, color: "#93c5fd", seasons: [1.2, 1.3, 1, 0.2] },
        { id: "candles", name: "Candles", icon: "lamp", price: 3, color: "#fef3c7" },
        { id: "rope", name: "Rope", icon: "anchor", price: 5, color: "#a8a29e" },
      ],
      markets: [
        { id: "m-store", name: "The Harbour Store", at: [420, 220], card: "store", supply: { rope: 2, candles: 3 }, demand: { oil: 2, fish: 1 } },
        { id: "m-chapel", name: "Chapel of the Wick", at: [760, 100], card: "chapel", supply: { oil: 6 }, demand: { candles: 2 } },
        { id: "m-pier", name: "The Old Pier", at: [100, 420], card: "pier", supply: { fish: 5 }, demand: { rope: 1, oil: 1 } },
        { id: "m-marr", name: "Marr House", at: [760, 420], card: "marrhouse", demand: { oil: 2, peat: 2, candles: 1 } },
        { id: "m-bog", name: "Peat cuttings above the village", at: [100, 80], card: "ostrell", supply: { peat: 6 }, demand: { oil: 1 } },
        { id: "m-hollin", name: "The Hollin Light (nobody delivers)", at: [440, 560], card: "hollin", demand: { oil: 1 } },
      ],
      routes: [
        ["m-store", "m-chapel", 1, 0.02],
        ["m-store", "m-pier", 1, 0.05],
        ["m-store", "m-marr", 1, 0.03],
        ["m-bog", "m-store", 2, 0.08],
        ["m-pier", "m-hollin", 3, 0.45, 1],
        ["m-chapel", "m-marr", 1, 0.02],
      ],
    });
    await w.conversation({
      key: "counter",
      title: "At the Harbour Store Counter",
      lines: [
        ["jonah", "Paraffin's up again. The chapel sets the price, don't look at me."],
        ["isolde", "Did you hear anything last night?"],
        ["jonah", "I heard the wind. It's a windy place. That's all it is."],
        ["petra", "He checked his lamp three times. I saw him from the surgery."],
        ["jonah", "Twice. The third time I was checking the window latch."],
        ["isolde", "It said my name, Jonah. In Gran's voice."],
        ["petra", "Then don't answer it. Whatever else you do."],
      ],
    });
    await w.chat({
      key: "hillchat",
      title: "Chat: Top of the Hill",
      skin: "messenger",
      name: "Top of the Hill 🕯️",
      members: ["isolde", "jonah", "petra", "tove"],
      pov: "isolde",
      theme: "dark",
      accent: "#fbbf24",
      messages: [
        ["day", "First night of Deepdark"],
        ["jonah", "Store's shut, lamp's lit. Checked it once already, before anyone asks", { time: "21:12" }],
        ["isolde", "Nobody asked", { time: "21:13", status: "read" }],
        ["isolde", "(how many times though)", { time: "21:13", status: "read", react: { "😂": ["jonah", "tove"] } }],
        ["jonah", "Once. Twice if you count looking at it from the stairs", { time: "21:15" }],
        ["tove", "you're all adorable. sat in the dark like a normal person. it's lovely", { time: "21:31", id: "dark" }],
        ["petra", "Tove. It's Deepdark. One lamp, one night. For me.", { time: "21:33", reply: "dark", react: { "🕯️": ["isolde", "jonah"] } }],
        ["tove", "no 🙂", { time: "21:34" }],
        ["petra", "The Sound's frozen right across. Heard it crack from the surgery. Everyone stay in tonight.", { time: "23:47" }],
        ["jonah", "it's singing by the back step. almost a tune", { time: "00:58", id: "tune" }],
        ["isolde", "Don't listen to it. Shut the back door and go upstairs", { time: "00:59", reply: "tune", status: "read" }],
        ["jonah", "it's asking if we're still open. it's so polite issy", { time: "01:04", id: "polite" }],
        ["isolde", "Rule two. Don't answer. Not even to say no", { time: "01:05", reply: "polite", status: "read" }],
        ["jonah", "lamp's guttering. hang on", { time: "01:09" }],
        ["isolde", "Jonah?", { time: "01:12", status: "delivered" }],
        ["system", "Jonah Vik changed the group photo", { time: "01:16" }],
        ["jonah", "Issy, love. It's Gran. The ice is lovely tonight. Come down and see.", { time: "01:19", deleted: true }],
        ["tove", "who changed the photo?? that's the village. taken from out on the ice", { time: "01:21" }],
        ["petra", "Nobody reply to anything from his number. And stop saying his name after dark. Count to forty. Stay in.", { time: "01:22", react: { "👍": ["tove"] } }],
        ["isolde", "just send a thumbs up. anything", { time: "01:40", status: "sent" }],
        ["day", "Morning"],
        ["isolde", "Store's open. Kettle's still warm. Your boots are by the door.", { time: "07:48", status: "sent" }],
      ],
    });
    await w.worldGraph({ key: "undergraph", title: "The Village & What Lives Under It (graph)", hideDocs: true });
    await w.clocks({
      key: "lampclocks",
      title: "Lampfall",
      clocks: [
        { name: "The seventh winter", segments: 7, filled: 6, color: "#e5e7eb", card: "tithe", note: "One lamp must go out." },
        { name: "The oil runs short", segments: 6, filled: 2, color: "#fbbf24", card: "store" },
        { name: "Isolde answers", segments: 4, filled: 1, color: "#a78bfa", card: "isolde" },
        { name: "The ice breaks", segments: 8, filled: 3, color: "#7dd3fc", card: "sound" },
      ],
    });
    w.appendBlocks("hollin", [{ title: "What the light remembers", tool: "radar-chart", data: radarData("#fde68a", [["Cold", 9], ["Voices", 8], ["Light", 6], ["Oil", 2], ["Memory", 7], ["Silence", 5]]) }]);
    w.appendBlocks("emptystore", [{ title: "Top of the Hill (group chat, that night)", embed: "hillchat" }]);
    w.toolsTour("guide", {
      notes: {
        embed: "An audio file from the world's media — play it with the lights on.",
        chat: "The hill's group chat on the night Jonah's lamp went out. Watch the read ticks.",
      },
    });

    const r = await w.finish({
      wiki: { visibility: "unlisted", layout: "default", title: "The Ostrell Archive", description: "Keep the lamp lit. Don't answer.", featured: ["caller", "isolde", "rules", "hollin"], banner: true },
    });
    return { worldId: w.worldId, ...r };
  },
};

export default def;
