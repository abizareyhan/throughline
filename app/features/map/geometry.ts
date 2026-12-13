import type { MapZone, XY } from "./types";

export interface Pt {
  x: number;
  y: number;
}

export const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
export const toPt = ([x, y]: XY): Pt => ({ x, y });
export const round1 = (n: number) => Math.round(n * 10) / 10;

export function bbox(points: XY[]) {
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const [x, y] of points) {
    if (x < minX) minX = x;
    if (y < minY) minY = y;
    if (x > maxX) maxX = x;
    if (y > maxY) maxY = y;
  }
  return { minX, minY, maxX, maxY };
}

export function pointInPolygon(p: Pt, pts: XY[]) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i];
    const [xj, yj] = pts[j];
    if (yi > p.y !== yj > p.y && p.x < ((xj - xi) * (p.y - yi)) / (yj - yi || 1e-9) + xi) inside = !inside;
  }
  return inside;
}

/** Area-weighted centroid; falls back to the vertex average for degenerate / concave cases. */
export function polygonCenter(pts: XY[]): Pt {
  if (!pts.length) return { x: 0, y: 0 };
  let a = 0,
    cx = 0,
    cy = 0;
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    const [x1, y1] = pts[(i + 1) % pts.length];
    const f = x0 * y1 - x1 * y0;
    a += f;
    cx += (x0 + x1) * f;
    cy += (y0 + y1) * f;
  }
  const avg = { x: pts.reduce((s, p) => s + p[0], 0) / pts.length, y: pts.reduce((s, p) => s + p[1], 0) / pts.length };
  if (Math.abs(a) < 1e-6) return avg;
  const c = { x: cx / (3 * a), y: cy / (3 * a) };
  if (pointInPolygon(c, pts)) return c;
  return pointInPolygon(avg, pts) ? avg : c;
}

export function closestOnSegment(p: Pt, a: XY, b: XY) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len2 = dx * dx + dy * dy || 1e-9;
  const t = Math.max(0, Math.min(1, ((p.x - a[0]) * dx + (p.y - a[1]) * dy) / len2));
  const x = a[0] + t * dx;
  const y = a[1] + t * dy;
  return { x, y, t, d: Math.hypot(p.x - x, p.y - y) };
}

/** Nearest edge of a closed polygon: insert a new vertex at `index + 1`. */
export function nearestEdge(p: Pt, pts: XY[]) {
  let best = { index: 0, x: 0, y: 0, d: Infinity };
  for (let i = 0; i < pts.length; i++) {
    const c = closestOnSegment(p, pts[i], pts[(i + 1) % pts.length]);
    if (c.d < best.d) best = { index: i, x: c.x, y: c.y, d: c.d };
  }
  return best;
}

export interface SnapResult extends Pt {
  kind: "vertex" | "edge" | null;
}

/**
 * Snap a point to other zones' vertices (preferred) or edges within `threshold` image px.
 * `skipVertex(zoneId, index)` excludes vertices that are being moved.
 */
export function snapPoint(
  p: Pt,
  zones: MapZone[],
  threshold: number,
  opts: { skipZone?: string | null; skipVertex?: (zoneId: string, index: number) => boolean } = {},
): SnapResult {
  let bestV: SnapResult | null = null;
  let bestVD = threshold;
  let bestE: SnapResult | null = null;
  let bestED = threshold;
  for (const z of zones) {
    if (z.id === opts.skipZone) continue;
    const pts = z.points;
    for (let i = 0; i < pts.length; i++) {
      if (opts.skipVertex?.(z.id, i)) continue;
      const d = Math.hypot(pts[i][0] - p.x, pts[i][1] - p.y);
      if (d <= bestVD) {
        bestVD = d;
        bestV = { x: pts[i][0], y: pts[i][1], kind: "vertex" };
      }
    }
    if (bestV) continue;
    for (let i = 0; i < pts.length; i++) {
      const j = (i + 1) % pts.length;
      if (opts.skipVertex?.(z.id, i) || opts.skipVertex?.(z.id, j)) continue;
      const c = closestOnSegment(p, pts[i], pts[j]);
      if (c.d <= bestED) {
        bestED = c.d;
        bestE = { x: c.x, y: c.y, kind: "edge" };
      }
    }
  }
  return bestV ?? bestE ?? { ...p, kind: null };
}

/** Vertices of other zones sitting on (x, y) — a merged border moves together. */
export function coincidentVertices(zones: MapZone[], x: number, y: number, skipZone: string, eps = 0.75) {
  const out: Array<{ zoneId: string; index: number }> = [];
  for (const z of zones) {
    if (z.id === skipZone) continue;
    z.points.forEach(([vx, vy], index) => {
      if (Math.abs(vx - x) <= eps && Math.abs(vy - y) <= eps) out.push({ zoneId: z.id, index });
    });
  }
  return out;
}
