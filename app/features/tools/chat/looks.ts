// Colour presets per chat skin, inspired by the look of popular messaging and social apps (original
// names and values). A skin's look = preset + light/dark + optional overrides (accent, bubbles, wallpaper).
import type { CSSProperties } from "react";
import type { ChatLook, ChatMode, ChatSettings, ChatSkin, FeedLayout } from "./types";

export interface Palette {
  mode: ChatMode;
  bg: string;
  panel: string;
  panel2: string;
  text: string;
  muted: string;
  line: string;
  accent: string;
  like: string;
  /** Messenger bubbles (mine may be a gradient). */
  mine: string;
  mineText: string;
  other: string;
  otherText: string;
  /** Server sidebar + server rail. */
  sidebar: string;
  sidebarText: string;
  rail: string;
  /** CSS background of the message area. */
  wall: string;
}

type Colors = Omit<Palette, "mode" | "wall">;

export interface LookPreset {
  id: string;
  name: string;
  hint: string;
  mode: ChatMode;
  wallpaper?: string;
  /** Feed: the layout that suits this look. */
  layout?: FeedLayout;
  light: Partial<Colors>;
  dark: Partial<Colors>;
}

const BASE: Record<ChatMode, Colors> = {
  dark: {
    bg: "#0e1116",
    panel: "#161a22",
    panel2: "#1f2430",
    text: "#e7e9ef",
    muted: "#8a90a0",
    line: "rgba(255,255,255,.08)",
    accent: "#4f7cff",
    like: "#ff3b5c",
    mine: "#4f7cff",
    mineText: "#ffffff",
    other: "#232836",
    otherText: "#e7e9ef",
    sidebar: "#12151c",
    sidebarText: "#aab0bf",
    rail: "#0b0d12",
  },
  light: {
    bg: "#f3f4f7",
    panel: "#ffffff",
    panel2: "#eef0f4",
    text: "#15171c",
    muted: "#687082",
    line: "rgba(0,0,0,.09)",
    accent: "#3b64f5",
    like: "#ff3b5c",
    mine: "#3b64f5",
    mineText: "#ffffff",
    other: "#ffffff",
    otherText: "#15171c",
    sidebar: "#eef0f4",
    sidebarText: "#4b5263",
    rail: "#e3e6ec",
  },
};

