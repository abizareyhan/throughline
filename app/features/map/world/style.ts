// Real-world map styles. A small declarative "style recipe" (palette + per-layer-group settings) is
// compiled into a complete MapLibre style for the OpenMapTiles vector schema (OpenFreeMap tiles).
// Presets are original looks "inspired by" genres; every preset stays editable in the Style panel.
import { ATTRIBUTION, DEM_ATTRIBUTION, DEM_URL, FONTS, GLYPHS_URL, PIXEL_FONT, PIXEL_GLYPHS_URL, TILES_URL } from "./config";
import { NAME, applyLabelRules, type LabelRule } from "./labelRules";

export type GroupKey =
  | "land"
  | "water"
  | "landcover"
  | "parks"
  | "landuse"
  | "buildings"
  | "highways"
  | "majorRoads"
  | "minorRoads"
  | "paths"
  | "rail"
  | "boundaries"
  | "hillshade"
  | "placeLabels"
  | "roadLabels"
  | "poiLabels"
  | "waterLabels";

export interface GroupStyle {
  visible: boolean;
  color: string;
  /** Secondary colour (casing / outline / halo / highlight — see GROUPS[].color2). */
  color2?: string;
  opacity?: number;
}

/** Raw MapLibre changes to one compiled layer (Advanced panel), applied after the recipe. */
export interface LayerOverride {
  paint?: Record<string, unknown>;
  layout?: Record<string, unknown>;
  minzoom?: number;
  maxzoom?: number;
}

/** Raw MapLibre changes to the style root (Advanced panel). */
export interface StyleOverrides {
  light?: Record<string, unknown>;
  sky?: Record<string, unknown>;
  projection?: "mercator" | "globe";
  /** 3D view only. */
  terrainExaggeration?: number;
}

export interface StyleRecipe {
  preset: string;
  groups: Record<GroupKey, GroupStyle>;
  /** Multiplier for every label size. */
  labelScale: number;
  /** Multiplier for every road / rail width. */
  roadWidth: number;
  buildings3d: boolean;
  /** "pixel" switches every base-map label to the bundled pixel font. */
  labelFont: "regular" | "bold" | "italic" | "pixel";
  labelCase: "none" | "upper";
  /** Place-label letter spacing (em). */
  labelSpacing: number;
  /** Inked coastline width (0 = none); colour = water.color2. */
  coastline: number;
  /** Blurred glow under highways / major roads. */
  glow: boolean;
  /** 0 = off; otherwise screen px per rendered pixel (blocky look). */
  pixelated: number;
  /** Generated block textures for grass / sand / water / leaves / buildings. */
  textures: boolean;
  /** Derive every colour from the surrounding world / wiki theme at render time. */
  matchTheme?: boolean;
  /** Label & icon rules (rename, recolour, resize, icon, hide), applied in order. */
  labelRules?: LabelRule[];
  /** Built-in icons on points of interest (café → cup, school → school…). */
  poiIcons?: boolean;
  /** Per-layer MapLibre overrides keyed by compiled layer id. */
  layerOverrides?: Record<string, LayerOverride>;
  styleOverrides?: StyleOverrides;
}

export const GROUPS: Array<{ key: GroupKey; label: string; icon: string; color2?: string; opacity?: string; fixed?: boolean }> = [
  { key: "land", label: "Land", icon: "square", fixed: true },
  { key: "water", label: "Water", icon: "waves-horizontal", color2: "Coastline" },
  { key: "landcover", label: "Land cover", icon: "sprout", color2: "Sand & ice", opacity: "Opacity" },
  { key: "parks", label: "Parks & forests", icon: "trees", color2: "Forest", opacity: "Opacity" },
  { key: "landuse", label: "Land use", icon: "layout-grid", color2: "Industry", opacity: "Opacity" },
  { key: "buildings", label: "Buildings", icon: "building", color2: "Outline" },
  { key: "highways", label: "Highways", icon: "route", color2: "Casing" },
  { key: "majorRoads", label: "Major roads", icon: "milestone", color2: "Casing" },
  { key: "minorRoads", label: "Streets", icon: "signpost", color2: "Casing" },
  { key: "paths", label: "Paths & tracks", icon: "footprints" },
  { key: "rail", label: "Rail", icon: "train-front", color2: "Ties" },
  { key: "boundaries", label: "Boundaries", icon: "flag" },
  { key: "hillshade", label: "Hillshade", icon: "mountain", color2: "Highlight", opacity: "Strength" },
  { key: "placeLabels", label: "Place labels", icon: "type", color2: "Halo" },
  { key: "roadLabels", label: "Road labels", icon: "text-cursor", color2: "Halo" },
  { key: "poiLabels", label: "Points of interest", icon: "map-pin", color2: "Halo" },
  { key: "waterLabels", label: "Water labels", icon: "droplets", color2: "Halo" },
];

// ─── Presets ────────────────────────────────────────────────────────────────

type Palette = Partial<Record<GroupKey, Partial<GroupStyle>>>;

const BASE_GROUPS: Record<GroupKey, GroupStyle> = {
  land: { visible: true, color: "#f2f1ee" },
  water: { visible: true, color: "#aad3df", color2: "#7fb2c4" },
  landcover: { visible: true, color: "#e3ecd6", color2: "#f1ead3", opacity: 1 },
  parks: { visible: true, color: "#cde8bf", color2: "#bcdcaa", opacity: 0.9 },
  landuse: { visible: true, color: "#ecebe7", color2: "#e8e3e0", opacity: 0.8 },
  buildings: { visible: true, color: "#dedcd8", color2: "#cfcac4" },
  highways: { visible: true, color: "#f9b95d", color2: "#d89b3f" },
  majorRoads: { visible: true, color: "#ffffff", color2: "#d6d2cc" },
  minorRoads: { visible: true, color: "#ffffff", color2: "#e0dcd6" },
  paths: { visible: true, color: "#c9c2b8" },
  rail: { visible: true, color: "#b4b0aa", color2: "#b4b0aa" },
  boundaries: { visible: true, color: "#9e9cab" },
  hillshade: { visible: false, color: "#5a5347", color2: "#ffffff", opacity: 0.3 },
  placeLabels: { visible: true, color: "#3a3a3a", color2: "#ffffff" },
  roadLabels: { visible: true, color: "#555555", color2: "#ffffff" },
  poiLabels: { visible: true, color: "#6b6b6b", color2: "#ffffff" },
  waterLabels: { visible: true, color: "#4a7f99", color2: "#e6f2f7" },
};

const DEFAULTS: Omit<StyleRecipe, "preset" | "groups"> = {
  labelScale: 1,
  roadWidth: 1,
  buildings3d: false,
  labelFont: "regular",
  labelCase: "none",
  labelSpacing: 0.02,
  coastline: 0,
  glow: false,
  pixelated: 0,
  textures: false,
};

function mk(preset: string, palette: Palette, opts: Partial<Omit<StyleRecipe, "preset" | "groups">> = {}): StyleRecipe {
  const groups = {} as Record<GroupKey, GroupStyle>;
  for (const k of Object.keys(BASE_GROUPS) as GroupKey[]) groups[k] = { ...BASE_GROUPS[k], ...(palette[k] ?? {}) };
  return { preset, groups, ...DEFAULTS, ...opts };
}

