// Keeping relation lines readable where they meet:
// - spreadEnds: lines sharing one side of a card get their own attachment point (no stacking at the card).
// - createLabelLayout: every edge reports its path and chip size; each chip slides along its own line to the
//   spot nearest the middle that covers no card and no other chip (least overlap if none is free).
// Deterministic: the same drawing always places lines and labels the same way.

export type Pt = { x: number; y: number };
export type Box = { x: number; y: number; w: number; h: number };

/**
 * Attachment offsets (px along the card side) for lines sharing a side: spread over the middle ~70% of the
 * side, ordered by where each line goes, so they neither stack nor cross at the card. Two relationships
 * between the same people come out as parallel lines.
 */
export function spreadEnds(
  ends: { id: string; source: string; target: string; sh: string; th: string }[],
  box: (nodeId: string) => Box | undefined,
): Map<string, { source: number; target: number }> {
  type End = { edge: string; which: "source" | "target"; other: Box };
  const groups = new Map<string, { side: string; card: Box; ends: End[] }>();
  for (const e of ends) {
    const a = box(e.source);
    const b = box(e.target);
    if (!a || !b) continue;
    const both = [
      [e.source, e.sh, "source", a, b],
      [e.target, e.th, "target", b, a],
    ] as const;
    for (const [node, side, which, card, other] of both) {
      const key = `${node}|${side}`;
      if (!groups.has(key)) groups.set(key, { side, card, ends: [] });
      groups.get(key)!.ends.push({ edge: e.id, which, other });
    }
  }
  const out = new Map(ends.map((e) => [e.id, { source: 0, target: 0 }]));
  for (const g of groups.values()) {
    const k = g.ends.length;
    if (k < 2) continue;
    const horizontal = g.side === "t" || g.side === "b";
    const coord = (b: Box) => (horizontal ? b.x + b.w / 2 : b.y + b.h / 2);
    g.ends.sort((p, q) => coord(p.other) - coord(q.other) || (p.edge < q.edge ? -1 : p.edge > q.edge ? 1 : 0));
    const step = Math.min(24, ((horizontal ? g.card.w : g.card.h) * 0.7) / (k - 1));
    g.ends.forEach((en, i) => {
      out.get(en.edge)![en.which] = (i - (k - 1) / 2) * step;
    });
  }
  return out;
}

/** Points along an SVG path of absolute M/L/Q/C commands (what React Flow's path helpers emit). */
export function samplePath(d: string): Pt[] {
  const tokens = d.match(/[MLQC]|-?\d*\.?\d+(?:e[-+]?\d+)?/gi) ?? [];
  const pts: Pt[] = [];
  let cmd = "";
  let i = 0;
  let cur: Pt = { x: 0, y: 0 };
  const num = () => Number(tokens[i++]);
  const pt = () => ({ x: num(), y: num() });
  while (i < tokens.length) {
    if (/^[MLQC]$/i.test(tokens[i])) cmd = tokens[i++].toUpperCase();
    if (cmd === "M" || cmd === "L") {
      cur = pt();
      pts.push(cur);
    } else if (cmd === "Q") {
      const c = pt();
      const e = pt();
      for (let s = 1; s <= 8; s++) {
        const t = s / 8;
        const u = 1 - t;
        pts.push({ x: u * u * cur.x + 2 * u * t * c.x + t * t * e.x, y: u * u * cur.y + 2 * u * t * c.y + t * t * e.y });
      }
      cur = e;
    } else if (cmd === "C") {
      const c1 = pt();
      const c2 = pt();
      const e = pt();
      for (let s = 1; s <= 16; s++) {
        const t = s / 16;
        const u = 1 - t;
        const [a, b, c, f] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
        pts.push({ x: a * cur.x + b * c1.x + c * c2.x + f * e.x, y: a * cur.y + b * c1.y + c * c2.y + f * e.y });
      }
      cur = e;
    } else i++;
  }
  return pts.filter((p) => Number.isFinite(p.x) && Number.isFinite(p.y));
}

