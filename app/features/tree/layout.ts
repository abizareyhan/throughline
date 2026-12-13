// Relation tree auto-layout. Every connected group of people gets the arrangement that fits its shape
// (`mode: "auto"`), or one forced arrangement for all groups:
// - "layered": families & hierarchies (mostly parent → child relations) — generations on ranks.
// - "radial":  one central person with many ties — the hub in the middle, rings by distance from it.
// - "organic": social webs (mostly peer relations) — stress majorization, elders kept above juniors.
// People without relations go into a grid next to the groups. Deterministic: the same tree always
// arranges the same way (the result is written to the shared doc).
//
// Layered engine:
// 1. Edge classification & normalization: reverse upward edges (e.g. child -> parent), keep partners/peers on same rank.
// 2. Cycle breaking (DFS) and longest-path topological generation layering.
// 3. Peer & partner rank harmonization (spouses and siblings share generation).
// 4. Barycenter ordering sweeps keeping partners and kin adjacent.
// 5. Force-directed relaxation with partner attraction and shared offspring centering.
// 6. Non-overlap guarantees via 1D isotonic regression (PAVA — Pool Adjacent Violators Algorithm).
// 7. Support for both "TB" (Generations top-down) and "LR" (Pedigree horizontal) directions.

export interface LayoutInputNode {
  id: string;
  w: number;
  h: number;
}

export interface LayoutInputEdge {
  source: string;
  target: string;
  /** Same-generation relationship (spouse, sibling, ally…): both ends on one rank. */
  peer?: boolean;
  /** Marital / romantic partner (kept side-by-side with shared children centered underneath). */
  isPartner?: boolean;
  /** Inverted relationship (e.g. "child of", "student of"): reversed so parent is higher rank. */
  isUpward?: boolean;
  /** Optional free label or relationship type name for automatic classification fallback. */
  label?: string;
}

/** "auto" picks per connected group; the others force one arrangement for every group. */
export type LayoutMode = "auto" | "layered" | "radial" | "organic";
export type GroupLayout = Exclude<LayoutMode, "auto">;

/** Multipliers of the default gaps (1 = default). Stored per tree as the `layoutSpacing` data key. */
export type LayoutSpacing = { x: number; y: number };
export const DEFAULT_SPACING: LayoutSpacing = { x: 1, y: 1 };
export const SPACING_MIN = 0.5;
export const SPACING_MAX = 2.5;
const clampSpacing = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? Math.min(SPACING_MAX, Math.max(SPACING_MIN, v)) : 1);

export interface LayoutOptions {
  mode?: LayoutMode;
  /** Direction of generations for layered groups (and of elder → junior in organic ones). */
  direction?: "TB" | "LR";
  /** Scales the default gaps; relationship labels always keep the room they need. */
  spacing?: Partial<LayoutSpacing>;
  gapX?: number;
  gapY?: number;
  componentGap?: number;
}

type Pos = { x: number; y: number };
/** Normalized edge: hierarchical ones point elder → junior; `labelW` = room its label chip needs (px). */
type NEdge = { source: string; target: string; peer: boolean; isPartner: boolean; labelW: number };

interface Ctx {
  isLR: boolean;
  gapX: number;
  gapY: number;
  rowGap: number;
  colGap: number;
  maxNodeH: number;
  size: Map<string, LayoutInputNode>;
  /** Room for a typical relationship label of the group being arranged (px). */
  labelW: number;
}

export const PARTNER_WORDS =
  /\b(spouses?|married|wife|husband|partners?|consort|betrothed|fianc[eé]e?|lovers?|couples?|boyfriend|girlfriend|dates?|dating)\b/i;

export const SIBLING_WORDS =
  /\b(siblings?|brothers?|sisters?|twins?|cousins?)\b/i;

export const PEER_WORDS =
  /\b(spouses?|married|wife|husband|partners?|consort|betrothed|fianc[eé]e?|lovers?|couples?|boyfriend|girlfriend|siblings?|brothers?|sisters?|twins?|cousins?|all(y|ies)|friends?|rivals?|enem(y|ies)|ex(-|\s+)?(spouses?|wife|husband|partners?|lovers?|boyfriend|girlfriend)?|neighbors?|neighbours?|colleagues?|coworkers?|co-workers?|peers?|classmates?|associates?|roommates?|works\s+with)\b/i;

export const UPWARD_WORDS =
  /\b(child(ren)?|sons?|daughters?|descendants?|offspring|grandchild(ren)?|grandsons?|granddaughters?|students?|apprentices?|disciples?|employees?|subordinates?|assistants?|reports\s+to|works\s+for)\b/i;

export const DOWNWARD_WORDS =
  /\b(parents?|mothers?|fathers?|ancestors?|grandparents?|grandmothers?|grandfathers?|mentors?|masters?|creators?|leaders?|manages?|boss(es)?|leads?|supervisors?)\b/i;

/** Rough width of a relationship's label chip on the canvas (11px text + icon + padding, capped like the chip). */
export function labelWidth(label?: string) {
  const text = (label ?? "").trim();
  return text ? Math.min(208, 34 + text.length * 6.2) : 0;
}

/**
 * Classify a relationship by its name and (for typed relationships) its inverse name.
 * Upward ones ("child of") get flipped for ranking; partner/sibling/ally-like names and types without
 * a distinct inverse are peers (same rank). Shared by the editor and the MCP tool.
 */
