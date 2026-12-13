import { useRef, useState } from "react";
import { toast } from "sonner";
import * as Y from "yjs";
import { useYMapValue } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MediaPicker, uploadMedia } from "~/features/world-settings/MediaPicker";
import { Segmented } from "~/features/world-settings/shared";
import { useT } from "~/i18n/react";
import { gallerySettings, type GallerySettings } from "~/lib/gallery";
import { newId } from "~/lib/ids";
import { looksOf, normalizeLooks } from "~/lib/looks";
import type { CardAppearance, GalleryAspect, GalleryBlockData, GalleryBlockItem, TemporalValue } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { GalleryView } from "./GalleryView";

/**
 * A gallery block: images in a grid, masonry or filmstrip, customised from the Display menu. Edit
 * mode adds several images at once (or drop files onto it), drag tiles to reorder, a focal point,
 * caption and alt text per image, and "Use as a look" to put an image on the card's cover.
 */
export function GalleryBody({
  data,
  readOnly,
  update,
  meta,
}: {
  data: Partial<GalleryBlockData> | undefined;
  readOnly?: boolean;
  update: (patch: Partial<GalleryBlockData>) => void;
  /** The card's collab meta — gallery images can become cover looks. */
  meta?: Y.Map<any> | null;
}) {
  const t = useT();
  const ws = useWorkspace();
  const settings = gallerySettings(data);
  const { items } = settings;
  const latest = useRef(items);
  latest.current = items;
  const [focusing, setFocusing] = useState<string | null>(null);
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<{ id: string; after: boolean } | null>(null);
  const [fileOver, setFileOver] = useState(false);
  const [busy, setBusy] = useState(false);

  const [appearances] = useYMapValue<CardAppearance[]>(meta, "appearances", []);
  const [coverUrl] = useYMapValue<string | null>(meta, "coverUrl", null);
  const lookUrls = new Set(meta ? looksOf({ appearances, coverUrl }).map((a) => a.url) : []);

  const setItems = (next: GalleryBlockItem[]) => update({ items: next });
  const add = (urls: string[]) => setItems([...latest.current, ...urls.map((url) => ({ id: newId(), url }))]);
  const patchItem = (id: string, patch: Partial<GalleryBlockItem>) => setItems(latest.current.map((it) => (it.id === id ? { ...it, ...patch } : it)));
  const remove = (id: string) => {
    const at = latest.current.findIndex((it) => it.id === id);
    const gone = latest.current[at];
    if (!gone) return;
    setItems(latest.current.filter((it) => it.id !== id));
    toast(t("card.gallery.removed"), {
      action: { label: t("common.undo"), onClick: () => setItems([...latest.current.slice(0, at), gone, ...latest.current.slice(at)]) },
    });
  };
  const move = (id: string, targetId: string, after: boolean) => {
    if (id === targetId) return;
    const rest = latest.current.filter((it) => it.id !== id);
    const moving = latest.current.find((it) => it.id === id);
    const at = rest.findIndex((it) => it.id === targetId);
    if (!moving || at < 0) return;
    setItems([...rest.slice(0, at + (after ? 1 : 0)), moving, ...rest.slice(at + (after ? 1 : 0))]);
  };

  /** Add the image to the card's looks, or take it back out. */
  const toggleLook = (item: GalleryBlockItem) => {
    if (!meta) return;
    const src = { appearances: meta.get("appearances") as CardAppearance[] | undefined, coverTemporal: meta.get("coverTemporal") as TemporalValue[] | undefined, coverUrl: meta.get("coverUrl") as string | null, coverFocus: meta.get("coverFocus") };
    const looks = looksOf(src);
    const existing = looks.find((a) => a.url === item.url);
    const next = existing ? looks.filter((a) => a.id !== existing.id) : [...looks, { id: newId(), url: item.url, label: item.caption ?? "", isDefault: !looks.length, focus: item.focus ?? null }];
    const n = normalizeLooks({ appearances: next, coverTemporal: src.coverTemporal });
    meta.doc?.transact(() => {
      meta.set("appearances", n.appearances);
      meta.set("coverTemporal", n.coverTemporal);
      meta.set("coverUrl", n.coverUrl);
      meta.set("coverFocus", n.coverFocus);
    });
    toast.success(existing ? t("card.gallery.lookRemoved") : t("card.gallery.lookAdded"));
  };

  const dropFiles = async (files: FileList) => {
    const images = Array.from(files).filter((f) => f.type.startsWith("image/"));
    if (!images.length) return void toast.error(t("card.gallery.onlyImages"));
    setBusy(true);
    try {
      add((await uploadMedia(ws.world.id, images)).map((m) => m.url));
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (readOnly) {
    if (!items.length) return <div className="rounded-xl border border-dashed border-line p-6 text-center text-xs text-muted">{t("card.blocks.noMedia")}</div>;
    return <GalleryView settings={settings} />;
  }

  const picker = (trigger: React.ReactNode) => <MediaPicker accept="image" onSelectMany={(list) => add(list.map((m) => m.url))} trigger={trigger} />;
  const canFocus = settings.fit === "cover" && ((settings.layout === "grid" && settings.aspect !== "original") || settings.layout === "filmstrip");

  return (
    <div
      className="relative space-y-2"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setFileOver(true);
      }}
      onDragLeave={(e) => !e.currentTarget.contains(e.relatedTarget as Node | null) && setFileOver(false)}
      onDrop={(e) => {
        if (!e.dataTransfer.files.length) return;
        e.preventDefault();
        setFileOver(false);
        void dropFiles(e.dataTransfer.files);
      }}
    >
      {items.length > 0 && (
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="text-muted">{t("card.gallery.count", { count: items.length })}</span>
          <div className="flex items-center gap-1">
            <DisplayMenu settings={settings} update={update} />
            {picker(
              <button type="button" className="flex h-7 items-center gap-1.5 rounded-md bg-white/10 px-2.5 text-fg hover:bg-white/15">
                <Icon name="plus" size={13} /> {t("card.gallery.addImages")}
              </button>,
            )}
          </div>
        </div>
      )}

      {items.length === 0 ? (
        picker(
          <button
            type="button"
            className="flex h-32 w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-muted transition hover:border-fg/30 hover:bg-white/5 hover:text-fg"
          >
            <Icon name={busy ? "loader-circle" : "images"} size={22} className={cn("text-muted/70", busy && "animate-spin")} />
            <span className="text-xs font-medium">{busy ? t("card.gallery.uploading") : t("card.gallery.empty")}</span>
          </button>,
        )
      ) : (
        <GalleryView
          settings={settings}
          tileProps={(it) => ({
            draggable: focusing !== it.id,
            onDragStart: (e) => {
              setDragId(it.id);
              e.dataTransfer.setData("application/x-tl-gallery-item", it.id);
              e.dataTransfer.effectAllowed = "move";
            },
            onDragEnd: () => {
              setDragId(null);
              setOver(null);
            },
            onDragOver: (e) => {
              if (!dragId || dragId === it.id) return;
              e.preventDefault();
              e.stopPropagation();
              const r = e.currentTarget.getBoundingClientRect();
              const after = settings.layout === "masonry" ? e.clientY > r.top + r.height / 2 : e.clientX > r.left + r.width / 2;
              if (over?.id !== it.id || over.after !== after) setOver({ id: it.id, after });
            },
            onDrop: (e) => {
              if (!dragId) return;
              e.preventDefault();
              e.stopPropagation();
              if (over) move(dragId, over.id, over.after);
              setDragId(null);
              setOver(null);
            },
            className: cn(
              "cursor-grab active:cursor-grabbing",
              dragId === it.id && "opacity-40",
              over?.id === it.id && (over.after ? "ring-2 ring-accent ring-offset-2 ring-offset-transparent [box-shadow:4px_0_0_0_var(--color-accent)]" : "ring-2 ring-accent"),
            ),
          })}
          overlay={(it) =>
            focusing === it.id ? (
              <FocusPicker item={it} onPick={(focus) => (patchItem(it.id, { focus }), setFocusing(null))} onCancel={() => setFocusing(null)} />
            ) : (
              <>
                {lookUrls.has(it.url) && (
                  <span className="pointer-events-none absolute top-1.5 left-1.5 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-white">
                    <Icon name="layers" size={10} /> {t("card.gallery.lookBadge")}
                  </span>
                )}
                <div className="absolute top-1.5 right-1.5 flex items-center gap-1 opacity-0 transition-opacity group-hover/tile:opacity-100 focus-within:opacity-100">
                  {meta && (
                    <TileButton label={lookUrls.has(it.url) ? t("card.gallery.isLook") : t("card.gallery.useAsLook")} active={lookUrls.has(it.url)} onClick={() => toggleLook(it)} icon="layers" />
                  )}
                  {canFocus && <TileButton label={t("card.gallery.focus")} onClick={() => setFocusing(it.id)} icon="crosshair" />}
                  <DetailsButton item={it} onChange={(patch) => patchItem(it.id, patch)} />
                  <TileButton label={t("common.remove")} onClick={() => remove(it.id)} icon="trash-2" danger />
                </div>
              </>
            )
          }
          caption={
            settings.captions === "below"
              ? (it) => (
                  <input
                    value={it.caption ?? ""}
                    onChange={(e) => patchItem(it.id, { caption: e.target.value })}
                    placeholder={t("card.gallery.captionPlaceholder")}
                    aria-label={t("card.gallery.caption")}
                    className="w-full bg-transparent px-2 py-1.5 text-center text-[11px] text-muted outline-none placeholder:text-muted/40 focus:text-fg"
                  />
                )
              : undefined
          }
          lightboxActions={
            meta
              ? (it) => (
                  <button
                    type="button"
                    onClick={() => toggleLook(it)}
                    className={cn("flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium", lookUrls.has(it.url) ? "bg-white/15 text-white" : "bg-white text-black hover:bg-white/90")}
                  >
                    <Icon name="layers" size={13} /> {lookUrls.has(it.url) ? t("card.gallery.isLook") : t("card.gallery.useAsLook")}
                  </button>
                )
              : undefined
          }
        />
      )}

      {(fileOver || busy) && items.length > 0 && (
        <div className="pointer-events-none absolute inset-0 z-10 grid place-items-center rounded-xl border-2 border-dashed border-accent bg-black/50 text-xs font-medium text-white">
          <span className="flex items-center gap-2">
            <Icon name={busy ? "loader-circle" : "upload"} size={15} className={busy ? "animate-spin" : undefined} /> {busy ? t("card.gallery.uploading") : t("card.gallery.dropToAdd")}
          </span>
        </div>
      )}
    </div>
  );
}

