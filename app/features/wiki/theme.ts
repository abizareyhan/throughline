// Wiki theming: colour presets, fonts, CSS variables. Isomorphic (no server imports).
import type { WikiSettings } from "~/lib/types";
import { contrast, ensureContrast, mixOklab, parseColor, toHex } from "../../lib/color";

/** Visibility incl. Throughline extras stored in `worlds.wiki.visibility` (see NOTES/wiki.md). */
export type WikiVisibilityExt = "private" | "unlisted" | "public" | "password" | "invite";

/** Extra keys persisted in `worlds.wiki` jsonb beyond the core `WikiSettings` type. */
export type WikiSettingsExt = Omit<WikiSettings, "visibility"> & {
  visibility: WikiVisibilityExt;
  footer?: string;
  shareImageUrl?: string;
  path?: string;
  colorPreset?: string;
  foldAll?: boolean;
};

export const VISIBILITY_OPTIONS: Array<{ id: WikiVisibilityExt; label: string; icon: string; hint: string }> = [
  { id: "private", label: "Private", icon: "lock", hint: "Not published — only collaborators can preview it here." },
  { id: "unlisted", label: "Unlisted", icon: "link", hint: "Anyone with the link can read it." },
  { id: "public", label: "Public", icon: "globe", hint: "Anyone can read it and it may be listed by search engines." },
  { id: "password", label: "Password protected", icon: "key-round", hint: "Readers enter a password first." },
  { id: "invite", label: "Invite only", icon: "users", hint: "Only members of this world can read it." },
];

export interface ColorPreset {
  id: string;
  name: string;
  background: string;
  text: string;
  accent: string;
  /** light presets get dark text chrome */
  light: boolean;
}

export const COLOR_PRESETS: ColorPreset[] = [
  { id: "default", name: "Default", background: "#101014", text: "#ece9f3", accent: "#c4b5fd", light: false },
  { id: "parchment", name: "Parchment", background: "#f1e6cf", text: "#2f2418", accent: "#8b5e34", light: true },
  { id: "midnight", name: "Midnight", background: "#0b1224", text: "#dde6f7", accent: "#7dd3fc", light: false },
  { id: "verdant", name: "Verdant", background: "#0f1c15", text: "#e2efe6", accent: "#86efac", light: false },
  { id: "paper", name: "Paper", background: "#fbfaf7", text: "#1f1f1f", accent: "#2563eb", light: true },
  { id: "sepia", name: "Sepia", background: "#e9dcc4", text: "#3b2c1c", accent: "#9a3412", light: true },
  // "Show more"
  { id: "ember", name: "Ember", background: "#1a0e0b", text: "#f5e3d8", accent: "#fb923c", light: false },
  { id: "ocean", name: "Ocean", background: "#08202a", text: "#d9f1f7", accent: "#22d3ee", light: false },
  { id: "rosewood", name: "Rosewood", background: "#1c0f14", text: "#f3dfe6", accent: "#f472b6", light: false },
  { id: "slate", name: "Slate", background: "#1b1f27", text: "#e5e9f0", accent: "#94a3b8", light: false },
  { id: "moss", name: "Moss", background: "#e6ead9", text: "#26301c", accent: "#47730e", light: true },
  { id: "ink", name: "Ink", background: "#ffffff", text: "#0a0a0a", accent: "#111111", light: true },
  { id: "dusk", name: "Dusk", background: "#1d1530", text: "#ece4fb", accent: "#fbbf24", light: false },
  { id: "frost", name: "Frost", background: "#eef4f8", text: "#1c2a36", accent: "#0369a1", light: true },
  { id: "sandstone", name: "Sandstone", background: "#efe0c8", text: "#3d2a17", accent: "#a14a08", light: true },
  { id: "plum", name: "Plum", background: "#221126", text: "#f1e1f4", accent: "#e879f9", light: false },
  { id: "obsidian", name: "Obsidian", background: "#050505", text: "#e8e8e8", accent: "#ef4444", light: false },
  { id: "blossom", name: "Blossom", background: "#fbeef1", text: "#3a1d27", accent: "#be185d", light: true },
  { id: "arcane", name: "Arcane", background: "#0d0a1f", text: "#e0dcff", accent: "#a78bfa", light: false },
  { id: "tundra", name: "Tundra", background: "#dfe5e8", text: "#1e2a30", accent: "#0e7169", light: true },
  { id: "desert", name: "Desert Night", background: "#1f1810", text: "#f2e6d0", accent: "#eab308", light: false },
  { id: "vellum", name: "Vellum", background: "#f6f0e1", text: "#2a2520", accent: "#7c2d12", light: true },
  { id: "abyss", name: "Abyss", background: "#020c14", text: "#cfe8f5", accent: "#38bdf8", light: false },
];

export const PRIMARY_PRESET_COUNT = 6;

export const WIKI_FONTS = [
  "Default",
  "Libre Baskerville",
  "Playfair Display",
  "Cinzel",
  "Cormorant Garamond",
  "EB Garamond",
  "Lora",
  "Merriweather",
  "Fraunces",
  "Crimson Pro",
  "Spectral",
  "Alegreya",
  "IM Fell English",
  "Uncial Antiqua",
  "MedievalSharp",
  "Pirata One",
  "Almendra",
  "Marcellus",
  "Philosopher",
  "Josefin Sans",
  "Inter",
  "Space Grotesk",
  "Lexend",
  "Work Sans",
  "Space Mono",
  "IBM Plex Mono",
  "Special Elite",
] as const;

