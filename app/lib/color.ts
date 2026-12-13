// Colour maths shared by the colour/icon pickers, the theme contrast guards and scripts/contrast-audit.ts.
// Isomorphic, dependency-free. WCAG 2.x relative luminance + contrast ratio.

export type RGBA = { r: number; g: number; b: number; a: number };

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

const NAMED: Record<string, string> = { white: "#ffffff", black: "#000000", transparent: "#00000000" };

/** Parses #rgb, #rgba, #rrggbb, #rrggbbaa, rgb() and rgba() (comma or space syntax). */
export function parseColor(input: string | null | undefined): RGBA | null {
  if (!input) return null;
  const c = (NAMED[input.trim().toLowerCase()] ?? input).trim().toLowerCase();
  const hex = /^#([0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/.exec(c);
  if (hex) {
    let h = hex[1];
    if (h.length <= 4) h = [...h].map((x) => x + x).join("");
    return {
      r: parseInt(h.slice(0, 2), 16),
      g: parseInt(h.slice(2, 4), 16),
      b: parseInt(h.slice(4, 6), 16),
      a: h.length === 8 ? parseInt(h.slice(6, 8), 16) / 255 : 1,
    };
  }
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)$/.exec(c);
  if (m) {
    const a = m[4] === undefined ? 1 : m[4].endsWith("%") ? parseFloat(m[4]) / 100 : Number(m[4]);
    return { r: Number(m[1]), g: Number(m[2]), b: Number(m[3]), a: clamp(a, 0, 1) };
  }
  return null;
}

export const isHex = (c: string | null | undefined) => !!c && /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.test(c.trim());

export function toHex({ r, g, b }: Pick<RGBA, "r" | "g" | "b">) {
  return `#${[r, g, b].map((v) => Math.round(clamp(v, 0, 255)).toString(16).padStart(2, "0")).join("")}`;
}

/** Normalises any parseable colour to #rrggbb (alpha dropped); falls back when unparseable. */
export function normalizeHex(c: string | null | undefined, fallback = "#ffffff") {
  const p = parseColor(c);
  return p ? toHex(p) : fallback;
}

export const rgbaString = ({ r, g, b, a }: RGBA) => `rgba(${Math.round(r)}, ${Math.round(g)}, ${Math.round(b)}, ${Number(a.toFixed(3))})`;

/** Alpha-composites `fg` over `bg` (source-over). */
export function over(fg: RGBA, bg: RGBA): RGBA {
  const a = fg.a + bg.a * (1 - fg.a);
  if (a === 0) return { r: 0, g: 0, b: 0, a: 0 };
  const ch = (f: number, b: number) => (f * fg.a + b * bg.a * (1 - fg.a)) / a;
  return { r: ch(fg.r, bg.r), g: ch(fg.g, bg.g), b: ch(fg.b, bg.b), a };
}

const lin = (v: number) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

/** WCAG relative luminance (0–1). Alpha is ignored — composite first. */
export const luminance = ({ r, g, b }: Pick<RGBA, "r" | "g" | "b">) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);

/** WCAG contrast ratio of `fg` on `bg` (translucent fg is composited over bg first). */
export function contrast(fg: RGBA, bg: RGBA) {
  const base = bg.a < 1 ? over(bg, { r: 0, g: 0, b: 0, a: 1 }) : bg;
  const top = fg.a < 1 ? over(fg, base) : fg;
  const [l1, l2] = [luminance(top), luminance(base)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

export function contrastOf(fg: string, bg: string) {
  const f = parseColor(fg);
  const b = parseColor(bg);
  return f && b ? contrast(f, b) : 0;
}

// ─── Colour spaces ──────────────────────────────────────────────────────────

export function rgbToHsl({ r, g, b }: Pick<RGBA, "r" | "g" | "b">) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const min = Math.min(R, G, B);
  const l = (max + min) / 2;
  const d = max - min;
  if (!d) return { h: 0, s: 0, l: l * 100 };
  const s = d / (1 - Math.abs(2 * l - 1));
  let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h *= 60;
  return { h: h < 0 ? h + 360 : h, s: s * 100, l: l * 100 };
}

export function hslToRgb(h: number, s: number, l: number): RGBA {
  const sat = clamp(s, 0, 100) / 100;
  const lig = clamp(l, 0, 100) / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return { r: f(0) * 255, g: f(8) * 255, b: f(4) * 255, a: 1 };
}

export function rgbToHsv({ r, g, b }: Pick<RGBA, "r" | "g" | "b">) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const d = max - Math.min(R, G, B);
  let h = 0;
  if (d) {
    h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return { h, s: max ? (d / max) * 100 : 0, v: max * 100 };
}

export function hsvToRgb(h: number, s: number, v: number): RGBA {
  const S = clamp(s, 0, 100) / 100;
  const V = clamp(v, 0, 100) / 100;
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return V - V * S * Math.max(0, Math.min(k, 4 - k, 1));
  };
  return { r: f(5) * 255, g: f(3) * 255, b: f(1) * 255, a: 1 };
}