export interface StylePreset {
  id: string;
  name: string;
  blurb: string;
  recipe: StyleRecipe;
}

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "atlas",
    name: "Printed atlas",
    blurb: "Classic school-atlas colours with relief shading",
    recipe: mk(
      "atlas",
      {
        land: { color: "#f3ecd2" },
        water: { color: "#9cc3d9", color2: "#5e8aa5" },
        landcover: { color: "#dfe6bf", color2: "#efe4bf" },
        parks: { color: "#c3d8a4", color2: "#b3cd92" },
        landuse: { color: "#efe3c8", color2: "#e5d7c0" },
        buildings: { color: "#e3d4bb", color2: "#c2ae8f" },
        highways: { color: "#d6453d", color2: "#8f2a24" },
        majorRoads: { color: "#f0a13a", color2: "#a36716" },
        minorRoads: { color: "#fffaf0", color2: "#c9b99a" },
        paths: { color: "#a08f70" },
        rail: { color: "#555555", color2: "#555555" },
        boundaries: { color: "#9b4f96" },
        hillshade: { visible: true, color: "#5a4b33", color2: "#fffbe8", opacity: 0.4 },
        placeLabels: { color: "#2d2a26", color2: "#f7f1dc" },
        roadLabels: { color: "#4a3f30", color2: "#fbf6e6" },
        poiLabels: { color: "#6a5c46", color2: "#f7f1dc" },
        waterLabels: { color: "#2f5f7f", color2: "#dcebf2" },
      },
      { coastline: 0.6 },
    ),
  },
  {
    id: "parchment",
    name: "Parchment fantasy",
    blurb: "Sepia land, inked coastlines, muted roads",
    recipe: mk(
      "parchment",
      {
        land: { color: "#e9dcc0" },
        water: { color: "#b8c7bb", color2: "#5b4630" },
        landcover: { color: "#dcd0a8", color2: "#ecdfb7" },
        parks: { color: "#bcbb8d", color2: "#a8a877" },
        landuse: { color: "#e2d4b4", color2: "#d7c7a4", opacity: 0.7 },
        buildings: { color: "#cdbb97", color2: "#8c7457" },
        highways: { color: "#9a6a3f", color2: "#6b4a2b" },
        majorRoads: { color: "#b8946a", color2: "#7a5c3a" },
        minorRoads: { color: "#d9c49e", color2: "#a88a62" },
        paths: { color: "#a88a5f" },
        rail: { color: "#6f5a42", color2: "#6f5a42" },
        boundaries: { color: "#8a3b2f" },
        hillshade: { visible: true, color: "#6b5a3e", color2: "#fff6e0", opacity: 0.35 },
        placeLabels: { color: "#3f2e1e", color2: "#efe4cb" },
        roadLabels: { color: "#5b4630", color2: "#efe4cb" },
        poiLabels: { color: "#6b5238", color2: "#efe4cb" },
        waterLabels: { color: "#3e5a57", color2: "#e6ddc6" },
      },
      { coastline: 1.6, labelFont: "italic", labelCase: "upper", labelSpacing: 0.18 },
    ),
  },
  {
    id: "crime-city",
    name: "Crime-city atlas",
    blurb: "Sun-bleached tan land, teal water, yellow highways",
    recipe: mk(
      "crime-city",
      {
        land: { color: "#d9cfae" },
        water: { color: "#4fa3a5", color2: "#2e6f73" },
        landcover: { color: "#b9c48d", color2: "#e8d9a8" },
        parks: { color: "#8fae6b", color2: "#7c9c5c" },
        landuse: { color: "#d2c59f", color2: "#bfb293", opacity: 0.9 },
        buildings: { color: "#c8b88e", color2: "#a89a74" },
        highways: { color: "#f2c12e", color2: "#7a5a12" },
        majorRoads: { color: "#f5efe0", color2: "#9c8f70" },
        minorRoads: { color: "#efe8d4", color2: "#b8ab8a" },
        paths: { color: "#b49e6e" },
        rail: { color: "#6b6356", color2: "#6b6356" },
        boundaries: { color: "#8a7f63" },
        placeLabels: { color: "#1d1d1d", color2: "#f5f0e0" },
        roadLabels: { color: "#3b3526", color2: "#f5efe0" },
        poiLabels: { color: "#4b4434", color2: "#f5efe0" },
        waterLabels: { color: "#0f4d50", color2: "#bfe3e2" },
      },
      { labelFont: "bold", labelCase: "upper", labelSpacing: 0.12, labelScale: 1.15, roadWidth: 1.15 },
    ),
  },
  {
    id: "neon",
    name: "Neon night city",
    blurb: "Glowing streets over a midnight grid, 3D towers",
    recipe: mk(
      "neon",
      {
        land: { color: "#0b0a1a" },
        water: { color: "#0f1d3a", color2: "#2de2e6" },
        landcover: { color: "#10122a", color2: "#151530" },
        parks: { color: "#0f2a24", color2: "#0c231e" },
        landuse: { color: "#120f26", color2: "#1a1030", opacity: 1 },
        buildings: { color: "#1d1840", color2: "#ff3cac" },
        highways: { color: "#ff2a6d", color2: "#ff2a6d" },
        majorRoads: { color: "#05d9e8", color2: "#05d9e8" },
        minorRoads: { color: "#7b2cbf", color2: "#7b2cbf" },
        paths: { color: "#3a2a6a" },
        rail: { color: "#f9c80e", color2: "#f9c80e" },
        boundaries: { color: "#ff2a6d" },
        placeLabels: { color: "#e0f7ff", color2: "#0b0a1a" },
        roadLabels: { color: "#8ff7ff", color2: "#0b0a1a" },
        poiLabels: { color: "#ff9ce0", color2: "#0b0a1a" },
        waterLabels: { color: "#58c7ff", color2: "#0b0a1a" },
      },
      { coastline: 1.2, glow: true, buildings3d: true, labelFont: "bold", labelCase: "upper", labelSpacing: 0.14 },
    ),
  },
  {
    id: "voxel",
    name: "Blocky voxel",
    blurb: "Chunky pixels and block textures",
    recipe: mk(
      "voxel",
      {
        land: { color: "#7cbd4b" },
        water: { color: "#3f76e4", color2: "#2c56b0" },
        landcover: { color: "#6aa53d", color2: "#dbd3a0" },
        parks: { color: "#4b8f33", color2: "#3f7f2b" },
        landuse: { color: "#8fbf5a", color2: "#9c9c9c", opacity: 1 },
        buildings: { color: "#9a7b4f", color2: "#5e4a2e" },
        highways: { color: "#8d8d8d", color2: "#5c5c5c" },
        majorRoads: { color: "#a3a3a3", color2: "#6b6b6b" },
        minorRoads: { color: "#b6a27a", color2: "#8a7650" },
        paths: { color: "#c2ab7a" },
        rail: { color: "#6b4f2a", color2: "#b0b0b0" },
        boundaries: { color: "#ffffff" },
        placeLabels: { color: "#ffffff", color2: "#3b3b3b" },
        roadLabels: { color: "#ffffff", color2: "#3b3b3b" },
        poiLabels: { color: "#ffff7f", color2: "#3b3b3b" },
        waterLabels: { color: "#ffffff", color2: "#1f3f86" },
      },
      { pixelated: 3, textures: true, labelFont: "pixel", roadWidth: 1.3 },
    ),
  },
  {
    id: "blueprint",
    name: "Blueprint",
    blurb: "White linework on drafting blue",
    recipe: mk(
      "blueprint",
      {
        land: { color: "#1f4e8c" },
        water: { color: "#173d6e", color2: "#cfe3ff" },
        landcover: { color: "#22538f", color2: "#22538f", opacity: 0.6 },
        parks: { color: "#25599a", color2: "#25599a" },
        landuse: { color: "#21528f", color2: "#1d4a83", opacity: 0.6 },
        buildings: { color: "#2a5c9c", color2: "#d9e8ff" },
        highways: { color: "#ffffff", color2: "#1f4e8c" },
        majorRoads: { color: "#e6f0ff", color2: "#1f4e8c" },
        minorRoads: { color: "#b8cff0", color2: "#1f4e8c" },
        paths: { color: "#8fb0dd" },
        rail: { color: "#ffffff", color2: "#ffffff" },
        boundaries: { color: "#ffffff" },
        placeLabels: { color: "#ffffff", color2: "#1f4e8c" },
        roadLabels: { color: "#dbe8ff", color2: "#1f4e8c" },
        poiLabels: { color: "#cfe0ff", color2: "#1f4e8c" },
        waterLabels: { color: "#cfe3ff", color2: "#173d6e" },
      },
      { coastline: 0.8, labelCase: "upper", labelSpacing: 0.2 },
    ),
  },
  {
    id: "ink-wash",
    name: "Ink & wash",
    blurb: "Grey washes and crisp black ink",
    recipe: mk(
      "ink-wash",
      {
        land: { color: "#f4f1ea" },
        water: { color: "#c9d1d3", color2: "#2b2b2b" },
        landcover: { color: "#e6e3da", color2: "#ece8de" },
        parks: { color: "#d4d7cc", color2: "#c6cabd" },
        landuse: { color: "#ebe7de", color2: "#e2ded4", opacity: 0.8 },
        buildings: { color: "#d9d5cc", color2: "#555555" },
        highways: { color: "#2b2b2b", color2: "#f4f1ea" },
        majorRoads: { color: "#3c3c3c", color2: "#f4f1ea" },
        minorRoads: { color: "#6a6a6a", color2: "#f4f1ea" },
        paths: { color: "#8a8a8a" },
        rail: { color: "#222222", color2: "#222222" },
        boundaries: { color: "#555555" },
        hillshade: { visible: true, color: "#444444", color2: "#ffffff", opacity: 0.25 },
        placeLabels: { color: "#1f1f1f", color2: "#f4f1ea" },
        roadLabels: { color: "#333333", color2: "#f4f1ea" },
        poiLabels: { color: "#444444", color2: "#f4f1ea" },
        waterLabels: { color: "#3b4447", color2: "#f4f1ea" },
      },
      { coastline: 1, labelFont: "italic", roadWidth: 0.8 },
    ),
  },
  {
    id: "hologram",
    name: "Sci-fi hologram",
    blurb: "Cyan scanlines on a dark console",
    recipe: mk(
      "hologram",
      {
        land: { color: "#020b12" },
        water: { color: "#031b26", color2: "#27f5ff" },
        landcover: { color: "#04121b", color2: "#061922" },
        parks: { color: "#04221e", color2: "#031c19" },
        landuse: { color: "#051620", color2: "#071b27", opacity: 1 },
        buildings: { color: "#062a36", color2: "#27f5ff" },
        highways: { color: "#27f5ff", color2: "#27f5ff" },
        majorRoads: { color: "#1fb6c9", color2: "#1fb6c9" },
        minorRoads: { color: "#147a8a", color2: "#147a8a" },
        paths: { color: "#0e5663" },
        rail: { color: "#6fffe9", color2: "#6fffe9" },
        boundaries: { color: "#ff8a3d" },
        placeLabels: { color: "#9ffcff", color2: "#020b12" },
        roadLabels: { color: "#5fe8f2", color2: "#020b12" },
        poiLabels: { color: "#ffb37a", color2: "#020b12" },
        waterLabels: { color: "#27f5ff", color2: "#020b12" },
      },
      { coastline: 1, glow: true, buildings3d: true, labelCase: "upper", labelSpacing: 0.25, roadWidth: 0.8 },
    ),
  },
  {
    id: "modern",
    name: "Clean modern",
    blurb: "Quiet greys, soft greens, clear labels",
    recipe: mk("modern", {}),
  },
  {
    id: "world-theme",
    name: "Match world theme",
    blurb: "Colours follow your world's theme (accent, light / dark)",
    recipe: { ...mk("world-theme", {}), matchTheme: true },
  },
  {
    id: "midnight",
    name: "Midnight",
    blurb: "Deep navy night with warm highways",
    recipe: mk(
      "midnight",
      {
        land: { color: "#0f1626" },
        water: { color: "#0a2340", color2: "#3b6ea5" },
        landcover: { color: "#122033", color2: "#16263a" },
        parks: { color: "#13302b", color2: "#10291f" },
        landuse: { color: "#121c2e", color2: "#16213a", opacity: 1 },
        buildings: { color: "#1a2438", color2: "#2b3a55" },
        highways: { color: "#f2b35c", color2: "#0f1626" },
        majorRoads: { color: "#6b8fc7", color2: "#0f1626" },
        minorRoads: { color: "#3a4f73", color2: "#0f1626" },
        paths: { color: "#2e4060" },
        rail: { color: "#4a5a78", color2: "#4a5a78" },
        boundaries: { color: "#7aa2e0" },
        hillshade: { visible: true, color: "#000000", color2: "#3b4a66", opacity: 0.35 },
        placeLabels: { color: "#e8eefc", color2: "#0f1626" },
        roadLabels: { color: "#9fb3d9", color2: "#0f1626" },
        poiLabels: { color: "#c9b27a", color2: "#0f1626" },
        waterLabels: { color: "#6f9fd8", color2: "#0a2340" },
      },
      { coastline: 0.8 },
    ),
  },
  {
    id: "watercolor",
    name: "Watercolor",
    blurb: "Soft washes, thin roads, hand-lettered feel",
    recipe: mk(
      "watercolor",
      {
        land: { color: "#f7f0e3" },
        water: { color: "#9fcbd9", color2: "#6fa3b8" },
        landcover: { color: "#dfe9c7", color2: "#f1e3c2", opacity: 0.8 },
        parks: { color: "#b9d6a0", color2: "#a6c98b", opacity: 0.8 },
        landuse: { color: "#efe4d4", color2: "#e8d8cf", opacity: 0.7 },
        buildings: { color: "#e6d6c3", color2: "#cdb9a3" },
        highways: { color: "#e9a17c", color2: "#f7f0e3" },
        majorRoads: { color: "#f4c9a4", color2: "#f7f0e3" },
        minorRoads: { color: "#ffffff", color2: "#eadfcd" },
        paths: { color: "#c7b299" },
        rail: { color: "#b39c86", color2: "#b39c86" },
        boundaries: { color: "#c48bb1" },
        hillshade: { visible: true, color: "#8c7a66", color2: "#fff8ee", opacity: 0.25 },
        placeLabels: { color: "#5b4a3a", color2: "#f7f0e3" },
        roadLabels: { color: "#7a6450", color2: "#f7f0e3" },
        poiLabels: { color: "#8a6f58", color2: "#f7f0e3" },
        waterLabels: { color: "#4f7f95", color2: "#eef6f9" },
      },
      { coastline: 0.6, labelFont: "italic", roadWidth: 0.85 },
    ),
  },
  {
    id: "noir",
    name: "Noir",
    blurb: "Black, white and one red line",
    recipe: mk(
      "noir",
      {
        land: { color: "#121212" },
        water: { color: "#262626", color2: "#d9d9d9" },
        landcover: { color: "#161616", color2: "#1b1b1b" },
        parks: { color: "#1c1c1c", color2: "#191919" },
        landuse: { color: "#151515", color2: "#191919", opacity: 1 },
        buildings: { color: "#1e1e1e", color2: "#3a3a3a" },
        highways: { color: "#f2f2f2", color2: "#121212" },
        majorRoads: { color: "#bdbdbd", color2: "#121212" },
        minorRoads: { color: "#6e6e6e", color2: "#121212" },
        paths: { color: "#4a4a4a" },
        rail: { color: "#8a8a8a", color2: "#8a8a8a" },
        boundaries: { color: "#d33c3c" },
        placeLabels: { color: "#f5f5f5", color2: "#121212" },
        roadLabels: { color: "#bdbdbd", color2: "#121212" },
        poiLabels: { color: "#d33c3c", color2: "#121212" },
        waterLabels: { color: "#9a9a9a", color2: "#121212" },
      },
      { coastline: 0.7, labelFont: "bold", labelCase: "upper", labelSpacing: 0.2 },
    ),
  },
  {
    id: "pastel",
    name: "Pastel",
    blurb: "Candy colours for cosy slice-of-life towns",
    recipe: mk(
      "pastel",
      {
        land: { color: "#fbf6f0" },
        water: { color: "#bfe3f2", color2: "#9ccbe0" },
        landcover: { color: "#e3f2d9", color2: "#fbeccf" },
        parks: { color: "#cdebc4", color2: "#bfe3b4" },
        landuse: { color: "#f7e8ef", color2: "#ece6f7", opacity: 0.9 },
        buildings: { color: "#f1e4f0", color2: "#dccbe0" },
        highways: { color: "#f7b6c8", color2: "#eaa0b5" },
        majorRoads: { color: "#fcd9a8", color2: "#efc58e" },
        minorRoads: { color: "#ffffff", color2: "#e9dfe8" },
        paths: { color: "#cdb8d9" },
        rail: { color: "#c3b5cf", color2: "#c3b5cf" },
        boundaries: { color: "#b49ad6" },
        placeLabels: { color: "#5e5470", color2: "#fbf6f0" },
        roadLabels: { color: "#7a6f8c", color2: "#ffffff" },
        poiLabels: { color: "#b07aa1", color2: "#fbf6f0" },
        waterLabels: { color: "#5a9ab8", color2: "#eef8fc" },
      },
      { labelScale: 1.05 },
    ),
  },
  {
    id: "arcade",
    name: "Retro arcade",
    blurb: "8-bit neon on a black screen",
    recipe: mk(
      "arcade",
      {
        land: { color: "#05030f" },
        water: { color: "#101a5c", color2: "#36f1ff" },
        landcover: { color: "#07061a", color2: "#0b0920" },
        parks: { color: "#0a2a12", color2: "#0a2a12" },
        landuse: { color: "#08061c", color2: "#0c0826", opacity: 1 },
        buildings: { color: "#1a0f3a", color2: "#ff3df0" },
        highways: { color: "#ffe600", color2: "#ffe600" },
        majorRoads: { color: "#ff3df0", color2: "#ff3df0" },
        minorRoads: { color: "#36f1ff", color2: "#36f1ff" },
        paths: { color: "#7a5cff" },
        rail: { color: "#ff7a00", color2: "#ff7a00" },
        boundaries: { color: "#ff3df0" },
        placeLabels: { color: "#ffffff", color2: "#05030f" },
        roadLabels: { color: "#36f1ff", color2: "#05030f" },
        poiLabels: { color: "#ffe600", color2: "#05030f" },
        waterLabels: { color: "#36f1ff", color2: "#05030f" },
      },
      { pixelated: 2.5, glow: true, coastline: 1.2, labelFont: "pixel", labelCase: "upper", labelSpacing: 0.15 },
    ),
  },
  {
    id: "treasure",
    name: "Treasure map",
    blurb: "Aged paper, thick ink coasts, red-ink routes",
    recipe: mk(
      "treasure",
      {
        land: { color: "#d9b77a" },
        water: { color: "#6f8f86", color2: "#3b2412" },
        landcover: { color: "#cda868", color2: "#e3c88f" },
        parks: { color: "#9d9a55", color2: "#8a8746", opacity: 0.85 },
        landuse: { color: "#d4b073", color2: "#c9a569", opacity: 0.6 },
        buildings: { color: "#c29a5e", color2: "#6e4a26" },
        highways: { color: "#8a2a1c", color2: "#d9b77a" },
        majorRoads: { color: "#7a4a24", color2: "#d9b77a" },
        minorRoads: { color: "#a07a4a", color2: "#d9b77a" },
        paths: { color: "#8a2a1c" },
        rail: { color: "#5a3a1c", color2: "#5a3a1c" },
        boundaries: { color: "#8a2a1c" },
        hillshade: { visible: true, color: "#5a3a1c", color2: "#f5e3b8", opacity: 0.45 },
        placeLabels: { color: "#3b2412", color2: "#e6c98f" },
        roadLabels: { color: "#5a3a1c", color2: "#e6c98f" },
        poiLabels: { color: "#8a2a1c", color2: "#e6c98f" },
        waterLabels: { color: "#2f4a44", color2: "#c9d6cf" },
      },
      { coastline: 2.2, labelFont: "italic", labelCase: "upper", labelSpacing: 0.18, roadWidth: 0.9 },
    ),
  },
  {
    id: "topo",
    name: "Topographic",
    blurb: "Strong relief shading for hikes and campaigns",
    recipe: mk(
      "topo",
      {
        land: { color: "#f4f1e8" },
        water: { color: "#a9cfe3", color2: "#5d93b5" },
        landcover: { color: "#d7e6bd", color2: "#ece3c9" },
        parks: { color: "#b8d69a", color2: "#9dc47f", opacity: 0.85 },
        landuse: { color: "#eee9dc", color2: "#e6dfd0", opacity: 0.6 },
        buildings: { color: "#ddd4c6", color2: "#b9ad9c" },
        highways: { color: "#d9534f", color2: "#9e2f2c" },
        majorRoads: { color: "#f0ad4e", color2: "#b57b2a" },
        minorRoads: { color: "#ffffff", color2: "#cfc6b5" },
        paths: { color: "#9c7c5c" },
        rail: { color: "#555555", color2: "#555555" },
        boundaries: { color: "#8e44ad" },
        hillshade: { visible: true, color: "#3d3322", color2: "#ffffff", opacity: 0.7 },
        placeLabels: { color: "#2c2a24", color2: "#f4f1e8" },
        roadLabels: { color: "#4a4438", color2: "#ffffff" },
        poiLabels: { color: "#6a5c46", color2: "#f4f1e8" },
        waterLabels: { color: "#2f6a8f", color2: "#e8f3f9" },
      },
      { coastline: 0.6 },
    ),
  },
  {
    id: "mono",
    name: "Monochrome",
    blurb: "Quiet greys that let your pins speak",
    recipe: mk(
      "mono",
      {
        land: { color: "#f5f5f5" },
        water: { color: "#d6d6d6", color2: "#9e9e9e" },
        landcover: { color: "#ececec", color2: "#efefef" },
        parks: { color: "#e2e2e2", color2: "#dcdcdc" },
        landuse: { color: "#f0f0f0", color2: "#ebebeb" },
        buildings: { color: "#e0e0e0", color2: "#c6c6c6" },
        highways: { color: "#9e9e9e", color2: "#7a7a7a" },
        majorRoads: { color: "#ffffff", color2: "#c2c2c2" },
        minorRoads: { color: "#ffffff", color2: "#d6d6d6" },
        paths: { color: "#bdbdbd" },
        rail: { color: "#a8a8a8", color2: "#a8a8a8" },
        boundaries: { color: "#8a8a8a" },
        placeLabels: { color: "#333333", color2: "#f5f5f5" },
        roadLabels: { color: "#555555", color2: "#ffffff" },
        poiLabels: { color: "#666666", color2: "#f5f5f5" },
        waterLabels: { color: "#6e6e6e", color2: "#eeeeee" },
      },
      { coastline: 0.5 },
    ),
  },
  {
    id: "natural",
    name: "Natural",
    blurb: "Earthy greens and browns, close to aerial colours",
    recipe: mk(
      "natural",
      {
        land: { color: "#c9c29a" },
        water: { color: "#2f6f9f", color2: "#1f4f73" },
        landcover: { color: "#8fae62", color2: "#d9cfa2" },
        parks: { color: "#5d8a44", color2: "#3f6b33" },
        landuse: { color: "#bdb58f", color2: "#a9a28c", opacity: 0.7 },
        buildings: { color: "#b3a98f", color2: "#8c8270" },
        highways: { color: "#e8e1cf", color2: "#8c8270" },
        majorRoads: { color: "#e0d8c2", color2: "#8c8270" },
        minorRoads: { color: "#d6cdb3", color2: "#9c9178" },
        paths: { color: "#a89c7c" },
        rail: { color: "#6f6656", color2: "#6f6656" },
        boundaries: { color: "#f2f2f2" },
        hillshade: { visible: true, color: "#2b2618", color2: "#fff9e6", opacity: 0.6 },
        placeLabels: { color: "#ffffff", color2: "#2b2618" },
        roadLabels: { color: "#f5f0e0", color2: "#3b3526" },
        poiLabels: { color: "#fff3c4", color2: "#2b2618" },
        waterLabels: { color: "#d8ecf7", color2: "#1f4f73" },
      },
      { roadWidth: 0.9 },
    ),
  },
];

