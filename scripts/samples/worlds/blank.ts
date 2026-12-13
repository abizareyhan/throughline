// Sample world — Blank slate kit: "Summers at Aldermere" (original content).
// The blank kit has only Character / Place / Topic and four relationship types. This world shows how far
// that goes: events, objects and traditions are all Topics, and a few fields are added in World settings → Types.
import { eq } from "drizzle-orm";
import { installTool } from "~/features/tools/catalog.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import type { PropertyDef } from "~/lib/types";
import { SampleWorld, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

const radar = (color: string, axes: Array<[string, number]>) => ({ max: 10, color, axes: axes.map(([label, value], i) => ({ id: `a${i}`, label, value })) });

const HOUSE_SKETCH = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <rect width="800" height="450" fill="#f5ecd9"/>
  <path d="M0 330 Q200 310 400 325 T800 320 V450 H0Z" fill="#9cb8c9" opacity=".7"/>
  <g fill="none" stroke="#5b4636" stroke-width="3" stroke-linecap="round">
    <path d="M220 300 V200 L330 140 L440 200 V300 Z"/>
    <path d="M440 300 V220 H600 V300"/>
    <path d="M430 210 L520 175 L610 220"/>
    <rect x="260" y="230" width="40" height="40"/><rect x="360" y="230" width="40" height="40"/><rect x="480" y="245" width="36" height="30"/>
    <path d="M600 300 H700 M640 300 V330 M680 300 V330"/>
    <path d="M150 300 L140 180 M150 300 L175 190 M120 300 L100 210"/>
  </g>
  <text x="400" y="410" text-anchor="middle" font-family="Georgia, serif" font-style="italic" font-size="24" fill="#5b4636">The Larches from the jetty. O.R., 1953</text>
</svg>`;

const LAKE_WASH = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="220" viewBox="0 0 320 220">
  <rect width="320" height="220" fill="#f5ecd9"/>
  <path d="M0 120 Q80 100 160 118 T320 112 V220 H0Z" fill="#7fa3b8" opacity=".6"/>
  <path d="M0 90 Q70 60 130 85 T260 70 L320 80 V120 Q240 110 160 118 T0 120Z" fill="#6b8f5e" opacity=".55"/>
  <ellipse cx="220" cy="150" rx="26" ry="8" fill="#5b4636" opacity=".5"/>
  <path d="M212 150 V128 M222 150 V124 M230 150 V130" stroke="#3f5a36" stroke-width="3"/>
  <rect x="40" y="160" width="30" height="4" fill="#5b4636"/><path d="M48 160 V145 H62 V160" fill="none" stroke="#5b4636" stroke-width="2"/>
</svg>`;

// Bahasa Indonesia labels for the fields added below (every card carries all fields of its type).
const ID_GENERATION = { name: "Generasi", options: { First: "Pertama", Second: "Kedua", Third: "Ketiga" } };
const idPerson = (years?: string) => ({ Years: years ? { name: "Tahun", value: years } : { name: "Tahun" }, Generation: ID_GENERATION, "Favourite spot": { name: "Tempat favorit" } });
const idPlace = (moods: string[]) => ({ "Part of": { name: "Bagian dari" }, Moods: { name: "Suasana", value: moods } });
const idTopic = (when?: string) => ({ When: when ? { name: "Kapan", value: when } : { name: "Kapan" }, Related: { name: "Terkait" } });

const def: SampleDef = {
  kit: "blank",
  name: "Summers at Aldermere",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "blank",
      name: "Summers at Aldermere",
      description: "A family, a lake house and three summers: the notebook for a quiet novel, built from a blank slate.",
      palette: { hue: 30, sat: 34, light: 68, dark: 28, motif: "petals", font: "Georgia, serif" },
      theme: "deepwood",
      iconGlyph: "A",
    });
    await w.languages(["id"]);
    await w.vocabulary("id", { card: { one: "Kartu", many: "Kartu" }, map: { one: "Peta", many: "Peta" }, timeline: { one: "Linimasa", many: "Linimasa" } });
    await installTool(w.worldId, "tool_dialogue");
    await installTool(w.worldId, "tool_radar-chart");

    // A blank slate has no fields at all. Add a few, like a user would in World settings → Types.
    const types = await db.select().from(schema.cardTypes).where(eq(schema.cardTypes.worldId, w.worldId));
    const typeId = (name: string) => types.find((t) => t.name === name)!.id;
    const place = typeId("Place");
    const fields: Record<string, PropertyDef[]> = {
      Character: [
        { id: newId(), name: "Years", kind: "text", icon: "calendar" },
        { id: newId(), name: "Generation", kind: "select", icon: "git-branch", options: ["First", "Second", "Third"] },
        { id: newId(), name: "Favourite spot", kind: "card", icon: "map-pin", targetTypeIds: [place] },
      ],
      Place: [
        { id: newId(), name: "Part of", kind: "card", icon: "map", targetTypeIds: [place] },
        { id: newId(), name: "Moods", kind: "tags", icon: "sparkles" },
      ],
      Topic: [
        { id: newId(), name: "When", kind: "text", icon: "clock" },
        { id: newId(), name: "Related", kind: "cards", icon: "link", targetTypeIds: [] },
      ],
    };
    for (const [name, properties] of Object.entries(fields)) await db.update(schema.cardTypes).set({ properties }).where(eq(schema.cardTypes.id, typeId(name)));
    // The builder caches types at creation; refresh it so the new fields can be filled in.
    await (w as unknown as { reload(): Promise<void> }).reload();

    await w.cards([
      // ── People ──
      {
        key: "clem",
        title: "Clementine Rook",
        i18n: {
          id: {
            title: "Clementine Rook",
            aliases: ["Clem"],
            props: idPerson("lahir 1976"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Sebelas tahun pada musim panas 1987, kini empat puluh sembilan. Dialah yang pertama berenang ke [[heron]], dialah yang menulis buku harian, dan, yang mengejutkan semua orang termasuk dirinya sendiri, dialah yang mewarisi [[larches]] dari [[otto]] ([[will]])." },
              "Then & now": { title: "Dulu & kini", text: "Umur sebelas: wajah penuh bintik, tak kenal takut, dan geram setengah mati karena jadi yang paling bungsu. Umur empat puluh sembilan: produser ambience di kota yang sudah dua puluh tahun tak pernah berenang di perairan terbuka, dan kini pulang untuk satu musim panas guna memutuskan apakah rumah itu akan dijual." },
              Secrets: { title: "Rahasia", text: "Dia membaca surat wasiat itu sebelum orang lain. ||Dia tahu kenapa Otto mewariskan rumah itu kepadanya, dan alasannya bukan karena dia cucu kesayangan.||" },
            },
          },
        },
        aliases: ["Clem"],
        type: "Character",
        props: { Years: "b. 1976", Generation: "Third", "Favourite spot": "@heron" },
        blocks: [
          { title: "Overview", text: "Eleven in the summer of 1987, forty-nine now. The one who swam to [[heron]] first, the one who kept the diaries, and, to everyone's surprise including hers, the one [[otto]] left [[larches]] to ([[will]])." },
          { title: "Then & now", text: "At eleven: freckled, fearless, furious at being the youngest. At forty-nine: a ambience producer in the city who hasn't swum in open water for twenty years and has come back for one summer to decide whether to sell the house." },
          { title: "Secrets", text: "She read the will before anyone else did. ||She knows why Otto left the house to her, and it isn't because she was the favourite.||", hidden: true },
        ],
      },
      {
        key: "otto",
        title: "Ottoline Rook",
        i18n: {
          id: {
            title: "Ottoline Rook",
            aliases: ["Nenek Otto", "Otto"],
            props: idPerson(),
            blocks: {
              Overview: { title: "Ringkasan", text: "Pelukis, perenang, dan galaknya bukan main. Membeli [[larches]] pada 1952 dengan uang dari pameran pertamanya, lalu menghabiskan setiap musim panas sesudahnya melukis [[aldermere]] dalam segala cuaca yang pernah singgah di sana ([[paintings]])." },
              "What she taught": { title: "Yang dia ajarkan", text: "Cara mengapung saat kamu tak sanggup lagi. Cara membaca danau ([[weather]]). Bahwa aturan ([[rules]]) ada supaya kamu tahu aturan mana yang sedang kamu langgar." },
              Secrets: { title: "Rahasia", text: "!secret Lukisan-lukisan itu sebenarnya tak pernah tentang danau. Di setiap lukisan ada kursi kosong yang sama di ujung dermaga, tempat suaminya biasa duduk sebelum tenggelam pada 1958." },
            },
          },
        },
        aliases: ["Granny Otto", "Otto"],
        type: "Character",
        icon: "palette",
        props: { Years: "1921–1999", Generation: "First", "Favourite spot": "@saddleback" },
        blocks: [
          { title: "Overview", text: "Painter, swimmer, terror. Bought [[larches]] in 1952 with the money from her first exhibition and spent every summer after that painting [[aldermere]] in every kind of weather it had ([[paintings]])." },
          { title: "What she taught", text: "How to float when you can't go on. How to read the lake ([[weather]]). That the rules ([[rules]]) are there so you know which one you're breaking." },
          { title: "Secrets", text: "!secret The paintings were never really of the lake. Every one of them has the same empty chair at the edge of the jetty, where her husband used to sit before he drowned in 1958." },
        ],
      },
      {
        key: "frances",
        title: "Frances Rook",
        i18n: {
          id: {
            title: "Frances Rook",
            aliases: ["Frances", "Ibu"],
            props: idPerson("lahir 1949"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Putri Otto, ibu Clem. Seorang dokter umum yang mengatur musim panas seperti rumah sakit mengatur latihan kebakaran: daftar bawaan, jadwal, dan kotak P3K yang cukup besar untuk perang kecil." },
              "At the lake": { title: "Di danau", text: "Menikah dengan [[daniel]] pada 1974 di gereja kecil di [[fennick]]. Resepsinya digelar di halaman rumput [[larches]]. Hujan turun." },
            },
          },
        },
        aliases: ["Frances", "Mum"],
        type: "Character",
        props: { Years: "b. 1949", Generation: "Second", "Favourite spot": "@larches" },
        blocks: [
          { title: "Overview", text: "Otto's daughter, Clem's mother. A GP who ran the summers the way a hospital runs a fire drill: packing lists, timetables, and a first-aid kit big enough for a small war." },
          { title: "At the lake", text: "Married [[daniel]] in 1974 in the little church at [[fennick]]. The reception was on the lawn at [[larches]]. It rained." },
        ],
      },
      {
        key: "daniel",
        title: "Daniel Asante",
        i18n: {
          id: {
            title: "Daniel Asante",
            aliases: ["Ayah"],
            props: idPerson("lahir 1946"),
            blocks: { Overview: { title: "Ringkasan", text: "Ayah Clem. Seorang insinyur dari kota yang menikah masuk ke keluarga Rook dan menghabiskan tiga belas musim panas memperbaiki motor tempel [[kittiwake]] dengan pengabdian yang total dan sia-sia." } },
          },
        },
        aliases: ["Dad"],
        type: "Character",
        props: { Years: "b. 1946", Generation: "Second", "Favourite spot": "@boathouse" },
        blocks: [{ title: "Overview", text: "Clem's father. An engineer from the city who married into the Rooks and spent thirteen summers fixing the outboard motor of [[kittiwake]] with total, hopeless devotion." }],
      },
      {
        key: "bee",
        title: "Benedict Rook",
        i18n: {
          id: {
            title: "Benedict Rook",
            aliases: ["Paman Bee", "Bee"],
            props: idPerson(),
            blocks: {
              Overview: { title: "Ringkasan", text: "Anak bungsu Otto, ayah [[leo]]. Menawan, bokek, dan selalu datang terlambat dengan kereta terakhir di [[halt]], membawa hadiah yang tak sanggup dibeli siapa pun." },
              Secrets: { title: "Rahasia", text: "!secret Pada Agustus 1987, Bee menjual [[kittiwake]] untuk membayar utang dan bilang ke semua orang bahwa perahu itu dicuri. Otto sudah tahu sebelum bulan itu berakhir. Dia tak pernah berkata sepatah kata pun." },
            },
          },
        },
        aliases: ["Uncle Bee", "Bee"],
        type: "Character",
        props: { Years: "1953–2016", Generation: "Second", "Favourite spot": "@halt" },
        blocks: [
          { title: "Overview", text: "Otto's youngest, [[leo]]'s father. Charming, broke, always arriving late on the last train at [[halt]] with presents nobody could afford." },
          { title: "Secrets", text: "!secret In August 1987 Bee sold [[kittiwake]] to pay a debt and told everyone it had been stolen. Otto knew by the end of the month. She never said a word." },
        ],
      },
      {
        key: "leo",
        title: "Leo Rook",
        i18n: {
          id: {
            title: "Leo Rook",
            aliases: ["Leo"],
            props: idPerson("lahir 1975"),
            blocks: { Overview: { title: "Ringkasan", text: "Sepupu Clem, setahun lebih tua dan bertekad jadi yang pertama dalam segala hal. Dia bukan yang pertama sampai di [[heron]]. Sampai sekarang dia belum sepenuhnya memaafkan danau itu." } },
          },
        },
        aliases: ["Leo"],
        type: "Character",
        props: { Years: "b. 1975", Generation: "Third", "Favourite spot": "@saddleback" },
        blocks: [{ title: "Overview", text: "Clem's cousin, a year older and determined to be first at everything. He wasn't first to [[heron]]. He has never quite forgiven the lake." }],
      },
      {
        key: "ida",
        title: "Ida Fennick",
        i18n: {
          id: {
            title: "Ida Fennick",
            aliases: ["Ida"],
            props: idPerson("lahir 1976"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Keluarganya sudah menggarap ladang di bawah [[fennick]] selama empat generasi. Teman musim panas Clem sejak umur sembilan, dan istri Clem sejak 2019." },
              "What Clem doesn't know": { title: "Yang tidak diketahui Clem", text: "Sebenarnya dialah yang lebih dulu sampai di pulau itu ([[swim]]). Dia membiarkan Clem percaya sebaliknya selama tiga puluh tahun." },
            },
          },
        },
        aliases: ["Ida"],
        type: "Character",
        props: { Years: "b. 1976", Generation: "Third", "Favourite spot": "@heron" },
        blocks: [
          { title: "Overview", text: "Her family has farmed the fields below [[fennick]] for four generations. Clem's summer friend from the age of nine, and Clem's wife since 2019." },
          { title: "What Clem doesn't know", text: "She reached the island first, actually ([[swim]]). She let Clem believe otherwise for thirty years." },
        ],
      },
      {
        key: "sands",
        title: "Aurelio Sands",
        i18n: {
          id: {
            title: "Aurelio Sands",
            aliases: ["Pak Sands"],
            props: idPerson("lahir 1938"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Menyewakan perahu dayung dari landasan perahu di bawah desa dan membaca cuaca danau seperti orang lain membaca koran ([[weather]])." },
              Secrets: { title: "Rahasia", text: "Sahabat tertua Otto di danau. Pada beberapa musim panas, lebih dari sekadar sahabat." },
            },
          },
        },
        aliases: ["Mr Sands"],
        type: "Character",
        props: { Years: "b. 1938", Generation: "First", "Favourite spot": "@aldermere" },
        blocks: [
          { title: "Overview", text: "Hires out rowing boats from the slipway below the village and reads the lake's weather the way other people read newspapers ([[weather]])." },
          { title: "Secrets", text: "Otto's oldest friend at the lake. Some summers, rather more than that.", hidden: true },
        ],
      },

      // ── Places ──
      {
        key: "aldermere",
        title: "Aldermere",
        aliases: ["the lake"],
        i18n: {
          id: {
            title: "Aldermere",
            aliases: ["danau itu"],
            props: idPlace(["dingin", "hijau kehitaman", "tenang sebening kaca saat fajar"]),
            blocks: {
              Overview: { title: "Ringkasan", text: "Danau panjang yang dingin di lembah berhutan, satu setengah mil dari ujung ke ujung, dan terlalu dalam di bagian tengahnya sampai tak ada yang tahu seberapa dalam." },
              "In every season": { title: "Di setiap musim", text: "- Juni: cukup dingin untuk menghentikan jantungmu sesaat\n- Agustus: hangat di permukaan, musim dingin di bawahnya\n- September: warna sebilah pisau\n\n> Danau itu tidak peduli siapa kamu. Itulah yang kusukai darinya. (Otto)" },
            },
          },
        },
        type: "Place",
        icon: "waves-horizontal",
        props: { Moods: ["cold", "green-black", "glass-calm at dawn"] },
        blocks: [
          { title: "Overview", text: "A long cold lake in a wooded valley, a mile and a half from end to end, and too deep in the middle for anyone to know how deep." },
          { title: "In every season", text: "- June: cold enough to stop your heart for a second\n- August: warm on top, winter underneath\n- September: the colour of a knife\n\n> The lake doesn't care who you are. That's what I like about it. (Otto)" },
        ],
      },
      {
        key: "larches",
        title: "The Larches",
        aliases: ["the house"],
        i18n: {
          id: {
            title: "Rumah Larches",
            aliases: ["rumah itu"],
            props: idPlace(["berderit", "lantai hangat oleh matahari", "asap kayu bakar"]),
            blocks: {
              Overview: { title: "Ringkasan", text: "Rumah kayu panjang di tepi selatan [[aldermere]], dibangun pada tahun 1920-an dan dibeli oleh [[otto]] pada 1952. Tujuh kamar tidur, satu kamar mandi, dan pintu pantri yang diukiri [[rules]]." },
              "Otto's sketch": { title: "Sketsa Otto", caption: "Sketsa pensil dari salah satu buku catatan Otto." },
              "Who sleeps where": { title: "Siapa tidur di mana", text: "Otto di kamar danau. [[frances]] dan [[daniel]] di kamar biru. Para sepupu di loteng, yang bisa jadi kamar terbaik atau terburuk, tergantung tahunnya." },
            },
          },
        },
        type: "Place",
        icon: "house",
        props: { "Part of": "@aldermere", Moods: ["creaky", "sun-warm floors", "woodsmoke"] },
        blocks: [
          { title: "Overview", text: "A long wooden house on the south shore of [[aldermere]], built in the twenties and bought by [[otto]] in 1952. Seven bedrooms, one bathroom, and a pantry door with [[rules]] carved into it." },
          { title: "Otto's sketch", media: { svg: HOUSE_SKETCH, caption: "Pencil sketch from one of Otto's notebooks." } },
          { title: "Who sleeps where", text: "Otto in the lake room. [[frances]] and [[daniel]] in the blue room. The cousins in the attic, which is either the best or worst room depending on the year." },
        ],
      },
      {
        key: "boathouse",
        title: "The Boathouse",
        i18n: {
          id: {
            title: "Rumah Perahu",
            props: idPlace(["gelap", "ter", "rahasia"]),
            blocks: { Overview: { title: "Ringkasan", text: "Tempat [[kittiwake]] dulu bermukim, dan tempat setiap sepupu pernah bersembunyi setidaknya sekali. Dermaga membentang dari pintunya." } },
          },
        },
        type: "Place",
        parent: "larches",
        props: { "Part of": "@larches", Moods: ["dark", "tar", "secret"] },
        blocks: [{ title: "Overview", text: "Where [[kittiwake]] lived, and where every cousin has hidden at least once. The jetty runs out from its door." }],
      },
      {
        key: "heron",
        title: "Heron Island",
        type: "Place",
        i18n: {
          id: {
            title: "Pulau Heron",
            props: idPlace(["liar", "bangau", "jauh"]),
            blocks: { Overview: { title: "Ringkasan", text: "Sebongkah batu dengan tiga pohon pinus, empat ratus meter dari dermaga. Berenang ke sana adalah ritus peralihan keluarga ini: [[swim]]." } },
          },
        },
        parent: "aldermere",
        props: { "Part of": "@aldermere", Moods: ["wild", "herons", "far"] },
        blocks: [{ title: "Overview", text: "A rock with three pines, four hundred metres from the jetty. Swimming there is the family's rite of passage: [[swim]]." }],
      },
      {
        key: "fennick",
        title: "Fennick",
        type: "Place",
        i18n: {
          id: {
            title: "Fennick",
            props: idPlace(["mengantuk", "satu pub", "musim panen"]),
            blocks: { Overview: { title: "Ringkasan", text: "Desa di kaki lembah: sebuah gereja, sebuah toko, sebuah pub bernama Heron, dan pertanian keluarga [[ida]]." } },
          },
        },
        props: { Moods: ["sleepy", "one pub", "harvest"] },
        blocks: [{ title: "Overview", text: "The village at the foot of the valley: a church, a shop, a pub called the Heron, and [[ida]]'s family's farm." }],
      },
      {
        key: "saddleback",
        title: "The Saddleback",
        type: "Place",
        i18n: {
          id: {
            title: "Bukit Saddleback",
            props: idPlace(["berangin", "semak heather", "pemandangan"]),
            blocks: { Overview: { title: "Ringkasan", text: "Punggung bukit di sebelah barat danau. [[otto]] menyusurinya setiap pagi sampai umur tujuh puluh lima, dan [[leo]] masih berlari di sana setiap musim panas, demi membuktikan sesuatu." } },
          },
        },
        props: { Moods: ["windy", "heather", "views"] },
        blocks: [{ title: "Overview", text: "The ridge to the west of the lake. [[otto]] walked it every morning until she was seventy-five and [[leo]] still runs it every summer, to prove something." }],
      },
      {
        key: "halt",
        title: "Fennick Halt",
        type: "Place",
        i18n: {
          id: {
            title: "Perhentian Fennick",
            props: idPlace(["kereta terakhir", "jelatang"]),
            blocks: { Overview: { title: "Ringkasan", text: "Sebuah peron, sebuah bangku, dan sebuah lampu. Ditutup pada 2003. Setiap musim panas dimulai di sini, dan [[bee]] selalu datang dengan kereta terakhir." } },
          },
        },
        props: { "Part of": "@fennick", Moods: ["last train", "nettles"] },
        blocks: [{ title: "Overview", text: "A platform, a bench and a lamp. Closed in 2003. Every summer began here, and [[bee]] always arrived on the last train." }],
      },
      {
        key: "littlemere",
        title: "Little Mere",
        type: "Place",
        i18n: {
          id: {
            title: "Telaga Kecil",
            props: idPlace(["penuh alang-alang", "hangat", "katak"]),
            blocks: { Overview: { title: "Ringkasan", text: "Danau dangkal di seberang desa, tempat anak-anak belajar berenang sebelum boleh masuk ke [[aldermere]]." } },
          },
        },
        props: { Moods: ["reedy", "warm", "frogs"] },
        blocks: [{ title: "Overview", text: "The shallow lake past the village where the children learned to swim before they were allowed into [[aldermere]]." }],
      },

      // ── Topics (events, objects and traditions all live here) ──
      {
        key: "rules",
        title: "The Summer Rules",
        type: "Topic",
        i18n: {
          id: {
            title: "Aturan Musim Panas",
            props: idTopic("1952 dan seterusnya"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Diukir [[otto]] dengan pisau roti di sisi dalam pintu pantri [[larches]] pada 1952, dan ditambahi oleh setiap generasi sejak itu." },
              "The rules": { title: "Aturannya", text: "- Tak seorang pun boleh berenang sendirian\n- Siapa yang pertama melihat bangau boleh memilih menu makan malam\n- Tidak ada jam di dapur\n- Yang terakhir masuk danau di akhir musim panas mengucapkan selamat tinggal untuk semua\n- *(ditambahkan 1987, tulisan tangan Clem)* Dilarang mengaku yang pertama tanpa saksi" },
            },
          },
        },
        props: { When: "1952 onwards", Related: ["@larches", "@otto"] },
        blocks: [
          { title: "Overview", text: "Carved into the inside of the pantry door at [[larches]] by [[otto]] with a bread knife in 1952, and added to by every generation since." },
          { title: "The rules", text: "- Nobody swims alone\n- Whoever sees the heron first chooses supper\n- No clocks in the kitchen\n- The last one in the lake at summer's end says goodbye for everyone\n- *(added 1987, in Clem's handwriting)* No claiming firsts without witnesses" },
        ],
      },
      {
        key: "swim",
        title: "The Swim to Heron Island",
        type: "Topic",
        i18n: {
          id: {
            title: "Berenang ke Pulau Heron",
            props: idTopic("Musim panas saat kamu berumur sebelas"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Empat ratus meter air dingin. Saat kamu berumur sebelas, jika danau tenang dan ada orang dewasa yang mendayung di sampingmu, kamu boleh berenang ke [[heron]]." },
              "Who did it": { title: "Siapa saja yang berhasil", text: "- [[otto]], 1952 (yang pertama)\n- [[frances]], 1960\n- [[bee]], 1964 (katanya; tanpa saksi)\n- [[clem]], 1987\n- ||[[ida]], 1987, dua puluh menit lebih awal||" },
            },
          },
        },
        props: { When: "The summer you turn eleven", Related: ["@heron", "@clem", "@leo", "@ida"] },
        blocks: [
          { title: "Overview", text: "Four hundred metres of cold water. When you are eleven, if the lake is calm and a grown-up rows alongside, you may swim to [[heron]]." },
          { title: "Who did it", text: "- [[otto]], 1952 (first)\n- [[frances]], 1960\n- [[bee]], 1964 (claimed; no witnesses)\n- [[clem]], 1987\n- ||[[ida]], 1987, twenty minutes earlier||" },
        ],
      },
      {
        key: "paintings",
        title: "Otto's Paintings",
        type: "Topic",
        i18n: {
          id: {
            title: "Lukisan-Lukisan Otto",
            props: idTopic(),
            blocks: {
              Overview: { title: "Ringkasan", text: "Dua ratus sebelas kanvas bergambar [[aldermere]], semuanya dilukis dari titik yang sama di dermaga, dalam segala cuaca." },
              "What's in them": { title: "Isinya", text: "!secret Tak satu pun benar-benar tentang danau. Di setiap lukisan ada kursi kayu kosong yang sama di tepi bingkai." },
            },
          },
        },
        props: { When: "1952–1999", Related: ["@otto", "@aldermere"] },
        blocks: [
          { title: "Overview", text: "Two hundred and eleven canvases of [[aldermere]], all painted from the same spot on the jetty, in every weather." },
          { title: "What's in them", text: "!secret None of them is really of the lake. Every one has the same empty wooden chair at the edge of the frame." },
        ],
      },
      {
        key: "kittiwake",
        title: "The Kittiwake",
        type: "Topic",
        i18n: {
          id: {
            title: "Kittiwake",
            props: idTopic(),
            blocks: {
              Overview: { title: "Ringkasan", text: "Perahu dayung klinker berwarna hijau dengan motor tempel yang diperbaiki [[daniel]] setiap musim panas. *Dicuri* dari [[boathouse]] pada Agustus 1987." },
              "What happened to it": { title: "Nasibnya", text: "!secret [[bee]] menjualnya kepada seorang lelaki di lembah sebelah seharga sembilan puluh pound. Perahu itu masih ada di sana, dicat merah, di halaman depan sebuah rumah, penuh bunga geranium." },
            },
          },
        },
        props: { When: "1961–1987", Related: ["@bee", "@daniel", "@boathouse"] },
        blocks: [
          { title: "Overview", text: "A green clinker rowing boat with an outboard [[daniel]] fixed every summer. *Stolen* from [[boathouse]] in August 1987." },
          { title: "What happened to it", text: "!secret [[bee]] sold it to a man in the next valley for ninety pounds. It's still there, painted red, in a front garden, full of geraniums." },
        ],
      },
      {
        key: "summer1987",
        title: "The Summer of 1987",
        type: "Topic",
        i18n: {
          id: {
            title: "Musim Panas 1987",
            props: idTopic("Juli–Agustus 1987"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Musim panas terpanas yang pernah diingat siapa pun, dan musim panas yang menjadi pokok novel ini ([[novel]])." },
              "Rated by Clem, aged eleven": { title: "Nilai dari Clem, umur sebelas" },
              "What changed": { title: "Apa yang berubah", text: "Perahunya lenyap. Renang pertama terjadi. Clem sadar bahwa orang-orang dewasa menyimpan rahasia, dan di kebanyakan keluarga, itulah akhir masa kanak-kanak." },
            },
          },
        },
        props: { When: "July–August 1987", Related: ["@clem", "@ida", "@leo", "@bee", "@kittiwake"] },
        blocks: [
          { title: "Overview", text: "The hottest summer anyone could remember, and the one the novel is about ([[novel]])." },
          { title: "Rated by Clem, aged eleven", tool: "radar-chart", data: radar("#8b5e34", [["Swimming", 10], ["Weather", 9], ["Grown-ups", 3], ["Food", 7], ["Freedom", 9], ["Ida", 10]]) },
          { title: "What changed", text: "The boat went. The first swim happened. Clem realised the grown-ups were keeping secrets, which in most families is the end of childhood." },
        ],
      },
      {
        key: "will",
        title: "Otto's Will",
        type: "Topic",
        i18n: {
          id: {
            title: "Surat Wasiat Otto",
            props: idTopic("September 1999"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Dibacakan di dapur [[larches]] pada September 1999, karena di sana tidak ada jam. Rumah itu jatuh ke tangan [[clem]], yang saat itu berumur dua puluh tiga. Yang lain masing-masing mendapat satu lukisan." },
              "Why Clem": { title: "Kenapa Clem", text: "Karena hanya Clem yang pernah bertanya kepada Otto kenapa kursi itu kosong." },
            },
          },
        },
        props: { When: "September 1999", Related: ["@otto", "@clem", "@larches"] },
        blocks: [
          { title: "Overview", text: "Read in the kitchen at [[larches]] in September 1999, because there were no clocks in it. The house went to [[clem]], then twenty-three. Everyone else got a painting each." },
          { title: "Why Clem", text: "Because Clem was the only one who ever asked Otto why the chair was empty.", hidden: true },
        ],
      },
      {
        key: "weather",
        title: "Lake Weather",
        type: "Topic",
        i18n: {
          id: {
            title: "Cuaca Danau",
            props: idTopic("Selalu"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Menurut [[sands]], dan dia tak pernah salah:" },
              "The signs": { title: "Pertandanya", text: "- Bangau memancing saat fajar: tenang sepanjang hari\n- Kabut di [[heron]]: hujan sebelum pukul empat\n- Angin dari [[saddleback]]: jangan bawa perahu keluar\n- Danau berwarna pisau: seseorang akan segera berterus terang" },
            },
          },
        },
        props: { When: "Always", Related: ["@sands", "@aldermere"] },
        blocks: [
          { title: "Overview", text: "According to [[sands]], and he's never been wrong:" },
          { title: "The signs", text: "- Herons fishing at dawn: calm all day\n- Mist on [[heron]]: rain by four\n- Wind off [[saddleback]]: don't take the boat out\n- Lake the colour of a knife: somebody's about to tell the truth" },
        ],
      },
      {
        key: "novel",
        title: "Writing Aldermere",
        type: "Topic",
        i18n: {
          id: {
            title: "Menulis Aldermere",
            props: idTopic("Sekarang"),
            blocks: {
              Overview: { title: "Ringkasan", text: "Dunia ini adalah buku catatan untuk sebuah novel, *What the Lake Keeps* (Yang Disimpan Danau): tiga musim panas (1987, 1999, dan sekarang), dituturkan oleh [[clem]]." },
              "How it's built": { title: "Cara menyusunnya", text: "Hanya tiga tipe kartu, yaitu tokoh, tempat, dan topik, ditambah beberapa kolom yang ditambahkan di Info Dunia. Peristiwa, benda, dan tradisi semuanya adalah topik; linimasa, peta, dan pohon keluarga mengerjakan sisanya." },
            },
          },
        },
        props: { When: "Now", Related: ["@clem", "@summer1987", "@will"] },
        blocks: [
          { title: "Overview", text: "This world is the notebook for a novel, *What the Lake Keeps*: three summers (1987, 1999 and now), told by [[clem]]." },
          { title: "How it's built", text: "Only three card types, People, Places and Topics, plus a handful of fields added in World settings. Events, objects and traditions are all Topics; the timeline, map and family tree do the rest." },
        ],
      },
    ]);

    // ── Map ────────────────────────────────────────────────────────────────
    await w.imageMap({
      key: "valleymap",
      title: "The Aldermere Valley",
      i18n: { id: { title: "Lembah Aldermere" } },
      template: "emberwood-vale",
      layers: ["Childhood", "Walks"],
      pins: [
        { at: [0.7, 0.21], label: "Aldermere", card: "aldermere", icon: "waves-horizontal", color: "#1d4ed8" },
        { at: [0.72, 0.31], label: "The Larches", card: "larches", icon: "house", color: "#8b5e34", size: "lg", i18n: { id: "Rumah Larches" } },
        { at: [0.655, 0.285], label: "The Boathouse", card: "boathouse", icon: "sailboat", color: "#b45309", size: "sm", i18n: { id: "Rumah Perahu" } },
        { at: [0.735, 0.135], label: "Heron Island", card: "heron", icon: "bird", color: "#475569", layer: "Childhood", i18n: { id: "Pulau Heron" } },
        { at: [0.5, 0.62], label: "Fennick", card: "fennick", icon: "church", color: "#9a3412" },
        { at: [0.34, 0.63], label: "Fennick Halt", card: "halt", icon: "train-front", color: "#57534e", size: "sm", i18n: { id: "Perhentian Fennick" } },
        { at: [0.3, 0.3], label: "The Saddleback", card: "saddleback", icon: "mountain", color: "#78716c", i18n: { id: "Bukit Saddleback" } },
        { at: [0.84, 0.8], label: "Little Mere", card: "littlemere", icon: "droplets", color: "#0e7490", layer: "Childhood", i18n: { id: "Telaga Kecil" } },
      ],
      zones: [
        { points: [[0.6, 0.29], [0.8, 0.28], [0.8, 0.42], [0.6, 0.42]], label: "Rook land", card: "larches", color: "#8b5e34", opacity: 0.16, pattern: "hatch", i18n: { id: "Tanah keluarga Rook" } },
        { points: [[0.46, 0.52], [0.63, 0.52], [0.63, 0.67], [0.46, 0.67]], label: "The Fennick fields", card: "ida", color: "#ca8a04", opacity: 0.14, pattern: "dots", layer: "Childhood", i18n: { id: "Ladang keluarga Fennick" } },
      ],
      paths: [
        { points: [[0.655, 0.285], [0.69, 0.22], [0.735, 0.135]], label: "The swim (400 m)", card: "swim", color: "#0284c7", dash: "dashed", layer: "Childhood", i18n: { id: "Rute renang (400 m)" } },
        { points: [[0.72, 0.31], [0.55, 0.33], [0.42, 0.3], [0.3, 0.3]], label: "Otto's morning walk", card: "otto", color: "#7c2d12", dash: "dotted", layer: "Walks", i18n: { id: "Jalan pagi Otto" } },
        { points: [[0.34, 0.63], [0.5, 0.62], [0.6, 0.45], [0.72, 0.31]], label: "Bee's walk from the last train", card: "bee", color: "#57534e", dash: "dashed", layer: "Walks", i18n: { id: "Jalan kaki Bee dari kereta terakhir" } },
      ],
      labels: [
        { at: [0.62, 0.17], text: "Aldermere", size: "lg", color: "#1e3a5f", font: "IM Fell English", italic: true },
        { at: [0.3, 0.12], text: "The Saddleback", size: "sm", color: "#44403c", font: "IM Fell English", italic: true, i18n: { id: "Bukit Saddleback" } },
        { at: [0.5, 0.7], text: "Fennick", size: "md", color: "#44403c", font: "IM Fell English" },
        { at: [0.84, 0.72], text: "Little Mere", size: "sm", color: "#1e3a5f", font: "IM Fell English", italic: true, i18n: { id: "Telaga Kecil" } },
      ],
    });

    // ── Timeline ───────────────────────────────────────────────────────────
    await w.timeline({
      key: "summers",
      title: "Seventy Summers",
      i18n: { id: { title: "Tujuh Puluh Musim Panas" } },
      granularity: "year",
      lanes: ["The house", "Clem", "Otto"],
      items: [
        { title: "Otto buys the Larches", start: { year: 1952, month: 6 }, color: "#8b5e34", icon: "key-round", cards: ["larches", "otto"], lane: "The house", i18n: { id: { title: "Otto membeli Rumah Larches" } } },
        { type: "age", title: "Otto's summers", start: { year: 1952, month: 6 }, end: { year: 1999, month: 6 }, color: "#d6b98c", icon: "palette", cards: ["otto", "paintings"], lane: "Otto", i18n: { id: { title: "Musim-musim panas Otto" } } },
        { title: "Frances & Daniel marry", start: { year: 1974, month: 6, day: 15 }, color: "#f9a8d4", icon: "heart", cards: ["frances", "daniel", "fennick"], lane: "The house", i18n: { id: { title: "Frances & Daniel menikah" } } },
        { title: "Clem is born", start: { year: 1976, month: 3, day: 2 }, color: "#fcd34d", icon: "baby", cards: ["clem"], lane: "Clem", i18n: { id: { title: "Clem lahir" } } },
        { type: "age", title: "The Summer of 1987", start: { year: 1987, month: 7 }, end: { year: 1987, month: 8, day: 31 }, color: "#fbbf24", icon: "sun", cards: ["summer1987"], lane: "Clem", i18n: { id: { title: "Musim Panas 1987" } } },
        { title: "The swim to Heron Island", start: { year: 1987, month: 7, day: 21 }, color: "#0ea5e9", icon: "waves-horizontal", cards: ["swim", "clem", "ida"], lane: "Clem", i18n: { id: { title: "Berenang ke Pulau Heron" } } },
        { title: "The Kittiwake 'stolen'", start: { year: 1987, month: 8, day: 9 }, color: "#16a34a", icon: "sailboat", cards: ["kittiwake", "bee"], lane: "The house", i18n: { id: { title: "Kittiwake 'dicuri'" } } },
        { title: "Otto dies", start: { year: 1999, month: 6, day: 28 }, color: "#a8a29e", icon: "flower-2", cards: ["otto"], lane: "Otto", i18n: { id: { title: "Otto wafat" } } },
        { title: "The will is read", start: { year: 1999, month: 9, day: 4 }, color: "#8b5e34", icon: "scroll-text", cards: ["will", "clem"], lane: "The house", i18n: { id: { title: "Surat wasiat dibacakan" } } },
        { title: "Fennick Halt closes", start: { year: 2003 }, color: "#78716c", icon: "train-front", cards: ["halt"], lane: "The house", i18n: { id: { title: "Perhentian Fennick ditutup" } } },
        { title: "Clem & Ida marry", start: { year: 2019, month: 5, day: 18 }, color: "#f472b6", icon: "heart", cards: ["clem", "ida"], lane: "Clem", i18n: { id: { title: "Clem & Ida menikah" } } },
        { type: "age", title: "The summer of deciding", start: { year: 2026, month: 6 }, end: { year: 2026, month: 9 }, color: "#c2410c", icon: "feather", cards: ["novel", "larches"], lane: "The house", i18n: { id: { title: "Musim panas penentuan" } } },
      ],
    });

    // ── Family tree ────────────────────────────────────────────────────────
    await w.tree({
      key: "rooks",
      title: "The Rooks of Aldermere",
      variants: ["Summer 1987"],
      nodes: [
        { id: "hugh", name: "Hugh Rook", at: [-320, -320], deceased: true },
        { id: "otto", card: "otto", at: [0, -320], deceased: true },
        { id: "sands", card: "sands", at: [340, -320] },
        { id: "daniel", card: "daniel", at: [-480, 0] },
        { id: "frances", card: "frances", at: [-160, 0] },
        { id: "bee", card: "bee", at: [240, 0], deceased: true },
        { id: "ida", card: "ida", at: [-480, 320] },
        { id: "clem", card: "clem", at: [-160, 320] },
        { id: "leo", card: "leo", at: [240, 320] },
      ],
      edges: [
        { from: "hugh", to: "otto", rel: "Married to" },
        { from: "otto", to: "frances", rel: "Parent of" },
        { from: "otto", to: "bee", rel: "Parent of" },
        { from: "frances", to: "bee", rel: "Sibling" },
        { from: "frances", to: "daniel", rel: "Married to" },
        { from: "frances", to: "clem", rel: "Parent of" },
        { from: "daniel", to: "clem", rel: "Parent of" },
        { from: "bee", to: "leo", rel: "Parent of" },
        { from: "clem", to: "ida", rel: "Married to" },
        { from: "clem", to: "leo", rel: "Related to", label: "Cousin" },
        { from: "sands", to: "otto", rel: "Related to", label: "Oldest friend" },
        { from: "clem", to: "ida", rel: "Related to", label: "Summer friend", variant: "Summer 1987" },
        { from: "clem", to: "leo", rel: "Related to", label: "Swimming rival", variant: "Summer 1987" },
        { from: "otto", to: "clem", rel: "Related to", label: "Taught her to float", variant: "Summer 1987" },
      ],
      notes: [{ at: [480, 0], text: "A blank slate has four relationship types. 'Related to' with a custom label covers everything else." }],
    });

    // ── Novel board ────────────────────────────────────────────────────────
    await w.canvas({
      key: "board",
      title: "Novel Board: What the Lake Keeps",
      nodes: [
        { id: "s1", type: "section", at: [-40, -60], w: 520, h: 560, title: "Part One · 1987", color: "#fbbf24" },
        { id: "s2", type: "section", at: [520, -60], w: 520, h: 560, title: "Part Two · 1999", color: "#a8a29e" },
        { id: "s3", type: "section", at: [1080, -60], w: 520, h: 560, title: "Part Three · Now", color: "#0ea5e9" },
        { id: "a1", type: "card", card: "summer1987", at: [0, 0], parent: "s1" },
        { id: "a2", type: "card", card: "swim", at: [240, 0], parent: "s1" },
        { id: "a3", type: "text", at: [0, 320], text: "The boat vanishes the same week as the swim. Clem blames Leo.", color: "#fde68a", sticky: true, parent: "s1" },
        { id: "b1", type: "card", card: "will", at: [560, 0], parent: "s2" },
        { id: "b2", type: "card", card: "paintings", at: [800, 0], parent: "s2" },
        { id: "b3", type: "text", at: [560, 320], text: "Everyone gets a painting. Nobody talks about the chair.", color: "#e7e5e4", sticky: true, parent: "s2" },
        { id: "c1", type: "card", card: "larches", at: [1120, 0], parent: "s3" },
        { id: "c2", type: "text", at: [1360, 20], text: "Clem finds the Kittiwake in a garden, full of geraniums. Laughs for the first time in the book.", color: "#bae6fd", sticky: true, parent: "s3" },
        { id: "c3", type: "image", at: [1360, 200], w: 200, h: 140, svg: LAKE_WASH, parent: "s3" },
      ],
      edges: [
        { from: "a2", to: "b1", label: "why Clem?" },
        { from: "b2", to: "c1", label: "the chair", style: "dashed" },
        { from: "a3", to: "c2", label: "payoff", color: "#16a34a", style: "dotted" },
      ],
    });

    // ── Dialogue ───────────────────────────────────────────────────────────
    await w.dialogue({
      key: "jetty",
      title: "On the Jetty, 1987",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "otto", at: [0, 0], line: "You're shivering. Is that the cold or the nerves?", choices: [{ text: "The cold.", to: "n2" }, { text: "The nerves.", to: "n3" }] },
        { id: "n2", speaker: "clem", at: [-280, 200], line: "The cold. Obviously. I'm not scared of four hundred metres.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n3", speaker: "clem", at: [280, 200], line: "What if I get halfway and I can't?", choices: [{ text: "Continue", to: "n5" }] },
        { id: "n4", speaker: "otto", at: [-280, 400], line: "Good. Then you won't mind that Mr Sands is rowing alongside anyway.", choices: [{ text: "Continue", to: "n6" }] },
        { id: "n5", speaker: "otto", at: [280, 400], line: "Then you float on your back and look at the sky until you can. That's all swimming is, really. Deciding again.", choices: [{ text: "Continue", to: "n6" }] },
        { id: "n6", speaker: "clem", at: [0, 600], line: "Granny, why do you always paint the chair?", choices: [{ text: "Wait for an answer", to: "n7" }, { text: "Just swim", to: "n8" }] },
        { id: "n7", speaker: "otto", at: [-280, 800], line: "Swim first. Ask me again when you get back. If you still want to know, I'll tell you.", choices: [] },
        { id: "n8", speaker: "Narrator", at: [280, 800], line: "Clem dives. The lake closes over her like a door.", choices: [] },
      ],
    });

    // ── Notes ──────────────────────────────────────────────────────────────
    await w.note(
      "fragments",
      "Memory Fragments",
      "- The smell of the [[boathouse]]: tar, wet rope, something dead under the floor every August\n- Otto's hat on the jetty post while she swam\n- [[ida]] teaching Clem to whistle with a blade of grass on [[saddleback]]\n- The kitchen with no clocks, where time was whatever [[frances]] said it was\n\n!secret Clem's real memory of the swim includes Ida on the rock. She wrote the diary entry without her.",
      {
        i18n: {
          id: {
            title: "Serpihan Kenangan",
            text: "- Bau [[boathouse]]: ter, tali basah, dan sesuatu yang mati di bawah lantai setiap Agustus\n- Topi Otto di tiang dermaga selagi dia berenang\n- [[ida]] mengajari Clem bersiul dengan sehelai rumput di [[saddleback]]\n- Dapur tanpa jam, tempat waktu adalah apa pun yang dikatakan [[frances]]\n\n!secret Dalam ingatan Clem yang sebenarnya tentang renang itu, Ida sudah ada di atas batu. Clem menulis catatan buku hariannya tanpa menyebut Ida.",
          },
        },
      },
    );
    await w.note("askmum", "Questions for Mum", "- What year did Grandpa Hugh drown? 1958 or 1959?\n- Did Otto ever sell a painting after 1970?\n- Who carved the fifth rule on the pantry door? (It isn't my handwriting.)\n- Does she know about [[kittiwake]]?", {
      i18n: {
        id: {
          title: "Pertanyaan untuk Ibu",
          text: "- Tahun berapa Kakek Hugh tenggelam? 1958 atau 1959?\n- Apakah Otto pernah menjual lukisan setelah 1970?\n- Siapa yang mengukir aturan kelima di pintu pantri? (Itu bukan tulisan tanganku.)\n- Apakah Ibu tahu soal [[kittiwake]]?",
        },
      },
    });

    // ── Manuscript manuscript ───────────────────────────────────────────────────
    await w.story({
      key: "novel-ms",
      title: "What the Lake Keeps",
      subtitle: "Three summers at Aldermere",
      author: "Demo Author",
      cover: { style: "paper", color: "#e7dcc8", texture: "dots", textColor: "#3f2d1c" },
      chapters: [
        {
          title: "The Larches, 1987",
          text: `Every summer began the same way: the train, the Halt, the walk.

Mum carried the list. Dad carried the cool box. I carried nothing, because I was eleven and had declared myself on strike, and so I was the first to see the lake when the lane came out of the trees.

[[aldermere|Aldermere]] in July was the colour of a bottle held up to a window, green at the edges and black in the middle, with [[heron|Heron Island]] sitting on it like a full stop.

[[otto|Granny Otto]] was on the jetty in a straw hat and a man's cardigan, painting. She didn't turn round. She never turned round.

"You're late," she said to the water. "The heron came at six."

"Who saw it first?"

"The Fennick girl." She wiped her brush on her cardigan. "She's chosen fish pie."

That was how I learned that [[ida|Ida Fennick]] had got to the lake before me, before any of us, and had already broken one of the [[rules|Summer Rules]] in my favour and another in her own. I was furious. I was delighted.

I went down to the boathouse to find her, and summer began.`,
        },
        {
          title: "The Swim",
          text: `The rule was eleven, a calm lake and a grown-up rowing alongside. On the twenty-first of July I had all three.

[[sands|Mr Sands]] rowed. Granny sat in the stern of his boat in her hat, with her sketchbook shut on her knees, which I understood even then was a kind of compliment.

The first hundred metres were cold. The second hundred were colder. Somewhere after that the cold stopped being something that was happening to me and became a place I was in, green and enormous, and I could hear my own breathing like someone else's.

Halfway, I stopped and floated on my back. The sky was very high. Granny said nothing at all, and it was the kindest thing anyone did for me that summer.

When I touched the rock at [[heron|Heron Island]] I hauled myself up between the three pines, streaming and shaking and triumphant, and found a pair of wet footprints already drying on the stone.

[[ida|Ida]] was sitting on the far side of the island with her knees under her chin.

"Don't," she said. "Don't tell them. You do it first. It's yours."

I didn't tell them. It took me thirty years to understand what she had given me.`,
        },
        {
          title: "The Will, 1999",
          publish: false,
          text: `We read the will in the kitchen, because Granny had asked for the kitchen, because there were no clocks in it.

Everyone got a painting. [[bee|Uncle Bee]] got the one with the storm in it and laughed, and then didn't. [[leo|Leo]] got the heron. Mum got the lake at night, the only one Granny ever painted from the house instead of the jetty.

[[larches|The Larches]] came to me.

Nobody said anything for a long time. Outside, the lake had gone the colour of a knife, which Mr Sands says means somebody is about to tell the truth.

"Why Clem?" Leo said at last, not unkindly. "No offence."

I knew why. I had asked her about the chair twelve years before, on the jetty, dripping, with my teeth chattering, and she had kept her promise and told me.

I opened my mouth to explain, and found I wasn't ready to give it away.`,
        },
      ],
      notes: [
        { title: "Voice", text: "First person, past tense: Clem at forty-nine looking back. Let the adult voice interrupt, but not often." },
        { title: "The chair", text: "Never explain the chair on the page. Readers should work it out from [[paintings]] before Clem says it.", chapter: 2 },
      ],
    });

    // ── Start-here card ────────────────────────────────────────────────────
    await w.cards([
      {
        key: "guide",
        title: "Welcome to Aldermere",
        type: "Topic",
        i18n: {
          id: {
            title: "Selamat Datang di Aldermere",
            props: idTopic("Mulai di sini"),
            blocks: {
              "Start here": {
                title: "Mulai di sini",
                text: "Dunia contoh ini dimulai dari kit **Mulai dari nol**: hanya *Character*, *Place*, dan *Topic*. Isinya adalah buku catatan untuk sebuah novel keluarga yang tenang, berlatar di [[larches]] di tepi [[aldermere]].\n\n- Peristiwa ([[summer1987]]), benda ([[kittiwake]]), dan tradisi ([[rules]]) semuanya bertipe *Topic*\n- Beberapa kolom ditambahkan di Info Dunia → Tipe: *Tahun*, *Generasi*, dan *Tempat favorit* untuk tokoh, *Bagian dari* dan *Suasana* untuk tempat, *Kapan* dan *Terkait* untuk topik\n- Pohon keluarga memakai empat tipe relasi bawaan kit ini, dengan label khusus",
              },
              "The valley": { title: "Lembah" },
              "Seventy summers": { title: "Tujuh puluh musim panas" },
              "The family": { title: "Keluarga" },
              "Location scouting (real-world map)": { title: "Survei lokasi (peta dunia nyata)" },
              "The Larches floor plan": { title: "Denah Rumah Larches" },
              "Novel board": { title: "Papan novel" },
            },
          },
        },
        cover: "❧",
        props: { When: "Start here", Related: ["@clem", "@larches", "@aldermere"] },
        blocks: [
          {
            title: "Start here",
            text: "This sample world starts from the **Blank slate** kit: just *Character*, *Place* and *Topic*. It's the notebook for a quiet family novel set at [[larches]] on [[aldermere]].\n\n- Events ([[summer1987]]), objects ([[kittiwake]]) and traditions ([[rules]]) are all Topics\n- A few fields were added in World settings → Types: *Years*, *Generation* and *Favourite spot* for people, *Part of* and *Moods* for places, *When* and *Related* for topics\n- The family tree uses the kit's four relationship types, with custom labels",
          },
          { title: "The valley", embed: "valleymap" },
          { title: "Seventy summers", embed: "summers" },
          { title: "The family", embed: "rooks" },
          { title: "Location scouting (real-world map)", embed: "scouting" },
          { title: "The Larches floor plan", embed: "larchesplan" },
          { title: "Novel board", embed: "board" },
        ],
      },
    ]);

    // ── Real-world location scouting (Buttermere stands in for Aldermere) ──
    await w.worldMap({
      key: "scouting",
      title: "Location Scouting: Aldermere",
      preset: "parchment",
      style: { coastline: 1.2, labelScale: 1.1 },
      camera: { center: [-3.268, 54.534], zoom: 13.2, pitch: 35, bearing: -30 },
      layers: ["Childhood", "Walks"],
      pins: [
        { at: [-3.262, 54.53], label: "Aldermere (Buttermere stand-in)", card: "aldermere", icon: "waves-horizontal", color: "#1d4ed8" },
        { at: [-3.2585, 54.5268], label: "The Larches", card: "larches", icon: "house", color: "#8b5e34", size: "lg" },
        { at: [-3.26, 54.528], label: "The Boathouse", card: "boathouse", icon: "sailboat", color: "#b45309", size: "sm" },
        { at: [-3.264, 54.5315], label: "Heron Island", card: "heron", icon: "bird", color: "#475569", layer: "Childhood" },
        { at: [-3.2766, 54.5413], label: "Fennick", card: "fennick", icon: "church", color: "#9a3412" },
        { at: [-3.287, 54.547], label: "Fennick Halt", card: "halt", icon: "train-front", color: "#57534e", size: "sm" },
        { at: [-3.28, 54.5215], label: "The Saddleback", card: "saddleback", icon: "mountain", color: "#78716c", layer: "Walks" },
        { at: [-3.3, 54.556], label: "Little Mere (Crummock Water stand-in)", card: "littlemere", icon: "droplets", color: "#0e7490", layer: "Childhood" },
      ],
      zones: [{ points: [[-3.262, 54.5255], [-3.255, 54.525], [-3.2545, 54.528], [-3.2615, 54.5288]], label: "Rook land", card: "larches", color: "#8b5e34", opacity: 0.25, pattern: "hatch" }],
      paths: [
        { points: [[-3.26, 54.528], [-3.264, 54.5315]], label: "The swim (400 m)", card: "swim", color: "#0284c7", width: 4, dash: "dashed", layer: "Childhood" },
        { points: [[-3.2585, 54.5268], [-3.268, 54.524], [-3.28, 54.5215]], label: "Otto's morning walk", card: "otto", color: "#7c2d12", width: 4, dash: "dotted", layer: "Walks" },
        { points: [[-3.287, 54.547], [-3.2766, 54.5413], [-3.27, 54.536], [-3.2585, 54.5268]], label: "Bee's walk from the last train", card: "bee", color: "#57534e", width: 3, dash: "dashed", layer: "Walks" },
      ],
      labels: [{ at: [-3.2655, 54.5355], text: "Aldermere, as scouted", size: "md", color: "#3f2d1c", italic: true }],
    });

    // ── The house itself ───────────────────────────────────────────────────
    await w.indoorPlan({
      key: "larchesplan",
      title: "The Larches",
      templates: ["house"],
      renameFloors: ["Ground floor", "Upstairs"],
      rooms: { "Kitchen & dining": "rules", "Living room": "paintings", Study: "will", "Main bedroom": "otto", "Bedroom 3": "clem" },
    });

    // ── Interactive story: the reader is Clem, at eleven and at forty-nine ──
    w.interactiveStory({
      key: "lastswim",
      title: "The Last Swim",
      subtitle: "An interactive Aldermere story",
      author: "Demo Author",
      cover: { style: "paper", color: "#dbeafe", texture: "dots", textColor: "#1e3a5f" },
      chapters: ["1987", "Now"],
      variables: [
        { key: "courage", name: "Courage", initial: 2, min: 0, max: 5, group: "You", description: "Added to your roll in cold water." },
        { key: "memory", name: "Memories", initial: 1, min: 0, max: 10, display: "bar", group: "The house", description: "What the lake has given back to you." },
        { key: "ida", name: "Ida's friendship", initial: 3, min: 0, max: 10, display: "hearts", group: "People", bind: { card: "ida", prop: "Friendship" } },
        { key: "boat", name: "Boat name", kind: "text", initial: "Kittiwake", visible: false, group: "The house" },
      ],
      start: "start",
      scenes: [
        { key: "start", title: "Fennick Halt, 1987", text: "You are eleven and on strike. Mum carries the list, Dad carries the cool box, and you carry nothing at all down the lane from [[halt|Fennick Halt]] to the lake.\n\nWhen the trees open, [[aldermere|Aldermere]] is the colour of a bottle held up to a window." },
        {
          key: "boathouse",
          title: "The boathouse",
          text: "[[ida|Ida Fennick]] is sitting in [[kittiwake|the Kittiwake]] with her feet up, eating a biscuit she definitely didn't bring. \"The heron came at six,\" she says. \"I chose fish pie.\"\n\n!if ida >= 5: She shows you the loose board where she hides the biscuits. You're the only other person alive who knows.",
        },
        { key: "jetty", title: "The jetty", text: "[[otto|Granny Otto]] is painting on the jetty in a straw hat, the empty wooden chair at the edge of her canvas as always. [[heron|Heron Island]] sits four hundred metres out. The lake is calm. [[sands|Mr Sands]] is already in his boat." },
        { key: "chair", title: "The empty chair", text: "\"Why do you always paint the chair, Granny?\"\n\nOtto looks at the water for a long time. \"Swim first,\" she says. \"Ask me again when you get back. If you still want to know, I'll tell you.\"" },
        { key: "turnback", title: "Halfway", text: "Halfway, the cold closes over your chest like a door. You float on your back and look at the sky, the way Otto told you, and it isn't enough. Mr Sands pulls you into the boat without a word and wraps you in his coat.\n\nNext year, he says. The lake will still be here." },
        { key: "island", title: "Heron Island", text: "You haul yourself up between the three pines, streaming and triumphant, and find a pair of wet footprints already drying on the stone.\n\nIda is sitting on the far side of the island with her knees under her chin. \"Don't tell them,\" she says. \"You do it first. It's yours.\"" },
        {
          key: "august",
          title: "August",
          text: "In August the Kittiwake vanishes from the boathouse. Uncle [[bee|Bee]] says *stolen* too loudly. Otto says nothing at all, which is how you know it wasn't.\n\n!if visited island: That night you write the swim in your diary. You leave Ida out of it, the way she asked, and it feels like a small theft of your own.",
          ending: { kind: "continue", title: "End of part one" },
        },
        { key: "now", chapter: 1, title: "The Larches, now", text: "Thirty-nine years later you let yourself into [[larches|the Larches]] with Otto's key. There's a letter from an estate agent on the mat, and the pantry door still has [[rules|the rules]] carved into it, including one in your own eleven-year-old handwriting." },
        {
          key: "paintings",
          chapter: 1,
          title: "Two hundred and eleven chairs",
          text: "You go through [[paintings|Otto's paintings]] one by one: the lake in fog, in sun, at night. Every one has the chair.\n\n!if memory >= 4: You finally let yourself remember what she told you on the jetty in 1987, dripping, teeth chattering. It was about Grandpa Hugh, and the lake, and choosing to keep coming back.",
          onEnter: [{ add: ["memory", 2] }],
        },
        {
          key: "garden",
          chapter: 1,
          title: "Geraniums",
          text: "In the next valley, in a front garden, you find a clinker boat painted red and full of geraniums. The owner is delighted to be rid of it. Ninety pounds, he says, which is exactly what he paid a charming man for it in 1987.\n\nYou scrape a patch of red paint off the bow. Underneath, it's green.",
          onEnter: [{ give: "kittiwake" }],
        },
        { key: "relaunch", chapter: 1, title: "A new name", text: "You sand her down in the boathouse for a week and paint her name on the bow in white: *{{Boat name}}*.\n\nShe floats. She leaks a bit. So do you." },
        { key: "decision", chapter: 1, title: "The estate agent's letter", text: "The letter is still on the kitchen table, where there are no clocks. It's a very good offer. Out on the jetty, Ida is sitting in Otto's chair with her feet up, waiting to see what you'll do." },
        {
          key: "rowout",
          chapter: 1,
          title: "Four hundred metres",
          text: "You row Ida out to Heron Island in *{{Boat name}}*, badly, the way Dad used to. Halfway, she tells you she got there first in 1987. You tell her you've always known.\n\nYou tear up the estate agent's letter on the rock and let the heron have the pieces.",
          onEnter: [{ setProp: ["larches", "Future", "Kept in the family"] }],
          ending: { kind: "good", title: "What the Lake Keeps" },
        },
        {
          key: "keep",
          chapter: 1,
          title: "Not yet",
          text: "You don't sign. You don't tear it up either. You put the letter in the drawer with Otto's brushes, go down for a swim, and decide to decide next summer.\n\nThe lake doesn't mind. It will still be here.",
          onEnter: [{ setProp: ["larches", "Future", "Undecided"] }],
          ending: { kind: "neutral", title: "Not Yet" },
        },
        {
          key: "sold",
          chapter: 1,
          title: "Someone else's summer",
          text: "You sign. It's the sensible thing. In October a family you'll never meet moves into the Larches, and in the spring they paint over the pantry door.\n\nYou don't find out until years later. By then you've stopped counting the summers.",
          onEnter: [{ setProp: ["larches", "Future", "Sold"] }],
          ending: { kind: "bad", title: "Someone Else's Summer" },
        },
      ],
      choices: [
        { from: "start", label: "Go and find Ida at the boathouse", to: "boathouse", effects: [{ add: ["ida", 2] }] },
        { from: "start", label: "Run straight to the jetty", to: "jetty", effects: [{ add: ["courage", 1] }] },
        { from: "boathouse", label: "Race her to the jetty", to: "jetty" },
        { from: "jetty", label: "Ask Otto about the chair", to: "chair", once: true, effects: [{ add: ["memory", 1] }, { add: ["courage", 1] }] },
        { from: "chair", label: "Back to the water's edge", to: "jetty" },
        { from: "jetty", label: "Swim to Heron Island", to: "island", check: { var: "courage", formula: "d20", dc: 11, fail: "turnback" }, effects: [{ add: ["memory", 2] }] },
        { from: "island", label: "Tell everyone Ida got there first", to: "august", effects: [{ add: ["ida", 2] }, { setProp: ["heron", "First to arrive", "ida"] }] },
        { from: "island", label: "Keep her secret", to: "august", effects: [{ add: ["ida", 1] }, { setProp: ["heron", "First to arrive", "clem"] }] },
        { from: "turnback", label: "Wrap up in Mr Sands' coat", to: "august" },
        { from: "august", label: "Thirty-nine years later", to: "now" },
        { from: "now", label: "Go through Otto's paintings", to: "paintings" },
        { from: "now", label: "Walk over the pass to the next valley", to: "garden" },
        { from: "paintings", label: "Walk over the pass to the next valley", to: "garden" },
        { from: "paintings", label: "Sit down with the letter", to: "decision" },
        { from: "garden", label: "Paint a new name on the bow", to: "relaunch", input: { var: "boat", placeholder: "Kittiwake" } },
        { from: "relaunch", label: "Back to the kitchen table", to: "decision" },
        { from: "decision", label: "Row Ida out to Heron Island", to: "rowout", when: [{ item: "kittiwake" }, { var: "ida", op: "gte", value: 5 }], lockedHint: "You'd need a boat, and Ida's forgiveness.", effects: [{ take: "kittiwake" }] },
        { from: "decision", label: "Keep the house, somehow", to: "keep", when: { var: "memory", op: "gte", value: 4 }, lockedHint: "You'd need to remember why it matters." },
        { from: "decision", label: "Sign the letter", to: "sold" },
      ],
    });

    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    await w.installTools("all");
    await w.table({
      key: "packing",
      title: "Packing List, Summer 1987",
      columns: [["Item"], ["For", "card"], ["Qty", "number"], ["Room", "select", ["Kitchen", "Boathouse", "Bedrooms", "Car"]], ["Packed", "check"]],
      rows: [
        ["First-aid kit (the big one)", "@frances", 1, "Car", true],
        ["Outboard spark plugs", "@daniel", 4, "Boathouse", true],
        ["Diaries, lined", "@clem", 2, "Bedrooms", true],
        ["Swimming cap (for the Heron swim)", "@clem", 1, "Bedrooms", false],
        ["Oil paint, cadmium yellow", "@otto", 6, "Boathouse", true],
        ["Running shoes", "@leo", 1, "Car", false],
        ["Presents nobody can afford", "@bee", 3, "Car", false],
      ],
    });
    await w.dictionary({
      key: "familywords",
      title: "Rook Family Words",
      language: "Rook family idiom",
      notes: "Words that only make sense at the Larches. Clem collected them in the back of her 1987 diary.",
      entries: [
        { word: "Heron-ready", pos: "adjective", senses: [["(of the lake) calm enough for the swim to Heron Island", "Is it Heron-ready? Ask Mr Sands.", ""]], card: "swim" },
        { word: "Bee train", pos: "noun", senses: ["the last train of the day", "a late arrival with presents"], card: "bee" },
        { word: "pantry law", pos: "noun", senses: ["a rule carved inside the pantry door"], card: "rules" },
        { word: "Otto-weather", pos: "noun", senses: ["grey in the middle, bright at the edges; the weather she painted"], card: "otto" },
        { word: "Sands says", pos: "phrase", senses: ["it's certain; don't argue"], card: "sands" },
        { word: "the long bathroom", pos: "noun", senses: ["the queue for the Larches' only bathroom"], card: "larches" },
        { word: "jettying", pos: "verb", senses: ["sitting on the end of the jetty doing nothing, on purpose"], card: "boathouse" },
        { word: "kittiwaked", pos: "adjective", senses: ["taken by a family member and never, ever admitted"], card: "kittiwake" },
      ],
    });
    await w.embed({
      key: "postcard",
      title: "Postcard from Aldermere, 1987",
      caption: "Otto's postcard to the whole family, sent the week the Kittiwake went missing.",
      svg: `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="500" viewBox="0 0 800 500">
        <defs><linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fcd9a8"/><stop offset="1" stop-color="#f6efe0"/></linearGradient>
        <linearGradient id="lake" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5b8fa8"/><stop offset="1" stop-color="#2c5770"/></linearGradient></defs>
        <rect width="800" height="500" fill="#fbf6ea"/><rect x="18" y="18" width="764" height="464" fill="url(#sky)" stroke="#8b5e34" stroke-width="3"/>
        <path d="M18 260 C150 170 260 210 380 180 C500 150 600 200 782 170 L782 300 L18 300 Z" fill="#6b8f5e"/>
        <path d="M18 285 C200 240 330 270 470 240 C600 215 700 250 782 235 L782 300 L18 300 Z" fill="#4f7446"/>
        <rect x="18" y="295" width="764" height="187" fill="url(#lake)"/>
        <ellipse cx="560" cy="330" rx="70" ry="14" fill="#3f5e3a"/>
        ${[0, 1, 2].map((i) => `<path d="M${535 + i * 22} 330 l12 -54 l12 54 z" fill="#1f3b2a"/>`).join("")}
        <rect x="120" y="340" width="220" height="10" fill="#8b5e34"/>${[0, 1, 2, 3, 4].map((i) => `<rect x="${130 + i * 48}" y="350" width="6" height="40" fill="#6b4423"/>`).join("")}
        <path d="M600 420 q20 -14 40 0 t40 0" stroke="#e6f1f5" stroke-width="3" fill="none" opacity=".6"/>
        <text x="60" y="90" font-family="Georgia, serif" font-style="italic" font-size="30" fill="#6b4423">Greetings from</text>
        <text x="60" y="150" font-family="Georgia, serif" font-weight="bold" font-size="64" fill="#8b3a1a" letter-spacing="6">ALDERMERE</text>
        <rect x="660" y="40" width="90" height="110" fill="#fbf6ea" stroke="#8b5e34" stroke-dasharray="6 4" stroke-width="2"/>
        <text x="705" y="105" text-anchor="middle" font-family="Georgia, serif" font-size="26" fill="#8b3a1a">1987</text>
        <text x="400" y="470" text-anchor="middle" font-family="Georgia, serif" font-size="16" fill="#e6f1f5" font-style="italic">Heron Island from the jetty · painted weather, real cold</text>
      </svg>`,
    });
    await w.soundscape({
      key: "summersounds",
      title: "Aldermere Summers",
      scenes: [
        { name: "Morning on the Jetty", category: "Nature", layers: [["stream", 0.4], ["birds", 0.5], ["wind", 0.15]] },
        { name: "Rain at the Larches", category: "Settlements", layers: [["rain", 0.6], ["fire", 0.3], ["hum", 0.05]] },
        { name: "Night Swim", category: "Nature", layers: [["crickets", 0.5], ["frogs", 0.3], ["stream", 0.3]] },
        { name: "The Heron on a Saturday", category: "Community", layers: [["crowd", 0.5], ["fire", 0.2]] },
      ],
      pads: [["Splash", "splash"], ["Screen door", "creak"], ["Church bell", "bell"], ["Whoosh", "whoosh"], ["Knock", "knock"], ["Sparkle", "sparkle"]],
    });
    await w.tradeNetwork({
      key: "errands",
      title: "Valley Errands, 1987",
      goods: [
        { id: "milk", name: "Milk", icon: "milk", price: 1, color: "#f5f5f4" },
        { id: "papers", name: "Newspapers", icon: "newspaper", price: 0.5, color: "#d6d3d1" },
        { id: "icecream", name: "Ice creams", icon: "ice-cream-cone", price: 1.5, color: "#fbcfe8", seasons: [0.5, 2, 0.8, 0.1] },
        { id: "fish", name: "Lake trout", icon: "fish", price: 3, color: "#93c5fd" },
        { id: "petrol", name: "Outboard petrol", icon: "fuel", price: 2, color: "#f97316" },
      ],
      markets: [
        { id: "m-larches", name: "The Larches", at: [420, 300], card: "larches", demand: { milk: 3, papers: 1, icecream: 3, fish: 1, petrol: 1 } },
        { id: "m-shop", name: "Fennick village shop", at: [100, 120], card: "fennick", supply: { icecream: 6, papers: 1 }, demand: { milk: 1 } },
        { id: "m-farm", name: "The Fennick farm", at: [100, 460], card: "ida", supply: { milk: 6 }, demand: { papers: 1 } },
        { id: "m-halt", name: "Fennick Halt", at: [420, 60], card: "halt", supply: { papers: 4 } },
        { id: "m-slip", name: "Sands's slipway", at: [760, 300], card: "sands", supply: { petrol: 3, fish: 2 }, demand: { icecream: 1 } },
        { id: "m-boathouse", name: "The Boathouse", at: [640, 520], card: "boathouse", demand: { petrol: 1 } },
      ],
      routes: [
        ["m-halt", "m-shop", 1, 0.01],
        ["m-shop", "m-larches", 1, 0.02],
        ["m-farm", "m-larches", 1, 0.02],
        ["m-slip", "m-larches", 1, 0.05],
        ["m-slip", "m-boathouse", 1, 0.03],
        ["m-larches", "m-boathouse", 1, 0],
      ],
    });
    await w.conversation({
      key: "willtable",
      title: "Kitchen Table, September 1999",
      lines: [
        ["frances", "There are no clocks in it. She put that in the will. 'No clocks.'"],
        ["bee", "That's not a legal term, Fran."],
        ["frances", "Neither is 'the one who swam first gets the house'."],
        ["clem", "She didn't write that."],
        ["frances", "She wrote your name, Clem. It amounts to the same thing."],
        ["leo", "I'll race you for it."],
        ["clem", "You'd lose, Leo. You always lose to the lake."],
      ],
    });
    await w.worldGraph({ key: "familygraph", title: "The Rooks and Their Lake (graph)", hideTypes: ["Topic"], hideDocs: true });
    await w.clocks({
      key: "summer87",
      title: "Summer of 1987",
      clocks: [
        { name: "The swim to Heron Island", segments: 4, filled: 4, color: "#7dd3fc", card: "swim", note: "Clem did it first." },
        { name: "The Kittiwake goes missing", segments: 4, filled: 3, color: "#16a34a", card: "kittiwake" },
        { name: "Otto finishes canvas 211", segments: 6, filled: 5, color: "#fcd34d", card: "paintings" },
        { name: "Leo forgives the lake", segments: 8, filled: 1, color: "#f87171", card: "leo" },
      ],
    });
    w.appendBlocks("weather", [{ title: "Lake moods", tool: "radar-chart", data: radarData("#5b8fa8", [["Calm", 6], ["Wind", 5], ["Rain", 7], ["Cold", 9], ["Mist", 6], ["Sun", 4]]) }]);
    await w.chat({
      key: "lakechat",
      title: "Chat: The Larches Family Group, June 2026",
      skin: "messenger",
      name: "The Larches 🏡",
      members: ["clem", "ida", "frances", "daniel", "leo"],
      pov: "clem",
      theme: "light",
      accent: "#5b8fa8",
      messages: [
        ["system", "Clem added Ida, Frances, Daniel and Leo"],
        ["day", "Saturday 13 June 2026"],
        ["clem", "Made it. Otto's key still works. The pantry door still has the rules on it, including mine.", { id: "arrive", time: "08:12" }],
        ["frances", "Did you check the fuse box before you switched the immersion on? Instructions are in the kitchen drawer, second from the left.", { id: "fuse", reply: "arrive", time: "08:15" }],
        ["clem", "Morning, Mum. Yes. Love you.", { reply: "fuse", time: "08:16", react: { "❤️": ["frances"] } }],
        ["daniel", "Is the boathouse still standing?", { id: "boathouse", time: "08:31" }],
        ["clem", "Just about. Something is definitely dead under the floor. It's August in there already.", { reply: "boathouse", time: "08:40", react: { "😂": ["leo", "ida"] } }],
        ["leo", "Ran the Saddleback. 41 minutes. Tell the lake.", { id: "run", time: "09:02" }],
        ["clem", "The lake says nobody asked, Leo.", { reply: "run", time: "09:05", react: { "😂": ["ida", "daniel"] } }],
        ["clem", "Also. There's a letter from an estate agent on the mat. It's a very good offer.", { id: "offer", time: "19:47" }],
        ["frances", "How good?", { reply: "offer", time: "19:49" }],
        ["clem", "Good enough that nobody would blame us.", { time: "19:50" }],
        ["leo", "This message was deleted", { deleted: true, time: "19:52" }],
        ["leo", "Ignore that. Don't sell it. Not yet.", { time: "19:53", react: { "🫂": ["clem"] } }],
        ["daniel", "Whatever you decide, love, the outboard spark plugs are in the tin marked BISCUITS.", { time: "20:04", react: { "❤️": ["clem", "frances"] } }],
        ["ida", "Come down to the jetty. The heron's out. I saw it first, so I'm choosing supper.", { id: "heron", time: "20:15" }],
        ["clem", "You always see it first.", { reply: "heron", time: "20:16", react: { "❤️": ["ida"] } }],
        ["frances", "She'll choose fish pie. She has chosen fish pie since 1987.", { time: "20:18" }],
        ["ida", "Fish pie.", { time: "20:18", status: "read", react: { "😂": ["leo", "daniel", "clem"] } }],
      ],
    });
    w.appendBlocks("larches", [{ title: "The family chat", embed: "lakechat", i18n: { id: "Grup keluarga" } }]);
    w.toolsTour("guide", {
      notes: {
        chat: "The family group chat from the summer of deciding, where the estate agent's offer lands between fuse boxes and fish pie.",
        embed: "An SVG postcard from the world's media.",
      },
    });

    const r = await w.finish({
      wiki: {
        visibility: "unlisted",
        layout: "traditional",
        title: "Summers at Aldermere",
        description: "A family, a lake house, and three summers that changed it.",
        featured: ["clem", "otto", "larches", "summer1987"],
        banner: true,
      },
    });
    return { worldId: w.worldId, ...r };
  },
};

export default def;
