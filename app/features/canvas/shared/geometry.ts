// Geometry helpers shared by the canvas and relation-tree boards.

export type Side = "t" | "r" | "b" | "l";
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const OPPOSITE: Record<Side, Side> = { t: "b", b: "t", l: "r", r: "l" };

/**
 * Pick the facing sides for an edge between two rectangles (used when an edge has no stored
 * attachment points, so React Flow still draws it — and its reconnect anchors — sensibly).
 */
export function autoSides(a: Rect, b: Rect): [Side, Side] {
  const dx = b.x + b.w / 2 - (a.x + a.w / 2);
  const dy = b.y + b.h / 2 - (a.y + a.h / 2);
  if (Math.abs(dx) / Math.max(1, a.w + b.w) >= Math.abs(dy) / Math.max(1, a.h + b.h)) return dx >= 0 ? ["r", "l"] : ["l", "r"];
  return dy >= 0 ? ["b", "t"] : ["t", "b"];
}

export const contains = (outer: Rect, x: number, y: number) => x >= outer.x && x <= outer.x + outer.w && y >= outer.y && y <= outer.y + outer.h;

export function boundsOf(rects: Rect[]): Rect {
  const minX = Math.min(...rects.map((r) => r.x));
  const minY = Math.min(...rects.map((r) => r.y));
  const maxX = Math.max(...rects.map((r) => r.x + r.w));
  const maxY = Math.max(...rects.map((r) => r.y + r.h));
  return { x: minX, y: minY, w: maxX - minX, h: maxY - minY };
}