export const DEFAULT_PRESET = "atlas";

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

export function presetRecipe(id: string): StyleRecipe {
  return clone((STYLE_PRESETS.find((p) => p.id === id) ?? STYLE_PRESETS[0]).recipe);
}

/** Fill in anything missing from a stored (possibly older / partial) recipe. */
export function normalizeRecipe(r: Partial<StyleRecipe> | null | undefined): StyleRecipe {
  const base = presetRecipe(r?.preset ?? DEFAULT_PRESET);
  if (!r) return base;
  const groups = { ...base.groups };
  for (const k of Object.keys(groups) as GroupKey[]) groups[k] = { ...groups[k], ...(r.groups?.[k] ?? {}) };
  return { ...base, ...r, groups } as StyleRecipe;
}

// ─── Compiler ───────────────────────────────────────────────────────────────

type Expr = any;
const cls = (...c: string[]): Expr => ["match", ["get", "class"], c, true, false];
const lin = (...stops: Expr[]): Expr => ["interpolate", ["linear"], ["zoom"], ...stops];
/** Zoom-exponential width with every output multiplied by k. */
const wexp = (k: number, ...pairs: number[]): Expr => ["interpolate", ["exponential", 1.5], ["zoom"], ...pairs.map((v, i) => (i % 2 ? +(v * k).toFixed(3) : v))];
export const hex6 = (c: string) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c ?? "");
  if (!m) return "888888";
  const h = m[1].toLowerCase();
  return h.length === 3 ? [...h].map((x) => x + x).join("") : h;
};

