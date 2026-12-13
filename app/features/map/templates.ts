// Original, procedurally generated SVG map templates (no external art). Each builder is
// deterministic (seeded) so a template always produces the same image.
import { closestOnSegment, pointInPolygon } from "./geometry";
import type { XY } from "./types";

export type MapScale = "world" | "region" | "city" | "town";

export interface MapTemplate {
  id: string;
  name: string;
  scale: MapScale;
  /** Empty = suits every genre. */
  genres: string[];
  blurb: string;
  width: number;
  height: number;
  build: () => string;
}

export const GENRES = ["Fantasy", "Sci-Fi", "Modern", "Post-Apocalyptic", "Steampunk", "Horror"];

const W = 1600;
const H = 1000;

// ─── Utilities ──────────────────────────────────────────────────────────────

type Rng = () => number;

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeNoise(seed: number) {
  const r = mulberry32(seed);
  const perm = new Uint8Array(512);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
  const vals = Float32Array.from({ length: 256 }, () => r());
  const fade = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const h = (i: number, j: number) => vals[perm[(perm[i & 255] + j) & 255]];
  const value = (x: number, y: number) => {
    const xi = Math.floor(x);
    const yi = Math.floor(y);
    const u = fade(x - xi);
    const v = fade(y - yi);
    const a = h(xi, yi) + (h(xi + 1, yi) - h(xi, yi)) * u;
    const b = h(xi, yi + 1) + (h(xi + 1, yi + 1) - h(xi, yi + 1)) * u;
    return a + (b - a) * v;
  };
  const fbm = (x: number, y: number, oct = 5) => {
    let amp = 1,
      freq = 1,
      sum = 0,
      norm = 0;
    for (let o = 0; o < oct; o++) {
      sum += amp * value(x * freq + o * 17.3, y * freq - o * 9.1);
      norm += amp;
      amp *= 0.5;
      freq *= 2.03;
    }
    return sum / norm;
  };
  return { value, fbm };
}

interface Field {
  nx: number;
  ny: number;
  cell: number;
  v: Float32Array;
}

/** Scalar field sampled on a grid and normalised to [0, 1]. */
function makeField(cell: number, fn: (x: number, y: number) => number, w = W, h = H): Field {
  const nx = Math.ceil(w / cell) + 1;
  const ny = Math.ceil(h / cell) + 1;
  const v = new Float32Array(nx * ny);
  let lo = Infinity,
    hi = -Infinity;
  for (let j = 0; j < ny; j++)
    for (let i = 0; i < nx; i++) {
      const val = fn(i * cell, j * cell);
      v[j * nx + i] = val;
      if (val < lo) lo = val;
      if (val > hi) hi = val;
    }
  const span = hi - lo || 1;
  for (let k = 0; k < v.length; k++) v[k] = (v[k] - lo) / span;
  return { nx, ny, cell, v };
}

/** Contours enclose values ABOVE a threshold; invert to outline basins (lakes, pools). */
const invert = (f: Field): Field => ({ ...f, v: f.v.map((x) => 1 - x) });

function sample(f: Field, x: number, y: number) {
  const gx = x / f.cell;
  const gy = y / f.cell;
  const i = Math.max(0, Math.min(f.nx - 2, Math.floor(gx)));
  const j = Math.max(0, Math.min(f.ny - 2, Math.floor(gy)));
  const u = Math.max(0, Math.min(1, gx - i));
  const v = Math.max(0, Math.min(1, gy - j));
  const a = f.v[j * f.nx + i],
    b = f.v[j * f.nx + i + 1],
    c = f.v[(j + 1) * f.nx + i],
    d = f.v[(j + 1) * f.nx + i + 1];
  return a * (1 - u) * (1 - v) + b * u * (1 - v) + c * (1 - u) * v + d * u * v;
}

/** Marching squares → closed loops for the iso-line `t` (the grid is padded so every loop closes). */
function contourLoops(f: Field, t: number, minPts = 6): XY[][] {
  const { nx, ny, cell } = f;
  const val = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= ny ? -1 : f.v[j * nx + i]);
  const adj = new Map<string, string[]>();
  const link = (a: string, b: string) => {
    if (!adj.has(a)) adj.set(a, []);
    if (!adj.has(b)) adj.set(b, []);
    adj.get(a)!.push(b);
    adj.get(b)!.push(a);
  };
  const pos = (key: string): XY => {
    const [i, j] = key.slice(1).split(",").map(Number);
    if (key[0] === "h") {
      const a = val(i, j),
        b = val(i + 1, j);
      return [(i + (t - a) / (b - a)) * cell, j * cell];
    }
    const a = val(i, j),
      b = val(i, j + 1);
    return [i * cell, (j + (t - a) / (b - a)) * cell];
  };
  for (let j = -1; j < ny; j++)
    for (let i = -1; i < nx; i++) {
      const a = val(i, j),
        b = val(i + 1, j),
        c = val(i + 1, j + 1),
        d = val(i, j + 1);
      const code = (a > t ? 8 : 0) | (b > t ? 4 : 0) | (c > t ? 2 : 0) | (d > t ? 1 : 0);
      if (code === 0 || code === 15) continue;
      const T = `h${i},${j}`,
        B = `h${i},${j + 1}`,
        L = `v${i},${j}`,
        R = `v${i + 1},${j}`;
      const center = (a + b + c + d) / 4 > t;
      switch (code) {
        case 1:
        case 14:
          link(L, B);
          break;
        case 2:
        case 13:
          link(B, R);
          break;
        case 3:
        case 12:
          link(L, R);
          break;
        case 4:
        case 11:
          link(T, R);
          break;
        case 6:
        case 9:
          link(T, B);
          break;
        case 7:
        case 8:
          link(L, T);
          break;
        case 5:
          if (center) link(L, T), link(B, R);
          else link(L, B), link(T, R);
          break;
        case 10:
          if (center) link(L, B), link(T, R);
          else link(L, T), link(B, R);
          break;
      }
    }
  const seen = new Set<string>();
  const loops: XY[][] = [];
  for (const start of adj.keys()) {
    if (seen.has(start)) continue;
    const loop: XY[] = [];
    let prev = "";
    let cur: string | undefined = start;
    while (cur && !seen.has(cur)) {
      seen.add(cur);
      loop.push(pos(cur));
      const nb: string[] = adj.get(cur)!;
      const next: string = nb[0] !== prev ? nb[0] : nb[1];
      prev = cur;
      cur = next;
    }
    if (loop.length >= minPts) loops.push(loop);
  }
  return loops;
}

const f1 = (n: number) => String(Math.round(n * 10) / 10);
const pt = (p: XY) => `${f1(p[0])} ${f1(p[1])}`;
const mid = (a: XY, b: XY): XY => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];

function smoothClosed(pts: XY[]) {
  const n = pts.length;
  let d = `M${pt(mid(pts[n - 1], pts[0]))}`;
  for (let i = 0; i < n; i++) d += `Q${pt(pts[i])} ${pt(mid(pts[i], pts[(i + 1) % n]))}`;
  return d + "Z";
}

function smoothOpen(pts: XY[]) {
  if (pts.length < 3) return `M${pts.map(pt).join("L")}`;
  let d = `M${pt(pts[0])}`;
  for (let i = 1; i < pts.length - 1; i++) d += `Q${pt(pts[i])} ${pt(mid(pts[i], pts[i + 1]))}`;
  return d + `L${pt(pts[pts.length - 1])}`;
}

const polyPath = (pts: XY[], close = false) => `M${pts.map(pt).join("L")}${close ? "Z" : ""}`;

function loopsPath(loops: XY[][], decimate = 1) {
  return loops.map((l) => smoothClosed(decimate > 1 && l.length > 40 ? l.filter((_, i) => i % decimate === 0) : l)).join("");
}

function scatter(rng: Rng, step: number, keep: (x: number, y: number) => boolean, w = W, h = H): XY[] {
  const out: XY[] = [];
  for (let y = step / 2; y < h; y += step)
    for (let x = step / 2; x < w; x += step) {
      const px = x + (rng() - 0.5) * step * 0.9;
      const py = y + (rng() - 0.5) * step * 0.9;
      if (keep(px, py)) out.push([px, py]);
    }
  return out;
}

function cubic(p0: XY, p1: XY, p2: XY, p3: XY, n = 40): XY[] {
  return Array.from({ length: n + 1 }, (_, k) => {
    const t = k / n,
      m = 1 - t;
    return [
      m * m * m * p0[0] + 3 * m * m * t * p1[0] + 3 * m * t * t * p2[0] + t * t * t * p3[0],
      m * m * m * p0[1] + 3 * m * m * t * p1[1] + 3 * m * t * t * p2[1] + t * t * t * p3[1],
    ] as XY;
  });
}

function nearestOnLine(p: XY, line: XY[]) {
  let d = Infinity,
    angle = 0;
  const P = { x: p[0], y: p[1] };
  for (let i = 0; i < line.length - 1; i++) {
    const c = closestOnSegment(P, line[i], line[i + 1]);
    if (c.d < d) {
      d = c.d;
      angle = Math.atan2(line[i + 1][1] - line[i][1], line[i + 1][0] - line[i][0]);
    }
  }
  return { d, angle };
}

function poisson(rng: Rng, n: number, minDist: number, keep: (x: number, y: number) => boolean, margin = 60, tries = 4000): XY[] {
  const out: XY[] = [];
  for (let k = 0; k < tries && out.length < n; k++) {
    const x = margin + rng() * (W - margin * 2);
    const y = margin + rng() * (H - margin * 2);
    if (!keep(x, y)) continue;
    if (out.every(([ox, oy]) => Math.hypot(ox - x, oy - y) >= minDist)) out.push([x, y]);
  }
  return out;
}

const DIRS: XY[] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

