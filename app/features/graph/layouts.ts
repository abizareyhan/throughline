// World-graph layouts: what each one is, the settings it exposes, and the maths behind it.
//
// Two kinds:
//  - "force" layouts shape a live d3 simulation (cards keep settling, and can be dragged and pinned)
//  - "fixed" layouts compute a position for every card; the graph glides the cards there and holds them
//
// Everything here is pure (no React, no canvas), so it can be reasoned about and tested on its own.
import { forceCollide, forceX, forceY, type Force } from "d3-force";
import type { MessageKey } from "~/i18n/core";
import { layeredLayout } from "~/lib/graph-layout";

export type GraphLayout = "organic" | "spread" | "clusters" | "focus" | "ring" | "hierarchy" | "columns" | "timeline";
export type ParamValue = number | boolean | string | null;
export type LayoutParams = Record<string, ParamValue>;

export type ParamDef =
  | { key: string; kind: "range"; min: number; max: number; step?: number; default: number; label: MessageKey; hint?: MessageKey; unit?: "%" | "px" | "×" }
  | { key: string; kind: "toggle"; default: boolean; label: MessageKey; hint?: MessageKey }
  | { key: string; kind: "choice"; default: string; label: MessageKey; hint?: MessageKey; options: Array<{ value: string; label: MessageKey }> }
  /** A card from the graph (null = let the layout pick). */
  | { key: string; kind: "card"; default: null; label: MessageKey; hint?: MessageKey }
  /** "auto", "all", "references" or a relationship type id. */
  | { key: string; kind: "relationship"; default: string; label: MessageKey; hint?: MessageKey };

export interface LayoutDef {
  id: GraphLayout;
  icon: string;
  label: MessageKey;
  desc: MessageKey;
  mode: "force" | "fixed";
  /** Needs dates: offered in worlds with periods or timeline documents. */
  needsDates?: boolean;
  params: ParamDef[];
}