function omtSource() {
  return TILES_URL.includes("{z}")
    ? { type: "vector", tiles: [TILES_URL], minzoom: 0, maxzoom: 14, attribution: ATTRIBUTION }
    : { type: "vector", url: TILES_URL };
}

export interface BuildOptions {
  sources?: Record<string, any>;
  layers?: any[];
  /** 3D view: terrain + sky + extruded buildings + hillshade (2D: flat, none of these). */
  mode3d?: boolean;
  /** Colours of the surrounding world theme (used by recipes with `matchTheme`). */
  theme?: ThemeColors | null;
}

/** Recipe → MapLibre style JSON (plus any extra sources / layers drawn on top). */
export function buildStyle(recipe: StyleRecipe, extra: BuildOptions = {}): any {
  const base = normalizeRecipe(recipe);
  const r: StyleRecipe = base.matchTheme && extra.theme ? { ...base, groups: themeGroups(extra.theme, base.groups) } : base;
  const g = r.groups;
  const mode3d = !!extra.mode3d;
  const L: any[] = [];
  const sources: Record<string, any> = { omt: omtSource() };
  const on = (k: GroupKey) => g[k]?.visible !== false;
  const tex = (kind: string, color: string) => (r.textures ? `tl-tex-${kind}-${hex6(color)}` : null);
  const k = r.roadWidth || 1;
  const pixel = r.labelFont === "pixel";
  // Pixel glyphs need ~20% more size to keep their one-pixel counters (C, G, e) open as SDF text.
  const s = (r.labelScale || 1) * (pixel ? 1.2 : 1);

  const fill = (id: string, layer: string, filter: Expr | null, color: string, o: { opacity?: number; pattern?: string | null; minzoom?: number } = {}) => {
    const paint: any = o.pattern ? { "fill-pattern": o.pattern } : { "fill-color": color };
    if (o.opacity != null) paint["fill-opacity"] = o.opacity;
    L.push({ id, type: "fill", source: "omt", "source-layer": layer, ...(filter ? { filter } : {}), ...(o.minzoom ? { minzoom: o.minzoom } : {}), paint });
  };
  const line = (id: string, layer: string, filter: Expr | null, paint: any, o: { minzoom?: number; layout?: any } = {}) =>
    L.push({
      id,
      type: "line",
      source: "omt",
      "source-layer": layer,
      ...(filter ? { filter } : {}),
      ...(o.minzoom ? { minzoom: o.minzoom } : {}),
      layout: { "line-cap": "round", "line-join": "round", ...(o.layout ?? {}) },
      paint,
    });

  L.push({ id: "background", type: "background", paint: { "background-color": g.land.color } });

  if (on("landcover")) {
    fill("landcover-grass", "landcover", cls("grass", "farmland", "wetland"), g.landcover.color, { opacity: g.landcover.opacity ?? 1, pattern: tex("grass", g.landcover.color) });
    fill("landcover-sand", "landcover", cls("sand", "rock", "ice"), g.landcover.color2 ?? g.landcover.color, {
      opacity: g.landcover.opacity ?? 1,
      pattern: tex("sand", g.landcover.color2 ?? g.landcover.color),
    });
  }
  if (on("landuse")) {
    const op = g.landuse.opacity ?? 0.8;
    fill("landuse-residential", "landuse", cls("residential", "suburb", "neighbourhood"), g.landuse.color, { opacity: op, minzoom: 6 });
    fill("landuse-industry", "landuse", cls("commercial", "retail", "industrial", "railway", "quarry", "military", "garages"), g.landuse.color2 ?? g.landuse.color, {
      opacity: op,
      minzoom: 8,
      pattern: tex("stone", g.landuse.color2 ?? g.landuse.color),
    });
    fill("landuse-civic", "landuse", cls("school", "university", "college", "hospital", "cemetery", "stadium", "pitch", "playground", "zoo", "theme_park"), g.landuse.color2 ?? g.landuse.color, {
      opacity: op * 0.6,
      minzoom: 11,
    });
  }
  if (on("parks")) {
    const op = g.parks.opacity ?? 0.9;
    fill("landcover-wood", "landcover", cls("wood", "forest"), g.parks.color2 ?? g.parks.color, { opacity: op, pattern: tex("leaves", g.parks.color2 ?? g.parks.color) });
    fill("park", "park", null, g.parks.color, { opacity: op, pattern: tex("grass", g.parks.color) });
  }
  if ((on("hillshade") || mode3d) && DEM_URL) {
    sources.dem = { type: "raster-dem", tiles: [DEM_URL], encoding: "terrarium", tileSize: 256, maxzoom: 14, attribution: DEM_ATTRIBUTION };
    L.push({
      id: "hillshade",
      type: "hillshade",
      source: "dem",
      paint: {
        "hillshade-shadow-color": g.hillshade.color,
        "hillshade-highlight-color": g.hillshade.color2 ?? "#ffffff",
        "hillshade-accent-color": g.hillshade.color,
        "hillshade-exaggeration": Math.max(mode3d ? 0.3 : 0, Math.min(1, g.hillshade.opacity ?? 0.35)),
      },
    });
  }
  if (on("water")) {
    line(
      "waterway",
      "waterway",
      ["!=", ["get", "brunnel"], "tunnel"],
      {
        "line-color": g.water.color,
        "line-width": ["interpolate", ["exponential", 1.4], ["zoom"], 8, ["match", ["get", "class"], "river", 1, 0.3], 13, ["match", ["get", "class"], "river", 3, "canal", 2, 0.8], 18, ["match", ["get", "class"], "river", 20, "canal", 12, 4]],
      },
      { minzoom: 8 },
    );
    fill("water", "water", ["!=", ["get", "brunnel"], "tunnel"], g.water.color, { pattern: tex("water", g.water.color) });
    if (r.coastline > 0)
      line("coastline", "water", null, { "line-color": g.water.color2 ?? "#333333", "line-width": lin(3, r.coastline * 0.5, 10, r.coastline, 16, r.coastline * 1.8), "line-opacity": 0.9 });
  }
  if (on("boundaries"))
    line(
      "boundaries",
      "boundary",
      ["all", ["<=", ["get", "admin_level"], 4], ["!=", ["get", "maritime"], 1]],
      { "line-color": g.boundaries.color, "line-width": lin(2, 0.6, 8, 1.4, 14, 2.4), "line-dasharray": [3, 2], "line-opacity": 0.8 },
    );

  // Buildings (2D under roads; 3D extrusions go above everything but labels).
  const building3d =
    on("buildings") && mode3d
      ? {
          id: "buildings-3d",
          type: "fill-extrusion",
          source: "omt",
          "source-layer": "building",
          minzoom: 13,
          filter: ["!=", ["get", "hide_3d"], true],
          paint: {
            "fill-extrusion-color": g.buildings.color,
            "fill-extrusion-height": lin(13, 0, 14.5, ["coalesce", ["get", "render_height"], 6]),
            "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
            "fill-extrusion-opacity": 0.88,
          },
        }
      : null;
  if (on("buildings") && !mode3d) {
    fill("buildings", "building", null, g.buildings.color, { minzoom: 13, pattern: tex("planks", g.buildings.color) });
    line("buildings-outline", "building", null, { "line-color": g.buildings.color2 ?? g.buildings.color, "line-width": lin(14, 0.3, 18, 1.2), "line-opacity": 0.9 }, { minzoom: 14 });
  }

  // Roads: casings (bottom) → glows → fills.
  const T = "transportation";
  const notTunnel: Expr = ["!=", ["get", "brunnel"], "tunnel"];
  // Zoom stops (zoom, width, …); "zoom" may only appear in a top-level interpolate, so every
  // derived width (casing, glow) is its own interpolate with a scaled multiplier.
  const stops = {
    highways: { fill: [5, 0.6, 8, 1.2, 12, 3, 14, 6, 18, 26], casing: [5, 1.2, 8, 2, 12, 4.5, 14, 8, 18, 30] },
    majorRoads: { fill: [7, 0.4, 10, 1, 12, 2, 14, 4.5, 18, 20], casing: [7, 0.8, 10, 1.8, 12, 3.2, 14, 6.2, 18, 23] },
    minorRoads: { fill: [12, 0.4, 14, 2.4, 16, 5, 18, 12], casing: [12, 0.8, 14, 3.6, 16, 6.6, 18, 14] },
  };
  const road = {
    highways: { filter: ["all", cls("motorway", "trunk"), notTunnel], fill: wexp(k, ...stops.highways.fill), casing: wexp(k, ...stops.highways.casing), minzoom: 4 },
    majorRoads: { filter: ["all", cls("primary", "secondary", "tertiary"), notTunnel], fill: wexp(k, ...stops.majorRoads.fill), casing: wexp(k, ...stops.majorRoads.casing), minzoom: 7 },
    minorRoads: { filter: ["all", cls("minor", "service", "busway"), notTunnel], fill: wexp(k, ...stops.minorRoads.fill), casing: wexp(k, ...stops.minorRoads.casing), minzoom: 12 },
  } as const;
  const order: Array<keyof typeof road> = ["minorRoads", "majorRoads", "highways"];
  for (const key of order) {
    const gs = g[key];
    if (!on(key) || !gs.color2 || gs.color2.toLowerCase() === gs.color.toLowerCase() || r.glow) continue;
    line(`${key}-casing`, T, road[key].filter, { "line-color": gs.color2, "line-width": road[key].casing }, { minzoom: road[key].minzoom });
  }
  if (r.glow)
    for (const key of ["majorRoads", "highways"] as const) {
      if (!on(key)) continue;
      line(
        `${key}-glow`,
        T,
        road[key].filter,
        { "line-color": g[key].color, "line-width": wexp(k * 3, ...stops[key].casing), "line-blur": wexp(k * 2.2, ...stops[key].casing), "line-opacity": 0.45 },
        { minzoom: road[key].minzoom },
      );
    }
  if (on("paths"))
    line("paths", T, ["all", cls("path", "track", "pier"), notTunnel], { "line-color": g.paths.color, "line-width": wexp(k, 14, 0.8, 18, 2.4), "line-dasharray": [2, 1.5] }, { minzoom: 14, layout: { "line-cap": "butt" } });
  for (const key of order) {
    if (!on(key)) continue;
    line(key, T, road[key].filter, { "line-color": g[key].color, "line-width": road[key].fill }, { minzoom: road[key].minzoom });
  }
  if (on("rail")) {
    const f = ["all", cls("rail", "transit"), notTunnel];
    line("rail", T, f, { "line-color": g.rail.color, "line-width": wexp(k, 8, 0.6, 14, 1.4, 18, 3) }, { minzoom: 8 });
    line("rail-ties", T, f, { "line-color": g.rail.color2 ?? g.rail.color, "line-width": wexp(k, 12, 2, 14, 4, 18, 8), "line-dasharray": [0.2, 3] }, { minzoom: 13, layout: { "line-cap": "butt" } });
  }
  if (building3d) L.push(building3d);

  // Labels. The pixel font (one weight) replaces every label font.
  const F = pixel ? { regular: PIXEL_FONT, bold: PIXEL_FONT, italic: PIXEL_FONT } : FONTS;
  const halo =(gs: GroupStyle, w = 1.4) => ({ "text-color": gs.color, "text-halo-color": gs.color2 ?? "#ffffff", "text-halo-width": w, "text-halo-blur": 0.4 });
  const sym = (id: string, layer: string, filter: Expr | null, layout: any, paint: any, minzoom?: number) =>
    L.push({ id, type: "symbol", source: "omt", "source-layer": layer, ...(filter ? { filter } : {}), ...(minzoom ? { minzoom } : {}), layout, paint });
  if (on("waterLabels")) {
    const lay = { "text-field": NAME, "text-font": [F.italic], "text-letter-spacing": 0.12, "text-max-width": 8 };
    sym("water-name", "water_name", ["==", ["geometry-type"], "Point"], { ...lay, "text-size": lin(2, 10 * s, 8, 13 * s, 14, 16 * s) }, halo(g.waterLabels));
    sym("water-name-line", "water_name", ["==", ["geometry-type"], "LineString"], { ...lay, "text-size": 12 * s, "symbol-placement": "line" }, halo(g.waterLabels));
    sym("waterway-name", "waterway", ["==", ["get", "class"], "river"], { ...lay, "text-size": lin(12, 10 * s, 16, 13 * s), "symbol-placement": "line" }, halo(g.waterLabels), 12);
  }
  if (on("roadLabels"))
    sym(
      "road-name",
      "transportation_name",
      ["!", cls("ferry", "rail", "transit")],
      { "text-field": NAME, "text-font": [F.regular], "text-size": lin(13, 10 * s, 18, 14 * s), "symbol-placement": "line", "text-rotation-alignment": "map", "text-letter-spacing": 0.02 },
      halo(g.roadLabels, 1.6),
      13,
    );
  if (on("poiLabels")) {
    const f = ["<=", ["get", "rank"], 24];
    L.push({ id: "poi-dot", type: "circle", source: "omt", "source-layer": "poi", minzoom: 15, filter: f, paint: { "circle-radius": 2.6, "circle-color": g.poiLabels.color, "circle-stroke-color": g.poiLabels.color2 ?? "#ffffff", "circle-stroke-width": 1 } });
    sym("poi-name", "poi", f, { "text-field": NAME, "text-font": [F.regular], "text-size": 11 * s, "text-anchor": "top", "text-offset": [0, 0.5], "text-max-width": 8, "text-optional": true }, halo(g.poiLabels), 15);
  }
  if (on("placeLabels")) {
    const tt = r.labelCase === "upper" ? "uppercase" : "none";
    const font = [pixel ? F.regular : (FONTS[r.labelFont as keyof typeof FONTS] ?? FONTS.regular)];
    const base = { "text-field": NAME, "text-font": font, "text-transform": tt, "text-letter-spacing": r.labelSpacing, "text-max-width": 8 };
    sym(
      "place-minor",
      "place",
      cls("village", "hamlet", "suburb", "quarter", "neighbourhood", "island", "islet"),
      { ...base, "text-size": lin(10, 10 * s, 16, 15 * s) },
      halo(g.placeLabels),
      10,
    );
    sym(
      "place-city",
      "place",
      cls("city", "town"),
      {
        ...base,
        "text-size": ["interpolate", ["linear"], ["zoom"], 4, ["match", ["get", "class"], "city", 12 * s, 9 * s], 12, ["match", ["get", "class"], "city", 24 * s, 17 * s]],
      },
      halo(g.placeLabels, 1.8),
      3,
    );
    sym(
      "place-country",
      "place",
      cls("country", "state", "province"),
      {
        ...base,
        "text-font": [F.bold],
        "text-transform": "uppercase",
        "text-letter-spacing": Math.max(0.15, r.labelSpacing),
        "text-size": ["interpolate", ["linear"], ["zoom"], 2, ["match", ["get", "class"], "country", 11 * s, 9 * s], 7, ["match", ["get", "class"], "country", 18 * s, 13 * s]],
      },
      { ...halo(g.placeLabels, 1.8), "text-opacity": ["match", ["get", "class"], "country", 1, 0.75] },
    );
  }

  // 3D view: terrain (its own DEM source, as MapLibre recommends) + a sky tinted from the palette.
  let terrain: any = undefined;
  let sky: any = undefined;
  if (mode3d) {
    if (DEM_URL) {
      sources.terrain = { type: "raster-dem", tiles: [DEM_URL], encoding: "terrarium", tileSize: 256, maxzoom: 14, attribution: DEM_ATTRIBUTION };
      terrain = { source: "terrain", exaggeration: 1.35 };
    }
    const dark = luminance(g.land.color) < 0.35;
    sky = {
      "sky-color": dark ? mixHex(g.land.color, "#000000", 0.35) : "#9cc7ec",
      "horizon-color": dark ? mixHex(g.land.color, g.water.color, 0.5) : mixHex("#ffffff", g.land.color, 0.35),
      "fog-color": g.land.color,
      "sky-horizon-blend": 0.6,
      "horizon-fog-blend": 0.5,
      "fog-ground-blend": 0.8,
      "atmosphere-blend": ["interpolate", ["linear"], ["zoom"], 0, 1, 10, 1, 12, 0],
    };
  }

  applyLabelRules(L, r.labelRules, r.poiIcons, g);

  // Expert overrides (raw MapLibre properties) win over everything the recipe compiled.
  for (const l of L) {
    const o = r.layerOverrides?.[l.id];
    if (!o) continue;
    if (o.paint) l.paint = { ...(l.paint ?? {}), ...o.paint };
    if (o.layout) l.layout = { ...(l.layout ?? {}), ...o.layout };
    if (o.minzoom != null) l.minzoom = o.minzoom;
    if (o.maxzoom != null) l.maxzoom = o.maxzoom;
  }
  const so = r.styleOverrides ?? {};
  if (terrain && so.terrainExaggeration != null) terrain = { ...terrain, exaggeration: so.terrainExaggeration };
  if (so.sky) sky = { ...(sky ?? {}), ...so.sky };

  return {
    version: 8,
    name: `throughline-${r.preset}`,
    glyphs: pixel ? PIXEL_GLYPHS_URL : GLYPHS_URL,
    sources: { ...sources, ...(extra.sources ?? {}) },
    layers: [...L, ...(extra.layers ?? [])],
    ...(terrain ? { terrain } : {}),
    ...(sky ? { sky } : {}),
    ...(so.light ? { light: so.light } : {}),
    ...(so.projection ? { projection: { type: so.projection } } : {}),
  };
}