function TileButton({ label, icon, onClick, active, danger }: { label: string; icon: string; onClick: () => void; active?: boolean; danger?: boolean }) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        aria-pressed={active}
        onClick={onClick}
        className={cn(
          "grid h-6 w-6 place-items-center rounded-md bg-black/75 text-white/85 transition hover:text-white",
          active ? "bg-accent text-[var(--tl-on-accent,#0b0b10)] hover:text-[var(--tl-on-accent,#0b0b10)]" : danger ? "hover:bg-rose-600" : "hover:bg-black/95",
        )}
      >
        <Icon name={icon} size={12} />
      </button>
    </Tooltip>
  );
}

/** Caption and alt text for one image. */
function DetailsButton({ item, onChange }: { item: GalleryBlockItem; onChange: (patch: Partial<GalleryBlockItem>) => void }) {
  const t = useT();
  return (
    <Popover>
      <Tooltip content={t("card.gallery.details")}>
        <PopoverTrigger asChild>
          <button type="button" aria-label={t("card.gallery.details")} className="grid h-6 w-6 place-items-center rounded-md bg-black/75 text-white/85 transition hover:bg-black/95 hover:text-white">
            <Icon name="pencil" size={12} />
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" className="w-64 space-y-2.5 p-3" onClick={(e) => e.stopPropagation()}>
        <label className="block space-y-1 text-[11px] text-muted">
          <span>{t("card.gallery.caption")}</span>
          <Input value={item.caption ?? ""} onChange={(e) => onChange({ caption: e.target.value })} placeholder={t("card.gallery.captionPlaceholder")} className="h-8 text-xs" />
        </label>
        <label className="block space-y-1 text-[11px] text-muted">
          <span>{t("card.gallery.alt")}</span>
          <Input value={item.alt ?? ""} onChange={(e) => onChange({ alt: e.target.value })} placeholder={item.caption || t("card.gallery.altPlaceholder")} className="h-8 text-xs" />
          <span className="block text-[10px] text-muted/80">{t("card.gallery.altHint")}</span>
        </label>
      </PopoverContent>
    </Popover>
  );
}

