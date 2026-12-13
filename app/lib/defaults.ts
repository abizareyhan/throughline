import type { CardBlockWithDoc } from "~/collab/kinds";
import type { PropertyDef } from "./types";

export interface CardTemplate {
  blocks: CardBlockWithDoc[];
}

/** A card template = an ordered list of titled text blocks (ids are regenerated per card). */
export function templateDoc(...sections: string[]): CardTemplate {
  return {
    blocks: sections.map((title, i) => ({ id: `t${i}`, kind: "text" as const, title, sort: i + 1, doc: null })),
  };
}

export interface DefaultType {
  key: string;
  name: string;
  pluralName: string;
  icon: string;
  color: string;
  properties: Array<Omit<PropertyDef, "id" | "targetTypeIds"> & { targetKeys?: string[] }>;
  template: CardTemplate;
  orientation: "portrait" | "landscape";
  subtypes: string[];
}

/** The type system every new world starts with (users may rename or delete any of it). */
/**
 * The neutral spine every world starts from: the six things any setting has, whatever its genre.
 * Names are deliberately plain — a world picks its own vocabulary through a starter kit (app/lib/kits.ts)
 * or per-world term overrides (app/lib/terms.ts). Nothing here assumes swords, spaceships or schools.
 */
export const DEFAULT_TYPES: DefaultType[] = [
  {
    key: "character",
    name: "Character",
    pluralName: "People",
    icon: "user-round",
    color: "#f0abfc",
    orientation: "portrait",
    subtypes: [],
    properties: [
      { name: "Role", kind: "text", icon: "type" },
      { name: "Affiliation", kind: "cards", icon: "users", targetKeys: ["group"] },
      { name: "Based in", kind: "card", icon: "map-pin", targetKeys: ["place"] },
      { name: "Status", kind: "select", icon: "heart-pulse", options: ["Active", "Inactive", "Deceased", "Unknown"] },
    ],
    template: templateDoc("Overview", "Background", "Personality", "History"),
  },
  {
    key: "place",
    name: "Place",
    pluralName: "Places",
    icon: "map-pin",
    color: "#7dd3fc",
    orientation: "landscape",
    subtypes: ["Region", "Settlement", "Building", "Landmark"],
    properties: [
      { name: "Part of", kind: "card", icon: "map", targetKeys: ["place"] },
      { name: "Population", kind: "number", icon: "users" },
      { name: "Controlled by", kind: "card", icon: "flag", targetKeys: ["character", "group"] },
    ],
    template: templateDoc("Overview", "Geography", "History", "Notable places"),
  },
  {
    key: "group",
    name: "Group",
    pluralName: "Groups",
    icon: "users",
    color: "#fda4af",
    orientation: "landscape",
    subtypes: ["Organization", "Family", "Institution", "Movement"],
    properties: [
      { name: "Leader", kind: "card", icon: "user-round", targetKeys: ["character"] },
      { name: "Based in", kind: "card", icon: "building", targetKeys: ["place"] },
      { name: "Allies", kind: "cards", icon: "handshake", targetKeys: ["group"] },
    ],
    template: templateDoc("Overview", "Purpose", "Structure", "History"),
  },
  {
    key: "object",
    name: "Object",
    pluralName: "Objects",
    icon: "package",
    color: "#fbbf24",
    orientation: "portrait",
    subtypes: ["Tool", "Document", "Vehicle", "Keepsake"],
    properties: [
      { name: "Owner", kind: "card", icon: "user-round", targetKeys: ["character", "group"] },
      { name: "Origin", kind: "card", icon: "map-pin", targetKeys: ["place"] },
      { name: "Significance", kind: "select", icon: "sparkles", options: ["Everyday", "Notable", "Unique", "Pivotal"] },
    ],
    template: templateDoc("Description", "Properties", "History"),
  },
  {
    key: "event",
    name: "Event",
    pluralName: "Events",
    icon: "calendar-days",
    color: "#fcd34d",
    orientation: "landscape",
    subtypes: ["Incident", "Meeting", "Turning point"],
    properties: [
      { name: "Date", kind: "date", icon: "calendar" },
      { name: "Place", kind: "card", icon: "map-pin", targetKeys: ["place"] },
      { name: "Involved", kind: "cards", icon: "users", targetKeys: ["character", "group"] },
    ],
    template: templateDoc("Summary", "Causes", "Aftermath"),
  },
  {
    key: "concept",
    name: "Concept",
    pluralName: "Concepts",
    icon: "lightbulb",
    color: "#c4b5fd",
    orientation: "landscape",
    subtypes: ["Custom", "Language", "Belief", "System"],
    properties: [{ name: "Related", kind: "cards", icon: "link" }],
    template: templateDoc("Overview", "Details"),
  },
];

