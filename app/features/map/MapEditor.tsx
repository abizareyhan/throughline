// Map editor: Leaflet CRS.Simple background + React-rendered zones / pins / text,
// live-collaborative through Yjs. See app/features/map/types.ts for the stored data model.
//
// The same editor hosts indoor floor plans (data.base = "indoor": a grid "paper" instead of an
// image; rooms are zones; plus floors / walls / fixtures). Real-world maps (data.base = "world")
// are dispatched to the lazily loaded MapLibre editor in ./world/WorldMapEditor.
import { nanoid } from "nanoid";
import { Suspense, lazy, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import type * as Y from "yjs";
import { usePresence, useYCollection, useYMapValue, useYUndo } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import {
  ContextContent,
  ContextItem,
  ContextMenu,
  ContextSeparator,
  ContextSub,
  ContextSubContent,
  ContextSubTrigger,
  ContextTrigger,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { usePanels } from "~/workspace/panels";
import { useTypePicker } from "~/workspace/TypePicker";
import { BaseChooser, type ChooserTab } from "./BaseChooser";
import { BarButton, BarDivider, LayersOrderPopover, type OrderOp } from "./controls";
import { beginDrag, PinMarker, TextBox, ZoneLabel, useMapText } from "./elements";
import { bbox, closestOnSegment, coincidentVertices, nearestEdge, pointInPolygon, round1, snapPoint, type Pt, type SnapResult } from "./geometry";
import { roomLabelStyle, roomOpacity, WALL, type IndoorPlanData } from "./indoor/builder";
import { fixtureDef } from "./indoor/fixtures";
import { FixtureToolbar, FloorTabs, PlanSettingsPopover, StampPalette, WallToolbar, fixtureLabel } from "./indoor/IndoorUI";
import { FixturesLayer, PlanBase, WallsLayer, isOpening } from "./indoor/PlanLayer";
import { IsoPlan } from "./indoor/IsoPlan";
import { LayersPopover } from "./LayersPanel";
import { measureImage, TemplatePicker } from "./TemplatePicker";
import { PinToolbar, TextToolbar, ZoneToolbar } from "./toolbars";
import { pushTrail, useMapTrail } from "./trail";
import {
  DEFAULT_LABEL_STYLE,
  DEFAULT_PIN_COLOR,
  DEFAULT_PIN_ICON,
  DEFAULT_PLAN,
  DEFAULT_TEXT_COLOR,
  DEFAULT_ZONE_COLOR,
  DOC_MIME,
  MAP_FONT_HREF,
  byZ,
  isShown,
  layerIdsOf,
  onFloor,
  pinSize,
  planTheme,
  textPx,
  type ElementKind,
  type MapBackground,
  type MapBaseKind,
  type MapElement,
  type MapFixture,
  type MapFloor,
  type MapLayer,
  type MapPin,
  type MapText,
  type MapWall,
  type MapZone,
  type PlanSettings,
  type Selection,
  type Tool,
  type XY,
} from "./types";
import { useLeafletMap } from "./useLeafletMap";
import { DEFAULT_PRESET, presetRecipe, type StyleRecipe } from "./world/style";

const SNAP_PX = 10;
const CLOSE_PX = 12;
/** Plan units per metre (grid 20 ≈ half a metre). */
const UNITS_PER_M = 40;

const MAP_CSS = `
.tl-map-root .leaflet-container{background:transparent;outline:none;font-family:inherit}
.tl-map-root:is([data-tool="zone"],[data-tool="pin"],[data-tool="text"],[data-tool="room"],[data-tool="wall"],[data-tool="door"],[data-tool="window"],[data-tool="stamp"],[data-addpoint="1"]) .leaflet-container{cursor:crosshair}
.tl-annot-layer .tl-counter{transform:scale(var(--tl-zs,1))}
.tl-annot-layer.tl-zooming .tl-counter{transition:transform .25s cubic-bezier(0,0,.25,1)}
.tl-map-root .tl-map-bg{box-shadow:0 24px 70px rgba(0,0,0,.5)}
.tl-map-root .tl-cursor{transition:transform 90ms linear}
`;

type AnyCol = {
  items: any[];
  byId: Record<string, any>;
  set: (item: any) => void;
  update: (id: string, patch: any) => void;
  remove: (id: string) => void;
  transact: (fn: () => void) => void;
  ymap: Y.Map<any> | null;
};

type PolyKind = "zone" | "wall";
interface VRef {
  kind: PolyKind;
  id: string;
  index: number;
}

// ─── Dispatcher ─────────────────────────────────────────────────────────────

const WorldMapEditor = lazy(() => import("./world/WorldMapEditor"));

export default function MapEditor(props: DocEditorProps) {
  const [base] = useYMapValue<MapBaseKind | null>(props.collab.data, "base", null);
  if (base === "world")
    return (
      <Suspense
        fallback={
          <div className="grid h-full place-items-center text-sm text-muted">
            <Icon name="loader-circle" className="animate-spin" />
          </div>
        }
      >
        <WorldMapEditor {...props} />
      </Suspense>
    );
  return <ImageMapEditor {...props} base={base === "indoor" || base === "image" ? base : null} />;
}

// ─── Image / indoor editor ──────────────────────────────────────────────────

function ImageMapEditor({ doc, collab, embedded, readOnly, base }: DocEditorProps & { base: "image" | "indoor" | null }) {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const panels = usePanels();
  const typePicker = useTypePicker();
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const canEdit = !readOnly && !embedded;
  const indoor = base === "indoor";
  const tr = useT();
  // Element text follows the content language (EN · ID switch); structure (points, colours…) is shared.
  const et = useMapText();
  const fixtureText = (f: MapFixture) => et.text(f, "label");
  const locEls = <T extends object>(list: T[], field: string): T[] => (et.translating ? list.map((x) => ({ ...x, [field]: et.text(x, field) })) : list);

  const [bg, setBg] = useYMapValue<MapBackground | null>(collab.data, "background", null);
  const [planRaw, setPlanRaw] = useYMapValue<Partial<PlanSettings> | null>(collab.data, "plan", null);
  const plan: PlanSettings = useMemo(() => ({ ...DEFAULT_PLAN, ...(planRaw ?? {}) }), [planRaw]);
  const palette = planTheme(plan.theme);
  const [title] = useYMapValue<string>(collab.meta, "title", doc.title);
  const layers = useYCollection<MapLayer>(collab, "layers");
  const pins = useYCollection<MapPin>(collab, "pins");
  const zones = useYCollection<MapZone>(collab, "zones");
  const labels = useYCollection<MapText>(collab, "labels");
  const floors = useYCollection<MapFloor>(collab, "floors");
  const walls = useYCollection<MapWall>(collab, "walls");
  const fixtures = useYCollection<MapFixture>(collab, "fixtures");
  const undo = useYUndo(collab, indoor ? ["layers", "pins", "zones", "labels", "floors", "walls", "fixtures"] : ["layers", "pins", "zones", "labels"]);
  const presence = usePresence(collab);

  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const [tool, setTool] = useState<Tool>("select");
  const [sel, setSel] = useState<Selection | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [draft, setDraft] = useState<XY[] | null>(null);
  const [hover, setHover] = useState<SnapResult | null>(null);
  const [snapMark, setSnapMark] = useState<SnapResult | null>(null);
  const [addPoint, setAddPoint] = useState(false);
  const [editingText, setEditingText] = useState<string | null>(null);
  const [showLabels, setShowLabels] = useLocalState("tl:map:labels", true);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [activeLayer, setActiveLayer] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [chooser, setChooser] = useState<ChooserTab | null>(null);
  const [dropping, setDropping] = useState(false);
  const [ctxTarget, setCtxTarget] = useState<Selection | null>(null);
  const [tbW, setTbW] = useState(320);
  const ctxPoint = useRef<Pt>({ x: 0, y: 0 });
  // Indoor
  const [floorPick, setFloorPick] = useState<string | null>(null);
  const [stampKind, setStampKind] = useState<string | null>(null);
  const [roomDraft, setRoomDraft] = useState<{ a: Pt; b: Pt } | null>(null);
  const [autoWalls, setAutoWalls] = useLocalState("tl:plan:autowalls", true);
  const [wallThickness, setWallThickness] = useLocalState("tl:plan:wall", WALL);
  /** Indoor: tilted 3D view with extruded walls (local, read-only). */
  const [iso, setIso] = useState(false);
  const suppressClick = useRef(0);

  const sortedFloors = useMemo(() => [...floors.items].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)), [floors.items]);
  const firstFloorId = sortedFloors[0]?.id ?? null;
  const floorId = indoor ? (floorPick && floors.byId[floorPick] ? floorPick : firstFloorId) : null;
  const floor = floorId ? (floors.byId[floorId] ?? null) : null;
  const here = (el: { floorId?: string | null }) => !indoor || onFloor(el, floorId, firstFloorId);

  // Indoor plans have no image: Leaflet pans/zooms over a virtual "paper" of the plan's size.
  const bgEff = useMemo<MapBackground | null>(() => (indoor ? { url: "", width: plan.width, height: plan.height } : bg), [indoor, plan.width, plan.height, bg]);

  const host = useLeafletMap(container, bgEff, {
    scrollZoom: !embedded,
    doubleClickZoom: tool === "select" && !addPoint,
    onClick: (p, ev) => onMapClick(p, ev),
  });
  const { view, lview } = host;
  // Overlay content is portalled into Leaflet's annotation pane → pane coordinates (glued to the map).
  const X = (x: number) => x * lview.s + lview.ox;
  const Yc = (y: number) => y * lview.s + lview.oy;
  // Chrome outside the map (floating toolbar) → container coordinates.
  const CX = (x: number) => x * view.s + view.ox;
  const CY = (y: number) => y * view.s + view.oy;
  const unit = bgEff ? Math.max(bgEff.width, bgEff.height) / 1600 : 1;

  const sortedLayers = useMemo(() => [...layers.items].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)), [layers.items]);
  const activeLayerId = activeLayer && layers.byId[activeLayer] ? activeLayer : (sortedLayers[0]?.id ?? null);
  const floorKey = `${indoor}:${floorId}:${firstFloorId}`;
  const visZones = useMemo(
    () => zones.items.filter((z) => z.points?.length && here(z) && isShown(z, layers.byId, overrides)).sort(byZ),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [zones.items, layers.byId, overrides, floorKey],
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const visPins = useMemo(() => pins.items.filter((p) => here(p) && isShown(p, layers.byId, overrides)).sort(byZ), [pins.items, layers.byId, overrides, floorKey]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const visLabels = useMemo(() => labels.items.filter((l) => here(l) && isShown(l, layers.byId, overrides)).sort(byZ), [labels.items, layers.byId, overrides, floorKey]);
  const visWalls = useMemo(
    () => (indoor ? walls.items.filter((w) => w.points?.length > 1 && here(w) && isShown(w, layers.byId, overrides)).sort(byZ) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [walls.items, layers.byId, overrides, floorKey],
  );
  const visFixtures = useMemo(
    () => (indoor ? fixtures.items.filter((f) => here(f) && isShown(f, layers.byId, overrides)).sort(byZ) : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [fixtures.items, layers.byId, overrides, floorKey],
  );
  const visZonesRef = useRef(visZones);
  visZonesRef.current = visZones;
  const visWallsRef = useRef(visWalls);
  visWallsRef.current = visWalls;
  const layerCounts = useMemo(() => {
    const out: Record<string, number> = {};
    for (const el of [...pins.items, ...zones.items, ...labels.items, ...walls.items, ...fixtures.items]) for (const id of layerIdsOf(el)) out[id] = (out[id] ?? 0) + 1;
    return out;
  }, [pins.items, zones.items, labels.items, walls.items, fixtures.items]);

  const colFor = (k: ElementKind) => (k === "pin" ? pins : k === "zone" ? zones : k === "wall" ? walls : k === "fixture" ? fixtures : labels) as unknown as AnyCol;
  const selected: MapElement | null = sel ? (colFor(sel.kind).byId[sel.id] ?? null) : null;
  const trail = useMapTrail(doc.id, ws.world.id, !embedded).filter((id) => id !== doc.id && ws.docById.has(id));

  // ── keep state consistent with remote edits ──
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
  useEffect(() => {
    setSel(null);
    setDraft(null);
    setRoomDraft(null);
  }, [floorId]);

  // ── the room tool drags a rectangle instead of panning ──
  useEffect(() => {
    const m = host.map;
    if (!m) return;
    if (canEdit && tool === "room") m.dragging.disable();
    else m.dragging.enable();
  }, [host.map, tool, canEdit]);

  // ── toolbar width (for clamping inside the panel) ──
  useLayoutEffect(() => {
    const w = toolbarRef.current?.offsetWidth;
    if (w && Math.abs(w - tbW) > 2) setTbW(w);
  });

  // ── mutations ──
  const maxZ = (items: Array<{ z?: number }>) => items.reduce((m, i) => Math.max(m, i.z ?? 0), 0);
  const newLayerIds = () => (activeLayerId ? [activeLayerId] : []);
  const floorExtra = (): { floorId?: string } => (indoor && floorId ? { floorId } : {});
  const gridSnap = (v: number, step = plan.grid) => Math.round(v / step) * step;

  function select(s: Selection | null) {
    setSel(s);
    setAddPoint(false);
    if (!s || s.kind !== "label") setEditingText(null);
  }

  function addPin(p: Pt, extra: Partial<MapPin> = {}) {
    const pin: MapPin = {
      id: nanoid(10),
      layerIds: newLayerIds(),
      ...floorExtra(),
      x: round1(p.x),
      y: round1(p.y),
      label: "",
      icon: DEFAULT_PIN_ICON,
      color: DEFAULT_PIN_COLOR,
      size: "md",
      z: maxZ(pins.items) + 1,
      ...extra,
    };
    pins.set(pin);
    select({ kind: "pin", id: pin.id });
    setFresh(pin.id);
    return pin;
  }

  function addText(p: Pt) {
    const t: MapText = {
      id: nanoid(10),
      layerIds: newLayerIds(),
      ...floorExtra(),
      x: round1(p.x),
      y: round1(p.y),
      text: tr("map.newText"),
      font: "Fraunces",
      size: "md",
      color: indoor ? palette.text : DEFAULT_TEXT_COLOR,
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
    if (points.length < 3) return void toast.message(tr(indoor ? "map.toast.roomMin" : "map.toast.zoneMin"));
    if (indoor) return void addRoom(points);
    const z: MapZone = {
      id: nanoid(10),
      layerIds: newLayerIds(),
      points,
      label: "",
      color: DEFAULT_ZONE_COLOR,
      opacity: 0.25,
      pattern: "none",
      labelStyle: { ...DEFAULT_LABEL_STYLE },
      z: maxZ(zones.items) + 1,
    };
    zones.set(z);
    select({ kind: "zone", id: z.id });
    setFresh(z.id);
  }

  /** Indoor: a room is a zone on the current floor (+ a closed wall around it when enabled). */
  function addRoom(points: XY[]) {
    const n = zones.items.filter(here).length;
    const z: MapZone = {
      id: nanoid(10),
      layerIds: newLayerIds(),
      ...floorExtra(),
      points,
      label: "",
      color: palette.rooms[n % palette.rooms.length],
      opacity: roomOpacity(plan),
      pattern: "none",
      labelStyle: roomLabelStyle(plan),
      z: maxZ(zones.items) + 1,
    };
    collab.ydoc.transact(() => {
      zones.set(z);
      if (autoWalls) walls.set({ id: nanoid(10), layerIds: newLayerIds(), ...floorExtra(), points, closed: true, thickness: wallThickness, z: maxZ(walls.items) + 1 });
    });
    select({ kind: "zone", id: z.id });
    setFresh(z.id);
  }

  function finishWall(points: XY[], closed = false) {
    setDraft(null);
    setHover(null);
    setTool("select");
    const pts = points.filter((p, i) => i === 0 || p[0] !== points[i - 1][0] || p[1] !== points[i - 1][1]);
    if (pts.length < 2) return;
    const w: MapWall = { id: nanoid(10), layerIds: newLayerIds(), ...floorExtra(), points: pts, closed: closed && pts.length > 2, thickness: wallThickness, z: maxZ(walls.items) + 1 };
    walls.set(w);
    select({ kind: "wall", id: w.id });
  }

  /** Nearest wall segment (on this floor) within `maxDist` plan units. */
  function nearestWall(p: Pt, maxDist: number) {
    let best: { wall: MapWall; x: number; y: number; angle: number; d: number } | null = null;
    for (const w of visWallsRef.current) {
      const pts = w.points;
      const n = pts.length;
      const segs = w.closed ? n : n - 1;
      for (let i = 0; i < segs; i++) {
        const a = pts[i],
          b = pts[(i + 1) % n];
        const c = closestOnSegment(p, a, b);
        if (c.d <= maxDist && (!best || c.d < best.d)) best = { wall: w, x: c.x, y: c.y, angle: (Math.atan2(b[1] - a[1], b[0] - a[0]) * 180) / Math.PI, d: c.d };
      }
    }
    return best;
  }
  const norm360 = (a: number) => ((Math.round(a) % 360) + 360) % 360;
  /** Keep a door's swing side when it slides along a wall with the same axis. */
  const alongWall = (current: number, wallAngle: number) => {
    const a = norm360(wallAngle);
    const c = norm360(current);
    return c === a || c === norm360(a + 180) ? c : a;
  };

  function addFixture(kind: string, p: Pt, snap = true) {
    const def = fixtureDef(kind);
    let x = p.x,
      y = p.y,
      rotation = 0,
      h = def.h;
    if (def.opening) {
      const hit = nearestWall(p, Math.max(30 / host.viewRef.current.s, 16));
      if (hit) {
        x = hit.x;
        y = hit.y;
        rotation = norm360(hit.angle);
        h = hit.wall.thickness;
      } else toast.message(tr("map.toast.openingTip"));
    } else if (snap) {
      x = gridSnap(x, plan.grid / 2);
      y = gridSnap(y, plan.grid / 2);
    }
    const f: MapFixture = { id: nanoid(10), layerIds: newLayerIds(), ...floorExtra(), kind, x: round1(x), y: round1(y), w: def.w, h, rotation, color: null, label: "", z: maxZ(fixtures.items) + 1 };
    fixtures.set(f);
    select({ kind: "fixture", id: f.id });
    return f;
  }

  function duplicateFixture(f: MapFixture) {
    const copy: MapFixture = { ...f, id: nanoid(10), x: round1(f.x + plan.grid), y: round1(f.y + plan.grid), z: maxZ(fixtures.items) + 1 };
    fixtures.set(copy);
    select({ kind: "fixture", id: copy.id });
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
    const el = colFor(kind).ymap?.get(id) as MapZone | MapWall | undefined;
    if (!el) return;
    const min = kind === "zone" || (el as MapWall).closed ? 3 : 2;
    if (el.points.length <= min)
      return void toast.message(tr(kind === "zone" ? (indoor ? "map.toast.roomVertexMin" : "map.toast.zoneVertexMin") : "map.toast.wallVertexMin"));
    colFor(kind).update(id, { points: el.points.filter((_: XY, i: number) => i !== index) });
    setSel({ kind, id, vertex: null });
  }

  function insertPointNear(zoneId: string, p: Pt) {
    const z = zones.ymap?.get(zoneId);
    if (!z) return;
    const e = nearestEdge(p, z.points);
    const pts = z.points.slice();
    pts.splice(e.index + 1, 0, [round1(e.x), round1(e.y)]);
    zones.update(zoneId, { points: pts });
    setSel({ kind: "zone", id: zoneId, vertex: e.index + 1 });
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
      for (const kind of ["pin", "zone", "label", "wall", "fixture"] as ElementKind[]) {
        const col = colFor(kind);
        for (const el of col.items) if (layerIdsOf(el).includes(id)) patchEl(kind, el.id, { layerIds: layerIdsOf(el).filter((l) => l !== id) }, ["layerId"]);
      }
    });
  }

  function applyBackground(next: MapBackground) {
    const prev = bg;
    collab.ydoc.transact(() => {
      if (prev?.width && prev?.height && (prev.width !== next.width || prev.height !== next.height)) {
        // Keep annotations where they were relative to the image.
        const kx = next.width / prev.width,
          ky = next.height / prev.height;
        for (const p of pins.items) pins.update(p.id, { x: round1(p.x * kx), y: round1(p.y * ky) });
        for (const z of zones.items) zones.update(z.id, { points: z.points.map(([x, y]) => [round1(x * kx), round1(y * ky)] as XY) });
        for (const l of labels.items)
          labels.update(l.id, { x: round1(l.x * kx), y: round1(l.y * ky), ...(l.w ? { w: round1(l.w * kx) } : {}), ...(l.h ? { h: round1(l.h * ky) } : {}) });
      }
      setBg(next);
    });
    setPickerOpen(false);
  }

  // ── base kind / templates ──
  function chooseBase(kind: MapBaseKind) {
    collab.ydoc.transact(() => {
      if (kind === "indoor") {
        if (!collab.data.get("plan")) collab.data.set("plan", { ...DEFAULT_PLAN });
        if (!floors.items.length) floors.set({ id: nanoid(10), name: tr("map.floor.ground"), sort: 0 });
      }
      if (kind === "world" && !collab.data.get("worldStyle")) collab.data.set("worldStyle", presetRecipe(DEFAULT_PRESET));
      collab.data.set("base", kind);
    });
    setChooser(null);
  }

  function applyImageTemplate(next: MapBackground) {
    collab.ydoc.transact(() => {
      collab.data.set("base", "image");
      setBg(next);
    });
    setChooser(null);
  }

  function applyWorldPreset(r: StyleRecipe) {
    collab.ydoc.transact(() => {
      collab.data.set("worldStyle", r);
      collab.data.set("base", "world");
    });
    setChooser(null);
  }

  /** Adds the template's floors (empty floors of this plan are replaced). */
  function applyIndoorTemplate(d: IndoorPlanData) {
    collab.ydoc.transact(() => {
      const used = new Set<string | null>();
      for (const el of [...zones.items, ...walls.items, ...fixtures.items, ...labels.items, ...pins.items]) used.add(el.floorId || firstFloorId);
      for (const f of floors.items) if (!used.has(f.id)) floors.remove(f.id);
      const remaining = floors.items.filter((f) => used.has(f.id));
      const start = remaining.reduce((m, f) => Math.max(m, f.sort + 1), 0);
      if (!indoor || !remaining.length) collab.data.set("plan", d.plan);
      else collab.data.set("plan", { ...plan, width: Math.max(plan.width, d.plan.width), height: Math.max(plan.height, d.plan.height) });
      d.floors.forEach((f, i) => floors.set({ ...f, sort: start + i }));
      for (const z of d.zones) zones.set(z);
      for (const w of d.walls) walls.set(w);
      for (const f of d.fixtures) fixtures.set(f);
      for (const l of d.labels) labels.set(l);
      for (const p of d.pins) pins.set(p);
      collab.data.set("base", "indoor");
    });
    setFloorPick(d.floors[0]?.id ?? null);
    setChooser(null);
    setTimeout(() => host.fit(false), 50);
  }

  // ── floors ──
  function addFloor() {
    const id = nanoid(10);
    floors.set({ id, name: tr("map.floor.numbered", { n: sortedFloors.length + 1 }), sort: (sortedFloors.at(-1)?.sort ?? -1) + 1 });
    setFloorPick(id);
  }
  function moveFloor(id: string, dir: -1 | 1) {
    const ids = sortedFloors.map((f) => f.id);
    const i = ids.indexOf(id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= ids.length) return;
    // Elements without floorId live on the first floor: pin them before the order changes.
    collab.ydoc.transact(() => {
      if (i === 0 || j === 0)
        for (const kind of ["pin", "zone", "label", "wall", "fixture"] as ElementKind[]) {
          const col = colFor(kind);
          for (const el of col.items) if (!el.floorId && firstFloorId) col.update(el.id, { floorId: firstFloorId });
        }
      [ids[i], ids[j]] = [ids[j], ids[i]];
      ids.forEach((fid, k) => floors.byId[fid]?.sort !== k && floors.update(fid, { sort: k }));
    });
  }
  function deleteFloor(id: string) {
    if (sortedFloors.length <= 1) return;
    collab.ydoc.transact(() => {
      for (const kind of ["pin", "zone", "label", "wall", "fixture"] as ElementKind[]) {
        const col = colFor(kind);
        for (const el of col.items) if ((el.floorId || firstFloorId) === id) col.remove(el.id);
      }
      floors.remove(id);
    });
    setFloorPick(null);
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

  async function createCardForFixture(f: MapFixture) {
    const tid = await typePicker.pick(tr("map.pick.newCardForObject"));
    if (!tid) return;
    const type = ws.typeById.get(tid);
    const cardTitle = f.label?.trim() || tr("map.newTypeTitle", { type: type?.name ?? tr("kind.card") });
    try {
      const id = await ws.createDoc("card", { typeId: tid, title: cardTitle, open: false });
      fixtures.update(f.id, { cardId: id, label: cardTitle });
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

  // ── cursor presence ──
  const lastCursor = useRef(0);
  function sendCursor(p: Pt | null) {
    if (embedded) return;
    const now = performance.now();
    if (p && now - lastCursor.current < 50) return;
    lastCursor.current = now;
    presence.setLocal("cursor", p ? { x: round1(p.x), y: round1(p.y), doc: doc.id, ...(indoor ? { floor: floorId } : {}) } : null);
  }
  const cursors = presence.others.filter((s) => s.cursor && s.cursor.doc === doc.id && typeof s.cursor.x === "number" && (!indoor || (s.cursor.floor ?? null) === floorId));

  // ── snapping ──
  /** Indoor: snap to a room / wall corner on this floor, else to the grid. */
  function snapIndoor(p: Pt, skip?: Set<string>): SnapResult {
    const th = SNAP_PX / host.viewRef.current.s;
    let best: SnapResult | null = null;
    let bd = th;
    const consider = (kind: PolyKind, list: Array<MapZone | MapWall>) => {
      for (const el of list)
        el.points.forEach(([x, y], i) => {
          if (skip?.has(`${kind}:${el.id}:${i}`)) return;
          const d = Math.hypot(x - p.x, y - p.y);
          if (d <= bd) {
            bd = d;
            best = { x, y, kind: "vertex" };
          }
        });
    };
    consider("zone", visZonesRef.current);
    consider("wall", visWallsRef.current);
    return best ?? { x: gridSnap(p.x), y: gridSnap(p.y), kind: null };
  }
  const snapAt = (p: Pt, free: boolean): SnapResult => (free ? { ...p, kind: null } : indoor ? snapIndoor(p) : snapPoint(p, visZonesRef.current, SNAP_PX / host.viewRef.current.s));

  // ── map + keyboard handlers ──
  function onMapClick(p: Pt, ev: MouseEvent) {
    rootRef.current?.focus({ preventScroll: true });
    if (!canEdit) return;
    if (Date.now() - suppressClick.current < 350) return;
    if (addPoint && sel?.kind === "zone") return insertPointNear(sel.id, p);
    if (tool === "select") return select(null);
    if (tool === "pin") {
      addPin(p);
      return setTool("select");
    }
    if (tool === "text") {
      addText(p);
      return setTool("select");
    }
    if (tool === "zone") {
      if (draft && draft.length >= 3 && Math.hypot(draft[0][0] - p.x, draft[0][1] - p.y) * host.viewRef.current.s <= CLOSE_PX) return finishZone(draft);
      const s = snapAt(p, ev.shiftKey);
      setDraft((d) => [...(d ?? []), [round1(s.x), round1(s.y)]]);
    }
    if (tool === "wall") {
      const s = snapAt(p, ev.shiftKey);
      const P: XY = [round1(s.x), round1(s.y)];
      const scr = (a: XY) => Math.hypot(a[0] - P[0], a[1] - P[1]) * host.viewRef.current.s;
      if (draft && draft.length >= 3 && scr(draft[0]) <= CLOSE_PX) return finishWall(draft, true);
      if (draft && draft.length >= 2 && scr(draft[draft.length - 1]) <= 4) return finishWall(draft);
      setDraft((d) => [...(d ?? []), P]);
    }
    if (tool === "door" || tool === "window") {
      addFixture(tool, p);
      return setTool("select");
    }
    if (tool === "stamp" && stampKind) addFixture(stampKind, p, !ev.shiftKey);
  }

  function startRoomDrag(e: React.PointerEvent) {
    e.preventDefault();
    const a = snapAt(host.toImage(e.clientX, e.clientY), e.shiftKey);
    setRoomDraft({ a, b: a });
    beginDrag(
      e,
      (ev) => setRoomDraft({ a, b: snapAt(host.toImage(ev.clientX, ev.clientY), ev.shiftKey) }),
      (moved, ev) => {
        setRoomDraft(null);
        suppressClick.current = Date.now();
        if (!moved) return;
        const b = snapAt(host.toImage(ev.clientX, ev.clientY), ev.shiftKey);
        const x0 = round1(Math.min(a.x, b.x)),
          x1 = round1(Math.max(a.x, b.x)),
          y0 = round1(Math.min(a.y, b.y)),
          y1 = round1(Math.max(a.y, b.y));
        if (x1 - x0 < 8 || y1 - y0 < 8) return;
        setTool("select");
        addRoom([
          [x0, y0],
          [x1, y0],
          [x1, y1],
          [x0, y1],
        ]);
      },
    );
  }

  function startTool(t: Tool) {
    if (t !== "select") setIso(false);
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
    if (mod && k === "d" && canEdit && sel?.kind === "fixture" && selected) {
      e.preventDefault();
      duplicateFixture(selected as MapFixture);
      return;
    }
    if (mod || e.altKey) return;
    if (k === "escape") {
      if (draft) setDraft(null), setHover(null);
      else if (addPoint) setAddPoint(false);
      else if (sel) select(null);
      else setTool("select");
      return;
    }
    if (indoor && k === "3") return void setIso((v) => !v);
    if (!canEdit) return;
    if (k === "v") startTool("select");
    else if (k === "z") startTool("zone");
    else if (k === "t") startTool("text");
    else if (k === "p") startTool("pin");
    else if (indoor && k === "r") startTool("room");
    else if (indoor && k === "w") startTool("wall");
    else if (indoor && k === "d") startTool("door");
    else if (indoor && k === "o") startTool("window");
    else if (indoor && k === "s") {
      if (!stampKind) setStampKind("table");
      startTool("stamp");
    } else if (k === "enter" && draft) tool === "wall" ? finishWall(draft) : finishZone(draft);
    else if (k === "enter" && sel?.kind === "label") setEditingText(sel.id);
    else if (k === "delete" || k === "backspace") {
      e.preventDefault();
      if (draft) setDraft((d) => (d && d.length > 1 ? d.slice(0, -1) : null));
      else if ((sel?.kind === "zone" || sel?.kind === "wall") && e.shiftKey && sel.vertex != null) removeVertex(sel.kind, sel.id, sel.vertex);
      else if (sel) removeEl(sel);
    }
  }

  // ── element pointer handlers ──
  const panDrag = (e: React.PointerEvent, onClick: () => void) =>
    beginDrag(
      e,
      (_ev, dx, dy) => host.panBy(-dx, -dy),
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
    const start = host.toImage(e.clientX, e.clientY);
    const ox = pin.x - start.x,
      oy = pin.y - start.y;
    beginDrag(
      e,
      (ev) => {
        const p = host.toImage(ev.clientX, ev.clientY);
        pins.update(pin.id, { x: round1(p.x + ox), y: round1(p.y + oy) });
      },
      (moved) => {
        if (!moved && wasSelected && (pin.cardId || pin.childMapId)) openPin(pin, false);
      },
    );
  }

  /** Indoor: walls that trace this room's outline and fixtures inside / on it move with the room. */
  function attachedTo(zone: MapZone) {
    const key = (x: number, y: number) => `${Math.round(x)}:${Math.round(y)}`;
    const corners = new Set(zone.points.map(([x, y]) => key(x, y)));
    const ws_ = walls.items.filter((w) => here(w) && w.points.length > 1 && w.points.every(([x, y]) => corners.has(key(x, y))));
    const onEdge = (p: Pt) => zone.points.some((a, i) => closestOnSegment(p, a, zone.points[(i + 1) % zone.points.length]).d <= 6);
    const fs = fixtures.items.filter((f) => here(f) && (pointInPolygon({ x: f.x, y: f.y }, zone.points) || onEdge({ x: f.x, y: f.y })));
    return { walls: ws_, fixtures: fs };
  }

  function onZoneDown(e: React.PointerEvent, zone: MapZone) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    rootRef.current?.focus({ preventScroll: true });
    const split = e.metaKey || e.ctrlKey;
    if (!canEdit) return panDrag(e, () => zone.cardId && openDoc(zone.cardId, split));
    const isSel = sel?.kind === "zone" && sel.id === zone.id;
    if (addPoint && isSel) return insertPointNear(zone.id, host.toImage(e.clientX, e.clientY));
    if (!isSel) return panDrag(e, () => (split && zone.cardId ? openDoc(zone.cardId, true) : select({ kind: "zone", id: zone.id })));
    const start = host.toImage(e.clientX, e.clientY);
    const orig = zone.points;
    const att = indoor && !e.altKey ? attachedTo(zone) : null;
    beginDrag(
      e,
      (ev) => {
        const p = host.toImage(ev.clientX, ev.clientY);
        let dx = p.x - start.x,
          dy = p.y - start.y;
        if (indoor && !ev.shiftKey) (dx = gridSnap(dx)), (dy = gridSnap(dy));
        if (!att) return zones.update(zone.id, { points: orig.map(([x, y]) => [round1(x + dx), round1(y + dy)] as XY) });
        collab.ydoc.transact(() => {
          zones.update(zone.id, { points: orig.map(([x, y]) => [round1(x + dx), round1(y + dy)] as XY) });
          for (const w of att.walls) walls.update(w.id, { points: w.points.map(([x, y]) => [round1(x + dx), round1(y + dy)] as XY) });
          for (const f of att.fixtures) fixtures.update(f.id, { x: round1(f.x + dx), y: round1(f.y + dy) });
        });
      },
      (moved) => !moved && setSel({ kind: "zone", id: zone.id, vertex: null }),
    );
  }

  function onWallDown(e: React.PointerEvent, wall: MapWall) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    rootRef.current?.focus({ preventScroll: true });
    if (!canEdit) return panDrag(e, () => {});
    const isSel = sel?.kind === "wall" && sel.id === wall.id;
    if (!isSel) return panDrag(e, () => select({ kind: "wall", id: wall.id }));
    const start = host.toImage(e.clientX, e.clientY);
    const orig = wall.points;
    beginDrag(
      e,
      (ev) => {
        const p = host.toImage(ev.clientX, ev.clientY);
        let dx = p.x - start.x,
          dy = p.y - start.y;
        if (!ev.shiftKey) (dx = gridSnap(dx)), (dy = gridSnap(dy));
        walls.update(wall.id, { points: orig.map(([x, y]) => [round1(x + dx), round1(y + dy)] as XY) });
      },
      (moved) => !moved && setSel({ kind: "wall", id: wall.id, vertex: null }),
    );
  }

  function onFixtureDown(e: React.PointerEvent, f: MapFixture) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    rootRef.current?.focus({ preventScroll: true });
    const split = e.metaKey || e.ctrlKey;
    if (!canEdit) return panDrag(e, () => f.cardId && openDoc(f.cardId, split));
    if (split && f.cardId) return openDoc(f.cardId, true);
    const wasSelected = sel?.kind === "fixture" && sel.id === f.id;
    select({ kind: "fixture", id: f.id });
    const start = host.toImage(e.clientX, e.clientY);
    const ox = f.x - start.x,
      oy = f.y - start.y;
    const def = fixtureDef(f.kind);
    beginDrag(
      e,
      (ev) => {
        const p = host.toImage(ev.clientX, ev.clientY);
        let x = p.x + ox,
          y = p.y + oy;
        let patch: Partial<MapFixture> = {};
        if (def.opening && !ev.shiftKey) {
          const hit = nearestWall({ x, y }, Math.max(30 / host.viewRef.current.s, 16));
          if (hit) {
            x = hit.x;
            y = hit.y;
            patch = { rotation: alongWall(f.rotation || 0, hit.angle), h: hit.wall.thickness };
          }
        } else if (!ev.shiftKey) {
          x = gridSnap(x, plan.grid / 2);
          y = gridSnap(y, plan.grid / 2);
        }
        fixtures.update(f.id, { x: round1(x), y: round1(y), ...patch });
      },
      (moved) => {
        if (!moved && wasSelected && f.cardId) openDoc(f.cardId, false);
      },
    );
  }

  function onFixtureRotate(e: React.PointerEvent, f: MapFixture) {
    e.stopPropagation();
    e.preventDefault();
    beginDrag(e, (ev) => {
      const p = host.toImage(ev.clientX, ev.clientY);
      let a = (Math.atan2(p.y - f.y, p.x - f.x) * 180) / Math.PI + 90;
      if (!ev.shiftKey) a = Math.round(a / 15) * 15;
      fixtures.update(f.id, { rotation: norm360(a) });
    });
  }

  function onFixtureResize(e: React.PointerEvent, f: MapFixture) {
    e.stopPropagation();
    e.preventDefault();
    const rot = ((f.rotation || 0) * Math.PI) / 180;
    const opening = !!fixtureDef(f.kind).opening;
    beginDrag(e, (ev) => {
      const p = host.toImage(ev.clientX, ev.clientY);
      const dx = p.x - f.x,
        dy = p.y - f.y;
      const lx = dx * Math.cos(-rot) - dy * Math.sin(-rot);
      const ly = dx * Math.sin(-rot) + dy * Math.cos(-rot);
      const snapTo = ev.shiftKey ? 1 : 2;
      const w = Math.max(4, Math.round((Math.abs(lx) * 2) / snapTo) * snapTo);
      const h = Math.max(2, Math.round((Math.abs(ly) * 2) / snapTo) * snapTo);
      fixtures.update(f.id, opening ? { w } : { w, h });
    });
  }

  function dragVertex(e: React.PointerEvent, target: VRef, linked: VRef[]) {
    const linkedSet = new Set(linked.map((l) => `${l.kind}:${l.id}:${l.index}`));
    const skip = new Set([...linkedSet, `${target.kind}:${target.id}:${target.index}`]);
    beginDrag(
      e,
      (ev) => {
        const raw = host.toImage(ev.clientX, ev.clientY);
        const s: SnapResult = ev.shiftKey
          ? { ...raw, kind: null }
          : indoor
            ? snapIndoor(raw, skip)
            : snapPoint(raw, visZonesRef.current, SNAP_PX / host.viewRef.current.s, { skipZone: target.id, skipVertex: (zid, i) => linkedSet.has(`zone:${zid}:${i}`) });
        setSnapMark(s.kind ? s : null);
        const P: XY = [round1(s.x), round1(s.y)];
        collab.ydoc.transact(() => {
          for (const t of [target, ...linked]) {
            const ym = colFor(t.kind).ymap;
            const el = ym?.get(t.id) as MapZone | MapWall | undefined;
            if (!ym || !el?.points[t.index]) continue;
            const pts = el.points.slice();
            pts[t.index] = P;
            ym.set(t.id, { ...el, points: pts });
          }
        });
      },
      () => setSnapMark(null),
    );
  }

  function onVertexDown(e: React.PointerEvent, kind: PolyKind, el: MapZone | MapWall, index: number) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    if (e.altKey) return removeVertex(kind, el.id, index);
    setSel({ kind, id: el.id, vertex: index });
    const [vx, vy] = el.points[index];
    // Borders merged by snapping move together (room corners drag their walls along); Shift-drag detaches.
    let linked: VRef[] = [];
    if (!e.shiftKey) {
      if (!indoor) linked = coincidentVertices(zones.items, vx, vy, el.id).map((v) => ({ kind: "zone" as const, id: v.zoneId, index: v.index }));
      else {
        linked = coincidentVertices(zones.items.filter(here), vx, vy, kind === "zone" ? el.id : "").map((v) => ({ kind: "zone" as const, id: v.zoneId, index: v.index }));
        for (const v of coincidentVertices(walls.items.filter(here) as unknown as MapZone[], vx, vy, kind === "wall" ? el.id : "")) linked.push({ kind: "wall", id: v.zoneId, index: v.index });
      }
    }
    dragVertex(e, { kind, id: el.id, index }, linked);
  }

  function onMidpointDown(e: React.PointerEvent, kind: PolyKind, el: MapZone | MapWall, index: number) {
    if (e.button !== 0) return;
    e.stopPropagation();
    e.preventDefault();
    const a = el.points[index],
      b = el.points[(index + 1) % el.points.length];
    const pts = el.points.slice();
    pts.splice(index + 1, 0, [round1((a[0] + b[0]) / 2), round1((a[1] + b[1]) / 2)]);
    colFor(kind).update(el.id, { points: pts });
    setSel({ kind, id: el.id, vertex: index + 1 });
    dragVertex(e, { kind, id: el.id, index: index + 1 }, []);
  }

  function onTextDown(e: React.PointerEvent, t: MapText) {
    if (e.button !== 0 || editingText === t.id) return;
    e.stopPropagation();
    e.preventDefault();
    rootRef.current?.focus({ preventScroll: true });
    if (!canEdit) return panDrag(e, () => {});
    select({ kind: "label", id: t.id });
    const start = host.toImage(e.clientX, e.clientY);
    const ox = t.x - start.x,
      oy = t.y - start.y;
    beginDrag(e, (ev) => {
      const p = host.toImage(ev.clientX, ev.clientY);
      labels.update(t.id, { x: round1(p.x + ox), y: round1(p.y + oy) });
    });
  }

  function onTextResize(e: React.PointerEvent, t: MapText) {
    e.stopPropagation();
    e.preventDefault();
    const rot = ((t.rotation || 0) * Math.PI) / 180;
    beginDrag(e, (ev) => {
      const p = host.toImage(ev.clientX, ev.clientY);
      const dx = p.x - t.x,
        dy = p.y - t.y;
      const lx = dx * Math.cos(-rot) - dy * Math.sin(-rot);
      const ly = dx * Math.sin(-rot) + dy * Math.cos(-rot);
      labels.update(t.id, { w: round1(Math.max(24 * unit, Math.abs(lx) * 2)), h: round1(Math.max(12 * unit, Math.abs(ly) * 2)) });
    });
  }

  function onTextRotate(e: React.PointerEvent, t: MapText) {
    e.stopPropagation();
    e.preventDefault();
    beginDrag(e, (ev) => {
      const p = host.toImage(ev.clientX, ev.clientY);
      let a = (Math.atan2(p.y - t.y, p.x - t.x) * 180) / Math.PI + 90;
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

  const elementMenu = (kind: ElementKind, id: string) => (_e: React.MouseEvent) => {
    if (!canEdit) return;
    setCtxTarget({ kind, id });
    select({ kind, id });
  };

  // ── derived UI ──
  const interactiveEls = canEdit ? tool === "select" : true;
  const selPoly = sel && (sel.kind === "zone" || sel.kind === "wall") ? (selected as MapZone | MapWall | null) : null;
  const showHandles = canEdit && tool === "select" && !!selPoly;
  const selFixture = sel?.kind === "fixture" ? (selected as MapFixture | null) : null;
  const hint =
    tool === "zone"
      ? draft?.length
        ? tr("map.hint.zoneDrawing")
        : indoor
          ? tr("map.hint.roomStart")
          : tr("map.hint.zoneStart")
      : tool === "pin"
        ? tr("map.hint.pin")
        : tool === "text"
          ? tr("map.hint.text")
          : tool === "room"
            ? tr("map.hint.room")
            : tool === "wall"
              ? draft?.length
                ? tr("map.hint.wallDrawing")
                : tr("map.hint.wallStart")
              : tool === "door"
                ? tr("map.hint.door")
                : tool === "window"
                  ? tr("map.hint.window")
                  : tool === "stamp" && stampKind
                    ? tr("map.hint.stamp", { name: fixtureLabel(tr, stampKind) })
                    : addPoint
                      ? tr(indoor ? "map.hint.addPointRoom" : "map.hint.addPointZone")
                      : null;

  let toolbarAnchor: { x: number; top: number; bottom: number } | null = null;
  if (canEdit && selected && sel && !(sel.kind === "label" && editingText === sel.id)) {
    if (sel.kind === "pin") {
      const p = selected as MapPin;
      const r = pinSize(p) / 2;
      toolbarAnchor = { x: CX(p.x), top: CY(p.y) - r - 10, bottom: CY(p.y) + r + 24 };
    } else if (sel.kind === "zone" || sel.kind === "wall") {
      const b = bbox((selected as MapZone).points);
      toolbarAnchor = { x: CX((b.minX + b.maxX) / 2), top: CY(b.minY) - 12, bottom: CY(b.maxY) + 12 };
    } else if (sel.kind === "fixture") {
      const f = selected as MapFixture;
      const r = (Math.max(f.w, f.h) / 2) * view.s;
      toolbarAnchor = { x: CX(f.x), top: CY(f.y) - r - 34, bottom: CY(f.y) + r + 12 };
    } else {
      const t = selected as MapText;
      const half = ((t.h ?? textPx(t.size, unit) * 1.3) / 2) * view.s + 30;
      toolbarAnchor = { x: CX(t.x), top: CY(t.y) - half, bottom: CY(t.y) + half };
    }
  }
  let toolbarStyle: React.CSSProperties | undefined;
  if (toolbarAnchor && view.w) {
    const half = Math.min(tbW, view.w - 16) / 2;
    const x = Math.min(Math.max(toolbarAnchor.x, 8 + half), view.w - 8 - half);
    const above = toolbarAnchor.top > 60;
    toolbarStyle = above
      ? { left: x, top: Math.min(toolbarAnchor.top, view.h - 120), transform: "translate(-50%, -100%)" }
      : { left: x, top: Math.max(8, Math.min(toolbarAnchor.bottom, view.h - 120)), transform: "translate(-50%, 0)" };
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
  const showChooser = canEdit && (chooser !== null || (!base && !bg));
  const showPicker = canEdit && !showChooser && !indoor && (!bg || pickerOpen);
  const ready = !!host.map;
  const fixtureInteractive = canEdit ? interactiveEls : !embedded;

  // Fixture handles (rotate above, resize at the bottom-right corner) in plan units.
  let fixtureHandles: { rot: Pt; res: Pt } | null = null;
  if (selFixture && canEdit && tool === "select") {
    const f = selFixture;
    const def = fixtureDef(f.kind);
    const a = ((f.rotation || 0) * Math.PI) / 180;
    const hw = (f.w || def.w) / 2,
      hh = (f.h || def.h) / 2;
    const local = (lx: number, ly: number) => ({ x: f.x + lx * Math.cos(a) - ly * Math.sin(a), y: f.y + lx * Math.sin(a) + ly * Math.cos(a) });
    fixtureHandles = { rot: local(0, -hh - 22 / view.s), res: local(hw, hh) };
  }

  // ── render ──
  const content = (
    <div
      ref={rootRef}
      tabIndex={-1}
      data-tool={canEdit ? tool : "select"}
      data-addpoint={addPoint ? "1" : undefined}
      className={cn(
        "tl-map-root relative h-full w-full overflow-hidden bg-[radial-gradient(ellipse_at_center,#1a1824_0%,#0b0a10_75%)] outline-none select-none",
        lview.anim && "tl-anim",
      )}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        // Skip inputs (so typing keeps its own focus) and popover/menu content: those are DOM-portaled
        // elsewhere, but still React descendants, so this handler sees their clicks too — stealing focus
        // back to the map would close the popover (Radix treats that as focus-outside) before it can act.
        if (!(e.target as HTMLElement).closest("input, textarea, select, [contenteditable='true'], [data-radix-popper-content-wrapper]")) rootRef.current?.focus({ preventScroll: true });
        if (canEdit && tool === "room" && e.button === 0 && host.map?.getContainer().contains(e.target as Node)) startRoomDrag(e);
      }}
      onPointerMove={(e) => {
        const p = host.toImage(e.clientX, e.clientY);
        sendCursor(p);
        if ((tool === "zone" || tool === "wall") && draft) setHover(snapAt(p, e.shiftKey));
      }}
      onPointerLeave={() => {
        sendCursor(null);
        setHover(null);
      }}
      onContextMenu={(e) => {
        ctxPoint.current = host.toImage(e.clientX, e.clientY);
        if (!(e.target as HTMLElement).closest("[data-tl-el]")) setCtxTarget(null);
      }}
      onDragOver={(e) => {
        if (!canEdit || !bgEff || !e.dataTransfer.types.includes(DOC_MIME)) return;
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
        if (!raw || !canEdit || !bgEff) return;
        e.preventDefault();
        try {
          const d = JSON.parse(raw) as { id: string; kind: string; title: string; typeId: string | null };
          if (d.id === doc.id) return;
          const p = host.toImage(e.clientX, e.clientY);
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
      <style href="tl-map-editor" precedence="default">
        {MAP_CSS}
      </style>
      <link rel="stylesheet" href={MAP_FONT_HREF} precedence="default" />

      {/* Leaflet (background image, pan & zoom) */}
      <div ref={setContainer} className="absolute inset-0 z-0" />

      {/* Annotations — portalled into Leaflet's annotation pane so they move with the map natively */}
      {host.pane &&
        createPortal(
      <div ref={overlayRef} className={cn("tl-annot pointer-events-none absolute top-0 left-0", !ready && "invisible")}>
        <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1}>
          <defs>
            {visZones
              .filter((z) => z.pattern && z.pattern !== "none")
              .map((z) => (
                <pattern key={z.id} id={`${uid}-p-${z.id}`} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform={`scale(${1 / lview.s})`}>
                  {z.pattern === "dots" ? (
                    <circle cx="4.5" cy="4.5" r="1.4" fill={z.color} />
                  ) : (
                    <>
                      <path d="M-1 10L10 -1" stroke={z.color} strokeWidth="1.4" />
                      {z.pattern === "cross" && <path d="M-1 -1L10 10" stroke={z.color} strokeWidth="1.4" />}
                    </>
                  )}
                </pattern>
              ))}
          </defs>
          <g className="tl-za" style={{ transform: `translate(${lview.ox}px, ${lview.oy}px) scale(${lview.s})`, transformOrigin: "0 0" }}>
            {indoor && <PlanBase plan={plan} floor={floor} palette={palette} uid={uid} />}
            {visZones.map((z) => {
              const isSel = sel?.kind === "zone" && sel.id === z.id;
              const pts = z.points.map((p) => p.join(",")).join(" ");
              const clickable = canEdit ? interactiveEls : !embedded && !!z.cardId;
              return (
                <g key={z.id} opacity={z.hidden ? 0.55 : 1} data-tl-el="">
                  <polygon
                    points={pts}
                    fill={z.color}
                    fillOpacity={z.opacity ?? 0.25}
                    stroke={z.color}
                    strokeOpacity={0.95}
                    strokeWidth={isSel ? 2.5 : 1.5}
                    strokeLinejoin="round"
                    strokeDasharray={isSel ? "6 4" : undefined}
                    vectorEffect="non-scaling-stroke"
                    style={{ pointerEvents: clickable ? "visiblePainted" : "none", cursor: clickable ? (isSel ? "move" : "pointer") : undefined }}
                    onPointerDown={(e) => onZoneDown(e, z)}
                    onContextMenu={elementMenu("zone", z.id)}
                  />
                  {z.pattern && z.pattern !== "none" && <polygon points={pts} fill={`url(#${uid}-p-${z.id})`} style={{ pointerEvents: "none" }} />}
                </g>
              );
            })}
            {indoor && (
              <>
                <FixturesLayer
                  fixtures={visFixtures.filter((f) => !isOpening(f))}
                  labelOf={fixtureText}
                  palette={palette}
                  selectedId={sel?.kind === "fixture" ? sel.id : null}
                  interactive={fixtureInteractive}
                  onDown={onFixtureDown}
                  onDoubleClick={(_e, f) => f.cardId && openDoc(f.cardId, false)}
                  onContextMenu={(e, f) => elementMenu("fixture", f.id)(e)}
                />
                <WallsLayer
                  walls={visWalls}
                  palette={palette}
                  selectedId={sel?.kind === "wall" ? sel.id : null}
                  interactive={canEdit && interactiveEls}
                  onDown={onWallDown}
                  onContextMenu={(e, w) => elementMenu("wall", w.id)(e)}
                />
                <FixturesLayer
                  fixtures={visFixtures.filter(isOpening)}
                  labelOf={fixtureText}
                  palette={palette}
                  selectedId={sel?.kind === "fixture" ? sel.id : null}
                  interactive={fixtureInteractive}
                  onDown={onFixtureDown}
                  onDoubleClick={(_e, f) => f.cardId && openDoc(f.cardId, false)}
                  onContextMenu={(e, f) => elementMenu("fixture", f.id)(e)}
                />
                {roomDraft && (
                  <rect
                    x={Math.min(roomDraft.a.x, roomDraft.b.x)}
                    y={Math.min(roomDraft.a.y, roomDraft.b.y)}
                    width={Math.abs(roomDraft.b.x - roomDraft.a.x)}
                    height={Math.abs(roomDraft.b.y - roomDraft.a.y)}
                    fill={palette.rooms[zones.items.filter(here).length % palette.rooms.length]}
                    fillOpacity={0.45}
                    stroke={palette.wall}
                    strokeOpacity={autoWalls ? 0.7 : 0.35}
                    strokeWidth={autoWalls ? wallThickness : 1.5}
                    style={{ pointerEvents: "none" }}
                  />
                )}
              </>
            )}
            {draft && tool === "wall" && (
              <g style={{ pointerEvents: "none" }}>
                <polyline points={draft.map((p) => p.join(",")).join(" ")} fill="none" stroke={palette.wall} strokeOpacity={0.8} strokeWidth={wallThickness} strokeLinejoin="miter" strokeLinecap="square" />
                {hover && (
                  <line x1={draft[draft.length - 1][0]} y1={draft[draft.length - 1][1]} x2={hover.x} y2={hover.y} stroke={palette.wall} strokeOpacity={0.4} strokeWidth={wallThickness} strokeLinecap="square" />
                )}
              </g>
            )}
            {draft && tool !== "wall" && (
              <g style={{ pointerEvents: "none" }}>
                {draft.length > 2 && <polygon points={draft.map((p) => p.join(",")).join(" ")} fill={DEFAULT_ZONE_COLOR} fillOpacity={0.12} stroke="none" />}
                <polyline points={draft.map((p) => p.join(",")).join(" ")} fill="none" stroke={indoor ? palette.ink : "#ffffff"} strokeWidth={2} vectorEffect="non-scaling-stroke" />
                {hover && (
                  <line
                    x1={draft[draft.length - 1][0]}
                    y1={draft[draft.length - 1][1]}
                    x2={hover.x}
                    y2={hover.y}
                    stroke={indoor ? palette.ink : "#ffffff"}
                    strokeOpacity={0.7}
                    strokeWidth={1.5}
                    strokeDasharray="5 5"
                    vectorEffect="non-scaling-stroke"
                  />
                )}
              </g>
            )}
          </g>
        </svg>

        {showLabels && visZones.map((z) => <ZoneLabel key={z.id} zone={z} view={lview} />)}

        {roomDraft && (
          <div
            className="absolute top-0 left-0 rounded bg-neutral-900/85 px-1.5 py-0.5 text-[11px] font-medium text-white tabular-nums"
            style={{ transform: `translate(${X(Math.max(roomDraft.a.x, roomDraft.b.x))}px, ${Yc(Math.max(roomDraft.a.y, roomDraft.b.y))}px) translate(6px, 6px)`, zIndex: 11 }}
          >
            {(Math.abs(roomDraft.b.x - roomDraft.a.x) / UNITS_PER_M).toFixed(1)} × {(Math.abs(roomDraft.b.y - roomDraft.a.y) / UNITS_PER_M).toFixed(1)} m
          </div>
        )}

        {visLabels.map((t) => (
          <div key={t.id} data-tl-el="" className="contents">
            <TextBox
              t={t}
              view={lview}
              unit={unit}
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
          </div>
        ))}

        {visPins.map((p) => {
          const linked = p.cardId ? ws.docById.get(p.cardId) : null;
          const clickable = canEdit ? interactiveEls : !!(p.cardId || p.childMapId);
          return (
            <div key={p.id} data-tl-el="" className="contents">
              <PinMarker
                pin={p}
                view={lview}
                selected={sel?.kind === "pin" && sel.id === p.id}
                interactive={clickable}
                showLabel={showLabels}
                cover={linked?.coverUrl ?? null}
                title={[et.text(p, "label") || tr("map.pinFallback"), linked ? `→ ${linked.title}` : "", canEdit && (p.cardId || p.childMapId) ? tr("map.pin.openHint") : ""].filter(Boolean).join(" ")}
                onPointerDown={(e) => onPinDown(e, p)}
                onDoubleClick={() => canEdit && openPin(p, false)}
                onContextMenu={elementMenu("pin", p.id)}
                onOpenMap={(e) => openChildMap(p, e.metaKey || e.ctrlKey)}
              />
            </div>
          );
        })}

        {/* Zone / wall vertex handles */}
        {showHandles &&
          selPoly!.points.map(([x, y], i) => {
            const kind = sel!.kind as PolyKind;
            const n = selPoly!.points.length;
            const closedPoly = kind === "zone" || !!(selPoly as MapWall).closed;
            const [nx, ny] = selPoly!.points[(i + 1) % n];
            const long = (closedPoly || i < n - 1) && Math.hypot(nx - x, ny - y) * view.s > 30;
            return (
              <div key={i} className="contents">
                {long && !addPoint && (
                  <div
                    onPointerDown={(e) => onMidpointDown(e, kind, selPoly!, i)}
                    aria-label={tr("map.handle.addPoint")}
                    className="tl-za pointer-events-auto absolute top-0 left-0 h-2.5 w-2.5 cursor-copy rounded-full border border-white/70 bg-accent/40 hover:bg-accent"
                    style={{ transform: `translate(${X((x + nx) / 2)}px, ${Yc((y + ny) / 2)}px) translate(-50%, -50%)`, zIndex: 8 }}
                  />
                )}
                <div
                  onPointerDown={(e) => onVertexDown(e, kind, selPoly!, i)}
                  aria-label={tr(indoor ? "map.handle.vertexIndoor" : "map.handle.vertexZone")}
                  className={cn(
                    "tl-za pointer-events-auto absolute top-0 left-0 h-3 w-3 cursor-move rounded-full border-2 border-white shadow",
                    sel?.vertex === i ? "bg-accent" : "bg-neutral-900",
                  )}
                  style={{ transform: `translate(${X(x)}px, ${Yc(y)}px) translate(-50%, -50%)`, zIndex: 9 }}
                />
              </div>
            );
          })}

        {/* Fixture rotate / resize handles */}
        {fixtureHandles && selFixture && (
          <>
            <div
              onPointerDown={(e) => onFixtureRotate(e, selFixture)}
              aria-label={tr("map.handle.rotateFixture")}
              className="tl-za pointer-events-auto absolute top-0 left-0 h-3.5 w-3.5 cursor-grab rounded-full border-2 border-accent bg-neutral-950"
              style={{ transform: `translate(${X(fixtureHandles.rot.x)}px, ${Yc(fixtureHandles.rot.y)}px) translate(-50%, -50%)`, zIndex: 9 }}
            />
            <div
              onPointerDown={(e) => onFixtureResize(e, selFixture)}
              aria-label={tr("map.resize")}
              className="tl-za pointer-events-auto absolute top-0 left-0 h-3 w-3 cursor-nwse-resize rounded-[3px] border-2 border-accent bg-neutral-950"
              style={{ transform: `translate(${X(fixtureHandles.res.x)}px, ${Yc(fixtureHandles.res.y)}px) translate(-50%, -50%)`, zIndex: 9 }}
            />
          </>
        )}

        {/* Draft vertices + snap indicator */}
        {draft?.map(([x, y], i) => {
          const closing = i === 0 && draft.length >= 3 && hover && Math.hypot(hover.x - x, hover.y - y) * view.s <= CLOSE_PX;
          return (
            <div
              key={i}
              className={cn("absolute top-0 left-0 rounded-full border-2 border-white", i === 0 ? "h-3.5 w-3.5" : "h-2.5 w-2.5", closing ? "bg-accent ring-4 ring-accent/30" : "bg-neutral-900")}
              style={{ transform: `translate(${X(x)}px, ${Yc(y)}px) translate(-50%, -50%)`, zIndex: 9 }}
            />
          );
        })}
        {(snapMark ?? (hover?.kind ? hover : null)) && (
          <div
            className="absolute top-0 left-0 h-4 w-4 rounded-full border-2 border-amber-300"
            style={{ transform: `translate(${X((snapMark ?? hover)!.x)}px, ${Yc((snapMark ?? hover)!.y)}px) translate(-50%, -50%)`, zIndex: 10 }}
          />
        )}

        {/* Collaborator cursors */}
        {cursors.map((c) => (
          <div key={c.clientId} className="tl-cursor absolute top-0 left-0" style={{ transform: `translate(${X(c.cursor.x)}px, ${Yc(c.cursor.y)}px)`, zIndex: 12 }}>
            <svg width="16" height="16" viewBox="0 0 16 16" className="drop-shadow">
              <path d="M1 1L6 15L8.2 8.2L15 6Z" fill={c.user?.color ?? "#c4b5fd"} stroke="#0b0a10" strokeWidth="1.2" strokeLinejoin="round" />
            </svg>
            <span className="absolute top-3.5 left-3 rounded px-1.5 py-px text-[10px] font-semibold whitespace-nowrap text-neutral-900" style={{ background: c.user?.color ?? "#c4b5fd" }}>
              {c.user?.name}
            </span>
          </div>
        ))}
      </div>,
          host.pane,
        )}

      {/* Empty background states */}
      {!bgEff && !showPicker && !showChooser && (
        <div className="absolute inset-0 z-20 grid place-items-center text-center text-sm text-muted">
          <div>
            <Icon name="map" size={22} className="mx-auto mb-2 opacity-70" />
            {tr("map.empty.noBackground")}
          </div>
        </div>
      )}

      {/* Breadcrumb trail for nested maps */}
      {!embedded && trail.length > 0 && (
        <nav className="panel-raised absolute top-3 left-3 z-20 flex max-w-[calc(100%-24px)] items-center gap-1 overflow-hidden rounded-xl px-2 py-1 text-xs shadow-xl">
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

      {/* Floor tabs */}
      {indoor && sortedFloors.length > 0 && !showChooser && (
        <div className={cn("absolute left-3 z-20", !embedded && trail.length > 0 ? "top-14" : embedded ? "top-2 left-2" : "top-3")}>
          <FloorTabs
            floors={sortedFloors}
            activeId={floorId}
            plan={plan}
            canEdit={canEdit}
            onSelect={setFloorPick}
            onAdd={addFloor}
            onPatch={(id, patch) => floors.update(id, patch)}
            onMove={moveFloor}
            onDelete={deleteFloor}
          />
        </div>
      )}

      {/* Indoor 3D view (over the 2D plan; floor tabs stay usable) */}
      {indoor && iso && (
        <div className="absolute inset-0 z-[15] bg-[radial-gradient(ellipse_at_center,#1a1824_0%,#0b0a10_75%)]">
          <IsoPlan
            plan={plan}
            palette={palette}
            floor={floor}
            zones={locEls(visZones, "label")}
            walls={visWalls}
            fixtures={locEls(visFixtures, "label")}
            labels={locEls(visLabels, "text")}
            pins={locEls(visPins, "label")}
            onExit={() => setIso(false)}
          />
        </div>
      )}

      {hint && canEdit && !iso && (
        <div className="panel-raised pointer-events-none absolute top-3 left-1/2 z-20 max-w-[calc(100%-24px)] -translate-x-1/2 truncate rounded-full px-3 py-1 text-[11.5px] text-fg/85 shadow-xl">
          {hint}
        </div>
      )}

      {dropping && (
        <div className="pointer-events-none absolute inset-2 z-20 grid place-items-center rounded-2xl border-2 border-dashed border-accent/60 bg-accent/5 text-sm text-fg/85">
          {tr("map.drop")}
        </div>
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
              noun={indoor ? "room" : "zone"}
              autoFocusName={fresh === selected.id}
              onChange={(patch) => zones.update(selected.id, patch)}
              onDelete={() => removeEl(sel)}
              layersOrder={layersOrderFor("zone", selected)}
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
          {sel.kind === "wall" && (
            <WallToolbar
              key={selected.id}
              wall={selected as MapWall}
              palette={palette}
              onChange={(patch) => walls.update(selected.id, patch)}
              onDelete={() => removeEl(sel)}
              layersOrder={layersOrderFor("wall", selected)}
            />
          )}
          {sel.kind === "fixture" && (
            <FixtureToolbar
              key={selected.id}
              f={selected as MapFixture}
              onChange={(patch) => fixtures.update(selected.id, patch)}
              onDelete={() => removeEl(sel)}
              onDuplicate={() => duplicateFixture(selected as MapFixture)}
              onOpen={openDoc}
              onCreateCard={() => createCardForFixture(selected as MapFixture)}
              layersOrder={layersOrderFor("fixture", selected)}
            />
          )}
        </div>
      )}

      {/* Bottom toolbar */}
      {!embedded && bgEff && !showPicker && !showChooser && (
        <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex flex-wrap items-end justify-center gap-2 px-3">
          <div className="panel-raised pointer-events-auto flex items-center gap-0.5 rounded-2xl p-1 shadow-2xl">
            <BarButton icon="mouse-pointer-2" label={tr("map.tool.select")} shortcut="V" active={tool === "select"} onClick={() => startTool("select")} />
            {indoor && <BarButton icon="box" label={tr(iso ? "map.tool.isoBack" : "map.tool.iso")} shortcut="3" active={iso} onClick={() => setIso(!iso)} />}
            {canEdit && indoor && (
              <>
                <BarButton icon="square-dashed" label={tr("map.tool.room")} shortcut="R" active={tool === "room"} onClick={() => startTool("room")} />
                <BarButton icon="pentagon" label={tr("map.tool.roomAny")} shortcut="Z" active={tool === "zone"} onClick={() => startTool("zone")} />
                <BarButton icon="brick-wall" label={tr("map.tool.wall")} shortcut="W" active={tool === "wall"} onClick={() => startTool("wall")} />
                <BarButton icon="door-open" label={tr("map.tool.door")} shortcut="D" active={tool === "door"} onClick={() => startTool("door")} />
                <BarButton icon="app-window" label={tr("map.tool.window")} shortcut="O" active={tool === "window"} onClick={() => startTool("window")} />
                <StampPalette
                  active={tool === "stamp"}
                  current={stampKind}
                  onPick={(k) => {
                    setStampKind(k);
                    startTool("stamp");
                  }}
                />
                <BarButton icon="type" label={tr("map.tool.text")} shortcut="T" active={tool === "text"} onClick={() => startTool("text")} />
                <BarButton icon="map-pin" label={tr("map.tool.pins")} shortcut="P" active={tool === "pin"} onClick={() => startTool("pin")} />
                <BarDivider />
                <PlanSettingsPopover
                  plan={plan}
                  onChange={(patch) => setPlanRaw({ ...plan, ...patch })}
                  autoWalls={autoWalls}
                  onAutoWalls={setAutoWalls}
                  wallThickness={wallThickness}
                  onWallThickness={setWallThickness}
                  onTemplates={() => setChooser("indoor")}
                />
              </>
            )}
            {canEdit && !indoor && (
              <>
                <BarButton icon="pentagon" label={tr("map.tool.zones")} shortcut="Z" active={tool === "zone"} onClick={() => startTool("zone")} />
                <BarButton icon="type" label={tr("map.tool.text")} shortcut="T" active={tool === "text"} onClick={() => startTool("text")} />
                <BarButton icon="map-pin" label={tr("map.tool.pins")} shortcut="P" active={tool === "pin"} onClick={() => startTool("pin")} />
                <BarDivider />
                <MediaPicker
                  align="center"
                  onSelect={async (m) => applyBackground({ url: m.url, ...(await measureImage(m.url)) })}
                  trigger={<BarButton icon="image" label={tr("map.tool.background")} />}
                />
              </>
            )}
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
            <BarButton icon="zoom-in" label={tr("map.zoomIn")} onClick={() => host.zoomBy(0.5)} />
            <BarButton icon="zoom-out" label={tr("map.zoomOut")} onClick={() => host.zoomBy(-0.5)} />
            <BarButton icon="scan" label={tr("map.fit")} onClick={() => host.fit(true)} />
          </div>
        </div>
      )}

      {/* Compact controls for card blocks */}
      {embedded && bgEff && (
        <div className="panel-raised absolute right-2 bottom-2 z-20 flex flex-col gap-0.5 rounded-xl p-0.5 shadow-xl">
          <BarButton icon="plus" label={tr("map.zoomIn")} tipSide="left" onClick={() => host.zoomBy(0.5)} />
          <BarButton icon="minus" label={tr("map.zoomOut")} tipSide="left" onClick={() => host.zoomBy(-0.5)} />
          <BarButton icon="scan" label={tr("map.fit")} tipSide="left" onClick={() => host.fit(true)} />
          {indoor && <BarButton icon="box" label={tr(iso ? "map.tool.isoBack" : "map.tool.isoShort")} tipSide="left" active={iso} onClick={() => setIso(!iso)} />}
          <BarButton icon="arrow-up-right" label={tr("map.openMap")} tipSide="left" onClick={(e) => openDoc(doc.id, e.metaKey || e.ctrlKey)} />
        </div>
      )}

      {showPicker && <TemplatePicker onPick={applyBackground} onClose={bg ? () => setPickerOpen(false) : () => collab.data.delete("base")} />}
      {showChooser && (
        <BaseChooser
          initial={chooser ?? "home"}
          allowImage={!indoor}
          onBase={chooseBase}
          onImageTemplate={applyImageTemplate}
          onIndoorTemplate={applyIndoorTemplate}
          onWorldPreset={applyWorldPreset}
          onClose={chooser !== null ? () => setChooser(null) : undefined}
        />
      )}
    </div>
  );

  if (!canEdit) return content;

  const target = ctxTarget ? (colFor(ctxTarget.kind).byId[ctxTarget.id] as MapElement | undefined) : undefined;
  const targetLink = target && ctxTarget?.kind !== "label" ? ((target as MapPin).cardId ?? (target as MapPin).childMapId ?? null) : null;

  return (
    <ContextMenu onOpenChange={(o) => !o && setCtxTarget(null)}>
      <ContextTrigger asChild disabled={showPicker || showChooser}>
        {content}
      </ContextTrigger>
      <ContextContent className="w-56">
        {target && ctxTarget && (
          <>
            {targetLink && (
              <ContextItem icon="arrow-up-right" onSelect={() => (ctxTarget.kind === "pin" ? openPin(target as MapPin, false) : openDoc(targetLink, false))}>
                {tr("map.ctx.openLinked")}
              </ContextItem>
            )}
            {targetLink && (
              <ContextItem icon="columns-2" onSelect={() => openDoc(ctxTarget.kind === "pin" ? ((target as MapPin).cardId ?? targetLink) : targetLink, true)}>
                {tr("map.ctx.openBeside")}
              </ContextItem>
            )}
            {ctxTarget.kind === "fixture" && (
              <ContextItem icon="copy" shortcut="⌘D" onSelect={() => duplicateFixture(target as MapFixture)}>
                {tr("common.duplicate")}
              </ContextItem>
            )}
            <ContextItem icon="chevrons-up" onSelect={() => order(ctxTarget.kind, ctxTarget.id, "front")}>
              {tr("map.order.front")}
            </ContextItem>
            <ContextItem icon="chevrons-down" onSelect={() => order(ctxTarget.kind, ctxTarget.id, "back")}>
              {tr("map.order.back")}
            </ContextItem>
            <ContextItem icon="trash" danger shortcut="Del" onSelect={() => removeEl(ctxTarget)}>
              {tr("common.delete")}
            </ContextItem>
            <ContextSeparator />
          </>
        )}
        <ContextSub>
          <ContextSubTrigger icon="file-plus">{tr("map.ctx.newCardHere")}</ContextSubTrigger>
          <ContextSubContent className="w-52">
            {rootTypes.map((t) => (
              <ContextItem key={t.id} icon={t.icon} onSelect={() => newCardAt({ ...ctxPoint.current }, t.id)}>
                {t.name}
              </ContextItem>
            ))}
            {rootTypes.length > 0 && <ContextSeparator />}
            <ContextItem icon="search" onSelect={() => newCardAt({ ...ctxPoint.current })}>
              {tr("map.ctx.chooseType")}
            </ContextItem>
          </ContextSubContent>
        </ContextSub>
        <ContextItem icon="map-pin" onSelect={() => addPin({ ...ctxPoint.current })}>
          {tr("map.ctx.addPin")}
        </ContextItem>
        <ContextItem
          icon="pentagon"
          onSelect={() => {
            select(null);
            setTool("zone");
            const s = indoor ? snapIndoor({ ...ctxPoint.current }) : ctxPoint.current;
            setDraft([[round1(s.x), round1(s.y)]]);
          }}
        >
          {tr(indoor ? "map.ctx.drawRoom" : "map.ctx.drawZone")}
        </ContextItem>
        <ContextItem icon="type" onSelect={() => addText({ ...ctxPoint.current })}>
          {tr("map.ctx.addText")}
        </ContextItem>
        {indoor && stampKind && (
          <ContextItem icon="armchair" onSelect={() => addFixture(stampKind, { ...ctxPoint.current })}>
            {tr("map.ctx.place", { name: fixtureLabel(tr, stampKind) })}
          </ContextItem>
        )}
        {!indoor && (
          <>
            <ContextSeparator />
            <ContextItem icon="image" onSelect={() => setPickerOpen(true)}>
              {tr("map.ctx.changeBackground")}
            </ContextItem>
          </>
        )}
      </ContextContent>
    </ContextMenu>
  );
}