/** Walks downhill (never revisiting) until the field drops below `stopBelow`; null if it never does. */
function traceRiver(f: Field, rng: Rng, start: XY, stopBelow: number): XY[] | null {
  let i = Math.round(start[0] / f.cell);
  let j = Math.round(start[1] / f.cell);
  const pts: XY[] = [];
  const seen = new Set<number>();
  for (let step = 0; step < 600; step++) {
    const k = j * f.nx + i;
    seen.add(k);
    pts.push([i * f.cell + (rng() - 0.5) * f.cell * 0.7, j * f.cell + (rng() - 0.5) * f.cell * 0.7]);
    if (f.v[k] < stopBelow) return pts.length > 6 ? pts : null;
    const here = f.v[k];
    let best = -1,
      bv = Infinity;
    for (const [di, dj] of DIRS) {
      const ii = i + di,
        jj = j + dj;
      if (ii < 0 || jj < 0 || ii >= f.nx || jj >= f.ny) return pts.length > 6 ? pts : null;
      const kk = jj * f.nx + ii;
      if (seen.has(kk)) continue;
      const vv = f.v[kk] + rng() * 0.004;
      if (vv < bv) {
        bv = vv;
        best = kk;
      }
    }
    // Rivers only run downhill (tiny tolerance for flats); pits and plateaus are discarded.
    if (best < 0 || f.v[best] > here + 0.004) return null;
    i = best % f.nx;
    j = Math.floor(best / f.nx);
  }
  return null;
}

function mountain(x: number, y: number, s: number, light: string, dark: string, ink: string) {
  const L: XY = [x - s, y + s * 0.55],
    T: XY = [x + s * 0.05, y - s * 0.65],
    R: XY = [x + s, y + s * 0.55];
  return (
    `<path d="${polyPath([L, T, R], true)}" fill="${light}"/>` +
    `<path d="${polyPath([T, R, [x + s * 0.2, y + s * 0.55]], true)}" fill="${dark}"/>` +
    `<path d="${polyPath([L, T, R])}" fill="none" stroke="${ink}" stroke-width="1.6" stroke-linejoin="round"/>`
  );
}

function pine(x: number, y: number, s: number, fill: string) {
  return `<path d="${polyPath(
    [
      [x, y - s],
      [x + s * 0.55, y + s * 0.5],
      [x - s * 0.55, y + s * 0.5],
    ],
    true,
  )}" fill="${fill}"/>`;
}

function compass(cx: number, cy: number, r: number, ink: string, paper: string) {
  const star = (rot: number, R: number, inner: number) =>
    Array.from({ length: 8 }, (_, k) => {
      const a = rot + (k * Math.PI) / 4;
      const rad = k % 2 === 0 ? R : inner;
      return [cx + Math.sin(a) * rad, cy - Math.cos(a) * rad] as XY;
    });
  const main = star(0, r, r * 0.2);
  const minor = star(Math.PI / 4, r * 0.62, r * 0.16);
  let shade = "";
  for (let k = 0; k < 8; k += 2) shade += `<path d="${polyPath([[cx, cy], main[k], main[(k + 1) % 8]], true)}" fill="${ink}"/>`;
  return (
    `<g><circle cx="${cx}" cy="${cy}" r="${f1(r * 0.8)}" fill="none" stroke="${ink}" stroke-width="1.5"/>` +
    `<circle cx="${cx}" cy="${cy}" r="${f1(r * 0.72)}" fill="none" stroke="${ink}" stroke-width="0.8" stroke-dasharray="2 4"/>` +
    `<path d="${polyPath(minor, true)}" fill="${paper}" stroke="${ink}" stroke-width="1"/>` +
    `<path d="${polyPath(main, true)}" fill="${paper}" stroke="${ink}" stroke-width="1.2"/>${shade}` +
    `<text x="${cx}" y="${f1(cy - r - 8)}" text-anchor="middle" font-family="Georgia, serif" font-size="${f1(r * 0.36)}" fill="${ink}">N</text></g>`
  );
}

function frame(ink: string, w = W, h = H) {
  return (
    `<rect x="14" y="14" width="${w - 28}" height="${h - 28}" fill="none" stroke="${ink}" stroke-width="4"/>` +
    `<rect x="24" y="24" width="${w - 48}" height="${h - 48}" fill="none" stroke="${ink}" stroke-width="1.2"/>`
  );
}

const grainFilter = (id: string, r: number, g: number, b: number, a: number) =>
  `<filter id="${id}" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="0.8" numOctaves="2" seed="5" stitchTiles="stitch"/><feColorMatrix values="0 0 0 0 ${r} 0 0 0 0 ${g} 0 0 0 0 ${b} 0 0 0 ${a} 0"/></filter>`;

function svgDoc(defs: string, body: string, w = W, h = H) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs>${defs}</defs>${body}</svg>`;
}

const pick = <T,>(rng: Rng, arr: T[]) => arr[Math.floor(rng() * arr.length)];

function rotRect(x: number, y: number, w: number, h: number, angleRad: number, attrs: string) {
  return `<rect x="${f1(-w / 2)}" y="${f1(-h / 2)}" width="${f1(w)}" height="${f1(h)}" transform="translate(${f1(x)} ${f1(y)}) rotate(${f1((angleRad * 180) / Math.PI)})" ${attrs}/>`;
}

// ─── World scale ────────────────────────────────────────────────────────────

function shatteredIsles() {
  const rng = mulberry32(1107);
  const n = makeNoise(1107);
  const m = makeNoise(2214);
  const f = makeField(12, (x, y) => {
    const dx = (x / W - 0.5) * 2,
      dy = (y / H - 0.5) * 2;
    const edge = Math.max(0, Math.hypot(dx * 0.9, dy) - 0.5);
    return n.fbm(x / 190, y / 190, 5) - edge * 0.5;
  });
  const SEA = 0.6,
    HILL = 0.72,
    PEAK = 0.8;
  const land = loopsPath(contourLoops(f, SEA, 8), 2);
  const hills = loopsPath(contourLoops(f, HILL, 6), 2);
  const ink = "#4e3b27";
  const trees = scatter(rng, 17, (x, y) => {
    const v = sample(f, x, y);
    return v > SEA + 0.025 && v < HILL && m.fbm(x / 140, y / 140, 3) > 0.55;
  })
    .map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(4.5 + rng() * 2.5)}"/>`)
    .join("");
  const peaks = scatter(rng, 28, (x, y) => sample(f, x, y) > HILL + 0.02)
    .sort((a, b) => a[1] - b[1])
    .map(([x, y]) => mountain(x, y, 11 + (sample(f, x, y) - HILL) * 90, "#e9d9b0", "#c7b085", ink))
    .join("");
  const rivers = scatter(rng, 90, (x, y) => sample(f, x, y) > PEAK - 0.03)
    .map((s) => traceRiver(f, rng, s, SEA))
    .filter((r): r is XY[] => !!r)
    .map((r) => `<path d="${smoothOpen(r)}"/>`)
    .join("");
  const towns = poisson(rng, 11, 130, (x, y) => {
    const v = sample(f, x, y);
    return v > SEA + 0.03 && v < HILL;
  })
    .map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="5" fill="#8b2e1f" stroke="#f3e7c6" stroke-width="2"/>`)
    .join("");
  const waves = scatter(rng, 70, (x, y) => sample(f, x, y) < SEA - 0.12)
    .map(([x, y]) => `<path d="M${f1(x - 12)} ${f1(y)}q6 -6 12 0t12 0"/>`)
    .join("");
  const defs =
    `<radialGradient id="sea" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#dccaa0"/><stop offset="1" stop-color="#bda57a"/></radialGradient>` +
    grainFilter("grain", 0.3, 0.2, 0.1, 0.32);
  const body =
    `<rect width="${W}" height="${H}" fill="url(#sea)"/>` +
    `<g fill="none" stroke="${ink}" stroke-opacity=".35" stroke-width="1.4" stroke-linecap="round">${waves}</g>` +
    `<g fill="none" stroke="#7a6446" fill-rule="evenodd"><path d="${land}" stroke-width="34" stroke-opacity=".12"/><path d="${land}" stroke-width="20" stroke-opacity=".16"/><path d="${land}" stroke-width="9" stroke-opacity=".22"/></g>` +
    `<path d="${land}" fill="#f2e5c3" fill-rule="evenodd" stroke="${ink}" stroke-width="2.4" stroke-linejoin="round"/>` +
    `<path d="${hills}" fill="#e6d3a6" fill-rule="evenodd"/>` +
    `<g fill="#a2ab72" stroke="#4f5b35" stroke-width="1">${trees}</g>` +
    `<g fill="none" stroke="#5f7f8c" stroke-width="2.2" stroke-linecap="round">${rivers}</g>` +
    peaks +
    towns +
    compass(1440, 830, 70, ink, "#f2e5c3") +
    frame(ink) +
    `<rect width="${W}" height="${H}" filter="url(#grain)"/>`;
  return svgDoc(defs, body);
}