/** Click the part of the image to keep in view when it's cropped to the gallery's shape. */
function FocusPicker({ item, onPick, onCancel }: { item: GalleryBlockItem; onPick: (focus: { x: number; y: number }) => void; onCancel: () => void }) {
  const t = useT();
  const fx = item.focus?.x ?? 50;
  const fy = item.focus?.y ?? 50;
  return (
    <div
      className="absolute inset-0 z-10 cursor-crosshair ring-2 ring-inset ring-accent"
      onClick={(e) => {
        const r = e.currentTarget.getBoundingClientRect();
        onPick({ x: Math.round(((e.clientX - r.left) / r.width) * 100), y: Math.round(((e.clientY - r.top) / r.height) * 100) });
      }}
      onKeyDown={(e) => e.key === "Escape" && onCancel()}
    >
      <span className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white bg-accent/40 shadow" style={{ left: `${fx}%`, top: `${fy}%` }} />
      <button
        type="button"
        autoFocus
        onClick={(e) => {
          e.stopPropagation();
          onCancel();
        }}
        className="absolute top-1.5 right-1.5 rounded-md bg-black/75 px-1.5 py-0.5 text-[10px] text-white"
      >
        {t("common.cancel")}
      </button>
      <span className="pointer-events-none absolute inset-x-0 bottom-0 bg-black/70 px-2 py-1 text-center text-[10px] text-white">{t("card.gallery.focusHint")}</span>
    </div>
  );
}