export const LOOK_PRESETS: Record<ChatSkin, LookPreset[]> = {
  messenger: [
    {
      id: "leaf",
      name: "Leaf",
      hint: "Green bubbles on a doodle wallpaper",
      mode: "dark",
      wallpaper: "doodle",
      dark: { bg: "#0b141a", panel: "#1f2c34", panel2: "#233138", text: "#e9edef", muted: "#8696a0", line: "rgba(255,255,255,.07)", accent: "#00a884", mine: "#005c4b", mineText: "#e9edef", other: "#202c33", otherText: "#e9edef" },
      light: { bg: "#efeae2", panel: "#f0f2f5", panel2: "#ffffff", text: "#111b21", muted: "#667781", line: "rgba(0,0,0,.08)", accent: "#008069", mine: "#d9fdd3", mineText: "#111b21", other: "#ffffff", otherText: "#111b21" },
    },
    {
      id: "bubble",
      name: "Bubble",
      hint: "Blue and grey, clean and bright",
      mode: "light",
      wallpaper: "plain",
      light: { bg: "#ffffff", panel: "#f6f6f6", panel2: "#efeff4", text: "#000000", muted: "#8e8e93", line: "rgba(0,0,0,.08)", accent: "#0a84ff", mine: "#0a84ff", mineText: "#ffffff", other: "#e9e9eb", otherText: "#000000" },
      dark: { bg: "#000000", panel: "#121212", panel2: "#1c1c1e", text: "#ffffff", muted: "#8e8e93", line: "rgba(255,255,255,.1)", accent: "#0a84ff", mine: "#0a84ff", mineText: "#ffffff", other: "#26252a", otherText: "#ffffff" },
    },
    {
      id: "aurora",
      name: "Aurora",
      hint: "Gradient bubbles",
      mode: "light",
      wallpaper: "plain",
      light: { bg: "#ffffff", panel: "#ffffff", panel2: "#f0f0f0", text: "#050505", muted: "#65676b", accent: "#a033ff", mine: "linear-gradient(135deg,#9b30ff 0%,#ff4f8b 55%,#ff8b3d 100%)", mineText: "#ffffff", other: "#f0f0f0", otherText: "#050505" },
      dark: { bg: "#000000", panel: "#0f0f0f", panel2: "#242526", text: "#e4e6eb", muted: "#b0b3b8", accent: "#b760ff", mine: "linear-gradient(135deg,#9b30ff 0%,#ff4f8b 55%,#ff8b3d 100%)", mineText: "#ffffff", other: "#303030", otherText: "#e4e6eb" },
    },
    {
      id: "sky",
      name: "Sky",
      hint: "Soft wallpaper, blue accents",
      mode: "light",
      wallpaper: "doodle",
      light: { bg: "#c9dcb2", panel: "#ffffff", panel2: "#f1f1f1", text: "#000000", muted: "#707579", accent: "#3390ec", mine: "#e3fee0", mineText: "#000000", other: "#ffffff", otherText: "#000000" },
      dark: { bg: "#0e1621", panel: "#17212b", panel2: "#242f3d", text: "#f5f5f5", muted: "#708499", accent: "#5eb5f7", mine: "#2b5278", mineText: "#ffffff", other: "#182533", otherText: "#f5f5f5" },
    },
    {
      id: "ink",
      name: "Ink",
      hint: "Violet night, Throughline style",
      mode: "dark",
      wallpaper: "dots",
      dark: { bg: "#12101a", panel: "#1b1826", panel2: "#262236", text: "#ece9f7", muted: "#958fab", accent: "#a78bfa", mine: "#6d28d9", mineText: "#ffffff", other: "#262236", otherText: "#ece9f7" },
      light: { bg: "#f5f3ff", panel: "#ffffff", panel2: "#ede9fe", text: "#1e1b2e", muted: "#6b6485", accent: "#7c3aed", mine: "#7c3aed", mineText: "#ffffff", other: "#ffffff", otherText: "#1e1b2e" },
    },
  ],
  server: [
    {
      id: "midnight",
      name: "Midnight",
      hint: "Grey panels, periwinkle accent",
      mode: "dark",
      dark: { bg: "#313338", panel: "#2b2d31", panel2: "#383a40", text: "#dbdee1", muted: "#949ba4", line: "rgba(255,255,255,.06)", accent: "#5865f2", sidebar: "#2b2d31", sidebarText: "#949ba4", rail: "#1e1f22", other: "#2b2d31" },
      light: { bg: "#ffffff", panel: "#f2f3f5", panel2: "#ebedef", text: "#313338", muted: "#5c5e66", line: "rgba(0,0,0,.08)", accent: "#5865f2", sidebar: "#f2f3f5", sidebarText: "#5c5e66", rail: "#e3e5e8", other: "#f2f3f5" },
    },
    {
      id: "plum",
      name: "Plum",
      hint: "Workspace chat with a plum sidebar",
      mode: "light",
      light: { bg: "#ffffff", panel: "#f8f8f8", panel2: "#f1f1f1", text: "#1d1c1d", muted: "#616061", line: "rgba(0,0,0,.1)", accent: "#1264a3", sidebar: "#3f0e40", sidebarText: "#cfc3cf", rail: "#350d36", other: "#f8f8f8" },
      dark: { bg: "#1a1d21", panel: "#222529", panel2: "#2c2f33", text: "#d1d2d3", muted: "#ababad", line: "rgba(255,255,255,.1)", accent: "#1d9bd1", sidebar: "#19171d", sidebarText: "#b9babd", rail: "#121016", other: "#222529" },
    },
    {
      id: "grove",
      name: "Grove",
      hint: "Deep green, mint accent",
      mode: "dark",
      dark: { bg: "#141a17", panel: "#1a221e", panel2: "#223029", text: "#e3ece6", muted: "#8aa196", accent: "#34d399", sidebar: "#101512", sidebarText: "#8aa196", rail: "#0b0f0d", other: "#1a221e" },
      light: { bg: "#fbfdfb", panel: "#f0f5f2", panel2: "#e5ede8", text: "#14231b", muted: "#56705f", accent: "#059669", sidebar: "#e8f0eb", sidebarText: "#3f5a49", rail: "#dbe7e0", other: "#f0f5f2" },
    },
  ],
  feed: [
    {
      id: "gallery",
      name: "Gallery",
      hint: "Photo-first app: stories, hearts, carousels",
      mode: "light",
      layout: "photo",
      light: { bg: "#ffffff", panel: "#ffffff", panel2: "#efefef", text: "#000000", muted: "#737373", line: "#dbdbdb", accent: "#0095f6", like: "#ff3040" },
      dark: { bg: "#000000", panel: "#000000", panel2: "#262626", text: "#f5f5f5", muted: "#a8a8a8", line: "#262626", accent: "#0095f6", like: "#ff3040" },
    },
    {
      id: "pulse",
      name: "Pulse",
      hint: "Short posts, reposts and view counts",
      mode: "dark",
      layout: "timeline",
      dark: { bg: "#000000", panel: "#000000", panel2: "#16181c", text: "#e7e9ea", muted: "#71767b", line: "#2f3336", accent: "#1d9bf0", like: "#f91880" },
      light: { bg: "#ffffff", panel: "#ffffff", panel2: "#f7f9f9", text: "#0f1419", muted: "#536471", line: "#eff3f4", accent: "#1d9bf0", like: "#f91880" },
    },
    {
      id: "reel",
      name: "Reel",
      hint: "Full-screen vertical clips",
      mode: "dark",
      layout: "video",
      dark: { bg: "#000000", panel: "#121212", panel2: "#1f1f1f", text: "#ffffff", muted: "#a1a1a1", line: "rgba(255,255,255,.12)", accent: "#fe2c55", like: "#fe2c55" },
      light: { bg: "#ffffff", panel: "#ffffff", panel2: "#f1f1f2", text: "#161823", muted: "#8a8b91", line: "rgba(22,24,35,.12)", accent: "#fe2c55", like: "#fe2c55" },
    },
    {
      id: "commons",
      name: "Commons",
      hint: "Friends-and-family cards on grey",
      mode: "light",
      layout: "photo",
      light: { bg: "#f0f2f5", panel: "#ffffff", panel2: "#e4e6eb", text: "#050505", muted: "#65676b", line: "#ced0d4", accent: "#1877f2", like: "#1877f2" },
      dark: { bg: "#18191a", panel: "#242526", panel2: "#3a3b3c", text: "#e4e6eb", muted: "#b0b3b8", line: "#3e4042", accent: "#2d88ff", like: "#2d88ff" },
    },
  ],
};