export function classifyRelation(label: string, inverseName?: string | null) {
  const labelText = label.trim();
  const invText = (inverseName ?? "").trim();

  let isUpward = false;
  let isPartner = false;
  let peer = false;

  if (UPWARD_WORDS.test(labelText) || (invText && DOWNWARD_WORDS.test(invText))) {
    isUpward = true;
  } else if (PARTNER_WORDS.test(labelText) || (invText && PARTNER_WORDS.test(invText))) {
    peer = true;
    isPartner = true;
  } else if (
    PEER_WORDS.test(labelText) ||
    (invText && (labelText.toLowerCase() === invText.toLowerCase() || PEER_WORDS.test(invText)))
  ) {
    peer = true;
  } else if (!invText && !DOWNWARD_WORDS.test(labelText)) {
    peer = true;
  }

  return { peer, isPartner, isUpward };
}

/**
 * Solve 1D non-overlapping coordinates while minimizing squared distance from desired targets.
 * Based on the Pool Adjacent Violators Algorithm (PAVA) for monotonic regression in O(n) time.
 * Prevents coordinate drift, eliminates overlapping nodes, and preserves minimum gaps.
 */
function resolve1D(
  items: string[],
  desired: Map<string, number>,
  minGap: (a: string, b: string) => number,
): Map<string, number> {
  if (items.length === 0) return new Map();
  if (items.length === 1) return new Map([[items[0], desired.get(items[0]) ?? 0]]);

  const cumGap: number[] = [0];
  for (let i = 1; i < items.length; i++) {
    cumGap.push(cumGap[i - 1] + minGap(items[i - 1], items[i]));
  }

  interface Block {
    weight: number;
    val: number;
    start: number;
    end: number;
  }
  const blocks: Block[] = [];
  for (let i = 0; i < items.length; i++) {
    const target = (desired.get(items[i]) ?? 0) - cumGap[i];
    let b: Block = { weight: 1, val: target, start: i, end: i };
    while (blocks.length > 0 && blocks[blocks.length - 1].val >= b.val) {
      const prev = blocks.pop()!;
      const totalW = prev.weight + b.weight;
      b = {
        weight: totalW,
        val: (prev.val * prev.weight + b.val * b.weight) / totalW,
        start: prev.start,
        end: b.end,
      };
    }
    blocks.push(b);
  }

  const res = new Map<string, number>();
  for (const b of blocks) {
    for (let i = b.start; i <= b.end; i++) {
      res.set(items[i], b.val + cumGap[i]);
    }
  }
  return res;
}

/** One edge per pair of people; a hierarchical relation wins over a partner, a partner over a peer. */
function uniquePairs(edges: NEdge[]): NEdge[] {
  const weight = (e: NEdge) => (e.peer ? (e.isPartner ? 1 : 0) : 2);
  const byKey = new Map<string, NEdge>();
  for (const e of edges) {
    const key = e.source < e.target ? `${e.source}|${e.target}` : `${e.target}|${e.source}`;
    const prev = byKey.get(key);
    if (!prev || weight(e) > weight(prev)) byKey.set(key, e);
  }
  return [...byKey.values()];
}

/**
 * The arrangement that fits a connected group: mostly parent → child relations stay layered
 * (generations mean something there), one dominant hub goes radial, anything else is a web.
 */
function chooseGroupLayout(members: string[], edges: NEdge[]): GroupLayout {
  const pairs = uniquePairs(edges);
  const n = members.length;
  if (n <= 2 || !pairs.length) return "layered";

  let hier = 0;
  let partners = 0;
  for (const p of pairs) {
    if (!p.peer) hier++;
    else if (p.isPartner) partners++;
  }
  // partners are part of a family's structure (children centre under the couple)
  if (hier > 0 && (hier + partners * 0.5) / pairs.length >= 0.5) return "layered";

  const deg = new Map(members.map((m) => [m, 0]));
  for (const p of pairs) {
    deg.set(p.source, deg.get(p.source)! + 1);
    deg.set(p.target, deg.get(p.target)! + 1);
  }
  const [d1, d2 = 0] = [...deg.values()].sort((a, b) => b - a);
  if (n >= 5 && d1 >= 3 && d1 >= 2 * d2 && d1 >= 0.3 * (n - 1)) return "radial";

  return "organic";
}

/**
 * Nudge apart rectangles that still overlap (centres, in place): each pair separates along the axis
 * that needs the smaller move. Safety net after radial/organic placement; false if some pairs still
 * overlap after every pass.
 */
function removeOverlaps(ids: string[], c: Map<string, Pos>, size: Map<string, LayoutInputNode>, padX: number, padY: number) {
  for (let it = 0; it < 100; it++) {
    let moved = false;
    for (let i = 0; i < ids.length; i++) {
      for (let j = i + 1; j < ids.length; j++) {
        const a = c.get(ids[i])!;
        const b = c.get(ids[j])!;
        const sa = size.get(ids[i])!;
        const sb = size.get(ids[j])!;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const ox = (sa.w + sb.w) / 2 + padX - Math.abs(dx);
        const oy = (sa.h + sb.h) / 2 + padY - Math.abs(dy);
        if (ox <= 0 || oy <= 0) continue;
        moved = true;
        if (ox < oy) {
          const s = ((dx < 0 ? -1 : 1) * ox) / 2;
          a.x -= s;
          b.x += s;
        } else {
          const s = ((dy < 0 ? -1 : 1) * oy) / 2;
          a.y -= s;
          b.y += s;
        }
      }
    }
    if (!moved) return true;
  }
  return false;
}