function twinReaches() {
  const rng = mulberry32(4242);
  const n = makeNoise(4242);
  const m = makeNoise(777);
  const g = (x: number, y: number, cx: number, cy: number, sx: number, sy: number) => Math.exp(-(((x - cx) ** 2) / (2 * sx * sx) + ((y - cy) ** 2) / (2 * sy * sy)));
  const f = makeField(13, (x, y) => n.fbm(x / 320, y / 320, 6) * 0.8 + Math.max(g(x, y, 470, 460, 300, 270), g(x, y, 1140, 560, 330, 250)) * 0.6);
  const SHALLOW = 0.46,
    SEA = 0.52,
    HIGH = 0.68,
    PEAK = 0.8;
  const shallow = loopsPath(contourLoops(f, SHALLOW, 8), 2);
  const land = loopsPath(contourLoops(f, SEA, 8), 2);
  const high = loopsPath(contourLoops(f, HIGH, 6), 2);
  const snow = loopsPath(contourLoops(f, PEAK + 0.04, 5));
  const forest = scatter(rng, 14, (x, y) => {
    const v = sample(f, x, y);
    return v > SEA + 0.02 && v < HIGH + 0.02 && m.fbm(x / 170, y / 170, 3) > 0.53;
  })
    .map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(4 + rng() * 2.5)}"/>`)
    .join("");
  const peaks = scatter(rng, 26, (x, y) => sample(f, x, y) > HIGH + 0.03)
    .sort((a, b) => a[1] - b[1])
    .map(([x, y]) => mountain(x, y, 10 + (sample(f, x, y) - HIGH) * 80, "#d4c79e", "#8f805b", "#4a3f2a"))
    .join("");
  const rivers = scatter(rng, 80, (x, y) => sample(f, x, y) > PEAK - 0.04)
    .map((s) => traceRiver(f, rng, s, SEA))
    .filter((r): r is XY[] => !!r)
    .map((r) => `<path d="${smoothOpen(r)}"/>`)
    .join("");
  let grat = "";
  for (let x = 160; x < W; x += 160) grat += `<path d="M${x} 0V${H}"/>`;
  for (let y = 125; y < H; y += 125) grat += `<path d="M0 ${y}H${W}"/>`;
  const defs = `<radialGradient id="ocean" cx="50%" cy="50%" r="70%"><stop offset="0" stop-color="#1f4663"/><stop offset="1" stop-color="#0e2336"/></radialGradient>`;
  const body =
    `<rect width="${W}" height="${H}" fill="url(#ocean)"/>` +
    `<path d="${shallow}" fill="#2d6582" fill-opacity=".55" fill-rule="evenodd"/>` +
    `<g fill="none" stroke="#ffffff" stroke-opacity=".07" stroke-dasharray="4 7">${grat}</g>` +
    `<path d="${land}" fill="#8fab69" fill-rule="evenodd" stroke="#e8dcae" stroke-width="1.6"/>` +
    `<path d="${high}" fill="#b6a672" fill-rule="evenodd"/>` +
    `<g fill="#4d7342" fill-opacity=".9">${forest}</g>` +
    `<g fill="none" stroke="#6fb0cf" stroke-width="2" stroke-linecap="round">${rivers}</g>` +
    peaks +
    `<path d="${snow}" fill="#f1eee6" fill-opacity=".85" fill-rule="evenodd"/>` +
    compass(150, 850, 62, "#d9c28a", "#17324a") +
    frame("#cdb67e");
  return svgDoc(defs, body);
}

function driftSector() {
  const rng = mulberry32(9001);
  const colors = ["#6b3fa0", "#1f7a8c", "#a03f6b", "#3f55a0"];
  const nebula = Array.from(
    { length: 7 },
    () =>
      `<ellipse cx="${f1(rng() * W)}" cy="${f1(rng() * H)}" rx="${f1(160 + rng() * 260)}" ry="${f1(90 + rng() * 180)}" fill="${pick(rng, colors)}" fill-opacity="${f1(0.25 + rng() * 0.25)}" transform="rotate(${f1(rng() * 180)} 800 500)"/>`,
  ).join("");
  const dust = Array.from(
    { length: 520 },
    () => `<circle cx="${f1(rng() * W)}" cy="${f1(rng() * H)}" r="${f1(0.4 + rng() * 1.1)}" fill-opacity="${f1(0.25 + rng() * 0.7)}"/>`,
  ).join("");
  const systems = poisson(rng, 28, 150, () => true, 90);
  const starColors = ["#ffd27a", "#9ecbff", "#ff9f7a", "#ffffff", "#c6a0ff"];
  const lanes = new Set<string>();
  let laneSvg = "";
  systems.forEach((a, i) => {
    systems
      .map((b, j) => ({ j, d: Math.hypot(a[0] - b[0], a[1] - b[1]) }))
      .filter((o) => o.j !== i)
      .sort((x, y) => x.d - y.d)
      .slice(0, 2)
      .forEach(({ j }) => {
        const key = i < j ? `${i}-${j}` : `${j}-${i}`;
        if (lanes.has(key)) return;
        lanes.add(key);
        laneSvg += `<path d="M${pt(a)}L${pt(systems[j])}"/>`;
      });
  });
  const sysSvg = systems
    .map(([x, y]) => {
      const c = pick(rng, starColors);
      const orbits = Array.from({ length: 1 + Math.floor(rng() * 3) }, (_, k) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${14 + k * 9}"/>`).join("");
      const planet = rng() > 0.4 ? `<circle cx="${f1(x + 14 + rng() * 10)}" cy="${f1(y - 6)}" r="2.2" fill="#cfe3ff"/>` : "";
      return `<g><g fill="none" stroke="#9fb3d9" stroke-opacity=".28">${orbits}</g><circle cx="${f1(x)}" cy="${f1(y)}" r="13" fill="url(#glow)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="3.6" fill="${c}"/>${planet}</g>`;
    })
    .join("");
  let ticks = "";
  for (let x = 50; x < W; x += 50) ticks += `<path d="M${x} 24v${x % 250 === 0 ? 12 : 6}M${x} ${H - 24}v-${x % 250 === 0 ? 12 : 6}"/>`;
  for (let y = 50; y < H; y += 50) ticks += `<path d="M24 ${y}h${y % 250 === 0 ? 12 : 6}M${W - 24} ${y}h-${y % 250 === 0 ? 12 : 6}"/>`;
  const defs =
    `<radialGradient id="space" cx="45%" cy="45%" r="80%"><stop offset="0" stop-color="#121c3a"/><stop offset="1" stop-color="#04060d"/></radialGradient>` +
    `<radialGradient id="glow"><stop offset="0" stop-color="#ffffff" stop-opacity=".9"/><stop offset=".35" stop-color="#9ecbff" stop-opacity=".35"/><stop offset="1" stop-color="#9ecbff" stop-opacity="0"/></radialGradient>` +
    `<filter id="blur" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="55"/></filter>` +
    `<pattern id="hex" width="60" height="104" patternUnits="userSpaceOnUse"><path d="M30 0L60 17V52L30 69L0 52V17Z M30 69V104" fill="none" stroke="#5b7bd5" stroke-opacity=".09"/></pattern>`;
  const body =
    `<rect width="${W}" height="${H}" fill="url(#space)"/>` +
    `<g filter="url(#blur)">${nebula}</g>` +
    `<g fill="#ffffff">${dust}</g>` +
    `<rect width="${W}" height="${H}" fill="url(#hex)"/>` +
    `<g fill="none" stroke="#7fd3ff" stroke-opacity=".38" stroke-width="1.3" stroke-dasharray="6 6">${laneSvg}</g>` +
    sysSvg +
    `<g stroke="#7fd3ff" stroke-opacity=".5">${ticks}</g>` +
    `<path d="M24 80V24H80M${W - 80} 24H${W - 24}V80M${W - 24} ${H - 80}V${H - 24}H${W - 80}M80 ${H - 24}H24V${H - 80}" fill="none" stroke="#7fd3ff" stroke-width="2.5" stroke-opacity=".7"/>` +
    `<g fill="none" stroke="#7fd3ff" stroke-opacity=".6"><path d="M70 ${H - 60}h200M70 ${H - 66}v12M170 ${H - 64}v8M270 ${H - 66}v12"/></g>`;
  return svgDoc(defs, body);
}

// ─── Region scale ───────────────────────────────────────────────────────────

function emberwoodVale() {
  const rng = mulberry32(3131);
  const n = makeNoise(3131);
  const m = makeNoise(5150);
  const f = makeField(12, (x, y) => n.fbm(x / 430, y / 430, 6) + 0.12 * Math.sin(x / 260));
  const LAKE = 0.2,
    HILL = 0.62,
    MTN = 0.75;
  const lakeLoops = contourLoops(invert(f), 1 - LAKE, 6);
  const lake = loopsPath(lakeLoops);
  const hills = loopsPath(contourLoops(f, HILL, 6), 2);
  const mtn = loopsPath(contourLoops(f, MTN, 6), 2);
  const road = cubic([-20, 640], [420, 520], [900, 860], [1620, 560], 60);
  const roadD = smoothOpen(road);
  const nearRoad = (x: number, y: number) => nearestOnLine([x, y], road).d;
  const isForest = (x: number, y: number) => m.fbm(x / 230, y / 230, 4) > 0.53;
  const trees = scatter(rng, 12, (x, y) => {
    const v = sample(f, x, y);
    return v > LAKE + 0.03 && v < MTN && isForest(x, y) && nearRoad(x, y) > 22;
  })
    .map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(5.5 + rng() * 3)}"/>`)
    .join("");
  const fields = scatter(rng, 46, (x, y) => {
    const v = sample(f, x, y);
    const d = nearRoad(x, y);
    return d > 26 && d < 170 && v > LAKE + 0.05 && v < HILL && !isForest(x, y);
  })
    .map(([x, y]) => rotRect(x, y, 34 + rng() * 26, 22 + rng() * 16, nearestOnLine([x, y], road).angle, `fill="${pick(rng, ["#c9b26a", "#b9b562", "#d4be7e", "#a9a95a"])}" stroke="#7d7a45" stroke-width="1"`))
    .join("");
  const peaks = scatter(rng, 38, (x, y) => sample(f, x, y) > MTN + 0.03)
    .sort((a, b) => a[1] - b[1])
    .map(([x, y]) => mountain(x, y, 13 + (sample(f, x, y) - MTN) * 70, "#cfc3a5", "#8d826a", "#4d4536"))
    .join("");
  const rivers = scatter(rng, 110, (x, y) => sample(f, x, y) > MTN - 0.02)
    .map((s) => traceRiver(f, rng, s, LAKE))
    .filter((r): r is XY[] => !!r)
    .map((r) => `<path d="${smoothOpen(r)}"/>`)
    .join("");
  const hamlets = [0.22, 0.5, 0.8]
    .map((t) => road[Math.round(t * (road.length - 1))])
    .map(([cx, cy]) =>
      Array.from({ length: 9 }, () => {
        const x = cx + (rng() - 0.5) * 90,
          y = cy + (rng() - 0.5) * 70;
        return nearRoad(x, y) > 10 ? rotRect(x, y, 10, 7, nearestOnLine([x, y], road).angle, `fill="#9b5a3a" stroke="#4a2e20" stroke-width=".8"`) : "";
      }).join(""),
    )
    .join("");
  const patches = Array.from(
    { length: 26 },
    () => `<ellipse cx="${f1(rng() * W)}" cy="${f1(rng() * H)}" rx="${f1(60 + rng() * 140)}" ry="${f1(40 + rng() * 90)}" fill="${pick(rng, ["#b8c585", "#8fa261", "#a3b271"])}" fill-opacity=".55"/>`,
  ).join("");
  const defs =
    `<linearGradient id="meadow" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#adbd7f"/><stop offset="1" stop-color="#93a769"/></linearGradient>` +
    `<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="22"/></filter>` +
    grainFilter("grain", 0.2, 0.2, 0.1, 0.22);
  const body =
    `<rect width="${W}" height="${H}" fill="url(#meadow)"/>` +
    `<g filter="url(#soft)">${patches}</g>` +
    `<path d="${hills}" fill="#bdb282" fill-opacity=".75" fill-rule="evenodd"/>` +
    `<path d="${mtn}" fill="#a69d85" fill-rule="evenodd"/>` +
    fields +
    `<g fill="#5b7d47" stroke="#39552d" stroke-width="1">${trees}</g>` +
    (lakeLoops.length ? `<path d="${lake}" fill="none" stroke="#d6dcae" stroke-width="12" stroke-opacity=".6"/>` : "") +
    `<path d="${lake}" fill="#5d93a9" stroke="#3f6f84" stroke-width="2.5"/>` +
    `<g fill="none" stroke="#4f88a0" stroke-width="3" stroke-linecap="round">${rivers}</g>` +
    `<path d="${roadD}" fill="none" stroke="#7b6746" stroke-width="10" stroke-linecap="round"/><path d="${roadD}" fill="none" stroke="#dcc99a" stroke-width="6" stroke-linecap="round"/>` +
    hamlets +
    peaks +
    compass(1470, 120, 52, "#3d3a2a", "#e6dfbf") +
    `<rect width="${W}" height="${H}" filter="url(#grain)"/>`;
  return svgDoc(defs, body);
}

