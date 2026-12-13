// Map document data model (stored in Yjs: collab.data.* values + collections listed in app/collab/kinds.ts).
//
// `data.base` picks the coordinate space of every element (one data model, one discriminator):
//   "image"  (or missing — every map created before base kinds existed) → background-image pixels,
//            origin top-left, y grows downward. `data.background = { url, width, height }`.
//   "world"  → real-world MapLibre map: x = longitude, y = latitude (WGS84).
//            `data.worldStyle` (StyleRecipe), `data.worldCamera` (home view), `data.worldBounds`.
//   "indoor" → floor plan units (px of the plan, origin top-left). `data.plan` (size/grid/theme);
//            every element carries `floorId` (collection `floors`); rooms are zones.

export const DOC_MIME = "application/x-throughline-doc";

export type MapBaseKind = "image" | "world" | "indoor";
export type Tool = "select" | "zone" | "text" | "pin" | "path" | "room" | "wall" | "door" | "window" | "stamp";
export type SizeKey = "sm" | "md" | "lg";
export type Pattern = "none" | "hatch" | "dots" | "cross";
export type ElementKind = "pin" | "zone" | "label" | "path" | "wall" | "fixture";
export type XY = [number, number];

export interface MapBackground {
  url: string;
  width: number;
  height: number;
}

export interface MapLayer {
  id: string;
  name: string;
  visible: boolean;
  sort: number;
}

interface Layered {
  /** Element is visible when ANY of these layers is visible (empty / unknown → always visible). */
  layerIds?: string[];
  /** Legacy single-layer field (seeded maps). */
  layerId?: string | null;
  /** Removed from the published wiki. */
  hidden?: boolean;
  /** Stacking order within its element kind. */
  z?: number;
  /** Indoor plans: the floor this element sits on (missing → first floor). */
  floorId?: string | null;
  /** Text in other content languages: `{ id: { label: "…" } }` (see app/i18n/content.ts, useMapText). */
  i18n?: ElementI18n | null;
}

/** Per-language text fields of an element (`label` / `text` / `name`…); the default language lives in the fields. */
export type ElementI18n = Record<string, Record<string, string | undefined> | undefined>;

export interface MapPin extends Layered {
  id: string;
  x: number;
  y: number;
  label: string;
  cardId?: string | null;
  /** Nested map opened from this pin. */
  childMapId?: string | null;
  icon: string;
  color: string;
  size: SizeKey;
}

export interface ZoneLabelStyle {
  font: string;
  size: number;
  color: string;
  outline: string;
  outlineWidth: number;
  rotation: number;
}

export interface MapZone extends Layered {
  id: string;
  points: XY[];
  label: string;
  cardId?: string | null;
  color: string;
  opacity: number;
  pattern: Pattern;
  labelStyle?: Partial<ZoneLabelStyle>;
}

export interface MapText extends Layered {
  id: string;
  /** Centre of the text box. */
  x: number;
  y: number;
  text: string;
  font: string;
  size: SizeKey | number;
  color: string;
  bold: boolean;
  italic: boolean;
  rotation: number;
  /** Box size in image pixels (text wraps inside `w`). */
  w?: number;
  h?: number;
}

export type PathDash = "solid" | "dashed" | "dotted";

/** Route / road / river line (world maps and floor plans). */
export interface MapPath extends Layered {
  id: string;
  points: XY[];
  label: string;
  cardId?: string | null;
  color: string;
  /** Screen px. */
  width: number;
  dash: PathDash;
}

// ─── Indoor floor plans ─────────────────────────────────────────────────────

export type PlanTheme = "paper" | "blueprint" | "night" | "stone";

export interface PlanSettings {
  width: number;
  height: number;
  /** Grid cell in plan units (20 ≈ half a metre). */
  grid: number;
  theme: PlanTheme;
}

export interface FloorBackground {
  url: string;
  width: number;
  height: number;
  x: number;
  y: number;
  scale: number;
  opacity: number;
}