export const WALLPAPERS: Array<{ id: string; label: string }> = [
  { id: "plain", label: "Plain" },
  { id: "dots", label: "Dots" },
  { id: "doodle", label: "Doodles" },
  { id: "gradient", label: "Glow" },
];

/** v1 accent default — a stored value equal to it means "not customised". */
const V1_ACCENT = "#4f7cff";

/** The effective look of a skin (falls back to the v1 global theme/accent). */
export function lookOf(settings: ChatSettings, skin: ChatSkin = settings.skin): ChatLook {
  const own = settings.looks?.[skin];
  if (own) return own;
  const accent = settings.accent && settings.accent.toLowerCase() !== V1_ACCENT ? settings.accent : undefined;
  return { mode: settings.theme, accent, mine: skin === "messenger" ? accent : undefined };
}

export function presetOf(skin: ChatSkin, id?: string) {
  return LOOK_PRESETS[skin].find((p) => p.id === id) ?? LOOK_PRESETS[skin][0];
}

/** "#rrggbb" → readable text colour on top of it (gradients → white). */
export function readableOn(color: string) {
  const m = /^#([0-9a-f]{6})$/i.exec(color.trim());
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.45 ? "#111111" : "#ffffff";
}

function doodle(stroke: string) {
  const s = `<svg xmlns='http://www.w3.org/2000/svg' width='160' height='160' fill='none' stroke='${stroke}' stroke-width='1.4' stroke-linecap='round' stroke-linejoin='round'><circle cx='22' cy='24' r='7'/><path d='M60 20c4-6 12-6 14 0 2-6 10-6 14 0 3 6-7 14-14 18-7-4-17-12-14-18z'/><path d='M120 18l4 8 9 1-7 6 2 9-8-5-8 5 2-9-7-6 9-1z'/><path d='M14 80c8-8 16 8 24 0s16 8 24 0'/><path d='M98 70a12 12 0 1 0 14 14 9 9 0 1 1-14-14z'/><rect x='128' y='74' width='16' height='12' rx='3'/><path d='M132 74v-4h8v4'/><path d='M30 124l10-12 10 12'/><circle cx='84' cy='126' r='4'/><path d='M110 118h24M122 106v24'/></svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(stroke === "" ? "" : s)}")`;
}

