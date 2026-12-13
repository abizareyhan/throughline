// Real-world map UI: path toolbar, Style panel (presets + per-group styling + camera), place search.
import { useEffect, useRef, useState } from "react";
import type * as ML from "maplibre-gl";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger, Switch, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { SourceHint } from "~/features/card/translation";
import type { Translator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { BarButton, BarDivider, ColorGrid, ColorPopover, DocPicker, SectionLabel, SliderRow } from "../controls";
import { useMapText } from "../elements";
import type { MapPath, PathDash, WorldCamera } from "../types";
import { GEOCODER_URL } from "./config";
import { GROUPS, STYLE_PRESETS, buildStyle, presetRecipe, recipeThumbSvg, svgUrl, type GroupKey, type GroupStyle, type StyleRecipe, type ThemeColors } from "./style";
import { addGeneratedImages, type MapLibreHost } from "./useMapLibre";
import { AdvancedStyle } from "./AdvancedStyle";
import { LabelRules } from "./LabelRulesPanel";

const nameInput =
  "h-8 min-w-0 rounded-lg border border-transparent bg-white/[0.06] px-2.5 text-[13px] text-fg outline-none placeholder:text-muted/80 focus:border-accent/50";

// i18n of the style constants (GROUPS / STYLE_PRESETS in ./style keep their English labels as fallbacks).
const C2_KEY: Record<string, string> = {
  Coastline: "coastline",
  "Sand & ice": "sandIce",
  Forest: "forest",
  Industry: "industry",
  Outline: "outline",
  Casing: "casing",
  Ties: "ties",
  Highlight: "highlight",
  Halo: "halo",
};
type PresetLike = { id: string; name: string; blurb: string };
const presetName = (t: Translator, p: PresetLike) => t.dyn(`map.preset.${p.id}.name`, undefined, p.name);
const presetBlurb = (t: Translator, p: PresetLike) => t.dyn(`map.preset.${p.id}.blurb`, undefined, p.blurb);

// ─── Path toolbar ───────────────────────────────────────────────────────────

export function PathToolbar({
  path,
  selfId,
  onChange,
  onDelete,
  layersOrder,
  onOpen,
  addPoint,
  onAddPoint,
  autoFocusName,
}: {
  path: MapPath;
  selfId: string;
  onChange: (patch: Partial<MapPath>) => void;
  onDelete: () => void;
  layersOrder: React.ReactNode;
  onOpen: (id: string, split: boolean) => void;
  addPoint: boolean;
  onAddPoint: () => void;
  autoFocusName?: boolean;
}) {
  const t = useT();
  const et = useMapText();
  const dashes: Array<[PathDash, string]> = [
    ["solid", t("map.dash.solid")],
    ["dashed", t("map.dash.dashed")],
    ["dotted", t("map.dash.dotted")],
  ];
  return (
    <>
      <div className="flex min-w-0 flex-col">
        <input
          autoFocus={autoFocusName}
          value={et.value(path, "label")}
          lang={et.lang}
          onChange={(e) => onChange(et.patch(path, "label", e.target.value))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          placeholder={et.placeholder(path, "label", t("map.route.namePlaceholder"))}
          className={cn(nameInput, "w-36")}
        />
        <SourceHint text={path.label} className="w-36 px-1" />
      </div>
      <BarDivider />
      <ColorPopover value={path.color} onChange={(color) => onChange({ color })} />
      <Popover>
        <PopoverTrigger asChild>
          <BarButton icon="spline" label={t("map.lineStyle")} />
        </PopoverTrigger>
        <PopoverContent side="top" className="w-56 space-y-3 p-2.5">
          <SliderRow label={t("map.width")} value={path.width} min={1} max={16} suffix="px" onChange={(width) => onChange({ width })} />
          <div>
            <SectionLabel>{t("map.line")}</SectionLabel>
            <div className="grid grid-cols-3 gap-1.5">
              {dashes.map(([d, label]) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => onChange({ dash: d })}
                  className={cn("rounded-lg border px-1 py-1.5 text-[10px] text-fg/80", (path.dash ?? "solid") === d ? "border-accent/60 bg-accent/10" : "border-line hover:bg-white/5")}
                >
                  <svg viewBox="0 0 40 6" className="mb-0.5 h-1.5 w-full">
                    <line x1="2" y1="3" x2="38" y2="3" stroke={path.color} strokeWidth="3" strokeLinecap="round" strokeDasharray={d === "dashed" ? "7 5" : d === "dotted" ? "0.1 6" : undefined} />
                  </svg>
                  {label}
                </button>
              ))}
            </div>
          </div>
        </PopoverContent>
      </Popover>
      <DocPicker title={t("map.link.document")} excludeId={selfId} value={path.cardId} onPick={(id, d) => onChange({ cardId: id, ...(id && d && !path.label.trim() ? { label: d.title } : {}) })}>
        <BarButton icon="link" label={path.cardId ? t("map.link.linkedDocument") : t("map.link.document")} active={!!path.cardId} />
      </DocPicker>
      {path.cardId && <BarButton icon="arrow-up-right" label={t("map.link.openDocument")} onClick={(e) => onOpen(path.cardId!, e.metaKey || e.ctrlKey)} />}
      <BarButton icon="circle-plus" label={t("map.route.addPoint")} active={addPoint} onClick={onAddPoint} />
      {layersOrder}
      <BarButton icon={path.hidden ? "eye-off" : "eye"} label={path.hidden ? t("map.hiddenFromWiki") : t("map.hideFromWiki")} active={!!path.hidden} onClick={() => onChange({ hidden: !path.hidden })} />
      <BarDivider />
      <BarButton icon="trash" label={t("map.route.delete")} shortcut="Del" danger onClick={onDelete} />
    </>
  );
}

