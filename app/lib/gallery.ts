// Gallery block settings with defaults, shared by the card editor and the public wiki.
import type { GalleryAspect, GalleryBlockData, GalleryBlockItem, GalleryLayout } from "./types";

export interface GallerySettings {
  layout: GalleryLayout;
  columns: number;
  gap: "sm" | "md" | "lg";
  aspect: GalleryAspect;
  fit: "cover" | "contain";
  captions: "below" | "overlay" | "hidden";
  items: GalleryBlockItem[];
}

/** Fills in defaults; the retired "carousel" layout reads as a filmstrip. */
export function gallerySettings(data: Partial<GalleryBlockData> | null | undefined): GallerySettings {
  const d = (data ?? {}) as Partial<GalleryBlockData>;
  const raw = (d as { layout?: string }).layout;
  const layout: GalleryLayout = raw === "masonry" || raw === "filmstrip" ? raw : raw === "carousel" ? "filmstrip" : "grid";
  return {
    layout,
    columns: Math.max(0, Math.min(6, Math.round(d.columns ?? 0))),
    gap: d.gap ?? "md",
    aspect: d.aspect ?? "landscape",
    fit: d.fit ?? "cover",
    captions: d.captions ?? "below",
    items: (d.items ?? []).filter((it) => it && typeof it.url === "string" && it.url),
  };
}

export const GALLERY_ASPECT_CLASS: Record<GalleryAspect, string> = {
  square: "aspect-square",
  landscape: "aspect-[4/3]",
  portrait: "aspect-[3/4]",
  wide: "aspect-video",
  original: "",
};

export const GALLERY_GAP_CLASS: Record<GallerySettings["gap"], string> = { sm: "gap-1.5", md: "gap-3", lg: "gap-5" };

/** Grid / masonry column classes: a fixed count, or fit to the container width. */
export function galleryColumnsClass(layout: GalleryLayout, columns: number) {
  const fixed: Record<number, [string, string]> = {
    1: ["grid-cols-1", "columns-1"],
    2: ["grid-cols-2", "columns-2"],
    3: ["grid-cols-2 @md:grid-cols-3", "columns-2 @md:columns-3"],
    4: ["grid-cols-2 @md:grid-cols-4", "columns-2 @md:columns-4"],
    5: ["grid-cols-3 @lg:grid-cols-5", "columns-3 @lg:columns-5"],
    6: ["grid-cols-3 @lg:grid-cols-6", "columns-3 @lg:columns-6"],
  };
  const auto: [string, string] = ["grid-cols-2 @lg:grid-cols-3 @2xl:grid-cols-4", "columns-2 @lg:columns-3 @2xl:columns-4"];
  const [grid, masonry] = fixed[columns] ?? auto;
  return layout === "masonry" ? masonry : grid;
}
