// The world web: a force-directed graph of cards (client-only; force-graph is imported dynamically).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { ForceGraphMethods, LinkObject, NodeObject } from "react-force-graph-2d";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { Popover, PopoverContent, PopoverTrigger, Switch, Tooltip } from "~/components/ui/Overlay";
import { toast } from "sonner";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { useTemporal } from "~/features/epochs/useTemporal";
import { readThemeColors } from "~/features/map/world/style";
import { useT } from "~/i18n/react";
import { activeAt, rangeOf, timeBounds, type TimeRange } from "~/lib/epochs";
import { lookAt, lookRules, looksOf, primaryLook } from "~/lib/looks";
import type { CardAppearance, GraphPreset, PropertyEntry } from "~/lib/types";
import { KIND_META, useWorkspace } from "~/workspace/context";
import { HoverCard } from "./HoverCard";
import { LayoutPanel } from "./LayoutPanel";
import {
  applyForceLayout,
  clearForces,
  computeFixedLayout,
  effectiveLayout,
  hull,
  layoutDef,
  paramsFor,
  type Axis,
  type FixedResult,
  type GraphLayout,
  type LayoutInput,
  type LayoutParams,
  type ParamValue,
  type Sim,
} from "./layouts";
import { TimeSlider } from "./TimeSlider";

export interface GraphSettings {
  /** Legacy (pre-layouts) organic settings: seed the Organic layout's link length / repulsion if set. */
  linkDistance: number;
  charge: number;
  /** How the cards are arranged (layouts.ts). */
  layout?: GraphLayout;
  /** Each layout's own settings, kept per layout so switching back and forth keeps your tweaks. */
  layoutParams?: Partial<Record<GraphLayout, LayoutParams>>;
  /** The world preset last applied (shows as active, and "edited" once anything differs). */
  presetId?: string | null;
  labels: boolean;
  /** Include relation-tree edges (labelled with the relationship). */
  trees: boolean;
  /** Include map / canvas / timeline placements. */
  placements: boolean;
  /** Include @mention links (the most numerous and the loosest). */
  mentions?: boolean;
  /** Temporal worlds: time slider position (fractional year, e.g. 2014.5); null = all time. */
  temporalPosition: number | null;
  /** Timelapse speed in years per second; 0 = auto (the whole range in ~12 s). */
  temporalSpeed: number;
}

export interface GraphFilters {
  /** Group keys hidden: root type id, "__untyped" or "__docs". */
  hiddenTypes: string[];
  hideIsolated?: boolean;
}

export const DEFAULT_GRAPH_SETTINGS: GraphSettings = {
  linkDistance: 70,
  charge: 120,
  layout: "organic",
  layoutParams: {},
  presetId: null,
  labels: true,
  trees: true,
  placements: false,
  mentions: true,
  temporalPosition: null,
  temporalSpeed: 0,
};

/** What a preset captures (and what "edited" compares): layout + its settings, display toggles, filters. */
function presetSnapshot(s: GraphSettings, f: GraphFilters) {
  const layout = s.layout ?? "organic";
  return {
    settings: { layout, layoutParams: s.layoutParams ?? {}, labels: s.labels, trees: s.trees, placements: s.placements, mentions: s.mentions !== false },
    filters: { hiddenTypes: [...(f.hiddenTypes ?? [])].sort(), hideIsolated: !!f.hideIsolated },
  };
}
function presetKey(s: GraphSettings, f: GraphFilters) {
  const snap = presetSnapshot(s, f);
  return JSON.stringify({ ...snap, settings: { ...snap.settings, layoutParams: paramsFor(snap.settings.layout, snap.settings.layoutParams[snap.settings.layout]) } });
}
export const DEFAULT_GRAPH_FILTERS: GraphFilters = { hiddenTypes: [], hideIsolated: false };

export interface WorldGraphProps {
  worldId: string;
  height?: number | string;
  /** Inside a scrolling page: the wheel scrolls the page, and zooms only with Ctrl / ⌘ held (or a pinch). */
  wheelZoomNeedsModifier?: boolean;
  onOpen?: (docId: string) => void;
  /** Controlled settings/filters (graph view documents). Defaults to per-user local storage. */
  settings?: GraphSettings;
  onSettingsChange?: (s: GraphSettings) => void;
  filters?: GraphFilters;
  onFiltersChange?: (f: GraphFilters) => void;
  /** Namespace for pinned node positions (defaults to the world). */
  storageKey?: string;
  /** Minimal chrome (embedded blocks). */
  compact?: boolean;
}

interface ApiNode {
  id: string;
  title: string;
  typeId: string | null;
  coverUrl: string | null;
  kind: string;
  /** Temporal worlds (`?props=1`): shown in the hover tooltip at the slider's date. */
  properties?: PropertyEntry[];
}
interface ApiEdge {
  source: string;
  target: string;
  kind: string;
  label: string;
  sinceEpochId?: string | null;
  untilEpochId?: string | null;
}
interface GNode extends ApiNode {
  group: string;
  color: string;
  icon: string;
  /** Time slider: target (false = lost all its links at this date) and the animated 0..1 presence. */
  __live?: boolean;
  __d?: number;
}
interface GLink {
  kind: string;
  label: string;
  curv: number;
  color: string;
  dash: number[] | null;
  /** When the link holds (one per period it is tied to; timeless = one infinite range). */
  ranges: TimeRange[];
  /** Time slider: target visibility and the animated 0..1 alpha. */
  __on?: boolean;
  __a?: number;
}
type N = NodeObject<GNode>;
type L = LinkObject<GNode, GLink>;
interface Group {
  key: string;
  label: string;
  color: string;
  icon: string;
  count: number;
}

const KIND_TEXT = {
  mention: "views.graph.linkMention",
  property: "views.graph.linkProperty",
  tree: "views.graph.linkTree",
  canvas: "views.graph.linkCanvas",
  map: "views.graph.linkMap",
  timeline: "views.graph.linkTimeline",
  dialogue: "views.graph.linkDialogue",
  chat: "views.graph.linkChat",
} as const;
const endId = (e: unknown) => (typeof e === "object" && e ? String((e as N).id) : String(e));

function withAlpha(hex: string, a: number) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1], 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Blend two #rrggbb colours (t = 0 → a, 1 → b). */
function mixHex(a: string, b: string, t: number) {
  const pa = /^#?([0-9a-f]{6})$/i.exec(a.trim());
  const pb = /^#?([0-9a-f]{6})$/i.exec(b.trim());
  if (!pa || !pb) return a;
  const x = parseInt(pa[1], 16);
  const y = parseInt(pb[1], 16);
  const ch = (s: number) => Math.round(((x >> s) & 255) * (1 - t) + ((y >> s) & 255) * t);
  return `#${((ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).padStart(6, "0")}`;
}

const FADE_MS = 320;
/** Fixed layouts: how long cards take to glide to their new spots. */
const GLIDE_MS = 650;

/** Canvas ink taken from the world theme, so labels read on light and dark themes alike. The graph sits on
 *  the theme's surface (a world background can be a gradient), so label halos and chips use that. */
interface Ink {
  text: string;
  surface: string;
  dark: boolean;
}
const DARK_INK: Ink = { text: "#e8e6f0", surface: "#0c0a14", dark: true };

function useInk(el: HTMLElement | null, dep: string | null | undefined) {
  const [ink, setInk] = useState<Ink>(DARK_INK);
  useEffect(() => {
    if (!el) return;
    const read = () => {
      const c = readThemeColors(el);
      if (!c) return;
      setInk((prev) => (prev.text === c.text && prev.surface === c.surface && prev.dark === c.dark ? prev : { text: c.text, surface: c.surface, dark: c.dark }));
    };
    read();
    const mo = new MutationObserver(read);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ["data-mode", "style", "class"] });
    const root = el.closest(".tl-root");
    if (root) mo.observe(root, { attributes: true, attributeFilter: ["style", "class", "data-mode"] });
    return () => mo.disconnect();
  }, [el, dep]);
  return ink;
}