/** Layout, columns, tile shape, crop, captions and spacing. */
function DisplayMenu({ settings, update }: { settings: GallerySettings; update: (patch: Partial<GalleryBlockData>) => void }) {
  const t = useT();
  const row = "space-y-1.5";
  const label = "text-[11px] font-medium uppercase tracking-wide text-muted";
  const aspects: Array<{ value: GalleryAspect; label: string }> = [
    { value: "square", label: t("card.gallery.aspect.square") },
    { value: "landscape", label: "4:3" },
    { value: "portrait", label: "3:4" },
    { value: "wide", label: "16:9" },
    ...(settings.layout === "grid" ? [{ value: "original" as const, label: t("card.gallery.aspect.original") }] : []),
  ];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button type="button" className="flex h-7 items-center gap-1.5 rounded-md px-2 text-muted hover:bg-white/10 hover:text-fg">
          <Icon name="sliders-horizontal" size={13} /> {t("card.gallery.display")}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[300px] space-y-3.5 p-3">
        <div className={row}>
          <div className={label}>{t("card.gallery.layout")}</div>
          <Segmented
            value={settings.layout}
            onChange={(layout) => update({ layout })}
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            options={[
              { value: "grid", label: t("card.gallery.layout.grid"), icon: "layout-grid" },
              { value: "masonry", label: t("card.gallery.layout.masonry"), icon: "layout-dashboard" },
              { value: "filmstrip", label: t("card.gallery.layout.filmstrip"), icon: "film" },
            ]}
          />
        </div>
        {settings.layout !== "filmstrip" && (
          <div className={row}>
            <div className={label}>{t("card.gallery.columns")}</div>
            <Segmented
              value={String(settings.columns)}
              onChange={(c) => update({ columns: Number(c) })}
              className="w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1"
              options={[{ value: "0", label: t("card.gallery.columnsAuto") }, ...[1, 2, 3, 4, 5, 6].map((n) => ({ value: String(n), label: String(n) }))]}
            />
          </div>
        )}
        {settings.layout !== "masonry" && (
          <div className={row}>
            <div className={label}>{settings.layout === "filmstrip" ? t("card.gallery.thumbShape") : t("card.gallery.shape")}</div>
            <Segmented value={settings.layout === "filmstrip" && settings.aspect === "original" ? "landscape" : settings.aspect} onChange={(aspect) => update({ aspect })} className="w-full [&>button]:flex-1 [&>button]:justify-center [&>button]:px-1" options={aspects} />
          </div>
        )}
        {settings.layout === "grid" && settings.aspect !== "original" && (
          <div className={row}>
            <div className={label}>{t("card.gallery.fit")}</div>
            <Segmented
              value={settings.fit}
              onChange={(fit) => update({ fit })}
              className="w-full [&>button]:flex-1 [&>button]:justify-center"
              options={[
                { value: "cover", label: t("card.gallery.fit.cover") },
                { value: "contain", label: t("card.gallery.fit.contain") },
              ]}
            />
          </div>
        )}
        <div className={row}>
          <div className={label}>{t("card.gallery.captions")}</div>
          <Segmented
            value={settings.captions}
            onChange={(captions) => update({ captions })}
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            options={[
              { value: "below", label: t("card.gallery.captions.below") },
              { value: "overlay", label: t("card.gallery.captions.overlay") },
              { value: "hidden", label: t("card.gallery.captions.hidden") },
            ]}
          />
        </div>
        <div className={row}>
          <div className={label}>{t("card.gallery.gap")}</div>
          <Segmented
            value={settings.gap}
            onChange={(gap) => update({ gap })}
            className="w-full [&>button]:flex-1 [&>button]:justify-center"
            options={[
              { value: "sm", label: t("card.gallery.gap.sm") },
              { value: "md", label: t("card.gallery.gap.md") },
              { value: "lg", label: t("card.gallery.gap.lg") },
            ]}
          />
        </div>
      </PopoverContent>
    </Popover>
  );
}