// ─── Style panel ────────────────────────────────────────────────────────────

function Swatch({ value, onChange, title, small }: { value: string; onChange: (c: string) => void; title: string; small?: boolean }) {
  return (
    <Popover>
      <Tooltip content={title}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={title} className={cn("shrink-0 rounded-full border border-white/30 shadow-inner transition hover:scale-110", small ? "h-4 w-4" : "h-5 w-5")} style={{ background: value }} />
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent side="left" className="w-[228px] p-2.5">
        <SectionLabel>{title}</SectionLabel>
        <ColorGrid value={value} onChange={onChange} />
        <input
          value={value}
          onChange={(e) => /^#[0-9a-f]{6}$/i.test(e.target.value) && onChange(e.target.value)}
          onKeyDown={(e) => e.stopPropagation()}
          className="mt-2 h-7 w-full rounded-md border border-line bg-white/[0.04] px-2 font-mono text-xs outline-none"
        />
      </PopoverContent>
    </Popover>
  );
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: Array<[T, string]>; onChange: (v: T) => void }) {
  return (
    <div className="flex rounded-lg bg-white/5 p-0.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" onClick={() => onChange(v)} className={cn("h-6 flex-1 rounded-md px-2 text-[11px] font-medium", value === v ? "bg-white/15 text-fg" : "text-muted hover:text-fg")}>
          {label}
        </button>
      ))}
    </div>
  );
}