export default function WorldGraph(props: WorldGraphProps) {
  const { worldId, height, wheelZoomNeedsModifier, onOpen, compact } = props;
  const ws = useWorkspace();
  const t = useT();
  const prefs = ws.world.preferences;

  // ─── Settings & filters (controlled or local) ─────────────────────────
  const [localSettings, setLocalSettings] = useLocalState<GraphSettings>(`lf:graph-settings:${worldId}`, {
    ...DEFAULT_GRAPH_SETTINGS,
    trees: prefs?.graphIncludeTrees ?? true,
    placements: prefs?.graphIncludePlacements ?? false,
  });
  const [localFilters, setLocalFilters] = useLocalState<GraphFilters>(`lf:graph-filters:${worldId}`, DEFAULT_GRAPH_FILTERS);
  const settings = { ...DEFAULT_GRAPH_SETTINGS, ...(props.settings ?? localSettings) };
  const filters = { ...DEFAULT_GRAPH_FILTERS, ...(props.filters ?? localFilters) };
  const setSettings = (patch: Partial<GraphSettings>) => (props.onSettingsChange ?? setLocalSettings)({ ...settings, ...patch });
  const setFilters = (patch: Partial<GraphFilters>) => (props.onFiltersChange ?? setLocalFilters)({ ...filters, ...patch });
  const [pins, setPins] = useLocalState<Record<string, { x: number; y: number }>>(`lf:graph-pins:${props.storageKey ?? worldId}:${ws.user.id}`, {});

  // ─── Data ─────────────────────────────────────────────────────────────
  const [data, setData] = useState<{ nodes: ApiNode[]; edges: ApiEdge[]; cardDates?: Record<string, number> } | null>(null);

  // ─── Time (temporal worlds) ───────────────────────────────────────────
  // The slider moves `livePos` every frame (drag / playback); settings get the position once it settles.
  const temporal = useTemporal();
  const timeOn = temporal.active;
  const bounds = useMemo(() => {
    const extra: number[] = [];
    for (const e of data?.edges ?? []) {
      const r = rangeOf(e.sinceEpochId, e.untilEpochId, temporal.index);
      if (Number.isFinite(r.from)) extra.push(r.from);
      if (Number.isFinite(r.to)) extra.push(r.to);
    }
    return timeBounds(temporal.index, extra);
  }, [temporal.index, data?.edges]);
  const [livePos, setLivePos] = useState<number | null>(settings.temporalPosition ?? null);
  const [scrubbing, setScrubbing] = useState(false);
  useEffect(() => {
    if (!scrubbing) setLivePos(settings.temporalPosition ?? null);
  }, [settings.temporalPosition]); // eslint-disable-line react-hooks/exhaustive-deps
  const pos = timeOn && bounds ? livePos : null;

  // ─── Looks (cover images) ─────────────────────────────────────────────
  // Every card's primary look (for its focus point); with the slider on a date, cards with "By period" rules
  // wear the look for that date. Only those cards are re-resolved as the slider moves, and the map is rebuilt
  // only when one of them actually switches look, so playback stays cheap (the images are cached by URL).
  const primaryLooks = useMemo(() => {
    const m = new Map<string, CardAppearance>();
    for (const d of ws.docs) {
      const l = d.coverUrl || d.appearances?.length ? primaryLook(looksOf(d)) : null;
      if (l) m.set(d.id, l);
    }
    return m;
  }, [ws.docs]);
  const timedDocs = useMemo(() => (timeOn ? ws.docs.filter((d) => (d.appearances?.length ?? 0) > 1 && lookRules(d).length) : []), [ws.docs, timeOn]);
  const lookSig = useMemo(() => (pos == null ? "" : timedDocs.map((d) => lookAt(d, pos, temporal.index)?.id ?? "").join("|")), [timedDocs, pos, temporal.index]);
  const coverLooks = useMemo(() => {
    if (!lookSig) return primaryLooks;
    const m = new Map(primaryLooks);
    for (const d of timedDocs) {
      const l = lookAt(d, pos, temporal.index);
      if (l) m.set(d.id, l);
    }
    return m;
  }, [primaryLooks, lookSig]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Layout ───────────────────────────────────────────────────────────
  // the timeline layout needs dates: periods, or cards placed on timeline documents
  const hasDates = timeOn || ws.docs.some((d) => d.kind === "timeline");
  const layoutId = effectiveLayout(settings.layout, hasDates);
  // only the timeline layout needs the cards' dates from timeline documents (it reads every timeline)
  const wantDates = layoutId === "timeline";
  const def = layoutDef(layoutId);
  const storedParams =
    settings.layoutParams?.[layoutId] ??
    (layoutId === "organic" && (settings.linkDistance !== 70 || settings.charge !== 120) ? { linkDistance: settings.linkDistance, repulsion: settings.charge } : undefined);
  const paramsKey = JSON.stringify(paramsFor(layoutId, storedParams));
  const params = useMemo(() => JSON.parse(paramsKey) as LayoutParams, [paramsKey]);
  const setLayoutParam = (key: string, value: ParamValue) =>
    setSettings({ layoutParams: { ...settings.layoutParams, [layoutId]: { ...(settings.layoutParams?.[layoutId] ?? {}), [key]: value } } });

  // ─── Presets (shared with the world) ──────────────────────────────────
  const presets = ws.world.preferences?.graphPresets ?? [];
  const activePreset = presets.find((p) => p.id === settings.presetId) ?? null;
  const presetModified =
    !!activePreset && presetKey({ ...DEFAULT_GRAPH_SETTINGS, ...(activePreset.settings as Partial<GraphSettings>) }, { ...DEFAULT_GRAPH_FILTERS, ...(activePreset.filters as Partial<GraphFilters>) }) !== presetKey(settings, filters);
  const applyPreset = (p: GraphPreset) => {
    setSettings({ ...(p.settings as Partial<GraphSettings>), presetId: p.id });
    setFilters({ ...DEFAULT_GRAPH_FILTERS, ...(p.filters as Partial<GraphFilters>) });
  };
  const savePreset = async (name: string) => {
    const res = await ws.api<{ preset: GraphPreset }>("graph-presets", { method: "POST", body: { name, ...presetSnapshot(settings, filters) } });
    setSettings({ presetId: res.preset.id });
    ws.revalidate();
    toast.success(t("graphLayout.saved"));
  };
  const updatePreset = async (p: GraphPreset) => {
    await ws.api("graph-presets", { method: "PATCH", body: { id: p.id, ...presetSnapshot(settings, filters) } });
    ws.revalidate();
    toast.success(t("graphLayout.saved"));
  };
  const renamePreset = async (p: GraphPreset, name: string) => {
    await ws.api("graph-presets", { method: "PATCH", body: { id: p.id, name } });
    ws.revalidate();
  };
  const deletePreset = async (p: GraphPreset) => {
    await ws.api("graph-presets", { method: "DELETE", body: { id: p.id } });
    if (settings.presetId === p.id) setSettings({ presetId: null });
    ws.revalidate();
    toast.success(t("graphLayout.deleted"));
  };

  // ─── Library + size ───────────────────────────────────────────────────
  const [FG, setFG] = useState<null | (typeof import("react-force-graph-2d"))["default"]>(null);
  useEffect(() => {
    let alive = true;
    import("react-force-graph-2d").then((m) => alive && setFG(() => m.default));
    return () => {
      alive = false;
    };
  }, []);
  const boxRef = useRef<HTMLDivElement>(null);
  const [boxEl, setBoxEl] = useState<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = boxRef.current;
    if (!el) return;
    setBoxEl(el);
    const ro = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const ink = useInk(boxEl, ws.world.themeId);

  useEffect(() => {
    let alive = true;
    fetch(`/api/worlds/${worldId}/graph?trees=${settings.trees ? 1 : 0}&placements=${settings.placements ? 1 : 0}&props=1&dates=${wantDates ? 1 : 0}`)
      .then((r) => (r.ok ? r.json() : { nodes: [], edges: [] }))
      .then((d) => alive && setData({ nodes: d.nodes ?? [], edges: d.edges ?? [], cardDates: d.cardDates }))
      .catch(() => alive && setData({ nodes: [], edges: [] }));
    return () => {
      alive = false;
    };
  }, [worldId, settings.trees, settings.placements, wantDates, ws.docs]);

  const relByName = useMemo(() => {
    const m = new Map<string, (typeof ws.relationshipTypes)[number]>();
    for (const r of ws.relationshipTypes) {
      m.set(r.name.toLowerCase(), r);
      if (r.inverseName) m.set(r.inverseName.toLowerCase(), r);
    }
    return m;
  }, [ws.relationshipTypes]);

  const groupOf = useCallback(
    (n: ApiNode): Omit<Group, "count"> => {
      if (n.kind !== "card") return { key: "__docs", label: t("views.graph.documents"), color: "#94a3b8", icon: KIND_META[n.kind]?.icon ?? "file" };
      const root = ws.rootType(n.typeId);
      if (!root) return { key: "__untyped", label: t("views.graph.untyped"), color: "#a1a1aa", icon: "file-text" };
      return { key: root.id, label: root.pluralName || root.name, color: root.color, icon: root.icon };
    },
    [ws.rootType, t],
  );

  // Keep node objects across refetches so positions survive.
  const nodeCache = useRef(new Map<string, N>());
  const allGroups = useMemo(() => {
    const m = new Map<string, Group>();
    for (const n of data?.nodes ?? []) {
      const g = groupOf(n);
      const cur = m.get(g.key);
      if (cur) cur.count++;
      else m.set(g.key, { ...g, count: 1 });
    }
    return [...m.values()].sort((a, b) => b.count - a.count);
  }, [data, groupOf]);

  const graphData = useMemo(() => {
    if (!data) return { nodes: [] as N[], links: [] as L[] };
    const hidden = new Set(filters.hiddenTypes);
    const nodes: N[] = [];
    for (const n of data.nodes) {
      const g = groupOf(n);
      if (hidden.has(g.key)) continue;
      const prev = nodeCache.current.get(n.id);
      const doc = ws.docById.get(n.id);
      const node: N = Object.assign(prev ?? {}, n, { group: g.key, color: g.color, icon: doc ? ws.docIcon(doc) : g.icon, coverUrl: n.coverUrl ?? doc?.coverUrl ?? null });
      nodeCache.current.set(n.id, node);
      nodes.push(node);
    }
    const ids = new Set(nodes.map((n) => n.id as string));
    const pairCount = new Map<string, number>();
    const seenEdges = new Map<string, L>();
    const links: L[] = [];
    for (const e of data.edges) {
      if (!ids.has(e.source) || !ids.has(e.target) || e.source === e.target) continue;
      if (e.kind === "mention" && settings.mentions === false) continue;
      const rel = e.kind === "tree" ? relByName.get(e.label.toLowerCase()) : undefined;
      const isSymmetric = e.kind !== "tree" || !rel?.inverseName;
      const pairKey = isSymmetric ? [e.source, e.target].sort().join("|") : `${e.source}|${e.target}`;
      const dedupKey = `${pairKey}::${e.kind}::${(e.label || "").toLowerCase()}`;
      // the same link tied to several periods stays one line that holds during each of them
      const range = rangeOf(e.sinceEpochId, e.untilEpochId, temporal.index);
      const seen = seenEdges.get(dedupKey);
      if (seen) {
        seen.ranges.push(range);
        continue;
      }

      const key = [e.source, e.target].sort().join("|");
      const idx = pairCount.get(key) ?? 0;
      pairCount.set(key, idx + 1);
      const color =
        e.kind === "tree" ? (rel?.color ?? "#fbbf24") : e.kind === "property" ? "#c4b5fd" : e.kind === "mention" ? "" : "#7dd3fc";
      const dash = rel?.lineStyle === "dashed" ? [4, 3] : rel?.lineStyle === "dotted" ? [1, 3] : e.kind === "canvas" || e.kind === "map" || e.kind === "timeline" ? [2, 2] : null;
      const link: L = {
        source: e.source,
        target: e.target,
        kind: e.kind,
        label: e.label === "embed" ? "" : e.label,
        curv: idx ? (idx % 2 ? 1 : -1) * 0.18 * Math.ceil(idx / 2) : 0,
        color,
        dash,
        ranges: [range],
      };
      seenEdges.set(dedupKey, link);
      links.push(link);
    }
    if (filters.hideIsolated) {
      const linked = new Set(links.flatMap((l) => [endId(l.source), endId(l.target)]));
      return { nodes: nodes.filter((n) => linked.has(n.id as string)), links };
    }
    return { nodes, links };
  }, [data, filters.hiddenTypes.join(","), filters.hideIsolated, settings.mentions, groupOf, relByName, ws.docById, temporal.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Links in effect at the slider's date (null = all time). Layout keeps every link (stable positions while
  // scrubbing); inactive ones fade out, and cards that lost all their links fade to grey.
  const activeLinks = useMemo(() => (pos == null ? null : new Set(graphData.links.filter((l) => l.ranges.some((r) => activeAt(r, pos))))), [graphData, pos]);
  const [fading, setFading] = useState(false);
  useEffect(() => {
    const everLinked = new Set<string>();
    const live = new Set<string>();
    for (const l of graphData.links) {
      const on = !activeLinks || activeLinks.has(l);
      l.__on = on;
      for (const id of [endId(l.source), endId(l.target)]) {
        everLinked.add(id);
        if (on) live.add(id);
      }
    }
    for (const n of graphData.nodes) n.__live = !activeLinks || !everLinked.has(n.id as string) || live.has(n.id as string);
    setFading(true);
    const timer = setTimeout(() => setFading(false), FADE_MS + 120);
    return () => clearTimeout(timer);
  }, [graphData, activeLinks]);

  // Pinned positions (per user, local; force layouts only; fixed layouts hold every card themselves).
  useEffect(() => {
    if (def.mode !== "force") return;
    for (const n of nodeCache.current.values()) {
      const p = pins[n.id as string];
      n.fx = p ? p.x : undefined;
      n.fy = p ? p.y : undefined;
    }
  }, [pins, graphData, def.mode]);

  // What a fixed layout left out, its date scale (timeline) and its centre (focus).
  const [fixedInfo, setFixedInfo] = useState<{ hidden: Set<string>; axis?: Axis; focus?: string | null; treeLinks?: Set<string> }>({ hidden: new Set() });
  const hiddenRef = useRef(fixedInfo.hidden);
  hiddenRef.current = fixedInfo.hidden;
  const isHidden = (id: unknown) => fixedInfo.hidden.has(id as string);

  const neighbours = useMemo(() => {
    const m = new Map<string, Set<string>>();
    for (const l of graphData.links) {
      if (activeLinks && !activeLinks.has(l)) continue;
      const a = endId(l.source);
      const b = endId(l.target);
      if (!m.has(a)) m.set(a, new Set());
      if (!m.has(b)) m.set(b, new Set());
      m.get(a)!.add(b);
      m.get(b)!.add(a);
    }
    return m;
  }, [graphData, activeLinks]);

  // ─── Hover highlight ──────────────────────────────────────────────────
  const [hoverNode, setHoverNode] = useState<string | null>(null);
  /** Pointer inside the graph while a card is hovered (places the hover card); hidden while dragging. */
  const [pointer, setPointer] = useState<{ x: number; y: number } | null>(null);
  const [draggingNode, setDraggingNode] = useState(false);
  const [hoverLink, setHoverLink] = useState<L | null>(null);
  const [flash, setFlash] = useState<string | null>(null);
  const focusId = hoverNode ?? flash;
  const lit = useMemo(() => (focusId ? new Set([focusId, ...(neighbours.get(focusId) ?? [])]) : null), [focusId, neighbours]);
  const linkLit = useCallback(
    (l: L) => (activeLinks && !activeLinks.has(l) ? false : focusId ? endId(l.source) === focusId || endId(l.target) === focusId : l === hoverLink),
    [focusId, hoverLink, activeLinks],
  );

  // Mentions take the theme's ink; the pastel link colours are deepened on light themes so they still read.
  const tone = (c: string) => (!c ? ink.text : ink.dark ? c : mixHex(c, ink.text, 0.35));

  // ─── Images (covers + icons for canvas drawing) ───────────────────────
  const [imgTick, setImgTick] = useState(0);
  const imgs = useRef(new Map<string, HTMLImageElement>());
  const tickTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bump = useCallback(() => {
    if (tickTimer.current) return;
    tickTimer.current = setTimeout(() => {
      tickTimer.current = null;
      setImgTick((t) => t + 1);
    }, 120);
  }, []);
  const image = useCallback(
    (key: string, src: string) => {
      let img = imgs.current.get(key);
      if (!img) {
        img = new Image();
        img.onload = bump;
        img.src = src;
        imgs.current.set(key, img);
      }
      return img.complete && img.naturalWidth ? img : null;
    },
    [bump],
  );
  // cards that change look over time: load every look up front, so a switch mid-playback swaps a ready image
  useEffect(() => {
    for (const d of timedDocs) for (const l of looksOf(d)) image(`c:${l.url}`, l.url);
  }, [timedDocs, image]);
  const iconHost = useRef<HTMLDivElement>(null);
  const iconNames = useMemo(() => [...new Set(graphData.nodes.map((n) => n.icon as string))].sort(), [graphData]);
  const iconSvg = useRef(new Map<string, string>());
  useEffect(() => {
    iconHost.current?.querySelectorAll<HTMLElement>("[data-icon]").forEach((el) => {
      const name = el.dataset.icon!;
      if (!iconSvg.current.has(name)) iconSvg.current.set(name, `data:image/svg+xml;charset=utf-8,${encodeURIComponent(el.innerHTML)}`);
    });
    bump();
  }, [iconNames.join(","), bump]); // eslint-disable-line react-hooks/exhaustive-deps

  // ─── Drawing ──────────────────────────────────────────────────────────
  const R = 8;
  const drawNode = useCallback(
    (node: N, ctx: CanvasRenderingContext2D, scale: number) => {
      if (fixedInfo.hidden.has(node.id as string)) return;
      const x = node.x ?? 0;
      const y = node.y ?? 0;
      const on = !lit || lit.has(node.id as string);
      // time slider: a card that lost all its links fades towards grey but stays visible
      const presence = node.__d ?? 1;
      const dim = 0.35 + 0.65 * presence;
      const tint = presence < 1 ? mixHex(node.color, "#71717a", 1 - presence) : node.color;
      ctx.save();
      ctx.globalAlpha = (on ? 1 : 0.12) * dim;
      // the look for the slider's date; until its image has loaded, the card keeps its primary cover
      const look = coverLooks.get(node.id as string);
      const want = look?.url ?? node.coverUrl;
      let cover = want ? image(`c:${want}`, want) : null;
      let focus = look?.url === want ? look?.focus : null;
      if (!cover && node.coverUrl && want !== node.coverUrl) {
        cover = image(`c:${node.coverUrl}`, node.coverUrl);
        focus = primaryLooks.get(node.id as string)?.focus;
      }
      if (cover) {
        const s = R * 2.3;
        const r = s * 0.28;
        ctx.beginPath();
        ctx.roundRect(x - s / 2, y - s / 2, s, s, r);
        ctx.save();
        ctx.clip();
        const iw = cover.naturalWidth;
        const ih = cover.naturalHeight;
        const side = Math.min(iw, ih);
        // a look's focus point picks the square, as object-position does on the card's cover
        const fx = (focus?.x ?? 50) / 100;
        const fy = (focus?.y ?? 50) / 100;
        ctx.drawImage(cover, (iw - side) * fx, (ih - side) * fy, side, side, x - s / 2, y - s / 2, s, s);
        ctx.restore();
        ctx.lineWidth = (focusId === node.id ? 2.4 : 1.4) / scale;
        ctx.strokeStyle = withAlpha(tint, 0.95);
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fillStyle = withAlpha(tint, 0.9);
        ctx.fill();
        if (focusId === node.id) {
          ctx.lineWidth = 2 / scale;
          ctx.strokeStyle = ink.text;
          ctx.stroke();
        }
        const src = iconSvg.current.get(node.icon);
        const ic = src ? image(`i:${node.icon}`, src) : null;
        if (ic) {
          const s = R * 1.15;
          ctx.globalAlpha *= 0.9;
          ctx.drawImage(ic, x - s / 2, y - s / 2, s, s);
        }
      }
      const showLabel = settings.labels && (lit ? lit.has(node.id as string) : scale > 0.7);
      if (showLabel) {
        const fs = 11 / scale;
        const title = node.title.length > 26 ? `${node.title.slice(0, 25)}…` : node.title;
        ctx.font = `500 ${fs}px "Space Grotesk", ui-sans-serif, sans-serif`;
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.lineWidth = 3 / scale;
        ctx.strokeStyle = withAlpha(ink.surface, 0.85);
        ctx.globalAlpha = (on ? 1 : 0.12) * dim;
        ctx.strokeText(title, x, y + R * 1.3 + 2 / scale);
        ctx.fillStyle = ink.text;
        ctx.fillText(title, x, y + R * 1.3 + 2 / scale);
      }
      ctx.restore();
    },
    [lit, focusId, image, ink, settings.labels, R, imgTick, fixedInfo, coverLooks, primaryLooks], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const paintArea = useCallback(
    (node: N, color: string, ctx: CanvasRenderingContext2D) => {
      if (hiddenRef.current.has(node.id as string)) return;
      const s = R * 2.4;
      ctx.fillStyle = color;
      ctx.fillRect((node.x ?? 0) - s / 2, (node.y ?? 0) - s / 2, s, s);
    },
    [R],
  );

  const drawLinkLabel = useCallback(
    (link: L, ctx: CanvasRenderingContext2D, scale: number) => {
      const fade = link.__a ?? 1;
      if (fade < 0.05 || !linkLit(link)) return;
      const direct = link === hoverLink;
      const kindKey = KIND_TEXT[link.kind as keyof typeof KIND_TEXT];
      const text = link.label || (direct ? (kindKey ? t(kindKey) : link.kind) : "");
      if (!text) return;
      const s = link.source as N;
      const tg = link.target as N;
      if (s?.x == null || tg?.x == null) return;
      const dx = tg.x - s.x;
      const dy = (tg.y ?? 0) - (s.y ?? 0);
      const len = Math.hypot(dx, dy);
      const a = Math.atan2(dy, dx);
      const d = len * (link.curv ?? 0);
      const cx = (s.x + tg.x) / 2 + d * Math.cos(a - Math.PI / 2);
      const cy = ((s.y ?? 0) + (tg.y ?? 0)) / 2 + d * Math.sin(a - Math.PI / 2);
      const mx = 0.25 * s.x + 0.5 * cx + 0.25 * tg.x;
      const my = 0.25 * (s.y ?? 0) + 0.5 * cy + 0.25 * (tg.y ?? 0);
      const fs = 10 / scale;
      ctx.save();
      ctx.globalAlpha = fade;
      ctx.font = `500 ${fs}px "Space Grotesk", ui-sans-serif, sans-serif`;
      const w = ctx.measureText(text).width + 8 / scale;
      ctx.fillStyle = withAlpha(ink.surface, 0.92);
      ctx.beginPath();
      ctx.roundRect(mx - w / 2, my - fs * 0.8, w, fs * 1.6, 4 / scale);
      ctx.fill();
      ctx.fillStyle = tone(link.color);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, mx, my);
      ctx.restore();
    },
    [linkLit, hoverLink, t, ink], // eslint-disable-line react-hooks/exhaustive-deps
  );

  const groupsVisible = useMemo(() => allGroups.filter((g) => !filters.hiddenTypes.includes(g.key)), [allGroups, filters.hiddenTypes]);
  // Cluster names, map-style: a fixed on-screen size, placed at the first spot around the cluster (above, below,
  // beside, centre) that doesn't collide with a name already placed, preferring spots clear of cards. Bigger
  // clusters are placed first; a name with no free spot is left out (the legend still says what's what).
  const clusterSpot = useRef(new Map<string, number>());
  const drawClusters = useCallback(
    (ctx: CanvasRenderingContext2D, scale: number) => {
      const acc = new Map<string, { x: number; y: number; n: number; x1: number; x2: number; y1: number; y2: number }>();
      for (const n of graphData.nodes) {
        if (n.x == null || n.y == null || fixedInfo.hidden.has(n.id as string)) continue;
        const a = acc.get(n.group) ?? { x: 0, y: 0, n: 0, x1: Infinity, x2: -Infinity, y1: Infinity, y2: -Infinity };
        a.x += n.x;
        a.y += n.y;
        a.n++;
        a.x1 = Math.min(a.x1, n.x);
        a.x2 = Math.max(a.x2, n.x);
        a.y1 = Math.min(a.y1, n.y);
        a.y2 = Math.max(a.y2, n.y);
        acc.set(n.group, a);
      }
      type Box = { x1: number; x2: number; y1: number; y2: number };
      const fs = 11 / scale;
      const gap = 6 / scale;
      const margin = 5 / scale;
      const nodeLabel = settings.labels && scale > 0.7 ? 16 / scale : 0;
      const placed: Box[] = [];
      const hits = (b: Box) => placed.some((p) => p.x1 < b.x2 + margin && b.x1 < p.x2 + margin && p.y1 < b.y2 + margin && b.y1 < p.y2 + margin);
      // what each card occupies: its mark, plus its title underneath when titles are showing
      const cards: Box[] = [];
      let gx = 0;
      let gy = 0;
      for (const n of graphData.nodes) {
        if (n.x == null || n.y == null || fixedInfo.hidden.has(n.id as string)) continue;
        gx += n.x;
        gy += n.y;
        const hw = nodeLabel ? Math.max(R, (Math.min(n.title.length, 26) * 5.6) / scale / 2) : R;
        cards.push({ x1: n.x - hw, x2: n.x + hw, y1: n.y - R, y2: n.y + R + nodeLabel });
      }
      if (cards.length) {
        gx /= cards.length;
        gy /= cards.length;
      }
      const covers = (b: Box) => {
        let c = 0;
        for (const k of cards) if (k.x1 < b.x2 && b.x1 < k.x2 && k.y1 < b.y2 && b.y1 < k.y2) c++;
        return c;
      };
      ctx.save();
      ctx.font = `600 ${fs}px "Inter Tight", ui-sans-serif, sans-serif`;
      if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${fs * 0.1}px`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.lineJoin = "round";
      ctx.lineWidth = 4 / scale;
      ctx.globalAlpha = lit ? 0.3 : 0.9;
      ctx.strokeStyle = withAlpha(ink.surface, 0.9);
      for (const g of groupsVisible) {
        const a = acc.get(g.key);
        if (!a || a.n < 2) continue;
        const text = g.label.toUpperCase();
        const half = ctx.measureText(text).width / 2;
        const cx = a.x / a.n;
        const cy = a.y / a.n;
        // just outside the cluster, on the side facing away from the middle of the whole graph
        const ox = cx - gx;
        const oy = cy - gy;
        const olen = Math.hypot(ox, oy) || 1;
        const reach = Math.hypot(a.x2 - a.x1, a.y2 - a.y1) / 2 + R + gap + fs;
        const spots = [
          { x: cx, y: a.y1 - R - gap - fs / 2 },
          { x: cx + (ox / olen) * (reach + half * Math.abs(ox / olen)), y: cy + (oy / olen) * reach },
          { x: cx, y: a.y2 + R + nodeLabel + gap + fs / 2 },
          { x: a.x1 - R - gap - half, y: cy },
          { x: a.x2 + R + gap + half, y: cy },
          { x: cx, y: cy },
        ];
        const last = clusterSpot.current.get(g.key);
        let best = -1;
        let bestScore = Infinity;
        spots.forEach((sp, i) => {
          const box = { x1: sp.x - half, x2: sp.x + half, y1: sp.y - fs / 2, y2: sp.y + fs / 2 };
          if (hits(box)) return;
          // fewer cards covered wins; ties go to the earlier spot, and the spot used last frame is sticky
          const score = covers(box) * 10 + i - (i === last ? 6 : 0);
          if (score < bestScore) {
            bestScore = score;
            best = i;
          }
        });
        if (best < 0) {
          clusterSpot.current.delete(g.key);
          continue;
        }
        clusterSpot.current.set(g.key, best);
        const sp = spots[best];
        placed.push({ x1: sp.x - half, x2: sp.x + half, y1: sp.y - fs / 2, y2: sp.y + fs / 2 });
        ctx.strokeText(text, sp.x, sp.y);
        ctx.fillStyle = ink.dark ? g.color : mixHex(g.color, ink.text, 0.35);
        ctx.fillText(text, sp.x, sp.y);
      }
      ctx.restore();
    },
    [graphData, groupsVisible, R, ink, lit, settings.labels, fixedInfo],
  );

  // Clusters layout: a soft shaded island behind each type (a hull, widened by a round-jointed stroke).
  const drawHulls = useCallback(
    (ctx: CanvasRenderingContext2D, scale: number) => {
      const pts = new Map<string, Array<[number, number]>>();
      for (const n of graphData.nodes) if (n.x != null && n.y != null) (pts.get(n.group) ?? pts.set(n.group, []).get(n.group)!).push([n.x, n.y]);
      ctx.save();
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      for (const g of groupsVisible) {
        const h = hull(pts.get(g.key) ?? []);
        if (!h.length) continue;
        const pad = R * 3.2 + (settings.labels ? 8 : 0);
        ctx.beginPath();
        h.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
        ctx.closePath();
        ctx.fillStyle = ctx.strokeStyle = withAlpha(g.color, ink.dark ? 0.07 : 0.09);
        ctx.lineWidth = pad * 2;
        ctx.stroke();
        ctx.fill();
      }
      ctx.restore();
    },
    [graphData, groupsVisible, R, ink, settings.labels],
  );

  // Timeline layout: year lines and labels behind the cards.
  const drawAxis = useCallback(
    (ctx: CanvasRenderingContext2D, scale: number, axis: Axis) => {
      const minPx = 90 / scale;
      const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000, 10000].find((s) => s * axis.pxPerYear >= minPx) ?? 10000;
      ctx.save();
      ctx.font = `500 ${10.5 / scale}px "Inter Tight", ui-sans-serif, sans-serif`;
      ctx.textAlign = "center";
      ctx.textBaseline = "bottom";
      for (let y = Math.ceil(axis.from / step) * step; y <= axis.to + 1e-9; y += step) {
        const x = axis.x0 + (y - axis.from) * axis.pxPerYear;
        ctx.strokeStyle = withAlpha(ink.text, 0.08);
        ctx.lineWidth = 1 / scale;
        ctx.beginPath();
        ctx.moveTo(x, axis.top);
        ctx.lineTo(x, axis.bottom);
        ctx.stroke();
        ctx.fillStyle = withAlpha(ink.text, 0.55);
        ctx.fillText(String(Math.round(y)), x, axis.top - 4 / scale);
      }
      ctx.restore();
    },
    [ink],
  );

  // Once per frame: ease link alphas / card presence towards their targets, and draw what sits behind the
  // cards (island shading, the date scale). Cluster names go on top, after.
  const lastFrame = useRef(0);
  const framePre = useCallback(
    (ctx: CanvasRenderingContext2D, scale: number) => {
      if (layoutId === "clusters" && params.shade) drawHulls(ctx, scale);
      if (layoutId === "timeline" && fixedInfo.axis) drawAxis(ctx, scale, fixedInfo.axis);
      const now = performance.now();
      const k = Math.min(100, now - (lastFrame.current || now)) / FADE_MS;
      lastFrame.current = now;
      for (const l of graphData.links) {
        const goal = l.__on === false ? 0 : 1;
        const a = l.__a ?? goal;
        l.__a = a < goal ? Math.min(goal, a + k) : Math.max(goal, a - k);
      }
      for (const n of graphData.nodes) {
        const goal = n.__live === false ? 0 : 1;
        const d = n.__d ?? goal;
        n.__d = d < goal ? Math.min(goal, d + k) : Math.max(goal, d - k);
      }
    },
    [graphData, layoutId, params, drawHulls, drawAxis, fixedInfo],
  );

  // ─── Layout engine ────────────────────────────────────────────────────
  // Force layouts shape the live simulation; fixed ones compute every card's spot and glide the cards there
  // (a "tween" force eases the pinned positions over GLIDE_MS while the simulation ticks), then hold them.
  const fgRef = useRef<ForceGraphMethods<N, L> | undefined>(undefined);
  const fitted = useRef(false);
  const fixedRef = useRef<FixedResult | null>(null);
  const layoutInput = useMemo<LayoutInput>(
    () => ({
      nodes: graphData.nodes as unknown as LayoutInput["nodes"],
      links: graphData.links as unknown as LayoutInput["links"],
      groups: groupsVisible.map((g) => g.key),
      relationships: ws.relationshipTypes,
      radius: R,
      labels: settings.labels,
      timeSpan: bounds,
      cardDates: data?.cardDates ?? null,
    }),
    [graphData, groupsVisible, ws.relationshipTypes, settings.labels, bounds, data?.cardDates],
  );
  const lastLayoutKey = useRef("");
  // the graph mounts once the library, its size and the data are all in, in whatever order they arrive
  const fgReady = !!FG && size.w > 0 && !!data?.nodes.length;
  useEffect(() => {
    const fg = fgRef.current;
    if (!fg) return;
    const sim = fg as unknown as Sim;
    // a new layout (or new settings) gets framed again once it settles
    const key = `${layoutId}:${paramsKey}`;
    if (key !== lastLayoutKey.current) {
      lastLayoutKey.current = key;
      userMoved.current = false;
    }
    if (def.mode === "force") {
      fixedRef.current = null;
      setFixedInfo((prev) => (prev.hidden.size || prev.axis || prev.focus ? { hidden: new Set() } : prev));
      for (const n of graphData.nodes) {
        const p = pins[n.id as string];
        n.fx = p ? p.x : undefined;
        n.fy = p ? p.y : undefined;
      }
      applyForceLayout(sim, layoutId, params, layoutInput);
      fg.d3ReheatSimulation();
      return;
    }
    const res = computeFixedLayout(layoutId, params, layoutInput);
    fixedRef.current = res;
    setFixedInfo({ hidden: res.hidden, axis: res.axis, focus: res.focus, treeLinks: res.treeLinks });
    clearForces(sim);
    const t0 = performance.now();
    const from = new Map(graphData.nodes.map((n) => [n.id as string, { x: n.x ?? 0, y: n.y ?? 0 }]));
    let nodes: N[] = [];
    const tween = Object.assign(
      () => {
        const k = Math.min(1, (performance.now() - t0) / GLIDE_MS);
        const e = 1 - (1 - k) ** 3;
        for (const n of nodes) {
          const to = res.targets.get(n.id as string);
          const f = from.get(n.id as string);
          if (!to || !f) {
            // left out: stays where it is
            n.fx = n.x;
            n.fy = n.y;
            continue;
          }
          n.fx = f.x + (to.x - f.x) * e;
          n.fy = f.y + (to.y - f.y) * e;
        }
      },
      { initialize: (ns: N[]) => void (nodes = ns) },
    );
    sim.d3Force("tween", tween as never);
    fg.d3ReheatSimulation();
    const timer = setTimeout(() => !userMoved.current && fitView(500), GLIDE_MS + 40);
    return () => clearTimeout(timer);
  }, [fgReady, graphData, layoutId, paramsKey, layoutInput]); // eslint-disable-line react-hooks/exhaustive-deps

  // Frame the graph in the space the overlays leave clear (legend on the right, time slider at the bottom).
  const legendRef = useRef<HTMLDivElement>(null);
  const sliderRef = useRef<HTMLDivElement>(null);
  const fitView = (ms: number) => {
    const fg = fgRef.current;
    const box = boxRef.current;
    // a fixed layout frames where the cards are going, not where they are mid-glide
    const targets = fixedRef.current ? [...fixedRef.current.targets].filter(([id]) => !hiddenRef.current.has(id)).map(([, p]) => p) : null;
    const bb = targets?.length
      ? { x: [Math.min(...targets.map((p) => p.x)), Math.max(...targets.map((p) => p.x))], y: [Math.min(...targets.map((p) => p.y)), Math.max(...targets.map((p) => p.y))] }
      : fg?.getGraphBbox((n) => !hiddenRef.current.has(n.id as string));
    if (!fg || !box || !bb || !Number.isFinite(bb.x[0]) || !Number.isFinite(bb.y[0])) return;
    const W = box.clientWidth;
    const H = box.clientHeight;
    const legend = legendRef.current?.offsetParent ? legendRef.current.offsetWidth + 8 : 0;
    const top = compact ? 24 : 56;
    const right = 24 + legend;
    const bottom = 56 + (sliderRef.current ? sliderRef.current.offsetHeight + 8 : 0);
    const left = 24;
    const w = Math.max(80, W - left - right);
    const h = Math.max(80, H - top - bottom);
    const k = Math.min(3, Math.max(0.15, Math.min(w / Math.max(1, bb.x[1] - bb.x[0]), h / Math.max(1, bb.y[1] - bb.y[0]))));
    // centre the graph on the clear area, not the whole box
    const dx = left + w / 2 - W / 2;
    const dy = top + h / 2 - H / 2;
    fg.zoom(k, ms);
    fg.centerAt((bb.x[0] + bb.x[1]) / 2 - dx / k, (bb.y[0] + bb.y[1]) / 2 - dy / k, ms);
  };
  const zoomToFit = () => fitView(500);
  // The layout keeps settling after the first stop (forces re-apply), so keep framing it until the user moves the view.
  const userMoved = useRef(false);

  // A big resize (e.g. going fullscreen) re-frames the graph; small ones leave the view alone.
  const fittedSize = useRef({ w: 0, h: 0 });
  const refitTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const prev = fittedSize.current;
    if (!size.w || !size.h) return;
    if (!prev.w) {
      fittedSize.current = size;
      return;
    }
    const change = Math.abs(size.w * size.h - prev.w * prev.h) / (prev.w * prev.h);
    // settle-then-fit: follow-up resizes (however small) push a pending refit back instead of dropping it
    if (change < 0.25 && !refitTimer.current) return;
    if (change >= 0.25) fittedSize.current = size;
    if (refitTimer.current) clearTimeout(refitTimer.current);
    refitTimer.current = setTimeout(() => {
      refitTimer.current = null;
      userMoved.current = false;
      fitView(400);
    }, 80);
  }, [size]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => void (refitTimer.current && clearTimeout(refitTimer.current)), []);

  // Wheel inside a scrolling page: say how to zoom instead of hijacking the scroll.
  const [zoomHint, setZoomHint] = useState(false);
  const hintTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onWheel = (e: React.WheelEvent) => {
    if (!wheelZoomNeedsModifier || e.ctrlKey || e.metaKey) {
      userMoved.current = true;
      return;
    }
    setZoomHint(true);
    if (hintTimer.current) clearTimeout(hintTimer.current);
    hintTimer.current = setTimeout(() => setZoomHint(false), 1400);
  };
  useEffect(() => () => void (hintTimer.current && clearTimeout(hintTimer.current)), []);
  const modKey = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform) ? "⌘" : "Ctrl";

  // ─── Search (full chrome) ─────────────────────────────────────────────
  const [q, setQ] = useState("");
  const find = () => {
    const needle = q.trim().toLowerCase();
    const n = needle && graphData.nodes.find((x) => x.title.toLowerCase().includes(needle));
    if (!n || n.x == null) return;
    fgRef.current?.centerAt(n.x, n.y, 600);
    fgRef.current?.zoom(2.6, 600);
    setFlash(n.id as string);
    setTimeout(() => setFlash(null), 2200);
  };

  const empty = data && data.nodes.length === 0;
  const pinnedCount = Object.keys(pins).length;

  const toggleGroup = (key: string) =>
    setFilters({ hiddenTypes: filters.hiddenTypes.includes(key) ? filters.hiddenTypes.filter((k) => k !== key) : [...filters.hiddenTypes, key] });

  const controls = (
    <SettingsPanel
      groups={allGroups}
      filters={filters}
      settings={settings}
      setFilters={setFilters}
      toggleGroup={toggleGroup}
      setSettings={setSettings}
      pinnedCount={pinnedCount}
      unpinAll={() => {
        setPins({});
        fgRef.current?.d3ReheatSimulation();
      }}
    />
  );

  const slider =
    timeOn && bounds && !empty ? (
      <TimeSlider
        index={temporal.index}
        granularity={temporal.granularity}
        bounds={bounds}
        value={pos}
        compact={compact}
        speed={settings.temporalSpeed ?? 0}
        onSpeedChange={(s) => setSettings({ temporalSpeed: s })}
        onScrub={setLivePos}
        onCommit={(p) => {
          setLivePos(p);
          setSettings({ temporalPosition: p });
        }}
        onBusyChange={setScrubbing}
      />
    ) : null;

  return (
    <div
      ref={boxRef}
      onWheel={onWheel}
      onPointerDown={(e) => e.target instanceof HTMLCanvasElement && (userMoved.current = true)}
      onPointerMove={(e) => {
        if (!hoverNode) return;
        const r = e.currentTarget.getBoundingClientRect();
        setPointer({ x: e.clientX - r.left, y: e.clientY - r.top });
      }}
      onPointerLeave={() => setPointer(null)}
      className="relative h-full w-full overflow-hidden" style={{ height: height ?? "100%" }}>
      <div ref={iconHost} style={{ display: "none" }} aria-hidden>
        {iconNames.map((n) => (
          <span key={n} data-icon={n}>
            <Icon name={n} size={24} color="#ffffff" strokeWidth={2} />
          </span>
        ))}
      </div>

      {FG && size.w > 0 && !empty && (
        <FG
          ref={fgRef}
          width={size.w}
          height={size.h}
          graphData={graphData}
          backgroundColor="rgba(0,0,0,0)"
          nodeId="id"
          nodeLabel={() => ""}
          nodeCanvasObject={drawNode}
          nodePointerAreaPaint={paintArea}
          autoPauseRedraw={!(timeOn && (scrubbing || fading))}
          linkVisibility={(l: L) => (l.__a ?? 1) > 0.02 && !isHidden(endId(l.source)) && !isHidden(endId(l.target))}
          linkColor={(l: L) =>
            withAlpha(
              tone(l.color),
              (l.__a ?? 1) *
                (linkLit(l) ? 0.9 : lit ? 0.05 : l.kind === "mention" ? 0.2 : 0.45) *
                // Clusters: the links between islands recede so the islands read; hover still lights them
                (layoutId === "clusters" && !linkLit(l) && (l.source as N).group !== (l.target as N).group ? 0.35 : 1) *
                // Focus / hierarchy: the links that form the tree stay; the rest recede
                ((layoutId === "focus" || layoutId === "hierarchy") && !linkLit(l) && fixedInfo.treeLinks && !fixedInfo.treeLinks.has(`${endId(l.source)}|${endId(l.target)}`) ? 0.25 : 1) *
                // Timeline: it's about when, so links stay in the background until a card is hovered
                (layoutId === "timeline" && !linkLit(l) ? 0.3 : 1),
            )
          }
          linkWidth={(l: L) => (linkLit(l) ? 2 : 1)}
          linkLineDash={(l: L) => l.dash}
          linkCurvature={(l: L) => l.curv}
          linkDirectionalArrowLength={(l: L) => (l.kind === "mention" ? 0 : 3)}
          linkDirectionalArrowRelPos={0.92}
          linkCanvasObjectMode={() => "after"}
          linkCanvasObject={drawLinkLabel}
          linkHoverPrecision={6}
          onRenderFramePre={framePre}
          onRenderFramePost={drawClusters}
          cooldownTicks={140}
          warmupTicks={40}
          d3VelocityDecay={0.32}
          enableZoomInteraction={wheelZoomNeedsModifier ? (e: MouseEvent) => e.ctrlKey || e.metaKey : true}
          minZoom={0.15}
          maxZoom={8}
          onEngineStop={() => {
            // a fixed layout's glide can outlast the simulation (slow frames): land every card on its spot
            const res = fixedRef.current;
            if (res)
              for (const n of graphData.nodes) {
                const to = res.targets.get(n.id as string);
                if (to) (n.fx = to.x), (n.fy = to.y), (n.x = to.x), (n.y = to.y);
              }
            if ((!fitted.current || !userMoved.current) && graphData.nodes.length) {
              fitted.current = true;
              zoomToFit();
            }
          }}
          onNodeHover={(n: N | null) => {
            setHoverNode(n ? (n.id as string) : null);
            if (boxRef.current) boxRef.current.style.cursor = n ? "pointer" : "";
          }}
          onLinkHover={(l: L | null) => setHoverLink(l)}
          onNodeClick={(n: N) => (layoutId === "focus" && params.clickRefocus ? setLayoutParam("card", n.id as string) : onOpen?.(n.id as string))}
          enableNodeDrag={def.mode === "force"}
          onNodeRightClick={(n: N) => {
            if (!pins[n.id as string]) return;
            const next = { ...pins };
            delete next[n.id as string];
            setPins(next);
            n.fx = undefined;
            n.fy = undefined;
            fgRef.current?.d3ReheatSimulation();
          }}
          onNodeDrag={() => !draggingNode && setDraggingNode(true)}
          onNodeDragEnd={(n: N) => {
            setDraggingNode(false);
            n.fx = n.x;
            n.fy = n.y;
            setPins({ ...pins, [n.id as string]: { x: Math.round(n.x ?? 0), y: Math.round(n.y ?? 0) } });
          }}
        />
      )}

      {empty && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center p-6 text-center">
          <div>
            <Icon name="waypoints" size={26} className="mx-auto mb-3 text-muted" />
            <div className="text-sm font-medium text-fg/80">{t("views.graph.emptyTitle")}</div>
            <div className="mt-1 text-xs text-muted">{t("views.graph.emptyHint")}</div>
          </div>
        </div>
      )}
      {!data && <div className="pointer-events-none absolute inset-0 grid place-items-center text-xs text-muted">{t("views.graph.loading")}</div>}

      <div className="absolute top-2 left-2 z-10 flex items-center gap-1.5">
        {!compact && (
          <form
            className="panel flex h-9 items-center gap-1.5 rounded-xl pr-1 pl-2.5"
            onSubmit={(e) => {
              e.preventDefault();
              find();
            }}
          >
            <Icon name="search" size={14} className="text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("views.graph.findPlaceholder")} className="h-7 w-40 border-0 bg-transparent px-0 focus:bg-transparent" />
          </form>
        )}
        <Popover>
          <PopoverTrigger asChild>
            <button
              aria-label={t("graphLayout.button")}
              className="panel flex h-9 max-w-56 items-center gap-2 rounded-xl px-2.5 text-xs text-fg/85 transition hover:text-fg data-[state=open]:text-fg"
            >
              <Icon name={def.icon} size={14} className="shrink-0 text-accent" />
              {!compact && (
                <span className="min-w-0 truncate">
                  {activePreset ? activePreset.name : t(def.label)}
                  {activePreset && presetModified && <span className="text-muted"> *</span>}
                </span>
              )}
              <Icon name="chevron-down" size={13} className="shrink-0 text-muted" />
            </button>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="start" className="w-[min(600px,calc(100vw-2rem))]">
            <LayoutPanel
              layout={layoutId}
              params={params}
              hasDates={hasDates}
              onLayout={(id) => setSettings({ layout: id })}
              onParam={setLayoutParam}
              onReset={() => setSettings({ layoutParams: { ...settings.layoutParams, [layoutId]: {} } })}
              cards={graphData.nodes.filter((n) => n.kind === "card").map((n) => ({ id: n.id as string, title: n.title, color: n.color }))}
              relationships={ws.relationshipTypes}
              presets={presets}
              activePresetId={activePreset?.id ?? null}
              modified={presetModified}
              canEdit={ws.canEdit}
              onApplyPreset={applyPreset}
              onSavePreset={savePreset}
              onUpdatePreset={updatePreset}
              onRenamePreset={renamePreset}
              onDeletePreset={deletePreset}
            />
          </PopoverContent>
        </Popover>
      </div>

      {/* Focus layout: who's in the middle, with a way to open them (clicking a card re-centres instead). */}
      {layoutId === "focus" && fixedInfo.focus && ws.docById.get(fixedInfo.focus) && !compact && (
        <div className="panel absolute top-13 left-2 z-10 flex h-8 max-w-[min(360px,calc(100%-1rem))] items-center gap-2 rounded-xl pr-1 pl-2.5 text-xs">
          <span className="shrink-0 text-muted">{t("graphLayout.centredOn")}</span>
          <span className="min-w-0 truncate font-medium">{ws.docById.get(fixedInfo.focus)!.title}</span>
          <button onClick={() => onOpen?.(fixedInfo.focus!)} className="flex h-6 shrink-0 items-center gap-1 rounded-lg px-2 text-accent hover:bg-accent/10">
            {t("graphLayout.open")}
            <Icon name="arrow-up-right" size={12} />
          </button>
        </div>
      )}
      {!compact && allGroups.length > 1 && (
        <div ref={legendRef} className="panel absolute top-2 right-2 z-10 hidden max-h-[calc(100%-4.5rem)] w-48 flex-col overflow-y-auto rounded-xl p-1 scrollbar-thin sm:flex">
          {allGroups.map((g) => {
            const off = filters.hiddenTypes.includes(g.key);
            return (
              <button
                key={g.key}
                aria-pressed={!off}
                onClick={() => toggleGroup(g.key)}
                className={cn("flex h-7 shrink-0 items-center gap-2 rounded-lg px-2 text-left text-xs transition hover:bg-white/10", off ? "text-muted opacity-55" : "text-fg/85")}
              >
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: off ? "transparent" : g.color, boxShadow: `inset 0 0 0 1.5px ${g.color}` }} />
                <span className="min-w-0 flex-1 truncate">{g.label}</span>
                <span className="text-[10.5px] text-muted tabular-nums">{g.count}</span>
              </button>
            );
          })}
        </div>
      )}
      <div className="panel absolute bottom-2 left-2 z-10 flex h-9 items-center gap-0.5 rounded-xl px-1">
        <Popover>
          <PopoverTrigger asChild>
            <button aria-label={t("views.graph.filtersAndSettings")} className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs text-fg/80 hover:bg-white/10 hover:text-fg">
              <Icon name="sliders-horizontal" size={14} />
              {!compact && t("views.graph.filters")}
              {filters.hiddenTypes.length > 0 && (
                <span className="rounded bg-accent/25 px-1 text-[10px] text-accent">{t("views.graph.hiddenCount", { count: filters.hiddenTypes.length })}</span>
              )}
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" align="start" className="w-72">
            {controls}
          </PopoverContent>
        </Popover>
        <Tooltip content={t("views.canvas.zoomOut")}>
          <button aria-label={t("views.canvas.zoomOut")} onClick={() => fgRef.current?.zoom((fgRef.current?.zoom() ?? 1) / 1.4, 250)} className="grid h-7 w-7 place-items-center rounded-lg text-fg/80 hover:bg-white/10">
            <Icon name="minus" size={14} />
          </button>
        </Tooltip>
        <Tooltip content={t("views.canvas.zoomIn")}>
          <button aria-label={t("views.canvas.zoomIn")} onClick={() => fgRef.current?.zoom((fgRef.current?.zoom() ?? 1) * 1.4, 250)} className="grid h-7 w-7 place-items-center rounded-lg text-fg/80 hover:bg-white/10">
            <Icon name="plus" size={14} />
          </button>
        </Tooltip>
        <Tooltip content={t("views.canvas.zoomToFit")}>
          <button aria-label={t("views.canvas.zoomToFit")} onClick={zoomToFit} className="grid h-7 w-7 place-items-center rounded-lg text-fg/80 hover:bg-white/10">
            <Icon name="scan" size={14} />
          </button>
        </Tooltip>
        {!compact && data && (
          <span className="px-2 text-[11px] text-muted">
            {t("views.graph.stats", {
              nodes: t("views.graph.nodeCount", { count: graphData.nodes.length }),
              links: activeLinks ? t("views.graph.activeLinks", { count: activeLinks.size }) : t("views.graph.linkCount", { count: graphData.links.length }),
            })}
          </span>
        )}
      </div>
      {slider && (
        <div ref={sliderRef} className={cn("absolute z-10", compact ? "right-2 bottom-12 left-2" : "bottom-13 left-1/2 w-[min(760px,calc(100%-1rem))] -translate-x-1/2")}>
          {slider}
        </div>
      )}

      {hoverNode && pointer && !draggingNode && !isHidden(hoverNode) && (() => {
        const n = graphData.nodes.find((x) => x.id === hoverNode);
        const look = n && coverLooks.get(n.id as string);
        return n ? (
          <HoverCard
            node={{ id: n.id as string, title: n.title, kind: n.kind, typeId: n.typeId, color: n.color, icon: n.icon, coverUrl: look?.url ?? n.coverUrl, coverFocus: look?.focus ?? null, properties: n.properties }}
            at={pos}
            x={pointer.x}
            y={pointer.y}
            boxW={size.w}
            boxH={size.h}
          />
        ) : null;
      })()}

      {zoomHint && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 z-20 flex -translate-y-1/2 justify-center animate-fade-in">
          <span className="panel-raised rounded-lg px-3 py-1.5 text-xs text-fg/85">{t("views.graph.zoomHint", { key: modKey })}</span>
        </div>
      )}
    </div>
  );
}

function SettingsPanel({
  groups,
  filters,
  settings,
  setFilters,
  toggleGroup,
  setSettings,
  pinnedCount,
  unpinAll,
}: {
  groups: Group[];
  filters: GraphFilters;
  settings: GraphSettings;
  setFilters: (p: Partial<GraphFilters>) => void;
  toggleGroup: (key: string) => void;
  setSettings: (p: Partial<GraphSettings>) => void;
  pinnedCount: number;
  unpinAll: () => void;
}) {
  const t = useT();
  const hidden = new Set(filters.hiddenTypes);
  const label = "mb-1.5 text-[11px] font-medium tracking-wide text-muted uppercase";
  return (
    <div className="space-y-3 text-[13px]">
      <div>
        <div className="flex items-center justify-between">
          <div className={label}>{t("views.graph.types")}</div>
          {hidden.size > 0 && (
            <button onClick={() => setFilters({ hiddenTypes: [] })} className="text-[11px] text-accent hover:underline">
              {t("views.graph.showAll")}
            </button>
          )}
        </div>
        <div className="max-h-44 space-y-0.5 overflow-y-auto scrollbar-thin">
          {groups.map((g) => (
            <button
              key={g.key}
              onClick={() => toggleGroup(g.key)}
              className={cn("flex h-7 w-full items-center gap-2 rounded-md px-1.5 hover:bg-white/5", hidden.has(g.key) && "opacity-45")}
            >
              <span className="h-2.5 w-2.5 rounded-full" style={{ background: g.color }} />
              <Icon name={g.icon} size={13} className="text-muted" />
              <span className="flex-1 truncate text-left">{g.label}</span>
              <span className="text-[11px] text-muted">{g.count}</span>
              <Icon name={hidden.has(g.key) ? "eye-off" : "eye"} size={13} className="text-muted" />
            </button>
          ))}
          {!groups.length && <div className="py-2 text-xs text-muted">{t("views.graph.noCardsYet")}</div>}
        </div>
        <Row label={t("views.graph.hideUnlinked")}>
          <Switch checked={!!filters.hideIsolated} onCheckedChange={(v) => setFilters({ hideIsolated: v })} />
        </Row>
      </div>
      <div className="border-t border-line pt-3">
        <div className={label}>{t("views.graph.display")}</div>
        <Row label={t("views.graph.labels")}>
          <Switch checked={settings.labels} onCheckedChange={(v) => setSettings({ labels: v })} />
        </Row>
        <Row label={t("views.graph.mentions")}>
          <Switch checked={settings.mentions !== false} onCheckedChange={(v) => setSettings({ mentions: v })} />
        </Row>
        <Row label={t("views.graph.treeLinks")}>
          <Switch checked={settings.trees} onCheckedChange={(v) => setSettings({ trees: v })} />
        </Row>
        <Row label={t("views.graph.placements")}>
          <Switch checked={settings.placements} onCheckedChange={(v) => setSettings({ placements: v })} />
        </Row>
        {pinnedCount > 0 && (
          <button onClick={unpinAll} className="mt-1 flex items-center gap-1.5 text-[12px] text-muted hover:text-fg">
            <Icon name="pin-off" size={12} /> {t("views.graph.unpinNodes", { count: pinnedCount })}
          </button>
        )}
        <p className="mt-2 text-[11px] leading-snug text-muted">{t("views.graph.pinHint")}</p>
      </div>
    </div>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <label className="flex min-h-8 items-center justify-between gap-3">
      <span className="text-fg/85">{label}</span>
      {children}
    </label>
  );
}
