// WCAG contrast audit for every themed surface:
//   · workspace THEME_PRESETS (their own mode and flipped to the other mode, as World settings → Theme does)
//   · the sample worlds' themes in the database
//   · public wiki COLOR_PRESETS (derived muted/surface tokens included)
//   · Manuscript writing page + public reader themes
// Body text needs 4.5:1, secondary text / accents / large text 3:1. Worst case over the backdrop's glows.
// Usage: npx tsx scripts/contrast-audit.ts [--no-db]
import postgres from "postgres";
import { COLOR_PRESETS, WIKI_MIX } from "../app/features/wiki/theme";
import { type RGBA, contrast, hslToRgb, mixOklab, parseColor, rgbToHsl, rgbaString } from "../app/lib/color";
import { backdropSamples, checkThemeContrast, fixThemeContrast } from "../app/lib/theme-contrast";
import { DEFAULT_THEME, THEME_PRESETS } from "../app/lib/themes";
import type { ThemeConfig } from "../app/lib/types";

const c = (s: string) => parseColor(s)!;
const fmt = (r: number, min: number) => `${r.toFixed(2).padStart(5)}${r < min ? " ✗" : "  "}`;
let failures = 0;

function flip(t: ThemeConfig): ThemeConfig {
  const mode = t.mode === "light" ? "dark" : "light";
  const s = c(t.surface);
  const { h } = rgbToHsl(s);
  const rgb = hslToRgb(h, mode === "light" ? 45 : 36, mode === "light" ? 96 : 10);
  return { ...t, mode, text: mode === "light" ? "#2b2118" : "#e8e6f0", surface: rgbaString({ ...rgb, a: mode === "light" ? Math.max(s.a, 0.7) : s.a }) };
}

function workspaceRow(name: string, theme: ThemeConfig) {
  const t = { ...DEFAULT_THEME, ...theme };
  const samples = backdropSamples(t.background);
  if (!samples) return console.log(`${name.padEnd(34)} ${t.mode.padEnd(5)}  (image background — checked in the app)`);
  const r = checkThemeContrast(t, samples);
  const bad = r.filter((x) => !x.ok);
  failures += bad.length;
  let line = `${name.padEnd(34)} ${t.mode.padEnd(5)} ${r.map((x) => fmt(x.ratio, x.min)).join("  ")}`;
  if (bad.length) {
    const f = fixThemeContrast(t, samples);
    line += `   fix → text ${f.text} accent ${f.accent} surface ${f.surface}`;
  }
  console.log(line);
}

console.log("\n── Workspace themes (worst case over panels + menus)      text  muted  accent   (min 4.5 / 3 / 3)");
for (const p of THEME_PRESETS) {
  const t = { ...DEFAULT_THEME, ...p.config };
  workspaceRow(`${p.name}`, t);
  // World settings → Theme's Dark/Light toggle re-derives text + surface and repairs the accent the same way.
  const flipped = flip(t);
  const samples = backdropSamples(flipped.background);
  workspaceRow(`${p.name} → ${flipped.mode}`, samples ? { ...flipped, accent: fixThemeContrast(flipped, samples).accent } : flipped);
}

if (!process.argv.includes("--no-db")) {
  const sql = postgres(process.env.DATABASE_URL ?? "postgres://throughline:throughline@localhost:5433/throughline", { max: 1, onnotice: () => {} });
  try {
    const rows = await sql<Array<{ name: string; theme: ThemeConfig | null }>>`select name, theme from worlds where theme is not null order by name`;
    console.log("\n── Worlds in the database");
    for (const r of rows) if (r.theme) workspaceRow(r.name, r.theme);
  } catch (e) {
    console.log(`\n(database skipped: ${(e as Error).message})`);
  } finally {
    await sql.end();
  }
}

function pairs(title: string, list: Array<[string, RGBA, RGBA, number]>) {
  const bad = list.filter(([, fg, bg, min]) => contrast(fg, bg) < min);
  failures += bad.length;
  console.log(`${title.padEnd(34)} ${list.map(([l, fg, bg, min]) => `${l} ${fmt(contrast(fg, bg), min)}`).join("  ")}`);
}

console.log("\n── Public wiki colour presets (text/bg, muted/bg, muted/surface-2, accent/bg, accent/surface)");
for (const p of COLOR_PRESETS) {
  const bg = c(p.background);
  const text = c(p.text);
  const mix = p.light ? WIKI_MIX.light : WIKI_MIX.dark;
  const muted = mixOklab(text, bg, mix.muted / 100);
  const surface = mixOklab(text, bg, mix.surface / 100);
  const surface2 = mixOklab(text, bg, mix.surface2 / 100);
  pairs(`${p.name}${p.light ? " (light)" : ""}`, [
    ["text", text, bg, 4.5],
    ["muted", muted, bg, 4.5],
    ["muted/s2", muted, surface2, 3],
    ["accent", c(p.accent), bg, 4.5],
    ["acc/surf", c(p.accent), surface, 3],
  ]);
}

console.log("\n── Manuscript (writing page, public reader dark/light)");
pairs("Page mode", [
  ["text", c("#27221c"), c("#fbf8f1"), 4.5],
  ["muted", c("rgba(39, 34, 28, 0.66)"), c("#fbf8f1"), 4.5],
  ["accent", c("#7c5a3a"), c("#fbf8f1"), 4.5],
]);
// Reader text colours come from manuscript.css (.qr-root / .qr-light); backgrounds from READER_PALETTE.
const READER_BGS: Array<[string, string, "dark" | "light"]> = [
  ["Ink", "#14110f", "dark"], ["Night", "#0e1320", "dark"], ["Moss", "#111a14", "dark"], ["Wine", "#1c0f14", "dark"],
  ["Parchment", "#f6f0e4", "light"], ["Linen", "#f2eee7", "light"], ["Mist", "#e7ecf0", "light"], ["Rose", "#f4e8e5", "light"],
];
for (const [label, bg, mode] of READER_BGS) {
  const dark = mode === "dark";
  pairs(`Reader · ${label}`, [
    ["text", c(dark ? "#ece5d8" : "#2a231b"), c(bg), 4.5],
    ["muted", c(dark ? "rgba(236, 229, 216, 0.66)" : "rgba(42, 35, 27, 0.7)"), c(bg), 4.5],
    ["accent", c(dark ? "#d8b67a" : "#8a5a2b"), c(bg), 4.5],
  ]);
}

console.log(`\n${failures ? `${failures} pair(s) below the minimum.` : "All pairs pass."}`);
process.exit(failures ? 1 : 0);