/**
 * Radial/organic groups work in "cells": one unit apart is `Lx` px horizontally and `Ly` px vertically.
 * The cell is as wide as the (wide) cards plus room for a relationship label, so two people one unit
 * apart never overlap, at any angle.
 */
function cellSize(members: string[], ctx: Ctx) {
  const avgW = members.reduce((s, m) => s + ctx.size.get(m)!.w, 0) / members.length;
  const avgH = members.reduce((s, m) => s + ctx.size.get(m)!.h, 0) / members.length;
  return { Lx: avgW + Math.max(ctx.gapX * 1.5, ctx.labelW + 24), Ly: avgH + ctx.gapY * 0.75 };
}

/**
 * Push people off relationship lines that run under their card (centres, in place; lines approximated
 * centre to centre): each card moves sideways from the line until it clears it by `pad`.
 */
function clearLines(ids: string[], c: Map<string, Pos>, edges: NEdge[], size: Map<string, LayoutInputNode>, pad: number) {
  for (let it = 0; it < 12; it++) {
    let moved = false;
    for (const e of edges) {
      const a = c.get(e.source)!;
      const b = c.get(e.target)!;
      const len = Math.sqrt((b.x - a.x) ** 2 + (b.y - a.y) ** 2);
      if (len < 1) continue;
      const ux = (b.x - a.x) / len;
      const uy = (b.y - a.y) / len;
      for (const id of ids) {
        if (id === e.source || id === e.target) continue;
        const p = c.get(id)!;
        const along = (p.x - a.x) * ux + (p.y - a.y) * uy;
        if (along <= 0 || along >= len) continue;
        const across = (p.x - a.x) * -uy + (p.y - a.y) * ux;
        const s = size.get(id)!;
        // half the card's extent perpendicular to the line
        const reach = (Math.abs(uy) * s.w + Math.abs(ux) * s.h) / 2 + pad;
        const lack = reach - Math.abs(across);
        if (lack <= 0) continue;
        const dir = across < 0 ? -1 : 1;
        p.x += -uy * dir * lack;
        p.y += ux * dir * lack;
        moved = true;
      }
    }
    if (!moved) break;
  }
}

/** Cell coordinates → top-left positions, with lines cleared from cards and a final overlap clean-up. */
function fromCells(members: string[], cells: Map<string, Pos>, edges: NEdge[], ctx: Ctx): Map<string, Pos> {
  const { Lx, Ly } = cellSize(members, ctx);
  const centres = new Map(members.map((m) => [m, { x: cells.get(m)!.x * Lx, y: cells.get(m)!.y * Ly }]));
  const pairs = uniquePairs(edges);
  // twice: clear the lines, then make sure nobody overlaps (spreading a crowded web a little if needed)
  for (let round = 0; round < 2; round++) {
    clearLines(members, centres, pairs, ctx.size, 16);
    for (let attempt = 0; attempt < 8 && !removeOverlaps(members, centres, ctx.size, ctx.gapX * 0.5, ctx.gapY * 0.25); attempt++) {
      for (const c of centres.values()) {
        c.x *= 1.15;
        c.y *= 1.15;
      }
    }
  }
  return new Map(
    members.map((m) => {
      const c = centres.get(m)!;
      const s = ctx.size.get(m)!;
      return [m, { x: c.x - s.w / 2, y: c.y - s.h / 2 }];
    }),
  );
}

