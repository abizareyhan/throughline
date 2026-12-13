import { useSyncExternalStore } from "react";

/**
 * Shared view of the active tab's column strip (routes/workspace/doc.tsx), so the trail in the tab
 * row can show which columns are on screen and scroll one into view. Also the per-document column
 * widths: remembered on this device (localStorage), since the right width depends on the screen.
 */

// ── Visible columns ─────────────────────────────────────────────────────────

const EMPTY: string[] = [];
let strip: HTMLElement | null = null;
let visible: string[] = EMPTY;
const visibleSubs = new Set<() => void>();

export function registerStrip(el: HTMLElement | null) {
  strip = el;
  if (!el) setVisibleColumns(EMPTY);
}

export function setVisibleColumns(ids: string[]) {
  if (ids.length === visible.length && ids.every((id, i) => id === visible[i])) return;
  visible = ids;
  visibleSubs.forEach((f) => f());
}

export function useVisibleColumns() {
  return useSyncExternalStore(
    (f) => (visibleSubs.add(f), () => void visibleSubs.delete(f)),
    () => visible,
    () => EMPTY,
  );
}

export function scrollToColumn(id: string) {
  const col = strip?.querySelector<HTMLElement>(`[data-doc-id="${CSS.escape(id)}"]`);
  col?.scrollIntoView({ behavior: "smooth", inline: "nearest", block: "nearest" });
}

/** Width of the strip the columns live in (for "fit all" and the resize limit). */
export const stripWidth = () => strip?.clientWidth ?? 0;

// ── Widths ──────────────────────────────────────────────────────────────────

export const MIN_COLUMN = 320;
/** Space always left for the neighbouring columns when dragging one wider. */
const KEEP_VISIBLE = 120;
const WIDE_KINDS = new Set(["map", "canvas", "timeline", "graph", "tree"]);

export const defaultColumnWidth = (kind: string) => (WIDE_KINDS.has(kind) ? 720 : 460);
export const clampColumn = (w: number) => Math.round(Math.max(MIN_COLUMN, Math.min(w, Math.max(MIN_COLUMN, stripWidth() - KEEP_VISIBLE))));

type Widths = Record<string, number>;
const widthsByWorld = new Map<string, Widths>();
const widthSubs = new Set<() => void>();
const storageKey = (worldId: string) => `tl:column-widths:${worldId}`;

function read(worldId: string): Widths {
  let w = widthsByWorld.get(worldId);
  if (w) return w;
  w = {};
  try {
    const raw = typeof localStorage !== "undefined" ? localStorage.getItem(storageKey(worldId)) : null;
    if (raw) w = JSON.parse(raw) as Widths;
  } catch {
    /* ignore */
  }
  widthsByWorld.set(worldId, w);
  return w;
}

/** Update widths; `persist: false` while dragging (written once when the drag ends). */
export function setColumnWidths(worldId: string, patch: Record<string, number | null>, persist = true) {
  const next = { ...read(worldId) };
  for (const [id, w] of Object.entries(patch)) {
    if (w == null) delete next[id];
    else next[id] = w;
  }
  widthsByWorld.set(worldId, next);
  widthSubs.forEach((f) => f());
  if (!persist) return;
  try {
    localStorage.setItem(storageKey(worldId), JSON.stringify(next));
  } catch {
    /* ignore */
  }
}

const NO_WIDTHS: Widths = {};

/** Saved widths for this world (empty on the server; widths come in after hydration). */
export function useColumnWidths(worldId: string) {
  return useSyncExternalStore(
    (f) => (widthSubs.add(f), () => void widthSubs.delete(f)),
    () => read(worldId),
    () => NO_WIDTHS,
  );
}