export const LAYOUTS: LayoutDef[] = [
  {
    id: "organic",
    icon: "waypoints",
    label: "graphLayout.organic",
    desc: "graphLayout.organicDesc",
    mode: "force",
    params: [
      { key: "linkDistance", kind: "range", min: 20, max: 240, default: 70, unit: "px", label: "graphLayout.p.linkDistance" },
      { key: "repulsion", kind: "range", min: 20, max: 600, default: 160, label: "graphLayout.p.repulsion" },
      { key: "weighLinks", kind: "toggle", default: true, label: "graphLayout.p.weighLinks", hint: "graphLayout.p.weighLinksHint" },
      { key: "groupPull", kind: "range", min: 0, max: 100, default: 35, unit: "%", label: "graphLayout.p.groupPull", hint: "graphLayout.p.groupPullHint" },
      { key: "hubRoom", kind: "range", min: 0, max: 100, default: 50, unit: "%", label: "graphLayout.p.hubRoom", hint: "graphLayout.p.hubRoomHint" },
      { key: "gravity", kind: "range", min: 0, max: 100, default: 10, unit: "%", label: "graphLayout.p.gravity", hint: "graphLayout.p.gravityHint" },
      { key: "avoidOverlap", kind: "toggle", default: true, label: "graphLayout.p.avoidOverlap" },
    ],
  },
  {
    id: "spread",
    icon: "orbit",
    label: "graphLayout.spread",
    desc: "graphLayout.spreadDesc",
    mode: "force",
    params: [
      { key: "scaling", kind: "range", min: 10, max: 400, default: 90, label: "graphLayout.p.scaling", hint: "graphLayout.p.scalingHint" },
      { key: "gravity", kind: "range", min: 0, max: 100, default: 30, unit: "%", label: "graphLayout.p.gravity", hint: "graphLayout.p.gravityHint" },
      { key: "linLog", kind: "toggle", default: true, label: "graphLayout.p.linLog", hint: "graphLayout.p.linLogHint" },
      { key: "dissuadeHubs", kind: "toggle", default: false, label: "graphLayout.p.dissuadeHubs", hint: "graphLayout.p.dissuadeHubsHint" },
      { key: "avoidOverlap", kind: "toggle", default: true, label: "graphLayout.p.avoidOverlap" },
    ],
  },
  {
    id: "clusters",
    icon: "boxes",
    label: "graphLayout.clusters",
    desc: "graphLayout.clustersDesc",
    mode: "force",
    params: [
      {
        key: "arrange",
        kind: "choice",
        default: "ring",
        label: "graphLayout.p.arrangeIslands",
        options: [
          { value: "ring", label: "graphLayout.o.ring" },
          { value: "grid", label: "graphLayout.o.grid" },
          { value: "row", label: "graphLayout.o.row" },
        ],
      },
      { key: "islandGap", kind: "range", min: 120, max: 900, default: 300, unit: "px", label: "graphLayout.p.islandGap" },
      { key: "tightness", kind: "range", min: 20, max: 160, default: 46, unit: "px", label: "graphLayout.p.tightness", hint: "graphLayout.p.tightnessHint" },
      { key: "crossPull", kind: "range", min: 0, max: 100, default: 10, unit: "%", label: "graphLayout.p.crossPull", hint: "graphLayout.p.crossPullHint" },
      { key: "shade", kind: "toggle", default: true, label: "graphLayout.p.shade" },
    ],
  },
  {
    id: "focus",
    icon: "locate-fixed",
    label: "graphLayout.focus",
    desc: "graphLayout.focusDesc",
    mode: "fixed",
    params: [
      { key: "card", kind: "card", default: null, label: "graphLayout.p.focusCard", hint: "graphLayout.p.focusCardHint" },
      { key: "depth", kind: "range", min: 1, max: 6, default: 3, label: "graphLayout.p.depth", hint: "graphLayout.p.depthHint" },
      { key: "ringGap", kind: "range", min: 60, max: 340, default: 150, unit: "px", label: "graphLayout.p.ringGap" },
      {
        key: "others",
        kind: "choice",
        default: "outer",
        label: "graphLayout.p.others",
        options: [
          { value: "outer", label: "graphLayout.o.outerRing" },
          { value: "hide", label: "graphLayout.o.hide" },
        ],
      },
      { key: "clickRefocus", kind: "toggle", default: true, label: "graphLayout.p.clickRefocus", hint: "graphLayout.p.clickRefocusHint" },
    ],
  },
  {
    id: "ring",
    icon: "circle-dashed",
    label: "graphLayout.ring",
    desc: "graphLayout.ringDesc",
    mode: "fixed",
    params: [
      {
        key: "order",
        kind: "choice",
        default: "type",
        label: "graphLayout.p.order",
        options: [
          { value: "type", label: "graphLayout.o.byType" },
          { value: "connections", label: "graphLayout.o.byConnections" },
          { value: "name", label: "graphLayout.o.byName" },
        ],
      },
      { key: "spacing", kind: "range", min: 50, max: 300, default: 100, unit: "%", label: "graphLayout.p.spacing" },
      { key: "typeGaps", kind: "toggle", default: true, label: "graphLayout.p.typeGaps" },
    ],
  },
  {
    id: "hierarchy",
    icon: "git-fork",
    label: "graphLayout.hierarchy",
    desc: "graphLayout.hierarchyDesc",
    mode: "fixed",
    params: [
      { key: "by", kind: "relationship", default: "auto", label: "graphLayout.p.arrangeBy", hint: "graphLayout.p.arrangeByHint" },
      {
        key: "direction",
        kind: "choice",
        default: "TB",
        label: "graphLayout.p.direction",
        options: [
          { value: "TB", label: "graphLayout.o.topDown" },
          { value: "BT", label: "graphLayout.o.bottomUp" },
          { value: "LR", label: "graphLayout.o.leftRight" },
          { value: "RL", label: "graphLayout.o.rightLeft" },
        ],
      },
      { key: "rankGap", kind: "range", min: 40, max: 320, default: 110, unit: "px", label: "graphLayout.p.rankGap" },
      { key: "nodeGap", kind: "range", min: 10, max: 200, default: 36, unit: "px", label: "graphLayout.p.nodeGap" },
      {
        key: "others",
        kind: "choice",
        default: "row",
        label: "graphLayout.p.unconnected",
        options: [
          { value: "row", label: "graphLayout.o.setAside" },
          { value: "hide", label: "graphLayout.o.hide" },
        ],
      },
    ],
  },
  {
    id: "columns",
    icon: "columns-3",
    label: "graphLayout.columns",
    desc: "graphLayout.columnsDesc",
    mode: "fixed",
    params: [
      {
        key: "sort",
        kind: "choice",
        default: "connections",
        label: "graphLayout.p.sort",
        options: [
          { value: "connections", label: "graphLayout.o.byConnections" },
          { value: "name", label: "graphLayout.o.byName" },
        ],
      },
      { key: "columnGap", kind: "range", min: 100, max: 500, default: 220, unit: "px", label: "graphLayout.p.columnGap" },
      { key: "rowGap", kind: "range", min: 24, max: 120, default: 44, unit: "px", label: "graphLayout.p.rowGap" },
      { key: "perColumn", kind: "range", min: 4, max: 80, default: 16, label: "graphLayout.p.perColumn" },
    ],
  },
  {
    id: "timeline",
    icon: "chart-gantt",
    label: "graphLayout.timeline",
    desc: "graphLayout.timelineDesc",
    mode: "fixed",
    needsDates: true,
    params: [
      {
        key: "source",
        kind: "choice",
        default: "both",
        label: "graphLayout.p.dateSource",
        hint: "graphLayout.p.dateSourceHint",
        options: [
          { value: "both", label: "graphLayout.o.bothSources" },
          { value: "timelines", label: "graphLayout.o.timelineDocs" },
          { value: "links", label: "graphLayout.o.linkPeriods" },
        ],
      },
      {
        key: "rows",
        kind: "choice",
        default: "type",
        label: "graphLayout.p.rows",
        options: [
          { value: "type", label: "graphLayout.o.rowPerType" },
          { value: "none", label: "graphLayout.o.oneRow" },
        ],
      },
      { key: "width", kind: "range", min: 400, max: 6000, step: 100, default: 1800, unit: "px", label: "graphLayout.p.width" },
      { key: "rowGap", kind: "range", min: 40, max: 260, default: 110, unit: "px", label: "graphLayout.p.laneGap" },
      {
        key: "undated",
        kind: "choice",
        default: "left",
        label: "graphLayout.p.undated",
        options: [
          { value: "left", label: "graphLayout.o.setAside" },
          { value: "hide", label: "graphLayout.o.hide" },
        ],
      },
      { key: "axis", kind: "toggle", default: true, label: "graphLayout.p.axis" },
    ],
  },
];