/** Layered (generations) arrangement of one connected group; top-left positions. */
function layeredGroup(members: string[], compEdges: NEdge[], ctx: Ctx): Map<string, Pos> {
  const { isLR, colGap, maxNodeH, size } = ctx;
  const hierEdges = compEdges.filter((e) => !e.peer);
  // left to right, parent → child labels sit between the ranks: keep room for the widest one
  const rowGap = isLR ? Math.max(ctx.rowGap, ...hierEdges.map((e) => e.labelW + 32)) : ctx.rowGap;
  const peerEdges = compEdges.filter((e) => e.peer);

  // Build adjacency maps
  const outs = new Map(members.map((m) => [m, [] as string[]]));
  const ins = new Map(members.map((m) => [m, [] as string[]]));
  for (const e of hierEdges) {
    outs.get(e.source)!.push(e.target);
    ins.get(e.target)!.push(e.source);
  }

  // Partner and peer lookup
  const partnersOf = new Map(members.map((m) => [m, [] as string[]]));
  const peerOf = new Map(members.map((m) => [m, [] as string[]]));
  for (const e of peerEdges) {
    peerOf.get(e.source)!.push(e.target);
    peerOf.get(e.target)!.push(e.source);
    if (e.isPartner) {
      partnersOf.get(e.source)!.push(e.target);
      partnersOf.get(e.target)!.push(e.source);
    }
  }
  // label room between two related people drawn side by side on one rank
  const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  const sideLabel = new Map<string, number>();
  for (const e of peerEdges) {
    const key = pairKey(e.source, e.target);
    sideLabel.set(key, Math.max(sideLabel.get(key) ?? 0, e.labelW));
  }

  // Break cycles for hierarchical edges (DFS)
  const dag = new Map(members.map((m) => [m, [] as string[]]));
  const state = new Map<string, 1 | 2>();
  const roots = [...members].sort((a, b) => ins.get(a)!.length - ins.get(b)!.length);
  const visit = (v: string) => {
    state.set(v, 1);
    for (const w of outs.get(v)!) {
      const s = state.get(w);
      if (s === 1) continue; // back edge
      if (!dag.get(v)!.includes(w)) dag.get(v)!.push(w);
      if (!s) visit(w);
    }
    state.set(v, 2);
  };
  for (const r of roots) if (!state.get(r)) visit(r);

  const dagIns = new Map(members.map((m) => [m, [] as string[]]));
  for (const [v, ws] of dag) {
    for (const w of ws) dagIns.get(w)!.push(v);
  }

  // Rank assignment (Generations)
  const rank = new Map(members.map((m) => [m, 0]));
  const indeg = new Map(members.map((m) => [m, dagIns.get(m)!.length]));
  const queue = members.filter((m) => indeg.get(m) === 0);
  const topo: string[] = [];
  while (queue.length) {
    const v = queue.shift()!;
    topo.push(v);
    for (const w of dag.get(v)!) {
      rank.set(w, Math.max(rank.get(w)!, rank.get(v)! + 1));
      indeg.set(w, indeg.get(w)! - 1);
      if (indeg.get(w) === 0) queue.push(w);
    }
  }
  // Include any nodes missed due to non-standard cycles
  for (const m of members) {
    if (!topo.includes(m)) topo.push(m);
  }

  // Pull ancestors down next to their children (shortens unnecessary long lines)
  for (const v of [...topo].reverse()) {
    const kids = dag.get(v)!;
    if (kids.length) {
      rank.set(v, Math.max(rank.get(v)!, Math.min(...kids.map((k) => rank.get(k)!)) - 1));
    }
  }

  // Harmonize ranks for peers & partners (same generation)
  for (let it = 0; it < 30; it++) {
    let changed = false;
    for (const e of peerEdges) {
      const r = Math.max(rank.get(e.source)!, rank.get(e.target)!);
      if (rank.get(e.source) !== r) {
        rank.set(e.source, r);
        changed = true;
      }
      if (rank.get(e.target) !== r) {
        rank.set(e.target, r);
        changed = true;
      }
    }
    for (const v of topo) {
      for (const w of dag.get(v)!) {
        if (rank.get(w)! < rank.get(v)! + 1) {
          rank.set(w, rank.get(v)! + 1);
          changed = true;
        }
      }
    }
    if (!changed) break;
  }

  // Compact empty ranks
  const usedRanks = [...new Set(members.map((m) => rank.get(m)!))].sort((a, b) => a - b);
  const remap = new Map(usedRanks.map((r, i) => [r, i]));
  for (const m of members) rank.set(m, remap.get(rank.get(m)!)!);

  const depth = usedRanks.length - 1;
  const layers: string[][] = Array.from({ length: depth + 1 }, () => []);
  for (const v of topo) layers[rank.get(v)!].push(v);

  const pos = new Map<string, number>();
  const reindex = () => layers.forEach((l) => l.forEach((v, i) => pos.set(v, i)));
  reindex();

  const neighbours = (v: string, targetLayer: number) => {
    const allRelatives = [...dag.get(v)!, ...dagIns.get(v)!];
    return allRelatives.filter((w) => rank.get(w) === targetLayer);
  };

  // Barycenter sweeps for crossing reduction
  for (let sweep = 0; sweep < 12 && depth > 0; sweep++) {
    const down = sweep % 2 === 0;
    for (let li = down ? 1 : depth - 1; down ? li <= depth : li >= 0; li += down ? 1 : -1) {
      const ref = down ? li - 1 : li + 1;
      const bary = new Map(
        layers[li].map((v) => {
          const ns = neighbours(v, ref);
          return [v, ns.length ? ns.reduce((s, w) => s + pos.get(w)!, 0) / ns.length : pos.get(v)!];
        }),
      );
      layers[li].sort((a, b) => bary.get(a)! - bary.get(b)! || pos.get(a)! - pos.get(b)!);
      layers[li].forEach((v, i) => pos.set(v, i));
    }
  }

  // Keep partners and direct peers adjacent
  for (const layer of layers) {
    const placed = new Set<string>();
    const next: string[] = [];
    const place = (v: string) => {
      if (placed.has(v)) return;
      placed.add(v);
      next.push(v);
      // Direct partners first
      for (const p of partnersOf.get(v) ?? []) {
        if (rank.get(p) === rank.get(v)) place(p);
      }
      // Then direct peers
      for (const p of peerOf.get(v) ?? []) {
        if (rank.get(p) === rank.get(v)) place(p);
      }
    };
    for (const v of layer) place(v);
    layer.splice(0, layer.length, ...next);
  }
  reindex();

  // X Coordinates with Force Relaxation & PAVA Non-Overlap
  const cx = new Map<string, number>();

  // Initial packing centered at 0
  for (const layer of layers) {
    const total =
      layer.reduce((s, v) => s + (isLR ? size.get(v)!.h : size.get(v)!.w), 0) + colGap * (layer.length - 1);
    let x = -total / 2;
    for (const v of layer) {
      const w = isLR ? size.get(v)!.h : size.get(v)!.w;
      cx.set(v, x + w / 2);
      x += w + colGap;
    }
  }

  const minGap = (a: string, b: string) => {
    const wa = isLR ? size.get(a)!.h : size.get(a)!.w;
    const wb = isLR ? size.get(b)!.h : size.get(b)!.w;
    const isPartnerPair = partnersOf.get(a)?.includes(b);
    const label = sideLabel.get(pairKey(a, b)) ?? 0;
    // the chip sits on the line between them: its width across a row, its height (≈22px) down a column
    const room = label ? (isLR ? 34 : label + 16) : 0;
    return wa / 2 + Math.max(isPartnerPair ? Math.max(20, colGap * 0.6) : colGap, room) + wb / 2;
  };

  // Relaxation iterations: couple forces, shared offspring centering, peer forces
  for (let iter = 0; iter < 20; iter++) {
    const down = iter % 2 === 0;
    for (let li = down ? 0 : depth; down ? li <= depth : li >= 0; li += down ? 1 : -1) {
      const desired = new Map<string, number>();
      for (const v of layers[li]) {
        const forces: Array<{ x: number; weight: number }> = [];

        // 1. Parents & Children forces
        const parents = dagIns.get(v) ?? [];
        const children = dag.get(v) ?? [];
        if (parents.length) {
          const avgP = parents.reduce((s, p) => s + (cx.get(p) ?? 0), 0) / parents.length;
          forces.push({ x: avgP, weight: 2.5 });
        }
        if (children.length) {
          const avgC = children.reduce((s, c) => s + (cx.get(c) ?? 0), 0) / children.length;
          forces.push({ x: avgC, weight: 2.5 });
        }

        // 2. Partner attraction
        const partners = partnersOf.get(v) ?? [];
        for (const p of partners) {
          if (rank.get(p) === li && cx.has(p)) {
            const vIdx = layers[li].indexOf(v);
            const pIdx = layers[li].indexOf(p);
            const sign = vIdx < pIdx ? -1 : 1;
            const targetX = cx.get(p)! + sign * minGap(v, p);
            forces.push({ x: targetX, weight: 3.5 });
          }
        }

        // 3. Shared children centering
        for (const p of partners) {
          const pChildren = dag.get(p) ?? [];
          const shared = [...new Set([...children, ...pChildren])];
          if (shared.length && cx.has(p)) {
            const centerC = shared.reduce((s, c) => s + (cx.get(c) ?? 0), 0) / shared.length;
            const vIdx = layers[li].indexOf(v);
            const pIdx = layers[li].indexOf(p);
            const halfGap = minGap(v, p) / 2;
            const targetX = vIdx < pIdx ? centerC - halfGap : centerC + halfGap;
            forces.push({ x: targetX, weight: 3.0 });
          }
        }

        // 4. Same-layer peers (friends, siblings, colleagues)
        const peers = peerOf.get(v) ?? [];
        for (const p of peers) {
          if (!partners.includes(p) && rank.get(p) === li && cx.has(p)) {
            forces.push({ x: cx.get(p)!, weight: 0.8 });
          }
        }

        if (forces.length) {
          const totalW = forces.reduce((s, f) => s + f.weight, 0);
          const target = forces.reduce((s, f) => s + f.x * f.weight, 0) / totalW;
          desired.set(v, target);
        } else {
          desired.set(v, cx.get(v)!);
        }
      }

      // Resolve 1D non-overlap with PAVA
      const resolved = resolve1D(layers[li], desired, minGap);
      for (const [v, x] of resolved) {
        cx.set(v, x);
      }
    }
  }

  // Top-left positions: `cx` runs along the ranks, ranks stack across them
  const minCoord = Math.min(...members.map((m) => cx.get(m)! - (isLR ? size.get(m)!.h : size.get(m)!.w) / 2));
  const res = new Map<string, Pos>();
  for (const m of members) {
    const n = size.get(m)!;
    const primary = cx.get(m)! - (isLR ? n.h : n.w) / 2 - minCoord;
    const secondary = rank.get(m)! * (maxNodeH + rowGap) + (maxNodeH - (isLR ? n.w : n.h)) / 2;
    res.set(m, isLR ? { x: secondary, y: primary } : { x: primary, y: secondary });
  }
  return res;
}

