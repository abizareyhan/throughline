// Real-world map editor (MapLibre GL). Same data model as image maps (layers / pins / zones / labels +
// paths) with x = longitude, y = latitude. Zones, routes and the drawing draft are MapLibre layers;
// pins, text, zone names and handles are React subtrees inside maplibregl.Markers (see MapMarker), so
// MapLibre positions them in its own render loop and they stay glued to the map at any frame rate.
import { nanoid } from "nanoid";
import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { usePresence, useYCollection, useYMapValue, useYUndo } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import {
  DropdownContent,
  DropdownItem,
  DropdownMenu,
  DropdownSeparator,
  DropdownSub,
  DropdownSubContent,
  DropdownSubTrigger,
  DropdownTrigger,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import type { MessageKey } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { usePanels } from "~/workspace/panels";
import { useTypePicker } from "~/workspace/TypePicker";
import { BarButton, BarDivider, LayersOrderPopover, type OrderOp } from "../controls";
import { beginDrag, IDENTITY_VIEW, PinMarker, TextBox, ZoneLabel, useMapText } from "../elements";
import { closestOnSegment, coincidentVertices, polygonCenter, type Pt } from "../geometry";
import { LayersPopover } from "../LayersPanel";
import { PinToolbar, TextToolbar, ZoneToolbar } from "../toolbars";
import { pushTrail, useMapTrail } from "../trail";
import {
  DEFAULT_LABEL_STYLE,
  DEFAULT_PATH_COLOR,
  DEFAULT_PIN_COLOR,
  DEFAULT_PIN_ICON,
  DEFAULT_TEXT_COLOR,
  DEFAULT_ZONE_COLOR,
  DOC_MIME,
  MAP_FONT_HREF,
  byZ,
  isShown,
  layerIdsOf,
  pinSize,
  textPx,
  type ElementKind,
  type MapElement,
  type MapLayer,
  type MapPath,
  type MapPin,
  type MapText,
  type MapZone,
  type Selection,
  type Tool,
  type WorldBounds,
  type WorldCamera,
  type XY,
} from "../types";
import { DEM_URL, FONTS } from "./config";
import { EL_SOURCE, HIT_LAYERS, elementLayers, elementSource, elementsData } from "./elements";
import { MapMarker, fromMarker } from "./MapMarker";
import { buildStyle, normalizeRecipe, readThemeColors, type StyleRecipe, type ThemeColors } from "./style";
import { MAPLIBRE_CSS, useMapLibre } from "./useMapLibre";
import { PathToolbar, PlaceSearch, StylePanel, ThemeGallery, zoomForPlace, type PlaceResult } from "./WorldUI";

const SNAP_PX = 10;
const CLOSE_PX = 12;
/** Text sizes on world maps are screen px: sm 13 · md 20 · lg 31. */
const TEXT_UNIT = 0.7;
const EPS = 1e-7;
const r6 = (n: number) => Math.round(n * 1e6) / 1e6;

const WORLD_CSS = `
.tl-world .maplibregl-canvas{outline:none}
.tl-world[data-pixelated="1"] .maplibregl-canvas{image-rendering:pixelated}
.tl-world:is([data-tool="zone"],[data-tool="path"],[data-tool="pin"],[data-tool="text"],[data-addpoint="1"]) .maplibregl-canvas-container{cursor:crosshair}
.tl-world .maplibregl-ctrl-attrib{font-size:10px}
.tl-world .tl-marker{line-height:1.2}
`;

// Drawing draft (zone / route being drawn) as native layers.
const DRAFT_SOURCE = "tl-draft";
const EMPTY_FC = { type: "FeatureCollection", features: [] as any[] };
function draftData(points: XY[] | null, hover: Pt | null, kind: "zone" | "path") {
  if (!points?.length) return EMPTY_FC;
  const f: any[] = [];
  const withHover: XY[] = hover ? [...points, [hover.x, hover.y]] : points;
  if (kind === "zone" && withHover.length > 2) f.push({ type: "Feature", properties: { k: "fill" }, geometry: { type: "Polygon", coordinates: [[...withHover, withHover[0]]] } });
  if (points.length > 1) f.push({ type: "Feature", properties: { k: "line", kind }, geometry: { type: "LineString", coordinates: points } });
  if (hover) f.push({ type: "Feature", properties: { k: "hover" }, geometry: { type: "LineString", coordinates: [points[points.length - 1], [hover.x, hover.y]] } });
  points.forEach((p, i) => f.push({ type: "Feature", properties: { k: "pt", first: i === 0 }, geometry: { type: "Point", coordinates: p } }));
  return { type: "FeatureCollection", features: f };
}
const DRAFT_LAYERS = [
  { id: "tl-draft-fill", type: "fill", source: DRAFT_SOURCE, filter: ["==", ["get", "k"], "fill"], paint: { "fill-color": DEFAULT_ZONE_COLOR, "fill-opacity": 0.15 } },
  {
    id: "tl-draft-line",
    type: "line",
    source: DRAFT_SOURCE,
    filter: ["==", ["get", "k"], "line"],
    layout: { "line-join": "round", "line-cap": "round" },
    paint: { "line-color": ["case", ["==", ["get", "kind"], "path"], DEFAULT_PATH_COLOR, "#ffffff"], "line-width": ["case", ["==", ["get", "kind"], "path"], 4, 2] },
  },
  { id: "tl-draft-hover", type: "line", source: DRAFT_SOURCE, filter: ["==", ["get", "k"], "hover"], paint: { "line-color": "#ffffff", "line-opacity": 0.75, "line-width": 1.5, "line-dasharray": [3, 3] } },
  {
    id: "tl-draft-pt",
    type: "circle",
    source: DRAFT_SOURCE,
    filter: ["==", ["get", "k"], "pt"],
    paint: { "circle-radius": ["case", ["get", "first"], 6, 4.5], "circle-color": "#16161c", "circle-stroke-color": "#ffffff", "circle-stroke-width": 2 },
  },
];

type PolyKind = "zone" | "path";
type WKind = "pin" | "zone" | "label" | "path";
export type WorldViewMode = "2d" | "3d";
interface VRef {
  kind: PolyKind;
  id: string;
  index: number;
}
type AnyCol = {
  items: any[];
  byId: Record<string, any>;
  set: (item: any) => void;
  update: (id: string, patch: any) => void;
  remove: (id: string) => void;
  transact: (fn: () => void) => void;
  ymap: import("yjs").Map<any> | null;
};

/** Theme colours around `el`, kept in sync with light/dark + world theme changes. */
export function useThemeColors(el: HTMLElement | null, enabled: boolean, dep?: string) {
  const [theme, setTheme] = useState<ThemeColors | null>(null);
  useEffect(() => {
    if (!enabled || !el) return;
    const read = () => {
      const next = readThemeColors(el);
      setTheme((prev) => (JSON.stringify(prev) === JSON.stringify(next) ? prev : next));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "style", "class"] });
    const root = el.closest(".tl-root");
    if (root) mo.observe(root, { attributes: true, attributeFilter: ["style", "class", "data-mode"] });
    return () => mo.disconnect();
  }, [el, enabled, dep]);
  return enabled ? theme : null;
}

/** Animated 2D ⇄ 3D camera (pitch lock in 2D, tilt in 3D). */
export function useViewMode(map: import("maplibre-gl").Map | null, is3d: boolean) {
  useEffect(() => {
    if (!map) return;
    if (is3d) {
      map.setMaxPitch(85);
      if (map.getPitch() < 30) map.easeTo({ pitch: 60, duration: 900 });
    } else if (map.getPitch() > 0.5 || Math.abs(map.getBearing()) > 0.5) {
      map.easeTo({ pitch: 0, bearing: 0, duration: 800 });
      map.once("moveend", () => map.setMaxPitch(0));
    } else map.setMaxPitch(0);
  }, [map, is3d]);
}

export const VIEW3D_LABEL = DEM_URL ? "3D view — terrain, buildings & sky" : "3D view — buildings & sky (terrain source is off)";
/** i18n key of the 3D toggle label (use this in UI: `t(VIEW3D_KEY)`). */
export const VIEW3D_KEY: MessageKey = DEM_URL ? "map.world.view3d" : "map.world.view3dNoTerrain";