export const layoutDef = (id: GraphLayout | undefined | null) => LAYOUTS.find((l) => l.id === id) ?? LAYOUTS[0];

/** The layout actually in use: the timeline needs dates (periods or timeline documents). */
export const effectiveLayout = (id: GraphLayout | undefined | null, hasDates: boolean): GraphLayout => {
  const def = layoutDef(id);
  return def.needsDates && !hasDates ? "organic" : def.id;
};

/** A layout's settings: its defaults, overlaid with what was stored (unknown keys and bad types dropped). */
export function paramsFor(id: GraphLayout, stored: LayoutParams | undefined): LayoutParams {
  const out: LayoutParams = {};
  for (const p of layoutDef(id).params) {
    const v = stored?.[p.key];
    if (p.kind === "range") out[p.key] = typeof v === "number" && Number.isFinite(v) ? Math.min(p.max, Math.max(p.min, v)) : p.default;
    else if (p.kind === "toggle") out[p.key] = typeof v === "boolean" ? v : p.default;
    else if (p.kind === "choice") out[p.key] = typeof v === "string" && p.options.some((o) => o.value === v) ? v : p.default;
    else if (p.kind === "card") out[p.key] = typeof v === "string" ? v : null;
    else out[p.key] = typeof v === "string" && v ? v : p.default;
  }
  return out;
}

// ─── Inputs ─────────────────────────────────────────────────────────────

export interface LayoutNode {
  id: string;
  title: string;
  group: string;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
  fx?: number;
  fy?: number;
}
export interface LayoutLink {
  source: string | LayoutNode;
  target: string | LayoutNode;
  kind: string;
  label: string;
  /** When the link holds (fractional years); timeless = [-∞, ∞]. */
  ranges: Array<{ from: number; to: number }>;
}
export interface RelationshipInfo {
  id: string;
  name: string;
  inverseName: string | null;
}
export interface LayoutInput {
  nodes: LayoutNode[];
  links: LayoutLink[];
  /** Group keys, biggest first (the legend's order). */
  groups: string[];
  relationships: RelationshipInfo[];
  /** Card mark radius and whether titles are drawn under the marks (they need room). */
  radius: number;
  labels: boolean;
  /** Temporal worlds: the span of the world's periods (the timeline's scale covers at least this). */
  timeSpan?: { min: number; max: number } | null;
  /** When each card happens according to the world's timeline documents (fractional years). */
  cardDates?: Record<string, number> | null;
}

const idOf = (e: string | LayoutNode) => (typeof e === "string" ? e : e.id);

export function degrees(links: LayoutLink[]) {
  const d = new Map<string, number>();
  for (const l of links) {
    d.set(idOf(l.source), (d.get(idOf(l.source)) ?? 0) + 1);
    d.set(idOf(l.target), (d.get(idOf(l.target)) ?? 0) + 1);
  }
  return d;
}

/** Rough on-canvas width of a card with its title (titles are cut at 26 characters). */
const footprint = (n: LayoutNode, input: LayoutInput) => (input.labels ? Math.max(input.radius * 2, Math.min(n.title.length, 26) * 6.2) : input.radius * 2);

// ─── Force layouts ──────────────────────────────────────────────────────

/** The bits of force-graph's API the force layouts touch. */
export interface Sim {
  d3Force(name: string): unknown;
  d3Force(name: string, force: Force<any, any> | null): unknown;
}
type ManyBody = { strength(s: number | ((n: LayoutNode) => number)): ManyBody; distanceMax?(d: number): ManyBody };
type LinkForce = { distance(d: number | ((l: LayoutLink) => number)): LinkForce; strength(s: number | ((l: LayoutLink) => number)): LinkForce };