/**
 * Radial arrangement: the most connected person in the middle, everyone else on rings by relationship
 * distance (BFS tree). Each branch gets an angle in proportion to its leaves; the hub's direct ties are
 * ordered so people related to each other sit side by side. Rings grow until neighbours are a cell apart.
 */
function radialGroup(members: string[], edges: NEdge[], ctx: Ctx): Map<string, Pos> {
  const adj = new Map(members.map((m) => [m, [] as string[]]));
  for (const p of uniquePairs(edges)) {
    adj.get(p.source)!.push(p.target);
    adj.get(p.target)!.push(p.source);
  }
  let hub = members[0];
  for (const m of members) if (adj.get(m)!.length > adj.get(hub)!.length) hub = m;

  // Clusters of the group without the hub: the hub's ties in one cluster go next to each other.
  const cluster = new Map<string, number>();
  for (const m of members) {
    if (m === hub || cluster.has(m)) continue;
    const id = cluster.size;
    const stack = [m];
    cluster.set(m, id);
    while (stack.length) {
      for (const w of adj.get(stack.pop()!)!) {
        if (w !== hub && !cluster.has(w)) {
          cluster.set(w, id);
          stack.push(w);
        }
      }
    }
  }
  const ring1 = adj.get(hub)!;
  const inRing1 = new Set(ring1);
  const byCluster = new Map<number, string[]>();
  for (const v of ring1) {
    if (!byCluster.has(cluster.get(v)!)) byCluster.set(cluster.get(v)!, []);
    byCluster.get(cluster.get(v)!)!.push(v);
  }
  const firstRing: string[] = [];
  const seen = new Set<string>();
  const walk = (v: string) => {
    seen.add(v);
    firstRing.push(v);
    for (const w of adj.get(v)!) if (inRing1.has(w) && !seen.has(w)) walk(w);
  };
  for (const vs of byCluster.values()) for (const v of vs) if (!seen.has(v)) walk(v);

  // BFS tree from the hub
  const kids = new Map(members.map((m) => [m, [] as string[]]));
  const depth = new Map([[hub, 0]]);
  const order = [hub];
  for (const v of firstRing) {
    depth.set(v, 1);
    kids.get(hub)!.push(v);
    order.push(v);
  }
  for (let i = 1; i < order.length; i++) {
    const v = order[i];
    for (const w of adj.get(v)!) {
      if (depth.has(w)) continue;
      depth.set(w, depth.get(v)! + 1);
      kids.get(v)!.push(w);
      order.push(w);
    }
  }

  // Angular wedges in proportion to leaf counts; the first tie sits straight above the hub
  const leaves = new Map<string, number>();
  for (const v of [...order].reverse()) {
    const ks = kids.get(v)!;
    leaves.set(v, ks.length ? ks.reduce((s, k) => s + leaves.get(k)!, 0) : 1);
  }
  const angle = new Map<string, number>([[hub, 0]]);
  const span = new Map<string, number>([[hub, 2 * Math.PI]]);
  const first = kids.get(hub)![0];
  const start = new Map<string, number>([[hub, -Math.PI / 2 - (first ? (Math.PI * leaves.get(first)!) / leaves.get(hub)! : 0)]]);
  for (const v of order) {
    let a = start.get(v)!;
    for (const k of kids.get(v)!) {
      const s = (span.get(v)! * leaves.get(k)!) / leaves.get(v)!;
      start.set(k, a);
      span.set(k, s);
      angle.set(k, a + s / 2);
      a += s;
    }
  }

  // Ring radii (cells): at least one further out than the previous ring, and wide enough that
  // neighbours on the ring are more than a cell apart
  const maxDepth = Math.max(...depth.values());
  const rings: string[][] = Array.from({ length: maxDepth + 1 }, () => []);
  for (const v of order) rings[depth.get(v)!].push(v);
  const radius = [0];
  for (let d = 1; d <= maxDepth; d++) {
    const ring = [...rings[d]].sort((a, b) => angle.get(a)! - angle.get(b)!);
    let r = radius[d - 1] + 1;
    for (let i = 0; i < ring.length && ring.length > 1; i++) {
      const a = angle.get(ring[i])!;
      const b = i + 1 < ring.length ? angle.get(ring[i + 1])! : angle.get(ring[0])! + 2 * Math.PI;
      const sep = Math.min(b - a, Math.PI);
      r = Math.max(r, 1.1 / (2 * Math.sin(sep / 2)));
    }
    radius.push(r);
  }

  const cells = new Map<string, Pos>();
  for (const v of order) {
    const r = radius[depth.get(v)!];
    cells.set(v, { x: r * Math.cos(angle.get(v)!), y: r * Math.sin(angle.get(v)!) });
  }
  return fromCells(members, cells, edges, ctx);
}

