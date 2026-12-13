// SVG pieces of an indoor floor plan (paper + grid + traced image, walls, fixtures). Pure and SSR-safe:
// drawn in plan units inside the editor's transformed <g> and by the published wiki.
import type { MapFixture, MapFloor, MapWall, PlanPalette, PlanSettings } from "../types";
import { FixtureShape, fixtureDef } from "./fixtures";

export function PlanBase({ plan, floor, palette, uid, grid = true }: { plan: PlanSettings; floor?: MapFloor | null; palette: PlanPalette; uid: string; grid?: boolean }) {
  const g = Math.max(4, plan.grid || 20);
  const bg = floor?.background;
  return (
    <g style={{ pointerEvents: "none" }}>
      <defs>
        <pattern id={`${uid}-g1`} width={g} height={g} patternUnits="userSpaceOnUse">
          <path d={`M ${g} 0 H 0 V ${g}`} fill="none" stroke={palette.grid} strokeWidth={1} />
        </pattern>
        <pattern id={`${uid}-g5`} width={g * 5} height={g * 5} patternUnits="userSpaceOnUse">
          <path d={`M ${g * 5} 0 H 0 V ${g * 5}`} fill="none" stroke={palette.gridMajor} strokeWidth={1.4} />
        </pattern>
      </defs>
      <rect x={0} y={0} width={plan.width} height={plan.height} fill={palette.paper} />
      {bg?.url && (
        <image
          href={bg.url}
          x={bg.x || 0}
          y={bg.y || 0}
          width={(bg.width || plan.width) * (bg.scale || 1)}
          height={(bg.height || plan.height) * (bg.scale || 1)}
          opacity={bg.opacity ?? 0.5}
          preserveAspectRatio="none"
        />
      )}
      {grid && (
        <>
          <rect x={0} y={0} width={plan.width} height={plan.height} fill={`url(#${uid}-g1)`} />
          <rect x={0} y={0} width={plan.width} height={plan.height} fill={`url(#${uid}-g5)`} />
        </>
      )}
      <rect x={0} y={0} width={plan.width} height={plan.height} fill="none" stroke={palette.gridMajor} strokeWidth={2} />
    </g>
  );
}

export function WallsLayer({
  walls,
  palette,
  selectedId,
  interactive,
  accent = "var(--color-accent)",
  onDown,
  onContextMenu,
}: {
  walls: MapWall[];
  palette: PlanPalette;
  selectedId?: string | null;
  interactive?: boolean;
  accent?: string;
  onDown?: (e: React.PointerEvent, w: MapWall) => void;
  onContextMenu?: (e: React.MouseEvent, w: MapWall) => void;
}) {
  return (
    <g>
      {walls.map((w) => {
        if (!Array.isArray(w.points) || w.points.length < 2) return null;
        const pts = w.points.map((p) => p.join(",")).join(" ");
        const common = {
          points: pts,
          fill: "none",
          strokeLinejoin: "miter" as const,
          strokeLinecap: "square" as const,
          strokeMiterlimit: 3,
        };
        const El = w.closed ? "polygon" : "polyline";
        const sel = selectedId === w.id;
        return (
          <g key={w.id} opacity={w.hidden ? 0.55 : 1} data-tl-el="">
            {sel && <El {...common} stroke={accent} strokeOpacity={0.45} strokeWidth={(w.thickness || 8) + 8} />}
            <El
              {...common}
              stroke={w.color || palette.wall}
              strokeWidth={w.thickness || 8}
              style={{ pointerEvents: interactive ? "stroke" : "none", cursor: interactive ? (sel ? "move" : "pointer") : undefined }}
              onPointerDown={onDown ? (e) => onDown(e, w) : undefined}
              onContextMenu={onContextMenu ? (e) => onContextMenu(e, w) : undefined}
            />
          </g>
        );
      })}
    </g>
  );
}

export function FixturesLayer({
  fixtures,
  palette,
  selectedId,
  interactive,
  accent = "var(--color-accent)",
  onDown,
  onDoubleClick,
  onContextMenu,
  labelOf,
}: {
  fixtures: MapFixture[];
  palette: PlanPalette;
  selectedId?: string | null;
  interactive?: boolean;
  accent?: string;
  onDown?: (e: React.PointerEvent, f: MapFixture) => void;
  onDoubleClick?: (e: React.MouseEvent, f: MapFixture) => void;
  onContextMenu?: (e: React.MouseEvent, f: MapFixture) => void;
  /** Label to draw (the editor passes the content-language text); default: `f.label`. */
  labelOf?: (f: MapFixture) => string | undefined;
}) {
  return (
    <g>
      {fixtures.map((f) => {
        const def = fixtureDef(f.kind);
        const w = f.w || def.w;
        const h = f.h || def.h;
        const sel = selectedId === f.id;
        const hitH = Math.max(h, 12);
        const label = labelOf ? labelOf(f) : f.label;
        return (
          <g key={f.id} opacity={f.hidden ? 0.55 : 1} data-tl-el="">
            <FixtureShape f={f} ink={palette.ink} paper={palette.paper} />
            {label && (
              <text
                x={f.x}
                y={f.y}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize={Math.max(8, Math.min(14, Math.min(w, h) * 0.45))}
                fontWeight={600}
                fill={palette.text}
                stroke={palette.paper}
                strokeWidth={2.5}
                paintOrder="stroke"
                style={{ pointerEvents: "none", fontFamily: "Space Grotesk, system-ui, sans-serif" }}
              >
                {label}
              </text>
            )}
            <rect
              transform={`translate(${f.x} ${f.y}) rotate(${f.rotation || 0})`}
              x={-w / 2 - 2}
              y={-hitH / 2 - 2}
              width={w + 4}
              height={hitH + 4}
              fill="transparent"
              stroke={sel ? accent : "none"}
              strokeWidth={1.5}
              strokeDasharray={sel ? "4 3" : undefined}
              vectorEffect="non-scaling-stroke"
              style={{ pointerEvents: interactive ? "all" : "none", cursor: interactive ? (sel ? "move" : "pointer") : undefined }}
              onPointerDown={onDown ? (e) => onDown(e, f) : undefined}
              onDoubleClick={onDoubleClick ? (e) => onDoubleClick(e, f) : undefined}
              onContextMenu={onContextMenu ? (e) => onContextMenu(e, f) : undefined}
            />
          </g>
        );
      })}
    </g>
  );
}

export const isOpening = (f: MapFixture) => !!fixtureDef(f.kind).opening;
