// A React subtree glued to a lng/lat by a maplibregl.Marker: MapLibre positions the element in its
// own render loop (no React re-render per frame), so pins / labels never lag behind the map.
import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import type { MapLibreHost } from "./useMapLibre";

export const MARKER_CLASS = "tl-marker";

/** True when a DOM event started inside one of our markers (map handlers should ignore it). */
export const fromMarker = (e: Event | undefined | null) => !!(e?.target as HTMLElement | null)?.closest?.(`.${MARKER_CLASS}`);

export function MapMarker({
  host,
  lngLat,
  rotation = 0,
  alignMap = false,
  z = 0,
  children,
}: {
  host: Pick<MapLibreHost, "map" | "ml">;
  lngLat: [number, number];
  /** Degrees; relative to north when `alignMap`, else to the screen. */
  rotation?: number;
  alignMap?: boolean;
  z?: number;
  children: React.ReactNode;
}) {
  const [el] = useState(() => (typeof document === "undefined" ? null : document.createElement("div")));
  const marker = useRef<any>(null);
  const { map, ml } = host;

  useEffect(() => {
    if (!map || !ml || !el) return;
    el.className = MARKER_CLASS;
    const m = new ml.Marker({ element: el, anchor: "center", rotationAlignment: alignMap ? "map" : "viewport", pitchAlignment: "viewport", subpixelPositioning: true })
      .setLngLat(lngLat)
      .setRotation(rotation)
      .addTo(map);
    marker.current = m;
    return () => {
      m.remove();
      marker.current = null;
    };
    // Created once per map; position / rotation / alignment are synced below.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, ml, el]);

  useEffect(() => {
    if (Number.isFinite(lngLat[0]) && Number.isFinite(lngLat[1])) marker.current?.setLngLat(lngLat);
  }, [lngLat[0], lngLat[1]]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    marker.current?.setRotation(rotation);
  }, [rotation]);
  useEffect(() => {
    marker.current?.setRotationAlignment(alignMap ? "map" : "viewport");
  }, [alignMap]);
  useEffect(() => {
    if (el) el.style.zIndex = String(z);
  }, [el, z]);

  return el ? createPortal(children, el) : null;
}
