// Read-only real-world map for the published wiki (lazy-loaded, client-only). Renders the saved style
// recipe (incl. "Match world theme"), zones & routes as MapLibre layers, and pins / text / zone names as
// maplibregl.Markers (glued to the map) that link to cards. Readers can flip 2D ⇄ 3D locally.
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Icon } from "~/components/ui/Icon";
import { useT } from "~/i18n/react";
import { IDENTITY_VIEW, TextBox, ZoneLabel } from "../elements";
import { polygonCenter } from "../geometry";
import type { PlanLinks } from "../indoor/PlanView";
import { byZ, MAP_FONT_HREF, type MapPath, type MapPin, type MapText, type MapZone, type WorldBounds, type WorldCamera } from "../types";
import { FONTS } from "./config";
import { HIT_LAYERS, elementLayers, elementSource, elementsData } from "./elements";
import { MapMarker, fromMarker } from "./MapMarker";
import { buildStyle, normalizeRecipe, type StyleRecipe } from "./style";
import { MAPLIBRE_CSS, useMapLibre } from "./useMapLibre";
import { VIEW3D_KEY, useThemeColors, useViewMode, type WorldViewMode } from "./WorldMapEditor";

type Json = Record<string, any>;
const list = <T,>(o: unknown): T[] => (o && typeof o === "object" ? (Object.values(o) as T[]).filter((v) => v && typeof v === "object") : []);