export interface DefaultTool {
  slug: string;
  name: string;
  tagline: string;
  description: string;
  category: "Worldbuilding" | "TTRPG" | "Game Development" | "Writing" | "Audio" | "Utilities";
  badge: "core" | "alpha" | "beta" | null;
  icon: string;
  version: string;
  docKind: string | null;
  providesBlock?: boolean;
  defaultInstalled?: boolean;
}

export const DEFAULT_TOOLS: DefaultTool[] = [
  {
    slug: "maps",
    name: "Maps",
    tagline: "Pins, zones and labels on your own map art",
    description:
      "Upload a map image, then layer zones, pins and labels on top. Link any of them to cards, nest maps inside pins, and switch between layers.",
    category: "Worldbuilding",
    badge: "core",
    icon: "map",
    version: "1.0.0",
    docKind: "map",
    providesBlock: true,
    defaultInstalled: true,
  },
  {
    slug: "canvas",
    name: "Canvas",
    tagline: "Mind maps and moodboards",
    description: "An infinite board for cards, images, notes, sections and freehand sketches.",
    category: "Worldbuilding",
    badge: "core",
    icon: "layout-grid",
    version: "1.0.0",
    docKind: "canvas",
    defaultInstalled: true,
  },
  {
    slug: "timelines",
    name: "Timelines",
    tagline: "Eras, events and custom calendars",
    description: "Plot your history on any calendar — linear years or cyclical eras — and link events to cards.",
    category: "Worldbuilding",
    badge: "core",
    icon: "chart-gantt",
    version: "1.0.0",
    docKind: "timeline",
    providesBlock: true,
    defaultInstalled: true,
  },
  {
    slug: "relation-trees",
    name: "Connections",
    tagline: "Family trees and relationship webs",
    description: "Draw how people, groups and places relate — typed, styled links with alternate variants for what-ifs.",
    category: "Worldbuilding",
    badge: "core",
    icon: "network",
    version: "1.0.0",
    docKind: "tree",
    providesBlock: true,
    defaultInstalled: true,
  },
  {
    slug: "world-graph",
    name: "World Graph",
    tagline: "Every connection at a glance",
    description: "Save filtered views of your world's connection graph as their own documents.",
    category: "Worldbuilding",
    badge: "core",
    icon: "waypoints",
    version: "1.0.0",
    docKind: "graph",
    defaultInstalled: true,
  },
  {
    slug: "notes",
    name: "Notes",
    tagline: "Quick scratch pages",
    description: "Loose notes that live alongside your cards without a type.",
    category: "Writing",
    badge: "core",
    icon: "sticky-note",
    version: "1.0.0",
    docKind: "note",
    defaultInstalled: true,
  },
  {
    slug: "dialogue",
    name: "Dialogue",
    tagline: "Build branching conversations",
    description:
      "Write lines, split choices and follow every path an NPC conversation can take. Read it as a graph, then step inside and play it one choice at a time.",
    category: "Game Development",
    badge: null,
    icon: "messages-square",
    version: "0.2.0",
    docKind: "dialogue",
  },
  {
    slug: "chat",
    name: "Chat",
    tagline: "Group chats, servers and social feeds",
    description:
      "Write text-message scenes the way they look on screen: a group chat on a phone, a server with channels, or a feed of posts and comments. Members are your characters, and a chat drops into cards, the wiki and Manuscript chapters.",
    category: "Writing",
    badge: "beta",
    icon: "message-circle",
    version: "0.1.0",
    docKind: "chat",
  },
  {
    slug: "soundscapes",
    name: "Soundscapes",
    tagline: "Layered ambience for a scene",
    description: "Mix layered, generated ambience — rain, wind, fire, crowds, drones — into scenes and a soundboard.",
    category: "Audio",
    badge: "alpha",
    icon: "audio-lines",
    version: "0.1.0",
    docKind: "soundscape",
  },
  {
    slug: "trade-routes",
    name: "Trade Routes",
    tagline: "Simulate goods moving across your map",
    description: "Place markets, connect routes and step through the seasons to watch prices and stock shift.",
    category: "TTRPG",
    badge: "core",
    icon: "ship",
    version: "0.3.0",
    docKind: "tradeRoutes",
  },
  {
    slug: "radar-chart",
    name: "Radar Chart",
    tagline: "Compare traits at a glance",
    description: "A configurable radar chart block for stats, personalities or anything with axes.",
    category: "Utilities",
    badge: null,
    icon: "radar",
    version: "0.1.0",
    docKind: "tool",
    providesBlock: true,
  },
];

// Alphabetical on purpose: the order the list is shown in reads as a recommendation.
export const GENRES = [
  "Cyberpunk",
  "Fantasy",
  "Historical",
  "Horror",
  "Modern",
  "Mystery",
  "Mythology",
  "Post-Apocalyptic",
  "Romance",
  "Sci-Fi",
  "Steampunk",
  "Superhero",
] as const;