/** Where along the line to try the chip, in order of preference (fraction of the line's length). */
const CANDIDATES = [0.5, 0.42, 0.58, 0.34, 0.66, 0.26, 0.74, 0.18, 0.82];
/** Breathing room around a chip (px). */
const PAD = 4;

interface Entry {
  d: string;
  w: number;
  h: number;
  priority: number;
  pts: Pt[];
  cum: number[];
}

const overlap = (a: Box, b: Box) =>
  Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));

function pointAt(e: Entry, f: number): Pt {
  if (e.pts.length < 2) return e.pts[0] ?? { x: 0, y: 0 };
  const goal = e.cum[e.cum.length - 1] * f;
  let k = 1;
  while (k < e.cum.length - 1 && e.cum[k] < goal) k++;
  const t = (goal - e.cum[k - 1]) / (e.cum[k] - e.cum[k - 1] || 1);
  const a = e.pts[k - 1];
  const b = e.pts[k];
  return { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
}

export type LabelLayout = ReturnType<typeof createLabelLayout>;

/**
 * Shared label placement for one board. `cards` returns the rectangles chips must not cover (read at
 * placement time). Placement runs once per microtask after any change; higher `priority` (selected, picker
 * open) places first and keeps the middle.
 */
export function createLabelLayout(cards: () => Box[]) {
  const entries = new Map<string, Entry>();
  let placed = new Map<string, Pt>();
  const listeners = new Set<() => void>();
  let queued = false;

  const place = () => {
    queued = false;
    const blocked = cards();
    const chips: Box[] = [];
    const next = new Map<string, Pt>();
    const order = [...entries].sort(([a, x], [b, y]) => y.priority - x.priority || (a < b ? -1 : a > b ? 1 : 0));
    for (const [id, e] of order) {
      let best = pointAt(e, 0.5);
      let bestCost = Infinity;
      for (const f of CANDIDATES) {
        const p = pointAt(e, f);
        const box = { x: p.x - e.w / 2 - PAD, y: p.y - e.h / 2 - PAD, w: e.w + 2 * PAD, h: e.h + 2 * PAD };
        let cost = 0;
        for (const c of blocked) cost += overlap(box, c);
        // covering another label is worse than clipping a card corner
        for (const c of chips) cost += overlap(box, c) * 2;
        if (cost < bestCost) {
          bestCost = cost;
          best = p;
        }
        if (cost === 0) break;
      }
      chips.push({ x: best.x - e.w / 2 - PAD, y: best.y - e.h / 2 - PAD, w: e.w + 2 * PAD, h: e.h + 2 * PAD });
      const prev = placed.get(id);
      next.set(id, prev && Math.abs(prev.x - best.x) < 0.5 && Math.abs(prev.y - best.y) < 0.5 ? prev : best);
    }
    const changed = next.size !== placed.size || [...next].some(([id, p]) => placed.get(id) !== p);
    placed = next;
    if (changed) listeners.forEach((l) => l());
  };
  const schedule = () => {
    if (queued) return;
    queued = true;
    queueMicrotask(place);
  };

  return {
    /** An edge's current path and chip size (cheap when unchanged). */
    report(id: string, d: string, w: number, h: number, priority: number) {
      const cur = entries.get(id);
      if (cur && cur.d === d && cur.w === w && cur.h === h && cur.priority === priority) return;
      const pts = samplePath(d);
      const cum = [0];
      for (let k = 1; k < pts.length; k++) cum.push(cum[k - 1] + Math.hypot(pts[k].x - pts[k - 1].x, pts[k].y - pts[k - 1].y));
      entries.set(id, { d, w, h, priority, pts, cum });
      schedule();
    },
    remove(id: string) {
      if (entries.delete(id)) schedule();
    },
    /** Cards moved or resized: place every chip again. */
    invalidate: schedule,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => {
        listeners.delete(l);
      };
    },
    get: (id: string) => placed.get(id),
  };
}
