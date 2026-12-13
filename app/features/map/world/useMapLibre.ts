// Client-only MapLibre host. maplibre-gl (and its worker) are dynamically imported inside an effect,
// so importing this module is SSR-safe. Overlays re-render on `tick` (bumped once per frame on move).
// Pixelated styles render at a low pixel ratio; their labels move to a second, full-resolution map
// stacked right above the base canvas (camera-synced), so text stays crisp.
import type * as ML from "maplibre-gl";
import cssUrl from "maplibre-gl/dist/maplibre-gl.css?url";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import type { WorldBounds, WorldCamera } from "../types";
import { ICON_ID } from "./labelRules";
import { renderMapIcon } from "./mapIcons";
import { registerGlyphProtocol } from "./pixelFont";
import { generateStyleImage } from "./style";

export const MAPLIBRE_CSS = cssUrl;

export const DEFAULT_CAMERA: WorldCamera = { center: [12, 28], zoom: 1.6, bearing: 0, pitch: 0 };

export const pixelRatioFor = (pixelated: number) => (pixelated > 0 ? 1 / pixelated : typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);

export interface MapLibreHost {
  map: ML.Map | null;
  /** The maplibre-gl module (for Marker etc.), once loaded. */
  ml: typeof ML | null;
  /** Style loaded at least once. */
  ready: boolean;
  tick: number;
  /** lng/lat → container px */
  project: (lng: number, lat: number) => { x: number; y: number };
  /** client (viewport) px → { x: lng, y: lat } */
  unproject: (clientX: number, clientY: number) => { x: number; y: number };
  /** client px → container px */
  local: (clientX: number, clientY: number) => { x: number; y: number };
  camera: () => WorldCamera | null;
  /** GeoJSON setData on every map drawing the source (the base map and, when pixelated, the label overlay). */
  setData: (sourceId: string, data: unknown) => void;
  /** The crisp-label overlay map of a pixelated style (it holds the text layers then), else null. */
  labels: ML.Map | null;
}

const CLEAR = "rgba(0,0,0,0)";

/** A style's base (everything but text) and its labels-only twin for the crisp overlay. */
export function splitLabels(style: any): { base: any; labels: any } {
  const layers: any[] = style?.layers ?? [];
  const text = layers.filter((l) => l.type === "symbol");
  const used = new Set<string>(text.map((l) => l.source));
  if (style?.terrain?.source) used.add(style.terrain.source); // 3D: labels sit on the terrain
  return {
    base: { ...style, layers: layers.filter((l) => l.type !== "symbol") },
    labels: {
      ...style,
      sources: Object.fromEntries(Object.entries(style?.sources ?? {}).filter(([id]) => used.has(id))),
      layers: text,
      // The overlay only adds text: no background, a clear sky and fog.
      sky: { "sky-color": CLEAR, "horizon-color": CLEAR, "fog-color": CLEAR, "atmosphere-blend": 0 },
    },
  };
}

/** Generated textures / zone patterns on demand. MapLibre 6 only waits for images supplied through the
 *  resolver; adding them from `styleimagemissing` is too late for tiles already in layout (they drew blank). */
export function addGeneratedImages(m: ML.Map) {
  const add = async (id: string) => {
    try {
      const img = generateStyleImage(id) ?? (ICON_ID.test(id) ? await renderMapIcon(id) : null);
      if (img && !m.hasImage(id)) m.addImage(id, { width: img.width, height: img.height, data: img.data }, { pixelRatio: img.pixelRatio });
    } catch (err) {
      console.warn("[map] image", id, err);
    }
  };
  if (typeof m.setMissingStyleImageResolver === "function") m.setMissingStyleImageResolver(add);
  else (m as ML.Map).on("styleimagemissing", (e: { id: string }) => void add(e.id));
}

