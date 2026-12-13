// Label & icon rules for real-world maps: plain-language conditions ("place names where the name is
// Matsumoto") and actions (rename, recolour, resize, change case, add an icon, hide), compiled into
// MapLibre expressions on the base-map label layers. Rules apply top to bottom; the first match wins
// for each action, and any matching "hide" hides.
import type { GroupKey, GroupStyle } from "./style";

type Expr = any;

/** The text every base-map label shows: English, else Latin script, else the local name. */
export const NAME: Expr = ["coalesce", ["get", "name:en"], ["get", "name:latin"], ["get", "name"]];

export type LabelTarget = "place" | "road" | "poi" | "water" | "any";
export type RuleField = "name" | "class" | "rank" | "id";
export type RuleOp = "is" | "isNot" | "contains" | "startsWith" | "lte" | "gte";
export type RuleCase = "upper" | "lower" | "normal";

export interface LabelRule {
  id: string;
  /** false = kept but switched off. */
  on?: boolean;
  target: LabelTarget;
  /** No field: every label of the target. */
  field?: RuleField;
  op?: RuleOp;
  /** For "class", a comma-separated list means any of them. */
  value?: string;
  /** New text; `{name}` inserts the original name. */
  text?: string;
  hide?: boolean;
  color?: string;
  halo?: string;
  /** Size multiplier. */
  size?: number;
  case?: RuleCase;
  /** lucide icon name, drawn on a round badge. */
  icon?: string;
  iconColor?: string;
}

/** Base-map label layers per target. */
export const TARGET_LAYERS: Record<Exclude<LabelTarget, "any">, string[]> = {
  place: ["place-country", "place-city", "place-minor"],
  road: ["road-name"],
  poi: ["poi-name"],
  water: ["water-name", "water-name-line", "waterway-name"],
};
/** Labels that follow a line: icons there would repeat along it, so they never get one. */
const LINE_LAYERS = new Set(["road-name", "water-name-line", "waterway-name"]);
export const LABEL_LAYERS = Object.values(TARGET_LAYERS).flat();
export const targetOfLayer = (id: string): Exclude<LabelTarget, "any"> | null =>
  (Object.keys(TARGET_LAYERS) as Array<Exclude<LabelTarget, "any">>).find((t) => TARGET_LAYERS[t].includes(id)) ?? null;
export const TARGET_GROUP: Record<Exclude<LabelTarget, "any">, GroupKey> = { place: "placeLabels", road: "roadLabels", poi: "poiLabels", water: "waterLabels" };

/** Points of interest (OpenMapTiles `poi.class`): English label and default icon. */
export const POI_ICONS: Array<[cls: string, label: string, icon: string]> = [
  ["restaurant", "Restaurants", "utensils"],
  ["fast_food", "Fast food", "sandwich"],
  ["cafe", "Cafés", "coffee"],
  ["bar", "Bars", "wine"],
  ["beer", "Pubs", "beer"],
  ["ice_cream", "Ice cream", "ice-cream-cone"],
  ["bakery", "Bakeries", "croissant"],
  ["grocery", "Groceries", "shopping-basket"],
  ["shop", "Shops", "shopping-bag"],
  ["clothing_store", "Clothes shops", "shirt"],
  ["lodging", "Hotels", "bed-double"],
  ["campsite", "Campsites", "tent"],
  ["school", "Schools", "school"],
  ["college", "Universities", "graduation-cap"],
  ["library", "Libraries", "library"],
  ["museum", "Museums", "landmark"],
  ["theatre", "Theatres", "drama"],
  ["cinema", "Cinemas", "clapperboard"],
  ["music", "Music venues", "music"],
  ["hospital", "Hospitals", "hospital"],
  ["doctor", "Doctors", "stethoscope"],
  ["dentist", "Dentists", "heart-pulse"],
  ["pharmacy", "Pharmacies", "pill"],
  ["police", "Police", "shield"],
  ["fire_station", "Fire stations", "flame"],
  ["post", "Post offices", "mail"],
  ["town_hall", "Town halls", "building"],
  ["place_of_worship", "Places of worship", "church"],
  ["cemetery", "Cemeteries", "cross"],
  ["castle", "Castles", "castle"],
  ["monument", "Monuments", "landmark"],
  ["attraction", "Attractions", "star"],
  ["zoo", "Zoos", "paw-print"],
  ["park", "Parks", "trees"],
  ["garden", "Gardens", "flower-2"],
  ["golf", "Golf", "flag"],
  ["stadium", "Stadiums", "trophy"],
  ["swimming", "Swimming", "waves-horizontal"],
  ["railway", "Stations", "train-front"],
  ["bus", "Bus stops", "bus"],
  ["aerialway", "Cable cars", "cable-car"],
  ["harbor", "Harbours", "anchor"],
  ["parking", "Parking", "square-parking"],
  ["fuel", "Fuel", "fuel"],
  ["car", "Car services", "car"],
  ["bicycle", "Bikes", "bike"],
  ["information", "Information", "info"],
  ["toilets", "Toilets", "toilet"],
  ["drinking_water", "Drinking water", "panel-water"],
];