export function StylePanel({
  recipe,
  onChange,
  onClose,
  map,
  labelsMap = null,
  home,
  onSaveHome,
  onGoHome,
  locked,
  onLock,
  canEdit,
}: {
  recipe: StyleRecipe;
  onChange: (r: StyleRecipe) => void;
  onClose: () => void;
  map: ML.Map | null;
  /** Crisp-label overlay of a pixelated style (label picking queries it). */
  labelsMap?: ML.Map | null;
  home: WorldCamera | null;
  onSaveHome: () => void;
  onGoHome: () => void;
  locked: boolean;
  onLock: (on: boolean) => void;
  canEdit: boolean;
}) {
  const set = (patch: Partial<StyleRecipe>) => onChange({ ...recipe, ...patch });
  // Editing a colour turns a theme-matched palette into a custom one.
  const setGroup = (k: GroupKey, patch: Partial<GroupStyle>) =>
    onChange({ ...recipe, matchTheme: patch.color || patch.color2 ? false : recipe.matchTheme, groups: { ...recipe.groups, [k]: { ...recipe.groups[k], ...patch } } });
  const t = useT();
  const pitch = map?.getPitch() ?? 0;
  const bearing = map?.getBearing() ?? 0;
  return (
    <aside
      className="panel-raised absolute top-3 right-3 bottom-16 z-30 flex w-[300px] max-w-[calc(100%-24px)] flex-col overflow-hidden rounded-2xl shadow-2xl"
      onPointerDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}
    >
      <header className="flex h-10 shrink-0 items-center gap-2 border-b border-line px-3">
        <Icon name="palette" size={14} className="text-accent" />
        <span className="text-sm font-semibold">{t("map.styleP.title")}</span>
        <div className="flex-1" />
        <button type="button" aria-label={t("common.close")} onClick={onClose} className="grid h-7 w-7 place-items-center rounded-md text-fg/70 hover:bg-white/10 hover:text-fg">
          <Icon name="x" size={14} />
        </button>
      </header>
      <div className="min-h-0 flex-1 space-y-4 overflow-y-auto p-3 scrollbar-thin">
        {canEdit && (
          <section>
            <SectionLabel>{t("map.styleP.presets")}</SectionLabel>
            <div className="grid grid-cols-3 gap-1.5">
              {STYLE_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  aria-label={`${presetName(t, p)} — ${presetBlurb(t, p)}`}
                  onClick={() => onChange(presetRecipe(p.id))}
                  className={cn("overflow-hidden rounded-lg border text-left transition", recipe.preset === p.id ? "border-accent ring-1 ring-accent" : "border-line hover:border-accent/50")}
                >
                  <img src={svgUrl(recipeThumbSvg(p.recipe))} alt="" className="aspect-[16/10] w-full object-cover" style={p.recipe.pixelated ? { imageRendering: "pixelated" } : undefined} />
                  <div className="truncate px-1.5 py-1 text-[10px] font-medium">{presetName(t, p)}</div>
                </button>
              ))}
            </div>
          </section>
        )}
        {canEdit && (
          <section>
            <SectionLabel>{t("map.styleP.layers")}</SectionLabel>
            <div className="space-y-0.5">
              {GROUPS.map((meta) => {
                const g = recipe.groups[meta.key];
                const label = t.dyn(`map.styleGroup.${meta.key}`, undefined, meta.label);
                return (
                  <div key={meta.key} className="group flex h-8 items-center gap-1.5 rounded-lg px-1 hover:bg-white/5">
                    {meta.fixed ? (
                      <span className="w-6" />
                    ) : (
                      <button
                        type="button"
                        aria-label={g.visible ? t("map.styleP.hideGroup", { name: label }) : t("map.styleP.showGroup", { name: label })}
                        onClick={() => setGroup(meta.key, { visible: !g.visible })}
                        className="grid h-6 w-6 place-items-center rounded-md text-fg/70 hover:bg-white/10 hover:text-fg"
                      >
                        <Icon name={g.visible ? "eye" : "eye-off"} size={13} className={cn(!g.visible && "text-muted")} />
                      </button>
                    )}
                    <Icon name={meta.icon} size={13} className="shrink-0 opacity-60" />
                    <span className={cn("flex-1 truncate text-[12.5px]", !g.visible && "text-muted")}>{label}</span>
                    {meta.opacity && (
                      <Popover>
                        <PopoverTrigger asChild>
                          <button type="button" className="h-5 rounded px-1 text-[10px] text-muted tabular-nums hover:bg-white/10 hover:text-fg">
                            {Math.round((g.opacity ?? 1) * 100)}%
                          </button>
                        </PopoverTrigger>
                        <PopoverContent side="left" className="w-52 p-2.5">
                          <SliderRow label={meta.opacity === "Strength" ? t("map.strength") : t("map.opacity")} value={Math.round((g.opacity ?? 1) * 100)} min={0} max={100} suffix="%" onChange={(v) => setGroup(meta.key, { opacity: v / 100 })} />
                        </PopoverContent>
                      </Popover>
                    )}
                    {meta.color2 && <Swatch small value={g.color2 ?? g.color} title={t.dyn(`map.styleColor2.${C2_KEY[meta.color2] ?? ""}`, undefined, meta.color2)} onChange={(c) => setGroup(meta.key, { color2: c })} />}
                    <Swatch value={g.color} title={t("map.styleP.groupColour", { name: label })} onChange={(c) => setGroup(meta.key, { color: c })} />
                  </div>
                );
              })}
            </div>
          </section>
        )}
        {canEdit && (
          <section className="space-y-2.5">
            <SectionLabel>{t("map.styleP.labelsLines")}</SectionLabel>
            <Seg
              value={recipe.labelFont}
              options={[
                ["regular", t("map.styleP.fontRegular")],
                ["bold", t("map.bold")],
                ["italic", t("map.italic")],
                ["pixel", t("map.styleP.fontPixel")],
              ]}
              onChange={(labelFont) => set({ labelFont })}
            />
            <Seg
              value={recipe.labelCase}
              options={[
                ["none", t("map.styleP.caseNormal")],
                ["upper", t("map.styleP.caseUpper")],
              ]}
              onChange={(labelCase) => set({ labelCase })}
            />
            <SliderRow label={t("map.styleP.labelSize")} value={recipe.labelScale} min={0.6} max={1.8} step={0.05} suffix="×" onChange={(labelScale) => set({ labelScale })} />
            <SliderRow label={t("map.styleP.letterSpacing")} value={recipe.labelSpacing} min={0} max={0.4} step={0.01} suffix="em" onChange={(labelSpacing) => set({ labelSpacing })} />
            <SliderRow label={t("map.styleP.roadWidth")} value={recipe.roadWidth} min={0.4} max={3} step={0.05} suffix="×" onChange={(roadWidth) => set({ roadWidth })} />
            <SliderRow label={t("map.styleP.coastline")} value={recipe.coastline} min={0} max={3} step={0.1} suffix="px" onChange={(coastline) => set({ coastline })} />
          </section>
        )}
        {canEdit && <LabelRules recipe={recipe} onChange={onChange} map={map} labelsMap={labelsMap} />}
        {canEdit && (
          <section className="space-y-2">
            <SectionLabel>{t("map.styleP.effects")}</SectionLabel>
            <label className="flex items-center justify-between gap-2 px-1 text-[13px]">
              {t("map.styleP.glow")}
              <Switch checked={recipe.glow} onCheckedChange={(glow) => set({ glow })} />
            </label>
            <label className="flex items-center justify-between gap-2 px-1 text-[13px]">
              {t("map.styleP.textures")}
              <Switch checked={recipe.textures} onCheckedChange={(textures) => set({ textures })} />
            </label>
            <SliderRow label={recipe.pixelated ? t("map.styleP.pixelSize") : t("map.styleP.pixelOff")} value={recipe.pixelated} min={0} max={6} step={0.5} suffix={recipe.pixelated ? "px" : ""} onChange={(pixelated) => set({ pixelated })} />
          </section>
        )}
        {canEdit && <AdvancedStyle recipe={recipe} onChange={onChange} />}
        <section className="space-y-2.5">
          <SectionLabel>{t("map.world.camera")}</SectionLabel>
          <SliderRow label={t("map.styleP.tilt")} value={Math.round(pitch)} min={0} max={80} suffix="°" onChange={(v) => map?.setPitch(v)} />
          <SliderRow label={t("map.rotation")} value={Math.round(bearing)} min={-180} max={180} suffix="°" onChange={(v) => map?.setBearing(v)} />
          <div className="grid grid-cols-2 gap-1.5">
            <button type="button" onClick={onGoHome} disabled={!home} className="flex h-8 items-center gap-1.5 rounded-lg bg-white/8 px-2 text-xs hover:bg-white/12 disabled:opacity-40">
              <Icon name="house" size={13} /> {t("map.world.homeView")}
            </button>
            {canEdit && (
              <button type="button" onClick={onSaveHome} className="flex h-8 items-center gap-1.5 rounded-lg bg-white/8 px-2 text-xs hover:bg-white/12">
                <Icon name="bookmark-plus" size={13} className="text-accent" /> {t("map.styleP.saveHome")}
              </button>
            )}
          </div>
          {canEdit && (
            <label className="flex items-center justify-between gap-2 px-1 text-[13px]">
              {t("map.styleP.lock")}
              <Switch checked={locked} onCheckedChange={onLock} />
            </label>
          )}
        </section>
      </div>
    </aside>
  );
}