export default function WorldMapView({ content, links, height }: { content: Json; links: PlanLinks; height?: number }) {
  const navigate = useNavigate();
  const tr = useT();
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const [rootEl, setRootEl] = useState<HTMLElement | null>(null);
  const recipe = useMemo(() => normalizeRecipe(content.worldStyle as Partial<StyleRecipe> | null), [content.worldStyle]);
  const [mode, setMode] = useState<WorldViewMode>(content.worldView === "3d" ? "3d" : "2d");
  const is3d = mode === "3d";
  const theme = useThemeColors(rootEl, !!recipe.matchTheme);
  const layers = (content.layers ?? {}) as Record<string, Json>;
  const vis = (el: { layerIds?: string[]; layerId?: string | null; hidden?: boolean }) => {
    if (el.hidden) return false;
    const ids = (el.layerIds?.length ? el.layerIds : el.layerId ? [el.layerId] : []).filter((id) => layers[id]);
    return !ids.length || ids.some((id) => layers[id]?.visible !== false);
  };
  const zones = useMemo(() => list<MapZone>(content.zones).filter(vis).sort(byZ), [content]); // eslint-disable-line react-hooks/exhaustive-deps
  const paths = useMemo(() => list<MapPath>(content.paths).filter(vis).sort(byZ), [content]); // eslint-disable-line react-hooks/exhaustive-deps
  const pins = list<MapPin>(content.pins).filter(vis).sort(byZ);
  const texts = list<MapText>(content.labels).filter(vis).sort(byZ);
  const style = useMemo(
    () => buildStyle(recipe, { sources: elementSource(elementsData(zones, paths)), layers: elementLayers(FONTS.regular), mode3d: is3d, theme }),
    [recipe, zones, paths, is3d, theme],
  );
  const home = content.worldCamera as WorldCamera | null;
  const host = useMapLibre(container, {
    style,
    initial: home ? { ...home, pitch: is3d ? Math.max(home.pitch, 45) : 0 } : null,
    bounds: (content.worldBounds as WorldBounds | null) ?? null,
    pixelated: recipe.pixelated,
    scrollZoom: false,
  });
  const map = host.map;
  useViewMode(map, is3d);

  useEffect(() => {
    if (!map) return;
    const click = (e: any) => {
      if (fromMarker(e.originalEvent)) return;
      const lyr = HIT_LAYERS.filter((l) => map.getLayer(l));
      const f = lyr.length ? map.queryRenderedFeatures(e.point, { layers: lyr })[0] : null;
      const id = f?.properties?.id;
      const el = (f?.properties?.kind === "path" ? paths : zones).find((x) => x.id === id);
      const href = el?.cardId ? links.linkFor(el.cardId) : null;
      if (href) navigate(href);
    };
    const down = (e: any) => fromMarker(e.originalEvent) && e.preventDefault();
    map.on("click", click);
    map.on("mousedown", down);
    return () => {
      map.off("click", click);
      map.off("mousedown", down);
    };
  }, [map, zones, paths, links, navigate]);

  const controls: Array<[string, string, () => void, string?]> = [
    ["plus", tr("map.zoomIn"), () => map?.zoomIn()],
    ["minus", tr("map.zoomOut"), () => map?.zoomOut()],
    ["", is3d ? tr("map.world.switch2d") : tr(VIEW3D_KEY), () => setMode(is3d ? "2d" : "3d"), is3d ? "3D" : "2D"],
    ...(home ? ([["house", tr("map.world.homeView"), () => map?.flyTo({ center: home.center, zoom: home.zoom, bearing: is3d ? home.bearing : 0, pitch: is3d ? Math.max(home.pitch, 45) : 0 })]] as Array<[string, string, () => void]>) : []),
  ];

  return (
    <figure ref={setRootEl} className="wk-border overflow-hidden rounded-2xl border">
      <link rel="stylesheet" href={MAPLIBRE_CSS} precedence="default" />
      <link rel="stylesheet" href={MAP_FONT_HREF} precedence="default" />
      <div className="relative w-full bg-[#0b0a10]" style={{ height: height ?? undefined, aspectRatio: height ? undefined : "16 / 10" }}>
        <div className="absolute inset-0" style={recipe.pixelated ? { imageRendering: "pixelated" } : undefined}>
          <div ref={setContainer} className="h-full w-full [&_canvas]:[image-rendering:inherit]" />
        </div>
        {host.ready && (
          <>
            {zones.map((z) => {
              const c = polygonCenter(z.points);
              return (
                <MapMarker key={`zl-${z.id}`} host={host} lngLat={[c.x, c.y]} z={2}>
                  <ZoneLabel zone={z} view={IDENTITY_VIEW} center={{ x: 0, y: 0 }} />
                </MapMarker>
              );
            })}
            {texts.map((t) => (
              <MapMarker key={t.id} host={host} lngLat={[t.x, t.y]} rotation={t.rotation || 0} alignMap z={4}>
                <TextBox t={{ ...t, x: 0, y: 0, rotation: 0 }} view={IDENTITY_VIEW} unit={0.7} selected={false} editing={false} interactive={false} onCommit={() => {}} />
              </MapMarker>
            ))}
            {pins.map((p) => {
              const href = p.cardId ? links.linkFor(p.cardId) : null;
              const marker = (
                <span className="flex flex-col items-center">
                  <span className="grid h-7 w-7 place-items-center rounded-full border-2 border-white/90 text-white shadow-lg" style={{ background: p.color || "#f59e0b" }}>
                    <Icon name={p.icon || "map-pin"} size={14} />
                  </span>
                  {p.label && <span className="mt-0.5 rounded bg-black/60 px-1.5 text-[11px] font-medium whitespace-nowrap text-white">{p.label}</span>}
                </span>
              );
              return (
                <MapMarker key={p.id} host={host} lngLat={[p.x, p.y]} z={3}>
                  <span className="absolute top-0 left-0 -translate-x-1/2 -translate-y-[14px]">
                    {href ? <links.Link to={href}>{marker}</links.Link> : marker}
                  </span>
                </MapMarker>
              );
            })}
          </>
        )}
        <div className="absolute top-2 right-2 flex flex-col gap-1">
          {controls.map(([icon, label, fn, text]) => (
            <button key={label} type="button" aria-label={label} onClick={fn} className="grid h-7 w-7 place-items-center rounded-lg bg-black/60 text-white shadow hover:bg-black/75">
              {text ? <span className="text-[10px] font-bold">{text}</span> : <Icon name={icon} size={14} />}
            </button>
          ))}
        </div>
      </div>
      {pins.some((p) => p.cardId && links.linkFor(p.cardId)) && (
        <figcaption className="wk-muted wk-border flex flex-wrap gap-1.5 border-t px-3 py-2 text-xs">
          <span className="mr-1">{tr("map.world.places")}</span>
          {[...new Set(pins.filter((p) => p.cardId && links.linkFor(p.cardId)).map((p) => p.cardId!))].map((id) => (
            <links.Link key={id} to={links.linkFor(id)!} className="wk-link">
              {links.titleOf(id) ?? tr("kind.card")}
            </links.Link>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
