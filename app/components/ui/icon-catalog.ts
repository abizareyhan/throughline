// The whole lucide icon set (kebab-case names), curated groups and search for <IconPicker>.
import { icons } from "lucide-react";

const toKebab = (n: string) =>
  n
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replace(/([a-zA-Z])([0-9])/g, "$1-$2")
    .toLowerCase();
const toPascal = (name: string) =>
  name
    .split(/[-_ ]/)
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");

export const iconExists = (name: string | null | undefined) => !!name && !!(icons as Record<string, unknown>)[toPascal(name)];

let ALL: string[] | null = null;
/** Every lucide icon (kebab-case, sorted) — ~1,800 names. */
export function allIcons() {
  if (!ALL) ALL = [...new Set(Object.keys(icons).map(toKebab))].filter(iconExists).sort();
  return ALL;
}

const RAW_GROUPS: Array<{ id: string; label: string; icons: string[] }> = [
  {
    id: "people",
    label: "People",
    icons: ["user-round", "users", "users-round", "user-star", "user-round-check", "crown", "baby", "person-standing", "hand-helping", "handshake", "heart", "heart-crack", "drama", "venetian-mask", "graduation-cap", "hand-coins", "gavel", "scale", "brain", "smile", "frown", "angry", "laugh", "ear", "eye", "hand", "footprints", "contact", "id-card", "shirt", "glasses", "speech", "message-circle", "messages-square"],
  },
  {
    id: "places",
    label: "Places",
    icons: ["map-pin", "castle", "house", "houses", "landmark", "church", "tent", "tent-tree", "building", "building-2", "warehouse", "store", "factory", "school", "hospital", "hotel", "lighthouse", "bridge", "tower-control", "ambience-tower", "fence", "door-open", "door-closed", "map-pin-house", "anchor", "milestone", "signpost", "flag", "university", "library", "beer", "utensils-crossed", "theater", "pyramid", "fort", "house-plus", "store", "ferris-wheel", "tree-palm", "mountain", "caravan"],
  },
  {
    id: "nature",
    label: "Nature",
    icons: ["mountain", "mountain-snow", "trees", "tree-pine", "tree-deciduous", "tree-palm", "leaf", "flower", "flower-2", "sprout", "clover", "waves-horizontal", "droplet", "droplets", "flame", "snowflake", "sun", "moon", "cloud", "cloud-rain", "cloud-lightning", "cloud-snow", "cloud-fog", "wind", "tornado", "rainbow", "shell", "wheat", "grape", "apple", "cherry", "leafy-green", "earth", "sunrise", "sunset", "thermometer", "volcano"],
  },
  {
    id: "creatures",
    label: "Creatures",
    icons: ["cat", "dog", "bird", "fish", "bug", "rabbit", "turtle", "rat", "snail", "squirrel", "paw-print", "egg", "worm", "shrimp", "bone", "origami", "feather", "panda", "rabbit", "bee", "dove", "fish-symbol", "ghost", "skull", "spider", "bug-off", "cat", "hop"],
  },
  {
    id: "conflict",
    label: "Conflict",
    icons: ["swords", "sword", "shield", "shield-half", "shield-alert", "shield-check", "axe", "crosshair", "target", "bomb", "hammer", "pickaxe", "flag-triangle-right", "castle", "skull", "biohazard", "radiation", "siren", "fence", "tower-control", "flame", "zap", "skull", "helmet", "bow-arrow", "wand", "shovel"],
  },
  {
    id: "magic",
    label: "Magic & myth",
    icons: ["wand-sparkles", "wand", "sparkles", "sparkle", "flask-conical", "flask-round", "gem", "scroll-text", "scroll", "book-open", "eye", "moon-star", "star", "orbit", "hourglass", "key-round", "lock", "feather", "flame-kindling", "lamp", "dices", "dice-5", "ghost", "cauldron", "crystal-ball", "potion", "rune", "infinity", "yin-yang", "hand-metal", "cross", "moon", "sun-moon", "eclipse"],
  },
  {
    id: "objects",
    label: "Objects",
    icons: ["book", "book-open", "notebook", "scroll-text", "key", "key-round", "lock", "coins", "banknote", "wallet", "gem", "crown", "gift", "package", "box", "backpack", "briefcase", "lamp", "candlestick", "lantern", "hourglass", "watch", "clock", "bell", "compass", "telescope", "camera", "phone", "mail", "pen", "feather", "brush", "palette", "scissors", "wrench", "hammer", "anvil", "shovel", "umbrella", "glasses", "shirt", "gamepad-2", "puzzle", "trophy", "medal", "ticket", "cup-soda", "wine", "coffee"],
  },
  {
    id: "travel",
    label: "Travel",
    icons: ["compass", "map", "map-pinned", "route", "footprints", "ship", "sailboat", "ship-wheel", "anchor", "plane", "car", "train-front", "bus", "bike", "rocket", "milestone", "signpost", "caravan", "fuel", "tent", "luggage", "tickets", "globe", "navigation", "locate", "tram-front", "cable-car", "truck"],
  },
  {
    id: "tech",
    label: "Science & tech",
    icons: ["rocket", "satellite", "satellite-dish", "atom", "cpu", "bot", "orbit", "radiation", "zap", "telescope", "microscope", "globe", "earth", "radar", "battery-full", "plug", "server", "cog", "dna", "antenna", "flask-conical", "test-tube", "magnet", "brain-circuit", "circuit-board", "monitor", "smartphone", "wifi", "ambience", "code", "terminal", "database", "cloud", "lightbulb", "calculator", "fingerprint", "scan-eye"],
  },
  {
    id: "time",
    label: "Time & events",
    icons: ["calendar-days", "calendar", "calendar-heart", "calendar-clock", "clock", "hourglass", "timer", "alarm-clock", "history", "party-popper", "cake", "gift", "flag", "trophy", "sparkles", "star", "bell-ring", "megaphone", "newspaper", "baby", "skull", "heart", "handshake", "swords", "crown", "church", "sunrise", "sunset"],
  },
  {
    id: "arts",
    label: "Arts & media",
    icons: ["music", "music-2", "guitar", "piano", "drum", "mic", "headphones", "palette", "brush", "paintbrush", "pen-tool", "image", "film", "clapperboard", "camera", "theater", "drama", "book-open", "library", "newspaper", "feather", "quote", "type", "gamepad-2", "dices", "puzzle"],
  },
  {
    id: "symbols",
    label: "Symbols",
    icons: ["star", "heart", "info", "triangle-alert", "circle-alert", "diamond", "hexagon", "pentagon", "circle", "square", "triangle", "octagon", "flag", "bookmark", "tag", "hash", "asterisk", "circle-dot", "ban", "check", "x", "plus", "minus", "infinity", "sparkle", "zap", "shield", "crown", "anchor", "key-round", "link", "circle-question-mark", "badge", "award", "target", "moon", "sun"],
  },
];

