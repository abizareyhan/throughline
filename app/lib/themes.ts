import { parseColor, readableOn, rgbaString, toHex } from "./color";
import type { ThemeConfig } from "./types";

/**
 * Backgrounds are flat fields, not scenes — the UI sits on the page rather than floating above a
 * blurred image. Keys are stored in ThemeConfig.background and are frozen (see THEME_PRESETS).
 * Anything starting with "url(" or "/" or "http" is treated as an image.
 */
export const BACKGROUNDS: Record<string, { label: string; css: string }> = {
  nightfall: { label: "Violet", css: `linear-gradient(180deg, #101220 0%, #0b0c16 100%)` },
  ember: { label: "Rust", css: `linear-gradient(180deg, #191110 0%, #120c0b 100%)` },
  verdigris: { label: "Teal", css: `linear-gradient(180deg, #0d1716 0%, #091110 100%)` },
  amethyst: { label: "Orchid", css: `linear-gradient(180deg, #15101c 0%, #0f0b15 100%)` },
  harbor: { label: "Mist", css: `linear-gradient(180deg, #13161a 0%, #0e1114 100%)` },
  solstice: { label: "Amber", css: `linear-gradient(180deg, #17130c 0%, #110e08 100%)` },
  deepwood: { label: "Moss", css: `linear-gradient(180deg, #101510 0%, #0b0f0b 100%)` },
  starfall: { label: "Indigo", css: `linear-gradient(180deg, #101120 0%, #0a0b16 100%)` },
  ashen: { label: "Graphite", css: `linear-gradient(180deg, #121213 0%, #0d0d0e 100%)` },
  parchment: { label: "Paper", css: `linear-gradient(180deg, #faf8f4 0%, #f1ece3 100%)` },
};

export const FONT_OPTIONS = [
  "Inter Tight",
  "Newsreader",
  "JetBrains Mono",
  "Public Sans",
  "Source Serif 4",
  "IBM Plex Sans",
  "IBM Plex Mono",
  "Libre Franklin",
  "Lora",
  "Work Sans",
] as const;

export const DEFAULT_THEME: ThemeConfig = {
  mode: "dark",
  background: "nightfall",
  grain: 0,
  blur: 0,
  headingFont: "Newsreader",
  bodyFont: "Inter Tight",
  accent: "#8b9dff",
  surface: "#171a26",
  text: "#e6e8f0",
  transparency: false,
};

/**
 * Presets are named for their palette, not for a setting — a theme shouldn't imply a genre.
 *
 * NOTE: `id` and `config.background` are persisted (worlds.themeId / worlds.theme) and are therefore
 * frozen at their pre-rename values. Renaming them needs a read-time alias map plus a data migration;
 * only the display names changed here.
 */
export const THEME_PRESETS: Array<{ id: string; name: string; config: ThemeConfig }> = [
  { id: "nightfall", name: "Violet", config: DEFAULT_THEME },
  {
    id: "ember",
    name: "Rust",
    config: { ...DEFAULT_THEME, background: "ember", accent: "#fdba74", surface: "#211714", headingFont: "Public Sans" },
  },
  {
    id: "verdigris",
    name: "Teal",
    config: { ...DEFAULT_THEME, background: "verdigris", accent: "#5eead4", surface: "#10201d" },
  },
  {
    id: "amethyst",
    name: "Orchid",
    config: { ...DEFAULT_THEME, background: "amethyst", accent: "#e9a8ff", surface: "#1d1628", headingFont: "Source Serif 4" },
  },
  {
    id: "harbor",
    name: "Mist",
    config: { ...DEFAULT_THEME, background: "harbor", accent: "#bae6fd", surface: "#1a1e23" },
  },
  {
    id: "solstice",
    name: "Amber",
    config: { ...DEFAULT_THEME, background: "solstice", accent: "#fcd34d", surface: "#211b11", headingFont: "Libre Franklin" },
  },
  {
    id: "deepwood",
    name: "Moss",
    config: { ...DEFAULT_THEME, background: "deepwood", accent: "#bef264", surface: "#161d16", headingFont: "Lora" },
  },
  {
    id: "starfall",
    name: "Indigo",
    config: { ...DEFAULT_THEME, background: "starfall", accent: "#a5b4fc", surface: "#16182a" },
  },
  {
    id: "ashen",
    name: "Graphite",
    config: { ...DEFAULT_THEME, background: "ashen", accent: "#e5e5e5", surface: "#1a1a1c" },
  },
  {
    id: "parchment",
    name: "Paper",
    config: {
      ...DEFAULT_THEME,
      mode: "light",
      background: "parchment",
      accent: "#8b5e34",
      surface: "#ffffff",
      text: "#2b2118",
      headingFont: "Source Serif 4",
      bodyFont: "Public Sans",
    },
  },
];

