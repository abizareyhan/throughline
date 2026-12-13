// Floor-plan stamps: doors & windows, structure, furniture and fixtures. Every drawing is original,
// deliberately simple line-art in a local box centred on (0, 0) with the x axis along the wall.
import type { ReactNode } from "react";
import type { MapFixture } from "../types";

export interface FixtureColors {
  fill: string;
  ink: string;
  paper: string;
}

export type FixtureGroup = "Doors & windows" | "Structure" | "Furniture" | "School & office" | "Kitchen & bath" | "Outdoor" | "Fantasy" | "Sci-fi";

export const FIXTURE_GROUPS: FixtureGroup[] = ["Doors & windows", "Structure", "Furniture", "School & office", "Kitchen & bath", "Outdoor", "Fantasy", "Sci-fi"];

export interface FixtureDef {
  kind: string;
  name: string;
  group: FixtureGroup;
  w: number;
  h: number;
  fill: string;
  /** Sits inside a wall (doors, windows): snaps onto walls and takes the wall's angle / thickness. */
  opening?: boolean;
  draw: (w: number, h: number, c: FixtureColors) => ReactNode;
}

const SW = 1.2;
const st = (c: FixtureColors, w = SW) => ({ stroke: c.ink, strokeWidth: w, strokeLinejoin: "round" as const, strokeLinecap: "round" as const });
const box = (w: number, h: number, c: FixtureColors, fill = c.fill, rx = 1.5) => <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={rx} fill={fill} {...st(c)} />;
const ln = (x1: number, y1: number, x2: number, y2: number, c: FixtureColors, w = SW, dash?: string) => <line x1={x1} y1={y1} x2={x2} y2={y2} {...st(c, w)} strokeDasharray={dash} />;
const circ = (cx: number, cy: number, r: number, c: FixtureColors, fill = c.fill, w = SW) => <circle cx={cx} cy={cy} r={r} fill={fill} {...st(c, w)} />;
const gap = (w: number, h: number, c: FixtureColors) => <rect x={-w / 2} y={-h / 2 - 1} width={w} height={h + 2} fill={c.paper} />;
const range = (n: number) => Array.from({ length: n }, (_, i) => i);

const WOOD = "#c9a26b";
const FABRIC = "#9fb3c8";
const WHITE = "#f8fafc";
const METAL = "#b7c0c9";
const GREEN = "#6cae5b";
const STONE = "#a39b8f";