const KIND_PULL: Record<string, number> = { tree: 1, property: 0.6, mention: 0.18 };
const KIND_LENGTH: Record<string, number> = { tree: 0.8, property: 1, mention: 1.6 };

/** Anchor points for each group: evenly round a ring, on a grid, or in a row. */
function groupAnchors(groups: string[], gap: number, arrange: string) {
  const n = Math.max(1, groups.length);
  const out = new Map<string, { x: number; y: number }>();
  if (arrange === "grid") {
    const cols = Math.ceil(Math.sqrt(n));
    groups.forEach((g, i) => out.set(g, { x: ((i % cols) - (cols - 1) / 2) * gap, y: (Math.floor(i / cols) - (Math.ceil(n / cols) - 1) / 2) * gap }));
  } else if (arrange === "row") {
    groups.forEach((g, i) => out.set(g, { x: (i - (n - 1) / 2) * gap, y: 0 }));
  } else {
    // circumference ≈ gap per island
    const r = n < 2 ? 0 : Math.max(gap * 0.6, (gap * n) / (2 * Math.PI));
    groups.forEach((g, i) => out.set(g, { x: Math.cos((i / n) * Math.PI * 2 - Math.PI / 2) * r, y: Math.sin((i / n) * Math.PI * 2 - Math.PI / 2) * r }));
  }
  return out;
}

/** A force pulling each card towards its group's anchor. */
function anchorForce(anchors: Map<string, { x: number; y: number }>, strength: number): Force<LayoutNode, never> {
  let nodes: LayoutNode[] = [];
  const f = (alpha: number) => {
    for (const n of nodes) {
      const a = anchors.get(n.group);
      if (!a || n.x == null || n.y == null) continue;
      n.vx = (n.vx ?? 0) + (a.x - n.x) * strength * alpha;
      n.vy = (n.vy ?? 0) + (a.y - n.y) * strength * alpha;
    }
  };
  f.initialize = (ns: LayoutNode[]) => void (nodes = ns);
  return f as Force<LayoutNode, never>;
}

/** Shape a running simulation for a force layout. */
export function applyForceLayout(sim: Sim, id: GraphLayout, p: LayoutParams, input: LayoutInput) {
  const deg = degrees(input.links);
  const dOf = (n: LayoutNode) => deg.get(n.id) ?? 0;
  const minDeg = (l: LayoutLink) => Math.max(1, Math.min(deg.get(idOf(l.source)) ?? 1, deg.get(idOf(l.target)) ?? 1));
  const charge = sim.d3Force("charge") as ManyBody | undefined;
  const link = sim.d3Force("link") as LinkForce | undefined;
  const collide = (on: unknown) =>
    sim.d3Force("collide", on ? forceCollide<LayoutNode>((n) => (input.labels ? Math.max(input.radius * 1.6, footprint(n, input) * 0.42) : input.radius * 1.6)).strength(0.85).iterations(2) : null);
  sim.d3Force("tween", null);

  if (id === "spread") {
    // ForceAtlas-style: repulsion grows with how connected a card is, springs are short and (lin-log) soft,
    // and a degree-weighted gravity keeps loose parts from drifting off.
    const scaling = Number(p.scaling);
    charge?.strength((n) => -scaling * (1 + dOf(n) * 0.6));
    charge?.distanceMax?.(Infinity);
    link?.distance(p.linLog ? 22 : 40).strength((l) => {
      const base = p.linLog ? 0.9 / (1 + Math.log1p(minDeg(l))) : 1 / minDeg(l);
      return p.dissuadeHubs ? base / Math.sqrt(1 + (deg.get(idOf(l.source)) ?? 0)) : base;
    });
    const g = (Number(p.gravity) / 100) * 0.06;
    sim.d3Force("x", forceX<LayoutNode>(0).strength((n) => g * Math.min(3, 0.3 + dOf(n) * 0.15)));
    sim.d3Force("y", forceY<LayoutNode>(0).strength((n) => g * Math.min(3, 0.3 + dOf(n) * 0.15)));
    sim.d3Force("cluster", null);
    collide(p.avoidOverlap);
    return;
  }

  if (id === "clusters") {
    // One island per type: a strong pull to the island's anchor, tight springs inside it, and only a
    // faint pull along the links that cross between islands.
    const gap = Number(p.islandGap);
    const anchors = groupAnchors(input.groups, gap, String(p.arrange));
    const groupOf = new Map(input.nodes.map((n) => [n.id, n.group]));
    const same = (l: LayoutLink) => groupOf.get(idOf(l.source)) === groupOf.get(idOf(l.target));
    charge?.strength(-70);
    charge?.distanceMax?.(gap * 0.7);
    link?.distance((l) => (same(l) ? Number(p.tightness) : gap * 0.7)).strength((l) => (same(l) ? 0.7 / minDeg(l) : ((Number(p.crossPull) / 100) * 0.12) / minDeg(l)));
    sim.d3Force("cluster", anchorForce(anchors, 0.28));
    sim.d3Force("x", null);
    sim.d3Force("y", null);
    collide(true);
    return;
  }

  // organic: springs by kind (a relationship pulls harder and closer than a passing mention), busy cards
  // push harder so they get room, a gentle pull towards each type's corner, and no overlapping titles
  const ld = Number(p.linkDistance);
  const rep = Number(p.repulsion);
  const hub = Number(p.hubRoom) / 100;
  charge?.strength((n) => -rep * (1 + hub * Math.sqrt(dOf(n)) * 0.6));
  charge?.distanceMax?.(Infinity);
  link
    ?.distance((l) => ld * (p.weighLinks ? (KIND_LENGTH[l.kind] ?? 1.2) : 1))
    .strength((l) => (p.weighLinks ? (KIND_PULL[l.kind] ?? 0.3) : 1) / minDeg(l));
  const pull = Number(p.groupPull) / 100;
  sim.d3Force("cluster", pull > 0 ? anchorForce(groupAnchors(input.groups, 140 + 60 * input.groups.length * (0.5 + pull), "ring"), 0.18 * pull) : null);
  const g = (Number(p.gravity) / 100) * 0.08;
  sim.d3Force("x", g > 0 ? forceX<LayoutNode>(0).strength(g) : null);
  sim.d3Force("y", g > 0 ? forceY<LayoutNode>(0).strength(g) : null);
  collide(p.avoidOverlap);
}

