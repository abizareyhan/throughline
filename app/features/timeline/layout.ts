// Pure layout helpers: greedy row stacking so labels and bars never overlap.
import type { TimelineItem } from "./model";

export const EVENT_ROW = 30;
export const PHASE_ROW = 28;
export const AGE_ROW = PHASE_ROW;
export const EVENT_PILL_H = 24;
export const PHASE_BAR_H = 22;
export const AGE_BAR_H = PHASE_BAR_H;

/** Rough pill width (icon + title), used for collision checks only. */
export function eventWidth(item: TimelineItem) {
  return Math.min(240, 40 + (item.title || "Untitled").length * 6.6 + (item.imageUrl ? 26 : 0) + (item.hidden ? 16 : 0));
}

/** Events: pill starts 12px left of its x. Returns row per id. */
export function stackEvents(items: TimelineItem[], xOf: (it: TimelineItem) => number) {
  const rows: number[] = []; // right edge per row
  const out = new Map<string, number>();
  const sorted = [...items].sort((a, b) => xOf(a) - xOf(b));
  for (const it of sorted) {
    const left = xOf(it) - 12;
    const right = left + eventWidth(it);
    let r = rows.findIndex((edge) => edge + 6 <= left);
    if (r < 0) {
      r = rows.length;
      rows.push(right);
    } else rows[r] = right;
    out.set(it.id, r);
  }
  return { rows: out, count: rows.length };
}

/** Phases: bars [x1, x2]; the label may spill past a short bar, so it reserves its own width. */
export function stackPhases(items: TimelineItem[], spanOf: (it: TimelineItem) => [number, number, number?]) {
  const rows: number[] = [];
  const out = new Map<string, number>();
  const sorted = [...items].sort((a, b) => spanOf(a)[0] - spanOf(b)[0]);
  for (const it of sorted) {
    const [x1, x2, labelW = 24] = spanOf(it);
    const right = Math.max(x2, x1 + labelW);
    let r = rows.findIndex((edge) => edge + 4 <= x1);
    if (r < 0) {
      r = rows.length;
      rows.push(right);
    } else rows[r] = right;
    out.set(it.id, r);
  }
  return { rows: out, count: rows.length };
}

export const stackAges = stackPhases;
