// Zones and paths of real-world maps rendered as MapLibre layers (one GeoJSON source). Pins, text and
// zone names are React overlays (see WorldMapEditor / WorldMapView) so they share the editor's fonts.
import type { MapPath, MapZone } from "../types";
import { hex6 } from "./style";

export const EL_SOURCE = "tl-el";
export const HIT_LAYERS = ["tl-zone-fill", "tl-path-hit"];

const safeColor = (c: unknown, fallback: string) => (typeof c === "string" && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c) ? c : fallback);

export function elementsData(zones: MapZone[], paths: MapPath[], selectedId: string | null = null) {
  const features: any[] = [];
  for (const z of zones) {
    if (!Array.isArray(z.points) || z.points.length < 3) continue;
    const color = safeColor(z.color, "#60a5fa");
    features.push({
      type: "Feature",
      id: undefined,
      properties: {
        id: z.id,
        kind: "zone",
        color,
        hex: hex6(color),
        opacity: typeof z.opacity === "number" ? z.opacity : 0.25,
        pattern: z.pattern && z.pattern !== "none" ? z.pattern : "",
        hidden: !!z.hidden,
        sel: z.id === selectedId,
        z: z.z ?? 0,
      },
      geometry: { type: "Polygon", coordinates: [[...z.points, z.points[0]]] },
    });
  }
  for (const p of paths) {
    if (!Array.isArray(p.points) || p.points.length < 2) continue;
    features.push({
      type: "Feature",
      properties: {
        id: p.id,
        kind: "path",
        color: safeColor(p.color, "#f97316"),
        width: Math.max(1, Math.min(24, Number(p.width) || 3)),
        dash: p.dash ?? "solid",
        label: p.label ?? "",
        hidden: !!p.hidden,
        sel: p.id === selectedId,
        z: p.z ?? 0,
      },
      geometry: { type: "LineString", coordinates: p.points },
    });
  }
  return { type: "FeatureCollection", features };
}

export function elementSource(data: unknown) {
  return { [EL_SOURCE]: { type: "geojson", data } };
}

const isZone = ["==", ["get", "kind"], "zone"];
const isPath = ["==", ["get", "kind"], "path"];
const dim = (v: number) => ["case", ["get", "hidden"], v * 0.55, v];

/** Element layers (drawn above the base style, below nothing). */
export function elementLayers(font: string, accent = "#c4b5fd"): any[] {
  return [
    {
      id: "tl-zone-fill",
      type: "fill",
      source: EL_SOURCE,
      filter: isZone,
      layout: { "fill-sort-key": ["get", "z"] },
      paint: { "fill-color": ["get", "color"], "fill-opacity": ["*", ["get", "opacity"], ["case", ["get", "hidden"], 0.55, 1]] },
    },
    {
      id: "tl-zone-pattern",
      type: "fill",
      source: EL_SOURCE,
      filter: ["all", isZone, ["!=", ["get", "pattern"], ""]],
      layout: { "fill-sort-key": ["get", "z"] },
      paint: { "fill-pattern": ["concat", "tl-pat-", ["get", "pattern"], "-", ["get", "hex"]], "fill-opacity": dim(1) },
    },
    {
      id: "tl-zone-line",
      type: "line",
      source: EL_SOURCE,
      filter: isZone,
      layout: { "line-join": "round", "line-sort-key": ["get", "z"] },
      paint: { "line-color": ["get", "color"], "line-width": ["case", ["get", "sel"], 2.5, 1.5], "line-opacity": dim(0.95) },
    },
    {
      id: "tl-zone-sel",
      type: "line",
      source: EL_SOURCE,
      filter: ["all", isZone, ["get", "sel"]],
      layout: { "line-join": "round" },
      paint: { "line-color": "#ffffff", "line-width": 1.2, "line-dasharray": [3, 3] },
    },
    {
      id: "tl-path-sel",
      type: "line",
      source: EL_SOURCE,
      filter: ["all", isPath, ["get", "sel"]],
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": accent, "line-width": ["+", ["get", "width"], 8], "line-opacity": 0.45 },
    },
    {
      id: "tl-path-casing",
      type: "line",
      source: EL_SOURCE,
      filter: isPath,
      layout: { "line-join": "round", "line-cap": "round", "line-sort-key": ["get", "z"] },
      paint: { "line-color": "rgba(0,0,0,0.5)", "line-width": ["+", ["get", "width"], 2.5], "line-opacity": dim(1) },
    },
    ...(["solid", "dashed", "dotted"] as const).map((d) => ({
      id: `tl-path-${d}`,
      type: "line",
      source: EL_SOURCE,
      filter: ["all", isPath, ["==", ["get", "dash"], d]],
      layout: { "line-join": "round", "line-cap": d === "solid" ? "round" : d === "dotted" ? "round" : "butt", "line-sort-key": ["get", "z"] },
      paint: {
        "line-color": ["get", "color"],
        "line-width": ["get", "width"],
        "line-opacity": dim(1),
        ...(d === "dashed" ? { "line-dasharray": [2.5, 1.5] } : d === "dotted" ? { "line-dasharray": [0.1, 2] } : {}),
      },
    })),
    {
      id: "tl-path-hit",
      type: "line",
      source: EL_SOURCE,
      filter: isPath,
      layout: { "line-join": "round", "line-cap": "round" },
      paint: { "line-color": "#000000", "line-width": ["+", ["get", "width"], 12], "line-opacity": 0.001 },
    },
    {
      id: "tl-path-label",
      type: "symbol",
      source: EL_SOURCE,
      filter: ["all", isPath, ["!=", ["get", "label"], ""]],
      layout: { "symbol-placement": "line", "text-field": ["get", "label"], "text-font": [font], "text-size": 12, "text-offset": [0, -1], "text-letter-spacing": 0.04 },
      paint: { "text-color": "#ffffff", "text-halo-color": "rgba(0,0,0,0.75)", "text-halo-width": 1.5 },
    },
  ];
}
