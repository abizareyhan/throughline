// 3D look for floor plans: a tilted axonometric view of one floor with extruded walls (cut at doors /
// windows), rooms and furniture on the floor, upright room names and raised pins. Pure SVG (SSR-safe);
// drag to orbit / tilt, wheel to zoom.
import { useId, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { polygonCenter } from "../geometry";
import { fontStack, zoneLabelStyle, type MapFixture, type MapFloor, type MapPin, type MapText, type MapWall, type MapZone, type PlanPalette, type PlanSettings, type XY } from "../types";
import { fixtureDef } from "./fixtures";
import { FixturesLayer, PlanBase, isOpening } from "./PlanLayer";

const WALL_H = 110; // ≈ 2.75 m at 40 units per metre
const DOOR_HEAD = 84;
const SILL = 36;
const WIN_HEAD = 86;

export interface IsoPlanProps {
  plan: PlanSettings;
  palette: PlanPalette;
  floor?: MapFloor | null;
  zones: MapZone[];
  walls: MapWall[];
  fixtures: MapFixture[];
  labels?: MapText[];
  pins?: MapPin[];
  className?: string;
  /** Show orbit buttons + allow drag / wheel. */
  controls?: boolean;
  onExit?: () => void;
}

function hexMix(a: string, b: string, t: number) {
  const p = (h: string) => {
    const m = /^#?([0-9a-f]{6})$/i.exec(h ?? "");
    const n = m ? parseInt(m[1], 16) : 0x888888;
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  };
  const A = p(a),
    B = p(b);
  return `#${A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, "0")).join("")}`;
}

interface Face {
  pts: Array<[number, number]>;
  depth: number;
  fill: string;
  stroke: string;
}

export function IsoPlan({ plan, palette, floor, zones, walls, fixtures, labels = [], pins = [], className, controls = true, onExit }: IsoPlanProps) {
  const [yaw, setYaw] = useState(-30);
  const [elev, setElev] = useState(52);
  const [zoom, setZoom] = useState(1);
  const drag = useRef<{ x: number; y: number } | null>(null);
  const uid = `iso${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const tr = useT();

  // Content bounds (rooms + walls; whole plan when empty).
  const bounds = useMemo(() => {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const el of [...zones, ...walls]) for (const [x, y] of el.points ?? []) (minX = Math.min(minX, x)), (minY = Math.min(minY, y)), (maxX = Math.max(maxX, x)), (maxY = Math.max(maxY, y));
    for (const f of fixtures) (minX = Math.min(minX, f.x)), (minY = Math.min(minY, f.y)), (maxX = Math.max(maxX, f.x)), (maxY = Math.max(maxY, f.y));
    if (!Number.isFinite(minX)) return { minX: 0, minY: 0, maxX: plan.width, maxY: plan.height };
    const pad = 40;
    return { minX: minX - pad, minY: minY - pad, maxX: maxX + pad, maxY: maxY + pad };
  }, [zones, walls, fixtures, plan.width, plan.height]);
  const cx = (bounds.minX + bounds.maxX) / 2,
    cy = (bounds.minY + bounds.maxY) / 2;

  const yr = (yaw * Math.PI) / 180,
    er = (elev * Math.PI) / 180;
  const cs = Math.cos(yr),
    sn = Math.sin(yr),
    se = Math.sin(er),
    ce = Math.cos(er);
  const rot = (x: number, y: number) => [(x - cx) * cs - (y - cy) * sn, (x - cx) * sn + (y - cy) * cs] as const;
  const proj = (x: number, y: number, z = 0): [number, number] => {
    const [rx, ry] = rot(x, y);
    return [rx, ry * se - z * ce];
  };
  const ground = `matrix(${cs} ${sn * se} ${-sn} ${cs * se} ${-(cx * cs - cy * sn)} ${-(cx * sn + cy * cs) * se})`;

  // Extruded wall faces (painter's order: far → near).
  const faces = useMemo(() => {
    const out: Face[] = [];
    const openings = fixtures.filter(isOpening);
    const light = [Math.cos(-0.8), Math.sin(-0.8)];
    for (const w of walls) {
      const pts = w.points ?? [];
      const n = pts.length;
      const segs = w.closed ? n : n - 1;
      const t = Math.max(2, w.thickness || 8);
      const wallCol = w.color || palette.wall;
      const side = hexMix(wallCol, "#ffffff", 0.55);
      for (let i = 0; i < segs; i++) {
        const a = pts[i],
          b = pts[(i + 1) % n];
        const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        if (len < 0.5) continue;
        const u = [(b[0] - a[0]) / len, (b[1] - a[1]) / len];
        const nrm = [-u[1], u[0]];
        // Opening intervals along this segment.
        const cuts: Array<{ s0: number; s1: number; win: boolean }> = [];
        for (const f of openings) {
          const s = (f.x - a[0]) * u[0] + (f.y - a[1]) * u[1];
          const d = Math.abs((f.x - a[0]) * nrm[0] + (f.y - a[1]) * nrm[1]);
          const fr = ((f.rotation || 0) * Math.PI) / 180;
          const aligned = Math.abs(Math.cos(fr) * u[1] - Math.sin(fr) * u[0]) < 0.3;
          if (s < -2 || s > len + 2 || d > Math.max(t, f.h || 8) || !aligned) continue;
          const half = (f.w || fixtureDef(f.kind).w) / 2;
          cuts.push({ s0: Math.max(0, s - half), s1: Math.min(len, s + half), win: f.kind === "window" });
        }
        cuts.sort((p, q) => p.s0 - q.s0);
        const pieces: Array<{ s0: number; s1: number; z0: number; z1: number }> = [];
        let cur = 0;
        for (const c of cuts) {
          if (c.s0 > cur) pieces.push({ s0: cur, s1: c.s0, z0: 0, z1: WALL_H });
          if (c.win) pieces.push({ s0: c.s0, s1: c.s1, z0: 0, z1: SILL }, { s0: c.s0, s1: c.s1, z0: WIN_HEAD, z1: WALL_H });
          else pieces.push({ s0: c.s0, s1: c.s1, z0: DOOR_HEAD, z1: WALL_H });
          cur = Math.max(cur, c.s1);
        }
        if (cur < len) pieces.push({ s0: cur, s1: len, z0: 0, z1: WALL_H });
        for (const pc of pieces) {
          const at = (s: number, off: number): XY => [a[0] + u[0] * s + nrm[0] * off, a[1] + u[1] * s + nrm[1] * off];
          const A0 = at(pc.s0, t / 2),
            A1 = at(pc.s1, t / 2),
            B1 = at(pc.s1, -t / 2),
            B0 = at(pc.s0, -t / 2);
          const quad = (p: XY, q: XY, nx: number, ny: number) => {
            const vis = nx * sn + ny * cs; // rotated normal's screen-down component
            if (vis <= 0.001) return;
            const shade = 0.78 + 0.22 * Math.max(0, nx * light[0] + ny * light[1]);
            const [, dy] = rot((p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
            out.push({
              pts: [proj(p[0], p[1], pc.z0), proj(q[0], q[1], pc.z0), proj(q[0], q[1], pc.z1), proj(p[0], p[1], pc.z1)],
              depth: dy + (pc.z0 > 0 ? 0.01 : 0),
              fill: hexMix(side, "#000000", 1 - shade),
              stroke: hexMix(side, "#000000", 0.35),
            });
          };
          quad(A0, A1, nrm[0], nrm[1]);
          quad(B1, B0, -nrm[0], -nrm[1]);
          quad(B0, A0, -u[0], -u[1]);
          quad(A1, B1, u[0], u[1]);
          const [, ty] = rot((A0[0] + B1[0]) / 2, (A0[1] + B1[1]) / 2);
          out.push({ pts: [proj(...A0, pc.z1), proj(...A1, pc.z1), proj(...B1, pc.z1), proj(...B0, pc.z1)], depth: ty + 0.5, fill: wallCol, stroke: wallCol });
        }
      }
    }
    return out.sort((p, q) => p.depth - q.depth);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [walls, fixtures, palette.wall, yaw, elev, cx, cy]);

  // viewBox around the projected content (+ wall height), scaled by zoom.
  const corners: XY[] = [
    [bounds.minX, bounds.minY],
    [bounds.maxX, bounds.minY],
    [bounds.maxX, bounds.maxY],
    [bounds.minX, bounds.maxY],
  ];
  const pr = corners.flatMap(([x, y]) => [proj(x, y, 0), proj(x, y, WALL_H)]);
  const minX = Math.min(...pr.map((p) => p[0])),
    maxX = Math.max(...pr.map((p) => p[0])),
    minY = Math.min(...pr.map((p) => p[1])),
    maxY = Math.max(...pr.map((p) => p[1]));
  const vw = (maxX - minX) / zoom,
    vh = (maxY - minY) / zoom;
  const vcx = (minX + maxX) / 2,
    vcy = (minY + maxY) / 2;
  const viewBox = `${vcx - vw / 2 - 20} ${vcy - vh / 2 - 20} ${vw + 40} ${vh + 40}`;

  const onPointerDown = (e: React.PointerEvent) => {
    if (!controls || e.button !== 0) return;
    (e.currentTarget as Element).setPointerCapture(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY };
  };
  const onPointerMove = (e: React.PointerEvent) => {
    const d = drag.current;
    if (!d) return;
    setYaw((y) => y + (e.clientX - d.x) * 0.4);
    setElev((v) => Math.max(22, Math.min(88, v - (e.clientY - d.y) * 0.3)));
    drag.current = { x: e.clientX, y: e.clientY };
  };

  return (
    <div className={cn("relative h-full w-full select-none", className)}>
      <svg
        viewBox={viewBox}
        className={cn("h-full w-full", controls && "cursor-grab active:cursor-grabbing")}
        preserveAspectRatio="xMidYMid meet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onWheel={controls ? (e) => setZoom((z) => Math.max(0.5, Math.min(6, z * Math.exp(-e.deltaY * 0.0015)))) : undefined}
        role="img"
        aria-label={tr("map.iso.aria")}
      >
        <defs>
          <clipPath id={`${uid}-clip`}>
            <rect x={bounds.minX} y={bounds.minY} width={bounds.maxX - bounds.minX} height={bounds.maxY - bounds.minY} />
          </clipPath>
        </defs>
        {/* Floor: paper, rooms, furniture — one affine transform onto the ground plane. */}
        <g transform={ground}>
          <g clipPath={`url(#${uid}-clip)`}>
            <PlanBase plan={plan} floor={floor} palette={palette} uid={uid} />
          </g>
          <rect x={bounds.minX} y={bounds.minY} width={bounds.maxX - bounds.minX} height={bounds.maxY - bounds.minY} fill="none" stroke={palette.gridMajor} strokeWidth={3} />
          {zones.map((z) =>
            z.points?.length > 2 ? <polygon key={z.id} points={z.points.map((p) => p.join(",")).join(" ")} fill={z.color} fillOpacity={Math.min(1, (z.opacity ?? 0.5) + 0.15)} stroke={z.color} strokeWidth={1.5} /> : null,
          )}
          <FixturesLayer fixtures={fixtures} palette={palette} />
        </g>
        {/* Walls */}
        {faces.map((f, i) => (
          <polygon key={i} points={f.pts.map((p) => p.join(",")).join(" ")} fill={f.fill} stroke={f.stroke} strokeWidth={0.6} strokeLinejoin="round" />
        ))}
        {/* Room names, text and pins stay upright. */}
        {zones.map((z) => {
          if (!z.label || !z.points || z.points.length < 3) return null;
          const c = polygonCenter(z.points);
          const [x, y] = proj(c.x, c.y, 0);
          const ls = zoneLabelStyle(z);
          return (
            <text key={`l-${z.id}`} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontFamily={fontStack(ls.font)} fontSize={15} fontWeight={700} fill={ls.color} stroke={ls.outline} strokeWidth={3} paintOrder="stroke">
              {z.label}
            </text>
          );
        })}
        {labels.map((l) => {
          const [x, y] = proj(l.x, l.y, 0);
          return (
            <text key={l.id} x={x} y={y} textAnchor="middle" dominantBaseline="central" fontFamily={fontStack(l.font)} fontSize={16} fontStyle={l.italic ? "italic" : undefined} fontWeight={l.bold ? 700 : 500} fill={l.color} stroke={palette.paper} strokeWidth={2.5} paintOrder="stroke">
              {l.text}
            </text>
          );
        })}
        {pins.map((p) => {
          const [x, y] = proj(p.x, p.y, 0);
          const [, ty] = proj(p.x, p.y, 60);
          return (
            <g key={p.id}>
              <line x1={x} y1={y} x2={x} y2={ty} stroke="#16161c" strokeWidth={1.5} />
              <circle cx={x} cy={ty} r={9} fill={p.color || "#fbbf24"} stroke="#ffffff" strokeWidth={2} />
              {p.label && (
                <text x={x} y={ty - 15} textAnchor="middle" fontSize={12} fontWeight={700} fill="#ffffff" stroke="#16161c" strokeWidth={3} paintOrder="stroke">
                  {p.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
      {controls && (
        <div className="absolute right-2 bottom-2 flex items-center gap-1 rounded-xl bg-black/55 p-1 text-white shadow-lg">
          <button type="button" aria-label={tr("map.iso.orbitLeft")} onClick={() => setYaw((y) => y - 45)} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/15">
            <Icon name="rotate-ccw" size={14} />
          </button>
          <button type="button" aria-label={tr("map.iso.orbitRight")} onClick={() => setYaw((y) => y + 45)} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/15">
            <Icon name="rotate-cw" size={14} />
          </button>
          <button
            type="button"
            aria-label={tr("map.iso.reset")}
            onClick={() => {
              setYaw(-30);
              setElev(52);
              setZoom(1);
            }}
            className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/15"
          >
            <Icon name="scan" size={14} />
          </button>
          {onExit && (
            <button type="button" aria-label={tr("map.iso.back2d")} onClick={onExit} className="h-7 rounded-lg px-2 text-[11px] font-bold hover:bg-white/15">
              2D
            </button>
          )}
        </div>
      )}
    </div>
  );
}
