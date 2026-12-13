// World settings → Theme: Explore presets · Edit (background, fonts, accent, surface, grain, blur, mode, performance).
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { type RGBA, ensureContrast } from "~/lib/color";
import { CONTRAST_LABEL_KEY, type ContrastResult, backdropSamples, backgroundImageUrl, checkThemeContrast, fixThemeContrast, sampleImage } from "~/lib/theme-contrast";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { BACKGROUNDS, DEFAULT_THEME, FONT_OPTIONS, THEME_PRESETS, backgroundCss, themeVars } from "~/lib/themes";
import type { ThemeConfig } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { MediaPicker } from "./MediaPicker";
import { SectionHeader, Segmented, Slider, SubHeading, canAdminRole } from "./shared";

// Every font option at 400/700 (no italic axis: several families don't ship one).
const PREVIEW_FONTS = `https://fonts.googleapis.com/css2?${FONT_OPTIONS.map((f) => `family=${f.replace(/ /g, "+")}:wght@400;700`).join("&")}&display=swap`;

const ACCENTS = ["#c4b5fd", "#a5b4fc", "#93c5fd", "#7dd3fc", "#67e8f9", "#5eead4", "#86efac", "#bef264", "#fde047", "#fcd34d", "#fdba74", "#fca5a5", "#f9a8d4", "#f0abfc", "#e5e5e5"];
const HUE_TRACK = "linear-gradient(to right, hsl(0 80% 70%), hsl(60 80% 70%), hsl(120 80% 70%), hsl(180 80% 70%), hsl(240 80% 70%), hsl(300 80% 70%), hsl(360 80% 70%))";

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  const sat = s / 100;
  const lig = l / 100;
  const k = (n: number) => (n + h / 30) % 12;
  const a = sat * Math.min(lig, 1 - lig);
  const f = (n: number) => lig - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
  return [Math.round(f(0) * 255), Math.round(f(8) * 255), Math.round(f(4) * 255)];
}
const toHex = (rgb: [number, number, number]) => `#${rgb.map((v) => v.toString(16).padStart(2, "0")).join("")}`;

function parseColor(c: string) {
  const m = /rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:[\s,/]+([\d.]+))?\s*\)/i.exec(c);
  if (m) return { r: +m[1], g: +m[2], b: +m[3], a: m[4] !== undefined ? +m[4] : 1 };
  const h = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c.trim());
  if (h) {
    const x = h[1].length === 3 ? h[1].replace(/./g, (ch) => ch + ch) : h[1];
    return { r: parseInt(x.slice(0, 2), 16), g: parseInt(x.slice(2, 4), 16), b: parseInt(x.slice(4, 6), 16), a: 1 };
  }
  return { r: 22, g: 16, b: 34, a: 0.62 };
}

function hueOf({ r, g, b }: { r: number; g: number; b: number }) {
  const [R, G, B] = [r / 255, g / 255, b / 255];
  const max = Math.max(R, G, B);
  const d = max - Math.min(R, G, B);
  if (!d) return 0;
  let h = max === R ? ((G - B) / d) % 6 : max === G ? (B - R) / d + 2 : (R - G) / d + 4;
  h *= 60;
  return Math.round(h < 0 ? h + 360 : h);
}

const surfaceFor = (hue: number, alpha: number, mode: "dark" | "light") => {
  const [r, g, b] = hslToRgb(hue, mode === "light" ? 45 : 36, mode === "light" ? 96 : 10);
  return `rgba(${r}, ${g}, ${b}, ${alpha.toFixed(2)})`;
};

const ensureRgb = (c: { r: number; g: number; b: number }): [number, number, number] => [Math.round(c.r), Math.round(c.g), Math.round(c.b)];

