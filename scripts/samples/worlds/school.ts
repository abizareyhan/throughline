// Sample world — School life & romance kit: "Maplewood High" (original content).
import { SampleWorld, type CardI18nSpec, type CardSpec, type SampleDef } from "../lib";
import { radarData } from "../lib"; // tools section

const def: SampleDef = {
  kit: "school",
  name: "Maplewood High",
  async build(userId) {
    const w = await SampleWorld.create({
      userId,
      kit: "school",
      name: "Maplewood High",
      description: "A riverside high school, one borrowed umbrella, and the year everyone finally says what they mean.",
      palette: { hue: 300, sat: 60, light: 72, dark: 22, motif: "petals", font: "Georgia, serif" },
      theme: { background: "amethyst", accent: "#f9a8d4", surface: "rgba(40, 16, 36, 0.58)", headingFont: "Fraunces", bodyFont: "Space Grotesk", grain: 0.2 },
      iconGlyph: "M",
    });

    // Bilingual world: English is the default language, every card also has a Bahasa Indonesia version
    // (translations are at the bottom of this file and attached by withId()).
    await w.languages(["id"]);
    await w.vocabulary("id", {
      card: { one: "Entri", many: "Entri" },
      wiki: { one: "Buku Panduan", many: "Buku Panduan" },
      timeline: { one: "Kalender Sekolah", many: "Kalender Sekolah" },
      tree: { one: "Bagan Hubungan", many: "Bagan Hubungan" },
    });

    // ── Cast & world ────────────────────────────────────────────────────────
    await w.cards(withId([
      {
        key: "hana",
        title: "Hana Okafor",
        type: "Main cast",
        aliases: ["Hana"],
        props: { Year: "2nd year", Class: "@c2b", "Class history": ["@c1b24", "@c2b"], Clubs: ["@art"], Birthday: "14 March", Personality: ["observant", "stubborn", "secretly romantic"], Crush: "@theo", "Relationship status": "Crushing" },
        blocks: [
          { title: "Overview", text: "Second-year in [[c2b|Class 2-B]] and the quietest member of the [[art]]. Hana draws everyone at [[maplewood]] except the one person she actually wants to draw: [[theo]]." },
          { title: "Appearance", text: "Paint on her cuffs, a yellow hair clip she refuses to replace, and a sketchbook that never leaves her bag ([[sketchbook]])." },
          { title: "Personality", text: "Notices everything, says almost nothing. Brave on paper, hopeless out loud.\n\n- Loves: rainy days, the [[rooftop]], iced barley tea from [[cafe]]\n- Hates: group photos, being called cute" },
          { title: "Traits", tool: "radar-chart", data: { max: 10, color: "#f9a8d4", axes: [["Courage", 4], ["Kindness", 8], ["Humour", 6], ["Focus", 9], ["Honesty", 5], ["Style", 7]].map(([label, value], i) => ({ id: `a${i}`, label, value })) } },
          { title: "Backstory", text: "Moved to Maplewood in middle school with her brother [[sam]]. Her best friend [[june]] was the first person who asked to see her drawings." },
          { title: "Secrets", text: "The last page of the [[sketchbook]] is a portrait of [[theo]] she has redrawn eleven times.", hidden: true },
        ],
      },
      {
        key: "theo",
        title: "Theo Marchetti",
        type: "Main cast",
        aliases: ["Theo"],
        props: { Year: "2nd year", Class: "@c2b", "Class history": ["@c1b24", "@c2b"], Clubs: ["@track"], Birthday: "2 August", Personality: ["warm", "competitive", "terrible at texting"], Crush: "@hana", "Relationship status": "Crushing" },
        blocks: [
          { title: "Overview", text: "Captain of the [[track]] and the loudest laugh in [[c2b|Class 2-B]]. Everyone thinks he is easy to read. He is not." },
          { title: "Personality", text: "Says yes to everything, then quietly panics. Keeps promises, loses umbrellas." },
          { title: "Relationships", text: "Borrowed an umbrella from [[hana]] in April ([[umbrella]]) and has been trying to return it ever since. Rivals with [[riley]] over a race neither of them remembers the same way." },
          { title: "Secrets", text: "He could have returned the umbrella a dozen times. ||He keeps it so he has a reason to talk to her.||" },
        ],
      },
      {
        key: "june",
        title: "June Park",
        type: "Main cast",
        aliases: ["June"],
        props: { Year: "2nd year", Class: "@c2b", "Class history": ["@c1b24", "@c2b"], Clubs: ["@council"], Birthday: "30 June", Personality: ["organised", "blunt", "loyal"], "Relationship status": "Single" },
        blocks: [
          { title: "Overview", text: "Vice president of the [[council]], best friend of [[hana]], and the only person allowed to call Hana a coward." },
          { title: "Relationships", text: "Clashes with [[riley]] over the [[culturefest]] budget. Everyone except June can see where that is going." },
        ],
      },
      {
        key: "riley",
        title: "Riley Brennan",
        type: "Supporting",
        aliases: ["Riley"],
        props: { Year: "2nd year", Class: "@c2b", "Class history": ["@c2b"], Clubs: ["@drama"], Personality: ["dramatic", "generous", "impulsive"], "Relationship status": "It's complicated" },
        blocks: [{ title: "Overview", text: "Transferred from the city in spring and joined the [[drama]] on day one. Treats every argument with [[june]] like a rehearsal." }],
      },
      {
        key: "sam",
        title: "Sam Okafor",
        type: "Supporting",
        aliases: ["Sam"],
        props: { Year: "1st year", Class: "@c1a", "Class history": ["@c1a"], Clubs: ["@track"], Personality: ["nosy", "sweet"] },
        blocks: [{ title: "Overview", text: "[[hana]]'s little brother and the newest member of the [[track]]. Knows about the umbrella. Is saving that information for a special occasion." }],
      },
      {
        key: "mina",
        title: "Mina Sato",
        type: "Supporting",
        props: { Year: "3rd year", Class: "@c3a25", "Class history": ["@c2a24", "@c3a25"], Clubs: ["@council"], Personality: ["calm", "ambitious"] },
        blocks: [{ title: "Overview", text: "President of the [[council]]. Graduating this year and determined that the [[culturefest]] will be the best one [[maplewood]] has ever had." }],
      },
      {
        key: "nwosu",
        title: "Ms. Adaeze Nwosu",
        type: "Teacher",
        aliases: ["Ms. Nwosu"],
        props: { Year: "Teacher", Personality: ["patient", "sharp-eyed"] },
        blocks: [{ title: "Overview", text: "Homeroom teacher of [[c2b|Class 2-B]] and advisor of the [[art]]. Has noticed the eleven portraits. Has said nothing." }],
      },
      {
        key: "delgado",
        title: "Coach Rafael Delgado",
        type: "Teacher",
        aliases: ["Coach Delgado"],
        props: { Year: "Teacher", Personality: ["loud", "kind"] },
        blocks: [{ title: "Overview", text: "Runs the [[track]] with a whistle and a thermos of terrible coffee." }],
      },
      // classes & clubs
      {
        key: "c2b",
        title: "Class 2-B (2025)",
        type: "Class",
        props: { "School year": "2025", Grade: "2nd year", "Homeroom teacher": "@nwosu", Classroom: "@room2b", Students: ["@hana", "@theo", "@june", "@riley"], "Continued from": "@c1b24" },
        blocks: [
          { title: "Overview", text: "Window seats, a broken clock and the most gossip per square metre at [[maplewood]]." },
          { title: "Seating & dynamics", text: "[[hana]] sits behind [[theo]]. [[june]] sits where she can see everyone. [[riley]] sits wherever there is an audience." },
          { title: "Class history", text: "Last year these students were [[c1b24|Class 1-B (2024)]]. When the school year turned over in April 2025 the class moved up together and became 2-B — plus [[riley]], who transferred in from the city." },
        ],
      },
      { key: "c1a", title: "Class 1-A (2025)", type: "Class", props: { "School year": "2025", Grade: "1st year", Students: ["@sam"] }, blocks: [{ title: "Overview", text: "The first-years. Loud, earnest, and convinced the second-years are adults." }, { title: "Class history", text: "A brand-new class: everyone in it started at [[maplewood]] in April 2025." }] },
      // Classes change every school year: one card per class per year, chained with "Continues as" / "Continued from".
      { key: "c1b24", title: "Class 1-B (2024)", type: "Class", props: { "School year": "2024", Grade: "1st year", "Homeroom teacher": "@nwosu", Students: ["@hana", "@theo", "@june"], "Continues as": "@c2b" }, blocks: [{ title: "Overview", text: "Last year's first-years — the year [[hana]] and [[june]] became inseparable and [[theo]] was still just \"the loud one\"." }, { title: "Class history", text: "Moved up to [[c2b|Class 2-B (2025)]] in April 2025." }] },
      { key: "c2a24", title: "Class 2-A (2024)", type: "Class", props: { "School year": "2024", Grade: "2nd year", Students: ["@mina", "@aiko"], "Continues as": "@c3a25" }, blocks: [{ title: "Overview", text: "[[mina]]'s class in her second year, famous for winning the relay three years running." }, { title: "Class history", text: "The same students are now [[c3a25|Class 3-A (2025)]] — 2-A in 2024 became 3-A in 2025." }] },
      { key: "c3a25", title: "Class 3-A (2025)", type: "Class", props: { "School year": "2025", Grade: "3rd year", Students: ["@mina", "@aiko"], "Continued from": "@c2a24" }, blocks: [{ title: "Overview", text: "This year's seniors: exams, the [[culturefest]] and a lot of goodbyes." }, { title: "Class history", text: "Continued from [[c2a24|Class 2-A (2024)]]. It graduates in March 2026." }] },
      { key: "c3a24", title: "Class 3-A (2024)", type: "Class", props: { "School year": "2024", Grade: "3rd year", Students: ["@kenji", "@priya"] }, blocks: [{ title: "Overview", text: "Last year's seniors, led by council president [[kenji]]." }, { title: "Class history", text: "Graduated in March 2025, so there is no next class. Its students are now alumni: [[kenji]] and [[priya]]." }] },
      {
        key: "aiko",
        title: "Aiko Tanabe",
        type: "Supporting",
        props: { Year: "3rd year", Class: "@c3a25", "Class history": ["@c2a24", "@c3a25"], Clubs: ["@council"], Personality: ["dry humour", "reliable"] },
        blocks: [{ title: "Overview", text: "[[mina]]'s deputy on the [[council]] and her classmate since [[c2a24|Class 2-A (2024)]]." }],
      },
      {
        key: "kenji",
        title: "Kenji Mori",
        type: "Alumni",
        props: { Year: "Graduate", "Class history": ["@c3a24"], "Graduation year": "2025", Personality: ["earnest", "overcommitted"] },
        blocks: [
          { title: "Overview", text: "Former president of the [[council]], class of 2025. Now at university in the city, but still texts [[mina]] budget advice nobody asked for." },
          { title: "Backstory", text: "He was in 1-C in 2022 and 2-A in 2023 before [[c3a24|Class 3-A (2024)]], his final year. Only the last one has a card so far — earlier years are added the same way." },
        ],
      },
      {
        key: "priya",
        title: "Priya Shah",
        type: "Alumni",
        props: { Year: "Graduate", "Class history": ["@c3a24"], "Graduation year": "2025", Clubs: ["@art"], Personality: ["bold", "messy"] },
        blocks: [{ title: "Overview", text: "The last president of the [[art]] before [[hana]]. She left the mural idea behind as a sketch on the club-room wall." }],
      },
      { key: "art", title: "Art Club", type: "Culture & arts", props: { President: "@hana", Members: ["@hana"], "Club room": "@artroom", Meets: "Tue & Thu after school" }, blocks: [{ title: "Overview", text: "Three members, one kettle and a mural commission for the [[culturefest]]." }, { title: "Traditions", text: "Every member signs the underside of the big table in [[artroom]] on their last day." }] },
      { key: "track", title: "Track Team", type: "Sports", props: { President: "@theo", Members: ["@theo", "@sam"], Meets: "Every morning, 7:00" }, blocks: [{ title: "Overview", text: "Coached by [[delgado]]. Aiming for the regional relay at the [[sportsfest]]." }] },
      { key: "council", title: "Student Council", type: "Student council", props: { President: "@mina", Members: ["@mina", "@june"], Meets: "Mondays, lunch" }, blocks: [{ title: "Overview", text: "Runs the budget, the festivals and — according to [[riley]] — everyone's lives." }] },
      { key: "drama", title: "Drama Club", type: "Culture & arts", props: { Members: ["@riley"] }, blocks: [{ title: "Overview", text: "Staging a musical for the [[culturefest]] with four actors and a lot of cardboard." }] },
      // places
      { key: "town", title: "Maplewood", type: "Town", blocks: [{ title: "Overview", text: "A small river town: one high school, two bridges, and a café everyone pretends not to go to on dates." }] },
      { key: "maplewood", title: "Maplewood High School", type: "Place", aliases: ["Maplewood High"], props: { "Part of": "@town", Mood: ["busy", "sunny"] }, blocks: [{ title: "Overview", text: "Red-brick main building, a newer glass wing and a track that floods every June. Home of [[c2b|Class 2-B]], the [[art]] and far too many secrets." }] },
      { key: "rooftop", title: "The Rooftop", type: "Campus spot", props: { "Part of": "@maplewood", Mood: ["windy", "secret"] }, blocks: [{ title: "Overview", text: "Officially locked. Unofficially the best place in [[maplewood]] to eat lunch or say something you can't take back." }, { title: "What happens here", text: "[[hana]] sketches here at lunch. The [[confession]] happens here." }] },
      { key: "artroom", title: "Art Room", type: "Classroom", props: { "Part of": "@maplewood", Mood: ["quiet", "turpentine"] }, blocks: [{ title: "Overview", text: "North light, paint-spattered tables and a radiator that sings." }] },
      { key: "room2b", title: "Room 2-B", type: "Classroom", props: { "Part of": "@maplewood" }, blocks: [{ title: "Overview", text: "Third floor, east side. The clock has said 3:40 since 2019." }] },
      { key: "cafe", title: "Steep & Sweet", type: "Hangout", aliases: ["the café"], props: { "Part of": "@town", Mood: ["cosy", "gossip"] }, blocks: [{ title: "Overview", text: "Riverside café with window booths, barley tea and an owner who remembers every order." }] },
      { key: "riverbank", title: "The Riverbank Path", type: "Hangout", props: { "Part of": "@town", Mood: ["golden hour"] }, blocks: [{ title: "Overview", text: "The long way home. Cherry trees in April, fireworks in August." }] },
      { key: "okafors", title: "The Okafor House", type: "Home", props: { "Part of": "@town" }, blocks: [{ title: "Overview", text: "A narrow blue house two streets from the river, shared by [[hana]], [[sam]] and their mum." }] },
      // pairings
      { key: "hanatheo", title: "Hana & Theo", type: "Pairing", props: { Between: ["@hana", "@theo"], Stage: "Mutual pining", Tropes: ["slow burn", "borrowed item", "rooftop confession"] }, blocks: [{ title: "How they met", text: "An April downpour, one umbrella, and [[theo]] promising to bring it back tomorrow." }, { title: "Key moments", text: "- The [[umbrella]] incident\n- The relay at the [[sportsfest]]\n- The mural at the [[culturefest]]\n- The [[confession]]" }, { title: "What keeps them apart", text: "Both of them think the other one is just being nice." }] },
      { key: "junereily", title: "June & Riley", type: "Pairing", props: { Between: ["@june", "@riley"], Stage: "Friends", Tropes: ["rivals to lovers", "forced proximity"] }, blocks: [{ title: "How they met", text: "A budget meeting that ended in a shouting match about cardboard." }] },
      // events
      { key: "opening", title: "Opening Ceremony", type: "School event", props: { When: "8 April", Where: "@maplewood", Who: ["@hana", "@theo", "@june"] }, blocks: [{ title: "What happened", text: "The first day of second year. It rains. [[theo]] forgets his umbrella." }] },
      { key: "sportsfest", title: "Sports Festival", type: "School event", props: { When: "14 June", Where: "@maplewood", Who: ["@theo", "@sam", "@hana"], Chapter: "Chapter 2" }, blocks: [{ title: "What happened", text: "[[theo]] anchors the relay. [[hana]] draws the finish instead of cheering." }] },
      { key: "fireworks", title: "Summer Fireworks", type: "Date", props: { When: "10 August", Where: "@riverbank", Who: ["@hana", "@theo", "@june", "@riley"] }, blocks: [{ title: "What happened", text: "A group outing that is definitely, absolutely not a double date." }] },
      { key: "poster", title: "The Poster Incident", type: "Conflict", props: { When: "20 September", Where: "@maplewood", Who: ["@june", "@riley"] }, blocks: [{ title: "What happened", text: "[[riley]] covers the council notice board with musical posters. [[june]] takes it personally." }] },
      { key: "culturefest", title: "Culture Festival", type: "School event", props: { When: "3 November", Where: "@maplewood", Who: ["@hana", "@june", "@riley", "@mina"], Chapter: "Chapter 3" }, blocks: [{ title: "What happened", text: "The [[art]] mural is unveiled. The [[drama]] musical nearly collapses. [[mina]] cries (happy tears)." }] },
      { key: "confession", title: "Rooftop Confession", type: "Confession", props: { When: "3 November", Where: "@rooftop", Who: ["@hana", "@theo"] }, blocks: [{ title: "What happened", text: "After the festival, on the [[rooftop]], someone finally returns the [[umbrella]]." }, { title: "Why it matters", text: "Everything before this is the slow burn. Everything after is the story." }] },
      // keepsakes
      { key: "umbrella", title: "The Yellow Umbrella", type: "Keepsake", props: { "Belongs to": "@hana", Meaning: "A promise to see each other tomorrow" }, blocks: [{ title: "Description", text: "Yellow, slightly bent, with a duck-shaped handle. Currently in [[theo]]'s locker." }] },
      { key: "sketchbook", title: "Hana's Sketchbook", type: "Keepsake", props: { "Belongs to": "@hana", Meaning: "Everything she can't say" }, blocks: [{ title: "Description", text: "A5, black cover, covered in stickers from [[cafe]]." }] },
    ]));

    // ── Map ─────────────────────────────────────────────────────────────────
    await w.imageMap({
      key: "townmap",
      title: "Maplewood",
      i18n: { id: { title: "Peta Maplewood" } },
      template: "millbrook",
      layers: ["Hangouts", "Routes"],
      pins: [
        { at: [0.46, 0.42], label: "Maplewood High", i18n: { id: "SMA Maplewood" }, card: "maplewood", icon: "school", color: "#f9a8d4", size: "lg" },
        { at: [0.62, 0.58], label: "Steep & Sweet", i18n: { id: "Steep & Sweet" }, card: "cafe", icon: "coffee", color: "#fdba74", layer: "Hangouts" },
        { at: [0.3, 0.66], label: "The Okafor House", i18n: { id: "Rumah Keluarga Okafor" }, card: "okafors", icon: "house", color: "#93c5fd" },
        { at: [0.72, 0.36], label: "Riverbank Path", i18n: { id: "Jalan Tepi Sungai" }, card: "riverbank", icon: "tree-deciduous", color: "#86efac", layer: "Hangouts" },
      ],
      paths: [{ points: [[0.3, 0.66], [0.4, 0.55], [0.46, 0.42]], label: "The way to school", i18n: { id: "Jalan ke sekolah" }, color: "#f9a8d4", width: 4, dash: "dashed", layer: "Routes" }],
      labels: [{ at: [0.5, 0.12], text: "Maplewood", i18n: { id: "Maplewood" }, size: "lg", color: "#fdf2f8", font: "Fraunces", italic: true }],
    });

    // ── School calendar ─────────────────────────────────────────────────────
    await w.timeline({
      key: "year",
      title: "Second Year",
      i18n: { id: { title: "Tahun Kedua" } },
      granularity: "month",
      lanes: ["School", "Hana & Theo", "Clubs"],
      items: [
        { type: "age", title: "First term", i18n: { id: { title: "Semester pertama" } }, start: { year: 2025, month: 4, day: 8 }, end: { year: 2025, month: 7, day: 20 }, color: "#f9a8d4", icon: "school", lane: "School" },
        { type: "age", title: "School year 2024", i18n: { id: { title: "Tahun ajaran 2024" } }, start: { year: 2024, month: 4, day: 8 }, end: { year: 2025, month: 3, day: 20 }, color: "#94a3b8", icon: "calendar", cards: ["c1b24", "c2a24", "c3a24"], lane: "School" },
        { title: "Class of 2025 graduates", i18n: { id: { title: "Angkatan 2025 lulus" } }, start: { year: 2025, month: 3, day: 1 }, color: "#fcd34d", icon: "graduation-cap", cards: ["c3a24", "kenji", "priya"], lane: "School" },
        { title: "Classes move up a year", i18n: { id: { title: "Kenaikan kelas" } }, start: { year: 2025, month: 4, day: 7 }, color: "#a5b4fc", icon: "arrow-up-right", cards: ["c1b24", "c2b", "c2a24", "c3a25"], lane: "School" },
        { type: "age", title: "Second term", i18n: { id: { title: "Semester kedua" } }, start: { year: 2025, month: 9, day: 1 }, end: { year: 2025, month: 12, day: 22 }, color: "#c4b5fd", icon: "school", lane: "School" },
        { title: "Opening Ceremony", i18n: { id: { title: "Upacara Pembukaan" } }, start: { year: 2025, month: 4, day: 8 }, color: "#fcd34d", icon: "flag", cards: ["opening"], lane: "School" },
        { title: "The umbrella", i18n: { id: { title: "Payung itu" } }, start: { year: 2025, month: 4, day: 8 }, color: "#fde047", icon: "umbrella", cards: ["umbrella", "hana", "theo"], lane: "Hana & Theo" },
        { title: "Sports Festival", i18n: { id: { title: "Festival Olahraga" } }, start: { year: 2025, month: 6, day: 14 }, color: "#86efac", icon: "trophy", cards: ["sportsfest", "track"], lane: "Clubs" },
        { title: "Summer Fireworks", i18n: { id: { title: "Kembang Api Musim Panas" } }, start: { year: 2025, month: 8, day: 10 }, color: "#fb7185", icon: "sparkles", cards: ["fireworks"], lane: "Hana & Theo" },
        { title: "The Poster Incident", i18n: { id: { title: "Insiden Poster" } }, start: { year: 2025, month: 9, day: 20 }, color: "#fca5a5", icon: "megaphone", cards: ["poster", "june", "riley"], lane: "Clubs" },
        { title: "Culture Festival", i18n: { id: { title: "Festival Budaya" } }, start: { year: 2025, month: 11, day: 3 }, color: "#c4b5fd", icon: "palette", cards: ["culturefest", "art", "drama"], lane: "School" },
        { title: "Rooftop Confession", i18n: { id: { title: "Pengakuan di Atap" } }, start: { year: 2025, month: 11, day: 3 }, color: "#f472b6", icon: "heart", cards: ["confession"], lane: "Hana & Theo" },
      ],
    });

    // ── Periods (temporal mode): the chart and the cast change term by term ──
    await w.periods({
      granularity: "month",
      periods: [
        { key: "sy24", name: "School year 2024", start: [2024, 4], color: "#94a3b8" },
        { key: "term1", name: "First term", start: [2025, 4], color: "#f9a8d4" },
        { key: "summer", name: "Summer break", start: [2025, 7], color: "#fde68a" },
        { key: "term2", name: "Second term", start: [2025, 9], color: "#c4b5fd" },
        { key: "fest", name: "After the festival", start: [2025, 11], end: [2025, 12], color: "#fb7185" },
      ],
    });

    // ── Relationship chart ──────────────────────────────────────────────────
    await w.tree({
      key: "chart",
      title: "Who Likes Who",
      nodes: [
        { id: "hana", card: "hana", at: [0, 0] },
        { id: "theo", card: "theo", at: [360, 0] },
        { id: "june", card: "june", at: [-300, 220] },
        { id: "riley", card: "riley", at: [60, 260] },
        { id: "sam", card: "sam", at: [-300, -220] },
        { id: "nwosu", card: "nwosu", at: [0, -260] },
        { id: "mina", card: "mina", at: [-640, 220] },
        { id: "kenji", card: "kenji", at: [-980, 220] },
      ],
      edges: [
        // periods: the crushes run from the umbrella (First term) to the festival, then they're dating
        { from: "hana", to: "theo", rel: "Has a crush on", since: "term1", until: "term2" },
        { from: "theo", to: "hana", rel: "Has a crush on", since: "summer", until: "term2" },
        { from: "hana", to: "theo", rel: "Dating", since: "fest" },
        { from: "hana", to: "june", rel: "Best friend of" },
        { from: "june", to: "riley", rel: "Rival of", until: "term2" },
        { from: "june", to: "riley", rel: "Friend of", since: "fest" },
        { from: "theo", to: "riley", rel: "Rival of" },
        { from: "hana", to: "sam", rel: "Sibling" },
        { from: "nwosu", to: "hana", rel: "Teaches", since: "term1" },
        { from: "mina", to: "june", rel: "Upperclassman of" },
        { from: "kenji", to: "mina", rel: "Upperclassman of", until: "sy24" },
      ],
      notes: [
        { at: [420, -200], text: "Everyone knows except the two of them." },
        {
          at: [420, -400],
          text: "Temporal mode: pick a period in the toolbar to see who liked whom that term. The graph view has a time slider.",
          color: "#c4b5fd",
          i18n: { id: "Mode temporal: pilih periode di toolbar untuk melihat siapa suka siapa di semester itu. Graf punya penggeser waktu." },
        },
      ],
    });

    // Values per period: years and classes move up, relationship statuses follow the chart.
    const classes = { Year: { sy24: "1st year", term1: "2nd year" }, Class: { sy24: "@c1b24", term1: "@c2b" } };
    await w.propsOverTime("hana", { ...classes, Crush: { sy24: null, term1: "@theo" }, "Relationship status": { sy24: "Single", term1: "Crushing", fest: "Dating" } });
    await w.propsOverTime("theo", { ...classes, Crush: { sy24: null, summer: "@hana" }, "Relationship status": { sy24: "Single", summer: "Crushing", fest: "Dating" } });
    await w.propsOverTime("june", classes);
    await w.propsOverTime("riley", { "Relationship status": { term1: "Single", term2: "It's complicated" } });
    await w.propsOverTime("kenji", { Year: { sy24: "3rd year", term1: "Graduate" }, Class: { sy24: "@c3a24", term1: null } });

    // ── Plot board ──────────────────────────────────────────────────────────
    await w.canvas({
      key: "plot",
      title: "Season Plot Board",
      nodes: [
        { id: "s1", type: "section", at: [-40, -60], w: 520, h: 560, title: "Act 1 · Spring", color: "#f9a8d4" },
        { id: "s2", type: "section", at: [520, -60], w: 520, h: 560, title: "Act 2 · Summer", color: "#fde68a" },
        { id: "s3", type: "section", at: [1080, -60], w: 520, h: 560, title: "Act 3 · Autumn", color: "#c4b5fd" },
        { id: "a1", type: "card", card: "opening", at: [0, 0], parent: "s1" },
        { id: "a2", type: "text", at: [240, 20], text: "Theo borrows the umbrella. Promises to return it 'tomorrow'.", color: "#fde68a", sticky: true, parent: "s1" },
        { id: "b1", type: "card", card: "sportsfest", at: [560, 0], parent: "s2" },
        { id: "b2", type: "card", card: "fireworks", at: [800, 0], parent: "s2" },
        { id: "b3", type: "text", at: [560, 320], text: "June & Riley B-plot starts here.", color: "#bbf7d0", sticky: true, parent: "s2" },
        { id: "c1", type: "card", card: "culturefest", at: [1120, 0], parent: "s3" },
        { id: "c2", type: "card", card: "confession", at: [1360, 0], parent: "s3" },
      ],
      edges: [
        { from: "a1", to: "b1", label: "tension builds" },
        { from: "b2", to: "c1" },
        { from: "c1", to: "c2", label: "payoff", color: "#f472b6" },
      ],
    });

    // ── Dialogue ────────────────────────────────────────────────────────────
    await w.dialogue({
      key: "rooftoptalk",
      title: "Rooftop, After the Festival",
      start: "n1",
      nodes: [
        { id: "n1", speaker: "theo", at: [0, 0], line: "I brought something back. Took me seven months, but.", choices: [{ text: "Is that my umbrella?", to: "n2" }, { text: "Say nothing. Wait.", to: "n3" }] },
        { id: "n2", speaker: "hana", at: [-260, 200], line: "You kept it this whole time?", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n3", speaker: "theo", at: [260, 200], line: "Okay, the silence is worse. Say something. Anything.", choices: [{ text: "Continue", to: "n4" }] },
        { id: "n4", speaker: "theo", at: [0, 400], line: "I kept it so I'd have a reason to talk to you.", choices: [{ text: "Show him the sketchbook", to: "n5" }, { text: "Laugh", to: "n6" }] },
        { id: "n5", speaker: "hana", at: [-260, 600], line: "Page forty-one. I drew you eleven times. You were always looking the other way.", choices: [] },
        { id: "n6", speaker: "hana", at: [260, 600], line: "That is the worst excuse I have ever heard. …Keep it one more day.", choices: [] },
      ],
    });

    // ── Notes ───────────────────────────────────────────────────────────────
    await w.note("bible", "Series Bible", "## Tone\n\nWarm, funny, a little bittersweet. Nobody is a villain; everyone is scared of something.\n\n## Rules\n\n- Every chapter has one small, specific object ([[umbrella]], [[sketchbook]]).\n- The [[rooftop]] is only used for turning points.\n\n!secret Endgame: [[hanatheo]] get together at the [[culturefest]]; [[junereily]] is saved for season two.", {
      i18n: {
        id: {
          title: "Pedoman Serial",
          text: "## Nuansa\n\nHangat, lucu, sedikit pahit-manis. Tidak ada tokoh jahat; semua orang hanya sedang takut akan sesuatu.\n\n## Aturan\n\n- Setiap bab punya satu benda kecil yang spesifik ([[umbrella]], [[sketchbook]]).\n- [[rooftop]] hanya dipakai untuk titik balik.\n\n!secret Akhir cerita: [[hanatheo]] jadian di [[culturefest]]; [[junereily]] disimpan untuk musim kedua.",
        },
      },
    });
    await w.note("ideas", "Chapter Ideas", "- Sam finds the umbrella in Theo's locker\n- Rainy-day power cut in [[room2b]]\n- Mina's last council meeting\n- Riley teaches June stage combat (badly)", {
      i18n: { id: { title: "Ide Bab", text: "- Sam menemukan payung itu di loker Theo\n- Listrik padam saat hujan di [[room2b]]\n- Rapat OSIS terakhir Mina\n- Riley mengajari June adegan laga panggung (hasilnya kacau)" } },
    });

    // ── Manuscript manuscript ────────────────────────────────────────────────────
    await w.note(
      "classyears",
      "How Class Years Work",
      "## One card per class, per year\n\nClasses change every school year, so each year gets its own Class card: [[c1b24]] and [[c2b]] are the same students a year apart, linked with **Continues as** / **Continued from**. Likewise [[c2a24]] became [[c3a25]].\n\n## People keep a history\n\nEvery student lists their classes in **Class history**, oldest first: [[hana]] went from [[c1b24]] to [[c2b]], and [[mina]] from [[c2a24]] to [[c3a25]].\n\n## Graduates become alumni\n\nA graduating class like [[c3a24]] has no next class. Its students move to the **Alumni** subtype with a **Graduation year** — see [[kenji]] and [[priya]].",
      {
        i18n: {
          id: {
            title: "Cara Kerja Tahun Ajaran",
            text: "## Satu entri per kelas, per tahun\n\nKelas berganti setiap tahun ajaran, jadi setiap tahun punya entri Kelas sendiri: [[c1b24]] dan [[c2b]] adalah murid-murid yang sama dengan selisih setahun, dihubungkan lewat **Berlanjut menjadi** / **Lanjutan dari**. Begitu pula [[c2a24]] yang menjadi [[c3a25]].\n\n## Setiap orang punya riwayat\n\nSetiap murid mencantumkan kelas-kelasnya di **Riwayat kelas**, mulai dari yang paling lama: [[hana]] dari [[c1b24]] ke [[c2b]], dan [[mina]] dari [[c2a24]] ke [[c3a25]].\n\n## Lulusan menjadi alumni\n\nKelas yang lulus seperti [[c3a24]] tidak punya kelas lanjutan. Murid-muridnya pindah ke subtipe **Alumni** dengan **Tahun lulus** — lihat [[kenji]] dan [[priya]].",
          },
        },
      },
    );

    await w.story({
      key: "novel",
      title: "The Borrowed Umbrella",
      subtitle: "A Maplewood High story",
      i18n: { id: { title: "Payung Pinjaman", subtitle: "Sebuah kisah SMA Maplewood" } },
      author: "Demo Author",
      cover: { style: "paperback", color: "#9d3b6b", texture: "linen" },
      chapters: [
        {
          title: "Rain on the First Day",
          i18n: {
            id: {
              title: "Hujan di Hari Pertama",
              text: "Hujan turun di hari pertama kelas dua, dan [[hana|Hana]] menganggapnya sebagai penghinaan pribadi.\n\nIa berdiri di bawah kanopi gedung utama dengan payung kuningnya yang sudah terbuka, menyaksikan halaman sekolah berubah menjadi danau dangkal. Semua orang berlari ke gerbang dengan tas di atas kepala.\n\nSemua orang, kecuali [[theo|Theo Marchetti]], yang berhenti di sampingnya, basah kuyup sampai ke kerah, lalu berkata, \"Payungmu bagus sekali.\"\n\n\"Gagangnya berbentuk bebek.\"\n\n\"Aku lihat, kok. Besok kukembalikan. Janji.\"\n\nIa belum tahu bahwa *besok* itu akan memakan waktu tujuh bulan.",
            },
          },
          text: "It rained on the first day of second year, which [[hana|Hana]] took as a personal insult.\n\nShe stood under the awning of the main building with her yellow umbrella already open, watching the courtyard turn into a shallow lake. Everyone else ran for the gates with their bags over their heads.\n\nEveryone except [[theo|Theo Marchetti]], who stopped beside her, soaked to the collar, and said, \"That's a really good umbrella.\"\n\n\"It has a duck on the handle.\"\n\n\"I can see that. I'll bring it back tomorrow. Promise.\"\n\nShe did not know yet that *tomorrow* would take seven months.",
        },
        {
          title: "The Relay",
          // Text left untranslated on purpose: /read?lang=id shows this chapter in English with a "not translated yet" note.
          i18n: { id: { title: "Lari Estafet" } },
          text: "The [[sportsfest|Sports Festival]] smelled like sunscreen and cut grass. [[june|June]] had a clipboard. [[sam|Sam]] had a sweatband. Hana had her sketchbook.\n\nWhen the anchor leg started, the whole stand rose to its feet. Hana stayed seated and drew the finish line before it happened: a boy with his arms thrown back, a yellow smudge of something tucked under the stand where his bag was.\n\nShe didn't look up until June elbowed her. \"He's looking for you,\" June said. \"Obviously.\"\n\n\"He's looking for his team.\"\n\n\"Hana. His team is on the track.\"",
        },
        {
          title: "Page Forty-One",
          i18n: {
            id: {
              title: "Halaman Empat Puluh Satu",
              text: "Setelah [[culturefest|Festival Budaya]], pintu [[rooftop|atap]] tidak terkunci. Biasanya pintu itu selalu terkunci.\n\nTheo sudah ada di sana, memegang payung kuning bergagang bebek.\n\n\"Ada yang ingin kukembalikan,\" katanya.",
            },
          },
          text: "After the [[culturefest|Culture Festival]], the [[rooftop|rooftop]] door was unlocked. It was never unlocked.\n\nTheo was already there, holding a yellow umbrella with a duck on the handle.\n\n\"I brought something back,\" he said.",
          publish: false,
        },
      ],
      notes: [
        { title: "Umbrella callbacks", i18n: { id: { title: "Benang merah payung", text: "Bab 1 memulainya, bab 2 menyembunyikannya di bawah tribun, bab 3 menuntaskannya." } }, text: "Chapter 1 sets it up, chapter 2 hides it under the stand, chapter 3 pays it off.", chapter: 1 },
        { title: "Keep June funny", i18n: { id: { title: "Buat June tetap lucu", text: "Setiap dialog June harus setengah bercanda, setengah peringatan." } }, text: "Every June line should be half a joke and half a warning." },
      ],
    });

    // ── Interactive story: the reader is the new transfer student ───────────
    w.interactiveStory({
      key: "festival",
      title: "Festival Week",
      subtitle: "An interactive Maplewood High story",
      i18n: { id: { title: "Pekan Festival", subtitle: "Kisah interaktif SMA Maplewood", chapters: ["Pekan Pindahan", "Hari Festival"] } },
      author: "Demo Author",
      cover: { style: "paperback", color: "#b4457a", texture: "linen" },
      chapters: ["Transfer Week", "Festival Day"],
      variables: [
        { key: "name", name: "Your name", i18n: { id: { name: "Namamu", group: "Kamu" } }, kind: "text", initial: "New kid", visible: false, group: "You" },
        { key: "courage", name: "Courage", i18n: { id: { name: "Keberanian", group: "Kamu", description: "Ditambahkan ke lemparan dadumu saat kamu keluar dari zona nyaman." } }, initial: 2, min: 0, max: 5, group: "You", description: "Added to your roll when you step out of your comfort zone." },
        { key: "hana", name: "Hana's friendship", i18n: { id: { name: "Persahabatan Hana", group: "Teman" } }, initial: 3, min: 0, max: 10, display: "hearts", group: "Friends", bind: { card: "hana", prop: "Friendship" } },
        { key: "riley", name: "Riley's friendship", i18n: { id: { name: "Persahabatan Riley", group: "Teman" } }, initial: 3, min: 0, max: 10, display: "hearts", group: "Friends", bind: { card: "riley", prop: "Friendship" } },
        { key: "june", name: "June's friendship", i18n: { id: { name: "Persahabatan June", group: "Teman" } }, initial: 3, min: 0, max: 10, display: "hearts", group: "Friends", bind: { card: "june", prop: "Friendship" } },
      ],
      start: "start",
      scenes: [
        {
          key: "start",
          title: "Room 2-B",
          i18n: {
            id: {
              title: "Ruang 2-B",
              text: "Jam di [[room2b|Ruang 2-B]] menunjukkan pukul 3.40. Sejak pagi, jam itu terus menunjukkan pukul 3.40.\n\n\"Anak-anak, ini murid pindahan kita,\" kata [[nwosu|Bu Nwosu]]. \"Mau memperkenalkan diri?\"\n\nDua puluh delapan wajah menoleh ke arahmu. Di bangku dekat jendela, seorang gadis berjepit rambut kuning berhenti menggambar.",
            },
          },
          text: "The clock in [[room2b|Room 2-B]] says 3:40. It has said 3:40 all morning.\n\n\"Everyone, this is our transfer student,\" says [[nwosu|Ms. Nwosu]]. \"Would you like to introduce yourself?\"\n\nTwenty-eight faces turn toward you. In the window seat, a girl with a yellow hair clip stops drawing.",
        },
        {
          key: "intro",
          title: "The empty desk",
          i18n: {
            id: {
              title: "Bangku yang kosong",
              text: "\"{{Namamu}},\" ulang Bu Nwosu sambil menuliskannya di papan. \"Silakan duduk di belakang [[hana|Hana]].\"\n\nSaat jam makan siang, sudah ada tiga orang yang mengajakmu membantu [[culturefest|Festival Budaya]]: Hana untuk mural [[art|Klub Seni]], [[riley|Riley]] untuk drama musikal [[drama|Klub Drama]], dan [[june|June]] untuk [[council|OSIS]] — katanya itu bukan ajakan, melainkan perintah.",
            },
          },
          text: "\"{{Your name}},\" Ms. Nwosu repeats, writing it on the board. \"Sit behind [[hana|Hana]], please.\"\n\nBy lunch, three people have invited you to help with the [[culturefest|Culture Festival]]: Hana for the [[art|Art Club]] mural, [[riley|Riley]] for the [[drama|Drama Club]] musical, and [[june|June]] for the [[council|Student Council]], who says it is not an invitation so much as an order.",
        },
        {
          key: "art",
          title: "The mural",
          i18n: {
            id: {
              title: "Mural",
              text: "[[artroom|Ruang Seni]] berbau terpentin dan debu radiator. Hana menyodorkan kuas tanpa mengangkat kepala.\n\n!if courage >= 3: Kamu menyapukan garis tegas melintasi langit. Hana menatapnya lama, lalu tertawa lepas.\n\nSebelum kamu pulang, ia menyelipkan [[sketchbook|buku sketsanya]] ke tanganmu. \"Selesaikan panel ini di rumah. Jangan lihat halaman terakhir.\"",
            },
          },
          text: "The [[artroom|Art Room]] smells like turpentine and radiator dust. Hana hands you a brush without looking up.\n\n!if courage >= 3: You paint a bold line straight across the sky. Hana stares at it for a long second, then laughs out loud.\n\nBefore you leave, she presses her [[sketchbook|sketchbook]] into your hands. \"Finish the panel at home. Don't look at the last page.\"",
          onEnter: [{ give: "sketchbook" }],
        },
        { key: "drama", i18n: { id: { title: "Latihan", text: "Riley melemparkan naskah kepadamu. \"Kamu pemeran pengganti untuk semua peran. Selamat.\"\n\nKalian mengulang babak kedua empat kali. Di putaran keempat, kamu hafal setiap dialog — termasuk yang dilupakan semua orang." } }, title: "Rehearsal", text: "Riley throws you a script. \"You're the understudy for everyone. Congratulations.\"\n\nYou run the second act four times. By the fourth, you know every line — including the ones nobody else remembers." },
        { key: "council", i18n: { id: { title: "Anggaran", text: "June menyodorkan lembar anggaran di atas meja. \"Klub drama menghabiskan seluruh anggaran kardus kita. Untuk *kardus*.\"\n\nKalian membereskan angka-angkanya bersama. Ia hampir tersenyum." } }, title: "The budget", text: "June slides a spreadsheet across the desk. \"The drama club spent our entire cardboard budget. On *cardboard*.\"\n\nYou fix the numbers together. She almost smiles." },
        {
          key: "eve",
          title: "The night before",
          i18n: {
            id: {
              title: "Malam sebelumnya",
              endingTitle: "Akhir bab satu",
              text: "Sekolah mulai sepi. Di bawah sana, [[theo|Theo]] masih berlari di lintasan, putaran demi putaran, seolah sedang berusaha kabur dari sebuah keputusan.\n\n!if has sketchbook: Buku sketsa itu terasa berat di tasmu. Kamu tidak melihat halaman terakhirnya. Yah, hampir tidak.\n\nBesok festivalnya.",
            },
          },
          text: "The school empties out. Somewhere below, [[theo|Theo]] is still on the track, running laps like he is trying to outrun a decision.\n\n!if has sketchbook: The sketchbook is heavy in your bag. You do not look at the last page. Mostly.\n\nTomorrow is the festival.",
          ending: { kind: "continue", title: "End of chapter one" },
        },
        {
          key: "fest",
          chapter: 1,
          title: "Festival morning",
          i18n: {
            id: {
              title: "Pagi festival",
              text: "Lorong-lorong penuh lampion kertas dan kepanikan. Riley menarik lengan bajumu. \"Pemeran utama kita kehilangan suara. Kamu hafal dialognya. Tolong.\"\n\nTirai dibuka dua puluh menit lagi.",
            },
          },
          text: "The halls are full of paper lanterns and panic. Riley grabs your sleeve. \"Our lead has lost her voice. You know the lines. Please.\"\n\nThe curtain goes up in twenty minutes.",
          timer: { seconds: 30, choice: "stay" },
        },
        {
          key: "stage",
          chapter: 1,
          title: "Curtain call",
          i18n: { id: { title: "Salam penutup", text: "Kamu tepat di setiap tanda panggung. Saat lampu menyala, seisi aula berdiri, dan Riley menangis tersedu-sedu di balik mahkota kardus." } },
          text: "You hit every mark. When the lights come up, the whole gym is on its feet and Riley is crying into a cardboard crown.",
          onEnter: [{ setProp: ["culturefest", "Outcome", "The musical was saved"] }],
        },
        { key: "fright", chapter: 1, i18n: { id: { title: "Demam panggung", text: "Lampunya terang sekali. Dialog pertamamu sudah di ujung lidah — lalu lenyap." } }, title: "Stage fright", text: "The lights are so bright. Your first line is right there — and then it isn't." },
        { key: "rescued", chapter: 1, i18n: { id: { title: "June datang menolong", text: "June melangkah ke panggung sambil membawa papan klip, mengumumkan \"jeda singkat karena alasan anggaran\", lalu menggandeng sikumu keluar panggung sambil tertawa." } }, title: "June to the rescue", text: "June marches onto the stage with a clipboard, announces a \"brief intermission for budgetary reasons\" and walks you off by the elbow, laughing." },
        {
          key: "mural",
          chapter: 1,
          title: "The unveiling",
          i18n: {
            id: {
              title: "Pembukaan mural",
              text: "Mural dibuka tepat tengah hari: seluruh [[maplewood|SMA Maplewood]], dan semua orang di dalamnya.\n\n!if has sketchbook: Panelmu ada di pojok — seorang anak laki-laki di lintasan, berlari menuju sebuah payung kuning.",
            },
          },
          text: "The mural drops at noon: the whole of [[maplewood|Maplewood High]], and everyone in it.\n\n!if has sketchbook: Your panel is in the corner — a boy on a track, running toward a yellow umbrella.",
          onEnter: [{ setProp: ["culturefest", "Outcome", "The mural stole the show"] }],
        },
        {
          key: "rooftop",
          chapter: 1,
          title: "The rooftop at sunset",
          i18n: {
            id: {
              title: "Atap saat senja",
              text: "Pintu [[rooftop|atap]] tidak terkunci. Hana dan Theo sudah ada di sana, berdiri dengan jarak yang dijaga sangat hati-hati.\n\nSudah cukup lama mereka tidak bicara. Kamu bisa merasakannya.",
            },
          },
          text: "The [[rooftop|rooftop]] door is unlocked. Hana and Theo are already there, standing a very careful distance apart.\n\nNeither of them has said anything in a while. You can tell.",
        },
        { key: "matchmaker", chapter: 1, i18n: { id: { title: "Halaman empat puluh satu", endingTitle: "Mak Comblang", text: "Theo lama menatap gambar itu. Lalu ia mengeluarkan sebuah payung kuning dari tasnya.\n\nKamu pergi sebelum ada yang melihatmu senyum-senyum sendiri." } }, title: "Page forty-one", text: "Theo looks at the drawing for a long time. Then he takes a yellow umbrella out of his bag.\n\nYou leave before anyone can see you grinning.", ending: { kind: "good", title: "Matchmaker" } },
        { key: "crew", chapter: 1, i18n: { id: { title: "Kru festival", endingTitle: "Kru Festival", text: "Kamu mendapati June dan Riley berdebat soal siapa yang menyelamatkan festival. Akhirnya mereka sepakat: kamu. Kalian makan crêpe festival di tangga sampai lampion-lampion padam." } }, title: "The festival crew", text: "You find June and Riley arguing about who saved the festival. They both decide it was you. You all eat festival crêpes on the steps until the lanterns go out.", ending: { kind: "good", title: "The Festival Crew" } },
        { key: "home", chapter: 1, i18n: { id: { title: "Jalan pulang yang panjang", endingTitle: "Sekadar Festival Biasa", text: "Kamu pulang menyusuri sungai. Minggu pertama yang menyenangkan. Minggu depan, mungkin, kamu akan tinggal lebih lama." } }, title: "The long way home", text: "You walk home along the river. It was a good first week. Next week, maybe, you'll stay.", ending: { kind: "neutral", title: "Just Another Festival" } },
        // Text left untranslated on purpose: /play?lang=id shows it in English with a "not translated yet" note.
        { key: "frozen", chapter: 1, i18n: { id: { title: "Tak ada yang datang", endingTitle: "Demam Panggung" } }, title: "Nobody comes", text: "You make it through the scene somehow. Nobody mentions it afterwards, which is worse.", ending: { kind: "bad", title: "Stage Fright" } },
      ],
      choices: [
        { from: "start", i18n: { id: { label: "Perkenalkan dirimu", placeholder: "Namamu" } }, label: "Introduce yourself", to: "intro", input: { var: "name", placeholder: "Your name" } },
        { from: "intro", i18n: { id: { label: "Bantu Hana mengerjakan mural" } }, label: "Help Hana with the mural", to: "art", effects: [{ add: ["hana", 2] }] },
        { from: "intro", i18n: { id: { label: "Berlatih bersama Riley" } }, label: "Rehearse with Riley", to: "drama", effects: [{ add: ["riley", 2] }, { add: ["courage", 1] }] },
        { from: "intro", i18n: { id: { label: "Bereskan anggaran bersama June" } }, label: "Fix the budget with June", to: "council", effects: [{ add: ["june", 2] }] },
        { from: "art", i18n: { id: { label: "Pulang" } }, label: "Walk home", to: "eve" },
        { from: "drama", i18n: { id: { label: "Pulang" } }, label: "Walk home", to: "eve" },
        { from: "council", i18n: { id: { label: "Pulang" } }, label: "Walk home", to: "eve" },
        { from: "eve", i18n: { id: { label: "Pagi festival" } }, label: "Festival morning", to: "fest" },
        { from: "fest", i18n: { id: { label: "Naik ke panggung" } }, label: "Step on stage", to: "stage", check: { var: "courage", formula: "d20", dc: 12, fail: "fright", failEffects: [{ add: ["courage", -1] }] }, effects: [{ add: ["riley", 2] }, { add: ["courage", 1] }] },
        { key: "stay", from: "fest", i18n: { id: { label: "Tetap di dekat mural" } }, label: "Stay with the mural", to: "mural", effects: [{ add: ["hana", 1] }] },
        { from: "fright", i18n: { id: { label: "June turun tangan" } }, label: "June steps in", to: "rescued", kind: "auto", when: { var: "june", op: "gte", value: 5 }, effects: [{ add: ["june", 1] }] },
        { from: "fright", i18n: { id: { label: "Tak ada yang datang" } }, label: "Nobody comes", to: "frozen", kind: "auto" },
        { from: "stage", i18n: { id: { label: "Cari semua orang di atap" } }, label: "Find everyone on the rooftop", to: "rooftop" },
        { from: "rescued", i18n: { id: { label: "Cari semua orang di atap" } }, label: "Find everyone on the rooftop", to: "rooftop" },
        { from: "mural", i18n: { id: { label: "Cari semua orang di atap" } }, label: "Find everyone on the rooftop", to: "rooftop" },
        {
          from: "rooftop",
          label: "Hand Theo the sketchbook, open to the last page",
          i18n: { id: { label: "Berikan buku sketsa itu kepada Theo, terbuka di halaman terakhir", lockedHint: "Kamu butuh buku sketsa Hana — dan kepercayaannya." } },
          to: "matchmaker",
          when: [{ item: "sketchbook" }, { var: "hana", op: "gte", value: 5 }],
          lockedHint: "You'd need Hana's sketchbook — and her trust.",
          effects: [{ take: "sketchbook" }, { setProp: ["hanatheo", "Stage", "Dating"] }],
        },
        {
          from: "rooftop",
          label: "Leave them be and find June and Riley",
          i18n: { id: { label: "Biarkan mereka berdua dan cari June serta Riley", lockedHint: "Kamu harus akrab dengan mereka berdua." } },
          to: "crew",
          when: { all: [{ var: "june", op: "gte", value: 4 }, { var: "riley", op: "gte", value: 4 }] },
          lockedHint: "You'd need to be close to both of them.",
          effects: [{ setProp: ["junereily", "Stage", "Crush"] }],
        },
        { from: "rooftop", i18n: { id: { label: "Pulang lebih awal" } }, label: "Head home early", to: "home" },
      ],
    });

    // ── Real-world location scouting + the school building ──────────────────
    await w.worldMap({
      key: "scouting",
      title: "Location Scouting",
      preset: "modern",
      style: { buildings3d: true, labelScale: 1.1 },
      camera: { center: [137.9705, 36.2365], zoom: 14.6, pitch: 45, bearing: -12 },
      layers: ["Everyday", "Dates"],
      pins: [
        { at: [137.9648, 36.2392], label: "Maplewood High (stand-in)", card: "maplewood", icon: "school", color: "#db2777", size: "lg" },
        { at: [137.9722, 36.2327], label: "Steep & Sweet", card: "cafe", icon: "coffee", color: "#ea580c", layer: "Everyday" },
        { at: [137.9788, 36.2405], label: "The Okafor House", card: "okafors", icon: "house", color: "#2563eb", layer: "Everyday" },
        { at: [137.9745, 36.2338], label: "Fireworks spot", card: "fireworks", icon: "sparkles", color: "#e11d48", layer: "Dates" },
      ],
      paths: [{ points: [[137.9788, 36.2405], [137.9745, 36.2372], [137.9695, 36.2382], [137.9648, 36.2392]], label: "Hana's walk to school", card: "hana", color: "#db2777", width: 5, dash: "dashed", layer: "Everyday" }],
      zones: [{ points: [[137.9705, 36.2322], [137.9785, 36.2334], [137.9782, 36.2348], [137.9702, 36.2336]], label: "The Riverbank Path", card: "riverbank", color: "#16a34a", opacity: 0.25, layer: "Dates" }],
      labels: [{ at: [137.9705, 36.2445], text: "Maplewood, as scouted", size: "md", color: "#831843", italic: true }],
    });
    await w.indoorPlan({
      key: "building",
      title: "Main Building",
      templates: ["school-hallway", "classroom", "school-rooftop"],
      renameFloors: ["1st floor", "3rd floor · Room 2-B", "Rooftop"],
      rooms: { "Room 1-A": "c1a", "Room 2-B": "room2b", "Roof deck": "rooftop" },
    });

    // Embeds on cards (maps/timelines/trees exist now)
    await w.cards(withId([
      {
        key: "guide",
        title: "Welcome to Maplewood",
        type: "Place",
        props: { "Part of": "@town" },
        cover: "✿",
        blocks: [
          { title: "Start here", text: "This sample world shows a complete **School life & romance** setup: the cast in [[c2b|Class 2-B]], clubs, places around [[town]], pairings like [[hanatheo]], a school calendar, a relationship chart and a manuscript." },
          { title: "Town map", embed: "townmap" },
          { title: "Location scouting (real-world map)", embed: "scouting" },
          { title: "The main building", embed: "building" },
          { title: "The year so far", embed: "year" },
          { title: "Relationships", embed: "chart" },
        ],
      },
    ]));

    // ── Tools ──────────────────────────────────────────────────────────────
    // Every tool is installed and used once or more; the welcome card lists where (w.toolsTour).
    await w.installTools("all");
    await w.table({
      key: "clubtimes",
      title: "Club Timetable",
      columns: [["Club", "card"], ["Meets", "text"], ["Where", "card"], ["Advisor", "card"], ["Members", "number"], ["Takes 1st years", "check"]],
      rows: [
        ["@art", "Tue & Thu after school", "@artroom", "@nwosu", 3, true],
        ["@track", "Every morning, 7:00", "@maplewood", "@delgado", 14, true],
        ["@council", "Mondays, lunch", "@room2b", null, 6, false],
        ["@drama", "Wed & Fri after school", "@maplewood", null, 4, true],
      ],
    });
    await w.dictionary({
      key: "slang",
      title: "Maplewood Hallway Slang",
      language: "Maplewood slang",
      notes: "What second-years actually say. The Art Club writes notes in its own doodle cipher so the council can't read them.",
      script: { name: "Art Club doodle cipher", map: "a=△ e=○ i=│ o=□ u=▽ h=♡ n=∩ t=⊤ s=∫ r=ɾ m=ʍ" },
      entries: [
        { word: "rooftopping", pos: "verb", senses: [["to vanish at lunch to somewhere you're not allowed", "Where's Hana? — Rooftopping again.", ""]], card: "rooftop" },
        { word: "umbrella", pos: "verb", senses: [["to keep something of someone's so you have a reason to see them", "He's been umbrella-ing her since April.", ""]], etym: "from the Theo incident, April", card: "umbrella" },
        { word: "three-forty", pos: "noun", senses: ["any moment that refuses to end", "a class taught by the stopped clock"], etym: "the clock in Room 2-B", card: "room2b" },
        { word: "steeping", pos: "verb", senses: [["sitting in Steep & Sweet pretending it isn't a date", "We're not dating, we're just steeping.", ""]], card: "cafe" },
        { word: "anchor", pos: "noun", senses: ["the person a group is quietly waiting for"], etym: "from the last leg of a relay", card: "track" },
        { word: "cardboard", pos: "noun", senses: ["the Drama Club's entire budget"], card: "drama" },
        { word: "cardboarded", pos: "adjective", senses: [["over budget in a way that is somehow funny", "The musical is completely cardboarded.", ""]], etym: "cardboard + -ed", from: "cardboard" },
        { word: "eleven", pos: "noun", senses: ["a crush you keep redrawing and never mention"], tags: ["art club only"] },
      ],
    });
    await w.embed({
      key: "chime",
      title: "The Maplewood Chime",
      caption: "The four-note chime that ends every lesson (recorded by the Art Club, who swear it's slightly flat).",
      wav: {
        seconds: 7,
        notes: [
          { at: 0.1, freq: 783.99, dur: 1.6 },
          { at: 0.8, freq: 659.25, dur: 1.6 },
          { at: 1.5, freq: 523.25, dur: 1.6 },
          { at: 2.2, freq: 587.33, dur: 2.2 },
          { at: 3.6, freq: 392.0, dur: 1.6 },
          { at: 4.3, freq: 587.33, dur: 1.6 },
          { at: 5.0, freq: 659.25, dur: 1.6 },
          { at: 5.7, freq: 523.25, dur: 1.3 },
        ],
      },
    });
    await w.soundscape({
      key: "moods",
      title: "Maplewood Moods",
      scenes: [
        { name: "Rain on the Rooftop", category: "Nature", layers: [["rain", 0.65], ["wind", 0.25], ["hum", 0.08]] },
        { name: "Culture Festival Night", category: "Community", layers: [["crowd", 0.6], ["chimes", 0.35], ["fire", 0.12]] },
        { name: "Fireworks by the River", category: "Nature", layers: [["crickets", 0.5], ["stream", 0.4], ["crowd", 0.2]] },
        { name: "After School, Art Room", category: "Settlements", layers: [["hum", 0.2], ["rain", 0.2], ["birds", 0.15], ["bells", 0.05]] },
      ],
      pads: [["School bell", "bell"], ["Heartbeat", "heartbeat"], ["Sparkle", "sparkle"], ["Door creak", "creak"], ["Thunderclap", "thunder"], ["Whoosh", "whoosh"]],
    });
    await w.tradeNetwork({
      key: "stalls",
      title: "Festival Stall Economy",
      goods: [
        { id: "crepes", name: "Crêpes", icon: "cake-slice", price: 3, color: "#f9a8d4" },
        { id: "tea", name: "Barley tea", icon: "cup-soda", price: 2, color: "#fde68a" },
        { id: "tickets", name: "Raffle tickets", icon: "ticket", price: 1, color: "#c4b5fd" },
        { id: "stickers", name: "Club stickers", icon: "sticker", price: 1.5, color: "#86efac" },
        { id: "postcards", name: "Mural postcards", icon: "mail", price: 2.5, color: "#7dd3fc" },
      ],
      markets: [
        { id: "m-art", name: "Art Club stall", at: [80, 60], card: "art", supply: { stickers: 4, postcards: 3 }, demand: { tea: 2, crepes: 1 } },
        { id: "m-drama", name: "Drama Club box office", at: [440, 20], card: "drama", supply: { tickets: 8 }, demand: { crepes: 2, tea: 2, stickers: 1 } },
        { id: "m-council", name: "Council HQ", at: [780, 140], card: "council", supply: { tickets: 2 }, demand: { postcards: 1, tea: 1 } },
        { id: "m-cafe", name: "Steep & Sweet pop-up", at: [260, 360], card: "cafe", supply: { crepes: 6, tea: 6 }, demand: { stickers: 1, postcards: 1 } },
        { id: "m-track", name: "Track Team grill", at: [640, 400], card: "track", supply: { crepes: 2 }, demand: { tea: 4, tickets: 1 } },
      ],
      routes: [
        ["m-art", "m-cafe", 1, 0.02],
        ["m-cafe", "m-drama", 1, 0.05],
        ["m-drama", "m-council", 1, 0.1, 3],
        ["m-council", "m-track", 1, 0.05],
        ["m-track", "m-cafe", 2, 0.02],
        ["m-art", "m-drama", 1, 0.03],
      ],
    });
    await w.conversation({
      key: "groupchat",
      title: "Group Chat: Festival Eve",
      lines: [
        ["june", "Reminder: stalls set up at 7. Not 7:05. Seven."],
        ["riley", "Define 'set up'. Emotionally? Because I'm not ready emotionally."],
        ["sam", "hana is still at school btw. rooftop light is on"],
        ["hana", "I'm finishing a panel. Also, Sam, stop reporting on me."],
        ["theo", "I can bring her an umbrella. It's going to rain."],
        ["june", "Theo. You have had her umbrella since APRIL."],
        ["theo", "…I can bring her HER umbrella."],
        ["riley", "Scene. Curtain. Standing ovation."],
      ],
    });
    await w.worldGraph({ key: "castgraph", title: "Cast & Clubs Graph", hideDocs: true });
    await w.clocks({
      key: "countdown",
      title: "Festival Countdown",
      clocks: [
        { name: "Mural finished", segments: 8, filled: 6, color: "#f9a8d4", card: "art", note: "Two panels left — one of them is Theo." },
        { name: "Musical holds together", segments: 6, filled: 2, color: "#c4b5fd", card: "drama" },
        { name: "Budget balanced", segments: 4, filled: 4, color: "#86efac", card: "council", note: "June did it at 1 a.m." },
        { name: "Umbrella returned", segments: 4, filled: 3, color: "#facc15", card: "umbrella", note: "He has run out of excuses." },
      ],
    });
    await w.chat({
      key: "classchat",
      title: "Chat: The 2-B Group Chat",
      skin: "messenger",
      name: "cardboard is a lifestyle 👑",
      members: ["hana", "june", "riley", "theo", "sam"],
      pov: "hana",
      theme: "dark",
      accent: "#f9a8d4",
      messages: [
        ["day", "Saturday, 20 September"],
        ["june", "who put forty musical posters on the council notice board. asking nicely. once.", { time: "19:02" }],
        ["riley", "define \"put\"", { time: "19:03" }],
        ["riley", "ok it was me but they're GOOD posters", { time: "19:03", id: "good", react: { "😂": ["hana", "theo"] } }],
        ["june", "they're covering the fire drill schedule, riley", { time: "19:05", reply: "good" }],
        ["riley", "then the fire can buy a ticket like everyone else", { time: "19:05", react: { "💀": ["theo"] } }],
        ["hana", "i'm staying out of this. i only did the lettering", { time: "19:07", status: "read" }],
        ["theo", "wait", { time: "19:09" }],
        ["theo", "hana did u draw the one w the cardboard crown", { time: "19:09", id: "crown" }],
        ["hana", "…maybe", { time: "19:11", reply: "crown", status: "read" }],
        ["theo", "i took one home. its on my wall now", { time: "19:11", react: { "👀": ["june", "riley"] } }],
        ["june", "THEO. that is council property", { time: "19:12" }],
        ["riley", "it's DRAMA property. and now it's art", { time: "19:12" }],
        ["system", "Riley renamed the group from “2-B (no teachers)” to “cardboard is a lifestyle 👑”"],
        ["system", "June added Sam"],
        ["hana", "june why would you add my BROTHER", { time: "19:15", status: "read" }],
        ["june", "backup. he's on track, he can make theo give the poster back", { time: "19:15" }],
        ["sam", "hi!! theo doesn't have to give anything back. he's really good at keeping things ☂️", { time: "19:16", id: "keep", react: { "☂️": ["june", "riley"] } }],
        ["theo", "sam. SAM.", { time: "19:16" }],
        ["hana", "what does that mean", { time: "19:17", reply: "keep", status: "read" }],
        ["sam", "nothing! goodnight!! 🏃", { time: "19:17" }],
      ],
    });
    w.appendBlocks("poster", [{ title: "The group chat that night", embed: "classchat", i18n: { id: { title: "Obrolan grup malam itu" } } }]);
    w.appendBlocks("theo", [{ title: "Traits", tool: "radar-chart", data: radarData("#7dd3fc", [["Courage", 7], ["Kindness", 8], ["Humour", 9], ["Focus", 4], ["Honesty", 5], ["Speed", 10]]) }]);
    w.toolsTour("guide", {
      notes: {
        chat: "The 2-B group chat on the night of the Poster Incident, seen from Hana's phone.",
        embed: "An audio file from the world's media.",
        "trade-routes": "Press play to watch crêpes flow to the thirstiest stall.",
      },
    });

    const r = await w.finish({
      wiki: { visibility: "unlisted", layout: "default", title: "Maplewood High", description: "The unofficial guidebook to second year.", featured: ["hana", "theo", "hanatheo", "maplewood"], banner: true, colorPreset: "rosewood" },
    });
    return { worldId: w.worldId, ...r };
  },
};

export default def;

// ═══ Bahasa Indonesia ═══════════════════════════════════════════════════════════════════════════════
// Maplewood is fully bilingual. Every card's Indonesian version lives in CARDS_ID and is attached by withId(),
// which fails the seed when a card or one of its blocks has no translation. Property labels, select options and
// block titles are translated once per kit (tables below); [[key]] mentions render the target's Indonesian title.

type Kind = "character" | "pairing" | "class" | "club" | "place" | "event" | "item";

const KIND_OF: Record<string, Kind> = {
  Character: "character", "Main cast": "character", Supporting: "character", Teacher: "character", Family: "character", Alumni: "character",
  Pairing: "pairing",
  Class: "class",
  Club: "club", Sports: "club", "Culture & arts": "club", "Student council": "club", "Friend group": "club",
  Place: "place", Classroom: "place", "Campus spot": "place", Hangout: "place", Home: "place", Town: "place",
  Event: "event", "School event": "event", Date: "event", Confession: "event", Conflict: "event", Holiday: "event",
  Keepsake: "item",
};

/** Every property of each school-kit type (all of them exist on a card, set or not). */
const TYPE_PROPS: Record<Kind, string[]> = {
  character: ["Year", "Class", "Clubs", "Birthday", "Personality", "Crush", "Relationship status", "Class history", "Graduation year"],
  pairing: ["Between", "Stage", "Tropes"],
  class: ["School year", "Grade", "Homeroom teacher", "Classroom", "Students", "Continues as", "Continued from"],
  club: ["President", "Members", "Club room", "Meets"],
  place: ["Part of", "Mood"],
  event: ["When", "Where", "Who", "Chapter"],
  item: ["Belongs to", "Meaning"],
};

const PROP_ID: Record<string, string> = {
  Year: "Tingkat", Class: "Kelas", Clubs: "Klub", Birthday: "Ulang tahun", Personality: "Kepribadian", Crush: "Gebetan",
  "Relationship status": "Status hubungan", "Class history": "Riwayat kelas", "Graduation year": "Tahun lulus",
  Between: "Antara", Stage: "Tahap", Tropes: "Trope",
  "School year": "Tahun ajaran", Grade: "Tingkat", "Homeroom teacher": "Wali kelas", Classroom: "Ruang kelas", Students: "Murid",
  "Continues as": "Berlanjut menjadi", "Continued from": "Lanjutan dari",
  President: "Ketua", Members: "Anggota", "Club room": "Ruang klub", Meets: "Jadwal kumpul",
  "Part of": "Bagian dari", Mood: "Suasana",
  When: "Kapan", Where: "Di mana", Who: "Siapa", Chapter: "Bab",
  "Belongs to": "Milik", Meaning: "Makna",
};

const GRADE_ID = { "1st year": "Kelas 1", "2nd year": "Kelas 2", "3rd year": "Kelas 3" };
/** Select labels (the stored values stay canonical English, so story conditions keep working). */
const OPTIONS_ID: Record<string, Record<string, string>> = {
  Year: { ...GRADE_ID, Graduate: "Lulusan", Teacher: "Guru", Staff: "Staf", "Not a student": "Bukan murid" },
  Grade: GRADE_ID,
  "Relationship status": { Single: "Jomblo", Crushing: "Lagi naksir", Dating: "Pacaran", "It's complicated": "Rumit", Taken: "Sudah ada yang punya" },
  Stage: { Strangers: "Belum kenal", Friends: "Teman", Crush: "Naksir", "Mutual pining": "Saling memendam rasa", Dating: "Pacaran", "Broken up": "Putus", Endgame: "Endgame" },
};

const BLOCK_ID: Record<string, string> = {
  Overview: "Ringkasan", Appearance: "Penampilan", Personality: "Kepribadian", Traits: "Sifat", Backstory: "Latar belakang",
  Relationships: "Hubungan", Secrets: "Rahasia",
  "Seating & dynamics": "Tempat duduk & dinamika", "Class history": "Riwayat kelas", Traditions: "Tradisi",
  "What happens here": "Yang terjadi di sini",
  "How they met": "Awal bertemu", "Key moments": "Momen penting", "What keeps them apart": "Yang membuat mereka berjarak",
  "What happened": "Yang terjadi", "Why it matters": "Mengapa ini penting", Description: "Deskripsi",
  "Start here": "Mulai dari sini", "Town map": "Peta kota", "Location scouting (real-world map)": "Survei lokasi (peta dunia nyata)",
  "The main building": "Gedung utama", "The year so far": "Perjalanan tahun ini",
};

interface CardId {
  title: string;
  aliases?: string[];
  /** Text / date / tags values by property name (card references and select values are shared). */
  values?: Record<string, string | string[]>;
  /** By English block title: markdown for text blocks, "" for tool/embed blocks (title only). */
  blocks: Record<string, string>;
}

/** Attach each card's Indonesian translation (see CARDS_ID). */
function withId(specs: CardSpec[]): CardSpec[] {
  return specs.map((s) => {
    const t = CARDS_ID[s.key];
    const kind = KIND_OF[s.type ?? ""];
    if (!t || !kind) throw new Error(`[samples] school: card "${s.key}" has no Indonesian translation`);
    const missing = (s.blocks ?? []).filter((b) => !(b.title in t.blocks)).map((b) => b.title);
    if (missing.length) throw new Error(`[samples] school: "${s.key}" has untranslated blocks: ${missing.join(", ")}`);
    const props: NonNullable<CardI18nSpec["props"]> = {};
    for (const name of TYPE_PROPS[kind]) {
      const en = s.props?.[name];
      // Language-neutral values ("2025") are copied so the property counts as translated.
      const value = t.values?.[name] ?? (typeof en === "string" && /^[\d\s.:-]+$/.test(en) ? en : undefined);
      props[name] = { name: PROP_ID[name], ...(OPTIONS_ID[name] ? { options: OPTIONS_ID[name] } : {}), ...(value != null ? { value } : {}) };
    }
    const blocks = Object.fromEntries(
      Object.entries(t.blocks).map(([title, text]) => {
        if (!BLOCK_ID[title]) throw new Error(`[samples] school: no Indonesian title for block "${title}"`);
        return [title, { title: BLOCK_ID[title], ...(text ? { text } : {}) }];
      }),
    );
    return { ...s, i18n: { ...s.i18n, id: { title: t.title, ...(t.aliases ? { aliases: t.aliases } : {}), blocks, props } } };
  });
}

const CARDS_ID: Record<string, CardId> = {
  // ── cast ──
  hana: {
    title: "Hana Okafor",
    aliases: ["Hana"],
    values: { Birthday: "14 Maret", Personality: ["jeli", "keras kepala", "diam-diam romantis"] },
    blocks: {
      Overview: "Siswi tahun kedua di [[c2b|Kelas 2-B]] dan anggota paling pendiam di [[art]]. Hana menggambar semua orang di [[maplewood]], kecuali satu orang yang sebenarnya paling ingin ia gambar: [[theo]].",
      Appearance: "Noda cat di ujung lengan baju, jepit rambut kuning yang tak mau ia ganti, dan buku sketsa yang tak pernah absen dari tasnya ([[sketchbook]]).",
      Personality: "Memperhatikan segalanya, nyaris tak pernah bicara. Berani di atas kertas, tak berkutik kalau harus mengucapkannya.\n\n- Suka: hari hujan, [[rooftop|atap sekolah]], es teh barli dari [[cafe]]\n- Tidak suka: foto bersama, dibilang imut",
      Traits: "",
      Backstory: "Pindah ke Maplewood waktu SMP bersama adik laki-lakinya, [[sam]]. Sahabatnya, [[june]], adalah orang pertama yang minta melihat gambar-gambarnya.",
      Secrets: "Halaman terakhir [[sketchbook]] berisi potret [[theo]] yang sudah sebelas kali ia gambar ulang.",
    },
  },
  theo: {
    title: "Theo Marchetti",
    aliases: ["Theo"],
    values: { Birthday: "2 Agustus", Personality: ["hangat", "kompetitif", "payah balas chat"] },
    blocks: {
      Overview: "Kapten [[track]] dan pemilik tawa paling keras di [[c2b|Kelas 2-B]]. Semua orang mengira dia gampang ditebak. Padahal tidak.",
      Personality: "Selalu bilang iya untuk apa saja, lalu panik diam-diam. Selalu menepati janji, selalu menghilangkan payung.",
      Relationships: "Meminjam payung [[hana]] bulan April ([[umbrella]]) dan sejak itu terus berusaha mengembalikannya. Bersaing dengan [[riley]] gara-gara satu lomba lari yang mereka ingat dengan versi masing-masing.",
      Secrets: "Sebenarnya sudah belasan kali ia bisa mengembalikan payung itu. ||Ia menyimpannya supaya punya alasan untuk mengajak Hana bicara.||",
    },
  },
  june: {
    title: "June Park",
    aliases: ["June"],
    values: { Birthday: "30 Juni", Personality: ["teratur", "blak-blakan", "setia"] },
    blocks: {
      Overview: "Wakil ketua [[council]], sahabat [[hana]], dan satu-satunya orang yang boleh menyebut Hana penakut.",
      Relationships: "Sering bentrok dengan [[riley]] soal anggaran [[culturefest]]. Semua orang bisa melihat ke mana arahnya — kecuali June.",
    },
  },
  riley: {
    title: "Riley Brennan",
    aliases: ["Riley"],
    values: { Personality: ["dramatis", "murah hati", "impulsif"] },
    blocks: { Overview: "Pindahan dari kota pada musim semi dan langsung bergabung dengan [[drama]] di hari pertama. Setiap adu mulut dengan [[june]] ia perlakukan seperti gladi resik." },
  },
  sam: {
    title: "Sam Okafor",
    aliases: ["Sam"],
    values: { Personality: ["kepo", "manis"] },
    blocks: { Overview: "Adik laki-laki [[hana]] dan anggota terbaru [[track]]. Tahu soal payung itu. Sedang menyimpan informasi tersebut untuk momen yang istimewa." },
  },
  mina: {
    title: "Mina Sato",
    values: { Personality: ["tenang", "ambisius"] },
    blocks: { Overview: "Ketua [[council]]. Lulus tahun ini dan bertekad menjadikan [[culturefest]] kali ini yang terbaik sepanjang sejarah [[maplewood]]." },
  },
  nwosu: {
    title: "Bu Adaeze Nwosu",
    aliases: ["Bu Nwosu"],
    values: { Personality: ["sabar", "bermata tajam"] },
    blocks: { Overview: "Wali kelas [[c2b|Kelas 2-B]] dan pembina [[art]]. Sudah melihat kesebelas potret itu. Belum berkata apa-apa." },
  },
  delgado: {
    title: "Pelatih Rafael Delgado",
    aliases: ["Pelatih Delgado", "Coach Delgado"],
    values: { Personality: ["berisik", "baik hati"] },
    blocks: { Overview: "Memimpin [[track]] berbekal sebuah peluit dan satu termos kopi yang rasanya mengerikan." },
  },
  aiko: {
    title: "Aiko Tanabe",
    values: { Personality: ["humor kering", "bisa diandalkan"] },
    blocks: { Overview: "Wakil [[mina]] di [[council]] sekaligus teman sekelasnya sejak [[c2a24|Kelas 2-A (2024)]]." },
  },
  kenji: {
    title: "Kenji Mori",
    values: { Personality: ["tulus", "kebanyakan urusan"] },
    blocks: {
      Overview: "Mantan ketua [[council]], angkatan 2025. Sekarang kuliah di kota, tapi masih saja mengirimi [[mina]] saran soal anggaran yang tak pernah diminta siapa pun.",
      Backstory: "Ia di kelas 1-C pada 2022 dan 2-A pada 2023 sebelum [[c3a24|Kelas 3-A (2024)]], tahun terakhirnya. Sejauh ini baru kelas terakhir itu yang punya entri — tahun-tahun sebelumnya bisa ditambahkan dengan cara yang sama.",
    },
  },
  priya: {
    title: "Priya Shah",
    values: { Personality: ["berani", "berantakan"] },
    blocks: { Overview: "Ketua [[art]] terakhir sebelum [[hana]]. Ia meninggalkan ide mural itu dalam bentuk sketsa di dinding ruang klub." },
  },

  // ── classes ──
  c2b: {
    title: "Kelas 2-B (2025)",
    blocks: {
      Overview: "Kursi dekat jendela, jam dinding yang rusak, dan gosip terbanyak per meter persegi di seantero [[maplewood]].",
      "Seating & dynamics": "[[hana]] duduk di belakang [[theo]]. [[june]] duduk di tempat yang bisa mengawasi semua orang. [[riley]] duduk di mana pun ada penonton.",
      "Class history": "Tahun lalu, murid-murid ini adalah [[c1b24|Kelas 1-B (2024)]]. Saat tahun ajaran berganti pada April 2025, mereka naik kelas bersama-sama dan menjadi 2-B — ditambah [[riley]], murid pindahan dari kota.",
    },
  },
  c1a: {
    title: "Kelas 1-A (2025)",
    blocks: {
      Overview: "Anak-anak kelas satu. Berisik, bersungguh-sungguh, dan yakin betul bahwa anak kelas dua sudah dewasa.",
      "Class history": "Kelas yang benar-benar baru: semua muridnya mulai bersekolah di [[maplewood]] pada April 2025.",
    },
  },
  c1b24: {
    title: "Kelas 1-B (2024)",
    blocks: {
      Overview: "Anak kelas satu tahun lalu — tahun ketika [[hana]] dan [[june]] jadi tak terpisahkan, dan [[theo]] masih sekadar \"si berisik\".",
      "Class history": "Naik kelas menjadi [[c2b|Kelas 2-B (2025)]] pada April 2025.",
    },
  },
  c2a24: {
    title: "Kelas 2-A (2024)",
    blocks: {
      Overview: "Kelas [[mina]] waktu ia duduk di kelas dua, terkenal karena menjuarai lomba estafet tiga tahun berturut-turut.",
      "Class history": "Murid-murid yang sama kini menjadi [[c3a25|Kelas 3-A (2025)]] — 2-A tahun 2024 menjadi 3-A tahun 2025.",
    },
  },
  c3a25: {
    title: "Kelas 3-A (2025)",
    blocks: {
      Overview: "Anak kelas tiga tahun ini: ujian, [[culturefest]], dan banyak perpisahan.",
      "Class history": "Lanjutan dari [[c2a24|Kelas 2-A (2024)]]. Kelas ini lulus pada Maret 2026.",
    },
  },
  c3a24: {
    title: "Kelas 3-A (2024)",
    blocks: {
      Overview: "Anak kelas tiga tahun lalu, dipimpin ketua OSIS [[kenji]].",
      "Class history": "Lulus pada Maret 2025, jadi tidak ada kelas lanjutan. Murid-muridnya kini alumni: [[kenji]] dan [[priya]].",
    },
  },

  // ── clubs ──
  art: {
    title: "Klub Seni",
    values: { Meets: "Selasa & Kamis sepulang sekolah" },
    blocks: {
      Overview: "Tiga anggota, satu ketel, dan pesanan mural untuk [[culturefest]].",
      Traditions: "Di hari terakhirnya, setiap anggota menandatangani bagian bawah meja besar di [[artroom]].",
    },
  },
  track: {
    title: "Tim Atletik",
    values: { Meets: "Setiap pagi, pukul 07.00" },
    blocks: { Overview: "Dilatih oleh [[delgado]]. Mengincar juara estafet tingkat daerah di [[sportsfest]]." },
  },
  council: {
    title: "OSIS",
    aliases: ["Dewan Siswa"],
    values: { Meets: "Senin, jam istirahat siang" },
    blocks: { Overview: "Mengurus anggaran, festival, dan — menurut [[riley]] — hidup semua orang." },
  },
  drama: {
    title: "Klub Teater",
    blocks: { Overview: "Sedang menggarap drama musikal untuk [[culturefest]] dengan empat pemain dan banyak sekali kardus." },
  },

  // ── places ──
  town: {
    title: "Maplewood",
    blocks: { Overview: "Kota kecil di tepi sungai: satu SMA, dua jembatan, dan satu kafe yang semua orang pura-pura tak pernah jadikan tempat kencan." },
  },
  maplewood: {
    title: "SMA Maplewood",
    aliases: ["Maplewood High"],
    values: { Mood: ["ramai", "cerah"] },
    blocks: { Overview: "Gedung utama dari bata merah, sayap baru berdinding kaca, dan lintasan lari yang kebanjiran setiap bulan Juni. Rumah bagi [[c2b|Kelas 2-B]], [[art]], dan terlalu banyak rahasia." },
  },
  rooftop: {
    title: "Atap Sekolah",
    values: { Mood: ["berangin", "rahasia"] },
    blocks: {
      Overview: "Resminya dikunci. Tidak resminya, tempat terbaik di [[maplewood]] untuk makan siang atau mengucapkan sesuatu yang tak bisa ditarik kembali.",
      "What happens here": "[[hana]] membuat sketsa di sini saat istirahat siang. [[confession]] terjadi di sini.",
    },
  },
  artroom: {
    title: "Ruang Seni",
    values: { Mood: ["tenang", "bau terpentin"] },
    blocks: { Overview: "Cahaya dari utara, meja-meja penuh cipratan cat, dan radiator yang bisa bernyanyi." },
  },
  room2b: {
    title: "Ruang 2-B",
    blocks: { Overview: "Lantai tiga, sisi timur. Jamnya sudah menunjuk pukul 3.40 sejak 2019." },
  },
  cafe: {
    title: "Steep & Sweet",
    aliases: ["kafe itu"],
    values: { Mood: ["nyaman", "gosip"] },
    blocks: { Overview: "Kafe di tepi sungai dengan bilik dekat jendela, teh barli, dan pemilik yang hafal pesanan setiap pelanggan." },
  },
  riverbank: {
    title: "Jalan Tepi Sungai",
    values: { Mood: ["senja keemasan"] },
    blocks: { Overview: "Jalan pulang yang memutar. Pohon sakura di bulan April, kembang api di bulan Agustus." },
  },
  okafors: {
    title: "Rumah Keluarga Okafor",
    blocks: { Overview: "Rumah biru yang sempit, dua blok dari sungai, tempat [[hana]], [[sam]], dan ibu mereka tinggal." },
  },

  // ── pairings ──
  hanatheo: {
    title: "Hana & Theo",
    values: { Tropes: ["slow burn", "barang pinjaman", "pengakuan di atap"] },
    blocks: {
      "How they met": "Hujan deras di bulan April, satu payung, dan [[theo]] yang berjanji akan mengembalikannya besok.",
      "Key moments": "- Insiden [[umbrella|payung kuning]]\n- Lomba estafet di [[sportsfest]]\n- Mural di [[culturefest]]\n- [[confession]]",
      "What keeps them apart": "Masing-masing mengira yang satunya cuma sedang bersikap baik.",
    },
  },
  junereily: {
    title: "June & Riley",
    values: { Tropes: ["rival jadi cinta", "terpaksa sering bersama"] },
    blocks: { "How they met": "Rapat anggaran yang berakhir dengan adu teriak soal kardus." },
  },

  // ── events ──
  opening: {
    title: "Upacara Pembukaan",
    values: { When: "8 April" },
    blocks: { "What happened": "Hari pertama di kelas dua. Hujan turun. [[theo]] lupa membawa payung." },
  },
  sportsfest: {
    title: "Festival Olahraga",
    values: { When: "14 Juni", Chapter: "Bab 2" },
    blocks: { "What happened": "[[theo]] menjadi pelari terakhir estafet. Alih-alih bersorak, [[hana]] malah menggambar garis finis." },
  },
  fireworks: {
    title: "Kembang Api Musim Panas",
    values: { When: "10 Agustus" },
    blocks: { "What happened": "Jalan-jalan rombongan yang jelas-jelas, sama sekali, bukan kencan ganda." },
  },
  poster: {
    title: "Insiden Poster",
    values: { When: "20 September" },
    blocks: { "What happened": "[[riley]] menutupi papan pengumuman OSIS dengan poster drama musikal. [[june]] menganggapnya serangan pribadi." },
  },
  culturefest: {
    title: "Festival Budaya",
    values: { When: "3 November", Chapter: "Bab 3" },
    blocks: { "What happened": "Mural [[art]] diresmikan. Drama musikal [[drama]] nyaris berantakan. [[mina]] menangis (air mata bahagia)." },
  },
  confession: {
    title: "Pengakuan di Atap",
    values: { When: "3 November" },
    blocks: {
      "What happened": "Selepas festival, di [[rooftop|atap sekolah]], seseorang akhirnya mengembalikan [[umbrella|payung kuning itu]].",
      "Why it matters": "Semua yang terjadi sebelum ini adalah bara yang menyala perlahan. Semua yang terjadi sesudahnya adalah kisahnya.",
    },
  },

  // ── keepsakes ──
  umbrella: {
    title: "Payung Kuning",
    values: { Meaning: "Janji untuk bertemu lagi besok" },
    blocks: { Description: "Kuning, sedikit bengkok, dengan gagang berbentuk bebek. Saat ini tersimpan di loker [[theo]]." },
  },
  sketchbook: {
    title: "Buku Sketsa Hana",
    values: { Meaning: "Semua yang tak sanggup ia ucapkan" },
    blocks: { Description: "Ukuran A5, bersampul hitam, penuh stiker dari [[cafe]]." },
  },

  // ── welcome ──
  guide: {
    title: "Selamat Datang di Maplewood",
    blocks: {
      "Start here": "Dunia contoh ini memperlihatkan penyiapan lengkap **Kehidupan sekolah & romansa**: para tokoh di [[c2b|Kelas 2-B]], klub-klub, tempat-tempat di sekitar [[town]], pasangan seperti [[hanatheo]], kalender sekolah, bagan hubungan, dan sebuah naskah.",
      "Town map": "",
      "Location scouting (real-world map)": "",
      "The main building": "",
      "The year so far": "",
      Relationships: "",
    },
  },
};
