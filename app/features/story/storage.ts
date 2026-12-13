// localStorage helpers for the story player (autosave, save slots, endings found). SSR-safe.
export function readLS(key: string): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writeLS(key: string, value: string | null) {
  try {
    if (typeof window === "undefined") return;
    if (value == null) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // quota / private mode — saving is best effort
  }
}

export function readJSON<T>(key: string, fallback: T): T {
  const raw = readLS(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export interface SaveSlot {
  at: string;
  sceneTitle: string;
  chapterTitle: string | null;
  steps: number;
  data: string;
}

export const SLOT_COUNT = 3;
