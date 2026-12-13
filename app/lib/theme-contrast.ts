// Contrast analysis for workspace themes: what the panel panels really look like over the backdrop,
// WCAG ratios for the text / secondary text / accent tokens, and a one-click repair. Shared by
// World settings → Theme (the "Fix contrast" guard) and scripts/contrast-audit.ts. Isomorphic.
import { type RGBA, contrast, ensureContrast, hslToRgb, luminance, mixOklab, over, parseColor, rgbToHsl, rgbaString, toHex } from "./color";
import { BACKGROUNDS, DEFAULT_THEME, themeTokens } from "./themes";
import type { ThemeConfig } from "./types";
import type { MessageKey } from "~/i18n/core";

const BLACK: RGBA = { r: 0, g: 0, b: 0, a: 1 };
const WHITE: RGBA = { r: 255, g: 255, b: 255, a: 1 };

/** Minimum ratios: body text 4.5:1; secondary text and accent (icons, links, large labels) 3:1. */
export const CONTRAST_MIN = { text: 4.5, muted: 3, accent: 3 } as const;

/** UI catalog keys for the row labels (translate at render time; `ContrastResult.label` stays English for scripts). */
export const CONTRAST_LABEL_KEY = {
  text: "polish.contrast.text",
  muted: "polish.contrast.muted",
  accent: "polish.contrast.accent",
} as const satisfies Record<"text" | "muted" | "accent", MessageKey>;

/**
 * Representative opaque backdrop colours for a built-in background: the averaged base gradient plus each
 * large glow at full strength (the worst case under a panel). `null` for image backgrounds.
 */
export function backdropSamples(background: string | undefined | null): RGBA[] | null {
  const css = BACKGROUNDS[background || "nightfall"]?.css;
  if (!css) return null;
  const at = css.lastIndexOf("linear-gradient(");
  const stops = [...css.slice(at).matchAll(/#[0-9a-f]{3,8}\b/gi)].map((m) => parseColor(m[0])).filter((c): c is RGBA => !!c);
  const n = stops.length || 1;
  const base = stops.reduce((acc, c) => ({ r: acc.r + c.r / n, g: acc.g + c.g / n, b: acc.b + c.b / n, a: 1 }), { r: 0, g: 0, b: 0, a: 1 });
  const glows = [...css.slice(0, at).matchAll(/radial-gradient\(\s*\d+%[^,]*,\s*(rgba?\([^)]*\))/gi)].map((m) => parseColor(m[1])).filter((c): c is RGBA => !!c);
  return [base, ...glows.map((g) => over(g, base))];
}

/** Image background URL for a theme background value, or null for built-in gradients. */
export function backgroundImageUrl(background: string | undefined | null) {
  if (!background || BACKGROUNDS[background]) return null;
  const m = /^url\((['"]?)(.*)\1\)$/.exec(background.trim());
  return m ? m[2] : background;
}

/** Browser only: a 4×4 grid of average colours of an image (same-origin or CORS-enabled). */
export async function sampleImage(url: string): Promise<RGBA[] | null> {
  try {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.src = url;
    await img.decode();
    const canvas = document.createElement("canvas");
    canvas.width = 4;
    canvas.height = 4;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, 4, 4);
    const d = ctx.getImageData(0, 0, 4, 4).data;
    const out: RGBA[] = [];
    for (let i = 0; i < d.length; i += 4) out.push({ r: d[i], g: d[i + 1], b: d[i + 2], a: 1 });
    return out;
  } catch {
    return null;
  }
}

/** Opaque colours of `.panel` panels and `.panel-raised` menus/dialogs over each backdrop sample. */
export function panelsFor(theme: ThemeConfig, samples: RGBA[]) {
  const t = { ...DEFAULT_THEME, ...theme };
  const light = t.mode === "light";
  const surface = parseColor(themeTokens(t).surface) ?? parseColor(DEFAULT_THEME.surface)!;
  const strong = mixOklab(surface, light ? WHITE : BLACK, light ? 0.9 : 0.8);
  return samples.flatMap((s) => [over(surface, s), over(strong, s)]);
}

export interface ContrastResult {
  key: "text" | "muted" | "accent";
  label: string;
  ratio: number;
  min: number;
  ok: boolean;
}

/** Worst-case ratios of the theme's text, secondary text and accent over its panels. */
export function checkThemeContrast(theme: ThemeConfig, samples: RGBA[]): ContrastResult[] {
  const t = { ...DEFAULT_THEME, ...theme };
  const k = themeTokens(t);
  const panels = panelsFor(t, samples);
  const worst = (fg: string) => {
    const c = parseColor(fg);
    return c ? Math.min(...panels.map((p) => contrast(c, p))) : 0;
  };
  const rows: Array<Omit<ContrastResult, "ok">> = [
    { key: "text", label: "Text", ratio: worst(k.text), min: CONTRAST_MIN.text },
    { key: "muted", label: "Secondary text", ratio: worst(k.muted), min: CONTRAST_MIN.muted },
    { key: "accent", label: "Accent", ratio: worst(k.accent), min: CONTRAST_MIN.accent },
  ];
  return rows.map((r) => ({ ...r, ok: r.ratio >= r.min }));
}

function ensureOnAll(fg: RGBA, panels: RGBA[], target: number) {
  let c = { ...fg, a: 1 };
  for (let i = 0; i < 4; i++) {
    const worst = panels.reduce((w, p) => (contrast(c, p) < contrast(c, w) ? p : w), panels[0]);
    if (contrast(c, worst) >= target) break;
    c = ensureContrast(c, worst, target);
  }
  return c;
}

/**
 * Repairs an unreadable theme with the smallest visible change: panels that match the mode, more panel
 * opacity if the backdrop shows through too much, text nudged to ≥ 7:1 and the accent to ≥ 4.5:1
 * (same hues — only lightness moves).
 */
export function fixThemeContrast(theme: ThemeConfig, samples: RGBA[]): ThemeConfig {
  let t: ThemeConfig = { ...DEFAULT_THEME, ...theme };
  const light = t.mode === "light";
  let s = parseColor(t.surface) ?? parseColor(DEFAULT_THEME.surface)!;
  const lum = luminance(s);
  if (light ? lum < 0.45 : lum > 0.2) {
    const { h } = rgbToHsl(s);
    s = { ...hslToRgb(h, light ? 45 : 36, light ? 96 : 10), a: Math.max(s.a, light ? 0.7 : 0.6) };
  }
  // Prefer moving the text's lightness (7:1, then stronger so secondary text reaches 4.5:1) over making
  // the panel opaque; only raise panel opacity when no text lightness gets there.
  const original = parseColor(t.text) ?? (light ? BLACK : WHITE);
  search: for (let a = s.a; ; a = Math.min(0.95, a + 0.05)) {
    const base = { ...t, surface: rgbaString({ ...s, a: Number(a.toFixed(2)) }) };
    for (const target of [7, 9, 11, 13]) {
      t = { ...base, text: toHex(ensureOnAll(original, panelsFor(base, samples), target)) };
      const [tx, muted] = checkThemeContrast(t, samples);
      if (tx.ratio >= 7 && muted.ratio >= 4.5) break search;
    }
    if (a >= 0.95) break;
  }
  const accent = parseColor(t.accent) ?? parseColor(DEFAULT_THEME.accent)!;
  t = { ...t, accent: toHex(ensureOnAll(accent, panelsFor(t, samples), 4.5)) };
  return t;
}
