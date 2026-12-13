// Client-only Leaflet (CRS.Simple) host for the map background. Leaflet draws the image and handles
// pan / zoom. Annotations are React-rendered INSIDE a Leaflet pane (`pane`) so they move with the map
// in the same frame (the map pane's transform carries them while panning):
//   layer px  = image * lview.s + (lview.ox, lview.oy)   (for content portalled into `pane`)
//   screen px = image * view.s  + (view.ox, view.oy)     (for chrome outside the map, e.g. toolbars)
import type * as LT from "leaflet";
import { useCallback, useEffect, useRef, useState } from "react";
import { flushSync } from "react-dom";
import type { MapBackground } from "./types";

export interface MapView {
  /** screen px per image px */
  s: number;
  ox: number;
  oy: number;
  /** a zoom animation is running → elements transition their transforms */
  anim: boolean;
  w: number;
  h: number;
}

export interface LeafletHost {
  map: LT.Map | null;
  /** Container-relative view (updated once per frame; for chrome like floating toolbars). */
  view: MapView;
  viewRef: React.MutableRefObject<MapView>;
  /** Pane-relative view (changes only on zoom; updated synchronously with Leaflet). */
  lview: MapView;
  /** Leaflet pane that annotation overlays are portalled into. */
  pane: HTMLElement | null;
  /** client (viewport) coordinates → image pixels */
  toImage: (clientX: number, clientY: number) => { x: number; y: number };
  fit: (animate?: boolean) => void;
  zoomBy: (delta: number) => void;
  panBy: (dx: number, dy: number) => void;
}

const boundsOf = (L: typeof LT, bg: MapBackground) => L.latLngBounds([-bg.height, 0], [0, bg.width]);
const ZERO: MapView = { s: 1, ox: 0, oy: 0, anim: false, w: 0, h: 0 };