export const FIXTURES: FixtureDef[] = [
  // ── Doors & windows ──
  {
    kind: "door",
    name: "Door",
    group: "Doors & windows",
    w: 36,
    h: 8,
    fill: WHITE,
    opening: true,
    draw: (w, h, c) => (
      <>
        {gap(w, h, c)}
        {ln(-w / 2, -h / 2, -w / 2, -h / 2 - w, c, 1.8)}
        <path d={`M ${-w / 2} ${-h / 2 - w} A ${w} ${w} 0 0 1 ${w / 2} ${-h / 2}`} fill="none" {...st(c, 0.8)} strokeDasharray="3 2" />
        {ln(-w / 2, -h / 2, -w / 2, h / 2, c)}
        {ln(w / 2, -h / 2, w / 2, h / 2, c)}
      </>
    ),
  },
  {
    kind: "double-door",
    name: "Double door",
    group: "Doors & windows",
    w: 64,
    h: 8,
    fill: WHITE,
    opening: true,
    draw: (w, h, c) => {
      const r = w / 2;
      return (
        <>
          {gap(w, h, c)}
          {ln(-w / 2, -h / 2, -w / 2, -h / 2 - r, c, 1.8)}
          {ln(w / 2, -h / 2, w / 2, -h / 2 - r, c, 1.8)}
          <path d={`M ${-w / 2} ${-h / 2 - r} A ${r} ${r} 0 0 1 0 ${-h / 2} A ${r} ${r} 0 0 1 ${w / 2} ${-h / 2 - r}`} fill="none" {...st(c, 0.8)} strokeDasharray="3 2" />
          {ln(-w / 2, -h / 2, -w / 2, h / 2, c)}
          {ln(w / 2, -h / 2, w / 2, h / 2, c)}
        </>
      );
    },
  },
  {
    kind: "sliding-door",
    name: "Sliding door",
    group: "Doors & windows",
    w: 48,
    h: 8,
    fill: WHITE,
    opening: true,
    draw: (w, h, c) => (
      <>
        {gap(w, h, c)}
        <rect x={-w / 2} y={-h / 2 + 0.5} width={w * 0.56} height={h * 0.38} fill={c.fill} {...st(c, 0.9)} />
        <rect x={w / 2 - w * 0.56} y={0} width={w * 0.56} height={h * 0.38} fill={c.fill} {...st(c, 0.9)} />
      </>
    ),
  },
  {
    kind: "window",
    name: "Window",
    group: "Doors & windows",
    w: 48,
    h: 8,
    fill: "#cfe8f7",
    opening: true,
    draw: (w, h, c) => (
      <>
        {gap(w, h, c)}
        <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={c.fill} {...st(c, 0.9)} />
        {ln(-w / 2, 0, w / 2, 0, c, 0.8)}
      </>
    ),
  },
  {
    kind: "archway",
    name: "Opening",
    group: "Doors & windows",
    w: 40,
    h: 8,
    fill: WHITE,
    opening: true,
    draw: (w, h, c) => (
      <>
        {gap(w, h, c)}
        {ln(-w / 2, -h / 2, -w / 2, h / 2, c, 1.6)}
        {ln(w / 2, -h / 2, w / 2, h / 2, c, 1.6)}
      </>
    ),
  },
  {
    kind: "airlock",
    name: "Airlock door",
    group: "Doors & windows",
    w: 48,
    h: 10,
    fill: "#6f8499",
    opening: true,
    draw: (w, h, c) => (
      <>
        {gap(w, h, c)}
        <rect x={-w / 2} y={-h / 2} width={w / 2 - 1} height={h} fill={c.fill} {...st(c, 0.9)} />
        <rect x={1} y={-h / 2} width={w / 2 - 1} height={h} fill={c.fill} {...st(c, 0.9)} />
        <path d={`M ${-w / 4 - 3} ${-2} l 3 2 l -3 2 M ${w / 4 + 3} ${-2} l -3 2 l 3 2`} fill="none" {...st(c, 0.9)} />
      </>
    ),
  },

  // ── Structure ──
  {
    kind: "stairs",
    name: "Stairs",
    group: "Structure",
    w: 40,
    h: 100,
    fill: WHITE,
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 0)}
        {range(Math.max(2, Math.floor(h / 10)) - 1).map((i) => {
          const y = -h / 2 + (i + 1) * (h / Math.max(2, Math.floor(h / 10)));
          return <line key={i} x1={-w / 2} y1={y} x2={w / 2} y2={y} {...st(c, 0.8)} />;
        })}
        {ln(0, h / 2 - 6, 0, -h / 2 + 8, c, 1)}
        <path d={`M -4 ${-h / 2 + 13} L 0 ${-h / 2 + 7} L 4 ${-h / 2 + 13}`} fill="none" {...st(c, 1)} />
      </>
    ),
  },
  {
    kind: "elevator",
    name: "Elevator",
    group: "Structure",
    w: 56,
    h: 56,
    fill: "#e5e7eb",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 0)}
        {ln(-w / 2 + 6, -h / 2 + 6, w / 2 - 6, h / 2 - 6, c, 0.9)}
        {ln(w / 2 - 6, -h / 2 + 6, -w / 2 + 6, h / 2 - 6, c, 0.9)}
        <rect x={-w / 2 + 6} y={-h / 2 + 6} width={w - 12} height={h - 12} fill="none" {...st(c, 0.9)} />
      </>
    ),
  },
  { kind: "column", name: "Column", group: "Structure", w: 16, h: 16, fill: "#5b5866", draw: (w, h, c) => box(w, h, c, c.fill, 1) },
  {
    kind: "stage",
    name: "Stage",
    group: "Structure",
    w: 200,
    h: 90,
    fill: "#d9b98a",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 2)}
        {ln(-w / 2 + 6, h / 2 - 8, w / 2 - 6, h / 2 - 8, c, 0.8)}
        {range(5).map((i) => (
          <line key={i} x1={-w / 2 + ((i + 1) * w) / 6} y1={-h / 2} x2={-w / 2 + ((i + 1) * w) / 6} y2={h / 2 - 8} {...st(c, 0.4)} opacity={0.5} />
        ))}
      </>
    ),
  },
  {
    kind: "fireplace",
    name: "Fireplace",
    group: "Structure",
    w: 56,
    h: 20,
    fill: STONE,
    draw: (w, h, c) => (
      <>
        {box(w, h, c)}
        <rect x={-w / 2 + 10} y={-h / 2 + 4} width={w - 20} height={h - 4} fill="#2b2622" {...st(c, 0.8)} />
        <path d={`M -5 ${h / 2 - 2} Q -6 ${-2} 0 ${-h / 2 + 5} Q 6 ${-2} 5 ${h / 2 - 2} Z`} fill="#f59e0b" stroke="none" />
      </>
    ),
  },
  {
    kind: "railing",
    name: "Railing",
    group: "Structure",
    w: 100,
    h: 4,
    fill: METAL,
    draw: (w, _h, c) => (
      <>
        {ln(-w / 2, 0, w / 2, 0, c, 1.4)}
        {range(Math.max(2, Math.round(w / 20)) + 1).map((i) => (
          <circle key={i} cx={-w / 2 + (i * w) / Math.max(2, Math.round(w / 20))} cy={0} r={1.8} fill={c.ink} />
        ))}
      </>
    ),
  },

  // ── Furniture ──
  {
    kind: "desk",
    name: "Desk",
    group: "Furniture",
    w: 48,
    h: 28,
    fill: WOOD,
    draw: (w, h, c) => (
      <>
        {box(w, h, c)}
        <rect x={w / 2 - 14} y={-h / 2 + 3} width={10} height={h - 6} fill="none" {...st(c, 0.6)} />
      </>
    ),
  },
  {
    kind: "chair",
    name: "Chair",
    group: "Furniture",
    w: 18,
    h: 18,
    fill: FABRIC,
    draw: (w, h, c) => (
      <>
        <rect x={-w / 2 + 1} y={-h / 2 + h * 0.28} width={w - 2} height={h * 0.72} rx={2} fill={c.fill} {...st(c)} />
        <rect x={-w / 2} y={-h / 2} width={w} height={h * 0.24} rx={1.5} fill={c.fill} {...st(c)} />
      </>
    ),
  },
  {
    kind: "armchair",
    name: "Armchair",
    group: "Furniture",
    w: 32,
    h: 30,
    fill: "#b88f7a",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 4)}
        <rect x={-w / 2 + 6} y={-h / 2 + 8} width={w - 12} height={h - 10} rx={2} fill={c.fill} {...st(c, 0.8)} />
      </>
    ),
  },
  {
    kind: "sofa",
    name: "Sofa",
    group: "Furniture",
    w: 80,
    h: 34,
    fill: "#8fa6bf",
    draw: (w, h, c) => {
      const arm = Math.min(10, w * 0.12);
      const back = h * 0.3;
      return (
        <>
          {box(w, h, c, c.fill, 4)}
          <rect x={-w / 2 + arm} y={-h / 2 + back} width={w - arm * 2} height={h - back - 2} rx={2} fill={c.fill} {...st(c, 0.8)} />
          {ln(0, -h / 2 + back, 0, h / 2 - 2, c, 0.7)}
        </>
      );
    },
  },
  { kind: "table", name: "Table", group: "Furniture", w: 64, h: 40, fill: WOOD, draw: (w, h, c) => box(w, h, c, c.fill, 3) },
  {
    kind: "round-table",
    name: "Round table",
    group: "Furniture",
    w: 44,
    h: 44,
    fill: WOOD,
    draw: (w, h, c) => <ellipse cx={0} cy={0} rx={w / 2} ry={h / 2} fill={c.fill} {...st(c)} />,
  },
  {
    kind: "bed",
    name: "Bed",
    group: "Furniture",
    w: 56,
    h: 80,
    fill: "#e8e2f4",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 3)}
        <rect x={-w / 2 + 5} y={-h / 2 + 5} width={w - 10} height={h * 0.16} rx={3} fill={WHITE} {...st(c, 0.8)} />
        {ln(-w / 2, -h / 2 + h * 0.34, w / 2, -h / 2 + h * 0.34, c, 0.9)}
      </>
    ),
  },
  {
    kind: "bunk-bed",
    name: "Bunk bed",
    group: "Furniture",
    w: 40,
    h: 80,
    fill: "#d9e3f0",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 2)}
        <rect x={-w / 2 + 4} y={-h / 2 + 4} width={w - 8} height={h * 0.14} rx={2} fill={WHITE} {...st(c, 0.8)} />
        {ln(-w / 2, -h / 2 + h * 0.3, w / 2, h / 2, c, 0.6, "3 2")}
        {ln(w / 2, -h / 2 + h * 0.3, -w / 2, h / 2, c, 0.6, "3 2")}
      </>
    ),
  },
  {
    kind: "wardrobe",
    name: "Wardrobe",
    group: "Furniture",
    w: 60,
    h: 24,
    fill: WOOD,
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1)}
        {ln(0, -h / 2, 0, h / 2, c, 0.8)}
        {ln(-w / 2 + 3, 0, w / 2 - 3, 0, c, 0.6, "2 2")}
      </>
    ),
  },
  {
    kind: "shelf",
    name: "Bookshelf",
    group: "Furniture",
    w: 80,
    h: 16,
    fill: "#b08455",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1)}
        {range(Math.max(1, Math.round(w / 16) - 1)).map((i) => {
          const x = -w / 2 + ((i + 1) * w) / Math.max(2, Math.round(w / 16));
          return <line key={i} x1={x} y1={-h / 2} x2={x} y2={h / 2} {...st(c, 0.7)} />;
        })}
      </>
    ),
  },
  {
    kind: "rug",
    name: "Rug",
    group: "Furniture",
    w: 80,
    h: 56,
    fill: "#c77d6a",
    draw: (w, h, c) => (
      <>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={3} fill={c.fill} opacity={0.75} {...st(c, 0.6)} />
        <rect x={-w / 2 + 5} y={-h / 2 + 5} width={w - 10} height={h - 10} rx={2} fill="none" {...st(c, 0.6)} strokeDasharray="3 2" />
      </>
    ),
  },
  { kind: "tv", name: "TV / screen", group: "Furniture", w: 48, h: 8, fill: "#27272a", draw: (w, h, c) => box(w, h, c, c.fill, 1) },
  {
    kind: "piano",
    name: "Piano",
    group: "Furniture",
    w: 60,
    h: 36,
    fill: "#2f2b32",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 2)}
        <rect x={-w / 2 + 3} y={h / 2 - h * 0.3} width={w - 6} height={h * 0.3 - 3} fill={WHITE} {...st(c, 0.6)} />
        {range(9).map((i) => (
          <line key={i} x1={-w / 2 + 3 + ((i + 1) * (w - 6)) / 10} y1={h / 2 - h * 0.3} x2={-w / 2 + 3 + ((i + 1) * (w - 6)) / 10} y2={h / 2 - 3} {...st(c, 0.4)} />
        ))}
      </>
    ),
  },
  {
    kind: "lamp",
    name: "Lamp",
    group: "Furniture",
    w: 14,
    h: 14,
    fill: "#fde68a",
    draw: (w, h, c) => (
      <>
        {circ(0, 0, Math.min(w, h) / 2, c)}
        {ln(-w / 4, -h / 4, w / 4, h / 4, c, 0.7)}
        {ln(w / 4, -h / 4, -w / 4, h / 4, c, 0.7)}
      </>
    ),
  },

  // ── School & office ──
  {
    kind: "school-desk",
    name: "Student desk",
    group: "School & office",
    w: 30,
    h: 36,
    fill: "#d6b886",
    draw: (w, h, c) => (
      <>
        <rect x={-w / 2} y={-h / 2} width={w} height={h * 0.5} rx={1.5} fill={c.fill} {...st(c)} />
        <rect x={-w * 0.28} y={-h / 2 + h * 0.6} width={w * 0.56} height={h * 0.4} rx={2} fill={FABRIC} {...st(c)} />
      </>
    ),
  },
  {
    kind: "teacher-desk",
    name: "Teacher's desk",
    group: "School & office",
    w: 72,
    h: 32,
    fill: "#b98d5a",
    draw: (w, h, c) => (
      <>
        {box(w, h, c)}
        {circ(0, h / 2 + 8, 7, c, FABRIC)}
        <rect x={-w / 2 + 6} y={-h / 2 + 5} width={16} height={10} fill={WHITE} {...st(c, 0.6)} />
      </>
    ),
  },
  {
    kind: "board",
    name: "Board",
    group: "School & office",
    w: 110,
    h: 6,
    fill: "#2f5d46",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1)}
        {ln(-w / 2 + 4, h / 2 + 2.5, w / 2 - 4, h / 2 + 2.5, c, 0.8)}
      </>
    ),
  },
  {
    kind: "locker",
    name: "Lockers",
    group: "School & office",
    w: 90,
    h: 18,
    fill: "#8aa5c4",
    draw: (w, h, c) => {
      const n = Math.max(1, Math.round(w / 18));
      return (
        <>
          {box(w, h, c, c.fill, 0.5)}
          {range(n - 1).map((i) => (
            <line key={i} x1={-w / 2 + ((i + 1) * w) / n} y1={-h / 2} x2={-w / 2 + ((i + 1) * w) / n} y2={h / 2} {...st(c, 0.8)} />
          ))}
          {range(n).map((i) => (
            <circle key={i} cx={-w / 2 + ((i + 0.75) * w) / n} cy={h / 2 - 5} r={0.9} fill={c.ink} />
          ))}
        </>
      );
    },
  },
  {
    kind: "podium",
    name: "Podium",
    group: "School & office",
    w: 26,
    h: 20,
    fill: "#a8794c",
    draw: (w, h, c) => <path d={`M ${-w / 2} ${-h / 2} H ${w / 2} L ${w / 2 - 4} ${h / 2} H ${-w / 2 + 4} Z`} fill={c.fill} {...st(c)} />,
  },
  {
    kind: "computer",
    name: "Computer desk",
    group: "School & office",
    w: 40,
    h: 26,
    fill: "#d1d5db",
    draw: (w, h, c) => (
      <>
        {box(w, h, c)}
        <rect x={-w * 0.3} y={-h / 2 + 3} width={w * 0.6} height={3} fill="#27272a" {...st(c, 0.6)} />
        <rect x={-w * 0.25} y={-h / 2 + 10} width={w * 0.5} height={6} rx={1} fill={WHITE} {...st(c, 0.6)} />
      </>
    ),
  },
  {
    kind: "bench",
    name: "Bench",
    group: "School & office",
    w: 80,
    h: 16,
    fill: WOOD,
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1)}
        {ln(-w / 2 + 2, 0, w / 2 - 2, 0, c, 0.6)}
      </>
    ),
  },

  // ── Kitchen & bath ──
  {
    kind: "counter",
    name: "Counter",
    group: "Kitchen & bath",
    w: 120,
    h: 24,
    fill: "#d6d3d1",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1)}
        {ln(-w / 2 + 3, h / 2 - 4, w / 2 - 3, h / 2 - 4, c, 0.6)}
      </>
    ),
  },
  {
    kind: "sink",
    name: "Sink",
    group: "Kitchen & bath",
    w: 24,
    h: 20,
    fill: WHITE,
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 2)}
        <ellipse cx={0} cy={2} rx={w / 2 - 4} ry={h / 2 - 5} fill={METAL} {...st(c, 0.8)} />
        <circle cx={0} cy={-h / 2 + 3} r={1.4} fill={c.ink} />
      </>
    ),
  },
  {
    kind: "stove",
    name: "Stove",
    group: "Kitchen & bath",
    w: 26,
    h: 26,
    fill: "#e5e7eb",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1.5)}
        {[-1, 1].flatMap((sx) => [-1, 1].map((sy) => <circle key={`${sx}${sy}`} cx={(sx * w) / 4} cy={(sy * h) / 4} r={Math.min(w, h) / 7} fill="none" {...st(c, 0.9)} />))}
      </>
    ),
  },
  {
    kind: "fridge",
    name: "Fridge",
    group: "Kitchen & bath",
    w: 28,
    h: 28,
    fill: WHITE,
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1.5)}
        {ln(-w / 2, -h / 2 + h * 0.3, w / 2, -h / 2 + h * 0.3, c, 0.8)}
        {ln(w / 2 - 4, -h / 2 + h * 0.45, w / 2 - 4, h / 2 - 5, c, 1.2)}
      </>
    ),
  },
  {
    kind: "toilet",
    name: "Toilet",
    group: "Kitchen & bath",
    w: 18,
    h: 28,
    fill: WHITE,
    draw: (w, h, c) => (
      <>
        <rect x={-w / 2} y={-h / 2} width={w} height={h * 0.28} rx={1.5} fill={c.fill} {...st(c)} />
        <ellipse cx={0} cy={h * 0.12} rx={w / 2 - 1} ry={h * 0.36} fill={c.fill} {...st(c)} />
      </>
    ),
  },
  {
    kind: "bathtub",
    name: "Bathtub",
    group: "Kitchen & bath",
    w: 32,
    h: 70,
    fill: WHITE,
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 5)}
        <rect x={-w / 2 + 4} y={-h / 2 + 4} width={w - 8} height={h - 8} rx={Math.min(10, w / 3)} fill="#e0f2fe" {...st(c, 0.8)} />
        <circle cx={0} cy={-h / 2 + 10} r={1.5} fill={c.ink} />
      </>
    ),
  },
  {
    kind: "shower",
    name: "Shower",
    group: "Kitchen & bath",
    w: 40,
    h: 40,
    fill: "#e0f2fe",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1)}
        {ln(-w / 2, -h / 2, w / 2, h / 2, c, 0.6)}
        {ln(w / 2, -h / 2, -w / 2, h / 2, c, 0.6)}
        {circ(0, 0, 2.5, c, WHITE, 0.8)}
      </>
    ),
  },
  { kind: "bar-stool", name: "Stool", group: "Kitchen & bath", w: 12, h: 12, fill: "#a16207", draw: (w, h, c) => circ(0, 0, Math.min(w, h) / 2, c) },

  // ── Outdoor ──
  {
    kind: "plant",
    name: "Plant",
    group: "Outdoor",
    w: 20,
    h: 20,
    fill: GREEN,
    draw: (w, h, c) => {
      const r = Math.min(w, h) / 2;
      return (
        <>
          {circ(0, 0, r * 0.55, c, "#b45309", 0.8)}
          {range(6).map((i) => {
            const a = (i * Math.PI) / 3;
            return <ellipse key={i} cx={Math.cos(a) * r * 0.5} cy={Math.sin(a) * r * 0.5} rx={r * 0.45} ry={r * 0.22} transform={`rotate(${(a * 180) / Math.PI} ${Math.cos(a) * r * 0.5} ${Math.sin(a) * r * 0.5})`} fill={c.fill} {...st(c, 0.6)} />;
          })}
        </>
      );
    },
  },
  {
    kind: "tree",
    name: "Tree",
    group: "Outdoor",
    w: 60,
    h: 60,
    fill: "#4d8f45",
    draw: (w, h, c) => {
      const r = Math.min(w, h) / 2;
      return (
        <>
          {range(8).map((i) => {
            const a = (i * Math.PI) / 4;
            return <circle key={i} cx={Math.cos(a) * r * 0.55} cy={Math.sin(a) * r * 0.55} r={r * 0.45} fill={c.fill} {...st(c, 0.7)} />;
          })}
          <circle cx={0} cy={0} r={r * 0.6} fill={c.fill} />
          <circle cx={0} cy={0} r={2} fill={c.ink} />
        </>
      );
    },
  },
  {
    kind: "bush",
    name: "Bush",
    group: "Outdoor",
    w: 30,
    h: 24,
    fill: "#65a30d",
    draw: (w, h, c) => (
      <>
        <ellipse cx={-w * 0.2} cy={h * 0.05} rx={w * 0.3} ry={h * 0.4} fill={c.fill} {...st(c, 0.7)} />
        <ellipse cx={w * 0.2} cy={h * 0.08} rx={w * 0.3} ry={h * 0.38} fill={c.fill} {...st(c, 0.7)} />
        <ellipse cx={0} cy={-h * 0.12} rx={w * 0.28} ry={h * 0.36} fill={c.fill} {...st(c, 0.7)} />
      </>
    ),
  },
  {
    kind: "fence",
    name: "Fence",
    group: "Outdoor",
    w: 100,
    h: 4,
    fill: WOOD,
    draw: (w, h, c) => (
      <>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} fill={c.fill} {...st(c, 0.6)} />
        {range(Math.max(2, Math.round(w / 16)) + 1).map((i) => (
          <rect key={i} x={-w / 2 + (i * w) / Math.max(2, Math.round(w / 16)) - 2} y={-h / 2 - 1.5} width={4} height={h + 3} fill={c.fill} {...st(c, 0.6)} />
        ))}
      </>
    ),
  },
  {
    kind: "ac-unit",
    name: "Rooftop unit",
    group: "Outdoor",
    w: 44,
    h: 30,
    fill: METAL,
    draw: (w, h, c) => {
      const r = Math.min(w, h) * 0.32;
      return (
        <>
          {box(w, h, c, c.fill, 1)}
          {circ(w * 0.12, 0, r, c, "#9aa3ad", 0.8)}
          {ln(w * 0.12 - r, 0, w * 0.12 + r, 0, c, 0.7)}
          {ln(w * 0.12, -r, w * 0.12, r, c, 0.7)}
          {range(3).map((i) => (
            <line key={i} x1={-w / 2 + 4} y1={-h / 2 + 6 + i * 6} x2={-w / 2 + 12} y2={-h / 2 + 6 + i * 6} {...st(c, 0.6)} />
          ))}
        </>
      );
    },
  },
  {
    kind: "water-tank",
    name: "Water tank",
    group: "Outdoor",
    w: 44,
    h: 44,
    fill: "#cbd5e1",
    draw: (w, h, c) => (
      <>
        {circ(0, 0, Math.min(w, h) / 2, c)}
        {circ(0, 0, Math.min(w, h) / 2 - 5, c, "none", 0.7)}
        {circ(0, 0, 3, c, c.ink, 0.5)}
      </>
    ),
  },
  {
    kind: "fountain",
    name: "Fountain",
    group: "Outdoor",
    w: 52,
    h: 52,
    fill: "#bae6fd",
    draw: (w, h, c) => (
      <>
        {circ(0, 0, Math.min(w, h) / 2, c, STONE)}
        {circ(0, 0, Math.min(w, h) / 2 - 5, c, c.fill, 0.8)}
        {circ(0, 0, 5, c, STONE, 0.8)}
      </>
    ),
  },

  // ── Fantasy ──
  {
    kind: "barrel",
    name: "Barrel",
    group: "Fantasy",
    w: 20,
    h: 20,
    fill: "#9a6b3f",
    draw: (w, h, c) => (
      <>
        {circ(0, 0, Math.min(w, h) / 2, c)}
        {circ(0, 0, Math.min(w, h) / 2 - 3, c, "none", 0.7)}
        {circ(0, 0, 1.5, c, c.ink, 0.5)}
      </>
    ),
  },
  {
    kind: "crate",
    name: "Crate",
    group: "Fantasy",
    w: 22,
    h: 22,
    fill: "#b8895a",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 0.5)}
        <rect x={-w / 2 + 2.5} y={-h / 2 + 2.5} width={w - 5} height={h - 5} fill="none" {...st(c, 0.6)} />
        {ln(-w / 2 + 2.5, -h / 2 + 2.5, w / 2 - 2.5, h / 2 - 2.5, c, 0.8)}
      </>
    ),
  },
  {
    kind: "chest",
    name: "Chest",
    group: "Fantasy",
    w: 28,
    h: 18,
    fill: "#8b5a2b",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 2)}
        {ln(-w / 2, -h / 2 + h * 0.4, w / 2, -h / 2 + h * 0.4, c, 0.8)}
        <rect x={-2.5} y={-h / 2 + h * 0.4 - 2} width={5} height={5} fill="#eab308" {...st(c, 0.6)} />
      </>
    ),
  },
  {
    kind: "altar",
    name: "Altar",
    group: "Fantasy",
    w: 44,
    h: 26,
    fill: "#d6d0c4",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 1)}
        <rect x={-w / 2 + 4} y={-h / 2 + 4} width={w - 8} height={h - 8} fill="none" {...st(c, 0.6)} />
        <circle cx={-w / 2 + 8} cy={0} r={2} fill="#f59e0b" />
        <circle cx={w / 2 - 8} cy={0} r={2} fill="#f59e0b" />
      </>
    ),
  },
  {
    kind: "throne",
    name: "Throne",
    group: "Fantasy",
    w: 30,
    h: 32,
    fill: "#a21caf",
    draw: (w, h, c) => (
      <>
        <rect x={-w / 2} y={-h / 2} width={w} height={h * 0.3} rx={2} fill="#eab308" {...st(c)} />
        <rect x={-w / 2 + 3} y={-h / 2 + h * 0.3} width={w - 6} height={h * 0.7} rx={2} fill={c.fill} {...st(c)} />
        <rect x={-w / 2} y={-h / 2 + h * 0.35} width={5} height={h * 0.55} rx={1.5} fill="#eab308" {...st(c, 0.8)} />
        <rect x={w / 2 - 5} y={-h / 2 + h * 0.35} width={5} height={h * 0.55} rx={1.5} fill="#eab308" {...st(c, 0.8)} />
      </>
    ),
  },
  {
    kind: "sarcophagus",
    name: "Sarcophagus",
    group: "Fantasy",
    w: 30,
    h: 64,
    fill: "#a8a29e",
    draw: (w, h, c) => (
      <>
        <path d={`M ${-w * 0.3} ${-h / 2} H ${w * 0.3} L ${w / 2} ${-h * 0.22} L ${w * 0.34} ${h / 2} H ${-w * 0.34} L ${-w / 2} ${-h * 0.22} Z`} fill={c.fill} {...st(c)} />
        {ln(0, -h * 0.34, 0, h * 0.2, c, 0.8)}
        {ln(-w * 0.18, -h * 0.18, w * 0.18, -h * 0.18, c, 0.8)}
      </>
    ),
  },
  {
    kind: "trapdoor",
    name: "Trapdoor",
    group: "Fantasy",
    w: 24,
    h: 24,
    fill: "#6b4f35",
    draw: (w, h, c) => (
      <>
        {box(w, h, c, c.fill, 0.5)}
        {range(3).map((i) => (
          <line key={i} x1={-w / 2 + ((i + 1) * w) / 4} y1={-h / 2} x2={-w / 2 + ((i + 1) * w) / 4} y2={h / 2} {...st(c, 0.6)} />
        ))}
        {circ(w / 4, h / 4, 2.2, c, "none", 0.8)}
      </>
    ),
  },
  {
    kind: "torch",
    name: "Torch / brazier",
    group: "Fantasy",
    w: 12,
    h: 12,
    fill: "#f97316",
    draw: (w, h, c) => (
      <>
        {circ(0, 0, Math.min(w, h) / 2, c, "#44403c", 0.8)}
        <path d={`M 0 ${-h * 0.36} Q ${w * 0.3} 0 0 ${h * 0.3} Q ${-w * 0.3} 0 0 ${-h * 0.36} Z`} fill={c.fill} stroke="none" />
      </>
    ),
  },

  // ── Sci-fi ──
  {
    kind: "console",
    name: "Console",
    group: "Sci-fi",
    w: 44,
    h: 20,
    fill: "#475569",
    draw: (w, h, c) => (
      <>
        <path d={`M ${-w / 2} ${-h / 2} Q 0 ${-h / 2 - 6} ${w / 2} ${-h / 2} L ${w / 2 - 4} ${h / 2} H ${-w / 2 + 4} Z`} fill={c.fill} {...st(c)} />
        {[-1, 0, 1].map((i) => (
          <rect key={i} x={i * (w / 4) - w / 10} y={-h / 2 + 3} width={w / 5} height={h * 0.35} rx={1} fill="#22d3ee" opacity={0.85} />
        ))}
      </>
    ),
  },
  {
    kind: "cryo-pod",
    name: "Cryo pod",
    group: "Sci-fi",
    w: 30,
    h: 64,
    fill: "#cbd5e1",
    draw: (w, h, c) => (
      <>
        <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={w / 2} fill={c.fill} {...st(c)} />
        <rect x={-w / 2 + 5} y={-h / 2 + 8} width={w - 10} height={h * 0.45} rx={(w - 10) / 2} fill="#a5f3fc" {...st(c, 0.7)} />
      </>
    ),
  },
  {
    kind: "reactor",
    name: "Reactor core",
    group: "Sci-fi",
    w: 80,
    h: 80,
    fill: "#334155",
    draw: (w, h, c) => {
      const r = Math.min(w, h) / 2;
      return (
        <>
          {circ(0, 0, r, c)}
          {circ(0, 0, r * 0.66, c, "#1e293b", 0.8)}
          {circ(0, 0, r * 0.32, c, "#38bdf8", 0.8)}
          {range(6).map((i) => {
            const a = (i * Math.PI) / 3;
            return <line key={i} x1={Math.cos(a) * r * 0.66} y1={Math.sin(a) * r * 0.66} x2={Math.cos(a) * r} y2={Math.sin(a) * r} {...st(c, 0.8)} />;
          })}
        </>
      );
    },
  },
  {
    kind: "holo-table",
    name: "Holo table",
    group: "Sci-fi",
    w: 52,
    h: 52,
    fill: "#1e293b",
    draw: (w, h, c) => {
      const r = Math.min(w, h) / 2;
      return (
        <>
          {circ(0, 0, r, c)}
          {circ(0, 0, r * 0.6, c, "none", 0.6)}
          {ln(-r * 0.6, 0, r * 0.6, 0, c, 0.5)}
          {ln(0, -r * 0.6, 0, r * 0.6, c, 0.5)}
          <circle cx={0} cy={0} r={r * 0.25} fill="#22d3ee" opacity={0.6} />
        </>
      );
    },
  },
];