/** Switch every force off (fixed layouts place the cards themselves). */
export function clearForces(sim: Sim) {
  (sim.d3Force("charge") as ManyBody | undefined)?.strength(0);
  (sim.d3Force("link") as LinkForce | undefined)?.strength(0);
  for (const name of ["cluster", "collide", "x", "y"]) sim.d3Force(name, null);
}

// ─── Fixed layouts ──────────────────────────────────────────────────────

export interface Axis {
  /** World x of `from`, and pixels per year. */
  x0: number;
  from: number;
  to: number;
  pxPerYear: number;
  top: number;
  bottom: number;
}
export interface FixedResult {
  targets: Map<string, { x: number; y: number }>;
  /** Cards the layout leaves out (e.g. too far from the focus). */
  hidden: Set<string>;
  /** Timeline: the date scale to draw. */
  axis?: Axis;
  /** Focus: the card in the middle. */
  focus?: string | null;
  /** Focus / hierarchy: the links that make up the tree ("a|b", both orders); the rest are drawn fainter. */
  treeLinks?: Set<string>;
}

export function computeFixedLayout(id: GraphLayout, p: LayoutParams, input: LayoutInput): FixedResult {
  switch (id) {
    case "focus":
      return focusLayout(p, input);
    case "ring":
      return ringLayout(p, input);
    case "hierarchy":
      return hierarchyLayout(p, input);
    case "columns":
      return columnsLayout(p, input);
    case "timeline":
      return timelineLayout(p, input);
    default:
      return { targets: new Map(), hidden: new Set() };
  }
}

function adjacency(input: LayoutInput) {
  const adj = new Map<string, Set<string>>(input.nodes.map((n) => [n.id, new Set()]));
  for (const l of input.links) {
    const a = idOf(l.source);
    const b = idOf(l.target);
    adj.get(a)?.add(b);
    adj.get(b)?.add(a);
  }
  return adj;
}