/** Feature kinds per target (OpenMapTiles `class`), with English labels for the UI. */
export const CLASSES: Record<Exclude<LabelTarget, "any">, Array<[cls: string, label: string]>> = {
  place: [
    ["country", "Countries"],
    ["state", "States & provinces"],
    ["city", "Cities"],
    ["town", "Towns"],
    ["village", "Villages"],
    ["hamlet", "Hamlets"],
    ["suburb", "Suburbs"],
    ["quarter", "Quarters"],
    ["neighbourhood", "Neighbourhoods"],
    ["island", "Islands"],
  ],
  road: [
    ["motorway", "Motorways"],
    ["trunk", "Trunk roads"],
    ["primary", "Primary roads"],
    ["secondary", "Secondary roads"],
    ["tertiary", "Tertiary roads"],
    ["minor", "Streets"],
    ["service", "Service roads"],
    ["path", "Paths"],
    ["track", "Tracks"],
  ],
  poi: POI_ICONS.map(([c, l]) => [c, l]),
  water: [
    ["ocean", "Oceans"],
    ["sea", "Seas"],
    ["lake", "Lakes"],
    ["bay", "Bays"],
    ["strait", "Straits"],
    ["river", "Rivers"],
  ],
};

const hex = (c: string | undefined) => {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c ?? "");
  if (!m) return "555555";
  const h = m[1].toLowerCase();
  return h.length === 3 ? [...h].map((x) => x + x).join("") : h;
};
/** Style image id of a map icon (rendered on demand, see mapIcons.ts). */
export const iconId = (icon: string, color: string) => `tl-icon-${icon}-${hex(color)}`;
export const ICON_ID = /^tl-icon-([a-z0-9-]+)-([0-9a-f]{6})$/;

/** The rule's condition as an expression; `true` = every label; null = unfinished (ignored). */
export function ruleCond(r: LabelRule): Expr | true | null {
  if (!r.field) return true;
  const raw = (r.value ?? "").trim();
  if (!raw) return null;
  if (r.field === "name") {
    const n = ["downcase", NAME];
    const q = raw.toLowerCase();
    if (r.op === "isNot") return ["!=", n, q];
    if (r.op === "contains") return ["in", q, n];
    if (r.op === "startsWith") return ["==", ["slice", n, 0, q.length], q];
    return ["==", n, q];
  }
  if (r.field === "class") {
    const list = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    const m = ["match", ["get", "class"], list, true, false];
    return r.op === "isNot" ? ["!", m] : m;
  }
  if (r.field === "rank") {
    const n = Number(raw);
    if (!Number.isFinite(n)) return null;
    return [r.op === "gte" ? ">=" : r.op === "is" ? "==" : "<=", ["to-number", ["get", "rank"], 99], n];
  }
  return ["==", ["to-string", ["id"]], raw];
}

/** Rename text: `{name}` becomes the original name. */
function textOf(text: string): Expr {
  const parts = text.split("{name}");
  if (parts.length === 1) return text;
  const out: Expr[] = [];
  parts.forEach((p, i) => {
    if (i) out.push(NAME);
    if (p) out.push(p);
  });
  return out.length === 1 ? out[0] : ["concat", ...out];
}

const CASE: Record<RuleCase, string> = { upper: "uppercase", lower: "lowercase", normal: "none" };

/** Multiplies a text size, keeping `zoom` at the top of an interpolate (MapLibre requires it there). */
function scaleSize(size: Expr, f: Expr): Expr {
  if (Array.isArray(size) && size[0] === "interpolate" && Array.isArray(size[2]) && size[2][0] === "zoom")
    return [...size.slice(0, 3), ...size.slice(3).map((v: Expr, i: number) => (i % 2 ? ["*", v, f] : v))];
  return ["*", size, f];
}

