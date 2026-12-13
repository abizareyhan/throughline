import { useEffect, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { MediaPicker, type PickedMedia } from "~/features/world-settings/MediaPicker";
import type { Translator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { GENRES, MAP_TEMPLATES, svgDataUrl, templateSvg, type MapTemplate } from "./templates";
import type { MapBackground } from "./types";

/** Natural size of an image URL (SVGs without an intrinsic size fall back to 1600×1000). */
export function measureImage(url: string): Promise<{ width: number; height: number }> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth,
        h = img.naturalHeight;
      resolve(w >= 50 && h >= 50 ? { width: w, height: h } : { width: 1600, height: 1000 });
    };
    img.onerror = () => resolve({ width: 1600, height: 1000 });
    img.src = url;
  });
}

/** Upload a generated template as a world media file and return it as a map background. */
export async function uploadTemplate(ws: ReturnType<typeof useWorkspace>, t: MapTemplate): Promise<MapBackground> {
  const svg = templateSvg(t);
  const form = new FormData();
  form.append("file", new File([svg], `${t.id}.svg`, { type: "image/svg+xml" }));
  form.append("tags", "map,template");
  const res = await ws.api<{ url: string }>("media", { form });
  return { url: res.url, width: t.width, height: t.height };
}

/** Translated genre name ("Sci-Fi" → key map.genre.scifi); unknown genres stay as they are. */
export const genreLabel = (t: Translator, g: string) => t.dyn(`map.genre.${g.toLowerCase().replace(/[^a-z]/g, "")}`, undefined, g);