/** Radial tree around one card: rings by hops, each branch in its own wedge (sized by how much hangs off it). */
function focusLayout(p: LayoutParams, input: LayoutInput): FixedResult {
  const adj = adjacency(input);
  const deg = degrees(input.links);
  const byId = new Map(input.nodes.map((n) => [n.id, n]));
  const root = (typeof p.card === "string" && byId.has(p.card) ? p.card : null) ?? [...input.nodes].sort((a, b) => (deg.get(b.id) ?? 0) - (deg.get(a.id) ?? 0))[0]?.id;
  const targets = new Map<string, { x: number; y: number }>();
  const hidden = new Set<string>();
  if (!root) return { targets, hidden, focus: null };
  const maxDepth = Number(p.depth);
  // BFS tree (children ordered by group, then name, so like cards sit together)
  const depth = new Map([[root, 0]]);
  const children = new Map<string, string[]>();
  const queue = [root];
  while (queue.length) {
    const cur = queue.shift()!;
    const d = depth.get(cur)!;
    if (d >= maxDepth) continue;
    const next = [...(adj.get(cur) ?? [])]
      .filter((id) => !depth.has(id))
      .sort((a, b) => (byId.get(a)!.group + byId.get(a)!.title).localeCompare(byId.get(b)!.group + byId.get(b)!.title));
    for (const id of next) {
      depth.set(id, d + 1);
      queue.push(id);
    }
    children.set(cur, next);
  }
  const treeLinks = new Set<string>();
  for (const [parent, kids] of children) for (const k of kids) treeLinks.add(`${parent}|${k}`).add(`${k}|${parent}`);
  const leaves = new Map<string, number>();
  const countLeaves = (id: string): number => {
    const kids = children.get(id) ?? [];
    const n = kids.length ? kids.reduce((s, k) => s + countLeaves(k), 0) : 1;
    leaves.set(id, n);
    return n;
  };
  countLeaves(root);
  // ring radii: the gap, widened when a ring is too crowded for its cards
  const perRing = new Map<number, number>();
  for (const d of depth.values()) perRing.set(d, (perRing.get(d) ?? 0) + 1);
  const slot = input.radius * 2 + (input.labels ? 26 : 10);
  const radii: number[] = [0];
  for (let d = 1; d <= maxDepth + 1; d++) radii[d] = Math.max(radii[d - 1] + Number(p.ringGap), ((perRing.get(d) ?? 0) * slot) / (2 * Math.PI));
  const place = (id: string, a0: number, a1: number) => {
    const d = depth.get(id)!;
    const mid = (a0 + a1) / 2;
    targets.set(id, { x: Math.cos(mid) * radii[d], y: Math.sin(mid) * radii[d] });
    let from = a0;
    for (const k of children.get(id) ?? []) {
      const span = ((a1 - a0) * leaves.get(k)!) / Math.max(1, leaves.get(id)!);
      place(k, from, from + span);
      from += span;
    }
  };
  place(root, -Math.PI / 2, (Math.PI * 3) / 2);
  // everything else: an outer ring, or hidden
  const rest = input.nodes.filter((n) => !depth.has(n.id)).sort((a, b) => (a.group + a.title).localeCompare(b.group + b.title));
  if (p.others === "hide") for (const n of rest) hidden.add(n.id);
  else {
    const r = Math.max(radii[maxDepth + 1] + Number(p.ringGap) * 0.5, (rest.length * slot) / (2 * Math.PI));
    rest.forEach((n, i) => targets.set(n.id, { x: Math.cos((i / rest.length) * Math.PI * 2 - Math.PI / 2) * r, y: Math.sin((i / rest.length) * Math.PI * 2 - Math.PI / 2) * r }));
  }
  return { targets, hidden, focus: root, treeLinks };
}

/** Every card on one circle, grouped (with gaps) by type or ordered by connections / name. */
function ringLayout(p: LayoutParams, input: LayoutInput): FixedResult {
  const deg = degrees(input.links);
  const rank = new Map(input.groups.map((g, i) => [g, i]));
  const nodes = [...input.nodes].sort((a, b) =>
    p.order === "name"
      ? a.title.localeCompare(b.title)
      : p.order === "connections"
        ? (deg.get(b.id) ?? 0) - (deg.get(a.id) ?? 0) || a.title.localeCompare(b.title)
        : (rank.get(a.group) ?? 99) - (rank.get(b.group) ?? 99) || (deg.get(b.id) ?? 0) - (deg.get(a.id) ?? 0),
  );
  const gaps = p.typeGaps && p.order === "type";
  const slots: number[] = [];
  let s = 0;
  nodes.forEach((n, i) => {
    if (gaps && i > 0 && nodes[i - 1].group !== n.group) s += 1.5;
    slots.push(s++);
  });
  const total = Math.max(1, s + (gaps ? 1.5 : 0));
  const step = (input.radius * 2 + (input.labels ? 22 : 8)) * (Number(p.spacing) / 100);
  const r = Math.max(120, (total * step) / (2 * Math.PI));
  const targets = new Map<string, { x: number; y: number }>();
  nodes.forEach((n, i) => {
    const a = (slots[i] / total) * Math.PI * 2 - Math.PI / 2;
    targets.set(n.id, { x: Math.cos(a) * r, y: Math.sin(a) * r });
  });
  return { targets, hidden: new Set() };
}