function frostmarch() {
  const rng = mulberry32(6060);
  const n = makeNoise(6060);
  const m = makeNoise(6161);
  const f = makeField(12, (x, y) => n.fbm(x / 300, y / 300, 5) * 0.5 + (1 - Math.abs(2 * m.fbm(x / 160, y / 160, 4) - 1)) * 0.32 + (x / W) * 0.55);
  const SEA = 0.5;
  const levels = [SEA, 0.6, 0.7, 0.8];
  const fills = ["#e3ebef", "#d2dde4", "#c1cfd9", "#f7fafc"];
  const paths = levels.map((t) => loopsPath(contourLoops(f, t, 6), 2));
  const lines = [0.55, 0.65, 0.75, 0.85].map((t) => `<path d="${loopsPath(contourLoops(f, t, 8), 2)}"/>`).join("");
  const floes = scatter(rng, 26, (x, y) => {
    const v = sample(f, x, y);
    return v < SEA - 0.01 && v > SEA - 0.09 && rng() > 0.35;
  })
    .map(([x, y]) => `<ellipse cx="${f1(x)}" cy="${f1(y)}" rx="${f1(4 + rng() * 9)}" ry="${f1(3 + rng() * 5)}" transform="rotate(${f1(rng() * 180)} ${f1(x)} ${f1(y)})"/>`)
    .join("");
  const pines = scatter(rng, 13, (x, y) => {
    const v = sample(f, x, y);
    return v > SEA + 0.02 && v < 0.68 && m.fbm(x / 120 + 40, y / 120, 3) > 0.5;
  })
    .map(([x, y]) => pine(x, y, 7 + rng() * 3, "#3d5b59"))
    .join("");
  const peaks = scatter(rng, 30, (x, y) => sample(f, x, y) > 0.74)
    .sort((a, b) => a[1] - b[1])
    .map(([x, y]) => mountain(x, y, 12 + (sample(f, x, y) - 0.74) * 70, "#ffffff", "#b6c6d2", "#5d7486"))
    .join("");
  const defs = `<linearGradient id="deep" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#13263a"/><stop offset="1" stop-color="#25425b"/></linearGradient>`;
  const body =
    `<rect width="${W}" height="${H}" fill="url(#deep)"/>` +
    `<path d="${paths[0]}" fill="none" stroke="#9fc0d6" stroke-opacity=".18" stroke-width="18"/>` +
    paths.map((d, i) => `<path d="${d}" fill="${fills[i]}" fill-rule="evenodd"${i === 0 ? ` stroke="#7f98aa" stroke-width="2"` : ""}/>`).join("") +
    `<g fill="none" stroke="#9db2c1" stroke-width="1" stroke-opacity=".8">${lines}</g>` +
    `<g fill="#eef5f9" fill-opacity=".85">${floes}</g>` +
    pines +
    peaks +
    compass(130, 130, 50, "#cfe0ea", "#1b3247");
  return svgDoc(defs, body);
}

function rustBasin() {
  const rng = mulberry32(1313);
  const n = makeNoise(1313);
  const f = makeField(12, (x, y) => n.fbm(x / 380, y / 380, 6));
  const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);
  const col = (t: number) => `rgb(${lerp(156, 228, t)},${lerp(104, 196, t)},${lerp(60, 142, t)})`;
  let bands = "";
  let lines = "";
  for (let t = 0.14; t < 0.95; t += 0.08) {
    const d = loopsPath(contourLoops(f, t, 6), 2);
    bands += `<path d="${d}" fill="${col(t)}" fill-rule="evenodd"/>`;
    lines += `<path d="${d}"/>`;
  }
  const toxic = loopsPath(contourLoops(invert(f), 0.9, 5));
  const craters = poisson(rng, 8, 180, (x, y) => sample(f, x, y) > 0.2)
    .map(([x, y]) => {
      const r = 18 + rng() * 42;
      return `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="url(#crater)"/><circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(r)}" fill="none" stroke="#f2d7a6" stroke-width="2" stroke-opacity=".7"/>`;
    })
    .join("");
  const dunes = scatter(rng, 58, (x, y) => {
    const v = sample(f, x, y);
    return v > 0.35 && v < 0.65;
  })
    .map(([x, y]) => `<path d="M${f1(x - 14)} ${f1(y)}Q${f1(x)} ${f1(y - 8)} ${f1(x + 14)} ${f1(y)}"/>`)
    .join("");
  const hw = smoothOpen(cubic([-30, 720], [420, 610], [760, 860], [1630, 380], 50));
  const ruins = poisson(rng, 5, 260, (x, y) => sample(f, x, y) > 0.25, 120)
    .map(([cx, cy]) =>
      Array.from({ length: 14 }, () => rotRect(cx + (rng() - 0.5) * 110, cy + (rng() - 0.5) * 80, 8 + rng() * 16, 8 + rng() * 12, rng() * 0.5, `fill="#6b625a" stroke="#3d3833" stroke-width="1"`)).join(""),
    )
    .join("");
  let grid = "";
  for (let x = 100; x < W; x += 100) grid += `<path d="M${x} 0V${H}"/>`;
  for (let y = 100; y < H; y += 100) grid += `<path d="M0 ${y}H${W}"/>`;
  const defs =
    `<radialGradient id="crater"><stop offset="0" stop-color="#5e3a1e" stop-opacity=".85"/><stop offset=".7" stop-color="#8a5a30" stop-opacity=".45"/><stop offset="1" stop-color="#8a5a30" stop-opacity="0"/></radialGradient>` +
    grainFilter("grain", 0.3, 0.18, 0.08, 0.3);
  const body =
    `<rect width="${W}" height="${H}" fill="${col(0)}"/>` +
    bands +
    `<g fill="none" stroke="#6b4424" stroke-opacity=".35" stroke-width="1.1">${lines}</g>` +
    `<path d="${toxic}" fill="none" stroke="#c6f26b" stroke-opacity=".35" stroke-width="8"/><path d="${toxic}" fill="#8cc63f" fill-opacity=".8"/>` +
    `<g fill="none" stroke="#f4dcab" stroke-opacity=".55" stroke-width="1.4">${dunes}</g>` +
    craters +
    `<path d="${hw}" fill="none" stroke="#3d3a37" stroke-width="20"/><path d="${hw}" fill="none" stroke="#5a5652" stroke-width="15" stroke-dasharray="150 30 90 55"/><path d="${hw}" fill="none" stroke="#e0b640" stroke-width="1.6" stroke-dasharray="18 14"/>` +
    ruins +
    `<g fill="none" stroke="#5b3a1e" stroke-opacity=".13">${grid}</g>` +
    `<rect width="${W}" height="${H}" filter="url(#grain)"/>`;
  return svgDoc(defs, body);
}

// ─── City scale ─────────────────────────────────────────────────────────────