export function wallpaperCss(kind: string | undefined, c: Colors, mode: ChatMode) {
  const k = kind ?? "plain";
  if (/^(https?:|\/|data:image)/.test(k)) return `url("${k.replace(/"/g, "")}") center / cover no-repeat, ${c.bg}`;
  if (/^#[0-9a-f]{3,8}$/i.test(k)) return k;
  const ink = mode === "dark" ? "rgba(255,255,255,.055)" : "rgba(0,0,0,.07)";
  if (k === "dots") return `radial-gradient(${ink} 1.2px, transparent 1.3px) 0 0 / 18px 18px, ${c.bg}`;
  if (k === "doodle") return `${doodle(ink)} 0 0 / 160px 160px, ${c.bg}`;
  if (k === "gradient") return `radial-gradient(120% 70% at 20% 0%, color-mix(in oklab, ${c.accent} 26%, ${c.bg}), ${c.bg} 70%)`;
  return c.bg;
}

/** Full palette of a skin, with the look's overrides applied. */
export function paletteFor(settings: ChatSettings, skin: ChatSkin = settings.skin): Palette {
  const look = lookOf(settings, skin);
  const preset = presetOf(skin, look.preset);
  const mode = look.mode ?? preset.mode;
  const c: Colors = { ...BASE[mode], ...preset[mode] };
  if (look.accent) {
    c.accent = look.accent;
    if (skin === "feed" && preset.id !== "gallery") c.like = look.accent;
  }
  if (look.mine) Object.assign(c, { mine: look.mine, mineText: readableOn(look.mine) });
  if (look.other) Object.assign(c, { other: look.other, otherText: readableOn(look.other) });
  return { ...c, mode, wall: wallpaperCss(look.wallpaper ?? preset.wallpaper, c, mode) };
}

export function paletteVars(p: Palette): CSSProperties {
  return {
    "--ch-bg": p.bg,
    "--ch-panel": p.panel,
    "--ch-panel-2": p.panel2,
    "--ch-text": p.text,
    "--ch-muted": p.muted,
    "--ch-line": p.line,
    "--ch-accent": p.accent,
    "--ch-like": p.like,
    "--ch-mine": p.mine,
    "--ch-mine-text": p.mineText,
    "--ch-other": p.other,
    "--ch-other-text": p.otherText,
    "--ch-sidebar": p.sidebar,
    "--ch-sidebar-text": p.sidebarText,
    "--ch-rail": p.rail,
    "--ch-wall": p.wall,
    color: p.text,
    colorScheme: p.mode,
  } as CSSProperties;
}
