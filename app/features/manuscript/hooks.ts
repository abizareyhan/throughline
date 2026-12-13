import { useCallback, useEffect, useRef, useState } from "react";
import type { StoryDetail } from "./types";

export interface MutateResult {
  story?: StoryDetail;
  chapterId?: string;
  draftId?: string;
  noteId?: string;
  ok?: boolean;
}
export type Mutate = (body: Record<string, unknown>) => Promise<MutateResult>;

/** Height of an element, tracked with ResizeObserver. */
export function useElementHeight<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setH(el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, h] as const;
}

/** Debounced callback (latest args win). */
export function useDebounced<A extends unknown[]>(fn: (...args: A) => void, ms = 400) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const t = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (t.current) clearTimeout(t.current);
  }, []);
  return useCallback(
    (...args: A) => {
      if (t.current) clearTimeout(t.current);
      t.current = setTimeout(() => fnRef.current(...args), ms);
    },
    [ms],
  );
}

/** Average colour of an image, nudged towards dark or light for a reading background. */
export async function imageBackground(url: string, mode: "dark" | "light"): Promise<string | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const c = document.createElement("canvas");
    c.width = c.height = 24;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 24, 24);
    const d = ctx.getImageData(0, 0, 24, 24).data;
    let r = 0;
    let g = 0;
    let b = 0;
    for (let i = 0; i < d.length; i += 4) (r += d[i]), (g += d[i + 1]), (b += d[i + 2]);
    const n = d.length / 4;
    const mix = (v: number) => Math.round(mode === "dark" ? (v / n) * 0.28 : 255 - (255 - v / n) * 0.18);
    return `#${[mix(r), mix(g), mix(b)].map((v) => v.toString(16).padStart(2, "0")).join("")}`;
  } catch {
    return null;
  }
}

export const compact = (n: number) => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));
