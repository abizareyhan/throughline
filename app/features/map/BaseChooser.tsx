// First screen of an empty map: Image map · Real-world map · Indoor floor plan · Templates.
import { useEffect, useMemo, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { IndoorPlanData } from "./indoor/builder";
import { PlanPreview } from "./indoor/PlanView";
import { INDOOR_GENRES, INDOOR_TEMPLATES } from "./indoor/templates";
import { MAP_TEMPLATES, svgDataUrl, templateSvg } from "./templates";
import { TemplatePicker, genreLabel } from "./TemplatePicker";
import type { MapBackground, MapBaseKind } from "./types";
import { STYLE_PRESETS, presetRecipe, recipeThumbSvg, svgUrl, type StyleRecipe } from "./world/style";

export type ChooserTab = "home" | "indoor" | "image" | "world";

function PresetGrid({ onPick }: { onPick: (r: StyleRecipe) => void }) {
  const t = useT();
  return (
    <div className="grid auto-rows-min grid-cols-[repeat(auto-fill,minmax(190px,1fr))] gap-3">
      {STYLE_PRESETS.map((p) => (
        <button
          key={p.id}
          type="button"
          onClick={() => onPick(presetRecipe(p.id))}
          className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white/[0.03] text-left transition hover:border-accent/50"
        >
          <img src={svgUrl(recipeThumbSvg(p.recipe))} alt="" className="aspect-[16/10] w-full object-cover transition group-hover:scale-[1.03]" style={p.recipe.pixelated ? { imageRendering: "pixelated" } : undefined} />
          <div className="px-2.5 py-2">
            <div className="truncate text-[13px] font-medium">{t.dyn(`map.preset.${p.id}.name`, undefined, p.name)}</div>
            <div className="truncate text-[11px] text-muted">{t.dyn(`map.preset.${p.id}.blurb`, undefined, p.blurb)}</div>
          </div>
        </button>
      ))}
    </div>
  );
}

function IndoorGrid({ onPick }: { onPick: (d: IndoorPlanData) => void }) {
  const tr = useT();
  const [genre, setGenre] = useState<string | null>(null);
  const built = useMemo(() => INDOOR_TEMPLATES.map((t) => ({ t, data: t.build() })), []);
  const list = built.filter(({ t }) => !genre || t.genres.includes(genre));
  return (
    <>
      <div className="mb-3 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted">{tr("common.filter")}</span>
        {[null, ...INDOOR_GENRES].map((g) => (
          <button
            key={g ?? "all"}
            type="button"
            onClick={() => setGenre(g)}
            className={cn("h-7 rounded-full border px-3 text-xs transition", genre === g ? "border-accent/50 bg-accent/15 text-fg" : "border-line text-fg/70 hover:bg-white/5 hover:text-fg")}
          >
            {g ? genreLabel(tr, g) : tr("common.all")}
          </button>
        ))}
      </div>
      <div className="grid auto-rows-min grid-cols-[repeat(auto-fill,minmax(200px,1fr))] gap-3">
        {list.map(({ t, data }) => (
          <button
            key={t.id}
            type="button"
            onClick={() => onPick(t.build())}
            className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white/[0.03] text-left transition hover:border-accent/50"
          >
            <div className="aspect-[16/10] w-full overflow-hidden bg-black/30">
              <PlanPreview content={data} className="h-full w-full transition group-hover:scale-[1.03]" />
            </div>
            <div className="px-2.5 py-2">
              <div className="truncate text-[13px] font-medium">
                {tr.dyn(`map.indoorTpl.${t.id}.name`, undefined, t.name)}{" "}
                {data.floors.length > 1 && <span className="text-xs font-normal text-muted">{tr("map.chooser.floors", { count: data.floors.length })}</span>}
              </div>
              <div className="truncate text-[11px] text-muted">{tr.dyn(`map.indoorTpl.${t.id}.blurb`, undefined, t.blurb)}</div>
            </div>
          </button>
        ))}
      </div>
    </>
  );
}

export function BaseChooser({
  initial = "home",
  allowImage = true,
  onBase,
  onImageTemplate,
  onIndoorTemplate,
  onWorldPreset,
  onClose,
}: {
  initial?: ChooserTab;
  allowImage?: boolean;
  onBase: (kind: MapBaseKind) => void;
  onImageTemplate: (bg: MapBackground) => void | Promise<void>;
  onIndoorTemplate: (data: IndoorPlanData) => void;
  onWorldPreset: (r: StyleRecipe) => void;
  onClose?: () => void;
}) {
  const tr = useT();
  const [tab, setTab] = useState<ChooserTab>(initial);
  const [thumb, setThumb] = useState<string | null>(null);
  const indoorPreview = useMemo(() => INDOOR_TEMPLATES[0]?.build() ?? null, []);
  useEffect(() => {
    const t = MAP_TEMPLATES[0];
    if (t) setThumb(svgDataUrl(templateSvg(t)));
  }, []);

  const cards: Array<{ id: string; title: string; blurb: string; icon: string; preview: React.ReactNode; onClick: () => void }> = [
    {
      id: "image",
      title: tr("map.chooser.image.title"),
      blurb: tr("map.chooser.image.blurb"),
      icon: "image",
      preview: thumb ? <img src={thumb} alt="" className="h-full w-full object-cover" /> : null,
      onClick: () => onBase("image"),
    },
    {
      id: "world",
      title: tr("map.chooser.world.title"),
      blurb: tr("map.chooser.world.blurb"),
      icon: "globe",
      preview: <img src={svgUrl(recipeThumbSvg(STYLE_PRESETS[1].recipe))} alt="" className="h-full w-full object-cover" />,
      onClick: () => setTab("world"),
    },
    {
      id: "indoor",
      title: tr("map.chooser.indoor.title"),
      blurb: tr("map.chooser.indoor.blurb"),
      icon: "layout-dashboard",
      preview: indoorPreview ? <PlanPreview content={indoorPreview} className="h-full w-full" /> : null,
      onClick: () => onBase("indoor"),
    },
    {
      id: "templates",
      title: tr("map.chooser.templates"),
      blurb: tr("map.chooser.templates.blurb"),
      icon: "layout-template",
      preview: (
        <div className="grid h-full w-full grid-cols-2 gap-0.5 bg-black/40">
          {STYLE_PRESETS.slice(2, 4).map((p) => (
            <img key={p.id} src={svgUrl(recipeThumbSvg(p.recipe))} alt="" className="h-full w-full object-cover" />
          ))}
          {thumb && <img src={thumb} alt="" className="h-full w-full object-cover" />}
          {indoorPreview && <PlanPreview content={indoorPreview} className="h-full w-full" />}
        </div>
      ),
      onClick: () => setTab("indoor"),
    },
  ].filter((c) => allowImage || c.id !== "image");

  const tabs: Array<[ChooserTab, string]> = [
    ["indoor", tr("map.chooser.tab.indoor")],
    ...(allowImage ? ([["image", tr("map.chooser.tab.image")]] as Array<[ChooserTab, string]>) : []),
    ["world", tr("map.chooser.tab.world")],
  ];

  return (
    <div className="absolute inset-0 z-30 flex flex-col overflow-hidden bg-[color-mix(in_oklab,var(--tl-bg,#09080d)_86%,transparent)] text-fg backdrop-blur-md">
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4">
        {tab !== "home" && (
          <Button size="icon" variant="ghost" aria-label={tr("common.back")} onClick={() => setTab("home")}>
            <Icon name="arrow-left" size={16} />
          </Button>
        )}
        <Icon name="map" size={15} className="text-accent" />
        <span className="text-sm font-semibold">{tab === "home" ? tr("map.chooser.title") : tr("map.chooser.templates")}</span>
        {tab !== "home" && (
          <div className="ml-3 flex items-center gap-1 rounded-lg bg-white/5 p-0.5">
            {tabs.map(([id, label]) => (
              <button key={id} type="button" onClick={() => setTab(id)} className={cn("h-7 rounded-md px-2.5 text-xs font-medium transition", tab === id ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}>
                {label}
              </button>
            ))}
          </div>
        )}
        <div className="flex-1" />
        {onClose && (
          <Button size="icon" variant="ghost" aria-label={tr("common.close")} onClick={onClose}>
            <Icon name="x" size={16} />
          </Button>
        )}
      </header>

      {tab === "home" && (
        <div className="min-h-0 flex-1 overflow-y-auto p-5 scrollbar-thin">
          <div className="mx-auto grid max-w-5xl grid-cols-[repeat(auto-fill,minmax(210px,1fr))] gap-4">
            {cards.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={c.onClick}
                className="group flex flex-col overflow-hidden rounded-2xl border border-line bg-white/[0.04] text-left shadow-xl transition hover:-translate-y-0.5 hover:border-accent/50"
              >
                <div className="aspect-[16/10] w-full overflow-hidden bg-black/30">{c.preview}</div>
                <div className="flex items-start gap-2.5 p-3">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-accent/15 text-accent">
                    <Icon name={c.icon} size={16} />
                  </span>
                  <div className="min-w-0">
                    <div className="text-sm font-semibold">{c.title}</div>
                    <div className="mt-0.5 text-xs leading-snug text-muted">{c.blurb}</div>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      )}
      {tab === "indoor" && (
        <div className="min-h-0 flex-1 overflow-y-auto p-4 scrollbar-thin">
          <IndoorGrid onPick={onIndoorTemplate} />
        </div>
      )}
      {tab === "world" && (
        <div className="min-h-0 flex-1 overflow-y-auto p-4 scrollbar-thin">
          <p className="mb-3 text-xs text-muted">{tr("map.chooser.worldHint")}</p>
          <PresetGrid onPick={onWorldPreset} />
        </div>
      )}
      {tab === "image" && (
        <div className="relative min-h-0 flex-1">
          <TemplatePicker embedded onPick={onImageTemplate} />
        </div>
      )}
    </div>
  );
}