// ─── Colour helpers & "Match world theme" ───────────────────────────────────

function toRgb(c: string): [number, number, number] {
  const n = parseInt(hex6(c), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const toHex = ([r, g, b]: [number, number, number]) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0")).join("")}`;
/** a → b by t (0..1). */
export function mixHex(a: string, b: string, t: number) {
  const A = toRgb(a),
    B = toRgb(b);
  return toHex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}
export function luminance(c: string) {
  const [r, g, b] = toRgb(c).map((v) => v / 255);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export interface ThemeColors {
  bg: string;
  surface: string;
  text: string;
  accent: string;
  dark: boolean;
}

/** Reads the world / wiki theme around `el` (client only). */
export function readThemeColors(el: Element | null | undefined): ThemeColors | null {
  if (typeof window === "undefined" || !el) return null;
  const cs = getComputedStyle(el);
  const ctx = document.createElement("canvas").getContext("2d");
  const pick = (...names: string[]) => names.map((n) => cs.getPropertyValue(n).trim()).find(Boolean) ?? "";
  // Canvas normalises any CSS colour to "#rrggbb" or "rgba(r, g, b, a)".
  const norm = (c: string, fallback: string): [number, number, number, number] => {
    if (!ctx || !c) return [...toRgb(fallback), 1];
    ctx.fillStyle = fallback;
    ctx.fillStyle = c;
    const v = String(ctx.fillStyle);
    if (v.startsWith("#")) return [...toRgb(v), 1];
    const m = v.match(/[\d.]+/g)?.map(Number) ?? [];
    return [m[0] ?? 0, m[1] ?? 0, m[2] ?? 0, m[3] ?? 1];
  };
  const bgRaw = norm(pick("--wk-bg", "--tl-bg"), "#0b0a10");
  const bg = toHex([bgRaw[0], bgRaw[1], bgRaw[2]]);
  const over = (c: [number, number, number, number]) => toHex([c[0] * c[3] + bgRaw[0] * (1 - c[3]), c[1] * c[3] + bgRaw[1] * (1 - c[3]), c[2] * c[3] + bgRaw[2] * (1 - c[3])]);
  const surface = over(norm(pick("--wk-surface", "--tl-surface"), "#1a1424"));
  const text = over(norm(pick("--wk-text", "--tl-text"), "#e8e6f0"));
  const accent = over(norm(pick("--wk-accent", "--tl-accent"), "#c4b5fd"));
  const mode = el.closest("[data-mode]")?.getAttribute("data-mode");
  return { bg, surface, text, accent, dark: mode ? mode !== "light" : luminance(bg) < 0.4 };
}

/** A full palette derived from theme colours (keeps the recipe's visibility flags). */
export function themeGroups(c: ThemeColors, groups: Record<GroupKey, GroupStyle>): Record<GroupKey, GroupStyle> {
  const land = mixHex(c.bg, c.surface, 0.5);
  const ink = (t: number) => mixHex(land, c.text, t);
  const tint = (col: string, t: number) => mixHex(land, col, t);
  const water = tint(c.accent, c.dark ? 0.32 : 0.28);
  const green = c.dark ? "#3f7a4e" : "#7fb069";
  const set = (k: GroupKey, v: Partial<GroupStyle>) => ({ ...groups[k], ...v });
  return {
    land: set("land", { color: land }),
    water: set("water", { color: water, color2: mixHex(water, c.text, 0.35) }),
    landcover: set("landcover", { color: tint(green, 0.12), color2: tint("#d9c89a", 0.15) }),
    parks: set("parks", { color: tint(green, 0.25), color2: tint(green, 0.32) }),
    landuse: set("landuse", { color: ink(0.03), color2: ink(0.06) }),
    buildings: set("buildings", { color: ink(0.1), color2: ink(0.22) }),
    highways: set("highways", { color: c.accent, color2: mixHex(c.accent, land, 0.45) }),
    majorRoads: set("majorRoads", { color: ink(0.38), color2: ink(0.18) }),
    minorRoads: set("minorRoads", { color: ink(0.22), color2: ink(0.1) }),
    paths: set("paths", { color: ink(0.28) }),
    rail: set("rail", { color: ink(0.45), color2: ink(0.45) }),
    boundaries: set("boundaries", { color: c.accent }),
    hillshade: set("hillshade", { color: c.dark ? "#000000" : "#4a4032", color2: c.dark ? ink(0.2) : "#ffffff" }),
    placeLabels: set("placeLabels", { color: c.text, color2: land }),
    roadLabels: set("roadLabels", { color: ink(0.7), color2: land }),
    poiLabels: set("poiLabels", { color: mixHex(c.accent, c.text, 0.4), color2: land }),
    waterLabels: set("waterLabels", { color: mixHex(c.accent, c.text, 0.5), color2: water }),
  };
}

// ─── Generated images (voxel textures, zone patterns) ───────────────────────

function rgb(h: string): [number, number, number] {
  const n = parseInt(hex6(h), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function hash(x: number, y: number, seed: number) {
  let h = (x * 374761393 + y * 668265263 + seed * 982451653) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export interface GeneratedImage {
  width: number;
  height: number;
  data: Uint8Array;
  pixelRatio: number;
}

/** 8×8-block texture (each block 2 px) — displayed at 8 css px per block. */
function texture(kind: string, color: string): GeneratedImage {
  const B = 8;
  const P = 2;
  const size = B * P;
  const data = new Uint8Array(size * size * 4);
  const [r0, g0, b0] = rgb(color);
  const seed = kind.length * 31 + r0;
  for (let by = 0; by < B; by++)
    for (let bx = 0; bx < B; bx++) {
      const n = hash(bx, by, seed);
      let f = 1 + (n - 0.5) * 0.22;
      if (kind === "water") f = 1 + (((bx + by * 3) % 8 === 0 ? 0.14 : 0) + (n - 0.5) * 0.08);
      if (kind === "planks") f = by % 4 === 3 ? 0.72 : bx === (by < 4 ? 2 : 6) ? 0.8 : 1 + (n - 0.5) * 0.12;
      if (kind === "stone") f = (bx + (by % 2) * 2) % 4 === 0 || by % 4 === 0 ? 0.78 : 1 + (n - 0.5) * 0.18;
      if (kind === "leaves") f = n > 0.72 ? 0.7 : n < 0.18 ? 1.22 : 1 + (n - 0.5) * 0.14;
      if (kind === "grass") f = n > 0.86 ? 1.2 : 1 + (n - 0.5) * 0.18;
      if (kind === "sand") f = n > 0.9 ? 0.86 : 1 + (n - 0.5) * 0.1;
      for (let py = 0; py < P; py++)
        for (let px = 0; px < P; px++) {
          const i = ((by * P + py) * size + bx * P + px) * 4;
          data[i] = Math.min(255, r0 * f);
          data[i + 1] = Math.min(255, g0 * f);
          data[i + 2] = Math.min(255, b0 * f);
          data[i + 3] = 255;
        }
    }
  return { width: size, height: size, data, pixelRatio: 0.25 };
}

function zonePattern(kind: string, color: string): GeneratedImage {
  const size = 12;
  const data = new Uint8Array(size * size * 4);
  const [r0, g0, b0] = rgb(color);
  const put = (x: number, y: number) => {
    x = ((x % size) + size) % size;
    y = ((y % size) + size) % size;
    const i = (y * size + x) * 4;
    data[i] = r0;
    data[i + 1] = g0;
    data[i + 2] = b0;
    data[i + 3] = 235;
  };
  for (let i = 0; i < size; i++) {
    if (kind === "hatch" || kind === "cross") (put(i, size - 1 - i), put(i + 1, size - 1 - i));
    if (kind === "cross") (put(i, i), put(i + 1, i));
  }
  if (kind === "dots") for (const [x, y] of [[5, 5], [6, 5], [5, 6], [6, 6]]) put(x, y);
  return { width: size, height: size, data, pixelRatio: 1 };
}

/** Images referenced by generated styles / element layers; returns null for unknown ids. */
export function generateStyleImage(id: string): GeneratedImage | null {
  let m = /^tl-tex-(grass|sand|water|leaves|planks|stone)-([0-9a-f]{6})$/.exec(id);
  if (m) return texture(m[1], m[2]);
  m = /^tl-pat-(hatch|dots|cross)-([0-9a-f]{6})$/.exec(id);
  if (m) return zonePattern(m[1], m[2]);
  return null;
}

// ─── Thumbnails ─────────────────────────────────────────────────────────────

/** A small stylised city/coast illustration in the recipe's colours (for preset cards). */
export function recipeThumbSvg(recipe: StyleRecipe): string {
  const r = normalizeRecipe(recipe);
  const g = r.groups;
  const blocky = r.pixelated > 0;
  const parts: string[] = [];
  const W = 160,
    H = 100;
  parts.push(`<rect width="${W}" height="${H}" fill="${g.land.color}"/>`);
  if (g.landcover.visible) parts.push(`<path d="M0 70 Q30 58 55 72 T100 100 H0Z" fill="${g.landcover.color}"/>`);
  if (g.landuse.visible) parts.push(`<rect x="18" y="14" width="64" height="40" fill="${g.landuse.color}" opacity="${g.landuse.opacity ?? 0.8}"/>`);
  if (g.parks.visible) parts.push(blocky ? `<path d="M88 50h16v-8h12v8h8v16h-16v8h-20z" fill="${g.parks.color}"/>` : `<path d="M86 58 q10-16 26-8 q14 6 6 20 q-12 12-26 4 q-12-6-6-16z" fill="${g.parks.color}"/>`);
  if (g.hillshade.visible) parts.push(`<path d="M0 0 L40 0 L10 30Z" fill="${g.hillshade.color}" opacity="${(g.hillshade.opacity ?? 0.3) * 0.6}"/>`);
  if (g.water.visible) {
    const coast = blocky ? "M160 0 V100 H124 V84 H116 V64 H124 V44 H116 V28 H124 V0Z" : "M160 0 V100 H122 Q108 80 120 60 Q132 42 116 24 Q108 12 118 0Z";
    parts.push(`<path d="${coast}" fill="${g.water.color}"/>`);
    if (r.coastline > 0) parts.push(`<path d="${coast.replace(/^M160 0 V100 /, "M")}" fill="none" stroke="${g.water.color2}" stroke-width="${Math.min(2.5, r.coastline * 1.2)}"/>`);
    parts.push(
      blocky
        ? `<path d="M0 88 H24 V80 H48 V88 H64" fill="none" stroke="${g.water.color}" stroke-width="5"/>`
        : `<path d="M0 86 Q30 76 50 86 T96 84" fill="none" stroke="${g.water.color}" stroke-width="3.5"/>`,
    );
  }
  if (g.buildings.visible)
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        parts.push(`<rect x="${24 + i * 14}" y="${18 + j * 11}" width="9" height="${r.buildings3d ? 9 : 7}" fill="${g.buildings.color}" stroke="${g.buildings.color2 ?? g.buildings.color}" stroke-width="0.6"/>`);
  const rd = (d: string, c: string, w: number, casing?: string, dash?: string) => {
    if (r.glow) parts.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w * 3.5}" opacity="0.28"/>`);
    if (casing && !r.glow && casing.toLowerCase() !== c.toLowerCase()) parts.push(`<path d="${d}" fill="none" stroke="${casing}" stroke-width="${w + 1.6}"/>`);
    parts.push(`<path d="${d}" fill="none" stroke="${c}" stroke-width="${w}"${dash ? ` stroke-dasharray="${dash}"` : ""}/>`);
  };
  if (g.minorRoads.visible) for (const d of ["M18 30 H84", "M50 10 V60", "M18 44 H84"]) rd(d, g.minorRoads.color, 1.4, g.minorRoads.color2);
  if (g.paths.visible) rd("M60 62 Q70 74 90 76", g.paths.color, 1, undefined, "2 1.5");
  if (g.rail.visible) rd("M0 8 L112 60", g.rail.color, 1.2, undefined, "3 1.5");
  if (g.majorRoads.visible) rd(blocky ? "M84 0 V40 H112" : "M84 0 Q88 26 112 36", g.majorRoads.color, 2.4, g.majorRoads.color2);
  if (g.highways.visible) rd(blocky ? "M0 58 H40 V52 H80 V66 H116" : "M0 58 Q40 46 76 60 T116 66", g.highways.color, 3.4, g.highways.color2);
  if (g.placeLabels.visible) {
    const fw = r.labelFont === "bold" ? 800 : 600;
    const fs = r.labelFont === "italic" ? "italic" : "normal";
    const txt = r.labelCase === "upper" ? "ASHFORD" : "Ashford";
    parts.push(
      `<text x="30" y="82" font-family="system-ui,sans-serif" font-size="11" font-weight="${fw}" font-style="${fs}" letter-spacing="${r.labelSpacing * 11}" fill="${g.placeLabels.color}" stroke="${g.placeLabels.color2}" stroke-width="2.5" paint-order="stroke">${txt}</text>`,
    );
  }
  const attrs = blocky ? ' shape-rendering="crispEdges"' : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"${attrs}>${parts.join("")}</svg>`;
}

export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