export function useMapLibre(
  container: HTMLDivElement | null,
  opts: { style: any; initial?: WorldCamera | null; bounds?: WorldBounds | null; pixelated?: number; scrollZoom?: boolean; onError?: (msg: string) => void },
): MapLibreHost {
  const [map, setMap] = useState<ML.Map | null>(null);
  const [mod, setMod] = useState<typeof ML | null>(null);
  const [overlay, setOverlay] = useState<ML.Map | null>(null);
  const [overlayLoads, bumpOverlay] = useReducer((x: number) => x + 1, 0);
  const [ready, setReady] = useState(false);
  const [tick, bump] = useReducer((x: number) => x + 1, 0);
  const optsRef = useRef(opts);
  optsRef.current = opts;

  const pixelated = (opts.pixelated ?? 0) > 0;
  const split = useMemo(() => (pixelated ? splitLabels(opts.style) : null), [opts.style, pixelated]);
  const baseStyle = split ? split.base : opts.style;
  const baseRef = useRef(baseStyle);
  baseRef.current = baseStyle;
  const labelsRef = useRef<any>(null);
  labelsRef.current = split?.labels ?? null;
  const appliedStyle = useRef<any>(null);
  const appliedLabels = useRef<any>(null);

  useEffect(() => {
    if (!container) return;
    let disposed = false;
    let m: ML.Map | null = null;
    let raf = 0;
    let ro: ResizeObserver | null = null;
    (async () => {
      const [ml, worker] = await Promise.all([import("maplibre-gl"), import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url")]);
      if (disposed) return;
      ml.setWorkerUrl(worker.default);
      registerGlyphProtocol(ml);
      const o = optsRef.current;
      const cam = o.initial ?? DEFAULT_CAMERA;
      appliedStyle.current = baseRef.current;
      m = new ml.Map({
        container,
        style: baseRef.current,
        center: cam.center,
        zoom: cam.zoom,
        bearing: cam.bearing,
        pitch: cam.pitch,
        maxPitch: 80,
        attributionControl: { compact: true },
        pixelRatio: pixelRatioFor(o.pixelated ?? 0),
        scrollZoom: o.scrollZoom !== false,
        fadeDuration: 120,
        ...(o.bounds ? { maxBounds: o.bounds } : {}),
      });
      const mm = m;
      addGeneratedImages(mm);
      const schedule = () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          bump();
        });
      };
      mm.on("move", schedule);
      mm.on("resize", schedule);
      mm.on("load", () => {
        setReady(true);
        schedule();
      });
      mm.on("error", (e: any) => {
        const msg = e?.error?.message ?? String(e?.error ?? "Map error");
        if (!/Failed to fetch|NetworkError|AbortError|404/.test(msg)) optsRef.current.onError?.(msg);
        else console.warn("[map]", msg);
      });
      ro = new ResizeObserver(() => mm.resize());
      ro.observe(container);
      setMod(ml);
      setMap(mm);
    })().catch((err) => optsRef.current.onError?.(String(err?.message ?? err)));
    return () => {
      disposed = true;
      if (raf) cancelAnimationFrame(raf);
      ro?.disconnect();
      m?.remove();
      setMap(null);
      setReady(false);
    };
  }, [container]);

  // Restyle with a diff (keeps camera, sources and generated images).
  useEffect(() => {
    if (!map || baseStyle === appliedStyle.current) return;
    appliedStyle.current = baseStyle;
    map.setStyle(baseStyle, { diff: true });
  }, [map, baseStyle]);

  useEffect(() => {
    if (!map) return;
    const pr = pixelRatioFor(opts.pixelated ?? 0);
    if (Math.abs(map.getPixelRatio() - pr) > 1e-3) map.setPixelRatio(pr);
  }, [map, opts.pixelated]);

  // Crisp labels over a pixelated base: a non-interactive full-resolution map that mirrors the camera.
  useEffect(() => {
    if (!map || !mod || !pixelated) return;
    const holder = document.createElement("div");
    // `inset` resolves against the map container; sitting right after the base canvas keeps markers
    // (appended to the same parent later) above the text, as on a single map.
    holder.style.cssText = "position:absolute;inset:0;pointer-events:none";
    const canvas = map.getCanvas();
    canvas.parentElement?.insertBefore(holder, canvas.nextSibling);
    const cam = () => ({ center: map.getCenter(), zoom: map.getZoom(), bearing: map.getBearing(), pitch: map.getPitch() });
    appliedLabels.current = labelsRef.current;
    const ov = new mod.Map({
      container: holder,
      style: labelsRef.current,
      ...cam(),
      interactive: false,
      attributionControl: false,
      maxPitch: 80,
      fadeDuration: 120,
      pixelRatio: window.devicePixelRatio || 1,
    });
    ov.getCanvas().style.imageRendering = "auto";
    addGeneratedImages(ov);
    ov.on("error", (e: any) => console.warn("[map labels]", e?.error?.message ?? e));
    ov.on("load", bumpOverlay);
    const sync = () => ov.jumpTo(cam());
    const resize = () => ov.resize();
    map.on("move", sync);
    map.on("resize", resize);
    setOverlay(ov);
    return () => {
      map.off("move", sync);
      map.off("resize", resize);
      ov.remove();
      holder.remove();
      setOverlay(null);
    };
  }, [map, mod, pixelated]);

  useEffect(() => {
    const labels = split?.labels;
    if (!overlay || !labels || labels === appliedLabels.current) return;
    appliedLabels.current = labels;
    overlay.setStyle(labels, { diff: true });
  }, [overlay, split]);

  useEffect(() => {
    if (!map) return;
    map.setMaxBounds((opts.bounds as any) ?? null);
  }, [map, opts.bounds]);

  useEffect(() => {
    if (!map) return;
    if (opts.scrollZoom === false) map.scrollZoom.disable();
    else map.scrollZoom.enable();
  }, [map, opts.scrollZoom]);

  const project = useCallback(
    (lng: number, lat: number) => {
      if (!map) return { x: -9999, y: -9999 };
      const p = map.project([lng, lat]);
      return { x: p.x, y: p.y };
    },
    [map],
  );
  const local = useCallback(
    (clientX: number, clientY: number) => {
      const rect = (map?.getContainer() ?? container)?.getBoundingClientRect();
      return rect ? { x: clientX - rect.left, y: clientY - rect.top } : { x: clientX, y: clientY };
    },
    [map, container],
  );
  const unproject = useCallback(
    (clientX: number, clientY: number) => {
      if (!map) return { x: 0, y: 0 };
      const l = local(clientX, clientY);
      const ll = map.unproject([l.x, l.y]);
      return { x: ll.lng, y: ll.lat };
    },
    [map, local],
  );
  const camera = useCallback((): WorldCamera | null => {
    if (!map) return null;
    const c = map.getCenter();
    const r = (n: number, d = 5) => Math.round(n * 10 ** d) / 10 ** d;
    return { center: [r(c.lng), r(c.lat)], zoom: r(map.getZoom(), 2), bearing: r(map.getBearing(), 1), pitch: r(map.getPitch(), 1) };
  }, [map]);
  // New identity once the overlay's style loads, so callers push their current data to it too.
  const setData = useCallback(
    (sourceId: string, data: unknown) => {
      for (const m of [map, overlay]) (m?.getSource(sourceId) as { setData?: (d: unknown) => void } | undefined)?.setData?.(data);
    },
    [map, overlay, overlayLoads], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return { map, ml: mod, ready, tick, project, unproject, local, camera, setData, labels: overlay };
}