/**
 * Organic arrangement (stress majorization): people sit at distances matching how many relationships
 * apart they are, partners a little closer. Seeded with classical MDS (deterministic power iteration).
 * Hierarchical relations inside the web keep the elder above (or left of, for "LR") the junior.
 */
function organicGroup(members: string[], edges: NEdge[], ctx: Ctx): Map<string, Pos> {
  const n = members.length;
  const idx = new Map(members.map((m, i) => [m, i]));
  const pairs = uniquePairs(edges);
  const adj: number[][] = members.map(() => []);
  for (const p of pairs) {
    adj[idx.get(p.source)!].push(idx.get(p.target)!);
    adj[idx.get(p.target)!].push(idx.get(p.source)!);
  }

  // Graph distances (BFS, in cells)
  const D = new Float64Array(n * n);
  for (let s = 0; s < n; s++) {
    const dist = new Int32Array(n).fill(-1);
    dist[s] = 0;
    const q = [s];
    for (let i = 0; i < q.length; i++) {
      for (const w of adj[q[i]]) {
        if (dist[w] < 0) {
          dist[w] = dist[q[i]] + 1;
          q.push(w);
        }
      }
    }
    for (let t = 0; t < n; t++) D[s * n + t] = dist[t] < 0 ? n : dist[t];
  }
  for (const p of pairs) {
    if (!p.isPartner) continue;
    const i = idx.get(p.source)!;
    const j = idx.get(p.target)!;
    D[i * n + j] = D[j * n + i] = 0.8;
  }

  // Elder → junior constraints, without relations that close a loop (A mentors B mentors A)
  const outs: number[][] = members.map(() => []);
  for (const p of pairs) if (!p.peer) outs[idx.get(p.source)!].push(idx.get(p.target)!);
  const cons: Array<[number, number]> = [];
  const state = new Uint8Array(n);
  const visit = (v: number) => {
    state[v] = 1;
    for (const w of outs[v]) {
      if (state[w] === 1) continue;
      cons.push([v, w]);
      if (!state[w]) visit(w);
    }
    state[v] = 2;
  };
  for (let v = 0; v < n; v++) if (!state[v]) visit(v);

  // Classical MDS seed: top two eigenvectors of the double-centred squared distances, found by power
  // iteration on B + shift·I (shift bounds every eigenvalue, so the largest real one wins).
  const B = new Float64Array(n * n);
  const rowMean = new Float64Array(n);
  let allMean = 0;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const s = D[i * n + j] ** 2;
      rowMean[i] += s / n;
      allMean += s / (n * n);
    }
  }
  let shift = 0;
  for (let i = 0; i < n; i++) {
    let row = 0;
    for (let j = 0; j < n; j++) {
      const b = -0.5 * (D[i * n + j] ** 2 - rowMean[i] - rowMean[j] + allMean);
      B[i * n + j] = b;
      row += Math.abs(b);
    }
    shift = Math.max(shift, row);
  }
  const eigen = (seed: (i: number) => number, ortho?: Float64Array) => {
    const v = Float64Array.from({ length: n }, (_, i) => seed(i));
    const w = new Float64Array(n);
    const clean = (x: Float64Array) => {
      const mean = x.reduce((s, a) => s + a, 0) / n;
      for (let i = 0; i < n; i++) x[i] -= mean;
      if (ortho) {
        let d = 0;
        for (let i = 0; i < n; i++) d += x[i] * ortho[i];
        for (let i = 0; i < n; i++) x[i] -= d * ortho[i];
      }
      let len = 0;
      for (let i = 0; i < n; i++) len += x[i] * x[i];
      len = Math.sqrt(len) || 1;
      for (let i = 0; i < n; i++) x[i] /= len;
      return len;
    };
    clean(v);
    let value = 0;
    for (let it = 0; it < 150; it++) {
      for (let i = 0; i < n; i++) {
        let s = shift * v[i];
        for (let j = 0; j < n; j++) s += B[i * n + j] * v[j];
        w[i] = s;
      }
      value = clean(w) - shift;
      let diff = 0;
      for (let i = 0; i < n; i++) diff += Math.abs(w[i] - v[i]);
      v.set(w);
      if (diff < 1e-9 * n) break;
    }
    return { v, value };
  };
  const e1 = eigen((i) => Math.sin(i * 2.399 + 1));
  const e2 = eigen((i) => Math.cos(i * 1.731 + 0.3), e1.v);
  const X = Float64Array.from(e1.v, (a) => a * Math.sqrt(Math.max(e1.value, 1e-6)));
  // a tiny deterministic wobble so a collinear seed can still bend
  const Y = Float64Array.from(e2.v, (a, i) => a * Math.sqrt(Math.max(e2.value, 1e-6)) + 0.01 * Math.sin(i * 12.9898 + 78.233));

  // Point the hierarchy the right way before relaxing
  const along = ctx.isLR ? X : Y;
  if (cons.reduce((s, [p, c]) => s + along[c] - along[p], 0) < 0) for (let i = 0; i < n; i++) along[i] = -along[i];

  // Stress majorization (localized, in-place) with the hierarchy projected after every sweep
  const maxIter = Math.max(30, Math.min(200, Math.floor(1e7 / (n * n))));
  for (let it = 0; it < maxIter; it++) {
    let moved = 0;
    for (let i = 0; i < n; i++) {
      let sx = 0;
      let sy = 0;
      let sw = 0;
      for (let j = 0; j < n; j++) {
        if (j === i) continue;
        const d = D[i * n + j];
        let dx = X[i] - X[j];
        let dy = Y[i] - Y[j];
        let len = Math.sqrt(dx * dx + dy * dy);
        if (len < 1e-9) {
          dx = i < j ? 1e-3 : -1e-3;
          dy = 0;
          len = 1e-3;
        }
        const w = 1 / (d * d);
        sx += w * (X[j] + (d * dx) / len);
        sy += w * (Y[j] + (d * dy) / len);
        sw += w;
      }
      const nx = sx / sw;
      const ny = sy / sw;
      moved += Math.abs(nx - X[i]) + Math.abs(ny - Y[i]);
      X[i] = nx;
      Y[i] = ny;
    }
    for (let pass = 0; pass < 2; pass++) {
      for (const [p, c] of cons) {
        const lack = 0.9 - (along[c] - along[p]);
        if (lack > 0) {
          along[p] -= lack / 2;
          along[c] += lack / 2;
        }
      }
    }
    if (moved / n < 1e-3) break;
  }

  // Without a hierarchy the web may turn: keep whichever orientation fits a wide screen better
  if (!cons.length) {
    const { Lx, Ly } = cellSize(members, ctx);
    const spread = (a: Float64Array) => Math.max(...a) - Math.min(...a);
    const misfit = (w: number, h: number) => Math.abs(Math.log((w * Lx) / Math.max(h * Ly, 1e-6) / 1.6));
    if (misfit(spread(Y), spread(X)) < misfit(spread(X), spread(Y))) {
      const tmp = Float64Array.from(X);
      X.set(Y);
      Y.set(tmp);
    }
  }

  return fromCells(members, new Map(members.map((m, i) => [m, { x: X[i], y: Y[i] }])), edges, ctx);
}

