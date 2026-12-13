// Sample world — Mystery & crime kit: "The Lockhaven Casebook" (original content).
import { installTool } from "~/features/tools/catalog.server";
import { SampleWorld, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

const radar = (color: string, axes: Array<[string, number]>) => ({ max: 10, color, axes: axes.map(([label, value], i) => ({ id: `a${i}`, label, value })) });
const suspicion = (motive: number, means: number, opportunity: number, temper: number, secrets: number) =>
  radar("#fcd34d", [["Motive", motive], ["Means", means], ["Opportunity", opportunity], ["Temper", temper], ["Secrets", secrets]]);

// Bahasa Indonesia: shared property labels / select option labels (canonical English values stay the same).
const ID_ROLE = { name: "Peran", options: { Detective: "Detektif", Suspect: "Tersangka", Victim: "Korban", Witness: "Saksi", Culprit: "Pelaku", Ally: "Sekutu", Bystander: "Pihak luar" } };
const ID_STATUS = { name: "Status", options: { Alive: "Hidup", Deceased: "Meninggal", Missing: "Hilang", "In custody": "Ditahan" } };
const ID_RELIABILITY = { name: "Keandalan", options: { Solid: "Kuat", Circumstantial: "Tidak langsung", Misleading: "Menyesatkan", Planted: "Ditanam" } };
const ID_CLUE = (chapter: number) => ({ "Found at": { name: "Ditemukan di" }, "Points to": { name: "Mengarah ke" }, Reliability: ID_RELIABILITY, "Revealed in": { name: "Terungkap di", value: `Bab ${chapter}` } });
const ID_EVENT = { When: { name: "Kapan" }, Where: { name: "Di mana" }, Who: { name: "Siapa" } };

const LOCK_SKETCH = `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="450" viewBox="0 0 800 450">
  <rect width="800" height="450" fill="#efe6d2"/>
  <g stroke="#3b2f26" stroke-width="3" fill="none">
    <rect x="160" y="120" width="480" height="210"/>
    <path d="M160 120 L220 225 L160 330 M640 120 L580 225 L640 330"/>
    <path d="M150 105 H650" stroke-dasharray="4 8"/>
    <rect x="660" y="60" width="90" height="70"/>
    <path d="M40 360 H760"/>
  </g>
  <g font-family="Courier New, monospace" font-size="18" fill="#3b2f26">
    <text x="330" y="235">LOCK CHAMBER</text>
    <text x="664" y="52">lock-house</text>
    <text x="160" y="96">railing (glove here ×)</text>
    <text x="300" y="390">towpath: tyre marks, one car</text>
    <text x="40" y="40">T. Finch · 14.xi.53 · not to scale</text>
  </g>
  <text x="420" y="118" font-family="Courier New, monospace" font-size="28" fill="#b91c1c">×</text>
</svg>`;

const POLAROID = `<svg xmlns="http://www.w3.org/2000/svg" width="300" height="340" viewBox="0 0 300 340">
  <rect width="300" height="340" fill="#f5f5f4"/>
  <rect x="18" y="18" width="264" height="240" fill="#1f2937"/>
  <path d="M18 200 Q150 160 282 200 V258 H18Z" fill="#475569"/>
  <circle cx="220" cy="80" r="10" fill="#fde68a"/>
  <path d="M60 130 H240" stroke="#94a3b8" stroke-width="4"/>
  <text x="150" y="300" text-anchor="middle" font-family="Courier New, monospace" font-size="16" fill="#44403c">Lock 9 · 06:40</text>
</svg>`;

const def: SampleDef = {
  kit: "mystery",
  name: "The Lockhaven Casebook",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "mystery",
      name: "The Lockhaven Casebook",
      description: "A mill heir drowned in a canal lock, a glove on the railing, and an inspector who doesn't trust tidy answers.",
      genres: ["Mystery"],
      palette: { hue: 200, sat: 28, light: 52, dark: 10, motif: "grid", font: "Courier New, monospace" },
      theme: "harbor",
      iconGlyph: "L",
    });
    await w.languages(["id"]);
    await w.vocabulary("id", {
      card: { one: "Berkas", many: "Berkas" },
      wiki: { one: "Arsip Kasus", many: "Arsip Kasus" },
      canvas: { one: "Papan Bukti", many: "Papan Bukti" },
      tree: { one: "Jaringan Tersangka", many: "Jaringan Tersangka" },
    });
    await installTool(w.worldId, "tool_radar-chart");

    await w.cards([
      // ── People ──
      {
        key: "julian",
        title: "Julian Ashcombe",
        i18n: {
          id: {
            props: { Role: ID_ROLE, Status: ID_STATUS, Alibi: { name: "Alibi" }, Motive: { name: "Motif" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Tiga puluh delapan tahun, pewaris [[company]], dan menurut semua orang pria paling memikat di [[ball]], sampai dia pergi pukul 23.40 lalu ditemukan di [[lock9]] saat fajar." },
              "What they know": { title: "Yang diketahui", text: "Di minggu terakhirnya, Julian menghabiskan tiga malam di ruang pembukuan pabrik bersama buku besar dana perwalian. Dia bilang kepada [[cordelia]] bahwa dia *menemukan lubang yang cukup lebar untuk dilewati tongkang*." },
              "What they hide": { title: "Yang disembunyikan", text: "!secret Dia sudah membuat janji dengan [[penhallow]] di rumah jaga pintu air pukul dua, berdua saja, untuk memberinya satu kesempatan menjelaskan isi buku besar itu sebelum dia melapor ke polisi." },
            },
          },
        },
        aliases: ["Julian"],
        type: "Character",
        folder: "People",
        props: { Role: "Victim", Status: "Deceased" },
        blocks: [
          { title: "Overview", text: "Thirty-eight, heir to [[company]], and by every account the most charming man at [[ball]], until he left it at 11:40 p.m. and was found in [[lock9]] at dawn." },
          { title: "What they know", text: "In his last week Julian spent three nights in the mill's counting house with the trust ledgers. He told [[cordelia]] he'd *found a hole you could sail a barge through*." },
          { title: "What they hide", text: "!secret He had arranged to meet [[penhallow]] at the lock-house at two, alone, to give him one chance to explain the ledgers before going to the police." },
        ],
      },
      {
        key: "kettering",
        title: "DI Rosalind Kettering",
        i18n: {
          id: {
            title: "Inspektur Rosalind Kettering",
            aliases: ["Kettering", "Sang Inspektur"],
            props: { Role: ID_ROLE, Status: ID_STATUS, Alibi: { name: "Alibi" }, Motive: { name: "Motif", value: "Kebenaran. Dan supaya Superintendent berhenti menyebutnya 'si juru ketik'." } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Inspektur Detektif di [[police]], dan perempuan pertama di Lockhaven yang memegang pangkat itu. Metodis, sabar, dan mustahil didesak." },
              "What they know": { title: "Yang diketahui", text: "Bahwa jawaban yang rapi biasanya jawaban yang sudah dirapikan seseorang." },
              "What they hide": { title: "Yang disembunyikan", text: "Dia membuka kembali [[coldcase]] di luar jam dinasnya pada 1951 dan diperintahkan berhenti. Dia menyimpan salinannya." },
            },
          },
        },
        aliases: ["Kettering", "the Inspector"],
        type: "Character",
        folder: "People",
        props: { Role: "Detective", Status: "Alive", Motive: "The truth. Also, for the Superintendent to stop calling her 'the typist'." },
        blocks: [
          { title: "Overview", text: "Detective Inspector with the [[police]], and the first woman in Lockhaven to hold the rank. Methodical, patient and impossible to hurry." },
          { title: "What they know", text: "That the tidy answer is usually the one somebody has tidied." },
          { title: "What they hide", text: "She reopened the [[coldcase]] on her own time in 1951 and was ordered to stop. She kept a copy." },
        ],
      },
      {
        key: "finch",
        title: "DS Tobias Finch",
        i18n: {
          id: {
            title: "Sersan Tobias Finch",
            props: { Role: ID_ROLE, Status: ID_STATUS, Alibi: { name: "Alibi" }, Motive: { name: "Motif" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Sersan Detektif, empat puluh satu tahun, bertubuh besar dan berhati lembut, tumbuh besar tiga jalan dari pabrik. Hafal nama setiap awak tongkang di kanal." },
              "What they know": { title: "Yang diketahui", text: "Semua orang mau bicara kepada Finch. Sesudahnya, tak ada yang ingat sebanyak apa yang sudah mereka ceritakan." },
            },
          },
        },
        aliases: ["Finch"],
        type: "Character",
        folder: "People",
        props: { Role: "Ally", Status: "Alive" },
        blocks: [
          { title: "Overview", text: "Detective Sergeant, large and gentle, forty-one, grew up three streets from the mill. Knows every bargee on the canal by name." },
          { title: "What they know", text: "Everyone talks to Finch. Nobody remembers afterwards how much they told him." },
        ],
      },
      {
        key: "cordelia",
        title: "Cordelia Ashcombe",
        i18n: {
          id: {
            props: {
              Role: ID_ROLE,
              Status: ID_STATUS,
              Alibi: { name: "Alibi", value: "Di pesta dansa sepanjang malam, lalu pulang dan tidur." },
              Motive: { name: "Motif", value: "Kematian Julian menjadikannya satu-satunya pewaris pabrik." },
            },
            blocks: {
              Overview: { title: "Ringkasan", text: "Tiga puluh empat tahun. Dialah yang sebenarnya menjalankan [[company]], sementara kakaknya sibuk memikat para investor." },
              "Suspicion profile": { title: "Profil kecurigaan" },
              "What they know": { title: "Yang diketahui", text: "Lebih banyak soal keuangan pabrik daripada siapa pun yang masih hidup, kecuali satu orang." },
              "What they hide": { title: "Yang disembunyikan", text: "Dia meninggalkan [[ball]] pukul setengah satu dini hari menuju [[weavers]] dan baru pulang pukul empat. ||Dia bersama [[pryce]], menyerahkan buku-buku pesanan pabrik supaya serikat bisa melawan kabar rencana penjualan itu.||" },
            },
          },
        },
        aliases: ["Cordelia"],
        type: "Character",
        folder: "People",
        props: { Role: "Suspect", Status: "Alive", Alibi: "At the ball all night, then home to bed.", Motive: "Julian's death leaves her sole heir to the mill." },
        blocks: [
          { title: "Overview", text: "Thirty-four. The one who actually runs [[company]] while her brother charmed the investors." },
          { title: "Suspicion profile", tool: "radar-chart", data: suspicion(8, 5, 6, 4, 9) },
          { title: "What they know", text: "More about the mill's money than anyone alive, except one person." },
          { title: "What they hide", text: "She left [[ball]] at half past midnight for [[weavers]] and didn't come home until four. ||She was with [[pryce]], handing him the mill's order books so the union could fight the rumoured sale.||" },
        ],
      },
      {
        key: "pryce",
        title: "Edmund Pryce",
        i18n: {
          id: {
            props: {
              Role: ID_ROLE,
              Status: ID_STATUS,
              Alibi: { name: "Alibi", value: "Rapat serikat di Weavers' Hall sampai pukul 1 dini hari, lalu 'jalan kaki pulang'." },
              Motive: { name: "Motif", value: "Penjualan pabrik akan membuat empat ratus penenun kehilangan pekerjaan." },
            },
            blocks: {
              Overview: { title: "Ringkasan", text: "Mandor pabrik sekaligus sekretaris serikat pekerja. Suaranya besar, tangannya besar, dan dia pernah menulis surat untuk Julian yang terdengar sangat buruk kalau dibaca di siang hari ([[threat]])." },
              "Suspicion profile": { title: "Profil kecurigaan" },
              "What they know": { title: "Yang diketahui", text: "Bahwa Julian *tidak* akan menjual. Julian sendiri yang bilang begitu kepadanya sehari sebelum meninggal." },
              "What they hide": { title: "Yang disembunyikan", text: "Di mana dia sebenarnya berada antara pukul satu dan empat pagi (bersama [[cordelia]])." },
            },
          },
        },
        aliases: ["Pryce"],
        type: "Character",
        folder: "People",
        props: { Role: "Suspect", Status: "Alive", Alibi: "Union meeting at Weavers' Hall until 1 a.m., then 'walked home'.", Motive: "A sale of the mill would put four hundred weavers out of work." },
        blocks: [
          { title: "Overview", text: "Mill foreman and union secretary. Big voice, big hands, and a letter to Julian that reads very badly in daylight ([[threat]])." },
          { title: "Suspicion profile", tool: "radar-chart", data: suspicion(7, 8, 5, 8, 6) },
          { title: "What they know", text: "That Julian was *not* selling. Julian told him so the day before he died." },
          { title: "What they hide", text: "Where he really was between one and four in the morning (with [[cordelia]])." },
        ],
      },
      {
        key: "margot",
        title: "Margot Lune",
        i18n: {
          id: {
            props: {
              Role: ID_ROLE,
              Status: ID_STATUS,
              Alibi: { name: "Alibi", value: "Bernyanyi di Blue Lantern sampai pukul 01.40." },
              Motive: { name: "Motif", value: "Julian mengakhiri hubungan gelap mereka seminggu sebelumnya." },
            },
            blocks: {
              Overview: { title: "Ringkasan", text: "Penyanyi utama di [[lantern]]. Kekasih Julian selama dua tahun, dan rahasia yang paling tidak rahasia di kota ini." },
              "Suspicion profile": { title: "Profil kecurigaan" },
              "What they know": { title: "Yang diketahui", text: "Bahwa di minggu terakhirnya Julian takut pada seseorang, dan orang itu bukan dirinya." },
              "What they hide": { title: "Yang disembunyikan", text: "Sepasang sarung tangan hijau itu hadiah dari Julian. Dia meninggalkan keduanya di ruang penitipan mantel di [[ball]]. Setidaknya begitulah yang dia kira." },
            },
          },
        },
        aliases: ["Margot"],
        type: "Character",
        folder: "People",
        props: { Role: "Suspect", Status: "Alive", Alibi: "Singing at the Blue Lantern until 1:40 a.m.", Motive: "Julian ended their affair the week before." },
        blocks: [
          { title: "Overview", text: "Headline singer at [[lantern]]. Julian's lover for two years, and the city's worst-kept secret." },
          { title: "Suspicion profile", tool: "radar-chart", data: suspicion(7, 3, 2, 6, 5) },
          { title: "What they know", text: "That Julian was frightened of someone in his last week, and it wasn't her." },
          { title: "What they hide", text: "The green gloves were a present from Julian. She left both of them in the cloakroom at [[ball]]. So she thought." },
        ],
      },
      {
        key: "penhallow",
        title: "Arthur Penhallow",
        i18n: {
          id: {
            props: {
              Role: ID_ROLE,
              Status: ID_STATUS,
              Alibi: { name: "Alibi", value: "Meninggalkan pesta dansa tengah malam; sudah di ranjang pukul setengah satu (kata pengurus rumahnya)." },
              Motive: { name: "Motif", value: "Tidak diketahui." },
            },
            blocks: {
              Overview: { title: "Ringkasan", text: "Enam puluh tahun, pengacara keluarga Ashcombe selama tiga puluh tahun sekaligus pelaksana dana perwalian keluarga. Mengendarai sedan hitam tua yang salah satu lampu depannya mati dan selalu hendak dia perbaiki." },
              "What they know": { title: "Yang diketahui", text: "Segala hal tentang uang keluarga itu. Dia *begitu* suka membantu [[kettering]]." },
              "What they hide": { title: "Yang disembunyikan", text: "Sudah menggelapkan dana perwalian Ashcombe sejak 1946. Lubang di buku besar itu ulahnya. ||Dia menemui Julian di rumah jaga pintu air pukul dua dini hari. Lihat [[truth]].||" },
            },
          },
        },
        aliases: ["Penhallow"],
        type: "Character",
        folder: "People",
        props: { Role: "Bystander", Status: "Alive", Alibi: "Left the ball at midnight; in bed by half past (housekeeper).", Motive: "None known." },
        blocks: [
          { title: "Overview", text: "Sixty, solicitor to the Ashcombes for thirty years and executor of the family trust. Drives an old black saloon with one headlamp he keeps meaning to fix." },
          { title: "What they know", text: "Everything about the family's money. He is *so* helpful to [[kettering]]." },
          { title: "What they hide", text: "Has been skimming the Ashcombe trust since 1946. The hole in the ledgers is his. ||He met Julian at the lock-house at two a.m. See [[truth]].||", hidden: true },
        ],
      },
      {
        key: "hester",
        title: "Hester Coyle",
        i18n: {
          id: {
            props: { Role: ID_ROLE, Status: ID_STATUS, Alibi: { name: "Alibi", value: "Di rumah jaga pintu air sepanjang malam." }, Motive: { name: "Motif" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Penjaga [[lock9]] selama dua puluh dua tahun. Tidur tanpa melepas sepatu bot, siapa tahu tongkang datang lebih pagi." },
              "What they know": { title: "Yang diketahui", text: "Mendengar suara benda tercebur pukul 02.10 dan melihat sebuah mobil di jalan tepi kanal dengan **satu** lampu depan ([[keeper]])." },
              "What they hide": { title: "Yang disembunyikan", text: "Tidak ada. Hanya saja, belum ada yang benar-benar menanyainya dengan layak." },
            },
          },
        },
        aliases: ["Hester"],
        type: "Character",
        folder: "People",
        props: { Role: "Witness", Status: "Alive", Alibi: "In the lock-house all night." },
        blocks: [
          { title: "Overview", text: "Keeper of [[lock9]] for twenty-two years. Sleeps in her boots in case the barges come early." },
          { title: "What they know", text: "Heard a splash at ten past two and saw a car on the towpath with **one** headlamp ([[keeper]])." },
          { title: "What they hide", text: "Nothing. It's just that nobody has asked her properly yet." },
        ],
      },
      {
        key: "sol",
        title: "Solomon Achterberg",
        aliases: ["Sol"],
        type: "Character",
        folder: "People",
        props: { Role: "Witness", Status: "Alive", Alibi: "Behind the bar at the Blue Lantern until 3 a.m." },
        blocks: [
          { title: "Overview", text: "Barman at [[lantern]] for fifteen years. Tells the time by the band's setlist." },
          { title: "What they know", text: "[[margot]] sang until 1:40. He's certain: she always closes with the same song, and he always starts stacking chairs on the second verse." },
          { title: "What they hide", text: "That he drove Margot home himself at two, which would complicate things for a married man." },
        ],
      },
      {
        key: "winifred",
        title: "Winifred Ashcombe",
        aliases: ["Mrs Ashcombe"],
        type: "Character",
        folder: "People",
        props: { Role: "Bystander", Status: "Alive" },
        blocks: [
          { title: "Overview", text: "Seventy, matriarch of [[ashcombes]]. Receives visitors from a chaise in the morning room and has an opinion on everyone's hat." },
          { title: "What they know", text: "That [[penhallow]] asked her twice this year to sign papers without reading them." },
          { title: "What they hide", text: "She signed them." },
        ],
      },

      // ── Cases ──
      {
        key: "case9",
        title: "The Drowning at Lock Nine",
        i18n: {
          id: {
            title: "Kasus Tenggelam di Pintu Air Sembilan",
            props: {
              Victim: { name: "Korban" },
              "Lead investigator": { name: "Penyidik utama" },
              Suspects: { name: "Tersangka" },
              Status: { name: "Status", options: { Open: "Terbuka", Solved: "Terpecahkan", Cold: "Mandek" } },
            },
            blocks: {
              "The crime": { title: "Kejahatan", text: "Dini hari 14 November 1953, [[julian]] tercebur ke air di [[lock9]]. Pintu air itu dikuras pukul enam untuk pemeriksaan; [[hester]] menemukannya tergeletak di ambang batu ([[found]])." },
              Investigation: {
                title: "Penyelidikan",
                text: "- Waktu kematian dipastikan lewat [[watch]] dan [[keeper]]\n- [[glove]] menunjuk ke [[margot]], nyaris terlalu rapi\n- [[threat]] menunjuk ke [[pryce]]\n- [[ticket]] dan [[ledger]] menunjuk ke arah yang belum dilirik siapa pun",
              },
              Solution: { title: "Pemecahan", text: "[[penhallow]], dengan engkol mobilnya sendiri. Rekonstruksi lengkapnya ada di [[truth]]." },
            },
          },
        },
        type: "Case",
        folder: "Case files",
        props: { Victim: "@julian", "Lead investigator": "@kettering", Suspects: ["@cordelia", "@pryce", "@margot"], Status: "Open" },
        blocks: [
          { title: "The crime", text: "In the small hours of 14 November 1953, [[julian]] went into the water at [[lock9]]. The lock was drained for inspection at six; [[hester]] found him on the sill ([[found]])." },
          {
            title: "Investigation",
            text: "- Time of death fixed by [[watch]] and [[keeper]]\n- [[glove]] points at [[margot]], almost too neatly\n- [[threat]] points at [[pryce]]\n- [[ticket]] and [[ledger]] point somewhere nobody is looking yet",
          },
          { title: "Solution", text: "[[penhallow]], with the starting handle of his own car. Full reconstruction in [[truth]].", hidden: true },
        ],
      },
      {
        key: "coldcase",
        title: "The Ashcombe Trust Irregularities",
        type: "Case",
        folder: "Case files",
        props: { Status: "Cold" },
        blocks: [
          { title: "The crime", text: "In 1947 a clerk at [[company]] reported £2,000 missing from the family trust. The clerk was dismissed and the file closed within a month." },
          { title: "Investigation", text: "Signed off by a superintendent of the [[police]] who retired the following spring. [[kettering]] reopened it in 1951 and was told to stop." },
          { title: "Solution", text: "!secret The same hand as the initials on [[ledger]]." },
        ],
      },

      // ── Clues ──
      {
        key: "watch",
        title: "Julian's Pocket Watch",
        i18n: {
          id: {
            title: "Jam Saku Julian",
            props: ID_CLUE(1),
            blocks: {
              Description: { title: "Deskripsi", text: "Jam saku perak bertutup separuh, berhenti pada pukul 2.14 ketika air merembes ke mesinnya." },
              "What it really means": { title: "Makna sebenarnya", text: "Menetapkan waktu kejadian dengan selisih paling banyak empat menit dari bunyi ceburan yang didengar [[hester]]. Siapa pun yang punya alibi kuat untuk pukul 02.00 sampai 02.20 bisa dicoret." },
            },
          },
        },
        type: "Physical",
        folder: "Evidence",
        icon: "watch",
        props: { "Found at": "@lock9", Reliability: "Solid", "Revealed in": "Chapter 1" },
        blocks: [
          { title: "Description", text: "Silver half-hunter, stopped at 2:14 when the water reached the movement." },
          { title: "What it really means", text: "Fixes the time to within four minutes of [[hester]]'s splash. Anyone with a solid alibi for 2:00 to 2:20 is out." },
        ],
      },
      {
        key: "glove",
        title: "The Green Glove",
        i18n: {
          id: {
            title: "Sarung Tangan Hijau",
            props: ID_CLUE(1),
            blocks: {
              Description: { title: "Deskripsi", text: "Sebelah sarung tangan wanita dari kulit kambing muda berwarna hijau botol, tersangkut di pagar besi gerbang pintu air. Bermonogram *M.L.*" },
              "What it really means": { title: "Makna sebenarnya", text: "Margot menitipkan kedua sarung tangannya di ruang penitipan mantel di [[ball]] dan pergi tanpa membawanya. ||Seseorang yang mengambil mantelnya lewat tengah malam ikut membawa sebelah di dalam lengan mantelnya.||" },
            },
          },
        },
        type: "Physical",
        folder: "Evidence",
        icon: "hand",
        props: { "Found at": "@lock9", "Points to": ["@margot"], Reliability: "Planted", "Revealed in": "Chapter 1" },
        blocks: [
          { title: "Description", text: "A lady's glove in bottle-green kid, hooked on the lock gate's iron railing. Monogrammed *M.L.*" },
          { title: "What it really means", text: "Margot checked both gloves into the cloakroom at [[ball]] and left without them. ||Someone who collected his coat after midnight carried one away in his sleeve.||" },
        ],
      },
      {
        key: "ledger",
        title: "The Torn Ledger Page",
        i18n: {
          id: {
            title: "Halaman Buku Besar yang Robek",
            props: ID_CLUE(3),
            blocks: {
              Description: { title: "Deskripsi", text: "Selembar halaman dari buku besar dana perwalian Ashcombe, dijahitkan ke lapisan dalam mantel Julian. Tiga penarikan dilingkari pensil. Ditemukan saat [[lining]]." },
              "What it really means": { title: "Makna sebenarnya", text: "Penarikan-penarikan yang dilingkari itu ikut ditandatangani oleh pelaksana dana perwalian. Hanya satu orang yang menandatangani sebagai pelaksana." },
            },
          },
        },
        type: "Document",
        folder: "Evidence",
        props: { "Found at": "@lock9", "Points to": ["@penhallow"], Reliability: "Solid", "Revealed in": "Chapter 3" },
        blocks: [
          { title: "Description", text: "A page from the Ashcombe trust ledger, stitched into the lining of Julian's overcoat. Three withdrawals circled in pencil. Found in [[lining]]." },
          { title: "What it really means", text: "The circled withdrawals are countersigned by the trust's executor. Only one man signs as executor." },
        ],
      },
      {
        key: "threat",
        title: "Pryce's Letter",
        i18n: {
          id: {
            title: "Surat Pryce",
            props: ID_CLUE(1),
            blocks: {
              Description: { title: "Deskripsi", text: "*Kalau Anda mengkhianati kami, Tuan Ashcombe, Anda akan menyesalinya seumur hidup.* Ditandatangani E. Pryce, bertanggal 2 November. Ditemukan di meja Julian di [[ashhouse]]." },
              "What it really means": { title: "Makna sebenarnya", text: "Ditulis sebelum Julian memberi tahu [[pryce]] bahwa dia tidak akan menjual. Pryce minta maaf keesokan harinya, di depan seluruh pekerja lantai tenun." },
            },
          },
        },
        type: "Red herring",
        folder: "Evidence",
        props: { "Found at": "@ashhouse", "Points to": ["@pryce"], Reliability: "Misleading", "Revealed in": "Chapter 1" },
        blocks: [
          { title: "Description", text: "*If you sell us out, Mr Ashcombe, you'll regret it the rest of your life.* Signed E. Pryce, dated 2 November. Found in Julian's desk at [[ashhouse]]." },
          { title: "What it really means", text: "Written before Julian told [[pryce]] he wasn't selling. Pryce apologised the next day, in front of the whole weaving floor." },
        ],
      },
      {
        key: "keeper",
        title: "The Lock-keeper's Account",
        i18n: {
          id: {
            title: "Kesaksian Penjaga Pintu Air",
            props: ID_CLUE(1),
            blocks: {
              Description: { title: "Deskripsi", text: "[[hester]] terbangun pukul 02.10 oleh bunyi ceburan, *berat, seperti karung batu bara*. Dari jendelanya dia melihat sebuah mobil di jalan tepi kanal, berjalan mundur, dengan satu lampu saja." },
              "What it really means": { title: "Makna sebenarnya", text: "Tak ada awak tongkang yang menyetir mobil. Seseorang datang naik mobil. ||Sedan milik [[penhallow]] hanya punya satu lampu depan.||" },
            },
          },
        },
        type: "Testimony",
        folder: "Evidence",
        props: { "Found at": "@lock9", "Points to": [], Reliability: "Solid", "Revealed in": "Chapter 1" },
        blocks: [
          { title: "Description", text: "[[hester]] woke at 2:10 to a splash, *heavy, like a sack of coal*. From her window she saw a motorcar on the towpath, reversing, with a single lamp." },
          { title: "What it really means", text: "Nobody on the barges drives. Somebody came by car. ||[[penhallow]]'s saloon has one headlamp.||" },
        ],
      },
      {
        key: "ticket",
        title: "Cloakroom Ticket No. 44",
        i18n: {
          id: {
            title: "Karcis Penitipan Mantel No. 44",
            props: ID_CLUE(2),
            blocks: {
              Description: { title: "Deskripsi", text: "Potongan karcis penitipan mantel berwarna merah muda dari [[ball]], dipungut [[finch]] dari selokan dekat pintu samping [[ashhouse]]." },
              "What it really means": { title: "Makna sebenarnya", text: "Gadis penjaga ruang penitipan ingat nomor 44: mantel pria warna hitam, diambil sekitar tengah malam, dengan sebelah sarung tangan wanita tersangkut di lengannya. ||Itu mantel Penhallow.||" },
            },
          },
        },
        type: "Document",
        folder: "Evidence",
        icon: "ticket",
        props: { "Found at": "@ashhouse", Reliability: "Circumstantial", "Revealed in": "Chapter 2" },
        blocks: [
          { title: "Description", text: "A pink cloakroom stub from [[ball]], fished out of the gutter by the side door of [[ashhouse]] by [[finch]]." },
          { title: "What it really means", text: "The cloakroom girl remembers 44: a man's black overcoat, collected around midnight, with a lady's glove caught in the sleeve. ||It was Penhallow's coat.||" },
        ],
      },

      // ── Places ──
      {
        key: "lockhaven",
        title: "Lockhaven",
        type: "Place",
        blocks: [
          { title: "Overview", text: "A mill city built on a staircase of canal locks, where the smoke never quite lifts and everybody knows whose chimney is whose." },
          { title: "Layout", text: "Two canals, the Mill Race and the Old Sluice, cross the Tanner's Cut in the middle of town. The railway slices through everything on a long diagonal." },
          { title: "Who comes here", text: "Weavers, bargees, mill money and, since November, the newspapers." },
        ],
      },
      {
        key: "lock9",
        title: "Lock Nine",
        i18n: {
          id: {
            title: "Pintu Air Sembilan",
            props: { "Part of": { name: "Bagian dari" } },
            blocks: {
              Overview: { title: "Ringkasan", text: "Tempat Old Sluice bertemu Tanner's Cut: pintu air yang dalam, sebuah rumah jaga, dan jalan tepi kanal yang cukup lebar untuk dilalui mobil." },
              "Finch's sketch": { title: "Sketsa Finch", caption: "Digambar Sersan Finch pukul 06.40, 14 November." },
              Layout: { title: "Tata letak", text: "Gerbang atas, gerbang bawah, dan pagar besi tuang di sisi timur. Jendela rumah jaga menghadap lurus ke sepanjang jalan tepi kanal." },
              "Who comes here": { title: "Siapa yang datang ke sini", text: "[[hester]], para awak tongkang, dan siapa saja yang ingin menyeberangi kanal tanpa terlihat di jembatan." },
            },
          },
        },
        type: "Crime scene",
        icon: "anchor",
        props: { "Part of": "@lockhaven" },
        blocks: [
          { title: "Overview", text: "Where the Old Sluice meets the Tanner's Cut: a deep lock, a lock-house, and a towpath wide enough for a car." },
          { title: "Finch's sketch", media: { svg: LOCK_SKETCH, caption: "Sketched by DS Finch at 06:40 on 14 November." } },
          { title: "Layout", text: "Upper gate, lower gate, a cast-iron railing along the east side. The lock-house window looks straight down the towpath." },
          { title: "Who comes here", text: "[[hester]], bargees, and anyone who wants to cross the canal without being seen on the bridge." },
        ],
      },
      {
        key: "ashhouse",
        title: "Ashcombe House",
        type: "Residence",
        props: { "Part of": "@lockhaven" },
        blocks: [
          { title: "Overview", text: "A soot-black stone mansion on the hill above the mill, where [[winifred]] receives visitors and [[ball]] is held every November." },
          { title: "Layout", text: "Ballroom, morning room, and a cloakroom by the side door that nobody watches after midnight." },
        ],
      },
      {
        key: "mill",
        title: "Ashcombe Spinning Mill",
        type: "Business",
        props: { "Part of": "@lockhaven" },
        blocks: [
          { title: "Overview", text: "Four hundred looms and a counting house: the family fortune, the town's jobs, and the ledgers that got a man killed." },
          { title: "Who comes here", text: "[[pryce]]'s weavers at six, [[cordelia]] at seven, auditors never." },
        ],
      },
      {
        key: "lantern",
        title: "The Blue Lantern",
        type: "Business",
        props: { "Part of": "@lockhaven" },
        blocks: [
          { title: "Overview", text: "A basement jazz club under a pawnshop, lit blue, open until three." },
          { title: "Who comes here", text: "[[margot]] six nights a week, [[sol]] behind the bar, and Julian every Friday until he stopped coming." },
        ],
      },
      {
        key: "penoffice",
        title: "Penhallow & Sons, Solicitors",
        type: "Business",
        props: { "Part of": "@lockhaven" },
        blocks: [
          { title: "Overview", text: "Brass plate, three clerks, no sons. [[penhallow]] never married." },
          { title: "Layout", text: "Front office, strongroom, and a back yard where he keeps the car." },
        ],
      },
      {
        key: "weavers",
        title: "Weavers' Hall",
        type: "Hideout",
        props: { "Part of": "@lockhaven" },
        blocks: [
          { title: "Overview", text: "The union's meeting room above a chandler's. Locked at one. Not everyone leaves when the lights go out." },
          { title: "Who comes here", text: "[[pryce]]. And on the night of the ball, [[cordelia]]." },
        ],
      },

      // ── Events ──
      {
        key: "ball",
        title: "The Founders' Ball",
        i18n: {
          id: {
            title: "Pesta Dansa Para Pendiri",
            props: ID_EVENT,
            blocks: {
              "What happened": { title: "Apa yang terjadi", text: "Pesta dansa tahunan keluarga Ashcombe. Julian berdansa dengan semua orang, tidak bertengkar dengan siapa pun, lalu pergi pukul 23.40 sambil berkata dia *ada janji*." },
              "What the reader learns": { title: "Yang diketahui pembaca", text: "Semua orang pulang lebih awal. Tak seorang pun mau bilang kenapa." },
            },
          },
        },
        type: "Event",
        props: { When: "13 November 1953", Where: "@ashhouse", Who: ["@julian", "@cordelia", "@margot", "@penhallow", "@winifred"] },
        blocks: [
          { title: "What happened", text: "The Ashcombes' annual ball. Julian dances with everyone, argues with no one, and leaves at 11:40 saying he *has an appointment*." },
          { title: "What the reader learns", text: "Everybody left early. Nobody will say why." },
        ],
      },
      {
        key: "drowning",
        title: "The Drowning",
        type: "Crime",
        props: { When: "14 November 1953", Where: "@lock9", Who: ["@julian"] },
        blocks: [
          { title: "What happened", text: "Between 2:10 and 2:14 a.m., [[julian]] went into Lock Nine. There is a bruise on his temple that the water didn't cause." },
          { title: "What the reader learns", text: "It wasn't an accident, and it was quick." },
        ],
      },
      {
        key: "found",
        title: "The Body in the Lock",
        i18n: {
          id: {
            title: "Jenazah di Pintu Air",
            props: ID_EVENT,
            blocks: {
              "What happened": { title: "Apa yang terjadi", text: "Pukul 06.05 [[hester]] menguras pintu air untuk pemeriksaan tongkang dan menemukan Julian di ambang batu. [[kettering]] tiba pukul tujuh." },
              "What the reader learns": { title: "Yang diketahui pembaca", text: "[[watch]], [[glove]], dan [[keeper]], semuanya di bab pertama." },
            },
          },
        },
        type: "Discovery",
        props: { When: "14 November 1953", Where: "@lock9", Who: ["@hester", "@kettering", "@finch"] },
        blocks: [
          { title: "What happened", text: "At 6:05 [[hester]] drains the lock for the barge inspection and finds Julian on the sill. [[kettering]] arrives at seven." },
          { title: "What the reader learns", text: "[[watch]], [[glove]] and [[keeper]], all in the first chapter." },
        ],
      },
      {
        key: "interview",
        title: "Interview at the Blue Lantern",
        type: "Interview",
        props: { When: "14 November 1953", Where: "@lantern", Who: ["@kettering", "@margot", "@sol"] },
        blocks: [
          { title: "What happened", text: "[[kettering]] questions [[margot]] in the empty club at four in the afternoon. See the dialogue *Interview: Margot Lune*." },
          { title: "What the reader learns", text: "The glove was in the cloakroom. Whoever left it at the lock took it from there." },
        ],
      },
      {
        key: "lining",
        title: "The Coat Lining",
        i18n: {
          id: {
            title: "Lapisan Mantel",
            props: ID_EVENT,
            blocks: {
              "What happened": { title: "Apa yang terjadi", text: "Saat mengeringkan mantel Julian di radiator kantor polisi, [[finch]] merasakan ada kertas di lapisan dalamnya: [[ledger]]." },
              "What the reader learns": { title: "Yang diketahui pembaca", text: "Motifnya tak pernah soal cinta atau pabrik. Motifnya uang yang sudah lama raib." },
            },
          },
        },
        type: "Twist",
        props: { When: "15 November 1953", Who: ["@finch", "@kettering"] },
        blocks: [
          { title: "What happened", text: "Drying Julian's overcoat on a station radiator, [[finch]] feels paper in the lining: [[ledger]]." },
          { title: "What the reader learns", text: "The motive was never love or the mill. It was money that had already gone." },
        ],
      },
      {
        key: "truth",
        title: "What Really Happened",
        i18n: {
          id: {
            title: "Apa yang Sebenarnya Terjadi",
            props: ID_EVENT,
            blocks: {
              "What happened": {
                title: "Apa yang terjadi",
                text: "[[penhallow]] menyetir ke rumah jaga pintu air pukul dua untuk menemui [[julian]], yang memberinya waktu sampai pagi untuk mengaku. Mereka bertengkar di dekat pagar. Penhallow memukulnya dengan engkol mobil, dan Julian jatuh ke dalam pintu air. Saat melaju pergi, Penhallow mendapati sarung tangan Margot tersangkut di lengan mantelnya, lalu kembali dan menggantungnya di gerbang.",
              },
              "What the reader learns": { title: "Yang diketahui pembaca", text: "!secret Peran Penhallow semestinya *Pelaku*. Sengaja dibiarkan *Pihak luar* supaya arsip yang diterbitkan tidak membocorkan akhir cerita." },
            },
          },
        },
        type: "Twist",
        hidden: true,
        props: { When: "14 November 1953", Where: "@lock9", Who: ["@penhallow", "@julian"] },
        blocks: [
          {
            title: "What happened",
            text: "[[penhallow]] drove to the lock-house at two to meet [[julian]], who gave him until morning to confess. They argued at the railing. Penhallow struck him with the car's starting handle and Julian fell into the lock. Driving away, Penhallow found Margot's glove caught in his coat sleeve, went back, and hung it on the gate.",
          },
          { title: "What the reader learns", text: "!secret Penhallow's Role should read *Culprit*. It's left as *Bystander* so the published archive doesn't spoil the book." },
        ],
      },

      // ── Organizations ──
      {
        key: "police",
        title: "Lockhaven Constabulary",
        type: "Police",
        props: { Members: ["@kettering", "@finch"] },
        blocks: [
          { title: "Overview", text: "Canal Street Station: two floors of brown linoleum and a Superintendent who wants this case closed by Christmas." },
          { title: "Secrets", text: "The [[coldcase]] file was closed by the previous Superintendent, who retired to a cottage he could not have afforded on a policeman's pension." },
        ],
      },
      {
        key: "ashcombes",
        title: "The Ashcombes",
        type: "Family",
        props: { Members: ["@winifred", "@julian", "@cordelia"] },
        blocks: [
          { title: "Overview", text: "Old mill money with new mill troubles. They live at [[ashhouse]]." },
          { title: "Secrets", text: "[[winifred]] signs whatever [[penhallow]] puts in front of her." },
        ],
      },
      {
        key: "company",
        title: "Ashcombe Spinning Co.",
        type: "Company",
        props: { Members: ["@julian", "@cordelia", "@pryce"] },
        blocks: [
          { title: "Overview", text: "Runs [[mill]]: four hundred looms, one family, and a trust fund managed from a solicitor's office across the canal." },
          { title: "Secrets", text: "!secret The rumoured sale was a rumour Julian started himself, to see who panicked." },
        ],
      },
    ]);

    // ── Evidence map ───────────────────────────────────────────────────────
    await w.imageMap({
      key: "citymap",
      title: "Lockhaven: The Night of the Ball",
      i18n: { id: { title: "Lockhaven: Malam Pesta Dansa" } },
      template: "cogwater",
      folder: "Boards",
      layers: ["The night of the murder", "Evidence"],
      pins: [
        { at: [0.69, 0.43], label: "Lock Nine", i18n: { id: "Pintu Air Sembilan" }, card: "lock9", icon: "anchor", color: "#ef4444", size: "lg" },
        { at: [0.18, 0.18], label: "Ashcombe House", card: "ashhouse", icon: "house", color: "#fcd34d" },
        { at: [0.2, 0.32], label: "Ashcombe Spinning Mill", i18n: { id: "Pabrik Pemintalan Ashcombe" }, card: "mill", icon: "factory", color: "#57534e" },
        { at: [0.58, 0.55], label: "The Blue Lantern", card: "lantern", icon: "music", color: "#3b82f6" },
        { at: [0.86, 0.64], label: "Penhallow & Sons", card: "penoffice", icon: "scale", color: "#7c3aed" },
        { at: [0.47, 0.13], label: "Weavers' Hall", card: "weavers", icon: "door-closed", color: "#16a34a" },
        { at: [0.12, 0.58], label: "Canal Street Station", i18n: { id: "Kantor Polisi Canal Street" }, card: "police", icon: "shield", color: "#1d4ed8", size: "sm" },
        { at: [0.655, 0.47], label: "Glove on the railing", i18n: { id: "Sarung tangan di pagar" }, card: "glove", icon: "hand", color: "#22c55e", size: "sm", layer: "Evidence" },
        { at: [0.72, 0.385], label: "Hester's window", i18n: { id: "Jendela Hester" }, card: "keeper", icon: "ear", color: "#f59e0b", size: "sm", layer: "Evidence" },
        { at: [0.215, 0.235], label: "Ticket 44 in the gutter", i18n: { id: "Karcis 44 di selokan" }, card: "ticket", icon: "ticket", color: "#ec4899", size: "sm", layer: "Evidence" },
      ],
      zones: [
        { points: [[0.03, 0.26], [0.3, 0.26], [0.3, 0.37], [0.03, 0.37]], label: "Mill yards", i18n: { id: "Halaman pabrik" }, card: "company", color: "#78716c", opacity: 0.22, pattern: "hatch" },
        { points: [[0.64, 0.37], [0.745, 0.37], [0.745, 0.49], [0.64, 0.49]], label: "Police cordon", i18n: { id: "Garis polisi" }, card: "lock9", color: "#ef4444", opacity: 0.2, pattern: "cross", layer: "The night of the murder" },
      ],
      paths: [
        { points: [[0.18, 0.18], [0.3, 0.22], [0.33, 0.38], [0.5, 0.39], [0.68, 0.42]], label: "Julian's walk from the ball (11:40 p.m.)", i18n: { id: "Rute Julian dari pesta dansa (pukul 23.40)" }, card: "julian", color: "#ca8a04", dash: "dotted", layer: "The night of the murder" },
        { points: [[0.86, 0.64], [0.76, 0.62], [0.745, 0.5], [0.7, 0.45]], label: "One-lamped car (reconstructed)", i18n: { id: "Mobil berlampu satu (rekonstruksi)" }, card: "keeper", color: "#dc2626", dash: "dashed", width: 5, layer: "The night of the murder" },
        { points: [[0.18, 0.18], [0.3, 0.14], [0.47, 0.13]], label: "Cordelia slips out (00:30)", i18n: { id: "Cordelia menyelinap keluar (00.30)" }, card: "cordelia", color: "#16a34a", dash: "dashed", layer: "The night of the murder" },
      ],
      labels: [
        { at: [0.5, 0.05], text: "LOCKHAVEN", size: "lg", color: "#292524", font: "Special Elite", bold: true },
        { at: [0.13, 0.46], text: "Tanner's Cut", size: "sm", color: "#1c1917", font: "Special Elite", italic: true },
        { at: [0.335, 0.62], text: "Mill Race", size: "sm", color: "#1c1917", font: "Special Elite", italic: true, rotation: -88 },
        { at: [0.735, 0.85], text: "Old Sluice", size: "sm", color: "#1c1917", font: "Special Elite", italic: true, rotation: -88 },
      ],
    });

    // ── Timeline (hour by hour) ────────────────────────────────────────────
    await w.timeline({
      key: "night",
      title: "The Night, Hour by Hour",
      i18n: { id: { title: "Malam Itu, Jam demi Jam" } },
      granularity: "hour",
      folder: "Boards",
      lanes: ["Julian", "Suspects", "Investigation"],
      items: [
        { type: "age", title: "The Founders' Ball", i18n: { id: { title: "Pesta Dansa Para Pendiri" } }, start: { year: 1953, month: 11, day: 13, hour: 21 }, end: { year: 1953, month: 11, day: 14, hour: 1 }, color: "#fcd34d", icon: "wine", cards: ["ball"], lane: "Suspects" },
        { title: "Julian leaves the ball", i18n: { id: { title: "Julian meninggalkan pesta", description: "Pukul 23.40. 'Saya ada janji.'" } }, start: { year: 1953, month: 11, day: 13, hour: 23 }, color: "#fde68a", icon: "door-open", cards: ["julian", "ball"], lane: "Julian", description: "11:40 p.m. 'I have an appointment.'" },
        { title: "Coat no. 44 collected", i18n: { id: { title: "Mantel no. 44 diambil", description: "Sekitar tengah malam, lewat pintu samping." } }, start: { year: 1953, month: 11, day: 14, hour: 0 }, color: "#f9a8d4", icon: "ticket", cards: ["ticket"], lane: "Suspects", description: "Around midnight, by the side door." },
        { title: "Cordelia slips out", i18n: { id: { title: "Cordelia menyelinap keluar", description: "Pukul 00.30." } }, start: { year: 1953, month: 11, day: 14, hour: 0 }, color: "#86efac", icon: "footprints", cards: ["cordelia", "weavers"], lane: "Suspects", description: "12:30 a.m." },
        { title: "Margot's last song", i18n: { id: { title: "Lagu terakhir Margot", description: "Pukul 01.40, dipastikan oleh Sol." } }, start: { year: 1953, month: 11, day: 14, hour: 1 }, color: "#93c5fd", icon: "mic", cards: ["margot", "sol", "lantern"], lane: "Suspects", description: "1:40 a.m., confirmed by Sol." },
        { title: "Splash at Lock Nine", i18n: { id: { title: "Ceburan di Pintu Air Sembilan", description: "Pukul 02.10. Satu lampu depan di jalan tepi kanal." } }, start: { year: 1953, month: 11, day: 14, hour: 2 }, color: "#ef4444", icon: "waves-horizontal", cards: ["drowning", "keeper", "hester"], lane: "Julian", description: "2:10 a.m. One headlamp on the towpath." },
        { title: "The watch stops", i18n: { id: { title: "Jam saku berhenti", description: "Pukul 02.14." } }, start: { year: 1953, month: 11, day: 14, hour: 2 }, color: "#f87171", icon: "watch", cards: ["watch"], lane: "Julian", description: "2:14 a.m." },
        { title: "Body found", i18n: { id: { title: "Jenazah ditemukan" } }, start: { year: 1953, month: 11, day: 14, hour: 6 }, color: "#a78bfa", icon: "search", cards: ["found"], lane: "Investigation" },
        { type: "age", title: "Interviews", i18n: { id: { title: "Pemeriksaan saksi" } }, start: { year: 1953, month: 11, day: 14, hour: 10 }, end: { year: 1953, month: 11, day: 14, hour: 18 }, color: "#c4b5fd", icon: "notebook-pen", cards: ["interview", "kettering"], lane: "Investigation" },
        { title: "The coat lining", i18n: { id: { title: "Lapisan mantel" } }, start: { year: 1953, month: 11, day: 15, hour: 9 }, color: "#fb923c", icon: "file-text", cards: ["lining", "ledger"], lane: "Investigation" },
      ],
    });

    // ── Suspect web ────────────────────────────────────────────────────────
    await w.tree({
      key: "web",
      title: "Suspect Web",
      folder: "Boards",
      variants: ["The truth"],
      nodes: [
        { id: "julian", card: "julian", at: [0, 0], deceased: true },
        { id: "kettering", card: "kettering", at: [0, -340] },
        { id: "finch", card: "finch", at: [340, -340] },
        { id: "winifred", card: "winifred", at: [-380, -300] },
        { id: "cordelia", card: "cordelia", at: [-380, 0] },
        { id: "pryce", card: "pryce", at: [-380, 300] },
        { id: "margot", card: "margot", at: [380, 0] },
        { id: "sol", card: "sol", at: [720, 0] },
        { id: "penhallow", card: "penhallow", at: [0, 320] },
        { id: "hester", card: "hester", at: [380, 320] },
      ],
      edges: [
        { from: "kettering", to: "cordelia", rel: "Suspects" },
        { from: "kettering", to: "margot", rel: "Suspects" },
        { from: "kettering", to: "pryce", rel: "Suspects" },
        { from: "finch", to: "kettering", rel: "Partner of" },
        { from: "winifred", to: "julian", rel: "Parent of" },
        { from: "winifred", to: "cordelia", rel: "Parent of" },
        { from: "cordelia", to: "julian", rel: "Sibling" },
        { from: "pryce", to: "julian", rel: "Has a grudge against" },
        { from: "margot", to: "julian", rel: "Knows", label: "Lover" },
        { from: "penhallow", to: "julian", rel: "Knows", label: "Family solicitor" },
        { from: "sol", to: "margot", rel: "Alibi for" },
        { from: "cordelia", to: "kettering", rel: "Lied to" },
        { from: "hester", to: "kettering", rel: "Knows", label: "Gave statement" },
        { from: "kettering", to: "penhallow", rel: "Suspects", variant: "The truth" },
        { from: "penhallow", to: "kettering", rel: "Lied to", variant: "The truth" },
        { from: "penhallow", to: "winifred", rel: "Lied to", label: "Unread papers", variant: "The truth" },
        { from: "cordelia", to: "pryce", rel: "Alibi for", variant: "The truth" },
        { from: "sol", to: "kettering", rel: "Lied to", label: "Drove Margot home", variant: "The truth" },
      ],
      notes: [{ at: [380, 540], text: "Everyone lied about something. Only one lie matters." }],
    });

    // ── Evidence board ─────────────────────────────────────────────────────
    await w.canvas({
      key: "board",
      title: "Evidence Board",
      folder: "Boards",
      nodes: [
        { id: "s1", type: "section", at: [-40, -60], w: 1000, h: 400, title: "Suspects", color: "#fca5a5" },
        { id: "s2", type: "section", at: [-40, 380], w: 1480, h: 400, title: "Evidence", color: "#86efac" },
        { id: "s3", type: "section", at: [1000, -60], w: 440, h: 400, title: "Open questions", color: "#fde68a" },
        { id: "cordelia", type: "card", card: "cordelia", at: [0, 0], parent: "s1" },
        { id: "pryce", type: "card", card: "pryce", at: [240, 0], parent: "s1" },
        { id: "margot", type: "card", card: "margot", at: [480, 0], parent: "s1" },
        { id: "penhallow", type: "card", card: "penhallow", at: [720, 0], parent: "s1" },
        { id: "watch", type: "card", card: "watch", at: [0, 440], parent: "s2" },
        { id: "glove", type: "card", card: "glove", at: [240, 440], parent: "s2" },
        { id: "threat", type: "card", card: "threat", at: [480, 440], parent: "s2" },
        { id: "keeper", type: "card", card: "keeper", at: [720, 440], parent: "s2" },
        { id: "ticket", type: "card", card: "ticket", at: [960, 440], parent: "s2" },
        { id: "ledger", type: "card", card: "ledger", at: [1200, 440], parent: "s2" },
        { id: "q1", type: "text", at: [1040, 0], text: "Who in Lockhaven drives a car with ONE headlamp?", color: "#fde68a", sticky: true, parent: "s3" },
        { id: "q2", type: "text", at: [1040, 150], text: "Why hang the glove where it would be the first thing anyone saw?", color: "#fde68a", sticky: true, parent: "s3" },
        { id: "q3", type: "text", at: [1200, 60], w: 200, text: "Julian's 'appointment' at 2 a.m. With whom?", color: "#fecaca", sticky: true, parent: "s3" },
        { id: "photo", type: "image", at: [1250, 190], w: 150, h: 170, svg: POLAROID, parent: "s3" },
      ],
      edges: [
        { from: "glove", to: "margot", label: "planted?", color: "#ef4444", style: "dashed" },
        { from: "threat", to: "pryce", label: "red herring", color: "#ef4444", style: "dotted" },
        { from: "ticket", to: "glove", label: "same coat", color: "#ef4444" },
        { from: "keeper", to: "penhallow", label: "one headlamp", color: "#ef4444", style: "dashed" },
        { from: "ledger", to: "penhallow", label: "executor's initials", color: "#ef4444", arrow: "both" },
        { from: "q1", to: "keeper", style: "dotted", arrow: "none" },
      ],
    });

    // ── Interview (dialogue) ───────────────────────────────────────────────
    await w.dialogue({
      key: "margotinterview",
      title: "Interview: Margot Lune",
      folder: "Boards",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "kettering", at: [0, 0], line: "Miss Lune. You sang until twenty to two?", choices: [{ text: "Ask about the glove", to: "n2" }, { text: "Ask about Julian", to: "n3" }] },
        { id: "n2", speaker: "kettering", at: [-300, 200], line: "We found one of your gloves on the railing at Lock Nine.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n3", speaker: "margot", at: [300, 200], line: "He ended it. Politely. Julian did everything politely, even that.", choices: [{ text: "Were you angry?", to: "n5" }, { text: "Show her the glove", to: "n2" }] },
        { id: "n5", speaker: "margot", at: [560, 420], line: "Furious. For a week. Then Sol reminded me I'd been meaning to leave him since the spring.", choices: [{ text: "Ask about the glove", to: "n2" }] },
        { id: "n4", speaker: "margot", at: [-300, 420], line: "My gloves? I checked them at the Ashcombes' with my wrap. I left in such a hurry I forgot them both.", choices: [{ text: "Who else used the cloakroom?", to: "n6" }, { text: "Convenient, Miss Lune.", to: "n7" }] },
        { id: "n6", speaker: "margot", at: [-560, 640], line: "Everyone. The coats were piled like laundry. Ask the girl with the tickets. She never forgets a coat.", choices: [] },
        { id: "n7", speaker: "margot", at: [-60, 640], line: "Inspector, if I'd killed him I wouldn't have left my initials on the railing. I'd have left his.", choices: [] },
      ],
    });

    // ── Notes ──────────────────────────────────────────────────────────────
    await w.note(
      "notebook",
      "Kettering's Notebook",
      "## 14 November\n\n- 06:05 body found ([[found]]). Watch stopped 2:14.\n- Lock-keeper: splash 2:10, *one lamp*, reversing. Underline.\n- Glove on railing, M.L. Too easy.\n\n## 15 November\n\n- Ticket 44. Man's overcoat. Collected c. midnight.\n- Coat lining: ledger page. Executor's initials. Pull the 1947 file ([[coldcase]]).\n\n> Nobody tidies a scene unless they expect it to be looked at.",
      {
        folder: "Boards",
        i18n: {
          id: {
            title: "Buku Catatan Kettering",
            text: "## 14 November\n\n- 06.05 jenazah ditemukan ([[found]]). Jam berhenti 2.14.\n- Penjaga pintu air: ceburan 2.10, *satu lampu*, mundur. Garis bawahi.\n- Sarung tangan di pagar, M.L. Terlalu gampang.\n\n## 15 November\n\n- Karcis 44. Mantel pria. Diambil kira-kira tengah malam.\n- Lapisan mantel: halaman buku besar. Paraf si pelaksana. Tarik berkas 1947 ([[coldcase]]).\n\n> Tak ada yang merapikan TKP kecuali dia tahu TKP itu bakal diperiksa.",
          },
        },
      },
    );
    await w.note(
      "fairplay",
      "Fair-Play Rules",
      "## House rules for the book\n\n- Every clue to the culprit is on the page before the reveal\n- The detective never knows something the reader hasn't seen\n- One red herring per suspect, and each one gets an honest explanation\n\n!secret Solution: [[penhallow]]. The fair-play trail is [[keeper]] (ch. 1), [[ticket]] (ch. 2), then [[ledger]] (ch. 3).",
      {
        folder: "Boards",
        i18n: {
          id: {
            title: "Aturan Main yang Adil",
            text: "## Aturan rumah untuk buku ini\n\n- Setiap petunjuk yang mengarah ke pelaku sudah muncul di halaman sebelum pengungkapan\n- Detektif tak pernah tahu sesuatu yang belum dilihat pembaca\n- Satu pengecoh untuk tiap tersangka, dan masing-masing mendapat penjelasan yang jujur\n\n!secret Pemecahan: [[penhallow]]. Jejak petunjuk yang adil: [[keeper]] (bab 1), [[ticket]] (bab 2), lalu [[ledger]] (bab 3).",
          },
        },
      },
    );

    // ── Manuscript manuscript ───────────────────────────────────────────────────
    await w.story({
      key: "novel",
      title: "Nine Locks Down",
      subtitle: "A Lockhaven mystery",
      author: "Demo Author",
      cover: { style: "paperback", color: "#334155", texture: "grain" },
      chapters: [
        {
          title: "Dawn at Lock Nine",
          text: `The lock had been drained for the barge inspectors, which was the only reason anybody found him before spring.

[[hester|Hester Coyle]] stood on the upper gate in her boots and her late husband's overcoat and pointed with her chin, the way lock-keepers point at things they would rather not look at. [[kettering|Inspector Kettering]] looked for both of them.

He lay on the stone sill at the bottom of the chamber as though he had sat down to rest and thought better of it. Evening clothes. One patent shoe. A silver watch chain curled across his waistcoat like a question mark.

"Ten past two," Hester said. "I heard it. Heavy, like a sack of coal. I thought one of the bargees had dropped his supper."

"Did you look out?"

"I did. There was a motorcar on the towpath. Reversing, with only the one lamp." She sniffed. "I thought it was a barge light. Barges don't go backwards."

Kettering wrote *one lamp* in her notebook and underlined it twice.

[[finch|Sergeant Finch]] came down the ladder, lifted the watch from the dead man's pocket and held it up to the thin grey light. The glass was full of canal.

"Stopped at fourteen minutes past," he said. "Poor devil."

Above them, hooked on the iron railing, something green moved in the wind like a very small flag.`,
        },
        {
          title: "The Green Glove",
          text: `The Blue Lantern in daylight was a basement that smelled of last night: spilled gin, cold smoke, the ghost of a trumpet.

[[margot|Margot Lune]] sat at the piano without playing it. She wore black, which Kettering suspected was less mourning than habit.

"It's mine," she said, before Kettering had finished unwrapping the glove. "Julian bought them in the spring. Bottle green, because he said every other woman in Lockhaven wore red."

"It was on the railing at Lock Nine."

"Then somebody put it there, Inspector. I left both of them in the Ashcombes' cloakroom with my wrap, when I ran out at ten to sing." She lit a cigarette with perfectly steady hands. "Ask Sol what time I finished."

Behind the bar, [[sol|Sol Achterberg]] polished a glass that was already clean. "Twenty to two. She closes with the same song every night. I start stacking chairs on the second verse."

Kettering turned the glove over. Inside the cuff, stitched in cream silk: *M.L.*

It was a very easy clue to find. Somebody had gone to a lot of trouble to make it easy.

That evening [[finch|Finch]] came back from [[ashhouse|Ashcombe House]] with a pink cloakroom ticket, number forty-four, that he had fished out of the gutter by the side door.`,
        },
        {
          title: "The Coat Lining",
          publish: false,
          text: `Julian Ashcombe's overcoat had spent two days on a radiator in the basement of Canal Street Station, and it still dripped.

Finch was turning it inside out for the third time when he felt the paper: a stiff square, stitched into the lining under the left arm with the neat, uneven stitches of a man who had never sewn anything before in his life.

He cut it free with his penknife. A page from a ledger, ruled in red and blue, soft as cloth from the water. Three entries were circled in pencil. Beside each one, the same initials in the same sloping hand.

Kettering read it twice. Then she went to the cabinet in the corner and took out a file she had been told, four years ago, to stop reading.

The initials matched.

"Get the car," she said. "And Finch, find out who in this city has been meaning to fix a headlamp."`,
        },
      ],
      notes: [
        { title: "Fair-play checklist", text: "- One lamp (ch. 1)\n- The cloakroom (ch. 2)\n- The executor's initials (ch. 3)\n\nEvery clue to the culprit appears before the reveal.", chapter: 0 },
        { title: "Penhallow's tell", text: "He is always *helpful*. In every scene he offers something nobody asked for." },
      ],
    });

    // ── Start-here file ────────────────────────────────────────────────────
    await w.cards([
      {
        key: "guide",
        title: "Case Archive: Start Here",
        i18n: {
          id: {
            title: "Arsip Kasus: Mulai di Sini",
            blocks: {
              "Start here": {
                title: "Mulai di sini",
                text: "Dunia contoh ini menampilkan penyiapan **Misteri & kriminal** yang lengkap: berkas kasus [[case9]], sepuluh orang lengkap dengan peran, alibi, dan motif, enam petunjuk yang dinilai keandalannya, serta [[truth|berkas pemecahan]] yang disembunyikan dari arsip yang diterbitkan.\n\n- Setiap tersangka punya grafik radar *Profil kecurigaan*\n- Petunjuk mengarah ke orang lewat properti *Mengarah ke*\n- Jaringan tersangka punya varian kedua, *The truth*, yang memperlihatkan kebenarannya",
              },
              "The city that night": { title: "Kota pada malam itu" },
              "Hour by hour": { title: "Jam demi jam" },
              "Suspect web": { title: "Jaringan tersangka" },
              "Evidence board": { title: "Papan bukti" },
              "Location scouting (real-world map)": { title: "Survei lokasi (peta dunia nyata)" },
              "Canal Street Station floor plan": { title: "Denah Kantor Polisi Canal Street" },
              "Kettering's notebook": { title: "Buku catatan Kettering" },
            },
          },
        },
        cover: "§",
        blocks: [
          {
            title: "Start here",
            text: "This sample world shows a complete **Mystery & crime** setup: the case file [[case9]], ten people with roles, alibis and motives, six clues rated for reliability, and a [[truth|solution card]] hidden from the published archive.\n\n- Suspects carry a *Suspicion profile* radar chart\n- Clues point to people through their *Points to* property\n- The suspect web has a second variant, *The truth*",
          },
          { title: "The city that night", embed: "citymap" },
          { title: "Hour by hour", embed: "night" },
          { title: "Suspect web", embed: "web" },
          { title: "Evidence board", embed: "board" },
          { title: "Location scouting (real-world map)", embed: "scouting" },
          { title: "Canal Street Station floor plan", embed: "station" },
          { title: "Kettering's notebook", embed: "notebook" },
        ],
      },
    ]);

    // ── Real-world location scouting (Manchester's canal quarter stands in for Lockhaven) ──
    await w.worldMap({
      key: "scouting",
      title: "Location Scouting: Lockhaven",
      preset: "crime-city",
      style: { buildings3d: true, labelCase: "upper" },
      camera: { center: [-2.2335, 53.4828], zoom: 14.8, pitch: 40, bearing: 15 },
      folder: "Boards",
      layers: ["The night of the murder", "Evidence"],
      pins: [
        { at: [-2.2305, 53.4818], label: "Lock Nine (Rochdale Canal stand-in)", card: "lock9", icon: "anchor", color: "#dc2626", size: "lg" },
        { at: [-2.2283, 53.484], label: "Ashcombe Spinning Mill", card: "mill", icon: "factory", color: "#57534e" },
        { at: [-2.2355, 53.4842], label: "Weavers' Hall", card: "weavers", icon: "door-closed", color: "#16a34a" },
        { at: [-2.2368, 53.4832], label: "The Blue Lantern", card: "lantern", icon: "music", color: "#2563eb" },
        { at: [-2.2448, 53.4805], label: "Penhallow & Sons", card: "penoffice", icon: "scale", color: "#7c3aed" },
        { at: [-2.2364, 53.4769], label: "Canal Street Station", card: "police", icon: "shield", color: "#1d4ed8" },
        { at: [-2.2215, 53.488], label: "Ashcombe House", card: "ashhouse", icon: "house", color: "#ca8a04" },
        { at: [-2.2308, 53.4821], label: "Glove on the railing", card: "glove", icon: "hand", color: "#22c55e", size: "sm", layer: "Evidence" },
      ],
      zones: [
        { points: [[-2.2315, 53.4813], [-2.2295, 53.4813], [-2.2295, 53.4823], [-2.2315, 53.4823]], label: "Police cordon", card: "lock9", color: "#dc2626", opacity: 0.25, pattern: "cross", layer: "The night of the murder" },
        { points: [[-2.2295, 53.4835], [-2.227, 53.4835], [-2.227, 53.4848], [-2.2295, 53.4848]], label: "Mill yards", card: "company", color: "#57534e", opacity: 0.25, pattern: "hatch" },
      ],
      paths: [
        { points: [[-2.2215, 53.488], [-2.225, 53.486], [-2.2283, 53.484], [-2.2305, 53.4818]], label: "Julian's walk from the ball", card: "julian", color: "#ca8a04", width: 4, dash: "dotted", layer: "The night of the murder" },
        { points: [[-2.2448, 53.4805], [-2.239, 53.48], [-2.233, 53.4805], [-2.2305, 53.4818]], label: "One-lamped car (reconstructed)", card: "keeper", color: "#dc2626", width: 5, dash: "dashed", layer: "The night of the murder" },
      ],
      labels: [{ at: [-2.2335, 53.4862], text: "Lockhaven, as scouted", size: "md", color: "#1c1917", bold: true }],
    });

    // ── Canal Street Station, CID floor ────────────────────────────────────
    await w.indoorPlan({
      key: "station",
      title: "Canal Street Station, CID Floor",
      templates: ["office-floor"],
      theme: "night",
      folder: "Boards",
      renameFloors: ["CID · first floor"],
      rooms: { "Open office": "police", "Meeting room 1": "case9", Storage: "coldcase", Kitchenette: "lining" },
    });

    // ── Interactive story: the reader is Kettering's new constable ─────────
    w.interactiveStory({
      key: "ninthlock",
      title: "The Ninth Lock",
      subtitle: "An interactive Lockhaven mystery",
      author: "Demo Author",
      cover: { style: "paperback", color: "#1e293b", texture: "grain" },
      chapters: ["The Scene", "The Accusation"],
      variables: [
        { key: "name", name: "Your name", kind: "text", initial: "Constable", visible: false, group: "You" },
        { key: "insight", name: "Insight", initial: 2, min: 0, max: 5, group: "You", description: "Added to your roll when you search or press a suspect." },
        { key: "evidence", name: "Evidence", initial: 0, min: 0, max: 6, display: "bar", group: "The case" },
        { key: "trust", name: "Kettering's confidence", initial: 3, min: 0, max: 10, display: "hearts", group: "The case", bind: { card: "kettering", prop: "Confidence in you" } },
      ],
      start: "start",
      scenes: [
        { key: "start", title: "Canal Street, 6:40 a.m.", text: "Your first morning at Canal Street Station lasts eleven minutes. Then [[kettering|Inspector Kettering]] puts her head round the door, looks at you and says, \"You. With me. Bring a notebook.\"\n\nIn the car she asks your name without looking up from her own notebook." },
        { key: "lock", title: "Lock Nine", text: "[[lock9|Lock Nine]] has been drained. At the bottom of the chamber lies [[julian|Julian Ashcombe]] in evening dress, one shoe missing. Above him, hooked on the railing, a green glove stirs in the wind.\n\n\"Well, DC {{Your name}}?\" says Kettering. \"Where do you start?\"" },
        { key: "glove", title: "Bottle green", text: "Kid leather, bottle green, *M.L.* stitched inside the cuff. It hangs on the railing so neatly a shop assistant might have placed it.\n\n\"Everyone will look at that first,\" Kettering says. \"Which is why I'd like you to look at something else.\"" },
        {
          key: "hester",
          title: "The lock-keeper",
          text: "[[hester|Hester Coyle]] makes tea so strong the spoon stands up. \"Ten past two,\" she says. \"A splash, then a motorcar on the towpath. Reversing. Only the one lamp.\"\n\nYou write *one lamp* and underline it twice. Across the room, Kettering does exactly the same.",
          onEnter: [{ reveal: "keeper" }, { add: ["evidence", 1] }],
        },
        {
          key: "tyres",
          title: "Tyre marks",
          text: "On your knees in the towpath clay you find them: one set of tyre tracks, wide and old, going in forwards and coming out backwards. Nobody drives down here. Somebody did.\n\nKettering crouches beside you. \"Good,\" she says, and nothing else, and it's enough.",
          onEnter: [{ add: ["evidence", 1] }, { add: ["trust", 1] }],
        },
        { key: "missed", title: "Mud and nothing", text: "You search the towpath until your trousers are clay to the knee. Whatever was here, the barge horses have walked over it.\n\nKettering doesn't say anything. She doesn't need to." },
        {
          key: "ashcombe",
          title: "The side door",
          text: "By the afternoon you're at [[ashhouse|Ashcombe House]], taking statements nobody wants to give. On your way out by the side door you notice something pink in the gutter: a cloakroom stub from last night's ball, number forty-four.\n\n!if evidence >= 2: You already have two things nobody else has noticed.",
          ending: { kind: "continue", title: "End of chapter one" },
        },
        {
          key: "station",
          chapter: 1,
          title: "The incident room",
          text: "The Superintendent wants a name by Christmas. On the board: [[margot|Margot Lune]], [[cordelia|Cordelia Ashcombe]], [[pryce|Edmund Pryce]]. Nobody has written up the helpful man from the solicitor's office, because nobody ever does.\n\n\"Your theory, {{Your name}},\" Kettering says. \"Out loud.\"\n\n!if trust >= 5: She has already pulled a second chair up to the board for you.",
        },
        {
          key: "lining",
          chapter: 1,
          title: "The coat lining",
          text: "Julian's overcoat is drying on the station radiator. Under the left arm, stitched into the lining with bad, careful stitches, is [[ledger|a folded ledger page]]. Three withdrawals circled in pencil, with the same initials beside each.\n\nKettering goes very quiet, then takes a file out of the cabinet that she was told to stop reading four years ago.",
          onEnter: [{ reveal: "ledger" }, { add: ["evidence", 2] }],
        },
        {
          key: "confront",
          chapter: 1,
          title: "Penhallow & Sons",
          text: "[[penhallow|Arthur Penhallow]] is so pleased to help. He offers tea, biscuits and the Ashcombe family tree. Through the window behind him, in the yard, sits a black saloon with one headlamp.\n\n!if evidence >= 3: You have the lamp, the tyre marks and the ledger. You lay them out one by one, like cards.",
        },
        { key: "slip", chapter: 1, title: "A careful man", text: "Penhallow smiles. The glove? Poor Miss Lune. The car? Half the city has a lamp out, Constable. He's sure a young officer like you understands how things look.\n\nHe asks, very politely, whether he should telephone the Superintendent himself." },
        {
          key: "confession",
          chapter: 1,
          title: "The starting handle",
          text: "Penhallow looks at what you've put on his desk for a long time, and then at his own hands.\n\n\"He was going to give me until morning,\" he says. \"He was *kind* about it. I couldn't bear that.\"\n\nOn the way back to Canal Street, Kettering lets you drive.",
          onEnter: [{ setProp: ["penhallow", "Role", "Culprit"] }, { setProp: ["penhallow", "Status", "In custody"] }, { setProp: ["case9", "Status", "Solved"] }],
          ending: { kind: "good", title: "The Starting Handle" },
        },
        {
          key: "margotend",
          chapter: 1,
          title: "The wrong glove",
          text: "Margot Lune is charged on the fourteenth of December. The newspapers love the glove. The Superintendent sends a bottle of sherry down to CID.\n\nKettering doesn't drink hers. In January she reopens the file on her own time, and doesn't ask you to help.",
          onEnter: [{ setProp: ["margot", "Status", "In custody"] }],
          ending: { kind: "bad", title: "The Wrong Glove" },
        },
        {
          key: "cold",
          chapter: 1,
          title: "Cold again",
          text: "Penhallow's own solicitor arrives before the tea is cold. There's nothing to hold him on, and by Christmas the file is in the same cabinet as the one from 1947.\n\nKettering puts both files on your desk. \"We're not finished,\" she says. \"We're just not finished *yet*.\"",
          onEnter: [{ setProp: ["case9", "Status", "Cold"] }],
          ending: { kind: "neutral", title: "Cold Again" },
        },
      ],
      choices: [
        { from: "start", label: "Give your name", to: "lock", input: { var: "name", placeholder: "Your surname" } },
        { from: "lock", label: "Examine the glove", to: "glove" },
        { from: "lock", label: "Talk to the lock-keeper", to: "hester", effects: [{ add: ["trust", 1] }] },
        { from: "lock", label: "Search the towpath", to: "tyres", check: { var: "insight", formula: "d20", dc: 12, fail: "missed", failEffects: [{ add: ["trust", -1] }] } },
        { from: "glove", label: "Talk to the lock-keeper", to: "hester" },
        { from: "glove", label: "Search the towpath", to: "tyres", check: { var: "insight", formula: "d20", dc: 12, fail: "missed" } },
        { from: "hester", label: "Go to Ashcombe House", to: "ashcombe" },
        { from: "tyres", label: "Go to Ashcombe House", to: "ashcombe" },
        { from: "missed", label: "Go to Ashcombe House", to: "ashcombe" },
        { from: "ashcombe", label: "Pocket the stub and head back", to: "station", effects: [{ give: "ticket" }] },
        { from: "ashcombe", label: "Leave it in the gutter", to: "station" },
        { from: "station", label: "Search Julian's overcoat again", to: "lining", once: true, effects: [{ add: ["insight", 1] }] },
        { from: "lining", label: "Back to the board", to: "station" },
        { from: "station", label: "Call on Penhallow & Sons", to: "confront", when: { var: "evidence", op: "gte", value: 2 }, lockedHint: "You'd need more than a hunch to knock on a solicitor's door." },
        { from: "station", label: "Charge Margot Lune", to: "margotend", effects: [{ add: ["trust", -2] }] },
        { from: "confront", label: "Lay cloakroom ticket 44 on his desk", to: "confession", when: { item: "ticket" }, lockedHint: "You'd need something that ties the glove to a coat.", effects: [{ take: "ticket" }, { add: ["trust", 2] }] },
        { from: "confront", label: "Press him about the headlamp", to: "confession", check: { var: "insight", formula: "2d6", dc: 9, fail: "slip" } },
        { from: "slip", label: "The Superintendent charges Margot", to: "margotend", kind: "auto", when: { var: "trust", op: "lt", value: 4 } },
        { from: "slip", label: "Let him go, for now", to: "cold", kind: "auto" },
      ],
    });

    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    await w.installTools("all");
    await w.table({
      key: "alibis",
      title: "Alibi Grid, 2:00–2:20 a.m.",
      columns: [["Suspect", "card"], ["Says they were"], ["Vouched for by", "card"], ["Alibi", "select", ["Solid", "Shaky", "None"]], ["Motive"], ["Cleared", "check"]],
      rows: [
        ["@margot", "Singing the last set at the Blue Lantern", "@sol", "Shaky", "Julian was ending it", false],
        ["@pryce", "Walking home from Weavers' Hall", null, "None", "The letter; the sale of the mill", false],
        ["@cordelia", "Seeing off the last guests at Ashcombe House", "@winifred", "Solid", "Control of the company", false],
        ["@penhallow", "Home in bed, he says", null, "Shaky", "Executor of the family trust", false],
        ["@winifred", "Awake in the morning room", "@cordelia", "Solid", "None known", true],
      ],
    });
    await w.dictionary({
      key: "canalslang",
      title: "Canal & Constabulary Slang",
      language: "Lockhaven talk, 1953",
      notes: "Words Finch uses without noticing and Kettering writes down.",
      entries: [
        { word: "bargee", pos: "noun", senses: ["a canal boatman"], card: "lockhaven" },
        { word: "the Cut", pos: "noun", senses: ["the Tanner's Cut canal", "(loosely) the whole canal"], card: "lock9" },
        { word: "sill", pos: "noun", senses: ["the stone ledge at the foot of a lock gate"], card: "found" },
        { word: "lock-wise", pos: "adjective", senses: ["knowing the water's habits", "(of a person) hard to fool"], card: "hester" },
        { word: "one-eyed", pos: "adjective", senses: [["(of a car) with one headlamp out", "A one-eyed saloon on the towpath at two.", ""]], card: "keeper" },
        { word: "copper's hour", pos: "phrase", senses: ["two in the morning, when only police and bargees are awake"] },
        { word: "brief", pos: "noun", senses: ["a solicitor"], card: "penoffice" },
        { word: "setlist", pos: "noun", senses: ["Sol's clock: he tells the time by the band's songs"], card: "sol" },
        { word: "blue", pos: "adjective", senses: ["(of a night) spent at the Blue Lantern and unaccounted for"], card: "lantern" },
      ],
    });
    await w.embed({
      key: "coroner",
      title: "Coroner's Preliminary Report (PDF)",
      caption: "Dr Mallory's report, typed the morning the body was found.",
      pdf: {
        title: "Coroner's Preliminary Report",
        subtitle: "Borough of Lockhaven · 14 November 1953 · Deceased: Julian Ashcombe, 38",
        stamp: "CONFIDENTIAL",
        body: [
          "## Circumstances",
          "The deceased was recovered from Lock Nine at 6:05 a.m. by the lock-keeper, Mrs H. Coyle, during a routine draining for the barge inspection.",
          "## Findings",
          "- Cause of death: drowning.",
          "- A contusion to the left temple, inflicted before immersion, consistent with a blow from a blunt, rounded object.",
          "- A silver pocket watch, stopped at 2:14.",
          "- Blood alcohol moderate. The deceased was not, in my opinion, too drunk to swim.",
          "## Opinion",
          "I cannot exclude an accident. I cannot, in conscience, recommend one either. I would ask the Inspector to examine the towpath for tyre marks before the weekend's barges obliterate them.",
          "Dr A. Mallory, Police Surgeon",
        ],
        footer: "Lockhaven Borough Coroner",
      },
    });
    await w.soundscape({
      key: "nightsounds",
      title: "Lockhaven After Dark",
      scenes: [
        { name: "Rain on the Towpath", category: "Nature", layers: [["rain", 0.6], ["stream", 0.3], ["wind", 0.2]] },
        { name: "The Blue Lantern at 3 a.m.", category: "Community", layers: [["crowd", 0.35], ["hum", 0.2], ["rain", 0.1]] },
        { name: "Canal Street Station", category: "Settlements", layers: [["hum", 0.3], ["rain", 0.2], ["crowd", 0.1]] },
        { name: "Lock Nine, 2:14 a.m.", category: "Dark places", layers: [["stream", 0.5], ["dark-drone", 0.3], ["wind", 0.2]] },
      ],
      pads: [["Splash", "splash"], ["Knock at the door", "knock"], ["Church bell", "bell"], ["Heartbeat", "heartbeat"], ["Sting", "sting"], ["Creak", "creak"]],
    });
    await w.tradeNetwork({
      key: "canaltrade",
      title: "What Moves on the Canal",
      goods: [
        { id: "cotton", name: "Raw cotton", icon: "package", price: 5, color: "#f5f5f4" },
        { id: "coal", name: "Coal", icon: "flame", price: 3, color: "#78716c", seasons: [0.9, 0.7, 1.1, 1.5] },
        { id: "cloth", name: "Ashcombe cloth", icon: "scroll", price: 12, color: "#a78bfa" },
        { id: "gin", name: "Gin", icon: "wine", price: 9, color: "#7dd3fc" },
        { id: "nylons", name: "Black-market nylons", icon: "sparkles", price: 20, color: "#fda4af" },
      ],
      markets: [
        { id: "m-wharf", name: "Lockhaven wharf", at: [60, 240], card: "lockhaven", supply: { cotton: 8, coal: 10 }, demand: { cloth: 3 } },
        { id: "m-mill", name: "Ashcombe Spinning Mill", at: [420, 120], card: "mill", supply: { cloth: 5 }, demand: { cotton: 7, coal: 4 } },
        { id: "m-lock", name: "Lock Nine", at: [420, 380], card: "lock9", demand: { coal: 1 } },
        { id: "m-lantern", name: "The Blue Lantern", at: [760, 420], card: "lantern", demand: { gin: 4, nylons: 1 } },
        { id: "m-house", name: "Ashcombe House", at: [780, 120], card: "ashhouse", demand: { coal: 2, gin: 1, cloth: 1 } },
        { id: "m-chandler", name: "The chandler's (below Weavers' Hall)", at: [220, 540], card: "weavers", supply: { nylons: 1, gin: 2 }, demand: { coal: 1 } },
      ],
      routes: [
        ["m-wharf", "m-mill", 2, 0.02, 8],
        ["m-wharf", "m-lock", 1, 0.03],
        ["m-lock", "m-mill", 1, 0.02],
        ["m-lock", "m-lantern", 1, 0.1],
        ["m-mill", "m-house", 1, 0.01],
        ["m-chandler", "m-lock", 1, 0.15, 3],
        ["m-chandler", "m-lantern", 2, 0.12, 3],
      ],
    });
    await w.conversation({
      key: "corridor",
      title: "Station Corridor, 7:40 a.m.",
      lines: [
        ["finch", "Coffee's off, ma'am. Superintendent wants you."],
        ["kettering", "He wants the case closed."],
        ["finch", "By Christmas, he said. Then he said by Friday."],
        ["kettering", "What did the lock-keeper say about the car?"],
        ["finch", "One lamp. Reversing. She was sure about the lamp."],
        ["kettering", "Then we're looking for someone who keeps meaning to fix something."],
      ],
    });
    await w.worldGraph({ key: "casegraph", title: "Suspects & Clues (graph)", hideDocs: true });
    await w.clocks({
      key: "caseclocks",
      title: "The Case Against the Clock",
      clocks: [
        { name: "The Superintendent closes the case", segments: 8, filled: 5, color: "#f87171", card: "police" },
        { name: "Margot is charged", segments: 6, filled: 3, color: "#a78bfa", card: "margot" },
        { name: "The ledger decoded", segments: 4, filled: 2, color: "#fcd34d", card: "ledger" },
        { name: "Kettering's patience", segments: 6, filled: 1, color: "#7dd3fc", card: "kettering", note: "It has never filled. Not once." },
      ],
    });
    // 1953 has no phones: the "chat" is the hall message book at Ashcombe House, transcribed by Finch as Julian's thread.
    await w.chat({
      key: "hallbook",
      title: "Chat: The Hall Message Book",
      skin: "messenger",
      name: "Ashcombe House · hall message book",
      members: ["julian", "cordelia", "winifred", "penhallow", "pryce", "margot"],
      pov: "julian",
      theme: "light",
      accent: "#78716c",
      folder: "Evidence",
      messages: [
        ["system", "Transcribed by DS Finch, 15 November, from the message book on the hall table at Ashcombe House. Telephoned messages were taken down by the housekeeper; the family wrote their own."],
        ["day", "Wednesday, 11 November"],
        ["cordelia", "Whoever left the counting-house lamp burning till three: the night watchman thinks we have a ghost. J?", { time: "07:05" }],
        ["julian", "Guilty. Cordy, there's a hole in the trust ledgers you could sail a barge through.", { time: "07:30" }],
        ["winifred", "Julian. Arthur is calling at four with papers for me to sign. Be a dear and be elsewhere, you make him nervous.", { time: "11:00", id: "papers" }],
        ["julian", "Read them first, Mother. Every page. Humour me.", { time: "11:20", reply: "papers" }],
        ["day", "Friday, 13 November · the Founders' Ball"],
        ["pryce", "(telephoned) Tell Mr Julian I'll hold the weaving floor to what he told me at the gate this morning. And I'm sorry about the letter.", { time: "09:40", id: "nosale" }],
        ["julian", "There's no sale, Edmund. There never was. Keep the floor calm till Monday.", { time: "10:05", reply: "nosale" }],
        ["margot", "(telephoned) Tell him I'll be at the ball tonight and I'm bringing the green gloves back. I don't want them any more.", { time: "16:10", id: "gloves" }],
        ["julian", "Keep them, Margot. They were never the problem.", { time: "16:30", reply: "gloves" }],
        ["penhallow", "(telephoned) Delighted to hear Julian has taken an interest in the trust! Happy to walk him through every figure. Any time at all.", { time: "18:15" }],
        ["julian", "Lock-house at two. Alone.", { time: "23:38", deleted: true }],
        ["system", "Finch: the page after this entry has been torn out. A pencil rubbing of the page beneath raises three words: “lock-house”, “two”, “alone”."],
        ["julian", "Out. I have an appointment. Don't wait up, Cordy.", { time: "23:40" }],
        ["day", "Saturday, 14 November"],
        ["penhallow", "Leaving now. A splendid evening, Winifred. Do tell Julian I shall call on Monday about the trust papers. In bed by half past, I'm afraid.", { time: "00:02", edited: true }],
        ["system", "Finch: the word before “Monday” has been scraped out with a penknife and written over. The ink is fresher than the rest of the entry."],
        ["cordelia", "Mother, gone up with a headache. Don't send anyone. C.", { time: "00:25" }],
        ["margot", "(telephoned from the Blue Lantern) Has Mr Julian come home? Would not leave a number.", { time: "01:52" }],
        ["winifred", "Julian, where ARE you? There are policemen in the hall.", { time: "07:30" }],
      ],
    });
    w.appendBlocks("julian", [{ title: "The hall message book", embed: "hallbook", i18n: { id: { title: "Buku pesan di aula" } } }]);
    w.appendBlocks("kettering", [{ title: "Instincts", tool: "radar-chart", data: radarData("#7dd3fc", [["Patience", 10], ["Charm", 4], ["Memory", 9], ["Nerve", 8], ["Tact", 5], ["Luck", 3]]) }]);
    w.toolsTour("guide", {
      notes: {
        chat: "The Ashcombe House hall message book, transcribed by Finch as Julian's thread: mind the torn-out page and the scraped-out word.",
        embed: "A PDF handout from the world's media.",
      },
    });

    const r = await w.finish({
      wiki: {
        visibility: "unlisted",
        layout: "traditional",
        title: "The Lockhaven Casebook",
        description: "Case archive: the drowning at Lock Nine, November 1953.",
        featured: ["case9", "kettering", "glove", "lock9"],
        banner: true,
      },
    });
    return { worldId: w.worldId, ...r };
  },
};

export default def;
