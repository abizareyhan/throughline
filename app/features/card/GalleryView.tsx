// How a gallery block looks — shared by the card editor (which adds edit controls through the
// `overlay` / `caption` / `tileProps` slots) and the public wiki. Colours come from currentColor so
// it sits on any theme (workspace or wiki).
import { useState } from "react";
import { Lightbox, type LightboxImage } from "~/components/ui/Lightbox";
import { cn } from "~/components/ui/cn";
import { GALLERY_ASPECT_CLASS, GALLERY_GAP_CLASS, galleryColumnsClass, type GallerySettings } from "~/lib/gallery";
import type { GalleryBlockItem } from "~/lib/types";

export interface GalleryViewProps {
  settings: GallerySettings;
  /** Absolutely positioned controls inside a tile (edit mode). */
  overlay?: (item: GalleryBlockItem, index: number) => React.ReactNode;
  /** Replaces the caption under a tile (edit mode: an input). */
  caption?: (item: GalleryBlockItem, index: number) => React.ReactNode;
  /** Extra props per tile, e.g. drag-and-drop handlers. */
  tileProps?: (item: GalleryBlockItem, index: number) => React.HTMLAttributes<HTMLElement> & { "data-over"?: string };
  /** Buttons for the image shown in the lightbox. */
  lightboxActions?: (item: GalleryBlockItem, index: number) => React.ReactNode;
}

export function GalleryView({ settings, overlay, caption, tileProps, lightboxActions }: GalleryViewProps) {
  const { layout, items, captions } = settings;
  const [open, setOpen] = useState<number | null>(null);
  const [hero, setHero] = useState(0);
  const heroIndex = Math.min(hero, Math.max(0, items.length - 1));
  const images: LightboxImage[] = items.map((it) => ({ url: it.url, alt: it.alt, caption: it.caption }));
  const gap = GALLERY_GAP_CLASS[settings.gap];

  const tile = (it: GalleryBlockItem, i: number, aspect: string, extra?: string) => (
    <Tile key={it.id} item={it} index={i} settings={settings} aspect={aspect} className={extra} onOpen={() => setOpen(i)} overlay={overlay} caption={caption} tileProps={tileProps} />
  );

  return (
    <>
      {layout === "grid" && <div className={cn("grid", gap, galleryColumnsClass("grid", settings.columns))}>{items.map((it, i) => tile(it, i, GALLERY_ASPECT_CLASS[settings.aspect]))}</div>}

      {layout === "masonry" && (
        <div className={cn(galleryColumnsClass("masonry", settings.columns), gap, settings.gap === "sm" ? "[&>*]:mb-1.5" : settings.gap === "lg" ? "[&>*]:mb-5" : "[&>*]:mb-3")}>
          {items.map((it, i) => tile(it, i, "", "break-inside-avoid"))}
        </div>
      )}

      {layout === "filmstrip" && items[heroIndex] && (
        <div className="space-y-2">
          <button
            type="button"
            onClick={() => setOpen(heroIndex)}
            className="relative block w-full overflow-hidden rounded-xl border border-current/10 bg-current/[0.04]"
          >
            <img src={items[heroIndex].url} alt={items[heroIndex].alt || items[heroIndex].caption || ""} className="mx-auto max-h-[480px] w-auto max-w-full object-contain" />
            {captions !== "hidden" && items[heroIndex].caption && (
              <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-3 pt-6 pb-2 text-left text-xs text-white">{items[heroIndex].caption}</span>
            )}
          </button>
          <div className={cn("flex overflow-x-auto pb-1 scrollbar-thin", settings.gap === "lg" ? "gap-3" : "gap-1.5")}>
            {items.map((it, i) => (
              <button
                key={it.id}
                type="button"
                aria-current={i === heroIndex || undefined}
                onClick={() => setHero(i)}
                className={cn(
                  "relative h-16 shrink-0 overflow-hidden rounded-lg border-2 transition",
                  settings.aspect === "portrait" ? "w-12" : settings.aspect === "square" ? "w-16" : "w-24",
                  i === heroIndex ? "border-current/60" : "border-transparent opacity-60 hover:opacity-100",
                )}
              >
                <img src={it.url} alt="" loading="lazy" className="h-full w-full object-cover" style={focusStyle(it)} />
              </button>
            ))}
          </div>
        </div>
      )}

      <Lightbox
        images={images}
        index={open}
        onIndexChange={setOpen}
        onClose={() => setOpen(null)}
        actions={lightboxActions ? (_im, i) => lightboxActions(items[i], i) : undefined}
      />
    </>
  );
}

const focusStyle = (it: GalleryBlockItem) => (it.focus ? { objectPosition: `${it.focus.x}% ${it.focus.y}%` } : undefined);

function Tile({
  item,
  index,
  settings,
  aspect,
  className,
  onOpen,
  overlay,
  caption,
  tileProps,
}: {
  item: GalleryBlockItem;
  index: number;
  settings: GallerySettings;
  aspect: string;
  className?: string;
  onOpen: () => void;
  overlay?: GalleryViewProps["overlay"];
  caption?: GalleryViewProps["caption"];
  tileProps?: GalleryViewProps["tileProps"];
}) {
  const contain = settings.fit === "contain" && !!aspect;
  const extra = tileProps?.(item, index) ?? {};
  const edited = caption?.(item, index);
  return (
    <figure {...extra} className={cn("group/tile relative overflow-hidden rounded-xl border border-current/10 bg-current/[0.04]", className, extra.className)}>
      <div className={cn("relative overflow-hidden", aspect)}>
        <button type="button" onClick={onOpen} className="block h-full w-full cursor-zoom-in" aria-label={item.alt || item.caption || undefined}>
          <img
            src={item.url}
            alt={item.alt || item.caption || ""}
            loading="lazy"
            draggable={false}
            className={cn("w-full transition-transform duration-300", aspect ? "h-full" : "h-auto", contain ? "object-contain" : "object-cover group-hover/tile:scale-[1.03]")}
            style={focusStyle(item)}
          />
        </button>
        {settings.captions === "overlay" && item.caption && !edited && (
          <figcaption className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent px-2.5 pt-6 pb-1.5 text-[11px] text-white">{item.caption}</figcaption>
        )}
        {overlay?.(item, index)}
      </div>
      {edited ?? (settings.captions === "below" && item.caption ? <figcaption className="px-2 py-1.5 text-center text-[11px] opacity-70">{item.caption}</figcaption> : null)}
    </figure>
  );
}