export interface MapFloor {
  id: string;
  name: string;
  sort: number;
  /** Optional image to trace over (a real floor plan). */
  background?: FloorBackground | null;
  /** Floor name in other content languages: `{ id: { name: "…" } }`. */
  i18n?: ElementI18n | null;
}

export interface MapWall extends Layered {
  id: string;
  /** Polyline in plan units. */
  points: XY[];
  closed?: boolean;
  thickness: number;
  color?: string | null;
}

/** Furniture, fixtures, stairs, doors & windows (see indoor/fixtures.tsx for kinds). */
export interface MapFixture extends Layered {
  id: string;
  kind: string;
  /** Centre. */
  x: number;
  y: number;
  w: number;
  h: number;
  rotation: number;
  color?: string | null;
  label?: string;
  cardId?: string | null;
}

// ─── Real-world maps ────────────────────────────────────────────────────────

export interface WorldCamera {
  center: [number, number];
  zoom: number;
  bearing: number;
  pitch: number;
}

/** [[west, south], [east, north]] */
export type WorldBounds = [[number, number], [number, number]];

export type MapElement = MapPin | MapZone | MapText | MapPath | MapWall | MapFixture;

export interface Selection {
  kind: ElementKind;
  id: string;
  /** Selected vertex of a zone (Shift+Delete removes it). */
  vertex?: number | null;
}

export const PIN_PX: Record<SizeKey, number> = { sm: 26, md: 34, lg: 46 };
export const TEXT_PX: Record<SizeKey, number> = { sm: 18, md: 28, lg: 44 };
export const SIZE_LABEL: Record<SizeKey, string> = { sm: "Small", md: "Medium", lg: "Large" };

export const SWATCHES = [
  "#f87171",
  "#fb923c",
  "#fbbf24",
  "#a3e635",
  "#34d399",
  "#2dd4bf",
  "#38bdf8",
  "#818cf8",
  "#c084fc",
  "#f472b6",
  "#f5f0e1",
  "#27272a",
];

export const DEFAULT_PIN_COLOR = "#fbbf24";
export const DEFAULT_PIN_ICON = "map-pin";
export const DEFAULT_ZONE_COLOR = "#60a5fa";
export const DEFAULT_TEXT_COLOR = "#f5f0e1";
export const DEFAULT_LABEL_STYLE: ZoneLabelStyle = {
  font: "Space Grotesk",
  size: 14,
  color: "#ffffff",
  outline: "#0b0a10",
  outlineWidth: 2,
  rotation: 0,
};

export const MAP_FONTS: Array<{ name: string; stack: string }> = [
  { name: "Space Grotesk", stack: '"Space Grotesk", system-ui, sans-serif' },
  { name: "Fraunces", stack: '"Fraunces", Georgia, serif' },
  { name: "Space Mono", stack: '"Space Mono", ui-monospace, monospace' },
  { name: "Cinzel", stack: '"Cinzel", "Trajan Pro", Georgia, serif' },
  { name: "IM Fell English", stack: '"IM Fell English", Georgia, serif' },
  { name: "Uncial Antiqua", stack: '"Uncial Antiqua", Georgia, serif' },
  { name: "Pirata One", stack: '"Pirata One", Georgia, serif' },
  { name: "Orbitron", stack: '"Orbitron", system-ui, sans-serif' },
  { name: "Special Elite", stack: '"Special Elite", "Courier New", monospace' },
  { name: "Georgia", stack: "Georgia, serif" },
];

/** Extra display faces for map lettering (loaded on demand by the map editor). */
export const MAP_FONT_HREF =
  "https://fonts.googleapis.com/css2?family=Cinzel:wght@400;700&family=IM+Fell+English:ital@0;1&family=Orbitron:wght@400;700&family=Pirata+One&family=Special+Elite&family=Uncial+Antiqua&display=swap";