export const FIXTURE_BY_KIND: Record<string, FixtureDef> = Object.fromEntries(FIXTURES.map((f) => [f.kind, f]));

const GENERIC: FixtureDef = { kind: "box", name: "Object", group: "Furniture", w: 30, h: 30, fill: "#d4d4d8", draw: (w, h, c) => box(w, h, c) };

export function fixtureDef(kind: string): FixtureDef {
  return FIXTURE_BY_KIND[kind] ?? GENERIC;
}

/** One fixture drawn in plan units (centre x/y, rotation in degrees). */
export function FixtureShape({ f, ink, paper }: { f: MapFixture; ink: string; paper: string }) {
  const def = fixtureDef(f.kind);
  return <g transform={`translate(${f.x} ${f.y}) rotate(${f.rotation || 0})`}>{def.draw(f.w || def.w, f.h || def.h, { fill: f.color || def.fill, ink, paper })}</g>;
}

/** Small preview for the stamp palette. */
export function FixtureIcon({ kind, size = 36, ink = "#3f3d48", paper = "#f4f0e6" }: { kind: string; size?: number; ink?: string; paper?: string }) {
  const def = fixtureDef(kind);
  const pad = 6;
  const span = def.opening ? Math.max(def.w, def.w + def.h) : Math.max(def.w, def.h);
  const vb = span + pad * 2;
  return (
    <svg width={size} height={size} viewBox={`${-vb / 2} ${def.opening ? -vb / 2 - def.w / 3 : -vb / 2} ${vb} ${vb}`} aria-hidden>
      {def.opening && <rect x={-vb / 2} y={-def.h / 2} width={vb} height={def.h} fill={ink} />}
      {def.draw(def.w, def.h, { fill: def.fill, ink, paper })}
    </svg>
  );
}