/** Backdrop colours under the panels: parsed from built-in gradients, sampled from image backgrounds. */
function useBackdropSamples(background: string) {
  const builtIn = backdropSamples(background);
  const url = builtIn ? null : backgroundImageUrl(background);
  const [img, setImg] = useState<{ url: string; samples: RGBA[] | null } | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    sampleImage(url).then((samples) => alive && setImg({ url, samples }));
    return () => {
      alive = false;
    };
  }, [url]);
  return builtIn ?? (img && img.url === url ? img.samples : null);
}

/** Warns when text, secondary text or the accent fall below WCAG minimums over the panels, with a one-click fix. */
function ContrastGuard({ theme, samples, onFix }: { theme: ThemeConfig; samples: RGBA[] | null; onFix: () => void }) {
  const t = useT();
  if (!samples) return null;
  const report = checkThemeContrast(theme, samples);
  const bad = report.filter((r) => !r.ok);
  const ratio = (n: number) => t.number(n, { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const label = (r: ContrastResult) => t(CONTRAST_LABEL_KEY[r.key]);
  if (!bad.length)
    return (
      <p className="-mt-2 flex items-center gap-1.5 text-[11px] text-muted">
        <Icon name="circle-check" size={12} className="text-emerald-300" />
        {t("polish.contrast.readable", { list: report.map((r) => t("polish.contrast.okRow", { label: label(r), ratio: ratio(r.ratio) })).join(" · ") })}
      </p>
    );
  return (
    <div role="alert" className="-mt-2 flex items-start gap-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3">
      <Icon name="triangle-alert" size={16} className="mt-0.5 shrink-0 text-amber-300" />
      <div className="min-w-0 flex-1 text-xs">
        <div className="font-medium text-fg">{t("polish.contrast.warnTitle")}</div>
        <div className="mt-0.5 leading-relaxed text-muted">
          {t("polish.contrast.warnBody", { rows: bad.map((r) => t("polish.contrast.badRow", { label: label(r), ratio: ratio(r.ratio), min: r.min })).join(" · ") })}
        </div>
      </div>
      <Button size="sm" variant="primary" onClick={onFix}>
        <Icon name="wand-sparkles" size={13} /> {t("polish.contrast.fix")}
      </Button>
    </div>
  );
}

const fontStack = (f: string) => `"${f}", ${/mono/i.test(f) ? "ui-monospace, monospace" : "ui-sans-serif, system-ui, sans-serif"}`;

/** A miniature workspace rendered with a theme's CSS variables. */
export function ThemePreview({ theme, className, compact }: { theme: ThemeConfig; className?: string; compact?: boolean }) {
  const vars = themeVars(theme) as Record<string, string>;
  const t = useT();
  return (
    <div className={cn("relative isolate overflow-hidden rounded-xl border border-white/10", className)} style={{ ...vars, color: theme.text }} data-mode={theme.mode}>
      <div className="absolute inset-0 -z-10" style={{ background: vars["--tl-bg"], filter: "saturate(1.1)" }} />
      <div
        className="absolute inset-0 -z-10 opacity-70"
        style={{ backgroundImage: `radial-gradient(${theme.mode === "light" ? "rgba(0,0,0,.1)" : "rgba(255,255,255,.08)"} 1px, transparent 1px)`, backgroundSize: "10px 10px" }}
      />
      <div className={cn("flex h-full", compact ? "gap-1 p-1.5" : "gap-2 p-3")}>
        <div className={cn("panel flex w-[30%] flex-col rounded-lg", compact ? "gap-1 p-1.5" : "gap-1.5 p-2.5")}>
          {[0, 1, 2, 3, 4].map((i) => (
            <span
              key={i}
              className={cn("rounded-full", compact ? "h-1" : "h-1.5")}
              style={{ background: i === 1 ? theme.accent : "currentColor", opacity: i === 1 ? 0.9 : 0.16, width: `${86 - i * 11}%` }}
            />
          ))}
        </div>
        <div className={cn("panel flex flex-1 flex-col rounded-lg", compact ? "p-1.5" : "p-3")}>
          <div className={cn("leading-tight", compact ? "text-[11px]" : "text-lg")} style={{ fontFamily: "var(--tl-font-heading)" }}>
            {t("worldSettings.theme.previewTitle")}
          </div>
          <div className={cn("mt-0.5 leading-snug opacity-60", compact ? "text-[8px]" : "text-xs")} style={{ fontFamily: "var(--tl-font-body)" }}>
            {t("worldSettings.theme.previewBody")}
          </div>
          <div className="mt-auto flex items-center gap-1.5">
            <span className={cn("rounded-full", compact ? "h-2 w-2" : "h-3 w-3")} style={{ background: theme.accent }} />
            <span className={cn("rounded-full opacity-20", compact ? "h-1 w-8" : "h-1.5 w-14")} style={{ background: "currentColor" }} />
          </div>
        </div>
      </div>
    </div>
  );
}

function FontPicker({ label, value, onChange }: { label: string; value: string; onChange: (f: string) => void }) {
  return (
    <div>
      <SubHeading>{label}</SubHeading>
      <div className="grid grid-cols-4 gap-1.5">
        {FONT_OPTIONS.map((f) => (
          <button
            key={f}
            onClick={() => onChange(f)}
            aria-pressed={value === f}
            className={cn("flex flex-col items-start rounded-lg border px-2.5 py-2 text-left transition", value === f ? "border-accent/70 bg-white/8" : "border-line hover:bg-white/5")}
          >
            <span className="text-xl leading-none" style={{ fontFamily: fontStack(f) }}>
              Aa
            </span>
            <span className="mt-1 w-full truncate text-[10px] text-muted" style={{ fontFamily: fontStack(f) }}>
              {f}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

function Control({ label, value, children }: { label: string; value: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <span className="font-semibold tracking-wider text-muted uppercase">{label}</span>
        <span className="text-muted tabular-nums">{value}</span>
      </div>
      {children}
    </div>
  );
}

export function ThemeSection() {
  const ws = useWorkspace();
  const t = useT();
  const canAdmin = canAdminRole(ws.role);
  const saved: ThemeConfig = { ...DEFAULT_THEME, ...(ws.world.theme ?? {}) };
  const [draft, setDraft] = useState<ThemeConfig>(saved);
  const [busy, setBusy] = useState(false);
  const [recent, setRecent] = useState<string[]>([]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(saved);
  const set = (p: Partial<ThemeConfig>) => setDraft((d) => ({ ...d, ...p }));
  const recentKey = `tl-theme-bg:${ws.world.id}`;

  useEffect(() => {
    try {
      setRecent(JSON.parse(localStorage.getItem(recentKey) ?? "[]"));
    } catch {
      setRecent([]);
    }
  }, [recentKey]);

  function remember(url: string) {
    const next = [url, ...recent.filter((u) => u !== url)].slice(0, 6);
    setRecent(next);
    try {
      localStorage.setItem(recentKey, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
  }

  async function persist(theme: ThemeConfig, themeId: string) {
    setBusy(true);
    try {
      await ws.api("settings", { method: "PATCH", body: { theme, themeId } });
      ws.revalidate();
    } finally {
      setBusy(false);
    }
  }

  async function apply(p: (typeof THEME_PRESETS)[number]) {
    const theme = { ...DEFAULT_THEME, ...p.config };
    setDraft(theme);
    await persist(theme, p.id);
    toast.success(t("worldSettings.theme.applied", { name: p.name }));
  }

  async function save() {
    const id = THEME_PRESETS.find((p) => JSON.stringify({ ...DEFAULT_THEME, ...p.config }) === JSON.stringify(draft))?.id ?? "custom";
    await persist(draft, id);
    toast.success(t("worldSettings.theme.saved"));
  }

  const surface = parseColor(draft.surface);
  const surfaceHue = hueOf(surface);
  const accentHue = hueOf(parseColor(draft.accent));
  const samples = useBackdropSamples(draft.background);
  // Light themes get the same accent hues in readable (≥ 4.5:1 on cream panels) ink.
  const accents = draft.mode === "light" ? ACCENTS.map((c) => toHex(ensureRgb(ensureContrast({ ...parseColor(c), a: 1 }, { r: 247, g: 241, b: 230, a: 1 }, 4.5)))) : ACCENTS;

  return (
    <div>
      <link rel="stylesheet" href={PREVIEW_FONTS} precedence="default" />
      <SectionHeader title={t("worldSettings.theme.title")} description={t("worldSettings.theme.description")} />
      {!canAdmin && <p className="mb-3 rounded-lg border border-line p-2 text-xs text-muted">{t("worldSettings.theme.adminOnly")}</p>}
      <Tabs defaultValue="explore">
        <TabsList className="mb-4">
          <TabsTrigger value="explore">{t("worldSettings.theme.explore")}</TabsTrigger>
          <TabsTrigger value="edit">{t("common.edit")}</TabsTrigger>
        </TabsList>

        <TabsContent value="explore">
          <div className="grid grid-cols-3 gap-2.5">
            {THEME_PRESETS.map((p) => {
              const active = ws.world.themeId === p.id;
              return (
                <button
                  key={p.id}
                  onClick={() => apply(p)}
                  disabled={!canAdmin || busy}
                  className={cn("rounded-xl p-1.5 text-left transition enabled:hover:bg-white/5 disabled:cursor-default", active && "bg-white/8 ring-1 ring-accent/60")}
                >
                  <ThemePreview theme={{ ...DEFAULT_THEME, ...p.config }} compact className="aspect-[16/10] w-full" />
                  <div className="mt-1.5 flex items-center gap-1.5 px-0.5">
                    <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: p.config.accent }} />
                    <span className="flex-1 truncate text-xs font-medium">{p.name}</span>
                    <span className="rounded bg-white/8 px-1 text-[9px] text-muted">throughline</span>
                    {active && <Icon name="check" size={12} className="text-accent" />}
                  </div>
                </button>
              );
            })}
          </div>
          {ws.world.themeId === "custom" && <p className="mt-3 text-xs text-muted">{t("worldSettings.theme.customNote")}</p>}
        </TabsContent>

        <TabsContent value="edit">
          <fieldset disabled={!canAdmin} className="space-y-5">
            <ThemePreview theme={draft} className="h-40" />
            <ContrastGuard theme={draft} samples={samples} onFix={() => samples && setDraft(fixThemeContrast(draft, samples))} />

            <div>
              <SubHeading>{t("worldSettings.theme.background")}</SubHeading>
              <div className="flex flex-wrap gap-1.5">
                {Object.entries(BACKGROUNDS).map(([key, bg]) => (
                  <button
                    key={key}
                    aria-label={t("worldSettings.theme.backgroundNamed", { name: bg.label })}
                    onClick={() => set({ background: key })}
                    className={cn("h-10 w-16 rounded-lg border border-white/10 transition", draft.background === key && "ring-2 ring-accent")}
                    style={{ background: bg.css }}
                  />
                ))}
                {recent.map((url) => (
                  <button
                    key={url}
                    aria-label={t("worldSettings.theme.recentBackground")}
                    onClick={() => set({ background: url })}
                    className={cn("h-10 w-16 rounded-lg border border-white/10", draft.background === url && "ring-2 ring-accent")}
                    style={{ background: backgroundCss(url) }}
                  />
                ))}
                <MediaPicker
                  align="start"
                  onSelect={(m) => {
                    set({ background: m.url });
                    remember(m.url);
                  }}
                  trigger={
                    <button className="flex h-10 items-center gap-1.5 rounded-lg border border-dashed border-line px-3 text-xs text-muted hover:text-fg">
                      <Icon name="image-plus" size={14} /> {t("worldSettings.theme.selectImage")}
                    </button>
                  }
                />
              </div>
            </div>

            <FontPicker label={t("worldSettings.theme.headingFont")} value={draft.headingFont} onChange={(f) => set({ headingFont: f })} />
            <FontPicker label={t("worldSettings.theme.bodyFont")} value={draft.bodyFont} onChange={(f) => set({ bodyFont: f })} />

            <div>
              <SubHeading>{t("worldSettings.theme.accentColour")}</SubHeading>
              <div className="mb-2.5 flex flex-wrap items-center gap-1.5">
                {accents.map((c) => (
                  <button
                    key={c}
                    aria-label={t("worldSettings.theme.accentNamed", { color: c })}
                    onClick={() => set({ accent: c })}
                    className={cn("h-6 w-6 rounded-full transition", draft.accent.toLowerCase() === c && "ring-2 ring-white/80 ring-offset-2 ring-offset-black/30")}
                    style={{ background: c }}
                  />
                ))}
                <ColorPicker value={draft.accent} onChange={(accent) => set({ accent })} swatches={false} size={24} label={t("worldSettings.theme.customAccent")} />
              </div>
              <Slider label={t("worldSettings.theme.accentHue")} min={0} max={360} step={1} value={accentHue} track={HUE_TRACK} onChange={(h) => set({ accent: toHex(hslToRgb(h, 85, draft.mode === "light" ? 38 : 78)) })} />
            </div>

            <div className="grid grid-cols-2 gap-x-5 gap-y-4">
              <Control label={t("worldSettings.theme.surfaceTint")} value={`${surfaceHue}°`}>
                <Slider label={t("worldSettings.theme.surfaceTint")} min={0} max={360} step={1} value={surfaceHue} track={HUE_TRACK} onChange={(h) => set({ surface: surfaceFor(h, surface.a, draft.mode) })} />
              </Control>
              <Control label={t("worldSettings.theme.panelOpacity")} value={`${Math.round(surface.a * 100)}%`}>
                <Slider label={t("worldSettings.theme.panelOpacity")} min={0.3} max={0.95} value={surface.a} onChange={(a) => set({ surface: `rgba(${surface.r}, ${surface.g}, ${surface.b}, ${a.toFixed(2)})` })} />
              </Control>
              <Control label={t("worldSettings.theme.grain")} value={`${Math.round(draft.grain * 100)}%`}>
                <Slider label={t("worldSettings.theme.grain")} min={0} max={1} value={draft.grain} onChange={(grain) => set({ grain })} />
              </Control>
              <Control label={t("worldSettings.theme.blur")} value={`${draft.blur}px`}>
                <Slider label={t("worldSettings.theme.blur")} min={0} max={40} step={1} value={draft.blur} onChange={(blur) => set({ blur })} />
              </Control>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <Segmented
                value={draft.mode}
                disabled={!canAdmin}
                onChange={(mode) => {
                  const next: ThemeConfig = {
                    ...draft,
                    mode,
                    text: mode === "light" ? "#2b2118" : "#e8e6f0",
                    surface: surfaceFor(surfaceHue, mode === "light" ? Math.max(surface.a, 0.7) : surface.a, mode),
                  };
                  // A pastel accent vanishes on light panels (and a deep one on dark) — keep its hue, fix its lightness.
                  setDraft(samples ? { ...next, accent: fixThemeContrast(next, samples).accent } : next);
                }}
                options={[
                  { value: "dark", label: t("worldSettings.theme.dark"), icon: "moon" },
                  { value: "light", label: t("worldSettings.theme.light"), icon: "sun" },
                ]}
              />
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-line pt-3">
              <Button size="sm" variant="ghost" onClick={() => setDraft({ ...DEFAULT_THEME })}>
                {t("worldSettings.theme.resetDefault")}
              </Button>
              {dirty && (
                <Button size="sm" variant="ghost" onClick={() => setDraft(saved)}>
                  {t("common.discard")}
                </Button>
              )}
              <Button size="sm" variant="primary" disabled={!dirty || busy} onClick={save}>
                {t("worldSettings.theme.saveTheme")}
              </Button>
            </div>
          </fieldset>
        </TabsContent>
      </Tabs>
    </div>
  );
}