/** Which links run "downwards" in a hierarchy, and in which direction. */
export function hierarchyEdges(by: string, input: LayoutInput) {
  const rels = new Map<string, { rel: RelationshipInfo; forward: boolean }>();
  for (const r of input.relationships) {
    rels.set(r.name.toLowerCase(), { rel: r, forward: true });
    if (r.inverseName) rels.set(r.inverseName.toLowerCase(), { rel: r, forward: false });
  }
  const pick = (mode: string) => {
    const out: Array<{ source: string; target: string }> = [];
    for (const l of input.links) {
      const s = idOf(l.source);
      const t = idOf(l.target);
      if (mode === "all") out.push({ source: s, target: t });
      else if (mode === "references") {
        if (l.kind === "property") out.push({ source: s, target: t });
      } else if (l.kind === "tree") {
        const hit = rels.get(l.label.toLowerCase());
        // "auto": relationships that have a direction (a name and an inverse, e.g. parent of / child of)
        const ok = mode === "auto" ? !!hit?.rel.inverseName : hit?.rel.id === mode;
        if (ok && hit) out.push(hit.forward ? { source: s, target: t } : { source: t, target: s });
      }
    }
    return out;
  };
  if (by !== "auto") return pick(by);
  const directed = pick("auto");
  if (directed.length) return directed;
  const refs = pick("references");
  return refs.length ? refs : pick("all");
}

/** Layered tree (dagre) along the chosen relationship; cards outside it set aside in a row, or hidden. */
function hierarchyLayout(p: LayoutParams, input: LayoutInput): FixedResult {
  const edges = hierarchyEdges(String(p.by), input);
  const inTree = new Set(edges.flatMap((e) => [e.source, e.target]));
  const treeLinks = new Set(edges.flatMap((e) => [`${e.source}|${e.target}`, `${e.target}|${e.source}`]));
  const dir = String(p.direction);
  const horizontal = dir === "LR" || dir === "RL";
  const h = input.radius * 2 + (input.labels ? 18 : 4);
  const nodes = input.nodes.filter((n) => inTree.has(n.id)).map((n) => ({ id: n.id, width: footprint(n, input), height: h }));
  const { positions } = layeredLayout(nodes, edges, { direction: horizontal ? "LR" : "TB", rankSep: Number(p.rankGap), nodeSep: Number(p.nodeGap) });
  const targets = new Map<string, { x: number; y: number }>();
  let maxMain = 0;
  let minCross = Infinity;
  let maxCross = -Infinity;
  for (const n of nodes) {
    const pos = positions[n.id];
    if (!pos) continue;
    // centre of the card's box; the mark sits at the top, its title under it
    let x = pos.x + n.width / 2;
    let y = pos.y + input.radius;
    if (dir === "BT") y = -y;
    if (dir === "RL") x = -x;
    targets.set(n.id, { x, y });
    maxMain = Math.max(maxMain, Math.abs(horizontal ? x : y));
    minCross = Math.min(minCross, horizontal ? y : x);
    maxCross = Math.max(maxCross, horizontal ? y : x);
  }
  const hidden = new Set<string>();
  const rest = input.nodes.filter((n) => !inTree.has(n.id)).sort((a, b) => (a.group + a.title).localeCompare(b.group + b.title));
  if (p.others === "hide") for (const n of rest) hidden.add(n.id);
  else if (rest.length) {
    // set aside beyond the last rank: a block at least as wide as the tree, and roughly square-ish
    // otherwise (a narrow tree would stack them into a tall tower), centred under it
    if (!Number.isFinite(minCross)) (minCross = 0), (maxCross = 0);
    const wide = Math.max(...rest.map((n) => footprint(n, input)));
    const cell = horizontal ? h + 12 : wide + Number(p.nodeGap);
    const lineStep = horizontal ? wide + 30 : h + 26;
    const perLine = Math.max(1, Math.floor((maxCross - minCross) / cell) + 1, Math.ceil(Math.sqrt((rest.length * lineStep) / cell) * 1.4));
    const blockCross = (Math.min(perLine, rest.length) - 1) * cell;
    const crossStart = (minCross + maxCross) / 2 - blockCross / 2;
    const start = (maxMain ? maxMain : 0) + Number(p.rankGap) * 1.2;
    const sign = dir === "BT" || dir === "RL" ? -1 : 1;
    rest.forEach((n, i) => {
      const main = sign * (start + Math.floor(i / perLine) * lineStep);
      const cross = crossStart + (i % perLine) * cell;
      targets.set(n.id, horizontal ? { x: main, y: cross } : { x: cross, y: main });
    });
  }
  return { targets, hidden, treeLinks };
}

/** One column per type (wrapping into more columns when long), sorted by connections or name. */
function columnsLayout(p: LayoutParams, input: LayoutInput): FixedResult {
  const deg = degrees(input.links);
  const per = Math.max(1, Number(p.perColumn));
  const gap = Number(p.columnGap);
  const rowGap = Number(p.rowGap);
  const byGroup = new Map<string, LayoutNode[]>(input.groups.map((g) => [g, []]));
  for (const n of input.nodes) (byGroup.get(n.group) ?? byGroup.set(n.group, []).get(n.group)!).push(n);
  const targets = new Map<string, { x: number; y: number }>();
  let x = 0;
  for (const list of byGroup.values()) {
    if (!list.length) continue;
    list.sort((a, b) => (p.sort === "name" ? a.title.localeCompare(b.title) : (deg.get(b.id) ?? 0) - (deg.get(a.id) ?? 0) || a.title.localeCompare(b.title)));
    const cols = Math.ceil(list.length / per);
    list.forEach((n, i) => targets.set(n.id, { x: x + Math.floor(i / per) * gap * 0.62, y: (i % per) * rowGap }));
    x += (cols - 1) * gap * 0.62 + gap;
  }
  // centre on the origin
  const w = x - gap;
  for (const t of targets.values()) t.x -= w / 2;
  return { targets, hidden: new Set() };
}