let GROUPS: Array<{ id: string; label: string; icons: string[] }> | null = null;
/** Curated groups (names that don't exist in the installed lucide version are dropped). */
export function iconGroups() {
  if (!GROUPS) GROUPS = RAW_GROUPS.map((g) => ({ ...g, icons: [...new Set(g.icons)].filter(iconExists) }));
  return GROUPS;
}

/** Plain-language words → fragments of lucide names, so "person" or "money" find something. */
const SYNONYMS: Record<string, string[]> = {
  person: ["user", "person", "contact"],
  people: ["users"],
  character: ["user", "contact"],
  npc: ["user"],
  king: ["crown"],
  queen: ["crown"],
  royal: ["crown"],
  noble: ["crown", "gem"],
  city: ["building", "castle", "landmark"],
  town: ["house", "building", "store"],
  village: ["house", "tent"],
  home: ["house"],
  temple: ["landmark", "church"],
  religion: ["church", "cross"],
  god: ["sun", "crown", "sparkles"],
  magic: ["wand", "sparkle"],
  spell: ["wand", "sparkle", "scroll"],
  potion: ["flask"],
  alchemy: ["flask", "test-tube"],
  water: ["waves", "droplet"],
  sea: ["waves", "ship", "anchor"],
  ocean: ["waves", "ship"],
  river: ["waves"],
  lake: ["waves"],
  fire: ["flame"],
  death: ["skull"],
  dead: ["skull"],
  undead: ["skull", "ghost"],
  love: ["heart"],
  romance: ["heart"],
  money: ["coins", "banknote", "wallet"],
  gold: ["coins"],
  trade: ["coins", "handshake", "scale"],
  weapon: ["sword", "axe", "crosshair"],
  war: ["swords"],
  battle: ["swords"],
  army: ["swords", "shield", "flag"],
  boat: ["ship", "sailboat"],
  time: ["clock", "hourglass", "calendar"],
  date: ["calendar"],
  event: ["calendar", "sparkles", "star"],
  birth: ["baby"],
  wedding: ["heart", "gem"],
  letter: ["mail", "scroll"],
  forest: ["trees"],
  animal: ["cat", "dog", "bird", "rabbit", "paw"],
  monster: ["ghost", "skull", "bug"],
  dragon: ["flame", "wing"],
  space: ["rocket", "orbit", "satellite"],
  planet: ["orbit", "earth", "globe"],
  science: ["flask", "atom", "microscope"],
  robot: ["bot"],
  ai: ["bot", "brain"],
  idea: ["lightbulb"],
  secret: ["lock", "eye-off", "key"],
  mystery: ["search", "eye"],
  clue: ["search", "fingerprint"],
  crime: ["fingerprint", "siren"],
  police: ["siren", "shield"],
  school: ["school", "graduation"],
  food: ["utensils", "apple", "beer", "soup"],
  drink: ["beer", "wine", "cup"],
  sport: ["trophy", "dumbbell"],
  weather: ["cloud", "sun", "snow"],
  cold: ["snowflake"],
  hot: ["flame", "thermometer"],
  night: ["moon"],
  day: ["sun"],
  travel: ["route", "compass", "map"],
  road: ["route", "milestone"],
  mountain: ["mountain"],
  cave: ["mountain"],
  prison: ["lock", "fence"],
  health: ["heart-pulse", "hospital", "pill"],
  medicine: ["pill", "syringe", "hospital"],
  poison: ["skull", "flask"],
  music: ["music", "guitar", "piano"],
  song: ["music"],
  art: ["palette", "brush"],
};

/** Search names by substring (all words must match, directly or via a synonym); best matches first. */
export function searchIcons(query: string) {
  const q = query.trim().toLowerCase();
  if (!q) return allIcons();
  const words = q.split(/[\s-]+/).filter(Boolean);
  const joined = words.join("-");
  const hits: Array<[string, number]> = [];
  for (const name of allIcons()) {
    let ok = true;
    let score = 0;
    for (const w of words) {
      const direct = name.indexOf(w);
      if (direct >= 0) {
        score += direct === 0 ? 0 : 2;
        continue;
      }
      if ((SYNONYMS[w] ?? []).some((s) => name.includes(s))) {
        score += 5;
        continue;
      }
      ok = false;
      break;
    }
    if (!ok) continue;
    if (name === joined) score -= 10;
    hits.push([name, score * 100 + name.length]);
  }
  return hits.sort((a, b) => a[1] - b[1]).map(([n]) => n);
}