export function arrangeTree(
  nodes: LayoutInputNode[],
  edges: LayoutInputEdge[],
  opts: LayoutOptions = {},
): Map<string, { x: number; y: number }> {
  const isLR = opts.direction === "LR";
  const mode = opts.mode ?? "auto";
  const sx = clampSpacing(opts.spacing?.x);
  const sy = clampSpacing(opts.spacing?.y);
  const gapX = opts.gapX ?? 64 * sx;
  const gapY = opts.gapY ?? 120 * sy;
  const componentGap = opts.componentGap ?? 140 * Math.max(sx, sy);

  const ids = new Set(nodes.map((n) => n.id));
  const size = new Map(nodes.map((n) => [n.id, n]));

  // Normalize edges and infer flags if not already provided
  const normalizedEdges: NEdge[] = edges
    .filter((e) => ids.has(e.source) && ids.has(e.target) && e.source !== e.target)
    .map((e) => {
      let isUpward = e.isUpward;
      let isPartner = e.isPartner;
      let peer = e.peer;

      if (e.label && (isUpward === undefined || isPartner === undefined || peer === undefined)) {
        if (isUpward === undefined && UPWARD_WORDS.test(e.label)) isUpward = true;
        if (isPartner === undefined && PARTNER_WORDS.test(e.label)) {
          isPartner = true;
          peer = true;
        }
        if (peer === undefined && PEER_WORDS.test(e.label)) peer = true;
      }

      const labelW = labelWidth(e.label);
      if (isUpward) {
        // Invert edge direction for hierarchical ranking: parent is source, child is target
        return { source: e.target, target: e.source, peer: false, isPartner: false, labelW };
      }
      return { source: e.source, target: e.target, peer: !!peer, isPartner: !!isPartner, labelW };
    });

  // Connected components (Union-Find)
  const parent = new Map(nodes.map((n) => [n.id, n.id]));
  const find = (x: string): string => {
    let curr = x;
    while (parent.get(curr) !== curr) {
      parent.set(curr, parent.get(parent.get(curr)!)!);
      curr = parent.get(curr)!;
    }
    return curr;
  };
  for (const e of normalizedEdges) {
    parent.set(find(e.source), find(e.target));
  }

  const comps = new Map<string, string[]>();
  for (const n of nodes) {
    const r = find(n.id);
    if (!comps.has(r)) comps.set(r, []);
    comps.get(r)!.push(n.id);
  }

  const out = new Map<string, { x: number; y: number }>();
  let currentOffsetX = 0;
  let currentOffsetY = 0;

  const allComponents = [...comps.values()].sort((a, b) => b.length - a.length);
  const connectedComps = allComponents.filter((c) => c.length > 1);
  const singletons = allComponents.filter((c) => c.length === 1).map((c) => c[0]);

  const maxNodeH = Math.max(40, ...nodes.map((n) => (isLR ? n.w : n.h)));
  const ctx: Ctx = { isLR, gapX, gapY, rowGap: isLR ? gapX : gapY, colGap: isLR ? gapY : gapX, maxNodeH, size, labelW: 0 };

  // Arrange each connected group on its own, then line the groups up
  for (const members of connectedComps) {
    const set = new Set(members);
    const compEdges = normalizedEdges.filter((e) => set.has(e.source) && set.has(e.target));
    const kind = mode === "auto" ? chooseGroupLayout(members, compEdges) : mode;
    // room for a typical label (75th percentile), so one long name doesn't spread the whole group
    const widths = compEdges.map((e) => e.labelW).sort((a, b) => a - b);
    const groupCtx: Ctx = { ...ctx, labelW: widths[Math.floor(widths.length * 0.75)] ?? 0 };
    const local =
      kind === "radial"
        ? radialGroup(members, compEdges, groupCtx)
        : kind === "organic"
          ? organicGroup(members, compEdges, groupCtx)
          : layeredGroup(members, compEdges, groupCtx);

    const minX = Math.min(...members.map((m) => local.get(m)!.x));
    const minY = Math.min(...members.map((m) => local.get(m)!.y));
    const maxX = Math.max(...members.map((m) => local.get(m)!.x + size.get(m)!.w));
    const maxY = Math.max(...members.map((m) => local.get(m)!.y + size.get(m)!.h));
    for (const m of members) {
      const p = local.get(m)!;
      out.set(m, { x: Math.round(currentOffsetX + p.x - minX), y: Math.round(currentOffsetY + p.y - minY) });
    }

    if (isLR) {
      currentOffsetY += maxY - minY + componentGap;
    } else {
      currentOffsetX += maxX - minX + componentGap;
    }
  }

  // Place singletons neatly in a grid
  if (singletons.length > 0) {
    const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(singletons.length))));
    const nodeW = Math.max(40, ...singletons.map((id) => size.get(id)!.w));
    const nodeH = Math.max(40, ...singletons.map((id) => size.get(id)!.h));

    const startX = isLR ? 0 : currentOffsetX;
    const startY = isLR ? currentOffsetY : connectedComps.length > 0 ? maxNodeH + 120 : 0;

    singletons.forEach((id, i) => {
      const row = Math.floor(i / cols);
      const col = i % cols;
      out.set(id, {
        x: Math.round(startX + col * (nodeW + gapX)),
        y: Math.round(startY + row * (nodeH + gapY)),
      });
    });
  }

  return out;
}