export function fontStack(name?: string | null) {
  const f = MAP_FONTS.find((x) => x.name === name);
  return f?.stack ?? `"${name || "Space Grotesk"}", system-ui, sans-serif`;
}

export function layerIdsOf(el: Layered): string[] {
  if (el.layerIds && el.layerIds.length) return el.layerIds;
  return el.layerId ? [el.layerId] : [];
}

/** Visible when any assigned (existing) layer is visible; unassigned elements are always visible. */
export function isShown(el: Layered, layersById: Record<string, MapLayer>, overrides: Record<string, boolean>) {
  const ids = layerIdsOf(el).filter((id) => layersById[id]);
  if (!ids.length) return true;
  return ids.some((id) => overrides[id] ?? layersById[id].visible !== false);
}

export function byZ<T extends { z?: number; id: string }>(a: T, b: T) {
  return (a.z ?? 0) - (b.z ?? 0) || (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
}

/** Text size in image pixels, relative to the background size so presets read the same on any image. */
export function textPx(size: SizeKey | number | undefined, unit: number) {
  const base = typeof size === "number" ? size : TEXT_PX[size ?? "md"] ?? TEXT_PX.md;
  return base * unit;
}

export function zoneLabelStyle(z: MapZone): ZoneLabelStyle {
  return { ...DEFAULT_LABEL_STYLE, ...(z.labelStyle ?? {}) };
}

export function pinSize(p: MapPin) {
  return PIN_PX[p.size] ?? PIN_PX.md;
}

export const DEFAULT_PATH_COLOR = "#f97316";

export const DEFAULT_PLAN: PlanSettings = { width: 2000, height: 1400, grid: 20, theme: "paper" };

export interface PlanPalette {
  paper: string;
  grid: string;
  gridMajor: string;
  wall: string;
  ink: string;
  text: string;
  /** Room fills that read well on this paper. */
  rooms: string[];
}

export const PLAN_THEMES: Record<PlanTheme, PlanPalette & { name: string }> = {
  paper: {
    name: "Paper",
    paper: "#f4f0e6",
    grid: "#e6dfd0",
    gridMajor: "#d8cdb8",
    wall: "#34323d",
    ink: "#4a4652",
    text: "#26242c",
    rooms: ["#fde68a", "#bfdbfe", "#bbf7d0", "#fecaca", "#ddd6fe", "#fed7aa", "#a5f3fc", "#f5d0fe"],
  },
  blueprint: {
    name: "Blueprint",
    paper: "#1d4e89",
    grid: "#2a5d9a",
    gridMajor: "#3a70b0",
    wall: "#eef5ff",
    ink: "#d6e6ff",
    text: "#ffffff",
    rooms: ["#4f86c6", "#3f78bb", "#5a93d1", "#6aa0da", "#3b6fb0", "#79acdf", "#4c7fbf", "#5f97cf"],
  },
  night: {
    name: "Starship",
    paper: "#0f141d",
    grid: "#18202d",
    gridMajor: "#212b3b",
    wall: "#9cc3e4",
    ink: "#8fb2cf",
    text: "#e3edf7",
    rooms: ["#1e3a5f", "#23435a", "#2b3a55", "#1f4a4a", "#3a2f55", "#1d3f3a", "#433a26", "#2e2e48"],
  },
  stone: {
    name: "Dungeon",
    paper: "#24211d",
    grid: "#2e2a25",
    gridMajor: "#38332c",
    wall: "#8a8074",
    ink: "#b3a898",
    text: "#f0e6d6",
    rooms: ["#5a5148", "#4c4640", "#62584b", "#514a41", "#6b5d4a", "#46413b", "#57504a", "#4f4538"],
  },
};

export function planTheme(t?: PlanTheme | null) {
  return PLAN_THEMES[t ?? "paper"] ?? PLAN_THEMES.paper;
}

/** Elements on the given floor (missing floorId → first floor). */
export function onFloor(el: Layered, floorId: string | null, firstFloorId: string | null) {
  return (el.floorId || firstFloorId) === floorId;
}
