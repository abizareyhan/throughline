// Free-draw ink: a small perfect-freehand-style outline generator (original implementation).
// A stroke is stored as raw input points [x, y, pressure] in flow coordinates; we render a filled,
// variable-width outline so pen pressure (or simulated pressure for mice) shows as line weight.

export type StrokePoint = [number, number, number];

export interface Stroke {
  id: string;
  points: StrokePoint[];
  color: string;
  width: number;
  /** Relation trees keep annotations per variant. */
  variantId?: string;
}

type Vec = [number, number];

const sub = (a: Vec, b: Vec): Vec => [a[0] - b[0], a[1] - b[1]];
const add = (a: Vec, b: Vec): Vec => [a[0] + b[0], a[1] + b[1]];
const mul = (a: Vec, s: number): Vec => [a[0] * s, a[1] * s];
const len = (a: Vec) => Math.hypot(a[0], a[1]);
const norm = (a: Vec): Vec => {
  const l = len(a);
  return l ? [a[0] / l, a[1] / l] : [1, 0];
};
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/** True when every pressure is the same (mouse / trackpad): we simulate pressure from speed. */
function isFlatPressure(points: StrokePoint[]) {
  return points.every((p) => Math.abs(p[2] - points[0][2]) < 1e-3);
}

/** Returns a closed polygon (list of points) outlining the stroke. */
export function strokeOutline(input: StrokePoint[], width: number): Vec[] {
  if (!input.length) return [];
  // 1. streamline (light low-pass filter) so jittery mouse input reads as a confident line
  const pts: StrokePoint[] = [input[0]];
  for (let i = 1; i < input.length; i++) {
    const prev = pts[pts.length - 1];
    const p = input[i];
    const t = 0.55;
    pts.push([prev[0] + (p[0] - prev[0]) * t, prev[1] + (p[1] - prev[1]) * t, p[2]]);
  }
  // keep the true end point so the stroke finishes where the pen lifted
  const last = input[input.length - 1];
  pts.push([last[0], last[1], last[2]]);

  // 2. pressure → radius
  const simulate = isFlatPressure(input);
  const radii: number[] = [];
  let pressure = 0.5;
  for (let i = 0; i < pts.length; i++) {
    if (simulate) {
      const speed = i ? len(sub([pts[i][0], pts[i][1]], [pts[i - 1][0], pts[i - 1][1]])) : 0;
      const target = 1 - clamp(speed / (width * 3.5), 0, 1);
      pressure = pressure + (target - pressure) * 0.28;
    } else pressure = clamp(pts[i][2] || 0.5, 0.05, 1);
    // gentle taper at the very start / end
    const taper = Math.min(1, (i + 1) / 4, (pts.length - i) / 4);
    radii.push((width / 2) * (0.45 + 0.55 * pressure) * (0.55 + 0.45 * taper));
  }

  // single dot
  const span = pts.reduce((m, p) => Math.max(m, Math.abs(p[0] - pts[0][0]) + Math.abs(p[1] - pts[0][1])), 0);
  if (pts.length < 2 || span < 0.5) {
    const r = Math.max(width / 2, 0.5);
    const c: Vec = [pts[0][0], pts[0][1]];
    return Array.from({ length: 16 }, (_, k) => add(c, [Math.cos((k / 16) * Math.PI * 2) * r, Math.sin((k / 16) * Math.PI * 2) * r]));
  }

  // 3. offset along normals
  const left: Vec[] = [];
  const right: Vec[] = [];
  const tangents: Vec[] = [];
  for (let i = 0; i < pts.length; i++) {
    const a: Vec = [pts[Math.max(0, i - 1)][0], pts[Math.max(0, i - 1)][1]];
    const b: Vec = [pts[Math.min(pts.length - 1, i + 1)][0], pts[Math.min(pts.length - 1, i + 1)][1]];
    const t = norm(sub(b, a));
    const n: Vec = [-t[1], t[0]];
    const p: Vec = [pts[i][0], pts[i][1]];
    tangents.push(t);
    left.push(add(p, mul(n, radii[i])));
    right.push(sub(p, mul(n, radii[i])));
  }

  // 4. round caps
  const cap = (i: number, forward: boolean): Vec[] => {
    const t = forward ? tangents[i] : mul(tangents[i], -1);
    const n: Vec = forward ? [-t[1], t[0]] : [t[1], -t[0]];
    const p: Vec = [pts[i][0], pts[i][1]];
    const out: Vec[] = [];
    for (let k = 1; k < 8; k++) {
      const th = (k / 8) * Math.PI;
      out.push(add(p, mul(add(mul(n, Math.cos(th)), mul(t, Math.sin(th))), radii[i])));
    }
    return out;
  };

  return [...left, ...cap(pts.length - 1, true), ...right.reverse(), ...cap(0, false)];
}

const r2 = (n: number) => Math.round(n * 100) / 100;

/** SVG path data for a closed outline, smoothed with quadratic curves through edge midpoints. */
export function outlineToPath(pts: Vec[]): string {
  if (pts.length < 3) return "";
  const d: (string | number)[] = ["M", r2(pts[0][0]), r2(pts[0][1]), "Q"];
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    d.push(r2(x0), r2(y0), r2((x0 + x1) / 2), r2((y0 + y1) / 2));
  }
  d.push("Z");
  return d.join(" ");
}

export const strokePath = (points: StrokePoint[], width: number) => outlineToPath(strokeOutline(points, width));

/** Distance from a point to the stroke's centre line. */
export function distanceToStroke(x: number, y: number, s: Stroke): number {
  const p = s.points;
  if (!p.length) return Infinity;
  if (p.length === 1) return Math.hypot(x - p[0][0], y - p[0][1]);
  let best = Infinity;
  for (let i = 1; i < p.length; i++) {
    const ax = p[i - 1][0];
    const ay = p[i - 1][1];
    const bx = p[i][0];
    const by = p[i][1];
    const dx = bx - ax;
    const dy = by - ay;
    const l2 = dx * dx + dy * dy;
    const t = l2 ? clamp(((x - ax) * dx + (y - ay) * dy) / l2, 0, 1) : 0;
    best = Math.min(best, Math.hypot(x - (ax + t * dx), y - (ay + t * dy)));
  }
  return best;
}

/** Bounding box of a stroke (used for quick eraser rejection). */
export function strokeBounds(s: Stroke) {
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const [x, y] of s.points) {
    minX = Math.min(minX, x);
    minY = Math.min(minY, y);
    maxX = Math.max(maxX, x);
    maxY = Math.max(maxY, y);
  }
  const pad = s.width;
  return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
}