// ─── Theme gallery (live thumbnails) ────────────────────────────────────────

/** Snapshots of the current view in every preset, rendered one by one on a hidden map. */
const thumbCache = new Map<string, string>();

function useLiveThumbs(host: Pick<MapLibreHost, "map" | "ml">, open: boolean, theme: ThemeColors | null) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    const { map, ml } = host;
    if (!open || !map || !ml) return;
    const c = map.getCenter();
    const zoom = Math.max(1, map.getZoom() - 0.6);
    const camKey = `${c.lng.toFixed(3)},${c.lat.toFixed(3)},${zoom.toFixed(1)}|${theme ? JSON.stringify(theme) : ""}`;
    const initial: Record<string, string> = {};
    for (const p of STYLE_PRESETS) {
      const hit = thumbCache.get(`${p.id}|${camKey}`);
      if (hit) initial[p.id] = hit;
    }
    setThumbs(initial);
    const todo = STYLE_PRESETS.filter((p) => !initial[p.id]);
    if (!todo.length) return;
    let cancelled = false;
    const box = document.createElement("div");
    box.style.cssText = "position:fixed;left:-10000px;top:0;width:240px;height:150px;pointer-events:none;";
    document.body.appendChild(box);
    const mini = new ml.Map({
      container: box,
      style: buildStyle(todo[0].recipe, { theme }),
      center: c,
      zoom,
      interactive: false,
      attributionControl: false,
      pixelRatio: 1,
      fadeDuration: 0,
      canvasContextAttributes: { preserveDrawingBuffer: true },
    });
    addGeneratedImages(mini);
    const idle = () =>
      new Promise<void>((res) => {
        const t = window.setTimeout(res, 8000);
        mini.once("idle", () => {
          clearTimeout(t);
          res();
        });
      });
    (async () => {
      for (let i = 0; i < todo.length && !cancelled; i++) {
        if (i > 0) mini.setStyle(buildStyle(todo[i].recipe, { theme }), { diff: false });
        await idle();
        if (cancelled) break;
        try {
          const url = mini.getCanvas().toDataURL("image/jpeg", 0.82);
          thumbCache.set(`${todo[i].id}|${camKey}`, url);
          setThumbs((t) => ({ ...t, [todo[i].id]: url }));
        } catch {
          /* tainted / lost context — keep the drawn thumbnail */
        }
      }
    })();
    return () => {
      cancelled = true;
      mini.remove();
      box.remove();
    };
    // Re-snapshot when reopened somewhere else (camKey is derived from the live camera).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, host.map, host.ml, theme]);
  return thumbs;
}