function walledHold() {
  const rng = mulberry32(8080);
  const C: XY = [800, 480];
  const R = 330;
  const wall: XY[] = Array.from({ length: 16 }, (_, k) => {
    const a = (k / 16) * Math.PI * 2 + (rng() - 0.5) * 0.12;
    const r = R * (0.9 + rng() * 0.16);
    return [C[0] + Math.cos(a) * r * 1.3, C[1] + Math.sin(a) * r * 0.98];
  });
  const river = cubic([-20, 700], [420, 560], [1080, 860], [1620, 690], 70);
  const gates = [0, 4, 8, 12].map((i) => wall[i]);
  const mains: XY[][] = gates.map((g) => {
    const dx = g[0] - C[0],
      dy = g[1] - C[1];
    const m: XY = [C[0] + dx * 0.5 + (rng() - 0.5) * 30, C[1] + dy * 0.5 + (rng() - 0.5) * 30];
    return [C, m, g, [g[0] + dx * 1.6, g[1] + dy * 1.6]];
  });
  const ring: XY[] = Array.from({ length: 25 }, (_, k) => {
    const a = (k / 24) * Math.PI * 2;
    return [C[0] + Math.cos(a) * R * 0.55 * 1.3, C[1] + Math.sin(a) * R * 0.55 * 0.98];
  });
  const lanes: XY[][] = Array.from({ length: 12 }, () => {
    const a = rng() * Math.PI * 2;
    const r1 = 0.55 + rng() * 0.05,
      r2 = 0.9;
    const p1: XY = [C[0] + Math.cos(a) * R * r1 * 1.3, C[1] + Math.sin(a) * R * r1 * 0.98];
    const a2 = a + (rng() - 0.5) * 0.4;
    return [p1, [C[0] + Math.cos(a2) * R * r2 * 1.3, C[1] + Math.sin(a2) * R * r2 * 0.98]];
  });
  const keep: XY = [C[0] - R * 0.62, C[1] - R * 0.42];
  const temple: XY = [C[0] + R * 0.45, C[1] - R * 0.15];
  const roads = [...mains, ring];
  const riverD = (x: number, y: number) => nearestOnLine([x, y], river).d;
  const houses = scatter(rng, 18, (x, y) => {
    if (!pointInPolygon({ x, y }, wall)) return false;
    if (riverD(x, y) < 36) return false;
    if (Math.hypot(x - C[0], y - C[1]) < 52) return false;
    if (Math.hypot(x - keep[0], y - keep[1]) < 70 || Math.hypot(x - temple[0], y - temple[1]) < 40) return false;
    if (roads.some((r) => nearestOnLine([x, y], r).d < 13) || lanes.some((l) => nearestOnLine([x, y], l).d < 8)) return false;
    return rng() > 0.1;
  })
    .map(([x, y]) => {
      const near = [...roads, ...lanes].map((r) => nearestOnLine([x, y], r)).sort((a, b) => a.d - b.d)[0];
      return rotRect(x, y, 11 + rng() * 7, 8 + rng() * 5, near.angle, `fill="${pick(rng, ["#c9a27a", "#bf946b", "#d2ae86"])}" stroke="#5a4330" stroke-width=".8"`);
    })
    .join("");
  const suburbs = mains
    .flatMap((r) => {
      const out: string[] = [];
      const [a, b] = [r[2], r[3]];
      const len = Math.hypot(b[0] - a[0], b[1] - a[1]);
      const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
      for (let s = 50; s < len; s += 20)
        for (const side of [-1, 1]) {
          if (rng() < 0.35) continue;
          const x = a[0] + Math.cos(ang) * s - Math.sin(ang) * side * 18;
          const y = a[1] + Math.sin(ang) * s + Math.cos(ang) * side * 18;
          if (x < 20 || y < 20 || x > W - 20 || y > H - 20 || riverD(x, y) < 34) continue;
          out.push(rotRect(x, y, 12, 9, ang, `fill="#c79f76" stroke="#5a4330" stroke-width=".8"`));
        }
      return out;
    })
    .join("");
  const fields = scatter(rng, 74, (x, y) => {
    const dx = (x - C[0]) / 1.3,
      dy = y - C[1];
    return Math.hypot(dx, dy) > R * 1.25 && riverD(x, y) > 40 && mains.every((r) => nearestOnLine([x, y], r).d > 26);
  })
    .map(([x, y]) => rotRect(x, y, 56 + rng() * 20, 36 + rng() * 14, Math.atan2(y - C[1], x - C[0]) + Math.PI / 2, `fill="${pick(rng, ["#cdbb82", "#b9b477", "#d8c690", "#a9a86c"])}" stroke="#8a7a50" stroke-width=".8"`))
    .join("");
  const bridges = mains
    .map((r) => {
      for (let i = 0; i < r.length - 1; i++)
        for (let t = 0; t <= 1; t += 0.01) {
          const x = r[i][0] + (r[i + 1][0] - r[i][0]) * t;
          const y = r[i][1] + (r[i + 1][1] - r[i][1]) * t;
          if (riverD(x, y) < 3) return rotRect(x, y, 70, 18, Math.atan2(r[i + 1][1] - r[i][1], r[i + 1][0] - r[i][0]), `fill="#a08b6a" stroke="#4a3a2a" stroke-width="2"`);
        }
      return "";
    })
    .join("");
  const trees = scatter(rng, 22, (x, y) => {
    const dx = (x - C[0]) / 1.3,
      dy = y - C[1];
    return Math.hypot(dx, dy) > R * 1.15 && riverD(x, y) > 32 && rng() > 0.72;
  })
    .map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(5 + rng() * 4)}"/>`)
    .join("");
  const riverPath = smoothOpen(river);
  const roadPaths = roads.map((r) => `<path d="${polyPath(r, r === ring)}"/>`).join("");
  const lanePaths = lanes.map((l) => `<path d="${polyPath(l)}"/>`).join("");
  const wallD = polyPath(wall, true);
  const towers = wall.map(([x, y], i) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${i % 4 === 0 ? 13 : 9}"/>`).join("");
  const ink = "#4a3a2a";
  const defs = grainFilter("grain", 0.3, 0.22, 0.12, 0.28);
  const body =
    `<rect width="${W}" height="${H}" fill="#e6d8b2"/>` +
    fields +
    `<g fill="#8d9b62" stroke="#5a6640" stroke-width=".8">${trees}</g>` +
    `<path d="${riverPath}" fill="none" stroke="#5d7f8b" stroke-width="58"/><path d="${riverPath}" fill="none" stroke="#86a8b4" stroke-width="50"/>` +
    `<path d="${wallD}" fill="#dccaa0"/>` +
    `<g fill="none" stroke-linecap="round" stroke-linejoin="round"><g stroke="#7a6446" stroke-width="16">${roadPaths}</g><g stroke="#efe2c0" stroke-width="12">${roadPaths}</g><g stroke="#e9dab4" stroke-width="6">${lanePaths}</g></g>` +
    bridges +
    houses +
    suburbs +
    `<circle cx="${C[0]}" cy="${C[1]}" r="42" fill="#efe2c0" stroke="#7a6446" stroke-width="2"/><circle cx="${C[0]}" cy="${C[1]}" r="7" fill="#7a8fa0" stroke="${ink}"/>` +
    rotRect(keep[0], keep[1], 84, 58, -0.2, `fill="#9d8c70" stroke="${ink}" stroke-width="3"`) +
    [-1, 1].flatMap((sx) => [-1, 1].map((sy) => `<circle cx="${f1(keep[0] + sx * 42)}" cy="${f1(keep[1] + sy * 29)}" r="9" fill="#8a7760" stroke="${ink}" stroke-width="2"/>`)).join("") +
    `<path d="M${temple[0] - 26} ${temple[1] - 8}h52v16h-52zM${temple[0] - 8} ${temple[1] - 26}h16v52h-16z" fill="#b8a488" stroke="${ink}" stroke-width="2"/>` +
    `<path d="${wallD}" fill="none" stroke="${ink}" stroke-width="10" stroke-linejoin="round"/><path d="${wallD}" fill="none" stroke="#8a7760" stroke-width="5" stroke-linejoin="round"/>` +
    `<g fill="#8a7760" stroke="${ink}" stroke-width="2.5">${towers}</g>` +
    compass(1480, 120, 50, ink, "#e6d8b2") +
    frame(ink) +
    `<rect width="${W}" height="${H}" filter="url(#grain)"/>`;
  return svgDoc(defs, body);
}

/** Street-grid city helper: calls `block(cx, cy, w, h, angle)` for every block whose centre passes `keep`. */
function gridBlocks(rng: Rng, angle: number, us: number[], vs: number[], street: number, keep: (x: number, y: number) => boolean, block: (x: number, y: number, w: number, h: number, a: number) => string) {
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  let out = "";
  for (let a = 0; a < us.length - 1; a++)
    for (let b = 0; b < vs.length - 1; b++) {
      const u = (us[a] + us[a + 1]) / 2,
        v = (vs[b] + vs[b + 1]) / 2;
      const x = W / 2 + u * cos - v * sin,
        y = H / 2 + u * sin + v * cos;
      if (!keep(x, y)) continue;
      out += block(x, y, us[a + 1] - us[a] - street, vs[b + 1] - vs[b] - street, angle);
    }
  void rng;
  return out;
}