/**
 * Left to right by when each card happens, a row per type; cards that would collide stack within their row.
 * "When" is the card's earliest date on the world's timeline documents and/or the earliest start of its
 * period-bound links (with both, the timeline documents win). Undated cards sit at the left end of their
 * own row (or are hidden), so every row still reads as one line.
 */
function timelineLayout(p: LayoutParams, input: LayoutInput): FixedResult {
  const when = new Map<string, number>();
  if (p.source !== "timelines")
    for (const l of input.links)
      for (const r of l.ranges) {
        if (!Number.isFinite(r.from)) continue;
        for (const id of [idOf(l.source), idOf(l.target)]) when.set(id, Math.min(when.get(id) ?? Infinity, r.from));
      }
  if (p.source !== "links" && input.cardDates) {
    const ids = new Set(input.nodes.map((n) => n.id));
    for (const [id, pos] of Object.entries(input.cardDates)) if (ids.has(id) && Number.isFinite(pos)) when.set(id, pos);
  }
  const targets = new Map<string, { x: number; y: number }>();
  const hidden = new Set<string>();
  const dated = [...when.values()];
  const span = input.timeSpan && Number.isFinite(input.timeSpan.min) && Number.isFinite(input.timeSpan.max) ? input.timeSpan : null;
  const from = Math.min(...dated, span?.min ?? Infinity);
  const to = Math.max(from + 1, ...dated, span?.max ?? -Infinity);
  if (!Number.isFinite(from)) return { targets, hidden };
  const width = Number(p.width);
  const pxPerYear = width / (to - from);
  const x0 = -width / 2;
  const rowGap = Number(p.rowGap);
  const lanes = p.rows === "none" ? ["__all"] : input.groups;
  const laneOf = (n: LayoutNode) => (p.rows === "none" ? "__all" : n.group);
  const minGap = (n: LayoutNode) => footprint(n, input) + 12;
  const stackStep = input.radius * 2 + (input.labels ? 20 : 8);
  const undatedCol = Math.max(90, ...input.nodes.filter((n) => !when.has(n.id)).map((n) => footprint(n, input) + 16));
  const undatedPerRow = 4;
  let y = 0;
  for (const lane of lanes) {
    const members = input.nodes.filter((n) => laneOf(n) === lane);
    const onTime = members.filter((n) => when.has(n.id)).sort((a, b) => when.get(a.id)! - when.get(b.id)!);
    const undated = members.filter((n) => !when.has(n.id)).sort((a, b) => a.title.localeCompare(b.title));
    if (!onTime.length && !undated.length) continue;
    // greedy stacking: each card takes the first sub-row whose last card is far enough to its left
    const rowEnds: number[] = [];
    for (const n of onTime) {
      const x = x0 + (when.get(n.id)! - from) * pxPerYear;
      let row = rowEnds.findIndex((end) => end <= x - minGap(n) / 2);
      if (row < 0) row = rowEnds.push(-Infinity) - 1;
      rowEnds[row] = x + minGap(n) / 2;
      targets.set(n.id, { x, y: y + row * stackStep });
    }
    let undatedRows = 0;
    if (p.undated === "hide") for (const n of undated) hidden.add(n.id);
    else {
      undated.forEach((n, i) => targets.set(n.id, { x: x0 - 120 - (i % undatedPerRow) * undatedCol, y: y + Math.floor(i / undatedPerRow) * stackStep }));
      undatedRows = Math.ceil(undated.length / undatedPerRow);
    }
    const rows = Math.max(1, rowEnds.length, undatedRows);
    y += Math.max(rowGap, rows * stackStep + rowGap * 0.5);
  }
  return {
    targets,
    hidden,
    axis: p.axis ? { x0, from, to, pxPerYear, top: -60, bottom: y - rowGap * 0.3 } : undefined,
  };
}

// ─── Hulls (clusters layout) ────────────────────────────────────────────

/** Convex hull (monotone chain) of a point set. */
export function hull(points: Array<[number, number]>) {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (pts.length < 3) return pts;
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: Array<[number, number]> = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop();
    lower.push(p);
  }
  const upper: Array<[number, number]> = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