/** Applies the rules (and the built-in point-of-interest icons) to the compiled layers, in place. */
export function applyLabelRules(L: any[], rules: LabelRule[] | undefined, poiIcons: boolean | undefined, g: Record<GroupKey, GroupStyle>) {
  const live = (rules ?? [])
    .filter((r) => r.on !== false)
    .map((r) => ({ r, c: ruleCond(r) }))
    .filter((x): x is { r: LabelRule; c: Expr | true } => x.c !== null);
  if (!live.length && !poiIcons) return;
  let poiHidden: Expr[] = [];
  let poiHasIcon: Expr | null = null;

  for (const l of L) {
    const target = targetOfLayer(l.id);
    if (!target) continue;
    const mine = live.filter(({ r }) => r.target === target || r.target === "any");
    const layout = (l.layout ??= {});
    const paint = (l.paint ??= {});
    // First matching rule wins: case(cond1, v1, cond2, v2, …, base); an unconditional rule ends it.
    const cases = (get: (r: LabelRule) => Expr | undefined, base: Expr): Expr => {
      const arms: Expr[] = [];
      for (const { r, c } of mine) {
        const v = get(r);
        if (v === undefined) continue;
        if (c === true) return arms.length ? ["case", ...arms, v] : v;
        arms.push(c, v);
      }
      return arms.length ? ["case", ...arms, base] : base;
    };

    layout["text-field"] = cases((r) => (r.text?.trim() ? textOf(r.text.trim()) : undefined), layout["text-field"] ?? NAME);
    layout["text-transform"] = cases((r) => (r.case ? CASE[r.case] : undefined), layout["text-transform"] ?? "none");
    paint["text-color"] = cases((r) => r.color, paint["text-color"] ?? "#333333");
    paint["text-halo-color"] = cases((r) => r.halo, paint["text-halo-color"] ?? "#ffffff");
    const factor = cases((r) => (r.size && r.size !== 1 ? r.size : undefined), 1);
    if (factor !== 1) layout["text-size"] = scaleSize(layout["text-size"] ?? 16, factor);

    const hidden = mine.filter(({ r }) => r.hide).map(({ c }) => c);
    if (hidden.includes(true)) layout.visibility = "none";
    else if (hidden.length) l.filter = l.filter ? ["all", l.filter, ["!", ["any", ...hidden]]] : ["!", ["any", ...hidden]];
    if (target === "poi") poiHidden = hidden.includes(true) ? [true] : hidden;

    if (LINE_LAYERS.has(l.id)) continue;
    const fallback = g[TARGET_GROUP[target]]?.color ?? "#555555";
    const base = target === "poi" && poiIcons ? ["match", ["get", "class"], ...POI_ICONS.flatMap(([c, , i]) => [c, iconId(i, fallback)]), ""] : "";
    const icon = cases((r) => (r.icon ? iconId(r.icon, r.iconColor || fallback) : undefined), base);
    if (icon === "") continue;
    // A constant icon (an "every label" rule) needs a literal `true`: `["!=", "text", ""]` would read as
    // the legacy filter syntax.
    const has: Expr = typeof icon === "string" ? true : ["!=", icon, ""];
    layout["icon-image"] = icon;
    // Icon on the point, text underneath it.
    layout["text-offset"] = ["case", has, ["literal", [0, target === "poi" ? 1.25 : 1.1]], ["literal", layout["text-offset"] ?? [0, 0]]];
    layout["text-anchor"] = ["case", has, "top", layout["text-anchor"] ?? "center"];
    if (target === "poi") poiHasIcon = has;
  }

  // The plain POI dot steps aside for an icon, and hides with its label.
  const dot = L.find((l) => l.id === "poi-dot");
  if (dot) {
    const out: Expr[] = [];
    if (poiHidden.includes(true)) dot.layout = { ...(dot.layout ?? {}), visibility: "none" };
    else if (poiHidden.length) out.push(["!", ["any", ...poiHidden]]);
    if (poiHasIcon) out.push(["!", poiHasIcon]);
    if (out.length) dot.filter = ["all", ...(dot.filter ? [dot.filter] : []), ...out];
  }
}