export function backgroundCss(bg: string | undefined | null) {
  if (!bg) return BACKGROUNDS.nightfall.css;
  if (bg.startsWith("url(")) return `${bg} center / cover no-repeat`;
  if (bg.startsWith("/") || bg.startsWith("http")) return `url("${bg}") center / cover no-repeat`;
  return BACKGROUNDS[bg]?.css ?? BACKGROUNDS.nightfall.css;
}

function fontStack(name: string) {
  const mono = /mono/i.test(name);
  const serif = /(newsreader|source serif|garamond|lora|merriweather|playfair|fraunces)/i.test(name);
  return `"${name}", ${mono ? "ui-monospace, monospace" : serif ? "Georgia, serif" : "ui-sans-serif, system-ui, sans-serif"}`;
}

/** Alpha of --tl-muted / --tl-border / --tl-surface-2, all derived from the text colour. Tuned with
 *  `npx tsx scripts/contrast-audit.ts` (muted ≥ 4.5:1 on panels for every preset). */
export const TOKEN_ALPHA = { light: { muted: 0.72, border: 0.16, surface2: 0.06 }, dark: { muted: 0.64, border: 0.11, surface2: 0.05 } };

/**
 * The derived colour tokens for a theme (shared by themeVars, the contrast guard and the audit script).
 * Surfaces are always opaque: a see-through panel over a busy page (a graph, a map, the backdrop) reads
 * badly, so a theme's `transparency` flag and any alpha in its surface colour are ignored.
 */
export function themeTokens(theme: ThemeConfig | null | undefined) {
  const t = { ...DEFAULT_THEME, ...(theme ?? {}) };
  const light = t.mode === "light";
  const a = light ? TOKEN_ALPHA.light : TOKEN_ALPHA.dark;
  const text = parseColor(t.text) ?? parseColor(light ? "#2b2118" : "#e8e6f0")!;
  const surface = parseColor(t.surface) ?? parseColor(DEFAULT_THEME.surface)!;
  return {
    surface: toHex(surface),
    surface2: rgbaString({ ...text, a: a.surface2 }),
    border: rgbaString({ ...text, a: a.border }),
    text: t.text,
    muted: rgbaString({ ...text, a: a.muted }),
    accent: t.accent,
    onAccent: readableOn(t.accent),
  };
}

/** CSS custom properties applied on the workspace root. */
export function themeVars(theme: ThemeConfig | null | undefined, opts?: { dyslexic?: boolean }) {
  const t = { ...DEFAULT_THEME, ...(theme ?? {}) };
  const light = t.mode === "light";
  const k = themeTokens(t);
  return {
    "--tl-bg": backgroundCss(t.background),
    "--tl-surface": k.surface,
    "--tl-surface-2": k.surface2,
    "--tl-border": k.border,
    "--tl-text": k.text,
    "--tl-muted": k.muted,
    "--tl-accent": k.accent,
    "--tl-on-accent": k.onAccent,
    "--tl-blur": "0px",
    "--tl-grain": "0",
    "--tl-font-heading": opts?.dyslexic ? `"OpenDyslexic", ${fontStack("Lexend")}` : fontStack(t.headingFont),
    "--tl-font-body": opts?.dyslexic ? `"OpenDyslexic", ${fontStack("Lexend")}` : fontStack(t.bodyFont),
    colorScheme: light ? "light" : "dark",
  } as React.CSSProperties;
}

/** Google Fonts without italic styles — requesting ital axes for these fails the whole stylesheet. */
const NO_ITALIC = new Set(["Cinzel", "Lexend", "Space Grotesk"]);

export function googleFontsHref(fonts: string[]) {
  const unique = [...new Set(fonts.filter(Boolean))];
  const families = unique.map((f) =>
    NO_ITALIC.has(f) ? `family=${f.replace(/ /g, "+")}:wght@400;500;600;700` : `family=${f.replace(/ /g, "+")}:ital,wght@0,400;0,500;0,600;0,700;1,400;1,700`,
  );
  return `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`;
}