function harborMetro() {
  const rng = mulberry32(2020);
  const n = makeNoise(2020);
  const coastX = (y: number) => 1150 + (n.fbm(y / 260, 3.3, 4) - 0.5) * 420;
  const water: XY[] = [];
  for (let y = -10; y <= H + 10; y += 20) water.push([coastX(y), y]);
  const waterD = polyPath([...water, [W + 20, H + 10], [W + 20, -10]], true);
  const river = cubic([280, -20], [420, 300], [760, 520], [coastX(720) + 30, 720], 60);
  const riverD = smoothOpen(river);
  const angle = -0.14;
  const pitch = 76;
  const us = Array.from({ length: 44 }, (_, i) => -1600 + i * pitch);
  const park = { x: 560, y: 330 };
  const blocks = gridBlocks(
    rng,
    angle,
    us,
    us,
    13,
    (x, y) => x > -40 && y > -40 && x < W + 40 && y < H + 40 && x < coastX(y) - 34 && nearestOnLine([x, y], river).d > 44 && Math.hypot(x - park.x, y - park.y) > 120,
    (x, y, w, h, a) => {
      const r = rng();
      const fill = r < 0.08 ? "#1f3a2c" : r < 0.13 ? "#342e45" : r < 0.2 ? "#2e3440" : "#262b35";
      let s = rotRect(x, y, w, h, a, `rx="4" fill="${fill}"`);
      if (fill === "#262b35" && rng() > 0.45) s += rotRect(x, y, w, 3, a + (rng() > 0.5 ? Math.PI / 2 : 0), `fill="#1b1e25"`);
      if (fill === "#1f3a2c") s += Array.from({ length: 5 }, () => `<circle cx="${f1(x + (rng() - 0.5) * w * 0.7)}" cy="${f1(y + (rng() - 0.5) * h * 0.7)}" r="${f1(3 + rng() * 3)}" fill="#2b5a3f"/>`).join("");
      return s;
    },
  );
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  let arterials = "";
  for (let k = -20; k <= 20; k += 4) {
    const u = k * pitch - 6.5;
    arterials += `<path d="M${f1(W / 2 + u * cos + 1600 * sin)} ${f1(H / 2 + u * sin - 1600 * cos)}L${f1(W / 2 + u * cos - 1600 * sin)} ${f1(H / 2 + u * sin + 1600 * cos)}"/>`;
    arterials += `<path d="M${f1(W / 2 - 1600 * cos - u * sin)} ${f1(H / 2 - 1600 * sin + u * cos)}L${f1(W / 2 + 1600 * cos - u * sin)} ${f1(H / 2 + 1600 * sin + u * cos)}"/>`;
  }
  const hw1 = smoothOpen(cubic([-20, 860], [400, 700], [760, 980], [coastX(560), 560], 50));
  const hw2 = smoothOpen(cubic([900, -20], [980, 260], [700, 560], [940, 1020], 50));
  const rail = smoothOpen(cubic([-20, 180], [500, 260], [700, 60], [coastX(150) - 20, 150], 50));
  const piers = Array.from({ length: 11 }, (_, i) => {
    const y = 170 + i * 70 + (rng() - 0.5) * 20;
    const len = 60 + rng() * 70;
    return `<rect x="${f1(coastX(y) - 6)}" y="${f1(y)}" width="${f1(len)}" height="14" fill="#2a303b"/>`;
  }).join("");
  const body =
    `<rect width="${W}" height="${H}" fill="#1b1e25"/>` +
    `<clipPath id="land"><rect width="${W}" height="${H}"/></clipPath>` +
    blocks +
    `<g stroke="#343b48" stroke-width="7" clip-path="url(#land)">${arterials}</g>` +
    `<ellipse cx="${park.x}" cy="${park.y}" rx="150" ry="110" fill="#1f3a2c" transform="rotate(-8 ${park.x} ${park.y})"/><ellipse cx="${park.x + 30}" cy="${park.y + 10}" rx="46" ry="26" fill="#142536"/><path d="M${park.x - 130} ${park.y + 20}Q${park.x} ${park.y - 80} ${park.x + 140} ${park.y - 10}" fill="none" stroke="#2f5a44" stroke-width="4"/>` +
    `<path d="${riverD}" fill="none" stroke="#20364d" stroke-width="46"/><path d="${riverD}" fill="none" stroke="#132235" stroke-width="40"/>` +
    `<path d="${waterD}" fill="#132235" stroke="#2d4a66" stroke-width="3"/>` +
    piers +
    `<path d="${rail}" fill="none" stroke="#8b93a7" stroke-width="2"/><path d="${rail}" fill="none" stroke="#8b93a7" stroke-width="8" stroke-dasharray="2 9"/>` +
    [hw1, hw2].map((d) => `<path d="${d}" fill="none" stroke="#111318" stroke-width="16"/><path d="${d}" fill="none" stroke="#d99b3f" stroke-width="9"/><path d="${d}" fill="none" stroke="#f3c77a" stroke-width="1.4" stroke-dasharray="14 12"/>`).join("") +
    `<ellipse cx="300" cy="640" rx="54" ry="38" fill="none" stroke="#6b5f8a" stroke-width="8"/><ellipse cx="300" cy="640" rx="36" ry="22" fill="#1f3a2c"/>`;
  return svgDoc("", body);
}

function gear(cx: number, cy: number, r: number, teeth: number) {
  const pts: XY[] = [];
  const w = Math.PI / teeth;
  for (let i = 0; i < teeth; i++) {
    const a = (i / teeth) * Math.PI * 2;
    for (const [da, rr] of [
      [-w * 0.95, r],
      [-w * 0.55, r * 1.2],
      [w * 0.55, r * 1.2],
      [w * 0.95, r],
    ] as Array<[number, number]>)
      pts.push([cx + Math.cos(a + da) * rr, cy + Math.sin(a + da) * rr]);
  }
  return `<path d="${polyPath(pts, true)}M${f1(cx + r * 0.42)} ${cy}a${f1(r * 0.42)} ${f1(r * 0.42)} 0 1 0 -${f1(r * 0.84)} 0a${f1(r * 0.42)} ${f1(r * 0.42)} 0 1 0 ${f1(r * 0.84)} 0Z" fill-rule="evenodd"/>`;
}