export default function WorldMapEditor({ doc, collab, embedded, readOnly }: DocEditorProps) {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const panels = usePanels();
  const typePicker = useTypePicker();
  const canEdit = !readOnly && !embedded;
  const tr = useT();
  // Element text follows the content language (EN · ID switch); geometry, colours and icons are shared.
  const et = useMapText();

  const [styleRaw, setStyleRaw] = useYMapValue<Partial<StyleRecipe> | null>(collab.data, "worldStyle", null);
  const recipe = useMemo(() => normalizeRecipe(styleRaw), [styleRaw]);
  const [home, setHome] = useYMapValue<WorldCamera | null>(collab.data, "worldCamera", null);
  const [bounds, setBounds] = useYMapValue<WorldBounds | null>(collab.data, "worldBounds", null);
  const [viewDoc, setViewDoc] = useYMapValue<WorldViewMode | null>(collab.data, "worldView", null);
  const [viewLocal, setViewLocal] = useState<WorldViewMode | null>(null);
  const [title] = useYMapValue<string>(collab.meta, "title", doc.title);
  const layers = useYCollection<MapLayer>(collab, "layers");
  const pins = useYCollection<MapPin>(collab, "pins");
  const zones = useYCollection<MapZone>(collab, "zones");
  const labels = useYCollection<MapText>(collab, "labels");
  const paths = useYCollection<MapPath>(collab, "paths");
  const undo = useYUndo(collab, ["layers", "pins", "zones", "labels", "paths"]);
  const presence = usePresence(collab);

  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [rootEl, setRootEl] = useState<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [sel, setSel] = useState<Selection | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [draft, setDraft] = useState<XY[] | null>(null);
  const [hover, setHover] = useState<Pt | null>(null);
  const [snapMark, setSnapMark] = useState<Pt | null>(null);
  const [addPoint, setAddPoint] = useState(false);
  const [editingText, setEditingText] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useLocalState("tl:map:labels", true);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [activeLayer, setActiveLayer] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const [ctx, setCtx] = useState<{ x: number; y: number; at: Pt; target: Selection | null } | null>(null);
  const [panel, setPanel] = useState(false);
  const [tbW, setTbW] = useState(320);
  const suppressClick = useRef(0);

  // Author's default view is saved in the doc; readers toggle locally.
  const mode: WorldViewMode = (canEdit ? viewDoc : (viewLocal ?? viewDoc)) ?? "2d";
  const is3d = mode === "3d";
  const toggle3d = () => {
    const next: WorldViewMode = is3d ? "2d" : "3d";
    if (canEdit) setViewDoc(next);
    else setViewLocal(next);
  };

  const theme = useThemeColors(rootEl, !!recipe.matchTheme, JSON.stringify((ws.world as any)?.theme ?? null));

  const sortedLayers = useMemo(() => [...layers.items].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)), [layers.items]);
  const activeLayerId = activeLayer && layers.byId[activeLayer] ? activeLayer : (sortedLayers[0]?.id ?? null);
  const visZones = useMemo(() => zones.items.filter((z) => z.points?.length > 2 && isShown(z, layers.byId, overrides)).sort(byZ), [zones.items, layers.byId, overrides]);
  const visPaths = useMemo(() => paths.items.filter((p) => p.points?.length > 1 && isShown(p, layers.byId, overrides)).sort(byZ), [paths.items, layers.byId, overrides]);
  const visPins = useMemo(() => pins.items.filter((p) => isShown(p, layers.byId, overrides)).sort(byZ), [pins.items, layers.byId, overrides]);
  const visLabels = useMemo(() => labels.items.filter((l) => isShown(l, layers.byId, overrides)).sort(byZ), [labels.items, layers.byId, overrides]);
  const layerCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const el of [...pins.items, ...zones.items, ...labels.items, ...paths.items]) for (const id of layerIdsOf(el)) out[id] = (out[id] ?? 0) + 1;
    return out;
  }, [pins.items, zones.items, labels.items, paths.items]);

  const selPolyId = sel && (sel.kind === "zone" || sel.kind === "path") ? sel.id : null;
  // Route names are drawn by MapLibre from the feature properties → pass them in the content language.
  const locPaths = useMemo(() => (et.translating ? visPaths.map((p) => ({ ...p, label: et.text(p, "label") })) : visPaths), [visPaths, et]);
  const elData = useMemo(() => elementsData(visZones, locPaths, selPolyId), [visZones, locPaths, selPolyId]);
  const draftFC = useMemo(() => draftData(draft, hover, tool === "path" ? "path" : "zone"), [draft, hover, tool]);
  const elRef = useRef(elData);
  elRef.current = elData;
  const draftRef = useRef(draftFC);
  draftRef.current = draftFC;
  // Rebuilt when the look changes (element / draft data are pushed with setData below).
  const style = useMemo(
    () =>
      buildStyle(recipe, {
        sources: { ...elementSource(elRef.current), [DRAFT_SOURCE]: { type: "geojson", data: draftRef.current } },
        layers: [...elementLayers(FONTS.regular), ...DRAFT_LAYERS],
        mode3d: is3d,
        theme,
      }),
    [recipe, is3d, theme],
  );
  const host = useMapLibre(container, {
    style,
    initial: home ? { ...home, pitch: is3d ? Math.max(home.pitch, 45) : 0 } : null,
    bounds,
    pixelated: recipe.pixelated,
    scrollZoom: !embedded,
    onError: (m) => console.warn("[map]", m),
  });
  const map = host.map;
  useViewMode(map, is3d);

  // Through the host, so the crisp-label overlay of a pixelated map gets the same data.
  const setSourceData = host.setData;
  useEffect(() => setSourceData(EL_SOURCE, elData), [setSourceData, host.ready, elData]);
  useEffect(() => setSourceData(DRAFT_SOURCE, draftFC), [setSourceData, host.ready, draftFC]);

  useEffect(() => {
    if (!map) return;
    if (tool === "select" && !addPoint) map.doubleClickZoom.enable();
    else map.doubleClickZoom.disable();
  }, [map, tool, addPoint]);

  const colFor = (k: ElementKind) => (k === "pin" ? pins : k === "zone" ? zones : k === "path" ? paths : labels) as unknown as AnyCol;
  const selected: MapElement | null = sel ? (colFor(sel.kind).byId[sel.id] ?? null) : null;
  const trail = useMapTrail(doc.id, ws.world.id, !embedded).filter((id) => id !== doc.id && ws.docById.has(id));
  const bearing = map?.getBearing() ?? 0;
  const P = (x: number, y: number) => host.project(x, y);

  useEffect(() => {
    if (sel && !selected) setSel(null);
  }, [sel, selected]);
  useEffect(() => {
    if (!canEdit) {
      setTool("select");
      setSel(null);
      setDraft(null);
    }
  }, [canEdit]);
  useLayoutEffect(() => {
    const w = toolbarRef.current?.offsetWidth;
    if (w && Math.abs(w - tbW) > 2) setTbW(w);
  });

  // ── mutations ──
  const maxZ = (items: Array<{ z?: number }>) => items.reduce((m, i) => Math.max(m, i.z ?? 0), 0);
  const newLayerIds = () => (activeLayerId ? [activeLayerId] : []);

  function select(s: Selection | null) {
    setSel(s);
    setAddPoint(false);
    if (!s || s.kind !== "label") setEditingText(null);
  }

  function addPin(p: Pt, extra: Partial<MapPin> = {}) {
    const pin: MapPin = { id: nanoid(10), layerIds: newLayerIds(), x: r6(p.x), y: r6(p.y), label: "", icon: DEFAULT_PIN_ICON, color: DEFAULT_PIN_COLOR, size: "md", z: maxZ(pins.items) + 1, ...extra };
    pins.set(pin);
    select({ kind: "pin", id: pin.id });
    setFresh(pin.id);
    return pin;
  }

  function addText(p: Pt) {
    const t: MapText = {
      id: nanoid(10),
      layerIds: newLayerIds(),
      x: r6(p.x),
      y: r6(p.y),
      text: tr("map.newText"),
      font: "Fraunces",
      size: "md",
      color: DEFAULT_TEXT_COLOR,
      bold: false,
      italic: false,
      rotation: 0,
      z: maxZ(labels.items) + 1,
    };
    labels.set(t);
    select({ kind: "label", id: t.id });
    setEditingText(t.id);
  }

  function finishZone(points: XY[]) {
    setDraft(null);
    setHover(null);
    setTool("select");
    if (points.length < 3) return void toast.message(tr("map.toast.zoneMin"));
    const z: MapZone = { id: nanoid(10), layerIds: newLayerIds(), points, label: "", color: DEFAULT_ZONE_COLOR, opacity: 0.25, pattern: "none", labelStyle: { ...DEFAULT_LABEL_STYLE }, z: maxZ(zones.items) + 1 };
    zones.set(z);
    select({ kind: "zone", id: z.id });
    setFresh(z.id);
  }

  function finishPath(points: XY[]) {
    setDraft(null);
    setHover(null);
    setTool("select");
    const pts = points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
    if (pts.length < 2) return void toast.message(tr("map.toast.routeMin"));
    const path: MapPath = { id: nanoid(10), layerIds: newLayerIds(), points: pts, label: "", color: DEFAULT_PATH_COLOR, width: 4, dash: "solid", z: maxZ(paths.items) + 1 };
    paths.set(path);
    select({ kind: "path", id: path.id });
    setFresh(path.id);
  }

  function patchEl(kind: ElementKind, id: string, patch: Record<string, unknown>, omit: string[] = []) {
    const col = colFor(kind);
    const prev = col.ymap?.get(id);
    if (!prev) return;
    const next = { ...prev, ...patch };
    for (const k of omit) delete next[k];
    col.set(next);
  }

  function removeEl(s: Selection) {
    colFor(s.kind).remove(s.id);
    if (sel?.id === s.id) select(null);
  }

  function removeVertex(kind: PolyKind, id: string, index: number) {
    const el = colFor(kind).ymap?.get(id) as MapZone | MapPath | undefined;
    if (!el) return;
    const min = kind === "zone" ? 3 : 2;
    if (el.points.length <= min) return void toast.message(tr(kind === "zone" ? "map.toast.zoneVertexMin" : "map.toast.routeVertexMin"));
    colFor(kind).update(id, { points: el.points.filter((_: XY, i: number) => i !== index) });
    setSel({ kind, id, vertex: null });
  }

  /** Insert a vertex on the segment nearest to the click (screen space). */
  function insertPointNear(kind: PolyKind, id: string, clientX: number, clientY: number) {
    const el = colFor(kind).ymap?.get(id) as MapZone | MapPath | undefined;
    if (!el) return;
    const lp = host.local(clientX, clientY);
    const n = el.points.length;
    const segs = kind === "zone" ? n : n - 1;
    let best = { i: 0, d: Infinity, x: 0, y: 0 };
    for (let i = 0; i < segs; i++) {
      const a = P(...el.points[i]);
      const b = P(...el.points[(i + 1) % n]);
      const c = closestOnSegment(lp, [a.x, a.y], [b.x, b.y]);
      if (c.d < best.d) best = { i, d: c.d, x: c.x, y: c.y };
    }
    const rect = map?.getContainer().getBoundingClientRect();
    const ll = host.unproject(best.x + (rect?.left ?? 0), best.y + (rect?.top ?? 0));
    const pts = el.points.slice();
    pts.splice(best.i + 1, 0, [r6(ll.x), r6(ll.y)]);
    colFor(kind).update(id, { points: pts });
    setSel({ kind, id, vertex: best.i + 1 });
    setAddPoint(false);
  }

  function assignLayer(kind: ElementKind, id: string, layerId: string, on: boolean) {
    const prev = colFor(kind).ymap?.get(id);
    if (!prev) return;
    const cur = layerIdsOf(prev).filter((l) => layers.byId[l]);
    patchEl(kind, id, { layerIds: on ? [...new Set([...cur, layerId])] : cur.filter((l) => l !== layerId) }, ["layerId"]);
  }

  function order(kind: ElementKind, id: string, op: OrderOp) {
    const col = colFor(kind);
    const list = [...col.items].sort(byZ);
    const i = list.findIndex((e) => e.id === id);
    if (i < 0) return;
    const [el] = list.splice(i, 1);
    const j = op === "front" ? list.length : op === "back" ? 0 : op === "forward" ? Math.min(list.length, i + 1) : Math.max(0, i - 1);
    list.splice(j, 0, el);
    col.transact(() => list.forEach((e, k) => (e.z ?? 0) !== k && col.update(e.id, { z: k })));
  }

  function deleteLayer(id: string) {
    collab.ydoc.transact(() => {
      layers.remove(id);
      for (const kind of ["pin", "zone", "label", "path"] as ElementKind[]) {
        const col = colFor(kind);
        for (const el of col.items) if (layerIdsOf(el).includes(id)) patchEl(kind, el.id, { layerIds: layerIdsOf(el).filter((l) => l !== id) }, ["layerId"]);
      }
    });
  }

  function openDoc(id: string, split: boolean) {
    if (split) panels.open(id);
    else navigate(ws.docHref(id));
  }
  function openChildMap(pin: MapPin, split: boolean) {
    if (!pin.childMapId) return;
    pushTrail(doc.id, pin.childMapId);
    openDoc(pin.childMapId, split);
  }
  function openPin(pin: MapPin, split: boolean) {
    if (pin.cardId) openDoc(pin.cardId, split);
    else if (pin.childMapId) openChildMap(pin, split);
  }

  async function newCardAt(p: Pt, typeId?: string | null) {
    const tid = typeId ?? (await typePicker.pick(tr("map.pick.newCardHere")));
    if (!tid) return;
    const type = ws.typeById.get(tid);
    const cardTitle = tr("map.newTypeTitle", { type: type?.name ?? tr("kind.card") });
    try {
      const id = await ws.createDoc("card", { typeId: tid, title: cardTitle, open: false });
      addPin(p, { cardId: id, label: cardTitle, icon: type?.icon || DEFAULT_PIN_ICON, color: type?.color ?? ws.rootType(tid)?.color ?? DEFAULT_PIN_COLOR });
      toast.success(tr("map.toast.pinnedHere", { title: cardTitle }));
    } catch {
      /* toasted by ws.api */
    }
  }

  async function createCardForPin(pin: MapPin) {
    const tid = await typePicker.pick(tr("map.pick.newCardForPin"));
    if (!tid) return;
    const type = ws.typeById.get(tid);
    const cardTitle = pin.label.trim() || tr("map.newTypeTitle", { type: type?.name ?? tr("kind.card") });
    try {
      const id = await ws.createDoc("card", { typeId: tid, title: cardTitle, open: false });
      pins.update(pin.id, { cardId: id, label: cardTitle });
    } catch {
      /* toasted */
    }
  }

  async function createChildMap(pin: MapPin) {
    try {
      const id = await ws.createDoc("map", { title: pin.label.trim() ? tr("map.childMapTitle", { name: pin.label.trim() }) : tr("map.newMapTitle"), open: false });
      pins.update(pin.id, { childMapId: id, ...(pin.icon === DEFAULT_PIN_ICON ? { icon: "map" } : {}) });
      toast.success(tr("map.toast.childMapCreated"));
    } catch {
      /* toasted */
    }
  }

  // ── camera ──
  function goHome() {
    if (!map || !home) return;
    map.flyTo({ center: home.center, zoom: home.zoom, bearing: is3d ? home.bearing : 0, pitch: is3d ? Math.max(home.pitch, 45) : 0, duration: 1200 });
  }
  function saveHome() {
    const cam = host.camera();
    if (!cam) return;
    setHome(cam);
    toast.success(tr("map.world.homeSaved"));
  }
  function lockBounds(on: boolean) {
    if (!on || !map) return setBounds(null);
    const b = map.getBounds();
    setBounds([
      [r6(b.getWest()), r6(b.getSouth())],
      [r6(b.getEast()), r6(b.getNorth())],
    ]);
  }
  function goPlace(r: PlaceResult) {
    if (!map) return;
    if (r.extent && r.kind !== "house") {
      const [w, n, e, s] = r.extent;
      map.fitBounds(
        [
          [w, s],
          [e, n],
        ],
        { padding: 60, duration: 1400, maxZoom: 17 },
      );
    } else map.flyTo({ center: r.center, zoom: zoomForPlace(r.kind), duration: 1400 });
  }

  // ── presence ──
  const lastCursor = useRef(0);
  function sendCursor(p: Pt | null) {
    if (embedded) return;
    const now = performance.now();
    if (p && now - lastCursor.current < 50) return;
    lastCursor.current = now;
    presence.setLocal("cursor", p ? { x: r6(p.x), y: r6(p.y), doc: doc.id } : null);
  }
  const cursors = presence.others.filter((s) => s.cursor && s.cursor.doc === doc.id && typeof s.cursor.x === "number");

  // ── snapping (screen space): vertices of zones / routes first, then zone edges ──
  function snapAt(clientX: number, clientY: number, free: boolean, skip?: Set<string>): Pt & { snapped: boolean } {
    const raw = host.unproject(clientX, clientY);
    if (free) return { ...raw, snapped: false };
    const lp = host.local(clientX, clientY);
    let best: (Pt & { snapped: boolean }) | null = null;
    let bd = SNAP_PX;
    const verts = (kind: PolyKind, list: Array<MapZone | MapPath>) => {
      for (const el of list)
        el.points.forEach(([x, y], i) => {
          if (skip?.has(`${kind}:${el.id}:${i}`)) return;
          const s = P(x, y);
          const d = Math.hypot(s.x - lp.x, s.y - lp.y);
          if (d <= bd) {
            bd = d;
            best = { x, y, snapped: true };
          }
        });
    };
    verts("zone", visZones);
    verts("path", visPaths);
    if (best) return best;
    for (const z of visZones) {
      const n = z.points.length;
      for (let i = 0; i < n; i++) {
        if (skip?.has(`zone:${z.id}:${i}`) || skip?.has(`zone:${z.id}:${(i + 1) % n}`)) continue;
        const a = P(...z.points[i]);
        const b = P(...z.points[(i + 1) % n]);
        const c = closestOnSegment(lp, [a.x, a.y], [b.x, b.y]);
        if (c.d <= bd) {
          bd = c.d;
          const rect = map?.getContainer().getBoundingClientRect();
          const ll = host.unproject(c.x + (rect?.left ?? 0), c.y + (rect?.top ?? 0));
          best = { ...ll, snapped: true };
        }
      }
    }
    return best ?? { ...raw, snapped: false };
  }

  function hitTest(point: { x: number; y: number }): Selection | null {
    if (!map) return null;
    const lyr = HIT_LAYERS.filter((l) => map.getLayer(l));
    if (!lyr.length) return null;
    const fs = map.queryRenderedFeatures([point.x, point.y], { layers: lyr });
    if (!fs.length) return null;
    const f = fs.find((x) => x.properties?.kind === "path") ?? fs[0];
    const kind = f.properties?.kind as PolyKind;
    const id = String(f.properties?.id ?? "");
    return id && (kind === "zone" || kind === "path") ? { kind, id } : null;
  }

  // ── MapLibre events (registered once; handlers read the latest closure) ──
  const handlers = useRef({
    click: (_e: any) => {},
    down: (_e: any) => {},
    ctx: (_e: any) => {},
    move: (_e: any) => {},
    dbl: (_e: any) => {},
  });
  handlers.current = {
    click(e) {
      rootRef.current?.focus({ preventScroll: true });
      const oe = e.originalEvent as MouseEvent;
      if (fromMarker(oe)) return; // pins / text / handles handle their own clicks
      const split = oe.metaKey || oe.ctrlKey;
      if (!canEdit) {
        const h = hitTest(e.point);
        const linked = h ? (colFor(h.kind).byId[h.id] as MapZone | MapPath | undefined)?.cardId : null;
        if (linked && !embedded) openDoc(linked, split);
        return;
      }
      if (Date.now() - suppressClick.current < 300) return;
      const p = { x: e.lngLat.lng, y: e.lngLat.lat };
      if (addPoint && sel && (sel.kind === "zone" || sel.kind === "path")) return insertPointNear(sel.kind, sel.id, oe.clientX, oe.clientY);
      if (tool === "select") {
        const h = hitTest(e.point);
        if (h && split) {
          const linked = (colFor(h.kind).byId[h.id] as MapZone | MapPath | undefined)?.cardId;
          if (linked) return openDoc(linked, true);
        }
        return select(h);
      }
      if (tool === "pin") {
        addPin(p);
        return setTool("select");
      }
      if (tool === "text") {
        addText(p);
        return setTool("select");
      }
      const s = snapAt(oe.clientX, oe.clientY, oe.shiftKey);
      const pt: XY = [r6(s.x), r6(s.y)];
      const scr = (a: XY) => {
        const A = P(a[0], a[1]);
        return Math.hypot(A.x - e.point.x, A.y - e.point.y);
      };
      if (tool === "zone") {
        if (draft && draft.length >= 3 && scr(draft[0]) <= CLOSE_PX) return finishZone(draft);
        setDraft((d) => [...(d ?? []), pt]);
      } else if (tool === "path") {
        if (draft && draft.length >= 2 && scr(draft[draft.length - 1]) <= 4) return finishPath(draft);
        setDraft((d) => [...(d ?? []), pt]);
      }
    },
    down(e) {
      const oe = e.originalEvent as MouseEvent;
      // Presses on markers (pins, text being edited, handles) never pan / rotate the map.
      if (fromMarker(oe)) return void e.preventDefault();
      if (!canEdit || tool !== "select" || addPoint || oe.button !== 0) return;
      const h = hitTest(e.point);
      if (!h || sel?.id !== h.id) return;
      e.preventDefault(); // no drag-pan: move the selected zone / route instead
      const el = colFor(h.kind).byId[h.id] as MapZone | MapPath;
      const orig = el.points;
      const start = host.unproject(oe.clientX, oe.clientY);
      beginDrag(
        oe,
        (ev) => {
          const p = host.unproject(ev.clientX, ev.clientY);
          const dx = p.x - start.x,
            dy = p.y - start.y;
          colFor(h.kind).update(h.id, { points: orig.map(([x, y]) => [r6(x + dx), r6(y + dy)] as XY) });
        },
        (moved) => moved && (suppressClick.current = Date.now()),
      );
    },
    ctx(e) {
      e.preventDefault?.();
      if (!canEdit || fromMarker(e.originalEvent)) return;
      const h = hitTest(e.point);
      if (h) select(h);
      setCtx({ x: e.point.x, y: e.point.y, at: { x: e.lngLat.lng, y: e.lngLat.lat }, target: h });
    },
    move(e) {
      const p = { x: e.lngLat.lng, y: e.lngLat.lat };
      sendCursor(p);
      if ((tool === "zone" || tool === "path") && draft) {
        const oe = e.originalEvent as MouseEvent;
        setHover(snapAt(oe.clientX, oe.clientY, oe.shiftKey));
      }
    },
    dbl(e) {
      if (fromMarker(e.originalEvent)) e.preventDefault(); // double-click on a pin / text ≠ zoom
    },
  };
  useEffect(() => {
    if (!map) return;
    const click = (e: any) => handlers.current.click(e);
    const down = (e: any) => handlers.current.down(e);
    const ctxm = (e: any) => handlers.current.ctx(e);
    const move = (e: any) => handlers.current.move(e);
    const dbl = (e: any) => handlers.current.dbl(e);
    map.on("click", click);
    map.on("mousedown", down);
    map.on("contextmenu", ctxm);
    map.on("mousemove", move);
    map.on("dblclick", dbl);
    return () => {
      map.off("click", click);
      map.off("mousedown", down);
      map.off("contextmenu", ctxm);
      map.off("mousemove", move);
      map.off("dblclick", dbl);
    };
  }, [map]);

  function startTool(t: Tool) {
    setTool(t);
    setDraft(null);
    setHover(null);
    setAddPoint(false);
    if (t !== "select") select(null);
  }

  function onKeyDown(e: React.KeyboardEvent) {
    const target = e.target as HTMLElement;
    if (target.closest("input, textarea, select, [contenteditable='true']")) return;
    const mod = e.metaKey || e.ctrlKey;
    const k = e.key.toLowerCase();
    if (mod && k === "z" && canEdit) {
      e.preventDefault();
      if (e.shiftKey) undo.redo();
      else undo.undo();
      return;
    }
    if (mod && k === "y" && canEdit) {
      e.preventDefault();
      undo.redo();
      return;
    }
    if (mod || e.altKey) return;
    if (k === "escape") {
      if (draft) setDraft(null), setHover(null);
      else if (addPoint) setAddPoint(false);
      else if (sel) select(null);
      else if (panel) setPanel(false);
      else setTool("select");
      return;
    }
    if (k === "3") return toggle3d();
    if (!canEdit) return;
    if (k === "v") startTool("select");
    else if (k === "z") startTool("zone");
    else if (k === "l") startTool("path");
    else if (k === "t") startTool("text");
    else if (k === "p") startTool("pin");
    else if (k === "enter" && draft) tool === "path" ? finishPath(draft) : finishZone(draft);
    else if (k === "enter" && sel?.kind === "label") setEditingText(sel.id);
    else if (k === "delete" || k === "backspace") {
      e.preventDefault();
      if (draft) setDraft((d) => (d && d.length > 1 ? d.slice(0, -1) : null));
      else if ((sel?.kind === "zone" || sel?.kind === "path") && e.shiftKey && sel.vertex != null) removeVertex(sel.kind, sel.id, sel.vertex);
      else if (sel) removeEl(sel);
    }
  }

  // ── overlay element handlers ──
  const panDrag = (e: React.PointerEvent, onClick: () => void) =>
    beginDrag(
      e,
      (_ev, dx, dy) => map?.panBy([-dx, -dy], { animate: false }),
      (moved) => !moved && onClick(),
    );

  function onPinDown(e: React.PointerEvent, pin: MapPin) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    rootRef.current?.focus({ preventScroll: true });
    const split = e.metaKey || e.ctrlKey;
    if (!canEdit) return panDrag(e, () => openPin(pin, split));
    if (split && (pin.cardId || pin.childMapId)) return openPin(pin, true);
    const wasSelected = sel?.kind === "pin" && sel.id === pin.id;
    select({ kind: "pin", id: pin.id });
    const s0 = P(pin.x, pin.y);
    const l0 = host.local(e.clientX, e.clientY);
    const ox = s0.x - l0.x,
      oy = s0.y - l0.y;
    beginDrag(
      e,
      (ev) => {
        const p = host.unproject(ev.clientX + ox, ev.clientY + oy);
        pins.update(pin.id, { x: r6(p.x), y: r6(p.y) });
      },
      (moved) => {
        if (!moved && wasSelected && (pin.cardId || pin.childMapId)) openPin(pin, false);
      },
    );
  }

  function onTextDown(e: React.PointerEvent, t: MapText) {
    if (e.button !== 0 || editingText === t.id) return;
    e.stopPropagation();
    e.preventDefault();
    rootRef.current?.focus({ preventScroll: true });
    if (!canEdit) return panDrag(e, () => {});
    select({ kind: "label", id: t.id });
    const s0 = P(t.x, t.y);
    const l0 = host.local(e.clientX, e.clientY);
    const ox = s0.x - l0.x,
      oy = s0.y - l0.y;
    beginDrag(e, (ev) => {
      const p = host.unproject(ev.clientX + ox, ev.clientY + oy);
      labels.update(t.id, { x: r6(p.x), y: r6(p.y) });
    });
  }

  function onTextResize(e: React.PointerEvent, t: MapText) {
    e.stopPropagation();
    e.preventDefault();
    const rot = (((t.rotation || 0) - bearing) * Math.PI) / 180;
    beginDrag(e, (ev) => {
      const c = P(t.x, t.y);
      const l = host.local(ev.clientX, ev.clientY);
      const dx = l.x - c.x,
        dy = l.y - c.y;
      const lx = dx * Math.cos(-rot) - dy * Math.sin(-rot);
      const ly = dx * Math.sin(-rot) + dy * Math.cos(-rot);
      labels.update(t.id, { w: Math.round(Math.max(24, Math.abs(lx) * 2)), h: Math.round(Math.max(12, Math.abs(ly) * 2)) });
    });
  }

  function onTextRotate(e: React.PointerEvent, t: MapText) {
    e.stopPropagation();
    e.preventDefault();
    beginDrag(e, (ev) => {
      const c = P(t.x, t.y);
      const l = host.local(ev.clientX, ev.clientY);
      // Stored rotation is relative to north, so labels turn with the map.
      let a = (Math.atan2(l.y - c.y, l.x - c.x) * 180) / Math.PI + 90 + (map?.getBearing() ?? 0);
      if (ev.shiftKey) a = Math.round(a / 15) * 15;
      a = ((((a + 180) % 360) + 360) % 360) - 180;
      labels.update(t.id, { rotation: Math.round(a) });
    });
  }

  function commitText(t: MapText, text: string) {
    setEditingText(null);
    const v = text.replace(/\n+$/, "");
    if (et.translating) {
      // Translating: writes `i18n[lang].text` — clearing it removes the translation, never the label.
      if (v !== et.text(t, "text")) labels.update(t.id, et.patch(t, "text", v.trim() ? v : ""));
      return;
    }
    if (!v.trim()) return removeEl({ kind: "label", id: t.id });
    if (v !== t.text) labels.update(t.id, { text: v });
  }

  function dragVertex(e: React.PointerEvent, target: VRef, linked: VRef[]) {
    const skip = new Set([...linked.map((l) => `${l.kind}:${l.id}:${l.index}`), `${target.kind}:${target.id}:${target.index}`]);
    beginDrag(
      e,
      (ev) => {
        const s = snapAt(ev.clientX, ev.clientY, ev.shiftKey, skip);
        setSnapMark(s.snapped ? s : null);
        const pt: XY = [r6(s.x), r6(s.y)];
        collab.ydoc.transact(() => {
          for (const t of [target, ...linked]) {
            const ym = colFor(t.kind).ymap;
            const el = ym?.get(t.id) as MapZone | MapPath | undefined;
            if (!ym || !el?.points[t.index]) continue;
            const pts = el.points.slice();
            pts[t.index] = pt;
            ym.set(t.id, { ...el, points: pts });
          }
        });
      },
      () => setSnapMark(null),
    );
  }

  function onVertexDown(e: React.PointerEvent, kind: PolyKind, el: MapZone | MapPath, index: number) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.altKey) return removeVertex(kind, el.id, index);
    setSel({ kind, id: el.id, vertex: index });
    const [vx, vy] = el.points[index];
    let linked: VRef[] = [];
    if (!e.shiftKey) {
      linked = coincidentVertices(zones.items, vx, vy, kind === "zone" ? el.id : "", EPS).map((v) => ({ kind: "zone" as const, id: v.zoneId, index: v.index }));
      for (const v of coincidentVertices(paths.items as unknown as MapZone[], vx, vy, kind === "path" ? el.id : "", EPS)) linked.push({ kind: "path", id: v.zoneId, index: v.index });
    }
    dragVertex(e, { kind, id: el.id, index }, linked);
  }

  function onMidpointDown(e: React.PointerEvent, kind: PolyKind, el: MapZone | MapPath, index: number) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const a = el.points[index],
      b = el.points[(index + 1) % el.points.length];
    const pts = el.points.slice();
    pts.splice(index + 1, 0, [r6((a[0] + b[0]) / 2), r6((a[1] + b[1]) / 2)]);
    colFor(kind).update(el.id, { points: pts });
    setSel({ kind, id: el.id, vertex: index + 1 });
    dragVertex(e, { kind, id: el.id, index: index + 1 }, []);
  }

  const elementMenu = (kind: WKind, id: string) => (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (!canEdit) return;
    select({ kind, id });
    const l = host.local(e.clientX, e.clientY);
    setCtx({ x: l.x, y: l.y, at: host.unproject(e.clientX, e.clientY), target: { kind, id } });
  };

  // ── derived UI ──
  const interactiveEls = canEdit ? tool === "select" : true;
  const selPoly = sel && (sel.kind === "zone" || sel.kind === "path") ? (selected as MapZone | MapPath | null) : null;
  const showHandles = canEdit && tool === "select" && !!selPoly;
  const hint =
    tool === "zone"
      ? draft?.length
        ? tr("map.hint.zoneDrawing")
        : tr("map.hint.zoneStart")
      : tool === "path"
        ? draft?.length
          ? tr("map.hint.routeDrawing")
          : tr("map.hint.routeStart")
        : tool === "pin"
          ? tr("map.hint.pin")
          : tool === "text"
            ? tr("map.hint.text")
            : addPoint
              ? tr("map.hint.addPointLine")
              : canEdit && !home && !embedded
                ? tr("map.hint.searchHome")
                : null;

  // Floating toolbar (chrome) — positioned from the projected selection, refreshed per frame.
  const w = map?.getContainer().clientWidth ?? 0;
  const h = map?.getContainer().clientHeight ?? 0;
  let toolbarAnchor: { x: number; top: number; bottom: number } | null = null;
  if (canEdit && selected && sel && !(sel.kind === "label" && editingText === sel.id) && map) {
    if (sel.kind === "pin") {
      const p = selected as MapPin;
      const s = P(p.x, p.y);
      const r = pinSize(p) / 2;
      toolbarAnchor = { x: s.x, top: s.y - r - 10, bottom: s.y + r + 24 };
    } else if (sel.kind === "zone" || sel.kind === "path") {
      const pts = (selected as MapZone).points.map(([x, y]) => P(x, y));
      const xs = pts.map((p) => p.x),
        ys = pts.map((p) => p.y);
      toolbarAnchor = { x: (Math.min(...xs) + Math.max(...xs)) / 2, top: Math.min(...ys) - 12, bottom: Math.max(...ys) + 12 };
    } else {
      const t = selected as MapText;
      const s = P(t.x, t.y);
      const half = (t.h ?? textPx(t.size, TEXT_UNIT) * 1.3) / 2 + 30;
      toolbarAnchor = { x: s.x, top: s.y - half, bottom: s.y + half };
    }
  }
  let toolbarStyle: React.CSSProperties | undefined;
  if (toolbarAnchor && w) {
    const half = Math.min(tbW, w - 16) / 2;
    const x = Math.min(Math.max(toolbarAnchor.x, 8 + half), w - 8 - half);
    const above = toolbarAnchor.top > 60;
    toolbarStyle = above
      ? { left: x, top: Math.min(toolbarAnchor.top, h - 120), transform: "translate(-50%, -100%)" }
      : { left: x, top: Math.max(8, Math.min(toolbarAnchor.bottom, h - 120)), transform: "translate(-50%, 0)" };
  }

  const layersOrderFor = (kind: ElementKind, el: MapElement) => (
    <LayersOrderPopover
      layers={sortedLayers}
      assigned={layerIdsOf(el).filter((id) => layers.byId[id])}
      onToggle={(lid, on) => assignLayer(kind, el.id, lid, on)}
      onOrder={(op) => order(kind, el.id, op)}
    />
  );

  const rootTypes = ws.types.filter((t) => !t.parentId);
  const ctxEl = ctx?.target ? (colFor(ctx.target.kind).byId[ctx.target.id] as MapElement | undefined) : undefined;
  const ctxLink = ctxEl && ctx?.target?.kind !== "label" ? ((ctxEl as MapPin).cardId ?? (ctxEl as MapPin).childMapId ?? null) : null;
  const toggle3dButton = (tipSide?: "top" | "left") => (
    <BarButton icon={is3d ? "box" : "square"} label={canEdit ? tr("map.world.savedDefault", { label: is3d ? tr("map.world.switch2d") : tr(VIEW3D_KEY) }) : is3d ? tr("map.world.switch2d") : tr(VIEW3D_KEY)} shortcut="3" tipSide={tipSide} active={is3d} onClick={toggle3d}>
      <span className="text-[11px] font-bold tracking-wide">{is3d ? "3D" : "2D"}</span>
    </BarButton>
  );

  return (
    <div
      ref={(el) => {
        rootRef.current = el;
        setRootEl(el);
      }}
      tabIndex={-1}
      data-tool={canEdit ? tool : "select"}
      data-addpoint={addPoint ? "1" : undefined}
      data-pixelated={recipe.pixelated > 0 ? "1" : undefined}
      className="tl-world relative h-full w-full overflow-hidden bg-[#0b0a10] outline-none select-none"
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        // Skip inputs (so typing keeps its own focus) and popover/menu content: those are DOM-portaled
        // elsewhere, but still React descendants, so this handler sees their clicks too — stealing focus
        // back to the map would close the popover (Radix treats that as focus-outside) before it can act.
        if (!(e.target as HTMLElement).closest("input, textarea, select, [contenteditable='true'], [data-radix-popper-content-wrapper]")) rootRef.current?.focus({ preventScroll: true });
      }}
      onPointerLeave={() => {
        sendCursor(null);
        setHover(null);
      }}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => {
        if (!canEdit || !e.dataTransfer.types.includes(DOC_MIME)) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = "copy";
        if (!dropping) setDropping(true);
      }}
      onDragLeave={(e) => {
        if (!rootRef.current?.contains(e.relatedTarget as Node)) setDropping(false);
      }}
      onDrop={(e) => {
        setDropping(false);
        const raw = e.dataTransfer.getData(DOC_MIME);
        if (!raw || !canEdit) return;
        e.preventDefault();
        try {
          const d = JSON.parse(raw) as { id: string; kind: string; title: string; typeId: string | null };
          if (d.id === doc.id) return;
          const p = host.unproject(e.clientX, e.clientY);
          const summary = ws.docById.get(d.id);
          addPin(p, {
            label: d.title,
            ...(d.kind === "map" ? { childMapId: d.id, icon: "map" } : { cardId: d.id, icon: ws.docIcon({ kind: d.kind, typeId: d.typeId, icon: summary?.icon ?? null }) }),
            color: d.kind === "card" ? ws.docColor({ kind: d.kind, typeId: d.typeId }) : DEFAULT_PIN_COLOR,
          });
          setFresh(null);
        } catch {
          /* ignore malformed drops */
        }
      }}
    >
      <style href="tl-world-editor" precedence="default">
        {WORLD_CSS}
      </style>
      <link rel="stylesheet" href={MAPLIBRE_CSS} precedence="default" />
      <link rel="stylesheet" href={MAP_FONT_HREF} precedence="default" />

      {/* maplibre-gl.css forces `.maplibregl-map { position: relative }`, so the map lives in an inner box. */}
      <div className="absolute inset-0 z-0">
        <div ref={setContainer} className="h-full w-full" />
      </div>

      {/* Map-anchored overlays (maplibregl.Marker — positioned by MapLibre every frame) */}
      {host.ready && (
        <>
          {showLabels &&
            visZones.map((z) => {
              const c = polygonCenter(z.points);
              return (
                <MapMarker key={`zl-${z.id}`} host={host} lngLat={[c.x, c.y]} z={2}>
                  <ZoneLabel zone={z} view={IDENTITY_VIEW} center={{ x: 0, y: 0 }} />
                </MapMarker>
              );
            })}

          {visLabels.map((t) => (
            <MapMarker key={t.id} host={host} lngLat={[t.x, t.y]} rotation={t.rotation || 0} alignMap z={sel?.id === t.id ? 7 : 4}>
              <TextBox
                t={{ ...t, x: 0, y: 0, rotation: 0 }}
                view={IDENTITY_VIEW}
                unit={TEXT_UNIT}
                selected={sel?.kind === "label" && sel.id === t.id}
                editing={editingText === t.id}
                interactive={canEdit && interactiveEls}
                onPointerDown={(e) => onTextDown(e, t)}
                onDoubleClick={() => canEdit && (select({ kind: "label", id: t.id }), setEditingText(t.id))}
                onContextMenu={elementMenu("label", t.id)}
                onCommit={(text) => commitText(t, text)}
                onResize={(e) => onTextResize(e, t)}
                onRotate={(e) => onTextRotate(e, t)}
              />
            </MapMarker>
          ))}

          {visPins.map((p) => {
            const linked = p.cardId ? ws.docById.get(p.cardId) : null;
            const clickable = canEdit ? interactiveEls : !!(p.cardId || p.childMapId);
            const isSel = sel?.kind === "pin" && sel.id === p.id;
            return (
              <MapMarker key={p.id} host={host} lngLat={[p.x, p.y]} z={isSel ? 6 : 3}>
                <PinMarker
                  pin={{ ...p, x: 0, y: 0 }}
                  view={IDENTITY_VIEW}
                  selected={isSel}
                  interactive={clickable}
                  showLabel={showLabels}
                  cover={linked?.coverUrl ?? null}
                  title={[et.text(p, "label") || tr("map.pinFallback"), linked ? `→ ${linked.title}` : "", canEdit && (p.cardId || p.childMapId) ? tr("map.pin.openHint") : ""].filter(Boolean).join(" ")}
                  onPointerDown={(e) => onPinDown(e, p)}
                  onDoubleClick={() => canEdit && openPin(p, false)}
                  onContextMenu={elementMenu("pin", p.id)}
                  onOpenMap={(e) => openChildMap(p, e.metaKey || e.ctrlKey)}
                />
              </MapMarker>
            );
          })}

          {showHandles &&
            selPoly!.points.map(([x, y], i) => {
              const kind = sel!.kind as PolyKind;
              const n = selPoly!.points.length;
              const [nx, ny] = selPoly!.points[(i + 1) % n];
              const hasNext = kind === "zone" || i < n - 1;
              const a = P(x, y),
                b = P(nx, ny);
              const long = hasNext && Math.hypot(b.x - a.x, b.y - a.y) > 30;
              return (
                <Fragment key={`${selPoly!.id}-${i}`}>
                  {long && !addPoint && (
                    <MapMarker host={host} lngLat={[(x + nx) / 2, (y + ny) / 2]} z={8}>
                      <div
                        onPointerDown={(e) => onMidpointDown(e, kind, selPoly!, i)}
                        aria-label={tr("map.handle.addPoint")}
                        className="absolute top-0 left-0 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 cursor-copy rounded-full border border-white/70 bg-accent/40 hover:bg-accent"
                      />
                    </MapMarker>
                  )}
                  <MapMarker host={host} lngLat={[x, y]} z={9}>
                    <div
                      onPointerDown={(e) => onVertexDown(e, kind, selPoly!, i)}
                      aria-label={tr("map.handle.vertexWorld")}
                      className={cn("absolute top-0 left-0 h-3 w-3 -translate-x-1/2 -translate-y-1/2 cursor-move rounded-full border-2 border-white shadow", sel?.vertex === i ? "bg-accent" : "bg-neutral-900")}
                    />
                  </MapMarker>
                </Fragment>
              );
            })}

          {snapMark && (
            <MapMarker host={host} lngLat={[snapMark.x, snapMark.y]} z={10}>
              <div className="pointer-events-none absolute top-0 left-0 h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-amber-300" />
            </MapMarker>
          )}

          {cursors.map((c) => (
            <MapMarker key={c.clientId} host={host} lngLat={[c.cursor.x, c.cursor.y]} z={12}>
              <div className="pointer-events-none absolute top-0 left-0">
                <svg width="16" height="16" viewBox="0 0 16 16" className="drop-shadow">
                  <path d="M1 1L6 15L8.2 8.2L15 6Z" fill={c.user?.color ?? "#c4b5fd"} stroke="#0b0a10" strokeWidth="1.2" strokeLinejoin="round" />
                </svg>
                <span className="absolute top-3.5 left-3 rounded px-1.5 py-px text-[10px] font-semibold whitespace-nowrap text-neutral-900" style={{ background: c.user?.color ?? "#c4b5fd" }}>
                  {c.user?.name}
                </span>
              </div>
            </MapMarker>
          ))}
        </>
      )}

      {!host.ready && (
        <div className="pointer-events-none absolute inset-0 z-20 grid place-items-center text-sm text-muted">
          <Icon name="loader-circle" className="animate-spin" />
        </div>
      )}

      {/* Top-left: breadcrumbs + place search */}
      {!embedded && (
        <div className="absolute top-3 left-3 z-20 flex max-w-[calc(100%-24px)] flex-col items-start gap-2">
          {trail.length > 0 && (
            <nav className="panel-raised flex max-w-full items-center gap-1 overflow-hidden rounded-xl px-2 py-1 text-xs shadow-xl">
              <Icon name="map" size={12} className="shrink-0 text-accent" />
              {trail.map((id) => (
                <span key={id} className="flex min-w-0 items-center gap-1">
                  <button type="button" onClick={() => navigate(ws.docHref(id))} className="truncate rounded px-1 text-fg/70 hover:bg-white/10 hover:text-fg">
                    {ws.docById.get(id)?.title || tr("map.mapFallback")}
                  </button>
                  <Icon name="chevron-right" size={12} className="shrink-0 text-muted" />
                </span>
              ))}
              <span className="truncate px-1 font-medium">{title || tr("map.mapFallback")}</span>
            </nav>
          )}
          <PlaceSearch autoFocus={canEdit && !home} onGo={goPlace} onPin={canEdit ? (r) => setTimeout(() => addPin({ x: r.center[0], y: r.center[1] }, { label: r.name }), 50) : undefined} />
        </div>
      )}

      {hint && canEdit && (
        <div className="panel-raised pointer-events-none absolute top-14 left-1/2 z-20 max-w-[calc(100%-24px)] -translate-x-1/2 truncate rounded-full px-3 py-1 text-[11.5px] text-fg/85 shadow-xl">{hint}</div>
      )}

      {dropping && (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-accent/60 bg-accent/5 text-sm text-fg/85">{tr("map.drop")}</div>
      )}

      {/* Floating toolbar for the selection */}
      {toolbarStyle && selected && sel && (
        <div
          ref={toolbarRef}
          className="panel-raised absolute z-30 flex w-max max-w-[calc(100%-16px)] flex-wrap items-center justify-center gap-0.5 rounded-xl p-1 shadow-2xl"
          style={toolbarStyle}
          onPointerDown={(e) => e.stopPropagation()}
        >
          {sel.kind === "zone" && (
            <ZoneToolbar
              key={selected.id}
              zone={selected as MapZone}
              selfId={doc.id}
              autoFocusName={fresh === selected.id}
              onChange={(patch) => zones.update(selected.id, patch)}
              onDelete={() => removeEl(sel)}
              layersOrder={layersOrderFor("zone", selected)}
              addPoint={addPoint}
              onAddPoint={() => setAddPoint((a) => !a)}
              onOpen={openDoc}
            />
          )}
          {sel.kind === "path" && (
            <PathToolbar
              key={selected.id}
              path={selected as MapPath}
              selfId={doc.id}
              autoFocusName={fresh === selected.id}
              onChange={(patch) => paths.update(selected.id, patch)}
              onDelete={() => removeEl(sel)}
              layersOrder={layersOrderFor("path", selected)}
              addPoint={addPoint}
              onAddPoint={() => setAddPoint((a) => !a)}
              onOpen={openDoc}
            />
          )}
          {sel.kind === "pin" && (
            <PinToolbar
              key={selected.id}
              pin={selected as MapPin}
              selfId={doc.id}
              autoFocusName={fresh === selected.id}
              onChange={(patch) => pins.update(selected.id, patch)}
              onDelete={() => removeEl(sel)}
              layersOrder={layersOrderFor("pin", selected)}
              onOpen={openDoc}
              onCreateCard={() => createCardForPin(selected as MapPin)}
              onCreateMap={() => createChildMap(selected as MapPin)}
              onOpenMap={(split) => openChildMap(selected as MapPin, split)}
            />
          )}
          {sel.kind === "label" && (
            <TextToolbar
              key={selected.id}
              label={selected as MapText}
              onChange={(patch) => labels.update(selected.id, patch)}
              onDelete={() => removeEl(sel)}
              layersOrder={layersOrderFor("label", selected)}
              onEdit={() => setEditingText(selected.id)}
            />
          )}
        </div>
      )}

      {/* Style panel */}
      {panel && !embedded && (
        <StylePanel
          recipe={recipe}
          onChange={(r) => setStyleRaw(r)}
          onClose={() => setPanel(false)}
          map={map}
          labelsMap={host.labels}
          home={home}
          onSaveHome={saveHome}
          onGoHome={goHome}
          locked={!!bounds}
          onLock={lockBounds}
          canEdit={canEdit}
        />
      )}

      {/* Bottom toolbar */}
      {!embedded && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-wrap items-end justify-center gap-2 px-3">
          <div className="panel-raised pointer-events-auto flex items-center gap-0.5 rounded-2xl p-1 shadow-2xl">
            <BarButton icon="mouse-pointer-2" label={tr("map.tool.select")} shortcut="V" active={tool === "select"} onClick={() => startTool("select")} />
            {canEdit && (
              <>
                <BarButton icon="pentagon" label={tr("map.tool.zones")} shortcut="Z" active={tool === "zone"} onClick={() => startTool("zone")} />
                <BarButton icon="route" label={tr("map.tool.routes")} shortcut="L" active={tool === "path"} onClick={() => startTool("path")} />
                <BarButton icon="type" label={tr("map.tool.text")} shortcut="T" active={tool === "text"} onClick={() => startTool("text")} />
                <BarButton icon="map-pin" label={tr("map.tool.pins")} shortcut="P" active={tool === "pin"} onClick={() => startTool("pin")} />
                <BarDivider />
                <ThemeGallery recipe={recipe} onPick={(r) => setStyleRaw(r)} host={host} theme={theme} />
                <BarButton icon="sliders-horizontal" label={tr("map.world.styleDetails")} active={panel} onClick={() => setPanel(!panel)} />
              </>
            )}
            {!canEdit && <BarButton icon="sliders-horizontal" label={tr("map.world.camera")} active={panel} onClick={() => setPanel(!panel)} />}
            {toggle3dButton()}
            <LayersPopover
              layers={layers}
              counts={layerCounts}
              activeId={activeLayerId}
              onActive={setActiveLayer}
              readOnly={!canEdit}
              overrides={overrides}
              onOverride={(id, v) => setOverrides((o) => ({ ...o, [id]: v }))}
              onDelete={deleteLayer}
            />
            <BarButton icon={showLabels ? "captions" : "captions-off"} label={showLabels ? tr("map.labels.hide") : tr("map.labels.show")} active={!showLabels} onClick={() => setShowLabels(!showLabels)} />
          </div>
          <div className="panel-raised pointer-events-auto flex items-center gap-0.5 rounded-2xl p-1 shadow-2xl">
            {canEdit && (
              <>
                <BarButton icon="undo-2" label={tr("common.undo")} shortcut="⌘Z" disabled={!undo.canUndo} onClick={undo.undo} />
                <BarButton icon="redo-2" label={tr("common.redo")} shortcut="⇧⌘Z" disabled={!undo.canRedo} onClick={undo.redo} />
                <BarDivider />
              </>
            )}
            <BarButton icon="zoom-in" label={tr("map.zoomIn")} onClick={() => map?.zoomIn()} />
            <BarButton icon="zoom-out" label={tr("map.zoomOut")} onClick={() => map?.zoomOut()} />
            <BarButton icon="compass" label={tr("map.world.resetNorth")} onClick={() => map?.easeTo({ bearing: 0, ...(is3d ? {} : { pitch: 0 }) })} />
            <BarButton icon="house" label={home ? tr("map.world.homeView") : tr("map.world.noHome")} disabled={!home} onClick={goHome} />
            {canEdit && <BarButton icon="bookmark-plus" label={tr("map.world.saveHome")} onClick={saveHome} />}
          </div>
        </div>
      )}

      {/* Compact controls for card blocks */}
      {embedded && (
        <div className="panel-raised absolute right-2 bottom-8 z-20 flex flex-col gap-0.5 rounded-xl p-0.5 shadow-xl">
          <BarButton icon="plus" label={tr("map.zoomIn")} tipSide="left" onClick={() => map?.zoomIn()} />
          <BarButton icon="minus" label={tr("map.zoomOut")} tipSide="left" onClick={() => map?.zoomOut()} />
          {toggle3dButton("left")}
          <BarButton icon="house" label={tr("map.world.homeView")} tipSide="left" disabled={!home} onClick={goHome} />
          <BarButton icon="arrow-up-right" label={tr("map.openMap")} tipSide="left" onClick={(e) => openDoc(doc.id, e.metaKey || e.ctrlKey)} />
        </div>
      )}

      {/* Context menu (MapLibre owns right-drag rotation, so this is a positioned dropdown) */}
      {canEdit && (
        <DropdownMenu open={!!ctx} onOpenChange={(o) => !o && setCtx(null)} modal={false}>
          <DropdownTrigger asChild>
            <div className="pointer-events-none absolute h-px w-px" style={{ left: ctx?.x ?? 0, top: ctx?.y ?? 0 }} />
          </DropdownTrigger>
          <DropdownContent align="start" side="bottom" sideOffset={2} className="w-56" onCloseAutoFocus={(e) => e.preventDefault()}>
            {ctx?.target && ctxEl && (
              <>
                {ctxLink && (
                  <DropdownItem icon="arrow-up-right" onSelect={() => (ctx.target!.kind === "pin" ? openPin(ctxEl as MapPin, false) : openDoc(ctxLink, false))}>
                    {tr("map.ctx.openLinked")}
                  </DropdownItem>
                )}
                {ctxLink && (
                  <DropdownItem icon="columns-2" onSelect={() => openDoc(ctx.target!.kind === "pin" ? ((ctxEl as MapPin).cardId ?? ctxLink) : ctxLink, true)}>
                    {tr("map.ctx.openBeside")}
                  </DropdownItem>
                )}
                <DropdownItem icon="chevrons-up" onSelect={() => order(ctx.target!.kind, ctx.target!.id, "front")}>
                  {tr("map.order.front")}
                </DropdownItem>
                <DropdownItem icon="chevrons-down" onSelect={() => order(ctx.target!.kind, ctx.target!.id, "back")}>
                  {tr("map.order.back")}
                </DropdownItem>
                <DropdownItem icon="trash" danger shortcut="Del" onSelect={() => removeEl(ctx.target!)}>
                  {tr("common.delete")}
                </DropdownItem>
                <DropdownSeparator />
              </>
            )}
            <DropdownSub>
              <DropdownSubTrigger icon="file-plus">{tr("map.ctx.newCardHere")}</DropdownSubTrigger>
              <DropdownSubContent className="w-52">
                {rootTypes.map((t) => (
                  <DropdownItem key={t.id} icon={t.icon} onSelect={() => ctx && newCardAt({ ...ctx.at }, t.id)}>
                    {t.name}
                  </DropdownItem>
                ))}
                {rootTypes.length > 0 && <DropdownSeparator />}
                <DropdownItem icon="search" onSelect={() => ctx && newCardAt({ ...ctx.at })}>
                  {tr("map.ctx.chooseType")}
                </DropdownItem>
              </DropdownSubContent>
            </DropdownSub>
            <DropdownItem icon="map-pin" onSelect={() => ctx && addPin({ ...ctx.at })}>
              {tr("map.ctx.addPin")}
            </DropdownItem>
            <DropdownItem
              icon="pentagon"
              onSelect={() => {
                if (!ctx) return;
                select(null);
                setTool("zone");
                setDraft([[r6(ctx.at.x), r6(ctx.at.y)]]);
              }}
            >
              {tr("map.ctx.drawZone")}
            </DropdownItem>
            <DropdownItem
              icon="route"
              onSelect={() => {
                if (!ctx) return;
                select(null);
                setTool("path");
                setDraft([[r6(ctx.at.x), r6(ctx.at.y)]]);
              }}
            >
              {tr("map.ctx.drawRoute")}
            </DropdownItem>
            <DropdownItem icon="type" onSelect={() => ctx && addText({ ...ctx.at })}>
              {tr("map.ctx.addText")}
            </DropdownItem>
            <DropdownSeparator />
            <DropdownItem icon={is3d ? "square" : "box"} shortcut="3" onSelect={toggle3d}>
              {tr(is3d ? "map.ctx.switch2d" : "map.ctx.switch3d")}
            </DropdownItem>
            <DropdownItem icon="sliders-horizontal" onSelect={() => setPanel(true)}>
              {tr("map.ctx.styleDetails")}
            </DropdownItem>
          </DropdownContent>
        </DropdownMenu>
      )}
    </div>
  );
}