// OKLab (for CSS `color-mix(in oklab, …)` fidelity in the audit)
function toOklab({ r, g, b }: RGBA) {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
  const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
  const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, A, B]: number[]) {
  const l = (L + 0.3963377774 * A + 0.2158037573 * B) ** 3;
  const m = (L - 0.1055613458 * A - 0.0638541728 * B) ** 3;
  const s = (L - 0.0894841775 * A - 1.291485548 * B) ** 3;
  const enc = (x: number) => 255 * (x <= 0.0031308 ? 12.92 * x : 1.055 * Math.abs(x) ** (1 / 2.4) - 0.055);
  return {
    r: clamp(enc(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s), 0, 255),
    g: clamp(enc(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s), 0, 255),
    b: clamp(enc(-0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s), 0, 255),
  };
}

/** `color-mix(in oklab, a p, b)` with p = weight of `a` (0–1), incl. premultiplied alpha. */
export function mixOklab(a: RGBA, b: RGBA, p: number): RGBA {
  const alpha = a.a * p + b.a * (1 - p);
  if (!alpha) return { r: 0, g: 0, b: 0, a: 0 };
  const la = toOklab(a).map((v) => v * a.a);
  const lb = toOklab(b).map((v) => v * b.a);
  const mixed = la.map((v, i) => (v * p + lb[i] * (1 - p)) / alpha);
  return { ...fromOklab(mixed), a: alpha };
}

// ─── Contrast repair ────────────────────────────────────────────────────────

/**
 * Moves `fg`'s HSL lightness (keeping hue and saturation) the shortest distance that reaches `target`
 * contrast against the opaque `bg`. Falls back to black/white when the hue can't get there.
 */
export function ensureContrast(fg: RGBA, bg: RGBA, target = 4.5): RGBA {
  const base = { ...fg, a: 1 };
  if (contrast(base, bg) >= target) return base;
  const { h, s, l } = rgbToHsl(base);
  const tryDir = (dir: 1 | -1) => {
    const end = dir > 0 ? 100 : 0;
    if (contrast(hslToRgb(h, s, end), bg) < target) return null;
    let lo = l;
    let hi = end;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (contrast(hslToRgb(h, s, mid), bg) >= target) hi = mid;
      else lo = mid;
    }
    return hi;
  };
  const up = tryDir(1);
  const down = tryDir(-1);
  const pick = up == null ? down : down == null ? up : Math.abs(up - l) <= Math.abs(down - l) ? up : down;
  if (pick == null) return luminance(bg) > 0.18 ? { r: 0, g: 0, b: 0, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
  const out = hslToRgb(h, s, pick);
  return { r: Math.round(out.r), g: Math.round(out.g), b: Math.round(out.b), a: 1 };
}

/** Black or white, whichever reads better on `bg`. */
export function readableOn(bg: string) {
  const p = parseColor(bg);
  if (!p) return "#0b0b10";
  return contrast({ r: 11, g: 11, b: 16, a: 1 }, p) >= contrast({ r: 255, g: 255, b: 255, a: 1 }, p) ? "#0b0b10" : "#ffffff";
}
