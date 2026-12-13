// Starter kits: the type system, relationship types, tools and vocabulary a new world starts with.
// Everything is editable afterwards (World settings → Types / Vocabulary). Client-safe (pure data).
import { DEFAULT_TYPES, templateDoc, type DefaultType } from "./defaults";
import type { TermKey, TermValue } from "./terms";

export interface KitRelationship {
  name: string;
  inverseName?: string;
  icon: string;
  color: string;
  lineStyle?: "solid" | "dashed" | "dotted";
}

export interface StarterKit {
  id: string;
  name: string;
  tagline: string;
  icon: string;
  color: string;
  genres: string[];
  types: DefaultType[];
  relationships: KitRelationship[];
  /** Tool slugs installed in new worlds. */
  tools: string[];
  terms?: Partial<Record<TermKey, TermValue>>;
}

type Prop = DefaultType["properties"][number];
const text = (name: string, icon = "type"): Prop => ({ name, kind: "text", icon });
const num = (name: string, icon = "hash"): Prop => ({ name, kind: "number", icon });
const date = (name: string, icon = "calendar"): Prop => ({ name, kind: "date", icon });
const tags = (name: string, icon = "tags"): Prop => ({ name, kind: "tags", icon });
const pick = (name: string, options: string[], icon = "list"): Prop => ({ name, kind: "select", icon, options });
const ref = (name: string, targetKeys: string[], icon = "link"): Prop => ({ name, kind: "card", icon, targetKeys });
const refs = (name: string, targetKeys: string[], icon = "link"): Prop => ({ name, kind: "cards", icon, targetKeys });

function type(
  key: string,
  name: string,
  pluralName: string,
  icon: string,
  color: string,
  o: { props?: Prop[]; blocks?: string[]; subtypes?: string[]; landscape?: boolean } = {},
): DefaultType {
  return {
    key,
    name,
    pluralName,
    icon,
    color,
    orientation: o.landscape ? "landscape" : "portrait",
    subtypes: o.subtypes ?? [],
    properties: o.props ?? [],
    template: templateDoc(...(o.blocks ?? ["Overview"])),
  };
}

const rel = (name: string, inverseName: string | undefined, icon: string, color: string, lineStyle: KitRelationship["lineStyle"] = "solid"): KitRelationship => ({
  name,
  inverseName,
  icon,
  color,
  lineStyle,
});

const CORE = ["maps", "canvas", "timelines", "relation-trees", "world-graph", "notes"];

const FAMILY = [rel("Parent of", "Child of", "house", "#fdba74"), rel("Sibling", undefined, "users", "#fcd34d"), rel("Married to", undefined, "heart", "#f9a8d4")];

