// Static (read-only) floor-plan rendering: template previews and the published wiki. SSR-safe.
import { useId, useState, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { useT } from "~/i18n/react";
import { polygonCenter } from "../geometry";
import { byZ, fontStack, planTheme, textPx, zoneLabelStyle, DEFAULT_PLAN, type MapFixture, type MapFloor, type MapPin, type MapText, type MapWall, type MapZone, type PlanSettings } from "../types";
import { IsoPlan } from "./IsoPlan";
import { FixturesLayer, PlanBase, WallsLayer, isOpening } from "./PlanLayer";

type Json = Record<string, any>;

export interface PlanContent {
  plan?: Partial<PlanSettings> | null;
  floors?: Record<string, MapFloor> | MapFloor[];
  zones?: Record<string, MapZone> | MapZone[];
  walls?: Record<string, MapWall> | MapWall[];
  fixtures?: Record<string, MapFixture> | MapFixture[];
  labels?: Record<string, MapText> | MapText[];
  pins?: Record<string, MapPin> | MapPin[];
  layers?: Record<string, Json>;
}

const list = <T,>(o: unknown): T[] => (Array.isArray(o) ? (o as T[]) : o && typeof o === "object" ? (Object.values(o) as T[]) : []).filter((v) => v && typeof v === "object");

function layerVisible(layers: Record<string, Json> | undefined) {
  return (el: { layerIds?: string[]; layerId?: string | null; hidden?: boolean }) => {
    if (el.hidden) return false;
    const ids = (el.layerIds?.length ? el.layerIds : el.layerId ? [el.layerId] : []).filter((id) => layers?.[id]);
    return !ids.length || ids.some((id) => layers?.[id]?.visible !== false);
  };
}

export function planParts(content: PlanContent) {
  const plan = { ...DEFAULT_PLAN, ...(content.plan ?? {}) } as PlanSettings;
  const floors = list<MapFloor>(content.floors).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  return { plan, floors };
}

/** The SVG body of one floor (paper, rooms, furniture, walls, openings, room names, text). */
export function PlanSvg({ content, floorId, grid = true, roomLabels = true }: { content: PlanContent; floorId: string | null; grid?: boolean; roomLabels?: boolean }) {
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const { plan, floors } = planParts(content);
  const palette = planTheme(plan.theme);
  const first = floors[0]?.id ?? null;
  const vis = layerVisible(content.layers);
  const here = <T extends { floorId?: string | null }>(x: T) => (x.floorId || first) === floorId;
  const zones = list<MapZone>(content.zones).filter(here).filter(vis).sort(byZ);
  const walls = list<MapWall>(content.walls).filter(here).filter(vis).sort(byZ);
  const fixtures = list<MapFixture>(content.fixtures).filter(here).filter(vis).sort(byZ);
  const labels = list<MapText>(content.labels).filter(here).filter(vis).sort(byZ);
  const unit = Math.max(plan.width, plan.height) / 1600;
  const floor = floors.find((f) => f.id === floorId) ?? null;
  return (
    <>
      <PlanBase plan={plan} floor={floor} palette={palette} uid={uid} grid={grid} />
      {zones.map((z) =>
        z.points?.length > 2 ? (
          <polygon key={z.id} points={z.points.map((p) => p.join(",")).join(" ")} fill={z.color} fillOpacity={z.opacity ?? 0.5} stroke={z.color} strokeWidth={1.5} strokeLinejoin="round" />
        ) : null,
      )}
      <FixturesLayer fixtures={fixtures.filter((f) => !isOpening(f))} palette={palette} />
      <WallsLayer walls={walls} palette={palette} />
      <FixturesLayer fixtures={fixtures.filter(isOpening)} palette={palette} />
      {roomLabels &&
        zones.map((z) => {
          if (!z.label || !z.points || z.points.length < 3) return null;
          const c = polygonCenter(z.points);
          const ls = zoneLabelStyle(z);
          return (
            <text
              key={`l-${z.id}`}
              x={c.x}
              y={c.y}
              textAnchor="middle"
              dominantBaseline="central"
              transform={ls.rotation ? `rotate(${ls.rotation} ${c.x} ${c.y})` : undefined}
              fontFamily={fontStack(ls.font)}
              fontSize={ls.size * unit * 1.3}
              fontWeight={600}
              fill={ls.color}
              stroke={ls.outline}
              strokeWidth={ls.outlineWidth * unit}
              paintOrder="stroke"
            >
              {z.label}
            </text>
          );
        })}
      {labels.map((l) => (
        <text
          key={l.id}
          x={l.x}
          y={l.y}
          textAnchor="middle"
          dominantBaseline="central"
          transform={l.rotation ? `rotate(${l.rotation} ${l.x} ${l.y})` : undefined}
          fontFamily={fontStack(l.font)}
          fontSize={textPx(l.size, unit)}
          fontWeight={l.bold ? 700 : 500}
          fontStyle={l.italic ? "italic" : undefined}
          fill={l.color}
        >
          {l.text}
        </text>
      ))}
    </>
  );
}

/** Thumbnail of the first floor (template cards). */
export function PlanPreview({ content, floorId, className }: { content: PlanContent; floorId?: string | null; className?: string }) {
  const { plan, floors } = planParts(content);
  return (
    <svg viewBox={`0 0 ${plan.width} ${plan.height}`} className={className} preserveAspectRatio="xMidYMid meet" aria-hidden>
      <PlanSvg content={content} floorId={floorId ?? floors[0]?.id ?? null} grid={false} />
    </svg>
  );
}

export interface PlanLinks {
  linkFor: (id: string) => string | null;
  Link: (p: { to: string; className?: string; children: ReactNode }) => ReactNode;
  titleOf: (id: string) => string | undefined;
}

/** Published-wiki floor plan: floor tabs, rooms linking to their cards, pins. */
export function IndoorPlanView({ content, links }: { content: PlanContent; links: PlanLinks }) {
  const { plan, floors } = planParts(content);
  const t = useT();
  const [floorId, setFloorId] = useState<string | null>(floors[0]?.id ?? null);
  const active = floors.some((f) => f.id === floorId) ? floorId : (floors[0]?.id ?? null);
  const first = floors[0]?.id ?? null;
  const vis = layerVisible(content.layers);
  const here = <T extends { floorId?: string | null }>(x: T) => (x.floorId || first) === active;
  const pins = list<MapPin>(content.pins).filter(here).filter(vis);
  const rooms = list<MapZone>(content.zones).filter(here).filter(vis);
  const [iso, setIso] = useState(false);
  const isoWalls = iso ? list<MapWall>(content.walls).filter(here).filter(vis) : [];
  const isoFixtures = iso ? list<MapFixture>(content.fixtures).filter(here).filter(vis) : [];
  const isoLabels = iso ? list<MapText>(content.labels).filter(here).filter(vis) : [];
  const linked = [...rooms, ...pins, ...list<MapFixture>(content.fixtures).filter(here).filter(vis)].filter((x) => x.cardId && links.linkFor(x.cardId));
  const pct = (x: number, y: number) => ({ left: `${(x / plan.width) * 100}%`, top: `${(y / plan.height) * 100}%` });
  return (
    <figure className="wk-border overflow-hidden rounded-2xl border">
      <div className="wk-border flex flex-wrap items-center gap-1 border-b px-2 py-1.5 text-xs">
        {floors.length > 1 &&
          floors.map((f) => (
            <button key={f.id} type="button" onClick={() => setFloorId(f.id)} className={`rounded-md px-2.5 py-1 font-medium ${f.id === active ? "wk-surface-2" : "wk-muted hover:opacity-80"}`}>
              {f.name}
            </button>
          ))}
        <span className="flex-1" />
        <button type="button" aria-pressed={iso} onClick={() => setIso(!iso)} aria-label={iso ? t("map.tool.isoBack") : t("map.plan.view3d")} className={`rounded-md px-2.5 py-1 font-bold ${iso ? "wk-surface-2" : "wk-muted hover:opacity-80"}`}>
          {iso ? "2D" : "3D"}
        </button>
      </div>
      {iso ? (
        <div className="relative w-full bg-[#15131b]" style={{ aspectRatio: "16 / 10" }}>
          <IsoPlan plan={plan} palette={planTheme(plan.theme)} floor={floors.find((f) => f.id === active) ?? null} zones={rooms} walls={isoWalls} fixtures={isoFixtures} labels={isoLabels} pins={pins} />
        </div>
      ) : (
      <div className="relative w-full" style={{ aspectRatio: `${plan.width} / ${plan.height}` }}>
        <svg viewBox={`0 0 ${plan.width} ${plan.height}`} className="absolute inset-0 h-full w-full" aria-hidden>
          <PlanSvg content={content} floorId={active} />
        </svg>
        {rooms.map((z) => {
          const href = z.cardId ? links.linkFor(z.cardId) : null;
          if (!href || !z.points || z.points.length < 3) return null;
          const c = polygonCenter(z.points);
          return (
            <span key={z.id} className="absolute -translate-x-1/2 translate-y-2 text-[11px]" style={pct(c.x, c.y)}>
              <links.Link to={href} className="rounded bg-black/45 px-1.5 text-white underline decoration-white/50 hover:text-white/80">
                {links.titleOf(z.cardId!) ?? t("common.open")}
              </links.Link>
            </span>
          );
        })}
        {pins.map((p) => {
          const href = p.cardId ? links.linkFor(p.cardId) : null;
          const marker = (
            <span className="flex flex-col items-center">
              <span className="grid h-6 w-6 place-items-center rounded-full border-2 border-white/90 text-white shadow-lg" style={{ background: p.color || "#f59e0b" }}>
                <Icon name={p.icon || "map-pin"} size={13} />
              </span>
              {p.label && <span className="mt-0.5 rounded bg-black/55 px-1.5 text-[11px] font-medium whitespace-nowrap text-white">{p.label}</span>}
            </span>
          );
          return (
            <span key={p.id} className="absolute -translate-x-1/2 -translate-y-3" style={pct(p.x, p.y)}>
              {href ? <links.Link to={href}>{marker}</links.Link> : marker}
            </span>
          );
        })}
      </div>
      )}
      {linked.length > 0 && (
        <figcaption className="wk-muted wk-border flex flex-wrap gap-1.5 border-t px-3 py-2 text-xs">
          <span className="mr-1">{t("map.plan.onThisFloor")}</span>
          {[...new Set(linked.map((x) => x.cardId!))].map((id) => (
            <links.Link key={id} to={links.linkFor(id)!} className="wk-link">
              {links.titleOf(id) ?? t("kind.card")}
            </links.Link>
          ))}
        </figcaption>
      )}
    </figure>
  );
}
