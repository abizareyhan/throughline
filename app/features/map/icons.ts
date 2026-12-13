// Pin icon catalogue (lucide names in kebab-case) grouped for the icon picker.
import { icons } from "lucide-react";

export const ICON_CATEGORIES: Array<{ id: string; label: string; icons: string[] }> = [
  {
    id: "places",
    label: "Places",
    icons: [
      "map-pin", "castle", "house", "houses", "landmark", "church", "tent", "tent-tree", "building", "warehouse",
      "store", "factory", "school", "hospital", "hotel", "lighthouse", "bridge", "tower-control", "ambience-tower",
      "fence", "door-open", "map-pin-house", "anchor", "milestone", "signpost", "flag", "university", "library",
      "beer", "utensils-crossed", "theater", "pyramid",
    ],
  },
  {
    id: "nature",
    label: "Nature",
    icons: [
      "mountain", "mountain-snow", "trees", "tree-pine", "tree-deciduous", "tree-palm", "leaf", "flower", "sprout",
      "waves-horizontal", "droplet", "droplets", "flame", "snowflake", "sun", "moon", "cloud", "cloud-rain",
      "cloud-lightning", "wind", "shell", "wheat", "grape", "apple", "leafy-green", "tornado", "rainbow", "earth",
    ],
  },
  {
    id: "people",
    label: "People",
    icons: [
      "user-round", "users", "crown", "baby", "skull", "ghost", "hand-helping", "handshake", "heart", "drama",
      "graduation-cap", "venetian-mask", "person-standing", "user-star", "hand-coins", "gavel", "scale", "church",
    ],
  },
  {
    id: "conflict",
    label: "Conflict",
    icons: [
      "swords", "sword", "shield", "shield-half", "axe", "crosshair", "target", "bomb", "hammer", "pickaxe",
      "flag-triangle-right", "castle", "skull", "biohazard", "radiation", "siren", "fence", "tower-control",
    ],
  },
  {
    id: "magic",
    label: "Magic",
    icons: [
      "wand-sparkles", "sparkles", "flask-conical", "gem", "scroll-text", "book-open", "eye", "moon-star", "star",
      "orbit", "hourglass", "key-round", "lock", "feather", "sparkle", "flame-kindling", "lamp", "dices",
    ],
  },
  {
    id: "travel",
    label: "Travel",
    icons: [
      "compass", "map", "route", "footprints", "ship", "sailboat", "ship-wheel", "anchor", "plane", "car",
      "train-front", "bus", "bike", "rocket", "milestone", "signpost", "caravan", "fuel", "tent",
    ],
  },
  {
    id: "scifi",
    label: "Sci-fi",
    icons: [
      "rocket", "satellite", "satellite-dish", "atom", "cpu", "bot", "orbit", "radiation", "zap", "telescope",
      "microscope", "globe", "earth", "radar", "battery-full", "plug", "server", "cog", "dna", "antenna",
    ],
  },
  {
    id: "creatures",
    label: "Creatures",
    icons: [
      "cat", "dog", "bird", "fish", "bug", "rabbit", "turtle", "rat", "snail", "squirrel", "paw-print", "egg",
      "worm", "shrimp", "bone", "origami", "feather", "panda",
    ],
  },
  {
    id: "symbols",
    label: "Symbols",
    icons: [
      "star", "heart", "info", "triangle-alert", "diamond", "hexagon", "pentagon", "circle", "square", "triangle",
      "octagon", "flag", "bookmark", "tag", "coins", "gem", "crown", "key-round", "music", "dice-5", "ban", "check",
      "x", "plus", "asterisk", "hash", "circle-dot",
    ],
  },
];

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

export const iconExists = (name: string) => !!(icons as Record<string, unknown>)[toPascal(name)];

let ALL: string[] | null = null;
/** Every lucide icon name (kebab-case), for search. */
export function allIconNames() {
  if (!ALL) ALL = Object.keys(icons).map(toKebab).filter(iconExists);
  return ALL;
}

/** Categories with unknown names filtered out (lucide renames icons between majors). */
export function iconCategories() {
  return ICON_CATEGORIES.map((c) => ({ ...c, icons: [...new Set(c.icons)].filter(iconExists) }));
}