const KIT_DEFS: StarterKit[] = [
  {
    id: "general",
    name: "General",
    tagline: "People, places, groups, objects, events and ideas — the parts every setting has, whatever its genre.",
    icon: "circle-dot",
    color: "#a3a3a3",
    genres: [],
    types: DEFAULT_TYPES,
    relationships: [
      ...FAMILY,
      rel("Knows", undefined, "link", "#94a3b8"),
      rel("Member of", "Includes", "users", "#93c5fd"),
      rel("Allied with", undefined, "handshake", "#86efac"),
      rel("In conflict with", undefined, "zap", "#fca5a5", "dashed"),
    ],
    tools: CORE,
  },
  {
    id: "blank",
    name: "Blank slate",
    tagline: "Just people, places and topics. Shape everything else yourself.",
    icon: "square-dashed",
    color: "#d4d4d8",
    genres: [],
    types: [
      type("character", "Character", "People", "user-round", "#f0abfc"),
      type("place", "Place", "Places", "map-pin", "#7dd3fc", { landscape: true }),
      type("topic", "Topic", "Topics", "file-text", "#c4b5fd", { landscape: true }),
    ],
    relationships: [rel("Related to", undefined, "link", "#94a3b8"), ...FAMILY],
    tools: CORE,
  },
  {
    id: "fantasy",
    name: "Fantasy",
    tagline: "Kingdoms, factions, relics and myths: the classic worldbuilding set.",
    icon: "castle",
    color: "#c4b5fd",
    genres: ["Fantasy"],
    types: [
      type("character", "Character", "People & Figures", "user-round", "#f0abfc", {
        props: [text("Role"), refs("Faction", ["faction"], "users"), ref("Home", ["location"], "map-pin"), pick("Status", ["Alive", "Deceased", "Missing", "Unknown"], "heart-pulse")],
        blocks: ["Overview", "Appearance", "Personality", "History"],
      }),
      type("location", "Location", "Places & Locations", "map-pin", "#7dd3fc", {
        landscape: true,
        subtypes: ["Region", "Kingdom", "City", "Landmark"],
        props: [ref("Region", ["location"], "map"), num("Population", "users"), ref("Ruler", ["character", "faction"], "crown")],
        blocks: ["Overview", "Geography", "History", "Notable places"],
      }),
      type("faction", "Faction", "Factions & Orders", "users", "#fda4af", {
        landscape: true,
        subtypes: ["Nation", "Guild", "Religion", "Organization"],
        props: [ref("Leader", ["character"], "crown"), ref("Headquarters", ["location"], "castle"), refs("Allies", ["faction"], "handshake")],
        blocks: ["Overview", "Beliefs", "Structure", "History"],
      }),
      type("item", "Item", "Artifacts & Items", "gem", "#fbbf24", {
        subtypes: ["Weapon", "Artifact", "Relic"],
        props: [ref("Owner", ["character", "faction"], "user-round"), ref("Origin", ["location"], "map-pin"), pick("Rarity", ["Common", "Uncommon", "Rare", "Legendary"], "sparkles")],
        blocks: ["Description", "Properties", "History"],
      }),
      type("event", "Event", "Events & History", "calendar-days", "#fcd34d", {
        landscape: true,
        subtypes: ["Battle", "Festival", "Disaster"],
        props: [date("Date"), ref("Location", ["location"], "map-pin"), refs("Participants", ["character", "faction"], "users")],
        blocks: ["Summary", "Causes", "Aftermath"],
      }),
      type("ecology", "Ecology", "Ecology", "leaf", "#86efac", {
        landscape: true,
        subtypes: ["Species", "Flora", "Fauna"],
        props: [refs("Habitat", ["location"], "map-pin"), text("Diet", "utensils")],
        blocks: ["Overview", "Habitat", "Behaviour"],
      }),
      type("lore", "Lore", "Lore & Myth", "book-open", "#c4b5fd", {
        landscape: true,
        subtypes: ["Myth", "Magic System", "Language", "Religion"],
        props: [refs("Related", [], "link")],
        blocks: ["Overview", "Details"],
      }),
    ],
    relationships: [
      ...FAMILY,
      rel("Ally of", undefined, "handshake", "#86efac"),
      rel("Rival of", undefined, "swords", "#fca5a5", "dashed"),
      rel("Mentor of", "Apprentice of", "graduation-cap", "#93c5fd"),
      rel("Serves", "Served by", "crown", "#fde68a"),
    ],
    tools: CORE,
  },
  {
    id: "school",
    name: "School life & romance",
    tagline: "Classmates, clubs, crushes and the school year. No swords required.",
    icon: "school",
    color: "#f9a8d4",
    genres: ["Romance", "Modern"],
    types: [
      type("character", "Character", "Cast", "user-round", "#f9a8d4", {
        subtypes: ["Main cast", "Supporting", "Teacher", "Family", "Alumni"],
        props: [
          pick("Year", ["1st year", "2nd year", "3rd year", "Graduate", "Teacher", "Staff", "Not a student"], "graduation-cap"),
          ref("Class", ["class"], "school"),
          refs("Clubs", ["club"], "users"),
          date("Birthday", "cake"),
          tags("Personality", "sparkles"),
          ref("Crush", ["character"], "heart"),
          pick("Relationship status", ["Single", "Crushing", "Dating", "It's complicated", "Taken"], "heart-handshake"),
          // Classes change every school year: one Class card per year, listed here in order.
          refs("Class history", ["class"], "rotate-ccw"),
          text("Graduation year", "graduation-cap"),
        ],
        blocks: ["Overview", "Appearance", "Personality", "Backstory", "Relationships", "Secrets"],
      }),
      type("pairing", "Pairing", "Pairings & Arcs", "heart", "#fb7185", {
        landscape: true,
        props: [
          refs("Between", ["character"], "users"),
          pick("Stage", ["Strangers", "Friends", "Crush", "Mutual pining", "Dating", "Broken up", "Endgame"], "heart"),
          tags("Tropes", "tags"),
        ],
        blocks: ["How they met", "Key moments", "What keeps them apart", "Where it's heading"],
      }),
      type("class", "Class", "Classes", "school", "#fde68a", {
        landscape: true,
        props: [
          text("School year", "calendar"),
          pick("Grade", ["1st year", "2nd year", "3rd year"], "graduation-cap"),
          ref("Homeroom teacher", ["character"], "user-round"),
          ref("Classroom", ["place"], "map-pin"),
          refs("Students", ["character"], "users"),
          // The same students a year later (e.g. 2-A 2024 → 3-A 2025); empty for a graduating class.
          ref("Continues as", ["class"], "arrow-right"),
          ref("Continued from", ["class"], "arrow-left"),
        ],
        blocks: ["Overview", "Seating & dynamics", "Class history"],
      }),
      type("club", "Club", "Clubs & Groups", "users", "#86efac", {
        landscape: true,
        subtypes: ["Sports", "Culture & arts", "Student council", "Friend group"],
        props: [ref("President", ["character"], "crown"), refs("Members", ["character"], "users"), ref("Club room", ["place"], "map-pin"), text("Meets", "clock")],
        blocks: ["Overview", "Members & roles", "Traditions"],
      }),
      type("place", "Place", "Places", "map-pin", "#7dd3fc", {
        landscape: true,
        subtypes: ["Classroom", "Campus spot", "Hangout", "Home", "Town"],
        props: [ref("Part of", ["place"], "map"), tags("Mood", "sparkles")],
        blocks: ["Overview", "What happens here"],
      }),
      type("event", "Event", "Moments & Events", "calendar-days", "#fcd34d", {
        landscape: true,
        subtypes: ["School event", "Date", "Confession", "Conflict", "Holiday"],
        props: [date("When", "calendar"), ref("Where", ["place"], "map-pin"), refs("Who", ["character"], "users"), text("Chapter", "bookmark")],
        blocks: ["What happened", "Why it matters"],
      }),
      type("item", "Keepsake", "Things & Keepsakes", "gift", "#93c5fd", {
        props: [ref("Belongs to", ["character"], "user-round"), text("Meaning", "heart")],
        blocks: ["Description", "The story behind it"],
      }),
    ],
    relationships: [
      rel("Friend of", undefined, "handshake", "#86efac"),
      rel("Best friend of", undefined, "star", "#fde047"),
      rel("Has a crush on", "Crushed on by", "heart", "#f9a8d4", "dashed"),
      rel("Dating", undefined, "heart-handshake", "#fb7185"),
      rel("Ex of", undefined, "heart-crack", "#a1a1aa", "dotted"),
      rel("Rival of", undefined, "swords", "#fca5a5", "dashed"),
      rel("Classmate of", undefined, "school", "#c4b5fd"),
      rel("Upperclassman of", "Underclassman of", "graduation-cap", "#93c5fd"),
      rel("Teaches", "Student of", "book-open", "#67e8f9"),
      ...FAMILY.slice(0, 2),
    ],
    tools: [...CORE, "dialogue", "chat", "radar-chart"],
    terms: {
      card: { one: "Entry", many: "Entries" },
      wiki: { one: "Guidebook", many: "Guidebooks" },
      timeline: { one: "School calendar", many: "School calendars" },
      tree: { one: "Relationship chart", many: "Relationship charts" },
    },
  },
  {
    id: "contemporary",
    name: "Contemporary & slice of life",
    tagline: "Everyday people, homes, jobs and turning points in the modern world.",
    icon: "coffee",
    color: "#fdba74",
    genres: ["Modern"],
    types: [
      type("character", "Character", "People", "user-round", "#fdba74", {
        subtypes: ["Main character", "Family", "Friend", "Colleague"],
        props: [
          text("Occupation", "briefcase"),
          num("Age", "hash"),
          ref("Lives in", ["place"], "house"),
          pick("Relationship status", ["Single", "Partnered", "Married", "Divorced", "It's complicated"], "heart"),
          refs("Groups", ["group"], "users"),
        ],
        blocks: ["Overview", "Personality", "Daily life", "Backstory", "Wants & fears"],
      }),
      type("place", "Place", "Places", "map-pin", "#7dd3fc", {
        landscape: true,
        subtypes: ["Home", "Workplace", "Neighborhood", "Venue", "City"],
        props: [ref("Located in", ["place"], "map"), refs("Regulars", ["character"], "users")],
        blocks: ["Overview", "Atmosphere"],
      }),
      type("group", "Group", "Groups & Organizations", "users", "#86efac", {
        landscape: true,
        subtypes: ["Family", "Company", "Friend group", "Community"],
        props: [refs("Members", ["character"], "users"), ref("Based at", ["place"], "map-pin")],
        blocks: ["Overview", "Dynamics", "History"],
      }),
      type("event", "Event", "Events & Milestones", "calendar-days", "#fcd34d", {
        landscape: true,
        subtypes: ["Milestone", "Gathering", "Turning point"],
        props: [date("When", "calendar"), ref("Where", ["place"], "map-pin"), refs("Who", ["character"], "users")],
        blocks: ["What happened", "Consequences"],
      }),
      type("object", "Object", "Things", "package", "#93c5fd", { props: [ref("Owner", ["character", "group"], "user-round")], blocks: ["Description", "Significance"] }),
      type("theme", "Theme", "Themes & Notes", "lightbulb", "#c4b5fd", { landscape: true, props: [refs("Related", [], "link")], blocks: ["Idea", "Where it shows up"] }),
    ],
    relationships: [
      rel("Friend of", undefined, "handshake", "#86efac"),
      rel("Partner of", undefined, "heart", "#f9a8d4"),
      ...FAMILY,
      rel("Works with", undefined, "briefcase", "#93c5fd"),
      rel("Manages", "Reports to", "building", "#c4b5fd"),
      rel("Neighbor of", undefined, "house", "#a3e635"),
      rel("Ex of", undefined, "heart-crack", "#a1a1aa", "dotted"),
    ],
    tools: [...CORE, "dialogue", "chat"],
  },
  {
    id: "scifi",
    name: "Science fiction",
    tagline: "Star charts, species, ships and the powers that rule the void.",
    icon: "rocket",
    color: "#67e8f9",
    genres: ["Sci-Fi"],
    types: [
      type("character", "Character", "Crew & Characters", "user-round", "#67e8f9", {
        subtypes: ["Crew", "Civilian", "Synthetic"],
        props: [
          ref("Species", ["species"], "dna"),
          refs("Affiliation", ["faction"], "flag"),
          text("Rank", "star"),
          ref("Homeworld", ["location"], "orbit"),
          pick("Status", ["Active", "Missing", "Deceased", "Unknown"], "heart-pulse"),
        ],
        blocks: ["Overview", "Appearance", "Personality", "Service record"],
      }),
      type("species", "Species", "Species", "dna", "#86efac", {
        landscape: true,
        subtypes: ["Organic", "Synthetic", "Hybrid"],
        props: [ref("Origin", ["location"], "orbit"), text("Lifespan", "hourglass"), tags("Traits", "sparkles")],
        blocks: ["Overview", "Biology", "Culture"],
      }),
      type("faction", "Faction", "Factions & Powers", "flag", "#fda4af", {
        landscape: true,
        subtypes: ["Government", "Corporation", "Military", "Crew", "Movement"],
        props: [ref("Leader", ["character"], "crown"), ref("Headquarters", ["location"], "building"), refs("Allies", ["faction"], "handshake"), refs("Enemies", ["faction"], "swords")],
        blocks: ["Overview", "Ideology", "Structure", "History"],
      }),
      type("location", "Location", "Star Charts", "orbit", "#7dd3fc", {
        landscape: true,
        subtypes: ["Star system", "Planet", "Station", "City", "Anomaly"],
        props: [text("Sector", "compass"), ref("Orbits", ["location"], "orbit"), num("Population", "users"), ref("Controlled by", ["faction"], "flag")],
        blocks: ["Overview", "Environment", "Points of interest"],
      }),
      type("tech", "Ship & Tech", "Ships & Tech", "rocket", "#fde68a", {
        subtypes: ["Starship", "Technology", "AI"],
        props: [text("Class", "tag"), ref("Built by", ["faction"], "building"), ref("Commanded by", ["character"], "user-round"), pick("Status", ["Operational", "Damaged", "Destroyed", "Prototype"], "cpu")],
        blocks: ["Specifications", "History"],
      }),
      type("event", "Event", "History", "calendar-days", "#fcd34d", {
        landscape: true,
        subtypes: ["War", "Discovery", "Disaster", "Treaty"],
        props: [date("Date", "calendar"), ref("Location", ["location"], "map-pin"), refs("Participants", ["character", "faction"], "users")],
        blocks: ["Summary", "Causes", "Aftermath"],
      }),
      type("concept", "Concept", "Science & Culture", "atom", "#c4b5fd", { landscape: true, subtypes: ["Science", "Culture", "Language", "Belief"], props: [refs("Related", [], "link")], blocks: ["Overview", "Details"] }),
    ],
    relationships: [
      rel("Crewmate of", undefined, "rocket", "#67e8f9"),
      rel("Commands", "Serves under", "star", "#fde68a"),
      rel("Ally of", undefined, "handshake", "#86efac"),
      rel("Enemy of", undefined, "swords", "#fca5a5", "dashed"),
      rel("Created", "Created by", "cpu", "#c4b5fd"),
      ...FAMILY.slice(0, 2),
    ],
    tools: [...CORE, "dialogue", "chat"],
    terms: {
      world: { one: "Universe", many: "Universes" },
      card: { one: "Entry", many: "Entries" },
      wiki: { one: "Databank", many: "Databanks" },
      timeline: { one: "Chronology", many: "Chronologies" },
    },
  },
  {
    id: "mystery",
    name: "Mystery & crime",
    tagline: "Cases, suspects, clues and alibis, with an evidence board to connect them.",
    icon: "search",
    color: "#fcd34d",
    genres: ["Mystery"],
    types: [
      type("character", "Character", "People", "user-round", "#fcd34d", {
        props: [
          pick("Role", ["Detective", "Suspect", "Victim", "Witness", "Culprit", "Ally", "Bystander"], "drama"),
          text("Alibi", "clock"),
          text("Motive", "target"),
          pick("Status", ["Alive", "Deceased", "Missing", "In custody"], "heart-pulse"),
        ],
        blocks: ["Overview", "What they know", "What they hide"],
      }),
      type("case", "Case", "Cases", "folder-open", "#fda4af", {
        landscape: true,
        props: [ref("Victim", ["character"], "user-round"), ref("Lead investigator", ["character"], "search"), refs("Suspects", ["character"], "users"), pick("Status", ["Open", "Solved", "Cold"], "list")],
        blocks: ["The crime", "Investigation", "Solution"],
      }),
      type("clue", "Clue", "Clues & Evidence", "fingerprint-pattern", "#86efac", {
        subtypes: ["Physical", "Testimony", "Document", "Red herring"],
        props: [
          ref("Found at", ["place"], "map-pin"),
          refs("Points to", ["character"], "target"),
          pick("Reliability", ["Solid", "Circumstantial", "Misleading", "Planted"], "scale"),
          text("Revealed in", "bookmark"),
        ],
        blocks: ["Description", "What it really means"],
      }),
      type("place", "Place", "Places", "map-pin", "#7dd3fc", { landscape: true, subtypes: ["Crime scene", "Residence", "Business", "Hideout"], props: [ref("Part of", ["place"], "map")], blocks: ["Overview", "Layout", "Who comes here"] }),
      type("event", "Event", "Timeline of Events", "calendar-days", "#fdba74", {
        landscape: true,
        subtypes: ["Crime", "Discovery", "Interview", "Twist"],
        props: [date("When", "calendar"), ref("Where", ["place"], "map-pin"), refs("Who", ["character"], "users")],
        blocks: ["What happened", "What the reader learns"],
      }),
      type("group", "Organization", "Organizations", "building", "#c4b5fd", { landscape: true, subtypes: ["Police", "Family", "Gang", "Company"], props: [refs("Members", ["character"], "users")], blocks: ["Overview", "Secrets"] }),
    ],
    relationships: [
      rel("Suspects", "Suspected by", "search", "#fcd34d", "dashed"),
      rel("Alibi for", undefined, "clock", "#86efac"),
      rel("Lied to", "Was lied to by", "drama", "#fca5a5", "dotted"),
      rel("Has a grudge against", "Resented by", "flame", "#fb923c", "dashed"),
      rel("Knows", undefined, "link", "#94a3b8"),
      rel("Partner of", undefined, "handshake", "#93c5fd"),
      ...FAMILY.slice(0, 2),
    ],
    tools: [...CORE, "dialogue", "chat"],
    terms: {
      card: { one: "File", many: "Files" },
      wiki: { one: "Case archive", many: "Case archives" },
      canvas: { one: "Evidence board", many: "Evidence boards" },
      tree: { one: "Suspect web", many: "Suspect webs" },
    },
  },
  {
    id: "horror",
    name: "Horror",
    tagline: "Survivors, entities, cursed objects and the rules that keep you alive.",
    icon: "ghost",
    color: "#a3a3a3",
    genres: ["Horror"],
    types: [
      type("character", "Character", "People", "user-round", "#e5e5e5", {
        props: [pick("Status", ["Alive", "Dead", "Missing", "Changed", "Unknown"], "heart-pulse"), text("Greatest fear", "eye"), num("Sanity", "brain")],
        blocks: ["Overview", "Personality", "What they've seen"],
      }),
      type("entity", "Entity", "Entities", "ghost", "#a78bfa", {
        landscape: true,
        subtypes: ["Creature", "Spirit", "Curse", "Cult"],
        props: [text("Weakness", "shield"), ref("Haunts", ["place"], "map-pin"), refs("Victims", ["character"], "skull")],
        blocks: ["Overview", "The rules", "Encounters"],
      }),
      type("place", "Place", "Places", "map-pin", "#7dd3fc", {
        landscape: true,
        subtypes: ["Haunted site", "Town", "Safe place"],
        props: [pick("Danger", ["Safe", "Uneasy", "Dangerous", "Deadly"], "triangle-alert"), ref("Part of", ["place"], "map")],
        blocks: ["Overview", "What happened here"],
      }),
      type("object", "Object", "Objects", "key-round", "#fde68a", { subtypes: ["Cursed", "Protective", "Mundane"], props: [ref("Owner", ["character"], "user-round"), ref("Found at", ["place"], "map-pin")], blocks: ["Description", "History"] }),
      type("incident", "Incident", "Incidents", "siren", "#fca5a5", {
        landscape: true,
        subtypes: ["Sighting", "Attack", "Disappearance"],
        props: [date("When", "calendar"), ref("Where", ["place"], "map-pin"), refs("Witnesses", ["character"], "eye")],
        blocks: ["What happened", "What was left behind"],
      }),
      type("lore", "Lore", "Legends & Rituals", "book-open", "#c4b5fd", { landscape: true, subtypes: ["Legend", "Ritual", "Document"], props: [refs("Related", [], "link")], blocks: ["Overview", "Details"] }),
    ],
    relationships: [
      rel("Hunts", "Hunted by", "skull", "#fca5a5", "dashed"),
      rel("Protects", "Protected by", "shield", "#86efac"),
      rel("Bound to", undefined, "link", "#a78bfa", "dotted"),
      rel("Survived with", undefined, "users", "#93c5fd"),
      ...FAMILY.slice(0, 2),
    ],
    tools: [...CORE, "chat", "soundscapes"],
    terms: { wiki: { one: "Archive", many: "Archives" } },
  },
  {
    id: "ttrpg",
    name: "Tabletop campaign",
    tagline: "Player characters, NPCs, quests, sessions and a bestiary for your table.",
    icon: "dice-5",
    color: "#fda4af",
    genres: ["Fantasy"],
    types: [
      type("character", "Character", "Characters", "user-round", "#fda4af", {
        subtypes: ["Player character", "NPC", "Villain"],
        props: [
          text("Player", "gamepad-2"),
          text("Class", "shield"),
          num("Level", "hash"),
          refs("Faction", ["faction"], "flag"),
          ref("Location", ["location"], "map-pin"),
          pick("Attitude", ["Friendly", "Neutral", "Hostile", "Unknown"], "handshake"),
        ],
        blocks: ["Overview", "Appearance", "Motivations", "Secrets"],
      }),
      type("quest", "Quest", "Quests", "scroll-text", "#fde68a", {
        landscape: true,
        subtypes: ["Main", "Side", "Personal"],
        props: [pick("Status", ["Hook", "Active", "Completed", "Failed"], "list"), ref("Quest giver", ["character"], "user-round"), ref("Location", ["location"], "map-pin"), text("Reward", "gem")],
        blocks: ["Hook", "Steps", "Outcome"],
      }),
      type("session", "Session", "Sessions", "notebook-pen", "#93c5fd", {
        landscape: true,
        props: [date("Played on", "calendar"), tags("Players present", "users"), refs("Featured", [], "link")],
        blocks: ["Recap", "Loot & rewards", "Hooks for next time"],
      }),
      type("location", "Location", "Locations", "map-pin", "#7dd3fc", {
        landscape: true,
        subtypes: ["Region", "Settlement", "Dungeon", "Landmark"],
        props: [ref("Region", ["location"], "map"), pick("Danger", ["Safe", "Low", "Moderate", "High", "Deadly"], "triangle-alert"), ref("Controlled by", ["faction"], "flag")],
        blocks: ["Overview", "Encounters", "Treasure"],
      }),
      type("faction", "Faction", "Factions", "flag", "#86efac", {
        landscape: true,
        subtypes: ["Guild", "Nation", "Cult", "Company"],
        props: [ref("Leader", ["character"], "crown"), ref("Base", ["location"], "castle"), pick("Attitude to the party", ["Friendly", "Neutral", "Hostile"], "handshake")],
        blocks: ["Overview", "Goals", "Resources"],
      }),
      type("creature", "Creature", "Bestiary", "paw-print", "#fca5a5", {
        subtypes: ["Beast", "Monster", "Spirit"],
        props: [pick("Threat", ["Minor", "Moderate", "Dangerous", "Deadly"], "skull"), refs("Habitat", ["location"], "map-pin")],
        blocks: ["Description", "Tactics", "Loot"],
      }),
      type("item", "Item", "Items & Treasure", "gem", "#c4b5fd", {
        subtypes: ["Weapon", "Armor", "Wondrous item", "Treasure"],
        props: [pick("Rarity", ["Common", "Uncommon", "Rare", "Very rare", "Legendary"], "sparkles"), ref("Owner", ["character"], "user-round")],
        blocks: ["Description", "Properties"],
      }),
      type("lore", "Lore", "Lore", "book-open", "#d6d3d1", { landscape: true, subtypes: ["History", "Religion", "Legend"], props: [refs("Related", [], "link")], blocks: ["Overview", "Details"] }),
    ],
    relationships: [
      rel("Ally of", undefined, "handshake", "#86efac"),
      rel("Enemy of", undefined, "swords", "#fca5a5", "dashed"),
      rel("Patron of", "Client of", "coins", "#fde68a"),
      rel("Serves", "Served by", "crown", "#c4b5fd"),
      rel("Rival of", undefined, "flame", "#fb923c", "dashed"),
      ...FAMILY.slice(0, 2),
    ],
    tools: [...CORE, "dialogue", "radar-chart", "soundscapes", "trade-routes"],
    terms: {
      world: { one: "Campaign", many: "Campaigns" },
      wiki: { one: "Player guide", many: "Player guides" },
      canvas: { one: "Session board", many: "Session boards" },
    },
  },
  {
    id: "historical",
    name: "Historical",
    tagline: "People, realms, institutions and sources for fiction set in the past.",
    icon: "landmark",
    color: "#d6d3d1",
    genres: ["Historical"],
    types: [
      type("person", "Person", "People", "user-round", "#fdba74", {
        subtypes: ["Ruler", "Scholar", "Soldier", "Commoner"],
        props: [date("Born", "calendar"), date("Died", "calendar"), text("Title", "crown"), refs("Allegiance", ["institution"], "flag")],
        blocks: ["Overview", "Life", "Legacy"],
      }),
      type("place", "Place", "Places", "map-pin", "#7dd3fc", { landscape: true, subtypes: ["Realm", "City", "Battlefield", "Building"], props: [ref("Part of", ["place"], "map"), ref("Ruled by", ["person", "institution"], "crown")], blocks: ["Overview", "Geography", "History"] }),
      type("institution", "Institution", "Dynasties & Institutions", "building", "#fda4af", {
        landscape: true,
        subtypes: ["Dynasty", "State", "Church", "Guild"],
        props: [date("Founded", "calendar"), ref("Seat", ["place"], "map-pin"), ref("Head", ["person"], "crown")],
        blocks: ["Overview", "Structure", "History"],
      }),
      type("event", "Event", "Events", "calendar-days", "#fcd34d", {
        landscape: true,
        subtypes: ["Battle", "Treaty", "Revolution", "Discovery"],
        props: [date("Date", "calendar"), ref("Location", ["place"], "map-pin"), refs("Participants", ["person", "institution"], "users")],
        blocks: ["Summary", "Causes", "Aftermath"],
      }),
      type("artifact", "Artifact", "Artifacts", "gem", "#93c5fd", { props: [ref("Owner", ["person", "institution"], "user-round"), date("Made", "calendar")], blocks: ["Description", "Provenance"] }),
      type("source", "Source", "Sources", "scroll-text", "#c4b5fd", {
        landscape: true,
        subtypes: ["Chronicle", "Letter", "Map", "Inscription"],
        props: [ref("Author", ["person"], "pen-tool"), date("Date", "calendar"), pick("Reliability", ["Primary", "Secondary", "Legendary", "Disputed"], "scale")],
        blocks: ["Summary", "What it tells us"],
      }),
      type("culture", "Culture", "Culture & Ideas", "book-open", "#86efac", { landscape: true, subtypes: ["Religion", "Custom", "Language", "Idea"], props: [refs("Related", [], "link")], blocks: ["Overview", "Details"] }),
    ],
    relationships: [
      ...FAMILY,
      rel("Succeeded", "Succeeded by", "crown", "#fde68a"),
      rel("Ally of", undefined, "handshake", "#86efac"),
      rel("Enemy of", undefined, "swords", "#fca5a5", "dashed"),
      rel("Patron of", "Protégé of", "graduation-cap", "#93c5fd"),
    ],
    tools: CORE,
    terms: { timeline: { one: "Chronicle", many: "Chronicles" } },
  },
];

/**
 * Presentation order: the two genre-neutral kits first, then every genre kit alphabetically. No genre
 * is the app's "default" — leading the list with one is a recommendation, and Throughline makes none.
 */
const PINNED = ["general", "blank"];
export const KITS: StarterKit[] = [
  ...PINNED.map((id) => KIT_DEFS.find((k) => k.id === id)!),
  ...KIT_DEFS.filter((k) => !PINNED.includes(k.id)).sort((a, b) => a.name.localeCompare(b.name)),
];

/** A new world starts on the genre-neutral spine and grows from there. */
export const DEFAULT_KIT_ID = "general";

export function kitById(id: string | null | undefined) {
  return KITS.find((k) => k.id === id) ?? null;
}
