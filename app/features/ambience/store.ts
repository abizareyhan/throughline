// Ambience state shared by every ambience control on the page (top bar, Home chips, landing teaser).
import { useSyncExternalStore } from "react";
import { type AmbienceMode, ambienceEngine } from "./engine";
import { DEFAULT_PINS, STATION_BY_ID } from "./stations";

export interface AmbienceState {
  stationId: string | null;
  volume: number;
  mode: AmbienceMode;
  pins: string[];
}

const KEY = "tl:ambience";
const DEFAULT: AmbienceState = { stationId: null, volume: 0.7, mode: "fm", pins: DEFAULT_PINS };

let state: AmbienceState = DEFAULT;
const listeners = new Set<() => void>();

if (typeof window !== "undefined") {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<AmbienceState> | null;
    if (saved) {
      state = {
        ...state,
        volume: typeof saved.volume === "number" ? Math.max(0, Math.min(1, saved.volume)) : state.volume,
        mode: saved.mode === "am" ? "am" : "fm",
        pins: Array.isArray(saved.pins) ? saved.pins.filter((id) => STATION_BY_ID.has(id)) : state.pins,
      };
    }
  } catch {
    /* ignore corrupt storage */
  }
  ambienceEngine.setVolume(state.volume);
  ambienceEngine.setMode(state.mode);
}

function set(patch: Partial<AmbienceState>) {
  state = { ...state, ...patch };
  try {
    const { volume, mode, pins } = state;
    localStorage.setItem(KEY, JSON.stringify({ volume, mode, pins }));
  } catch {
    /* private mode */
  }
  listeners.forEach((l) => l());
}

export const ambience = {
  get: () => state,
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  play(id: string) {
    const def = STATION_BY_ID.get(id);
    if (!def) return;
    if (ambienceEngine.play(def)) set({ stationId: id });
  },
  stop() {
    ambienceEngine.stop();
    set({ stationId: null });
  },
  toggle(id: string) {
    if (state.stationId === id) ambience.stop();
    else ambience.play(id);
  },
  setVolume(v: number) {
    ambienceEngine.setVolume(v);
    set({ volume: v });
  },
  setMode(m: AmbienceMode) {
    ambienceEngine.setMode(m);
    set({ mode: m });
  },
  togglePin(id: string) {
    set({ pins: state.pins.includes(id) ? state.pins.filter((p) => p !== id) : [...state.pins, id] });
  },
};

export function useAmbienceState() {
  return useSyncExternalStore(ambience.subscribe, ambience.get, () => DEFAULT);
}
