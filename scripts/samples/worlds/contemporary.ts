// Sample world — Contemporary & slice of life kit: "Juniper Quay" (original content).
import { installTool } from "~/features/tools/catalog.server";
import { SampleWorld, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

const radar = (color: string, axes: Array<[string, number]>) => ({ max: 10, color, axes: axes.map(([label, value], i) => ({ id: `a${i}`, label, value })) });

/** Indonesian labels for the kit's "Relationship status" select (values stay canonical). */
const REL_STATUS_ID = { name: "Status hubungan", options: { Single: "Lajang", Partnered: "Punya pasangan", Married: "Menikah", Divorced: "Bercerai", "It's complicated": "Rumit" } };

const SIGN_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="360" viewBox="0 0 800 360">
  <rect width="800" height="360" fill="#1e3a5f"/>
  <rect x="24" y="24" width="752" height="312" rx="18" fill="none" stroke="#fde7c7" stroke-width="6"/>
  <text x="400" y="170" text-anchor="middle" font-family="Georgia, serif" font-size="88" fill="#fde7c7">Salt &amp; Crumb</text>
  <text x="400" y="240" text-anchor="middle" font-family="Georgia, serif" font-size="30" letter-spacing="8" fill="#fdba74">BAKERS · JUNIPER QUAY</text>
  <g fill="#fdba74"><circle cx="140" cy="290" r="6"/><circle cx="660" cy="290" r="6"/></g>
</svg>`;

const SLIDE_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300" viewBox="0 0 400 300">
  <rect width="400" height="300" fill="#fff7ed"/>
  <rect x="20" y="20" width="360" height="200" fill="#1e3a5f"/>
  <text x="200" y="110" text-anchor="middle" font-family="Georgia, serif" font-size="34" fill="#fde7c7">A THIRD WAY</text>
  <text x="200" y="150" text-anchor="middle" font-family="Helvetica, sans-serif" font-size="14" fill="#fdba74">a community land trust for the quay</text>
  <path d="M60 280 L200 220 L340 280" stroke="#44403c" stroke-width="6" fill="none"/>
</svg>`;

const def: SampleDef = {
  kit: "contemporary",
  name: "Juniper Quay",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "contemporary",
      name: "Juniper Quay",
      description: "A family bakery on a harbour street, a letter nobody wants to open, and the year Noor came home.",
      genres: ["Modern"],
      palette: { hue: 20, sat: 62, light: 64, dark: 16, motif: "bars", font: "Georgia, serif" },
      theme: "solstice",
      iconGlyph: "J",
    });
    await w.languages(["id"]);
    await w.vocabulary("id", { card: { one: "Kartu", many: "Kartu" }, map: { one: "Peta", many: "Peta" }, timeline: { one: "Linimasa", many: "Linimasa" } });
    // The kit ships Dialogue; the radar chart is added from the tool catalog, like a user would.
    await installTool(w.worldId, "tool_radar-chart");

    // ── People, places, groups ─────────────────────────────────────────────
    await w.cards([
      {
        key: "noor",
        title: "Noor Haddad",
        type: "Main character",
        aliases: ["Noor"],
        props: { Occupation: "Freelance graphic designer · reluctant baker", Age: 33, "Lives in": "@flat", "Relationship status": "It's complicated", Groups: ["@haddads", "@saltcrumb", "@quiz"] },
        i18n: {
          id: {
            title: "Noor Haddad",
            aliases: ["Noor"],
            props: { Occupation: { name: "Pekerjaan", value: "Desainer grafis lepas · tukang roti setengah hati" }, "Relationship status": REL_STATUS_ID },
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Tiga puluh tiga tahun, desainer lepas, dan sejak suatu pagi di bulan Maret ketika ibunya terpeleset tepung yang tumpah ([[fall]]), karyawan terbaru [[saltcrumb]]. Noor meninggalkan [[callow]] di usia delapan belas sambil bersumpah takkan pernah kembali tinggal di [[quay]]. Kini ia tidur lagi di kamar masa kecilnya di [[flat]], dengan alarm yang disetel pukul 03.40.",
              },
              Personality: {
                title: "Kepribadian",
                text: "Humornya kering dan lidahnya cepat; alergi pada hal-hal sentimental di depan orang, tapi diam-diam sentimental tak ketolongan. Hobi bikin daftar. Hobi juga menghilangkannya.\n\n- Suka: loyang pertama yang keluar dari oven, klakson feri, denting piano [[osei]] yang merambat lewat lantai papan\n- Benci: ditanya *jadi, rencanamu apa?*, dan kata *artisanal*",
              },
              "Daily life": { title: "Keseharian", text: "Menyalakan oven pukul empat bersama [[bene]]. Toko dibuka pukul tujuh. Mulai tengah hari mengerjakan pesanan klien dari ibu kota, dengan hasil seadanya, di meja pojok [[anchor]]. Tiap Selasa: kuis pub bersama [[quiz]]." },
              "Life balance": { title: "Keseimbangan hidup" },
              Backstory: { title: "Latar Belakang", text: "Enam tahun menjalankan studio desain kecil di ibu kota bersama [[imogen]]. Studio dan hubungan mereka berakhir di bulan yang sama. Bagian kedua itu belum pernah ia ceritakan kepada keluarganya." },
              "Wants & fears": {
                title: "Keinginan & Ketakutan",
                text: "**Keinginan:** jago dalam sesuatu yang bukan layar.\n\n**Ketakutan:** bahwa bertahan di sini berarti ia sudah menyerah.\n\n!secret Diam-diam ia sudah menyusun proposal tandingan untuk [[harrowgate]]: sebuah koperasi tanah warga yang memungkinkan penghuni dermaga membeli sendiri gedung-gedung mereka. Belum ia tunjukkan kepada siapa pun.",
              },
              Secrets: { title: "Rahasia", text: "Ia masih menyimpan kunci studio lama. ||Ia juga masih membayar separuh sewanya.||" },
            },
          },
        },
        blocks: [
          {
            title: "Overview",
            text: "Thirty-three, freelance designer and, since the March morning her mother slipped on spilled flour ([[fall]]), the newest employee of [[saltcrumb]]. Noor left [[callow]] at eighteen swearing she would never move back to [[quay]]. She now sleeps in her childhood bedroom in [[flat]] with an alarm set for 3:40 a.m.",
          },
          {
            title: "Personality",
            text: "Dry, quick, allergic to sentiment in public and hopelessly sentimental in private. Makes lists. Loses the lists.\n\n- Loves: the first tray out of the oven, ferry horns, [[osei]]'s piano through the floorboards\n- Hates: being asked *so what's the plan?*, the word *artisanal*",
          },
          { title: "Daily life", text: "Ovens on by four with [[bene]]. Shutters up at seven. Client work for the capital from noon, badly, at the corner table of [[anchor]]. Tuesdays: the pub quiz with [[quiz]]." },
          { title: "Life balance", tool: "radar-chart", data: radar("#fdba74", [["Work", 3], ["Family", 8], ["Love", 2], ["Health", 4], ["Friends", 7], ["Home", 6]]) },
          { title: "Backstory", text: "Ran a small design studio in the capital with [[imogen]] for six years. The studio and the relationship ended in the same month. She hasn't told her family the second part." },
          {
            title: "Wants & fears",
            text: "**Wants:** to be good at something that isn't a screen.\n\n**Fears:** that staying means she gave up.\n\n!secret She has already drafted a counter-proposal to [[harrowgate]]: a community land trust that would let the quay buy its own buildings. She hasn't shown anyone.",
          },
          { title: "Secrets", text: "She kept the key to the old studio. ||She is still paying her half of the rent on it.||", hidden: true },
        ],
      },
      {
        key: "samira",
        title: "Samira Haddad",
        type: "Family",
        aliases: ["Samira", "Mum"],
        props: { Occupation: "Owner, Salt & Crumb", Age: 59, "Lives in": "@flat", "Relationship status": "Married", Groups: ["@haddads", "@saltcrumb"] },
        i18n: {
          id: {
            title: "Samira Haddad",
            aliases: ["Samira", "Ibu"],
            props: { Occupation: { name: "Pekerjaan", value: "Pemilik Salt & Crumb" }, "Relationship status": REL_STATUS_ID },
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Sudah tiga puluh satu tahun membuka pintu [[bakery]] enam hari seminggu. Pergelangan tangannya patah pada bulan Maret ([[fall]]) dan sejak itu ia *mengawasi*, artinya berdiri di belakang [[noor]] sambil berkata *lebih lembut* kepada adonan.",
              },
              Personality: { title: "Kepribadian", text: "Hangat kepada pelanggan, tanpa ampun kepada keluarga. Yakin bahwa setiap masalah bisa sedikit membaik kalau diberi makan." },
              "Daily life": { title: "Keseharian", text: "Bangun pukul empat, entah sedang bekerja atau tidak. Menghitung uang kas dua kali. Menyaksikan feri pukul 07.15 merapat sambil menyesap kopi pertamanya." },
              Backstory: {
                title: "Latar Belakang",
                text: "Tiba di [[callow]] pada usia sembilan belas, membawa biang roti ibunya dalam stoples selai ([[starter]]) dan sekaleng resep ([[tin]]). Bertemu [[walid]] di feri yang ia nakhodai. Walid sengaja menarik ongkos kurang dari semestinya.",
              },
              "Wants & fears": {
                title: "Keinginan & Ketakutan",
                text: "**Keinginan:** toko roti ini berumur lebih panjang daripada dirinya. **Ketakutan:** tak satu pun anaknya menginginkannya.\n\n!secret Ia akan menerima [[letter|tawaran Harrowgate]] kalau Noor kembali ke ibu kota. Ia sedang menunggu ke arah mana Noor akan melompat.",
              },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Has opened the shutters of [[bakery]] six days a week for thirty-one years. Broke her wrist in March ([[fall]]) and has been *supervising* ever since, which means standing behind [[noor]] saying *softer* at the dough." },
          { title: "Personality", text: "Warm to customers, merciless to family. Believes every problem can be improved by feeding it." },
          { title: "Daily life", text: "Up at four whether she's working or not. Counts the till twice. Watches the 7:15 ferry come in with her first coffee." },
          { title: "Backstory", text: "Came to [[callow]] at nineteen with her mother's starter in a jam jar ([[starter]]) and a tin of recipes ([[tin]]). Met [[walid]] on the ferry he was piloting. He undercharged her." },
          { title: "Wants & fears", text: "**Wants:** the bakery to outlive her. **Fears:** that neither of her children wants it.\n\n!secret She will accept the [[letter|Harrowgate offer]] if Noor goes back to the capital. She is waiting to see which way Noor jumps." },
        ],
      },
      {
        key: "walid",
        title: "Walid Haddad",
        type: "Family",
        aliases: ["Walid", "Dad"],
        props: { Occupation: "Retired ferry pilot", Age: 64, "Lives in": "@flat", "Relationship status": "Married", Groups: ["@haddads", "@choir"] },
        i18n: {
          id: {
            title: "Walid Haddad",
            aliases: ["Walid", "Ayah"],
            props: { Occupation: { name: "Pekerjaan", value: "Pensiunan nakhoda feri" }, "Relationship status": REL_STATUS_ID },
            blocks: {
              Overview: { title: "Ringkasan", text: "Tiga puluh tahun menakhodai feri penyeberangan teluk. Kini menghabiskan hari-harinya di [[boatyard]], memugar [[marguerite]], perahu kecil berpapan tumpang yang lebih tua daripada pernikahannya." },
              Personality: { title: "Kepribadian", text: "Lembut dan keras kepala. Menyanyi bariton di [[choir]], dan fals kalau di kamar mandi." },
              "Daily life": { title: "Keseharian", text: "Pagi-pagi mengantar roti untuk para tetangga, siang mengamplas perahu, malam pura-pura tidak menguping telepon [[samira]]." },
              Secrets: { title: "Rahasia", text: "Setiap hari Minggu memancing bersama [[marcus]]. Tak satu pun dari mereka tahu apa pekerjaan yang lain." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Thirty years piloting the cross-bay ferry. Now spends his days at [[boatyard]] rebuilding [[marguerite]], a clinker dinghy older than his marriage." },
          { title: "Personality", text: "Gentle and stubborn. Sings baritone in the [[choir]] and flat in the shower." },
          { title: "Daily life", text: "Morning bread run for the neighbours, afternoons sanding, evenings pretending not to listen to [[samira]]'s phone calls." },
          { title: "Secrets", text: "Goes fishing every Sunday with [[marcus]]. Neither of them knows what the other does for a living.", hidden: true },
        ],
      },
      {
        key: "karim",
        title: "Karim Haddad",
        type: "Family",
        aliases: ["Karim"],
        props: { Occupation: "Night-shift nurse, Callow General", Age: 29, "Lives in": "@quay", "Relationship status": "Partnered", Groups: ["@haddads", "@quiz"] },
        i18n: {
          id: {
            title: "Karim Haddad",
            aliases: ["Karim"],
            props: { Occupation: { name: "Pekerjaan", value: "Perawat sif malam, RS Callow General" }, "Relationship status": REL_STATUS_ID },
            blocks: {
              Overview: { title: "Ringkasan", text: "Adik laki-laki [[noor]], si anak yang tak pernah pergi. Bekerja sif malam di bangsal jantung dan tidur sepanjang jam-jam tersibuk toko roti, yang ia sebut *batasan pribadi*." },
              Personality: { title: "Kepribadian", text: "Lucu, tak gampang panik, dan penerjemah resmi keluarga antara [[samira]] dan semua orang lainnya." },
              "Wants & fears": {
                title: "Keinginan & Ketakutan",
                text: "**Keinginan:** hidup yang tidak ditentukan oleh toko roti. **Ketakutan:** diminta untuk meneruskannya.\n\n!secret [[dev]] berencana melamar di konser Natal ([[proposal]]). Karim juga sudah membeli cincin. ||Mereka akan saling melamar.||",
              },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "[[noor]]'s younger brother, the one who never left. Works nights on the cardiac ward and sleeps through the bakery's busiest hours, which he calls *a boundary*." },
          { title: "Personality", text: "Funny, unflappable, the family's designated translator between [[samira]] and everyone else." },
          { title: "Wants & fears", text: "**Wants:** a life that isn't decided by the bakery. **Fears:** being asked to take it on.\n\n!secret [[dev]] is going to propose at the Christmas concert ([[proposal]]). Karim has bought a ring too. ||They are going to propose to each other.||" },
        ],
      },
      {
        key: "dev",
        title: "Dev Malhotra",
        type: "Friend",
        aliases: ["Dev"],
        props: { Occupation: "Music teacher; conductor of the Quay Choir", Age: 31, "Lives in": "@quay", "Relationship status": "Partnered", Groups: ["@choir", "@quiz"] },
        blocks: [
          { title: "Overview", text: "Teaches music at the school up the hill and conducts the [[choir]] on Thursday nights in [[hall]]. [[karim]]'s partner of four years and the only outsider [[samira]] lets into the bakery kitchen." },
          { title: "Personality", text: "Relentlessly optimistic. Believes any crowd can be made to sing in four-part harmony if you give them biscuits first." },
        ],
      },
      {
        key: "tom",
        title: "Tom Wrona",
        type: "Friend",
        aliases: ["Tom", "Tomasz"],
        props: { Occupation: "Runs Spin Cycle laundromat", Age: 34, "Lives in": "@laundromat", "Relationship status": "Divorced", Groups: ["@quiz", "@choir"] },
        i18n: {
          id: {
            title: "Tom Wrona",
            aliases: ["Tom", "Tomasz"],
            props: { Occupation: { name: "Pekerjaan", value: "Pengelola binatu Spin Cycle" }, "Relationship status": REL_STATUS_ID },
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Sahabat [[noor]] sejak mereka berumur enam tahun dan berjualan *batu ajaib* di tangga dermaga. Bercerai, ayah dari Pia yang berumur delapan tahun, pemilik [[laundromat]] di sebelah [[bakery]].",
              },
              Personality: { title: "Kepribadian", text: "Baik hati, dengan cara yang coba ia sembunyikan di balik lelucon garing. Memperbaiki mesin, juga manusia, dengan membongkarnya pelan-pelan." },
              "Daily life": { title: "Keseharian", text: "Buka pukul enam. Mengantar anak ke sekolah pukul 08.20. Sif malam melipat kemeja orang-orang asing sambil ditemani ambience." },
              "Wants & fears": {
                title: "Keinginan & Ketakutan",
                text: "!secret Sudah jatuh cinta pada Noor sejak musim panas ketika mereka berumur tujuh belas. Ia tahu waktunya sangat tidak tepat. Sudah enam belas tahun waktunya selalu tidak tepat.",
              },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "[[noor]]'s best friend since they were six and sold *magic stones* from the quay steps. Divorced, dad to eight-year-old Pia, owner of [[laundromat]] next door to [[bakery]]." },
          { title: "Personality", text: "Kind in a way he tries to hide behind bad jokes. Fixes machines, and people, by taking them apart gently." },
          { title: "Daily life", text: "Opens at six. School run at 8:20. Evening shift folding strangers' shirts with the ambience on." },
          { title: "Wants & fears", text: "!secret Has been in love with Noor since the summer they were seventeen. Knows it's terrible timing. It has been terrible timing for sixteen years." },
        ],
      },
      {
        key: "osei",
        title: "Evangeline Osei",
        type: "Friend",
        aliases: ["Mrs Osei"],
        props: { Occupation: "Retired piano teacher", Age: 82, "Lives in": "@quay", "Relationship status": "Single", Groups: ["@choir"] },
        i18n: {
          id: {
            title: "Evangeline Osei",
            aliases: ["Bu Osei"],
            props: { Occupation: { name: "Pekerjaan", value: "Pensiunan guru piano" }, "Relationship status": REL_STATUS_ID },
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Tinggal di seberang lorong dari keluarga Haddad dan sudah mengajari separuh warga [[quay]] memainkan tangga nada. Bermain piano setiap pukul enam sore; seisi deretan rumah mencocokkan jam dengan permainannya.",
              },
              Personality: { title: "Kepribadian", text: "Berwibawa, suka ingin tahu, murah hati. Punya buku catatan berisi ulang tahun semua orang dan rahasia semua orang, dan tak pernah sekali pun tertukar." },
              Backstory: { title: "Latar Belakang", text: "Pelanggan pertama [[bakery]]. Membayar dengan uang receh dan nasihat." },
              Secrets: { title: "Rahasia", text: "Pemilik hak milik atas tanah [[hall]], sudah empat puluh tahun. ||Seluruh rencana [[harrowgate]] membutuhkan gedung itu.||" },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Lives across the landing from the Haddads and has taught half of [[quay]] their scales. Plays at six every evening; the whole row sets its clocks by her." },
          { title: "Personality", text: "Formidable, nosy, generous. Keeps a ledger of everyone's birthdays and everyone's secrets and has never once mixed them up." },
          { title: "Backstory", text: "The first customer [[bakery]] ever had. Paid in coins and advice." },
          { title: "Secrets", text: "Owns the freehold of [[hall]], and has for forty years. ||The whole [[harrowgate]] scheme needs the hall.||", hidden: true },
        ],
      },
      {
        key: "imogen",
        title: "Imogen Hale",
        type: "Colleague",
        aliases: ["Imogen"],
        props: { Occupation: "Creative director, Hale Studio", Age: 36, "Lives in": "@callow", "Relationship status": "Single" },
        blocks: [
          { title: "Overview", text: "[[noor]]'s former studio partner and former girlfriend. Kept the studio's name and most of its clients. Calls every few weeks *about work*." },
          { title: "Wants & fears", text: "!secret Wants Noor back, at the studio and maybe otherwise. Has a contract that needs her in November, the same week as the [[meeting]]." },
        ],
      },
      {
        key: "bene",
        title: "Benedita Sousa",
        type: "Colleague",
        aliases: ["Bene"],
        props: { Occupation: "Apprentice baker", Age: 23, "Lives in": "@quay", "Relationship status": "Single", Groups: ["@saltcrumb"] },
        blocks: [
          { title: "Overview", text: "Four a.m. shift, headphones in, flour to the elbows. Joined [[saltcrumb]] two years ago from catering college and is quietly the best baker in the building." },
          { title: "Wants & fears", text: "**Wants:** her own name above a shop door. **Fears:** the bakery closing before she has learned everything [[samira]] knows." },
        ],
      },
      {
        key: "marcus",
        title: "Marcus Bell",
        type: "Character",
        aliases: ["Marcus"],
        props: { Occupation: "Project manager, Harrowgate Living", Age: 47, "Lives in": "@callow", "Relationship status": "Married", Groups: ["@harrowgate"] },
        blocks: [
          { title: "Overview", text: "The polite man in the good coat who hand-delivered the [[letter]]. Has bought a loaf at [[bakery]] every morning since, which [[samira]] considers espionage." },
          { title: "Personality", text: "Genuinely decent, and genuinely bad at the worst parts of his job." },
        ],
      },

      // groups
      {
        key: "haddads",
        title: "The Haddads",
        type: "Group",
        props: { Members: ["@samira", "@walid", "@noor", "@karim"], "Based at": "@flat" },
        i18n: {
          id: {
            title: "Keluarga Haddad",
            blocks: {
              Overview: { title: "Ringkasan", text: "Empat orang Haddad, satu flat, dua pendapat per kepala." },
              Dynamics: {
                title: "Dinamika",
                text: "[[samira]] yang memutuskan. [[walid]] setuju, lalu diam-diam melakukan hal lain. [[karim]] menengahi. [[noor]] membantah, kalah, lalu tiga minggu kemudian terbukti benar.",
              },
              History: { title: "Sejarah", text: "Pindah ke [[quay]] pada tahun sembilan puluhan. Wallpaper flat itu belum pernah diganti sejak saat itu." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Four Haddads, one flat, two opinions per person." },
          { title: "Dynamics", text: "[[samira]] decides. [[walid]] agrees, then quietly does something else. [[karim]] mediates. [[noor]] argues, loses, and turns out to have been right three weeks later." },
          { title: "History", text: "Came to [[quay]] in the nineties. The flat has had the same wallpaper since." },
        ],
      },
      {
        key: "saltcrumb",
        title: "Salt & Crumb",
        type: "Company",
        aliases: ["the bakery business"],
        props: { Members: ["@samira", "@noor", "@bene"], "Based at": "@bakery" },
        i18n: {
          id: {
            title: "Salt & Crumb",
            aliases: ["usaha toko roti"],
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Toko roti langganan warga sekitar, sudah berusia tiga puluh satu tahun. Terkenal dengan roti simpul kapulaga, roti gandum hitam berbiji, dan sourdough terbaik di seluruh teluk, semuanya keturunan [[starter]].",
              },
              Dynamics: { title: "Dinamika", text: "Tiga tukang roti, satu oven yang hanya dipahami [[samira]], satu stasiun ambience yang dibenci semua orang." },
              History: { title: "Sejarah", text: "Dibuka dengan pinjaman dari [[osei]] yang sejak itu tak pernah disinggung siapa pun." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Neighbourhood bakery, thirty-one years old. Known for cardamom knots, seeded rye and the best sourdough on the bay, all of it descended from [[starter]]." },
          { title: "Dynamics", text: "Three bakers, one oven only [[samira]] understands, one ambience station everybody hates." },
          { title: "History", text: "Opened with a loan from [[osei]] that nobody has mentioned since." },
        ],
      },
      {
        key: "choir",
        title: "Quay Community Choir",
        type: "Community",
        aliases: ["the choir"],
        props: { Members: ["@dev", "@walid", "@osei", "@tom"], "Based at": "@hall" },
        blocks: [
          { title: "Overview", text: "Twenty-six voices aged nine to eighty-two, Thursdays at seven in [[hall]]. Conducted by [[dev]]." },
          { title: "Dynamics", text: "The altos are feuding with the tenors over a biscuit tin. Nobody remembers why." },
          { title: "History", text: "Founded to sing at a neighbour's funeral. Never stopped." },
        ],
      },
      {
        key: "quiz",
        title: "Second Place Again",
        type: "Friend group",
        props: { Members: ["@noor", "@tom", "@karim", "@dev"], "Based at": "@anchor" },
        blocks: [
          { title: "Overview", text: "The Tuesday quiz team at [[anchor]]. The name was earned honestly over nine years." },
          { title: "Dynamics", text: "[[karim]] knows medicine, [[dev]] knows music, [[tom]] knows sport and [[noor]] knows fonts. They lose on geography every single week." },
        ],
      },
      {
        key: "harrowgate",
        title: "Harrowgate Living",
        type: "Company",
        aliases: ["Harrowgate"],
        props: { Members: ["@marcus"], "Based at": "@callow" },
        i18n: {
          id: {
            title: "Harrowgate Living",
            aliases: ["Harrowgate"],
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Pengembang di balik menara-menara kaca di seberang teluk. Menginginkan seluruh deretan dermaga, termasuk toko roti dan binatu, untuk dijadikan *hunian tepi laut*.",
              },
              Dynamics: { title: "Dinamika", text: "Surat-surat yang sopan, angka yang murah hati, sebuah tenggat." },
              History: {
                title: "Sejarah",
                text: "!secret Tawaran itu hanya berjalan kalau Harrowgate membeli setiap bangunan di deretan itu, [[hall]] termasuk. Satu penolakan saja dan seluruh rencananya runtuh, sesuatu yang disadari [[osei]] dalam kira-kira empat menit.",
              },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "The developer behind the glass towers across the bay. Wants the whole quay row, bakery and laundromat included, for *waterfront living*." },
          { title: "Dynamics", text: "Polite letters, generous numbers, a deadline." },
          { title: "History", text: "!secret The offer only works if Harrowgate buys every building on the row, [[hall]] included. One refusal and the scheme collapses, which [[osei]] worked out in about four minutes." },
        ],
      },

      // places
      {
        key: "callow",
        title: "Port Callow",
        type: "City",
        props: { Regulars: [] },
        blocks: [
          { title: "Overview", text: "A working port on a grey-green bay: cranes to the north, glass towers to the east, ferries crossing every twenty minutes." },
          { title: "Atmosphere", text: "Gulls, diesel, and rain that can't make up its mind." },
        ],
      },
      {
        key: "quay",
        title: "Juniper Quay",
        type: "Neighborhood",
        aliases: ["the quay"],
        props: { "Located in": "@callow", Regulars: ["@osei", "@tom", "@noor"] },
        i18n: {
          id: {
            title: "Juniper Quay",
            aliases: ["dermaga"],
            blocks: {
              Overview: {
                title: "Ringkasan",
                text: "Sederet toko di jalan berbatu bulat dengan flat di lantai atasnya, menghadap ke laut: [[bakery]], [[laundromat]], [[anchor]] di sudut jalan, dan [[hall]] di ujung terjauh.",
              },
              Atmosphere: { title: "Suasana", text: "Beraroma roti sampai pukul sembilan, sabun cuci sampai tengah hari, bir selepas pukul enam." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "One cobbled row of shops with flats above, facing the water: [[bakery]], [[laundromat]], [[anchor]] on the corner and [[hall]] at the far end." },
          { title: "Atmosphere", text: "Smells of bread until nine, washing powder until noon, beer after six." },
        ],
      },
      {
        key: "bakery",
        title: "Salt & Crumb Bakery",
        type: "Workplace",
        aliases: ["the bakery"],
        icon: "croissant",
        props: { "Located in": "@quay", Regulars: ["@osei", "@marcus", "@tom"] },
        i18n: {
          id: {
            title: "Toko Roti Salt & Crumb",
            aliases: ["toko roti"],
            blocks: {
              Overview: { title: "Ringkasan", text: "Muka toko berwarna biru, lonceng di atas pintu, antrean sudah mengular pukul 07.05. Dikelola oleh [[saltcrumb]]; rumah bagi [[starter]]." },
              "The sign": { title: "Papan nama", caption: "Papan nama yang dicat ulang Noor pada bulan Mei, pekerjaan desain pertama yang ia nikmati setelah bertahun-tahun." },
              Atmosphere: { title: "Suasana", text: "Hangat, riuh, dan penuh tepung. Radionya selalu menyala, dan selalu di stasiun yang salah." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Blue shopfront, a bell over the door, a queue by 7:05. Run by [[saltcrumb]]; home of [[starter]]." },
          { title: "The sign", media: { svg: SIGN_SVG, caption: "The sign Noor repainted in May, the first design job she'd enjoyed in years." } },
          { title: "Atmosphere", text: "Warm, loud and floury. The ambience is always on and always wrong." },
        ],
      },
      {
        key: "flat",
        title: "The Flat Above the Bakery",
        type: "Home",
        parent: "bakery",
        props: { "Located in": "@quay", Regulars: ["@samira", "@walid", "@noor"] },
        i18n: {
          id: {
            title: "Flat di Atas Toko Roti",
            blocks: {
              Overview: { title: "Ringkasan", text: "Tiga kamar tidur, satu kamar mandi, dan jendela dapur yang menghadap langsung ke terminal feri." },
              Atmosphere: { title: "Suasana", text: "Lantainya hangat oleh oven di bawah. Setiap pertengkaran terdengar sampai ke toko." },
            },
          },
        },
        blocks: [
          { title: "Overview", text: "Three bedrooms, one bathroom, and a kitchen window that looks straight at the ferry terminal." },
          { title: "Atmosphere", text: "The floor is warm from the ovens below. Every argument can be heard in the shop." },
        ],
      },
      {
        key: "laundromat",
        title: "Spin Cycle",
        type: "Workplace",
        icon: "washing-machine",
        props: { "Located in": "@quay", Regulars: ["@tom", "@karim"] },
        blocks: [
          { title: "Overview", text: "Twelve machines, three of which work reliably, and a noticeboard that is the quay's real newspaper. Run by [[tom]]." },
          { title: "Atmosphere", text: "Warm, humming, oddly confessional after midnight." },
        ],
      },
      {
        key: "anchor",
        title: "The Anchor",
        type: "Venue",
        props: { "Located in": "@quay", Regulars: ["@tom", "@noor", "@karim", "@dev", "@walid"] },
        blocks: [
          { title: "Overview", text: "Corner pub with a wonky dartboard, a Tuesday quiz and a landlady who remembers everyone's first drink. Venue of [[sixtieth]]." },
          { title: "Atmosphere", text: "Low ceilings, sticky tables, the best window on the bay." },
        ],
      },
      {
        key: "hall",
        title: "Quayside Hall",
        type: "Venue",
        props: { "Located in": "@quay", Regulars: ["@dev", "@osei"] },
        blocks: [
          { title: "Overview", text: "A draughty brick hall with a sprung floor, a piano [[osei]] refuses to let anyone tune, and the only room big enough for the [[meeting]]." },
          { title: "Atmosphere", text: "Radiators that clank in four-four time." },
        ],
      },
      {
        key: "boatyard",
        title: "Gull Point Boatyard",
        type: "Place",
        props: { "Located in": "@callow", Regulars: ["@walid", "@marcus"] },
        blocks: [{ title: "Overview", text: "A slipway, two sheds and a kettle. Where old boats go to be argued over, and where [[marguerite]] has been *nearly finished* for three years." }],
      },

      // events
      {
        key: "fall",
        title: "The Fall",
        type: "Turning point",
        props: { When: "3 March 2025", Where: "@bakery", Who: ["@samira", "@noor", "@karim"] },
        i18n: {
          id: {
            title: "Pagi Nahas",
            props: { When: { name: "Kapan", value: "3 Maret 2025" } },
            blocks: {
              "What happened": {
                title: "Apa yang terjadi",
                text: "Sekarung tepung yang robek, lantai basah pukul 04.10, dan pergelangan tangan [[samira]] digips selama delapan minggu. [[karim]] yang menelepon; [[noor]] sudah duduk di kereta sebelum jam makan siang.",
              },
              Consequences: { title: "Akibatnya", text: "Noor pindah kembali ke [[flat]] *untuk sementara*. Sembilan bulan kemudian ia masih di sana." },
            },
          },
        },
        blocks: [
          { title: "What happened", text: "A split sack of flour, a wet floor at 4:10 a.m., and [[samira]]'s wrist in plaster for eight weeks. [[karim]] made the call; [[noor]] was on a train by lunchtime." },
          { title: "Consequences", text: "Noor moves back into [[flat]] *temporarily*. Nine months later she is still there." },
        ],
      },
      {
        key: "fair",
        title: "Midsummer on the Quay",
        type: "Gathering",
        props: { When: "21 June 2025", Where: "@quay", Who: ["@noor", "@tom", "@dev", "@osei", "@samira"] },
        blocks: [
          { title: "What happened", text: "The street fair: bunting, a tug-of-war against the ferry crew, and the [[choir]] singing from the back of a borrowed lorry. [[noor]] runs the bakery stall and sells out by noon." },
          { title: "Consequences", text: "[[tom]] and Noor stay up clearing the street until two. Something almost happens." },
        ],
      },
      {
        key: "sixtieth",
        title: "Samira's Sixtieth",
        type: "Gathering",
        props: { When: "19 July 2025", Where: "@anchor", Who: ["@samira", "@walid", "@noor", "@karim", "@dev", "@osei"] },
        blocks: [
          { title: "What happened", text: "A surprise party that [[samira]] knew about for a month. [[walid]] made a speech. It was mostly about bread." },
          { title: "Consequences", text: "Mid-cake, Samira announces she is *thinking about the offer*. The party ends early." },
        ],
      },
      {
        key: "relaunch",
        title: "The Marguerite Goes Back in the Water",
        type: "Milestone",
        props: { When: "6 September 2025", Where: "@boatyard", Who: ["@walid", "@noor", "@marcus"] },
        blocks: [
          { title: "What happened", text: "After three years of sanding, [[marguerite]] floats. [[walid]] cries. So does [[marcus]], who has *just come to watch*." },
          { title: "Consequences", text: "[[noor]] recognises Marcus. The Sunday fishing trips become a family scandal." },
        ],
      },
      {
        key: "meeting",
        title: "The Residents' Meeting",
        type: "Turning point",
        props: { When: "30 October 2025", Where: "@hall", Who: ["@noor", "@samira", "@osei", "@tom", "@marcus"] },
        i18n: {
          id: {
            title: "Rapat Warga",
            props: { When: { name: "Kapan", value: "30 Oktober 2025" } },
            blocks: {
              "What happened": {
                title: "Apa yang terjadi",
                text: "Semua pemilik di deretan itu, satu aula yang berangin, satu pemungutan suara atas tawaran [[harrowgate]]. [[noor]] memaparkan rencananya dengan proyektor pinjaman dari sekolah tempat [[dev]] mengajar.",
              },
              Consequences: { title: "Akibatnya", text: "!secret [[osei]] adalah pemilik hak atas tanah aula itu. Satu kata *tidak* darinya mengakhiri rencana itu sebelum suara selesai dihitung." },
            },
          },
        },
        blocks: [
          { title: "What happened", text: "Every owner on the row, one draughty hall, one vote on [[harrowgate]]'s offer. [[noor]] presents her plan with a projector borrowed from [[dev]]'s school." },
          { title: "Consequences", text: "!secret [[osei]] owns the freehold of the hall. Her *no* ends the scheme before the vote is counted." },
        ],
      },
      {
        key: "proposal",
        title: "The Double Proposal",
        type: "Milestone",
        hidden: true,
        props: { When: "20 December 2025", Where: "@hall", Who: ["@karim", "@dev"] },
        i18n: {
          id: {
            title: "Lamaran Ganda",
            props: { When: { name: "Kapan", value: "20 Desember 2025" } },
            blocks: {
              "What happened": { title: "Apa yang terjadi", text: "Di konser Natal, [[dev]] menghentikan paduan suara di tengah lagu Natal untuk berlutut. Ternyata [[karim]] sudah lebih dulu berlutut." },
              Consequences: { title: "Akibatnya", text: "Kubu alto dan kubu tenor berdamai. Untuk sementara." },
            },
          },
        },
        blocks: [
          { title: "What happened", text: "At the Christmas concert [[dev]] stops the choir mid-carol to kneel. [[karim]] is already kneeling." },
          { title: "Consequences", text: "The altos and tenors make peace. Temporarily." },
        ],
      },

      // things
      {
        key: "starter",
        title: "Old Faithful",
        type: "Object",
        aliases: ["the starter"],
        icon: "wheat",
        props: { Owner: "@saltcrumb" },
        blocks: [
          { title: "Description", text: "A sourdough starter in a chipped blue crock, fed twice a day for thirty-one years at [[bakery]] and for twenty years before that in [[samira]]'s mother's kitchen." },
          { title: "Significance", text: "Every loaf the bakery sells descends from it. When [[noor]] forgets to feed it in April, the whole family behaves as if someone is in hospital." },
        ],
      },
      {
        key: "marguerite",
        title: "The Marguerite",
        type: "Object",
        icon: "sailboat",
        props: { Owner: "@walid" },
        blocks: [
          { title: "Description", text: "A fourteen-foot clinker dinghy, painted the same blue as the bakery shopfront." },
          { title: "Significance", text: "[[walid]]'s way of saying what he won't say out loud: some things are worth restoring rather than replacing." },
        ],
      },
      {
        key: "letter",
        title: "The Harrowgate Letter",
        type: "Object",
        props: { Owner: "@samira" },
        i18n: {
          id: {
            title: "Surat dari Harrowgate",
            blocks: {
              Description: { title: "Deskripsi", text: "Dua halaman di atas kertas krem yang tebal, diantar langsung oleh [[marcus]] pada 14 April. Sebuah angka yang murah hati, digarisbawahi." },
              Significance: { title: "Makna", text: "Pertanyaan yang menjadi poros sepanjang tahun: menjual, bertahan, atau mencari jalan ketiga. Lihat [[staying]]." },
            },
          },
        },
        blocks: [
          { title: "Description", text: "Two pages on thick cream paper, hand-delivered by [[marcus]] on 14 April. A generous number, underlined." },
          { title: "Significance", text: "The question the whole year turns on: sell, stay, or find a third way. See [[staying]]." },
        ],
      },
      {
        key: "tin",
        title: "The Recipe Tin",
        type: "Object",
        props: { Owner: "@samira" },
        blocks: [
          { title: "Description", text: "A dented biscuit tin of handwritten cards in three languages and four people's handwriting." },
          { title: "Significance", text: "!secret Under the cardamom knots is a note from [[osei]], dated the year the bakery opened: *Paid in full. Don't you dare pay me back.*" },
        ],
      },

      // themes
      {
        key: "staying",
        title: "Staying & Leaving",
        type: "Theme",
        props: { Related: ["@noor", "@karim", "@samira", "@letter"] },
        i18n: {
          id: {
            title: "Tinggal & Pergi",
            blocks: {
              Idea: {
                title: "Gagasan",
                text: "Semua orang sedang memutuskan apakah rumah itu tempat untuk pulang atau sesuatu yang kita bangun sendiri. [[noor]] pergi lalu pulang; [[karim]] tak pernah pergi; [[samira]] datang dari tempat lain dan menjadikan tempat ini rumahnya.",
              },
              "Where it shows up": {
                title: "Di mana tema ini muncul",
                text: "- [[letter]] memaksa pertanyaan itu diucapkan keras-keras\n- [[marguerite]]: dipugar atau diganti?\n- Telepon-telepon [[imogen]] dari ibu kota\n- [[starter]], yang hanya bisa bertahan hidup kalau ada yang tinggal untuk memberinya makan",
              },
            },
          },
        },
        blocks: [
          { title: "Idea", text: "Everyone is deciding whether home is a place you come back to or a thing you build. [[noor]] left and came back; [[karim]] never left; [[samira]] arrived from somewhere else and made this her somewhere." },
          { title: "Where it shows up", text: "- The [[letter]] forces the question out loud\n- [[marguerite]]: restore or replace?\n- [[imogen]]'s calls from the capital\n- [[starter]], which only survives if someone stays to feed it" },
        ],
      },
    ]);

    // ── Map ────────────────────────────────────────────────────────────────
    await w.imageMap({
      key: "quaymap",
      title: "Port Callow & Juniper Quay",
      i18n: { id: { title: "Peta Port Callow & Juniper Quay" } },
      template: "harbor-metro",
      layers: ["Daily life", "Development plan"],
      pins: [
        { at: [0.645, 0.4], label: "Salt & Crumb", card: "bakery", icon: "croissant", color: "#fdba74", size: "lg", i18n: { id: "Toko Roti Salt & Crumb" } },
        { at: [0.615, 0.5], label: "Spin Cycle", card: "laundromat", icon: "washing-machine", color: "#93c5fd", i18n: { id: "Binatu Spin Cycle" } },
        { at: [0.685, 0.3], label: "The Anchor", card: "anchor", icon: "beer", color: "#fcd34d", layer: "Daily life", i18n: { id: "Pub The Anchor" } },
        { at: [0.595, 0.22], label: "Quayside Hall", card: "hall", icon: "music", color: "#c4b5fd" },
        { at: [0.745, 0.53], label: "Gull Point Boatyard", card: "boatyard", icon: "sailboat", color: "#86efac", i18n: { id: "Galangan Gull Point" } },
        { at: [0.3, 0.72], label: "Harrowgate Living", card: "harrowgate", icon: "building", color: "#f87171", layer: "Development plan" },
        { at: [0.22, 0.52], label: "Callow General (Karim's ward)", icon: "hospital", color: "#fca5a5", size: "sm", layer: "Daily life", i18n: { id: "RS Callow General (bangsal Karim)" } },
        { at: [0.735, 0.19], label: "Ferry terminal", icon: "ship", color: "#e5e7eb", size: "sm", i18n: { id: "Terminal feri" } },
      ],
      zones: [
        { points: [[0.585, 0.22], [0.7, 0.2], [0.715, 0.36], [0.72, 0.52], [0.7, 0.6], [0.6, 0.6]], label: "Juniper Quay", card: "quay", color: "#fdba74", opacity: 0.16 },
        { points: [[0.61, 0.35], [0.7, 0.34], [0.705, 0.5], [0.605, 0.5]], label: "Harrowgate's proposed site", card: "harrowgate", color: "#ef4444", opacity: 0.28, pattern: "hatch", layer: "Development plan", i18n: { id: "Lahan incaran Harrowgate" } },
        { points: [[0.27, 0.3], [0.33, 0.23], [0.42, 0.24], [0.44, 0.32], [0.4, 0.42], [0.3, 0.43]], label: "Callow Common", color: "#86efac", opacity: 0.12, pattern: "dots", i18n: { id: "Taman Kota Callow" } },
      ],
      paths: [
        { points: [[0.645, 0.4], [0.69, 0.44], [0.72, 0.5], [0.745, 0.53]], label: "Walid's walk to the boatyard", card: "walid", color: "#86efac", dash: "dashed", layer: "Daily life", i18n: { id: "Rute jalan kaki Walid ke galangan" } },
        { points: [[0.615, 0.5], [0.55, 0.52], [0.4, 0.55], [0.22, 0.52]], label: "Karim's night bus", card: "karim", color: "#fca5a5", dash: "dotted", layer: "Daily life", i18n: { id: "Bus malam Karim" } },
        { points: [[0.595, 0.22], [0.685, 0.3], [0.645, 0.4], [0.615, 0.5], [0.64, 0.58]], label: "Midsummer parade route", card: "fair", color: "#fcd34d", width: 6, i18n: { id: "Rute pawai pesta musim panas" } },
      ],
      labels: [
        { at: [0.65, 0.64], text: "Juniper Quay", size: "md", color: "#fed7aa", font: "Fraunces", italic: true },
        { at: [0.88, 0.42], text: "Callow Bay", size: "lg", color: "#bae6fd", font: "Fraunces", italic: true, i18n: { id: "Teluk Callow" } },
        { at: [0.3, 0.93], text: "PORT CALLOW", size: "lg", color: "#fed7aa", font: "Space Grotesk", bold: true },
        { at: [0.35, 0.34], text: "Callow Common", size: "sm", color: "#bbf7d0", font: "Fraunces", italic: true, i18n: { id: "Taman Kota Callow" } },
      ],
    });

    // ── Timeline ───────────────────────────────────────────────────────────
    await w.timeline({
      key: "year",
      title: "Noor's Year Home",
      i18n: { id: { title: "Tahun Kepulangan Noor" } },
      granularity: "month",
      lanes: ["Family", "The Quay", "Hearts"],
      items: [
        { type: "age", title: "Noor's year home", start: { year: 2025, month: 3, day: 3 }, end: { year: 2025, month: 12, day: 31 }, color: "#fdba74", icon: "house", lane: "Family", cards: ["noor", "flat"], i18n: { id: { title: "Setahun Noor pulang ke rumah" } } },
        { title: "The Fall", start: { year: 2025, month: 3, day: 3 }, color: "#f87171", icon: "bandage", cards: ["fall", "samira", "noor"], lane: "Family", i18n: { id: { title: "Pagi Nahas" } } },
        { title: "The Harrowgate letter arrives", start: { year: 2025, month: 4, day: 14 }, color: "#fca5a5", icon: "mail", cards: ["letter", "harrowgate", "marcus"], lane: "The Quay", i18n: { id: { title: "Surat dari Harrowgate tiba" } } },
        { type: "age", title: "Consultation period", start: { year: 2025, month: 4, day: 14 }, end: { year: 2025, month: 10, day: 30 }, color: "#fecaca", icon: "hourglass", lane: "The Quay", cards: ["harrowgate"], i18n: { id: { title: "Masa konsultasi" } } },
        { title: "Midsummer on the Quay", start: { year: 2025, month: 6, day: 21 }, color: "#fcd34d", icon: "sun", cards: ["fair", "choir"], lane: "The Quay", i18n: { id: { title: "Pesta Musim Panas di Dermaga" } } },
        {
          title: "The kerb, 2 a.m.",
          start: { year: 2025, month: 6, day: 22 },
          color: "#f9a8d4",
          icon: "heart",
          cards: ["noor", "tom"],
          lane: "Hearts",
          description: "Tom asks if she's staying. She says: ask me in October.",
          i18n: { id: { title: "Di tepi trotoar, pukul 02.00", description: "Tom bertanya apakah Noor akan tinggal. Jawabnya: tanya aku lagi bulan Oktober." } },
        },
        { title: "Samira's Sixtieth", start: { year: 2025, month: 7, day: 19 }, color: "#fdba74", icon: "cake", cards: ["sixtieth"], lane: "Family", i18n: { id: { title: "Ulang Tahun ke-60 Samira" } } },
        { title: "The Marguerite floats", start: { year: 2025, month: 9, day: 6 }, color: "#86efac", icon: "sailboat", cards: ["relaunch", "marguerite", "walid"], lane: "Family", i18n: { id: { title: "Marguerite kembali mengapung" } } },
        { title: "The Residents' Meeting", start: { year: 2025, month: 10, day: 30 }, color: "#c4b5fd", icon: "vote", cards: ["meeting", "osei"], lane: "The Quay", i18n: { id: { title: "Rapat Warga" } } },
        { title: "The Double Proposal", start: { year: 2025, month: 12, day: 20 }, color: "#f472b6", icon: "gem", cards: ["proposal", "karim", "dev"], lane: "Hearts", i18n: { id: { title: "Lamaran Ganda" } } },
      ],
    });

    // ── Periods (temporal mode): Noor's life before, with and after Imogen ────
    await w.periods({
      periods: [
        { key: "young", name: "Growing up on the Quay", start: [2004], color: "#86efac" },
        { key: "hale", name: "The Hale Studio years", start: [2014], color: "#93c5fd" },
        { key: "after", name: "After Imogen", start: [2021], color: "#a1a1aa" },
        { key: "home", name: "Noor's year home", start: [2025], end: [2025], color: "#fdba74" },
      ],
    });

    // ── Relation tree ──────────────────────────────────────────────────────
    await w.tree({
      key: "family",
      title: "The Haddads & Friends",
      nodes: [
        { id: "rania", name: "Grandma Rania", at: [-200, -340], deceased: true },
        { id: "samira", card: "samira", at: [-200, -120] },
        { id: "walid", card: "walid", at: [160, -120] },
        { id: "marcus", card: "marcus", at: [520, -120] },
        { id: "osei", card: "osei", at: [-560, -120] },
        { id: "noor", card: "noor", at: [-340, 140] },
        { id: "karim", card: "karim", at: [40, 140] },
        { id: "dev", card: "dev", at: [380, 140] },
        { id: "tom", card: "tom", at: [-700, 140] },
        { id: "imogen", card: "imogen", at: [-520, 400] },
        { id: "bene", card: "bene", at: [-160, 400] },
      ],
      edges: [
        { from: "rania", to: "samira", rel: "Parent of" },
        { from: "samira", to: "walid", rel: "Married to" },
        { from: "samira", to: "noor", rel: "Parent of" },
        { from: "walid", to: "noor", rel: "Parent of" },
        { from: "samira", to: "karim", rel: "Parent of" },
        { from: "walid", to: "karim", rel: "Parent of" },
        { from: "noor", to: "karim", rel: "Sibling" },
        { from: "karim", to: "dev", rel: "Partner of", since: "after" },
        { from: "noor", to: "tom", rel: "Friend of", label: "Best friend since age six" },
        // periods: partners and colleagues at Hale, exes after
        { from: "noor", to: "imogen", rel: "Partner of", since: "hale", until: "hale" },
        { from: "noor", to: "imogen", rel: "Works with", since: "hale", until: "hale" },
        { from: "noor", to: "imogen", rel: "Ex of", since: "after" },
        { from: "osei", to: "samira", rel: "Neighbor of" },
        { from: "samira", to: "bene", rel: "Manages" },
        { from: "noor", to: "bene", rel: "Works with", since: "home" },
        { from: "samira", to: "noor", rel: "Manages", label: "Saturday job", until: "young" },
        { from: "osei", to: "noor", rel: "Neighbor of", label: "Piano lessons", until: "young" },
        { from: "walid", to: "marcus", rel: "Friend of", label: "Sunday fishing" },
      ],
      notes: [
        { at: [560, 120], text: "Walid and Marcus: every Sunday, zero shop talk. Neither knows who the other is." },
        {
          at: [560, 360],
          text: "Temporal mode: pick a period in the toolbar — Noor and Imogen go from partners to exes. The graph view has a time slider.",
          color: "#c4b5fd",
          i18n: { id: "Mode temporal: pilih periode di toolbar — Noor dan Imogen berubah dari pasangan jadi mantan. Graf punya penggeser waktu." },
        },
      ],
    });

    // Values per period: where Noor lives and works, and who is with whom.
    await w.propsOverTime("noor", {
      Occupation: { young: "Student · Saturday job at Salt & Crumb", hale: "Designer, Hale Studio", after: "Freelance graphic designer", home: "Freelance graphic designer · reluctant baker" },
      "Lives in": { young: "@flat", hale: "@callow", home: "@flat" },
      "Relationship status": { young: "Single", hale: "Partnered", after: "Single", home: "It's complicated" },
    });
    await w.propsOverTime("imogen", { "Relationship status": { hale: "Partnered", after: "Single" } });
    await w.propsOverTime("karim", { "Relationship status": { young: "Single", after: "Partnered" } });

    // ── Canvas ─────────────────────────────────────────────────────────────
    await w.canvas({
      key: "board",
      title: "Season Board",
      nodes: [
        { id: "s1", type: "section", at: [-40, -60], w: 520, h: 560, title: "Spring · Coming home", color: "#fdba74" },
        { id: "s2", type: "section", at: [520, -60], w: 520, h: 560, title: "Summer · The fair & the sixtieth", color: "#fcd34d" },
        { id: "s3", type: "section", at: [1080, -60], w: 520, h: 560, title: "Autumn · The vote", color: "#c4b5fd" },
        { id: "a1", type: "card", card: "fall", at: [0, 0], parent: "s1" },
        { id: "a2", type: "text", at: [240, 20], text: "Noor is still wearing Imogen's ring. Takes it off to knead.", color: "#fed7aa", sticky: true, parent: "s1" },
        { id: "a3", type: "text", at: [240, 180], text: "April: the letter arrives. Samira hides it in the recipe tin.", color: "#fecaca", sticky: true, parent: "s1" },
        { id: "b1", type: "card", card: "fair", at: [560, 0], parent: "s2" },
        { id: "b2", type: "card", card: "sixtieth", at: [800, 0], parent: "s2" },
        { id: "b3", type: "text", at: [560, 320], text: "Tom & Noor on the kerb. Nearly.", color: "#bbf7d0", sticky: true, parent: "s2" },
        { id: "c1", type: "card", card: "relaunch", at: [1120, 0], parent: "s3" },
        { id: "c2", type: "card", card: "meeting", at: [1360, 0], parent: "s3" },
        { id: "c3", type: "text", at: [1120, 320], text: "Mrs Osei's reveal: she owns the hall.", color: "#e9d5ff", sticky: true, parent: "s3" },
        { id: "c4", type: "image", at: [1380, 300], w: 200, h: 150, svg: SLIDE_SVG, parent: "s3" },
      ],
      edges: [
        { from: "a1", to: "b1", label: "Noor stays 'for now'" },
        { from: "b2", to: "c2", label: "Samira considers the offer", style: "dashed" },
        { from: "c1", to: "c2", label: "Marcus unmasked", color: "#f87171" },
        { from: "a3", to: "c2", style: "dotted", arrow: "both" },
      ],
    });

    // ── Dialogue ───────────────────────────────────────────────────────────
    await w.dialogue({
      key: "fouram",
      title: "Four A.M.",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "samira", at: [0, 0], line: "You're kneading it like it owes you money.", choices: [{ text: "Did you read the letter?", to: "n2" }, { text: "Knead in silence.", to: "n3" }] },
        { id: "n2", speaker: "noor", at: [-280, 200], line: "Mum. Did you read the Harrowgate letter?", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n3", speaker: "samira", at: [280, 200], line: "Your father kneads in silence. It's how I know he's hiding something. So. What are you hiding?", choices: [{ text: "Tell her about Imogen", to: "n5" }, { text: "Change the subject to the letter", to: "n4" }] },
        { id: "n5", speaker: "noor", at: [520, 400], line: "Imogen and I broke up. In January. I didn't know how to say it on the phone.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n4", speaker: "samira", at: [0, 420], line: "I read it. Twice. It's a very good number, habibti.", choices: [{ text: "Are you going to sell?", to: "n6" }, { text: "I'm not going back to the capital.", to: "n7" }] },
        { id: "n6", speaker: "samira", at: [-280, 640], line: "That depends on who is standing in my kitchen at four in the morning next year.", choices: [] },
        { id: "n7", speaker: "samira", at: [280, 640], line: "…Then you'd better learn to shape a rye loaf properly. Softer. *Softer.*", choices: [] },
      ],
    });

    // ── Notes ──────────────────────────────────────────────────────────────
    await w.note(
      "bible",
      "Series Bible",
      "## Tone\n\nWarm, funny, a little sad at the edges. Nobody is a villain, not even [[harrowgate]]; everyone is protecting something.\n\n## Rules\n\n- Every episode starts at 4 a.m. in [[bakery]]\n- Food is how this family says sorry\n- The ferry horn marks every turning point\n\n!secret Endgame: the quay becomes a community land trust, [[noor]] takes over [[saltcrumb]] with [[bene]] as partner, and Noor and [[tom]] finally have their moment on the [[marguerite]].",
      {
        i18n: {
          id: {
            title: "Pedoman Serial",
            text: "## Nada\n\nHangat, lucu, sedikit sendu di pinggirannya. Tak ada tokoh jahat, bahkan [[harrowgate]] pun tidak; semua orang sedang melindungi sesuatu.\n\n## Aturan\n\n- Setiap episode dimulai pukul 04.00 di [[bakery]]\n- Makanan adalah cara keluarga ini meminta maaf\n- Klakson feri menandai setiap titik balik\n\n!secret Akhir cerita: dermaga menjadi koperasi tanah warga, [[noor]] mengambil alih [[saltcrumb]] dengan [[bene]] sebagai mitranya, dan Noor serta [[tom]] akhirnya mendapatkan momen mereka di atas [[marguerite]].",
          },
        },
      },
    );
    await w.note(
      "ideas",
      "Scene Ideas",
      "- Power cut during the Christmas bake; the whole row brings camping stoves\n- Pia interviews [[osei]] for a school project and learns far too much\n- [[walid]] teaches [[marcus]] to gut a fish, still not knowing who he is\n- The quiz night where [[quiz]] finally wins, on a geography question",
      {
        i18n: {
          id: {
            title: "Ide Adegan",
            text: "- Listrik padam di tengah sesi memanggang kue Natal; seisi deretan datang membawa kompor kemah\n- Pia mewawancarai [[osei]] untuk tugas sekolah dan jadi tahu terlalu banyak\n- [[walid]] mengajari [[marcus]] membersihkan ikan, masih tanpa tahu siapa dia sebenarnya\n- Malam kuis ketika [[quiz]] akhirnya menang, gara-gara soal geografi",
          },
        },
      },
    );

    // ── Manuscript manuscript ───────────────────────────────────────────────────
    await w.story({
      key: "novel",
      title: "The Four A.M. Shift",
      subtitle: "A Juniper Quay story",
      author: "Demo Author",
      cover: { style: "hardcover", color: "#9a3412", texture: "linen" },
      chapters: [
        {
          title: "Flour on the Floor",
          text: `The bakery bell still rang the same note, a flat cheerful B that [[osei|Mrs Osei]] had been complaining about for thirty years.

[[noor|Noor]] stood in the doorway of [[bakery|Salt & Crumb]] at ten past four in the morning with a rucksack on one shoulder and the rest of her adult life in a storage unit two hundred miles away. The ovens were already on. Of course they were.

"You're late," said her mother, from a stool by the proving racks. Her left arm was in a sling the colour of old teeth. "Bene's been here since half three."

A young woman in headphones lifted one floury hand without looking up.

"I came as soon as Karim called. I've been on a train all night."

"Trains have seats." [[samira|Samira]] nodded at the long steel bench, at the dough waiting under its cloths like sleeping animals. "Wash your hands. Up to the elbow. And take off that ring, it'll catch."

Noor looked down. She had forgotten she was still wearing it.

She put it in her pocket and washed up to the elbow, the way she had been taught at nine years old standing on an upturned crate. She did not cry, because there wasn't time. The rye needed shaping, the ferry would be in at quarter past seven, and the queue would not wait for anybody's feelings.`,
        },
        {
          title: "Midsummer",
          text: `By eleven the bunting had given up and hung from the lamp posts like wet laundry. Nobody minded. [[quay|Juniper Quay]] was closed to traffic, the ferry crew had lost the tug-of-war for the fourth year running, and [[choir|the choir]] was singing something ambitious from the back of a borrowed lorry.

The bakery stall sold out at twelve. Noor put up a sign that said SORRY, EATEN and sat on the kerb with her shoes off.

[[tom|Tom]] sat down next to her with two paper cups of something that was mostly ice. "Pia wants to know if you're staying."

"Pia is eight."

"Pia is very direct. She gets it from her mother." He handed her a cup. "Also, I want to know."

Across the street, [[dev|Dev]] was conducting with a breadstick. Her father stood among the baritones, singing flat and beaming. Her mother watched the whole row from the bakery doorway with the look of a woman counting something.

"I don't know," Noor said, which was true. Then: "Ask me in October." That was a coward's answer, and Tom knew it, and let her have it anyway.`,
        },
        {
          title: "The Vote",
          publish: false,
          text: `[[hall|Quayside Hall]] had been built for dances. Tonight it was full of folding chairs, damp coats and forty-one people who had all, at some point, bought bread from Samira Haddad.

The borrowed projector hummed. Noor's first slide said A THIRD WAY, in the same blue as the bakery sign. Her hands were shaking, so she held the clicker with both of them.

At the back, [[marcus|Marcus Bell]] sat with his good coat folded on his knees and a paper bag of cardamom knots he had obviously bought that morning. Her father, two rows in front of him, had not turned round once.

She had rehearsed the first line forty times in the flat above the ovens. *Nobody on this row wants to sell. We just can't afford to say no.* She opened her mouth to say it.

[[osei|Mrs Osei]] raised her hand first.

"Before we begin," she said, in the voice that had taught half the quay its scales, "I think there's something about this hall that everybody ought to know."`,
        },
      ],
      notes: [
        { title: "The ring", text: "The ring in chapter one is Imogen's. It should come back when [[imogen]] calls in chapter three.", chapter: 0 },
        { title: "Samira's counting face", text: "Every time [[samira]] is 'counting something', she's deciding about the [[letter]]. Pay it off at the [[meeting]]." },
      ],
    });

    // ── Start-here card ────────────────────────────────────────────────────
    await w.cards([
      {
        key: "guide",
        title: "Welcome to Juniper Quay",
        type: "Theme",
        cover: "☼",
        props: { Related: ["@noor", "@quay", "@saltcrumb"] },
        i18n: {
          id: {
            title: "Selamat Datang di Juniper Quay",
            blocks: {
              "Start here": {
                title: "Mulai di sini",
                text: "Dunia contoh ini menampilkan penyiapan **Kontemporer & slice of life** yang lengkap: keluarga Haddad dan para tetangga mereka di [[quay]], toko roti [[saltcrumb]], setahun penuh titik balik dari [[fall]] hingga [[meeting]], serta pertanyaan tentang [[staying]].\n\n- Para tokoh dibagi ke dalam subtipe *Main character*, *Family*, *Friend*, dan *Colleague*\n- Kelompok, tempat, peristiwa, benda, dan tema saling terhubung melalui propertinya\n- Carilah rahasia GM: rahasia itu disembunyikan dari wiki yang diterbitkan",
              },
              "The neighbourhood": { title: "Lingkungan sekitar" },
              "The year so far": { title: "Setahun sejauh ini" },
              "Who's who": { title: "Siapa saja mereka" },
              "Season board": { title: "Papan musim" },
              "Location scouting (real-world map)": { title: "Survei lokasi (peta dunia nyata)" },
              "Salt & Crumb floor plan": { title: "Denah Salt & Crumb" },
              "Series bible": { title: "Pedoman serial" },
            },
          },
        },
        blocks: [
          {
            title: "Start here",
            text: "This sample world shows a complete **Contemporary & slice of life** setup: the Haddad family and their neighbours on [[quay]], the bakery [[saltcrumb]], a year of turning points from [[fall]] to [[meeting]], and the question of [[staying]].\n\n- People are split into *Main character*, *Family*, *Friend* and *Colleague*\n- Groups, places, events, objects and themes link to each other through their properties\n- Look for GM secrets: they're hidden from the published wiki",
          },
          { title: "The neighbourhood", embed: "quaymap" },
          { title: "The year so far", embed: "year" },
          { title: "Who's who", embed: "family" },
          { title: "Season board", embed: "board" },
          { title: "Location scouting (real-world map)", embed: "scouting" },
          { title: "Salt & Crumb floor plan", embed: "shop" },
          { title: "Series bible", embed: "bible", hideTitle: true },
        ],
      },
    ]);

    // ── Real-world location scouting (Porto's Ribeira stands in for the quay) ──
    await w.worldMap({
      key: "scouting",
      title: "Location Scouting: Juniper Quay",
      preset: "atlas",
      style: { buildings3d: true, labelScale: 1.1 },
      camera: { center: [-8.6132, 41.14], zoom: 15.6, pitch: 45, bearing: -20 },
      layers: ["Everyday", "Development plan"],
      pins: [
        { at: [-8.6128, 41.1406], label: "Salt & Crumb (stand-in)", card: "bakery", icon: "croissant", color: "#ea580c", size: "lg" },
        { at: [-8.6121, 41.1407], label: "Spin Cycle", card: "laundromat", icon: "washing-machine", color: "#2563eb", layer: "Everyday" },
        { at: [-8.6143, 41.1404], label: "The Anchor", card: "anchor", icon: "beer", color: "#ca8a04", layer: "Everyday" },
        { at: [-8.6158, 41.141], label: "Quayside Hall", card: "hall", icon: "music", color: "#7c3aed" },
        { at: [-8.617, 41.1382], label: "Gull Point Boatyard", card: "boatyard", icon: "sailboat", color: "#16a34a" },
        { at: [-8.606, 41.1372], label: "Harrowgate's towers", card: "harrowgate", icon: "building", color: "#dc2626", layer: "Development plan" },
        { at: [-8.6198, 41.1468], label: "Callow General (Karim's ward)", card: "karim", icon: "hospital", color: "#e11d48", size: "sm", layer: "Everyday" },
      ],
      zones: [
        { points: [[-8.6165, 41.1405], [-8.611, 41.1402], [-8.6108, 41.1411], [-8.6163, 41.1414]], label: "Juniper Quay", card: "quay", color: "#ea580c", opacity: 0.2, layer: "Everyday" },
        { points: [[-8.614, 41.1403], [-8.6118, 41.1402], [-8.6117, 41.1409], [-8.6139, 41.141]], label: "Harrowgate's proposed site", card: "harrowgate", color: "#dc2626", opacity: 0.3, pattern: "hatch", layer: "Development plan" },
      ],
      paths: [
        { points: [[-8.6128, 41.1406], [-8.6098, 41.1402], [-8.6093, 41.1392], [-8.61, 41.138], [-8.617, 41.1382]], label: "Walid's walk to the boatyard", card: "walid", color: "#16a34a", width: 5, dash: "dashed", layer: "Everyday" },
        { points: [[-8.6135, 41.1401], [-8.615, 41.1385]], label: "The 7:15 ferry", card: "callow", color: "#0284c7", width: 4, dash: "dotted" },
      ],
      labels: [
        { at: [-8.6135, 41.1428], text: "Juniper Quay, as scouted", size: "md", color: "#7c2d12", italic: true },
        { at: [-8.6125, 41.1391], text: "Callow Bay (the river)", size: "sm", color: "#075985", italic: true },
      ],
    });

    // ── The bakery and the flat above it ──────────────────────────────────
    await w.indoorPlan({
      key: "shop",
      title: "Salt & Crumb and the Flat Above",
      templates: ["cafe", "apartment"],
      renameFloors: ["Ground floor · Salt & Crumb", "First floor · The flat"],
      rooms: { "Café": "bakery", Storage: "starter", Bedroom: "noor", "Living room": "haddads", Study: "letter" },
    });

    // ── Interactive story: the reader is the new Saturday help ─────────────
    w.interactiveStory({
      key: "earlyshift",
      title: "The Early Shift",
      subtitle: "An interactive Juniper Quay story",
      author: "Demo Author",
      cover: { style: "paperback", color: "#c2410c", texture: "linen" },
      chapters: ["Four in the Morning", "The Meeting"],
      variables: [
        { key: "name", name: "Your name", kind: "text", initial: "New starter", visible: false, group: "You" },
        { key: "hands", name: "Baker's hands", initial: 2, min: 0, max: 5, group: "You", description: "Added to your roll when you work the dough or fix things." },
        { key: "nerve", name: "Nerve", initial: 2, min: 0, max: 5, group: "You", description: "Added to your roll when you speak up." },
        { key: "samira", name: "Samira's trust", initial: 3, min: 0, max: 10, display: "hearts", group: "The quay", bind: { card: "samira", prop: "Trust" } },
        { key: "support", name: "Support on the row", initial: 2, min: 0, max: 10, display: "bar", group: "The quay", description: "How many neighbours will vote to keep the quay." },
      ],
      start: "start",
      scenes: [
        {
          key: "start",
          title: "Ten past four",
          text: "The bell over the door of [[bakery|Salt & Crumb]] rings a flat, cheerful note. It is ten past four in the morning and every light on [[quay|Juniper Quay]] is off except this one.\n\n[[samira|Samira Haddad]] looks up from a stool by the proving racks, her left arm in a sling. \"You're the new Saturday help. Name?\"",
        },
        {
          key: "apron",
          title: "Up to the elbow",
          text: "\"{{Your name}},\" Samira repeats, as if tasting it. \"Wash up to the elbow. Take off your rings.\"\n\nOn the steel bench the dough sleeps under cloths. [[bene|Bene]] nods at you without taking her headphones out. By the till, half hidden under a flour sack, is a cream envelope with HARROWGATE printed on the flap.\n\n!if hands >= 3: Your hands already know what to do. Samira notices and says nothing, which from her is a compliment.",
        },
        { key: "rye", title: "Softer", text: "You fold, turn, fold. Bene reaches over once and presses your wrist lower. The loaves go into the oven looking like loaves.\n\n\"Softer,\" says Samira, which Bene tells you later is the highest praise available." },
        { key: "flat", title: "Pancake rye", text: "The rye comes out of the oven the shape of a doormat. Bene laughs so hard she has to sit down.\n\n\"We'll sell them as flatbread,\" Samira says. \"Two for one. Nobody tells [[noor|Noor]].\"" },
        {
          key: "starter",
          title: "Old Faithful",
          text: "[[starter|Old Faithful]] lives in a chipped blue crock and smells of apples and vinegar. You feed it flour and warm water while Samira watches like a surgeon.\n\n\"Good. Now fetch me the cardamom card.\" She hands you a dented biscuit tin, [[tin|the recipe tin]]. \"Third from the back. Don't read anything else.\"\n\n!if samira >= 5: \"My mother fed that crock on a boat,\" she adds quietly. \"Forty years before you were born.\"",
          onEnter: [{ give: "tin" }],
        },
        {
          key: "letter",
          title: "The number",
          text: "You shouldn't. You do. [[letter|The Harrowgate letter]] offers a great deal of money for the building, underlined twice, and a deadline: the residents' meeting on the thirtieth.\n\nWhen you look up, Samira is watching you from the doorway.",
          onEnter: [{ reveal: "letter" }],
        },
        {
          key: "shutters",
          title: "Seven o'clock",
          text: "At seven the shutters go up and the queue comes in with the cold: [[osei|Mrs Osei]] first, as always, then a polite man in a good coat, [[marcus|Marcus]], who buys one loaf and looks at the ceiling as if he's measuring it.\n\n!if has tin: Under the cardamom card in the recipe tin you found a folded note in old blue ink. You haven't read it properly yet. You haven't put it back either.\n\n\"Same time Saturday,\" says Samira. \"And on the thirtieth, you come to the meeting.\"",
          ending: { kind: "continue", title: "End of chapter one" },
        },
        {
          key: "hall",
          chapter: 1,
          title: "Quayside Hall",
          text: "[[hall|Quayside Hall]] is full of folding chairs, damp coats and forty-one people who have all bought bread from Samira. [[noor|Noor]] stands by a borrowed projector that is making a noise like a kettle.\n\nAt the back, [[marcus|Marcus Bell]] sits with his coat on his knees. Mrs Osei sits in the front row holding her handbag like a verdict.",
        },
        {
          key: "slides",
          chapter: 1,
          title: "A third way",
          text: "You thump the projector exactly where your dad used to thump the telly, and it works. Noor's first slide lights up the wall in bakery blue: A THIRD WAY.\n\nShe talks for ten minutes about a community land trust. People lean forward. [[tom|Tom]] starts the applause, which helps.",
          onEnter: [{ add: ["support", 2] }],
        },
        { key: "dark", chapter: 1, title: "Lights out", text: "The projector gives a small bang and the whole hall goes dark. Somebody laughs. Somebody else says *typical*.\n\n!if nerve >= 3: In the dark it's easier, somehow. You can feel the words lining up." },
        { key: "freeze", chapter: 1, title: "Nothing comes out", text: "You stand. Forty-one faces turn. The sentence you rehearsed at four this morning is gone, completely, as if you left it in the oven.\n\nYou sit back down. Samira pats your knee without looking at you." },
        {
          key: "note",
          chapter: 1,
          title: "Paid in full",
          text: "You hold up the folded note from the recipe tin and read it aloud: *Paid in full. Don't you dare pay me back.* It's signed E. Osei and dated the year the bakery opened.\n\nMrs Osei stands, very slowly. \"While we're sharing,\" she says, \"I own the freehold of this hall. I have for forty years. And I'm not selling it to anyone.\"\n\nMarcus Bell closes his eyes.",
          onEnter: [{ setProp: ["hall", "Freehold held by", "osei"] }, { add: ["support", 4] }],
        },
        { key: "vote", chapter: 1, title: "The show of hands", text: "The chair asks for a show of hands.\n\n!if samira >= 6: Samira raises hers first, sling and all, and looks straight at Noor while she does it.\n\n!if support >= 6: Hands go up all over the hall, like bread rising." },
        {
          key: "coop",
          chapter: 1,
          title: "A third way",
          text: "The row votes to stay and buy itself. It will take years, a lot of cake sales and at least one argument about the choir's biscuit tin.\n\nOn Saturday at ten past four the bell rings its flat, cheerful note, and Samira hands you an apron with your name stitched on it: {{Your name}}.",
          onEnter: [{ setProp: ["saltcrumb", "Future", "Community land trust"] }, { setProp: ["meeting", "Outcome", "The row voted to stay"] }],
          ending: { kind: "good", title: "A Third Way" },
        },
        {
          key: "compromise",
          chapter: 1,
          title: "Sold, with conditions",
          text: "The row sells, but Samira bargains like a woman who has haggled in markets on three continents. The bakery keeps its shopfront on a thirty-year lease, rent fixed at the price of a loaf.\n\nIt isn't a win. It isn't a loss. It's Tuesday, and there's rye to shape.",
          onEnter: [{ setProp: ["saltcrumb", "Future", "Leased back from Harrowgate"] }, { setProp: ["meeting", "Outcome", "Sold, with a lease for the bakery"] }],
          ending: { kind: "neutral", title: "Sold, With Conditions" },
        },
        {
          key: "lastloaf",
          chapter: 1,
          title: "The last loaf",
          text: "The vote goes Harrowgate's way by three hands. Nobody shouts. That's the worst part.\n\nIn March you help Samira carry [[starter|Old Faithful]] up to the flat in its blue crock, and it sits on her kitchen windowsill, still bubbling, waiting for somewhere to go.",
          onEnter: [{ setProp: ["saltcrumb", "Future", "Sold to Harrowgate"] }, { setProp: ["meeting", "Outcome", "The row voted to sell"] }],
          ending: { kind: "bad", title: "The Last Loaf" },
        },
      ],
      choices: [
        { from: "start", label: "Tell her your name", to: "apron", input: { var: "name", placeholder: "Your name" } },
        { from: "apron", label: "Shape the rye with Bene", to: "rye", check: { var: "hands", formula: "d20", dc: 10, fail: "flat", failEffects: [{ add: ["samira", -1] }] }, effects: [{ add: ["samira", 1] }, { add: ["hands", 1] }] },
        { from: "apron", label: "Feed the starter", to: "starter", effects: [{ add: ["samira", 1] }] },
        { from: "apron", label: "Read the envelope by the till", to: "letter", effects: [{ add: ["nerve", 1] }] },
        { from: "rye", label: "Open the shutters", to: "shutters" },
        { from: "flat", label: "Open the shutters anyway", to: "shutters" },
        { from: "starter", label: "Open the shutters", to: "shutters" },
        { from: "letter", label: "Ask her about it straight out", to: "starter", effects: [{ add: ["samira", 2] }, { add: ["nerve", 1] }] },
        { from: "letter", label: "Put it back and say nothing", to: "shutters", effects: [{ add: ["samira", -1] }] },
        { from: "shutters", label: "The night of the meeting", to: "hall" },
        { from: "hall", label: "Help Noor with the projector", to: "slides", check: { var: "hands", formula: "2d6", dc: 8, fail: "dark" } },
        { from: "hall", label: "Read out the note from the recipe tin", to: "note", when: { item: "tin" }, lockedHint: "You'd need the recipe tin, and whatever is hidden in it.", effects: [{ take: "tin" }, { add: ["samira", 2] }] },
        { from: "hall", label: "Stay at the back and watch", to: "vote" },
        { from: "dark", label: "Speak up in the dark", to: "vote", check: { var: "nerve", formula: "d20", dc: 11, fail: "freeze", failEffects: [{ add: ["nerve", -1] }] }, effects: [{ add: ["support", 3] }] },
        { from: "dark", label: "Wait for the lights", to: "vote" },
        { from: "freeze", label: "Sit through the rest", to: "vote", kind: "auto" },
        { from: "slides", label: "Call the vote", to: "vote" },
        { from: "note", label: "Call the vote", to: "vote" },
        { from: "vote", label: "The row stays", to: "coop", kind: "auto", when: { var: "support", op: "gte", value: 6 } },
        { from: "vote", label: "Samira bargains", to: "compromise", kind: "auto", when: { var: "samira", op: "gte", value: 5 } },
        { from: "vote", label: "The row sells", to: "lastloaf", kind: "auto" },
      ],
    });

    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    await w.installTools("all");
    await w.table({
      key: "pricelist",
      title: "Salt & Crumb Price List",
      columns: [["Item"], ["Price (£)", "number"], ["Kind", "select", ["Bread", "Pastry", "Cake", "Drink"]], ["Baked by", "card"], ["Contains nuts", "check"], ["Usually gone by"]],
      rows: [
        ["Seeded rye", 4.2, "Bread", "@samira", false, "11:00"],
        ["Old Faithful sourdough", 5.5, "Bread", "@bene", false, "10:30"],
        ["Cardamom knot", 2.8, "Pastry", "@samira", true, "9:15"],
        ["Pancake rye (Noor's)", 3.9, "Bread", "@noor", false, "Rarely sells out"],
        ["Lemon drizzle slice", 2.5, "Cake", "@bene", false, "14:00"],
        ["Ferryman's coffee", 1.8, "Drink", "@noor", false, "Never"],
      ],
    });
    await w.dictionary({
      key: "kitchentalk",
      title: "Kitchen & Quay Talk",
      language: "Salt & Crumb kitchen talk",
      notes: "Words you pick up after a week on the four a.m. shift — and a few the whole quay uses.",
      entries: [
        { word: "levain", ipa: "/lə.vɛ̃/", pos: "noun", senses: ["the living starter a bread is raised with"], card: "starter" },
        { word: "Old Faithful", pos: "phrase", senses: ["the bakery's thirty-one-year-old starter", "anything that has outlived its owner's patience"], card: "starter" },
        { word: "proof", pos: "verb", senses: [["to let shaped dough rise before baking", "Leave it to proof till the ferry horn.", ""]] },
        { word: "overproofed", pos: "adjective", senses: ["risen too long and collapsed", "(of a person) out far too late"], etym: "over- + proof", from: "proof" },
        { word: "crumb", pos: "noun", senses: ["the inside texture of a loaf", "a regular who comes in mostly for gossip"] },
        { word: "softer", pos: "interjection", senses: [["Samira's one-word note on everybody's dough", "Softer. Softer. Good.", ""]], card: "samira" },
        { word: "second place", pos: "noun", senses: ["the Anchor quiz team's permanent position"], card: "quiz" },
        { word: "harrowgated", pos: "adjective", senses: ["priced out of your own street"], etym: "after Harrowgate Living", card: "harrowgate" },
        { word: "shutters-up", pos: "noun", senses: ["opening time: six a.m., six days a week"], card: "bakery" },
      ],
    });
    await w.embed({
      key: "meetingflyer",
      title: "Residents' Meeting Flyer (PDF)",
      caption: "The flyer Tom printed at the library and taped to every machine in Spin Cycle.",
      pdf: {
        title: "Residents' Meeting — Juniper Quay",
        subtitle: "Quayside Hall · Thursday, 7 p.m. · tea and seeded rye from Salt & Crumb",
        stamp: "ALL WELCOME",
        body: [
          "## Why we're meeting",
          "Harrowgate Living has written to every business on the quay with an offer to buy the whole row, from the laundromat to the boatyard. Some of us want to sell. Some of us don't. All of us should decide together.",
          "## On the agenda",
          "- What the letter actually says (copies at the door)",
          "- What a residents' co-op could look like",
          "- Rents, repairs, and who really owns the slipway",
          "- A vote on answering Harrowgate as one street",
          "## Bring",
          "- Your questions",
          "- Your neighbours",
          "- A cake tin, if you want it back",
          "Organised by the Quay Community Choir and friends. Childcare in the side room — Pia is in charge.",
        ],
        footer: "Juniper Quay residents",
      },
    });
    await w.soundscape({
      key: "quaysounds",
      title: "Quay Life",
      scenes: [
        { name: "The Bakery at 4 a.m.", category: "Settlements", layers: [["hum", 0.3], ["fire", 0.35], ["rain", 0.15]] },
        { name: "Saturday on the Quay", category: "Settlements", layers: [["crowd", 0.5], ["surf", 0.3], ["birds", 0.3], ["bells", 0.08]] },
        { name: "Quiz Night at the Anchor", category: "Community", layers: [["crowd", 0.7], ["fire", 0.2]] },
        { name: "Gull Point Boatyard", category: "Nature", layers: [["surf", 0.6], ["wind", 0.4], ["birds", 0.2]] },
      ],
      pads: [["Shop bell", "bell"], ["Till", "coins"], ["Knock", "knock"], ["Splash", "splash"], ["Creak", "creak"], ["Sparkle", "sparkle"]],
    });
    await w.tradeNetwork({
      key: "breadrun",
      title: "The Morning Bread Run",
      goods: [
        { id: "flour", name: "Flour", icon: "wheat", price: 2, color: "#fde68a" },
        { id: "butter", name: "Butter", icon: "milk", price: 4, color: "#fef9c3" },
        { id: "bread", name: "Bread", icon: "croissant", price: 3.5, color: "#d97706" },
        { id: "coffee", name: "Coffee", icon: "coffee", price: 6, color: "#a16207" },
        { id: "fish", name: "Fish", icon: "fish", price: 7, color: "#7dd3fc", seasons: [1.2, 1.4, 1, 0.5] },
      ],
      markets: [
        { id: "m-callow", name: "Port Callow wholesale", at: [60, 120], card: "callow", supply: { flour: 10, butter: 5, coffee: 4 }, demand: { fish: 2 } },
        { id: "m-bakery", name: "Salt & Crumb", at: [380, 240], card: "bakery", supply: { bread: 12 }, demand: { flour: 6, butter: 3, coffee: 1 } },
        { id: "m-anchor", name: "The Anchor", at: [720, 100], card: "anchor", demand: { bread: 3, fish: 2, coffee: 1 } },
        { id: "m-spin", name: "Spin Cycle", at: [720, 380], card: "laundromat", demand: { coffee: 2, bread: 1 } },
        { id: "m-hall", name: "Quayside Hall", at: [420, 520], card: "hall", demand: { bread: 2, coffee: 1 } },
        { id: "m-boatyard", name: "Gull Point Boatyard", at: [80, 460], card: "boatyard", supply: { fish: 4 }, demand: { bread: 1, coffee: 1 } },
      ],
      routes: [
        ["m-callow", "m-bakery", 1, 0.01, 10],
        ["m-bakery", "m-anchor", 1, 0.01],
        ["m-bakery", "m-spin", 1, 0],
        ["m-bakery", "m-hall", 1, 0.02],
        ["m-boatyard", "m-anchor", 2, 0.05],
        ["m-boatyard", "m-bakery", 1, 0.02],
        ["m-callow", "m-boatyard", 2, 0.08],
      ],
    });
    await w.conversation({
      key: "shutters",
      title: "Opening the Shutters",
      lines: [
        ["bene", "Ovens at half two. Rye's in. Knots are shaped."],
        ["samira", "Did you feed him?"],
        ["bene", "Old Faithful has had his breakfast, yes."],
        ["noor", "Morning. Why is the ambience on that station?"],
        ["samira", "Because nobody likes it. It keeps everyone awake out of spite."],
        ["noor", "The man in the good coat is outside again."],
        ["samira", "Sell him the burnt one."],
      ],
    });
    await w.worldGraph({ key: "quaygraph", title: "Who's Who on the Quay (graph)", hideDocs: true });
    await w.clocks({
      key: "pressures",
      title: "This Year on the Quay",
      clocks: [
        { name: "Harrowgate's offer expires", segments: 6, filled: 4, color: "#f87171", card: "letter" },
        { name: "The Marguerite is seaworthy", segments: 8, filled: 7, color: "#7dd3fc", card: "marguerite", note: "Walid says one more coat of varnish. He's said that since May." },
        { name: "Samira's sixtieth, secretly planned", segments: 4, filled: 2, color: "#fdba74", card: "sixtieth" },
        { name: "The street votes as one", segments: 6, filled: 3, color: "#86efac", card: "meeting" },
      ],
    });
    await w.chat({
      key: "quayfeed",
      title: "Chat: Salt & Crumb on Snapshore",
      skin: "feed",
      name: "Snapshore",
      members: [
        { card: "noor", handle: "@saltandcrumb.quay" },
        { card: "tom", handle: "@spincycle.tom" },
        { card: "karim", handle: "@karim.on.nights" },
        { card: "dev", handle: "@mr.malhotra.sings" },
        { card: "osei", handle: "@e.osei.piano" },
        { card: "samira", handle: "@samira.h" },
        { card: "bene", handle: "@bene.bakes" },
        { card: "marcus", handle: "@marcus.bell" },
      ],
      pov: "noor",
      theme: "light",
      accent: "#ea580c",
      messages: [
        ["noor", "new sign, same bread. repainted the old one by hand over three very cold evenings. mum supervised. mum said \"softer\" to the paintbrush.", { id: "sign", time: "12 May", image: SIGN_SVG, likes: 214, likedBy: ["tom", "karim", "bene", "marcus"] }],
        ["tom", "the ampersand is doing a lot of heavy lifting and i respect it", { parent: "sign", time: "12 May", likes: 12 }],
        ["osei", "The old sign was painted in 1994 by a gentleman who charged us in bread. This one is better. Do not tell him.", { parent: "sign", time: "12 May", likes: 31, likedBy: ["noor"] }],
        ["samira", "It is crooked on the left. Also why is the Harrowgate man liking this.", { id: "crooked", parent: "sign", time: "12 May", likes: 8 }],
        ["noor", "it's not crooked mum, the building is crooked. and he's allowed to like things", { parent: "sign", reply: "crooked", time: "12 May", likes: 40, likedBy: ["karim", "tom"] }],
        ["bene", "she did the lettering at 1am while i was shaping the rye. certified legend", { parent: "sign", time: "13 May", likes: 19 }],
        ["noor", "midsummer on the quay ☀️ sold out by noon, the choir sang off the back of a borrowed lorry, the ferry crew won the tug-of-war (again). thank you, all of you. we're closed tomorrow so we can sleep.", { id: "midsummer", time: "22 June", likes: 356, likedBy: ["samira", "dev", "osei"] }],
        ["dev", "the altos would like it on record that they were louder than the tenors", { parent: "midsummer", time: "22 June", likes: 22 }],
        ["karim", "who was still clearing the street at 2am 👀", { id: "twoam", parent: "midsummer", time: "22 June", likes: 48, likedBy: ["dev"] }],
        ["noor", "civic duty", { parent: "midsummer", reply: "twoam", time: "22 June", likes: 30 }],
        ["tom", "very civic. extremely civic.", { parent: "midsummer", reply: "twoam", time: "22 June", likes: 51, likedBy: ["karim", "dev"] }],
        ["osei", "I saw it all from my window. I see everything from my window.", { parent: "midsummer", time: "22 June", likes: 77 }],
      ],
    });
    w.appendBlocks("bakery", [{ title: "On the feed", embed: "quayfeed", i18n: { id: { title: "Di media sosial" } } }]);
    w.appendBlocks("samira", [{ title: "What the bakery runs on", tool: "radar-chart", data: radarData("#fdba74", [["Flour", 8], ["Sleep", 2], ["Gossip", 9], ["Profit", 3], ["Pride", 10], ["Patience", 4]]) }]);
    w.toolsTour("guide", {
      notes: {
        chat: "Salt & Crumb's social feed, run by Noor, with the whole quay in the comments.",
        embed: "A PDF handout from the world's media.",
      },
    });

    const r = await w.finish({
      wiki: { visibility: "unlisted", layout: "default", title: "Juniper Quay", description: "Bread, ferries, and the year Noor came home.", featured: ["noor", "saltcrumb", "quay", "letter"], banner: true },
    });
    return { worldId: w.worldId, ...r };
  },
};

export default def;