export function useLeafletMap(
  container: HTMLDivElement | null,
  bg: MapBackground | null,
  opts: { scrollZoom: boolean; doubleClickZoom: boolean; onClick?: (p: { x: number; y: number }, ev: MouseEvent) => void },
): LeafletHost {
  const [map, setMap] = useState<LT.Map | null>(null);
  const [pane, setPane] = useState<HTMLElement | null>(null);
  const LRef = useRef<typeof LT | null>(null);
  const [view, setView] = useState<MapView>(ZERO);
  const [lview, setLView] = useState<MapView>(ZERO);
  const viewRef = useRef(view);
  viewRef.current = view;
  const clickRef = useRef(opts.onClick);
  clickRef.current = opts.onClick;
  const bgRef = useRef(bg);
  bgRef.current = bg;

  useEffect(() => {
    if (!container) return;
    let disposed = false;
    let m: LT.Map | null = null;
    let ro: ResizeObserver | null = null;
    let raf = 0;

    import("leaflet").then((mod) => {
      if (disposed) return;
      const L = ((mod as any).default ?? mod) as typeof LT;
      LRef.current = L;
      m = L.map(container, {
        crs: L.CRS.Simple,
        zoomControl: false,
        attributionControl: false,
        keyboard: false,
        boxZoom: false,
        zoomSnap: 0.25,
        zoomDelta: 0.5,
        wheelPxPerZoomLevel: 110,
        minZoom: -6,
        maxZoom: 4,
        fadeAnimation: false,
        scrollWheelZoom: opts.scrollZoom,
        doubleClickZoom: opts.doubleClickZoom,
        inertia: true,
      });
      m.setView([0, 0], 0);
      const mm = m;

      // Annotation pane: lives inside the map pane, so dragging / inertia move it natively.
      const p = mm.createPane("tl-annotations");
      p.style.zIndex = "450";
      p.style.pointerEvents = "none";
      // Events on annotations are handled by React — keep Leaflet from also treating them as map
      // clicks / double-click zooms (Leaflet reads this flag on the event target).
      for (const t of ["click", "dblclick", "mousedown", "mouseup", "contextmenu"])
        p.addEventListener(t, (e) => void ((e.target as any)._leaflet_disable_events = true), true);
      (p as any)._leaflet_disable_click = true;
      // Selecting text inside an editable label must not pan the map.
      const keepEditable = (e: Event) => {
        if ((e.target as HTMLElement)?.closest?.("[contenteditable='true']")) e.stopPropagation();
      };
      p.addEventListener("mousedown", keepEditable);
      p.addEventListener("dblclick", keepEditable);
      // Zoom-animated layer (the portal target): during a zoom animation it gets the very same
      // translate+scale transition Leaflet applies to the image overlay (`.leaflet-zoom-anim
      // .leaflet-zoom-animated`), so annotations can't drift from the background. Pins / zone names
      // counter-scale (`--tl-zs`, see .tl-counter in MapEditor) to keep their screen size.
      const layer = document.createElement("div");
      layer.className = "tl-annot-layer leaflet-zoom-animated";
      layer.style.position = "absolute";
      layer.style.left = "0";
      layer.style.top = "0";
      p.appendChild(layer);
      const resetLayer = () => {
        layer.classList.remove("tl-zooming");
        layer.style.removeProperty("--tl-zs");
        layer.style.transform = "";
      };

      const read = () => {
        const o = mm.latLngToContainerPoint([0, 0]);
        const size = mm.getSize();
        setView({ s: 2 ** mm.getZoom(), ox: o.x, oy: o.y, anim: false, w: size.x, h: size.y });
      };
      const readLayer = () => {
        const po = mm.getPixelOrigin();
        const s = 2 ** mm.getZoom();
        setLView((v) => (v.s === s && v.ox === -po.x && v.oy === -po.y && !v.anim ? v : { s, ox: -po.x, oy: -po.y, anim: false, w: 0, h: 0 }));
      };
      // Microtask: runs before the next paint (same frame as Leaflet) but outside React commits.
      // Clearing the animation transform and moving to the new pane origin happen together.
      const syncLayer = () =>
        queueMicrotask(() => {
          if (disposed) return;
          resetLayer();
          flushSync(readLayer);
        });
      const schedule = () => {
        if (raf) return;
        raf = requestAnimationFrame(() => {
          raf = 0;
          read();
        });
      };
      mm.on("move zoom viewreset resize", schedule);
      mm.on("zoom viewreset zoomend resize", syncLayer);
      mm.on("zoomanim", (e: any) => {
        // Exactly what Leaflet's ImageOverlay does in _animateZoom, applied synchronously to the
        // whole annotation layer: the pane point (0,0) moves to its new layer point and scales.
        const scale = mm.getZoomScale(e.zoom);
        const origin = mm.layerPointToLatLng([0, 0]);
        const offset = (mm as any)._latLngToNewLayerPoint(origin, e.zoom, e.center);
        layer.classList.add("tl-zooming");
        layer.style.setProperty("--tl-zs", String(1 / scale));
        L.DomUtil.setTransform(layer, offset, scale);
        // Chrome (floating toolbar) follows the target view.
        const s = 2 ** e.zoom;
        const size = mm.getSize();
        queueMicrotask(() => {
          if (disposed) return;
          setView({ s, ox: size.x / 2 - e.center.lng * s, oy: size.y / 2 + e.center.lat * s, anim: true, w: size.x, h: size.y });
        });
      });
      mm.on("click", (e: LT.LeafletMouseEvent) => clickRef.current?.({ x: e.latlng.lng, y: -e.latlng.lat }, e.originalEvent));
      ro = new ResizeObserver(() => mm.invalidateSize({ pan: false }));
      ro.observe(container);
      read();
      readLayer();
      setPane(layer);
      setMap(mm);
    });

    return () => {
      disposed = true;
      ro?.disconnect();
      if (raf) cancelAnimationFrame(raf);
      m?.off();
      m?.remove();
      setMap(null);
      setPane(null);
    };
    // Options are applied in the effects below; the map is created once per container.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [container]);

  useEffect(() => {
    if (!map) return;
    if (opts.scrollZoom) map.scrollWheelZoom.enable();
    else map.scrollWheelZoom.disable();
  }, [map, opts.scrollZoom]);

  useEffect(() => {
    if (!map) return;
    if (opts.doubleClickZoom) map.doubleClickZoom.enable();
    else map.doubleClickZoom.disable();
  }, [map, opts.doubleClickZoom]);

  const fit = useCallback(
    (animate = true) => {
      const L = LRef.current;
      const b = bgRef.current;
      if (!map || !L) return;
      if (!b) return void map.setView([0, 0], 0, { animate });
      const bounds = boundsOf(L, b);
      const size = map.getSize();
      const pad = Math.min(40, Math.max(8, Math.min(size.x, size.y) * 0.06));
      map.fitBounds(bounds, { padding: [pad, pad], animate });
    },
    [map],
  );

  // Background image overlay (annotations are independent of it).
  useEffect(() => {
    const L = LRef.current;
    if (!map || !L || !bg?.url) return;
    const overlay = L.imageOverlay(bg.url, boundsOf(L, bg), { interactive: false, className: "tl-map-bg" }).addTo(map);
    return () => {
      overlay.remove();
    };
  }, [map, bg?.url, bg?.width, bg?.height]);

  // Zoom range + initial fit whenever the image size changes.
  useEffect(() => {
    const L = LRef.current;
    if (!map || !L || !bg) return;
    const bounds = boundsOf(L, bg);
    map.invalidateSize({ pan: false });
    const fitZoom = map.getBoundsZoom(bounds, false);
    map.setMinZoom(Math.floor((fitZoom - 1.5) * 4) / 4);
    map.setMaxZoom(Math.max(fitZoom + 3.5, 2));
    map.setMaxBounds(bounds.pad(0.8));
    fit(false);
  }, [map, bg?.width, bg?.height, fit]);

  const toImage = useCallback(
    (clientX: number, clientY: number) => {
      if (!map) {
        const v = viewRef.current;
        return { x: (clientX - v.ox) / v.s, y: (clientY - v.oy) / v.s };
      }
      const rect = map.getContainer().getBoundingClientRect();
      const ll = map.containerPointToLatLng([clientX - rect.left, clientY - rect.top]);
      return { x: ll.lng, y: -ll.lat };
    },
    [map],
  );

  const zoomBy = useCallback((delta: number) => map?.setZoom(map.getZoom() + delta), [map]);
  const panBy = useCallback((dx: number, dy: number) => map?.panBy([dx, dy], { animate: false }), [map]);

  return { map, view, viewRef, lview, pane, toImage, fit, zoomBy, panBy };
}