/** Toolbar "Theme" button: one-click presets with live previews of the current view. */
export function ThemeGallery({
  recipe,
  onPick,
  host,
  theme,
  tipSide = "top",
}: {
  recipe: StyleRecipe;
  onPick: (r: StyleRecipe) => void;
  host: Pick<MapLibreHost, "map" | "ml">;
  theme: ThemeColors | null;
  tipSide?: "top" | "bottom" | "left" | "right";
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const thumbs = useLiveThumbs(host, open, theme);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <BarButton icon="swatch-book" label={t("map.theme.button")} tipSide={tipSide} active={open} />
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={10} className="w-[min(620px,calc(100vw-24px))] p-3" onKeyDown={(e) => e.stopPropagation()}>
        <div className="mb-2 flex items-center gap-2 px-1">
          <Icon name="swatch-book" size={14} className="text-accent" />
          <span className="text-sm font-semibold">{t("map.theme.button")}</span>
          <span className="text-[11px] text-muted">{t("map.theme.hint")}</span>
        </div>
        <div className="grid max-h-[60vh] grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-2 overflow-y-auto pr-1 scrollbar-thin">
          {STYLE_PRESETS.map((p) => {
            const live = thumbs[p.id];
            const active = recipe.preset === p.id;
            return (
              <button
                key={p.id}
                type="button"
                aria-label={`${presetName(t, p)} — ${presetBlurb(t, p)}`}
                // Stay open on pick (Radix already closes on outside click/Escape) — tile swaps
                // take a moment, and closing immediately made a click look like it did nothing.
                onClick={() => onPick(presetRecipe(p.id))}
                className={cn("overflow-hidden rounded-xl border text-left transition hover:-translate-y-0.5", active ? "border-accent ring-1 ring-accent" : "border-line hover:border-accent/50")}
              >
                <div className="relative aspect-[16/10] w-full bg-black/30">
                  <img
                    src={live ?? svgUrl(recipeThumbSvg(p.recipe))}
                    alt=""
                    className="h-full w-full object-cover"
                    style={p.recipe.pixelated ? { imageRendering: "pixelated" } : undefined}
                  />
                  {!live && <Icon name="loader-circle" size={12} className="absolute top-1.5 right-1.5 animate-spin text-white/80 drop-shadow" />}
                  {p.recipe.matchTheme && <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1 text-[9px] font-semibold text-white">{t("map.theme.badge")}</span>}
                </div>
                <div className="px-2 py-1.5">
                  <div className="truncate text-[12px] font-medium">{presetName(t, p)}</div>
                  <div className="truncate text-[10px] text-muted">{presetBlurb(t, p)}</div>
                </div>
              </button>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ─── Place search (Photon) ──────────────────────────────────────────────────

export interface PlaceResult {
  id: string;
  name: string;
  detail: string;
  center: [number, number];
  /** [minLon, maxLat, maxLon, minLat] */
  extent?: [number, number, number, number];
  kind: string;
}

const ZOOM_FOR: Record<string, number> = { country: 5, state: 7, region: 7, county: 9, city: 11, town: 12, village: 13, suburb: 13, neighbourhood: 14, island: 10 };
export const zoomForPlace = (kind: string) => ZOOM_FOR[kind] ?? 15;

function toResult(f: any, i: number, unnamed: string): PlaceResult | null {
  const p = f?.properties ?? {};
  const c = f?.geometry?.coordinates;
  if (!Array.isArray(c)) return null;
  const name = p.name ?? p.street ?? p.city ?? unnamed;
  const detail = [p.street && p.street !== name ? `${p.street}${p.housenumber ? ` ${p.housenumber}` : ""}` : null, p.city !== name ? p.city : null, p.state !== name ? p.state : null, p.country !== name ? p.country : null]
    .filter(Boolean)
    .join(", ");
  return { id: `${p.osm_type ?? ""}${p.osm_id ?? i}`, name, detail, center: [c[0], c[1]], extent: Array.isArray(p.extent) ? p.extent : undefined, kind: p.osm_value ?? p.type ?? "" };
}

export function PlaceSearch({ onGo, onPin, autoFocus, className }: { onGo: (r: PlaceResult) => void; onPin?: (r: PlaceResult) => void; autoFocus?: boolean; className?: string }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [active, setActive] = useState(0);
  const boxRef = useRef<HTMLDivElement>(null);
  const t = useT();
  const unnamed = t("map.search.unnamed");

  useEffect(() => {
    const s = q.trim();
    if (s.length < 2) {
      setResults([]);
      return;
    }
    const ctl = new AbortController();
    const t = window.setTimeout(async () => {
      setBusy(true);
      try {
        const r = await fetch(`${GEOCODER_URL}?q=${encodeURIComponent(s)}&limit=7&lang=en`, { signal: ctl.signal });
        const j = await r.json();
        const list = ((j?.features ?? []) as any[]).map((f, i) => toResult(f, i, unnamed)).filter(Boolean) as PlaceResult[];
        setResults(list);
        setActive(0);
        setOpen(true);
      } catch {
        /* offline / aborted */
      } finally {
        setBusy(false);
      }
    }, 300);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  useEffect(() => {
    const onDoc = (e: PointerEvent) => !boxRef.current?.contains(e.target as Node) && setOpen(false);
    window.addEventListener("pointerdown", onDoc);
    return () => window.removeEventListener("pointerdown", onDoc);
  }, []);

  const go = (r: PlaceResult) => {
    onGo(r);
    setOpen(false);
    setQ(r.name);
  };

  return (
    <div ref={boxRef} className={cn("relative w-72 max-w-[calc(100vw-24px)]", className)} onPointerDown={(e) => e.stopPropagation()}>
      <label className="panel-raised flex h-9 items-center gap-2 rounded-xl px-2.5 shadow-xl">
        <Icon name={busy ? "loader-circle" : "search"} size={14} className={cn("shrink-0 text-muted", busy && "animate-spin")} />
        <input
          autoFocus={autoFocus}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onFocus={() => results.length && setOpen(true)}
          onKeyDown={(e) => {
            e.stopPropagation();
            if (e.key === "ArrowDown") (e.preventDefault(), setActive((a) => Math.min(results.length - 1, a + 1)));
            else if (e.key === "ArrowUp") (e.preventDefault(), setActive((a) => Math.max(0, a - 1)));
            else if (e.key === "Enter" && results[active]) go(results[active]);
            else if (e.key === "Escape") setOpen(false);
          }}
          placeholder={t("map.search.placeholder")}
          className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted"
        />
        {q && (
          <button type="button" aria-label={t("common.clear")} onClick={() => (setQ(""), setResults([]))} className="text-muted hover:text-fg">
            <Icon name="x" size={13} />
          </button>
        )}
      </label>
      {open && results.length > 0 && (
        <div className="panel-raised absolute top-full left-0 z-40 mt-1.5 w-full overflow-hidden rounded-xl p-1 shadow-2xl">
          {results.map((r, i) => (
            <div key={r.id + i} className={cn("group flex items-center gap-1 rounded-lg", i === active ? "bg-white/10" : "hover:bg-white/5")} onMouseEnter={() => setActive(i)}>
              <button type="button" onClick={() => go(r)} className="flex min-w-0 flex-1 items-center gap-2 px-2 py-1.5 text-left">
                <Icon name="map-pin" size={13} className="shrink-0 text-accent" />
                <span className="min-w-0">
                  <span className="block truncate text-[13px]">{r.name}</span>
                  <span className="block truncate text-[11px] text-muted">{[r.kind, r.detail].filter(Boolean).join(" · ")}</span>
                </span>
              </button>
              {onPin && (
                <Tooltip content={t("map.search.pinHint")}>
                  <button
                    type="button"
                    aria-label={t("map.search.pinAria")}
                    onClick={() => {
                      go(r);
                      onPin(r);
                    }}
                    className="mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-md text-fg/60 opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-fg"
                  >
                    <Icon name="map-pin-plus" size={14} />
                  </button>
                </Tooltip>
              )}
            </div>
          ))}
          <div className="px-2 pt-1 pb-0.5 text-[10px] text-muted">{t("map.search.credit")}</div>
        </div>
      )}
    </div>
  );
}