function cogwater() {
  const rng = mulberry32(1851);
  const canalsH = [cubic([-20, 430], [500, 380], [1000, 480], [1620, 410], 50)];
  const canalsV = [cubic([560, -20], [540, 300], [600, 700], [570, 1020], 40), cubic([1130, -20], [1160, 400], [1100, 640], [1140, 1020], 40)];
  const canals = [...canalsH, ...canalsV];
  const nearCanal = (x: number, y: number) => Math.min(...canals.map((c) => nearestOnLine([x, y], c).d));
  const us: number[] = [];
  for (let u = -900; u < 900; u += 60 + rng() * 50) us.push(u);
  const vs: number[] = [];
  for (let v = -600; v < 600; v += 55 + rng() * 45) vs.push(v);
  const blocks = gridBlocks(
    rng,
    0.05,
    us,
    vs,
    11,
    (x, y) => x > -30 && y > -30 && x < W + 30 && y < H + 30 && nearCanal(x, y) > 40,
    (x, y, w, h, a) => {
      if (rng() < 0.12) {
        let s = rotRect(x, y, w, h, a, `fill="#6e5a48" stroke="#3b2f27" stroke-width="1.5"`);
        for (let k = 0; k < 2 + Math.floor(rng() * 3); k++) {
          const cx = x + (rng() - 0.5) * w * 0.6,
            cy = y + (rng() - 0.5) * h * 0.6;
          s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="5" fill="#3b2f27"/>`;
          s += Array.from({ length: 3 }, (_, i) => `<circle cx="${f1(cx + 9 + i * 9)}" cy="${f1(cy - 9 - i * 8)}" r="${6 + i * 3}" fill="#8f8577" fill-opacity="${f1(0.28 - i * 0.07)}"/>`).join("");
        }
        return s;
      }
      let s = rotRect(x, y, w, h, a, `fill="${pick(rng, ["#b58f62", "#a9825a", "#c19a6b"])}" stroke="#5c4631" stroke-width="1"`);
      if (w > 40 && rng() > 0.4) s += rotRect(x, y, w, 2.5, a, `fill="#5c4631" fill-opacity=".6"`);
      return s;
    },
  );
  const canalSvg = canals.map((c) => smoothOpen(c));
  const locks = canals
    .flatMap((c) => [0.3, 0.7].map((t) => c[Math.round(t * (c.length - 1))]).map((p, i) => ({ p, a: Math.atan2(c[Math.round((i ? 0.7 : 0.3) * (c.length - 1)) + 1][1] - p[1], c[Math.round((i ? 0.7 : 0.3) * (c.length - 1)) + 1][0] - p[0]) })))
    .map(({ p, a }) => rotRect(p[0], p[1], 8, 48, a, `fill="#3f3226"`))
    .join("");
  const rail = smoothOpen(cubic([-20, 900], [400, 760], [900, 980], [1620, 160], 60));
  let rivets = "";
  for (let x = 40; x < W; x += 40) rivets += `<circle cx="${x}" cy="19" r="2.5"/><circle cx="${x}" cy="${H - 19}" r="2.5"/>`;
  for (let y = 40; y < H; y += 40) rivets += `<circle cx="19" cy="${y}" r="2.5"/><circle cx="${W - 19}" cy="${y}" r="2.5"/>`;
  const mast: XY = [860, 700];
  const spokes = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<path d="M${mast[0]} ${mast[1]}L${f1(mast[0] + Math.cos(a) * 60)} ${f1(mast[1] + Math.sin(a) * 60)}"/>`;
  }).join("");
  const defs = grainFilter("grain", 0.3, 0.2, 0.1, 0.3);
  const body =
    `<rect width="${W}" height="${H}" fill="#d8c29a"/>` +
    blocks +
    canalSvg.map((d) => `<path d="${d}" fill="none" stroke="#3f4b4c" stroke-width="44"/><path d="${d}" fill="none" stroke="#6f8588" stroke-width="36"/><path d="${d}" fill="none" stroke="#8fa3a4" stroke-width="1.5" stroke-dasharray="10 16"/>`).join("") +
    locks +
    `<circle cx="${mast[0]}" cy="${mast[1]}" r="66" fill="#cdb68b" stroke="#5c4631" stroke-width="3"/><g stroke="#5c4631" stroke-width="1.5">${spokes}</g><circle cx="${mast[0]}" cy="${mast[1]}" r="12" fill="#5c4631"/>` +
    `<path d="${rail}" fill="none" stroke="#3b2f27" stroke-width="10" stroke-dasharray="2 7"/><path d="${rail}" fill="none" stroke="#3b2f27" stroke-width="2.2"/>` +
    `<g fill="none" stroke="#6b5236" stroke-width="3" opacity=".75">${gear(110, 110, 50, 12)}${gear(185, 60, 26, 8)}</g>` +
    `<g fill="#6b5236" fill-opacity=".25" stroke="#6b5236" stroke-width="2">${gear(W - 120, H - 110, 56, 14)}</g>` +
    frame("#5c4631") +
    `<g fill="#5c4631">${rivets}</g>` +
    `<rect width="${W}" height="${H}" filter="url(#grain)"/>`;
  return svgDoc(defs, body);
}

// ─── Town scale ─────────────────────────────────────────────────────────────

function millbrook() {
  const rng = mulberry32(4711);
  const roadA = cubic([-20, 560], [420, 470], [1000, 620], [1620, 470], 60);
  const roadB = cubic([700, -20], [760, 360], [860, 640], [820, 1020], 50);
  const stream = cubic([-20, 220], [520, 320], [1100, 180], [1620, 820], 70);
  const roads = [roadA, roadB];
  const cross: XY = [786, 540];
  const dRoad = (x: number, y: number) => Math.min(...roads.map((r) => nearestOnLine([x, y], r).d));
  const dStream = (x: number, y: number) => nearestOnLine([x, y], stream).d;
  const houses: string[] = [];
  const placed: XY[] = [];
  for (const r of roads)
    for (let i = 2; i < r.length - 2; i++) {
      const [x0, y0] = r[i];
      const [x1, y1] = r[i + 1];
      const a = Math.atan2(y1 - y0, x1 - x0);
      const nearCross = Math.hypot(x0 - cross[0], y0 - cross[1]);
      if (rng() > Math.max(0.25, 1 - nearCross / 520)) continue;
      for (const side of [-1, 1]) {
        if (rng() < 0.3) continue;
        const off = 26 + rng() * 10;
        const x = x0 - Math.sin(a) * off * side,
          y = y0 + Math.cos(a) * off * side;
        if (dRoad(x, y) < 20 || dStream(x, y) < 26 || placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < 26)) continue;
        placed.push([x, y]);
        const w = 22 + rng() * 10,
          h = 15 + rng() * 5;
        houses.push(rotRect(x, y, w, h, a, `fill="${pick(rng, ["#9c5b3c", "#8a4f36", "#a86a45"])}" stroke="#3f2a1e" stroke-width="1.2"`) + rotRect(x, y, w, 1.6, a, `fill="#3f2a1e" fill-opacity=".7"`));
      }
    }
  const fields = scatter(rng, 88, (x, y) => dRoad(x, y) > 70 && dStream(x, y) > 40 && Math.hypot(x - cross[0], y - cross[1]) > 260)
    .map(([x, y]) => {
      const pts: XY[] = Array.from({ length: 5 }, (_, k) => {
        const a = (k / 5) * Math.PI * 2 + rng() * 0.3;
        const r = 38 + rng() * 14;
        return [x + Math.cos(a) * r, y + Math.sin(a) * r * 0.8];
      });
      const c = pick(rng, ["#c9b36a", "#a8b35a", "#8f9e4f", "#d2bf7e", "#9fae5d"]);
      return `<path d="${polyPath(pts, true)}" fill="${c}" stroke="#6f7a3f" stroke-width="1.2"/><path d="${polyPath(pts, true)}" fill="url(#furrow)" fill-opacity=".5"/>`;
    })
    .join("");
  const trees = scatter(rng, 16, (x, y) => dRoad(x, y) > 30 && dStream(x, y) > 18 && (x < 180 || y > 820 || (x > 1300 && y < 380) || rng() > 0.93) && !placed.some((p) => Math.hypot(p[0] - x, p[1] - y) < 24))
    .map(([x, y]) => `<circle cx="${f1(x)}" cy="${f1(y)}" r="${f1(7 + rng() * 5)}"/>`)
    .join("");
  const streamD = smoothOpen(stream);
  const bridge = (() => {
    for (const r of roads)
      for (let i = 0; i < r.length - 1; i++) if (dStream(r[i][0], r[i][1]) < 12) return rotRect(r[i][0], r[i][1], 46, 26, Math.atan2(r[i + 1][1] - r[i][1], r[i + 1][0] - r[i][0]), `fill="#9a8468" stroke="#4d3d2c" stroke-width="2"`);
    return "";
  })();
  const patches = Array.from(
    { length: 30 },
    () => `<ellipse cx="${f1(rng() * W)}" cy="${f1(rng() * H)}" rx="${f1(50 + rng() * 120)}" ry="${f1(40 + rng() * 80)}" fill="${pick(rng, ["#9db46e", "#7d9552", "#a9bd79"])}" fill-opacity=".6"/>`,
  ).join("");
  const roadPaths = roads.map((r) => `<path d="${smoothOpen(r)}"/>`).join("");
  const defs =
    `<pattern id="furrow" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><path d="M0 4H8" stroke="#5e6a33" stroke-width="1.2"/></pattern>` +
    `<filter id="soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="20"/></filter>`;
  const body =
    `<rect width="${W}" height="${H}" fill="#8aa262"/>` +
    `<g filter="url(#soft)">${patches}</g>` +
    fields +
    `<path d="${streamD}" fill="none" stroke="#4f7f93" stroke-width="16" stroke-linecap="round"/><path d="${streamD}" fill="none" stroke="#7fb0c4" stroke-width="10" stroke-linecap="round"/>` +
    `<ellipse cx="1180" cy="760" rx="80" ry="52" fill="#6fa3b8" stroke="#4f7f93" stroke-width="3"/>` +
    `<g fill="none" stroke-linecap="round"><g stroke="#8a7050" stroke-width="22">${roadPaths}</g><g stroke="#c9ad7c" stroke-width="16">${roadPaths}</g></g>` +
    bridge +
    houses.join("") +
    `<circle cx="${cross[0]}" cy="${cross[1]}" r="11" fill="#7fb0c4" stroke="#5a4a3a" stroke-width="3"/>` +
    `<g fill="#4f6f3a" stroke="#2f4523" stroke-width="1.2">${trees}</g>`;
  return svgDoc(defs, body);
}

function sunkenCrypts() {
  const rng = mulberry32(666);
  const CELL = 32;
  const cols = Math.floor(W / CELL),
    rows = Math.floor(H / CELL);
  type Room = { x: number; y: number; w: number; h: number };
  const rooms: Room[] = [];
  for (let t = 0; t < 400 && rooms.length < 13; t++) {
    const w = 4 + Math.floor(rng() * 7),
      h = 3 + Math.floor(rng() * 6);
    const x = 2 + Math.floor(rng() * (cols - w - 4)),
      y = 2 + Math.floor(rng() * (rows - h - 4));
    if (rooms.some((r) => x < r.x + r.w + 2 && x + w + 2 > r.x && y < r.y + r.h + 2 && y + h + 2 > r.y)) continue;
    rooms.push({ x, y, w, h });
  }
  const center = (r: Room): XY => [Math.floor(r.x + r.w / 2), Math.floor(r.y + r.h / 2)];
  const corridors: Room[] = [];
  const joined = [0];
  while (joined.length < rooms.length) {
    let best: [number, number, number] = [0, 0, Infinity];
    for (const a of joined)
      rooms.forEach((r, b) => {
        if (joined.includes(b)) return;
        const d = Math.hypot(center(rooms[a])[0] - center(r)[0], center(rooms[a])[1] - center(r)[1]);
        if (d < best[2]) best = [a, b, d];
      });
    const [a, b] = best;
    joined.push(b);
    const [ax, ay] = center(rooms[a]);
    const [bx, by] = center(rooms[b]);
    corridors.push({ x: Math.min(ax, bx), y: ay, w: Math.abs(ax - bx) + 1, h: 1 });
    corridors.push({ x: bx, y: Math.min(ay, by), w: 1, h: Math.abs(ay - by) + 1 });
  }
  const cells = [...rooms, ...corridors];
  const rect = (r: Room, attrs: string) => `<rect x="${r.x * CELL}" y="${r.y * CELL}" width="${r.w * CELL}" height="${r.h * CELL}" ${attrs}/>`;
  const details = rooms
    .map((r, i) => {
      let s = "";
      const px = r.x * CELL,
        py = r.y * CELL;
      if (r.w >= 7 && r.h >= 5)
        for (const fx of [0.25, 0.75]) for (const fy of [0.3, 0.7]) s += `<circle cx="${f1(px + r.w * CELL * fx)}" cy="${f1(py + r.h * CELL * fy)}" r="8" fill="#2a2530" stroke="#0c0a0e" stroke-width="2"/>`;
      if (i === 0) for (let k = 0; k < 6; k++) s += `<rect x="${px + CELL}" y="${py + CELL + k * 7}" width="${CELL * 2}" height="4" fill="#2a2530"/>`;
      if (i % 3 === 1) {
        const cx = px + (r.w * CELL) / 2,
          cy = py + (r.h * CELL) / 2;
        s += `<rect x="${f1(cx - 14)}" y="${f1(cy - 30)}" width="28" height="60" rx="4" fill="#3a3440" stroke="#0c0a0e" stroke-width="2"/><path d="M${f1(cx)} ${f1(cy - 20)}v24M${f1(cx - 8)} ${f1(cy - 10)}h16" stroke="#8a8194" stroke-width="2"/>`;
      }
      if (i % 4 === 2) s += `<ellipse cx="${f1(px + r.w * CELL * 0.3)}" cy="${f1(py + r.h * CELL * 0.65)}" rx="${f1(18 + rng() * 14)}" ry="${f1(10 + rng() * 8)}" fill="#5e1717" fill-opacity=".75"/>`;
      for (let k = 0; k < 2; k++) {
        const cx = px + 10 + rng() * (r.w * CELL - 20),
          cy = py + 10 + rng() * (r.h * CELL - 20);
        s += `<circle cx="${f1(cx)}" cy="${f1(cy)}" r="12" fill="url(#candle)"/><circle cx="${f1(cx)}" cy="${f1(cy)}" r="2.4" fill="#ffd27a"/>`;
      }
      return s;
    })
    .join("");
  const rubble = Array.from({ length: 160 }, () => {
    const c = pick(rng, cells);
    return `<circle cx="${f1((c.x + rng() * c.w) * CELL)}" cy="${f1((c.y + rng() * c.h) * CELL)}" r="${f1(1 + rng() * 2.2)}"/>`;
  }).join("");
  const defs =
    `<pattern id="hatch" width="10" height="10" patternUnits="userSpaceOnUse" patternTransform="rotate(40)"><path d="M0 5H10" stroke="#3a3342" stroke-width="2"/></pattern>` +
    `<pattern id="tiles" width="${CELL}" height="${CELL}" patternUnits="userSpaceOnUse"><path d="M${CELL} 0V${CELL}H0" fill="none" stroke="#6b6371" stroke-width="1"/></pattern>` +
    `<radialGradient id="candle"><stop offset="0" stop-color="#ffcc66" stop-opacity=".55"/><stop offset="1" stop-color="#ffcc66" stop-opacity="0"/></radialGradient>` +
    `<radialGradient id="vignette" cx="50%" cy="50%" r="75%"><stop offset=".55" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".65"/></radialGradient>`;
  const body =
    `<rect width="${W}" height="${H}" fill="#141117"/>` +
    cells.map((c) => rect(c, `fill="none" stroke="url(#hatch)" stroke-width="44"`)).join("") +
    cells.map((c) => rect(c, `fill="#0c0a0e" stroke="#0c0a0e" stroke-width="12"`)).join("") +
    cells.map((c) => rect(c, `fill="#57505c"`)).join("") +
    cells.map((c) => rect(c, `fill="url(#tiles)"`)).join("") +
    `<g fill="#3c3642">${rubble}</g>` +
    details +
    `<rect width="${W}" height="${H}" fill="url(#vignette)"/>`;
  return svgDoc(defs, body);
}