export const PRIMARY_FONT_COUNT = 4;

const SERIF = /(baskerville|playfair|cinzel|garamond|lora|merriweather|fraunces|crimson|spectral|alegreya|fell|uncial|medieval|pirata|almendra|marcellus|special elite)/i;

export function wikiFontStack(name: string | undefined, fallback: "heading" | "body") {
  if (!name || name === "Default") {
    return fallback === "heading" ? `"Fraunces", Georgia, serif` : `"Space Grotesk", ui-sans-serif, system-ui, sans-serif`;
  }
  const mono = /mono/i.test(name);
  return `"${name}", ${mono ? "ui-monospace, monospace" : SERIF.test(name) ? "Georgia, serif" : "ui-sans-serif, system-ui, sans-serif"}`;
}

export function wikiFontsHref(fonts: Array<string | undefined>) {
  const unique = [...new Set(fonts.filter((f): f is string => !!f && f !== "Default"))];
  if (!unique.length) return null;
  const families = unique.map((f) => `family=${f.replace(/ /g, "+")}:ital,wght@0,400;0,700;1,400`);
  return `https://fonts.googleapis.com/css2?${families.join("&")}&display=swap`;
}

const HEX = /^#[0-9a-f]{3,8}$/i;
export const safeColor = (c: string | undefined, fallback: string) => (c && HEX.test(c) ? c : fallback);

function luminance(hex: string) {
  const h = hex.replace("#", "");
  const full = h.length === 3 ? h.split("").map((x) => x + x).join("") : h.slice(0, 6);
  const n = parseInt(full, 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function resolveColors(settings: Pick<WikiSettingsExt, "colors" | "layout">) {
  const traditional = settings.layout === "traditional";
  const base = traditional && !settings.colors?.background ? COLOR_PRESETS[1] : COLOR_PRESETS[0];
  const background = safeColor(settings.colors?.background, base.background);
  const text = safeColor(settings.colors?.text, base.text);
  const accent = safeColor(settings.colors?.accent, base.accent);
  const light = luminance(background) > 0.35;
  return { background, text, accent, light };
}

/** Share (%) of the text colour in each derived token, the rest being the background (oklab mix).
 *  Tuned with scripts/contrast-audit.ts: muted text ≥ 4.5:1 on the page for every preset. */
export const WIKI_MIX = { light: { muted: 72, surface: 5, surface2: 10, border: 16 }, dark: { muted: 62, surface: 7, surface2: 13, border: 14 } };

/** CSS custom properties for a themed wiki surface. */
export function wikiThemeVars(settings: WikiSettingsExt): React.CSSProperties {
  const { background, text, accent, light } = resolveColors(settings);
  const mix = light ? WIKI_MIX.light : WIKI_MIX.dark;
  return {
    "--wk-bg": background,
    "--wk-text": text,
    "--wk-accent": accent,
    "--wk-muted": `color-mix(in oklab, ${text} ${mix.muted}%, ${background})`,
    "--wk-surface": `color-mix(in oklab, ${text} ${mix.surface}%, ${background})`,
    "--wk-surface-2": `color-mix(in oklab, ${text} ${mix.surface2}%, ${background})`,
    "--wk-border": `color-mix(in oklab, ${text} ${mix.border}%, ${background})`,
    "--wk-font-heading": wikiFontStack(settings.headerFont, "heading"),
    "--wk-font-body": wikiFontStack(settings.bodyFont, "body"),
    colorScheme: light ? "light" : "dark",
  } as React.CSSProperties;
}

/** WCAG ratios of the wiki's text, secondary text and accent on its page background. */
export function wikiContrast({ background, text, accent, light }: { background: string; text: string; accent: string; light: boolean }) {
  const bg = parseColor(background);
  const fg = parseColor(text);
  const ac = parseColor(accent);
  if (!bg || !fg || !ac) return [];
  const muted = mixOklab(fg, bg, (light ? WIKI_MIX.light : WIKI_MIX.dark).muted / 100);
  return [
    { key: "text", label: "Text", ratio: contrast(fg, bg), min: 4.5 },
    { key: "muted", label: "Secondary text", ratio: contrast(muted, bg), min: 3 },
    { key: "accent", label: "Accent & links", ratio: contrast(ac, bg), min: 3 },
  ].map((r) => ({ ...r, ok: r.ratio >= r.min }));
}

/** Keeps the background and hues; moves text to ≥ 7:1 and the accent to ≥ 4.5:1. */
export function fixWikiColors({ background, text, accent }: { background: string; text: string; accent: string }) {
  const bg = parseColor(background);
  if (!bg) return { background, text, accent };
  const fix = (c: string, target: number) => {
    const p = parseColor(c);
    return p ? toHex(ensureContrast(p, bg, target)) : c;
  };
  return { background, text: fix(text, 7), accent: fix(accent, 4.5) };
}

export function presetFor(settings: WikiSettingsExt): string {
  if (settings.colorPreset) return settings.colorPreset;
  const c = settings.colors;
  if (!c?.background) return settings.layout === "traditional" ? "parchment" : "default";
  return COLOR_PRESETS.find((p) => p.background === c.background && p.text === c.text && p.accent === c.accent)?.id ?? "custom";
}