/** "Select Template" panel: genre filter · Upload Your Own · generated templates · big preview. */
export function TemplatePicker({ onPick, onClose, embedded }: { onPick: (bg: MapBackground) => void | Promise<void>; onClose?: () => void; embedded?: boolean }) {
  const ws = useWorkspace();
  const tr = useT();
  const nameOf = (x: MapTemplate) => tr.dyn(`map.imageTpl.${x.id}.name`, undefined, x.name);
  const blurbOf = (x: MapTemplate) => tr.dyn(`map.imageTpl.${x.id}.blurb`, undefined, x.blurb);
  const scaleOf = (x: MapTemplate) => tr.dyn(`map.scale.${x.scale}`, undefined, x.scale);
  const genresOf = (x: MapTemplate, sep: string) => x.genres.map((g) => genreLabel(tr, g)).join(sep) || tr("map.tpl.anyGenre");
  const [genre, setGenre] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);

  // Generate thumbnails progressively so the panel opens instantly.
  useEffect(() => {
    let alive = true;
    let i = 0;
    let timer = 0;
    const next = () => {
      if (!alive || i >= MAP_TEMPLATES.length) return;
      const t = MAP_TEMPLATES[i++];
      const url = svgDataUrl(templateSvg(t));
      setThumbs((p) => ({ ...p, [t.id]: url }));
      timer = window.setTimeout(next, 10);
    };
    timer = window.setTimeout(next, 20);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, []);

  const list = MAP_TEMPLATES.filter((t) => !genre || !t.genres.length || t.genres.includes(genre));
  const preview = previewId ? MAP_TEMPLATES.find((t) => t.id === previewId) ?? null : null;

  const use = async (t: MapTemplate) => {
    setBusy(true);
    try {
      await onPick(await uploadTemplate(ws, t));
    } catch {
      /* ws.api already toasted */
    } finally {
      setBusy(false);
    }
  };

  const useMedia = async (m: PickedMedia) => {
    setBusy(true);
    try {
      await onPick({ url: m.url, ...(await measureImage(m.url)) });
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={cn("absolute inset-0 flex flex-col overflow-hidden", !embedded && "z-30 bg-[color-mix(in_oklab,var(--tl-bg,#09080d)_84%,transparent)] text-fg backdrop-blur-md")}>
      {!embedded && (
        <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line px-4">
          <Icon name="map" size={15} className="text-accent" />
          <span className="text-sm font-semibold">{tr("map.tpl.title")}</span>
          <div className="flex-1" />
          {onClose && (
            <Button size="icon" variant="ghost" aria-label={tr("common.close")} onClick={onClose}>
              <Icon name="x" size={16} />
            </Button>
          )}
        </header>
      )}
      <div className="flex shrink-0 flex-wrap items-center gap-1.5 px-4 py-2.5">
        <span className="mr-1 text-xs text-muted">{tr("map.tpl.filterGenre")}</span>
        {[null, ...GENRES].map((g) => (
          <button
            key={g ?? "all"}
            type="button"
            onClick={() => setGenre(g)}
            className={cn(
              "h-7 rounded-full border px-3 text-xs transition",
              genre === g ? "border-accent/50 bg-accent/15 text-fg" : "border-line text-fg/70 hover:bg-white/5 hover:text-fg",
            )}
          >
            {g ? genreLabel(tr, g) : tr("common.all")}
          </button>
        ))}
      </div>

      {preview ? (
        <div className="grid min-h-0 flex-1 grid-cols-[104px_1fr] gap-3 px-4 pb-4">
          <div className="min-h-0 space-y-2 overflow-y-auto pr-1 scrollbar-thin">
            {list.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setPreviewId(t.id)}
                className={cn(
                  "block aspect-[16/10] w-full overflow-hidden rounded-lg border bg-black/30 transition",
                  t.id === preview.id ? "border-accent ring-1 ring-accent" : "border-line opacity-75 hover:opacity-100",
                )}
                aria-label={nameOf(t)}
              >
                {thumbs[t.id] && <img src={thumbs[t.id]} alt={nameOf(t)} className="h-full w-full object-cover" />}
              </button>
            ))}
          </div>
          <div className="flex min-h-0 flex-col gap-3">
            <div className="relative min-h-0 flex-1 overflow-hidden rounded-xl border border-line bg-black/40">
              {thumbs[preview.id] ? (
                <img src={thumbs[preview.id]} alt={nameOf(preview)} className="absolute inset-0 h-full w-full object-contain" />
              ) : (
                <div className="grid h-full place-items-center text-muted">
                  <Icon name="loader-circle" className="animate-spin" />
                </div>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="ghost" size="sm" onClick={() => setPreviewId(null)}>
                <Icon name="arrow-left" size={14} /> {tr("map.tpl.allTemplates")}
              </Button>
              <div className="min-w-0">
                <div className="text-sm font-semibold">
                  {nameOf(preview)} <span className="font-normal text-muted">({scaleOf(preview)})</span>
                </div>
                <div className="truncate text-xs text-muted">
                  {blurbOf(preview)} · {genresOf(preview, ", ")}
                </div>
              </div>
              <div className="flex-1" />
              <Button variant="primary" onClick={() => use(preview)} disabled={busy}>
                {busy ? <Icon name="loader-circle" size={15} className="animate-spin" /> : <Icon name="check" size={15} />}
                {tr("map.tpl.use")}
              </Button>
            </div>
          </div>
        </div>
      ) : (
        <div className="grid min-h-0 flex-1 auto-rows-min grid-cols-[repeat(auto-fill,minmax(180px,1fr))] gap-3 overflow-y-auto px-4 pb-4 scrollbar-thin">
          <MediaPicker
            align="start"
            onSelect={useMedia}
            trigger={
              <button
                type="button"
                className="flex aspect-[16/10] flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-white/20 bg-white/[0.03] text-sm text-fg/85 transition hover:border-accent/50 hover:bg-white/[0.06]"
              >
                <Icon name="upload" size={20} className="text-accent" />
                {tr("map.tpl.upload")}
                <span className="px-4 text-center text-[11px] text-muted">{tr("map.tpl.uploadHint")}</span>
              </button>
            }
          />
          {list.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setPreviewId(t.id)}
              className="group flex flex-col overflow-hidden rounded-xl border border-line bg-white/[0.03] text-left transition hover:border-accent/50"
            >
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-black/30">
                {thumbs[t.id] ? (
                  <img src={thumbs[t.id]} alt={nameOf(t)} className="h-full w-full object-cover transition group-hover:scale-[1.03]" />
                ) : (
                  <div className="grid h-full place-items-center text-muted">
                    <Icon name="loader-circle" size={16} className="animate-spin" />
                  </div>
                )}
              </div>
              <div className="px-2.5 py-2">
                <div className="truncate text-[13px] font-medium">
                  {nameOf(t)} <span className="text-xs font-normal text-muted">({scaleOf(t)})</span>
                </div>
                <div className="truncate text-[11px] text-muted">{genresOf(t, " · ")}</div>
              </div>
            </button>
          ))}
        </div>
      )}
      {busy && (
        <div className="absolute inset-0 z-10 grid place-items-center bg-black/40">
          <div className="panel-raised flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm">
            <Icon name="loader-circle" size={15} className="animate-spin" /> {tr("map.tpl.setting")}
          </div>
        </div>
      )}
    </div>
  );
}