function halcyonRing() {
  const rng = mulberry32(2112);
  const C: XY = [800, 500];
  const R = 360;
  let grid = "";
  for (let x = 0; x <= W; x += 20) grid += `<path d="M${x} 0V${H}" stroke-opacity="${x % 100 === 0 ? 0.22 : 0.09}"/>`;
  for (let y = 0; y <= H; y += 20) grid += `<path d="M0 ${y}H${W}" stroke-opacity="${y % 100 === 0 ? 0.22 : 0.09}"/>`;
  const spokes = Array.from({ length: 6 }, (_, i) => {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
    const mx = C[0] + Math.cos(a) * (R * 0.6),
      my = C[1] + Math.sin(a) * (R * 0.6);
    return rotRect(mx, my, R * 0.9, 34, a, `fill="#134b7a" stroke="#8fd1ff" stroke-width="2"`);
  }).join("");
  const dividers = Array.from({ length: 12 }, (_, i) => {
    const a = (i / 12) * Math.PI * 2;
    return `<path d="M${f1(C[0] + Math.cos(a) * (R - 30))} ${f1(C[1] + Math.sin(a) * (R - 30))}L${f1(C[0] + Math.cos(a) * (R + 30))} ${f1(C[1] + Math.sin(a) * (R + 30))}"/>`;
  }).join("");
  const labels = Array.from({ length: 12 }, (_, i) => {
    const a = ((i + 0.5) / 12) * Math.PI * 2;
    return `<text x="${f1(C[0] + Math.cos(a) * R)}" y="${f1(C[1] + Math.sin(a) * R + 5)}" text-anchor="middle">${String.fromCharCode(65 + Math.floor(i / 4))}${(i % 4) + 1}</text>`;
  }).join("");
  const arms = [-1, 1]
    .map((side) => {
      const x0 = C[0] + side * (R + 30);
      const x1 = side < 0 ? 40 : W - 40;
      const len = Math.abs(x1 - x0);
      let s = `<rect x="${f1(Math.min(x0, x1))}" y="${C[1] - 16}" width="${f1(len)}" height="32" fill="#134b7a" stroke="#8fd1ff" stroke-width="2"/>`;
      for (let k = 1; k <= 3; k++) {
        const px = x0 + side * ((len * k) / 4);
        const up = k % 2 === 0 ? -1 : 1;
        s += `<rect x="${f1(px - 10)}" y="${f1(up < 0 ? C[1] - 60 : C[1] + 16)}" width="20" height="44" fill="#0f3d66" stroke="#8fd1ff" stroke-width="1.5"/>`;
        const sy = up < 0 ? C[1] - 118 : C[1] + 60;
        s += `<path d="M${f1(px)} ${f1(sy + (up < 0 ? 0 : 58))}l${f1(-22)} ${f1(up < 0 ? 38 : -38)}h44z" fill="#1c5d93" stroke="#bfe6ff" stroke-width="1.5"/>`;
      }
      return s;
    })
    .join("");
  const stars = Array.from({ length: 120 }, () => `<circle cx="${f1(rng() * W)}" cy="${f1(rng() * H)}" r="${f1(0.5 + rng())}"/>`).join("");
  const defs = `<radialGradient id="core"><stop offset="0" stop-color="#bff4ff"/><stop offset=".4" stop-color="#4de1ff" stop-opacity=".8"/><stop offset="1" stop-color="#4de1ff" stop-opacity="0"/></radialGradient>`;
  const body =
    `<rect width="${W}" height="${H}" fill="#0b2a4a"/>` +
    `<g fill="#8fd1ff" fill-opacity=".35">${stars}</g>` +
    `<g stroke="#3f7ab0" fill="none">${grid}</g>` +
    arms +
    spokes +
    `<circle cx="${C[0]}" cy="${C[1]}" r="${R}" fill="none" stroke="#8fd1ff" stroke-width="64"/><circle cx="${C[0]}" cy="${C[1]}" r="${R}" fill="none" stroke="#134b7a" stroke-width="60"/>` +
    `<g stroke="#8fd1ff" stroke-width="1.5">${dividers}</g>` +
    `<circle cx="${C[0]}" cy="${C[1]}" r="${R - 30}" fill="none" stroke="#bfe6ff" stroke-width="1" stroke-dasharray="3 5"/>` +
    `<circle cx="${C[0]}" cy="${C[1]}" r="120" fill="#0f3d66" stroke="#8fd1ff" stroke-width="3"/><circle cx="${C[0]}" cy="${C[1]}" r="86" fill="none" stroke="#8fd1ff" stroke-width="1.5"/><circle cx="${C[0]}" cy="${C[1]}" r="60" fill="url(#core)"/>` +
    `<g font-family="ui-monospace, Menlo, monospace" font-size="15" fill="#bfe6ff">${labels}</g>` +
    `<g stroke="#8fd1ff" stroke-opacity=".7" fill="none"><path d="M${C[0] - R} ${H - 50}H${C[0] + R}M${C[0] - R} ${H - 58}v16M${C[0] + R} ${H - 58}v16"/></g>`;
  return svgDoc(defs, body);
}

function blankParchment() {
  const defs =
    `<radialGradient id="p" cx="50%" cy="45%" r="75%"><stop offset="0" stop-color="#efe3c4"/><stop offset="1" stop-color="#cdb88c"/></radialGradient>` +
    grainFilter("grain", 0.3, 0.2, 0.1, 0.3);
  return svgDoc(defs, `<rect width="${W}" height="${H}" fill="url(#p)"/>` + frame("#6b5536") + `<rect width="${W}" height="${H}" filter="url(#grain)"/>`);
}

export const MAP_TEMPLATES: MapTemplate[] = [
  { id: "shattered-isles", name: "Shattered Isles", scale: "world", genres: ["Fantasy"], blurb: "An inked archipelago on warm parchment.", width: W, height: H, build: shatteredIsles },
  { id: "twin-reaches", name: "Twin Reaches", scale: "world", genres: ["Fantasy"], blurb: "Two continents, ranges and river basins.", width: W, height: H, build: twinReaches },
  { id: "drift-sector", name: "Drift Sector", scale: "world", genres: ["Sci-Fi"], blurb: "Star systems linked by jump lanes.", width: W, height: H, build: driftSector },
  { id: "emberwood-vale", name: "Emberwood Vale", scale: "region", genres: ["Fantasy"], blurb: "Forested valley with a lake road.", width: W, height: H, build: emberwoodVale },
  { id: "frostmarch", name: "Frostmarch Fjords", scale: "region", genres: ["Fantasy", "Horror"], blurb: "Icy coast carved by fjords.", width: W, height: H, build: frostmarch },
  { id: "rust-basin", name: "Rust Basin", scale: "region", genres: ["Post-Apocalyptic", "Sci-Fi"], blurb: "Topographic wasteland, craters and ruins.", width: W, height: H, build: rustBasin },
  { id: "walled-hold", name: "Walled Hold", scale: "city", genres: ["Fantasy"], blurb: "Walled river city with keep and fields.", width: W, height: H, build: walledHold },
  { id: "harbor-metro", name: "Harbor Metro", scale: "city", genres: ["Modern"], blurb: "Night-mode street grid on a bay.", width: W, height: H, build: harborMetro },
  { id: "cogwater", name: "Cogwater Canals", scale: "city", genres: ["Steampunk"], blurb: "Canal district of mills and rails.", width: W, height: H, build: cogwater },
  { id: "millbrook", name: "Millbrook Crossing", scale: "town", genres: ["Fantasy", "Modern"], blurb: "Crossroads hamlet by a brook.", width: W, height: H, build: millbrook },
  { id: "sunken-crypts", name: "Sunken Crypts", scale: "town", genres: ["Horror", "Fantasy"], blurb: "Candle-lit dungeon on a grid.", width: W, height: H, build: sunkenCrypts },
  { id: "halcyon-ring", name: "Halcyon Ring Deck", scale: "town", genres: ["Sci-Fi"], blurb: "Blueprint of an orbital ring station.", width: W, height: H, build: halcyonRing },
  { id: "blank-parchment", name: "Blank Parchment", scale: "world", genres: [], blurb: "An empty sheet to draw on.", width: W, height: H, build: blankParchment },
];

const cache = new Map<string, string>();
export function templateSvg(t: MapTemplate) {
  let svg = cache.get(t.id);
  if (!svg) {
    svg = t.build();
    cache.set(t.id, svg);
  }
  return svg;
}

export const svgDataUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
