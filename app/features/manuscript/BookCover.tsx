import { cn } from "~/components/ui/cn";
import type { StoryCover } from "~/lib/types";

export const COVER_COLORS = ["#3b2a4d", "#1f3a4d", "#23412f", "#5a1f24", "#6b4a1f", "#2b2b30", "#0f2436", "#6a3252", "#c9b48a", "#e8e0cf"];
export const COVER_TEXTURES: Array<{ id: NonNullable<StoryCover["texture"]>; label: string }> = [
  { id: "none", label: "Smooth" },
  { id: "linen", label: "Linen" },
  { id: "leather", label: "Leather" },
  { id: "grain", label: "Grain" },
  { id: "dots", label: "Dots" },
];
export const COVER_STYLES: Array<{ id: StoryCover["style"]; label: string; icon: string }> = [
  { id: "hardcover", label: "Hardcover", icon: "book" },
  { id: "paperback", label: "Paperback", icon: "book-open" },
  { id: "paper", label: "Paper", icon: "file-text" },
];

/** Perceived luminance → pick a readable default text colour. */
export function isLight(hex: string | undefined) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return false;
  const n = parseInt(m[1], 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 150;
}

/** A book cover: hardcover (spine + board), paperback (crease) or paper (flat sheet). */
export function BookCover({
  cover,
  title,
  subtitle,
  author,
  className,
  compact,
}: {
  cover: StoryCover;
  title: string;
  subtitle?: string | null;
  author?: string | null;
  className?: string;
  compact?: boolean;
}) {
  const style = cover.style ?? "hardcover";
  const base = cover.color ?? (style === "paper" ? "#ece5d6" : "#3b2a4d");
  const light = cover.imageUrl ? false : isLight(base);
  const text = cover.textColor ?? (light ? "#2a2119" : "#f4efe6");
  const t = cover.title?.trim() || title;
  const sub = cover.subtitle?.trim() || subtitle || "";
  return (
    <div
      className={cn("qc-book relative aspect-[2/3] w-full select-none", `qc-${style}`, className)}
      style={{ ["--qc-color" as string]: base, color: text }}
    >
      <div className="qc-board absolute inset-0 overflow-hidden">
        {cover.imageUrl && <img src={cover.imageUrl} alt="" className="absolute inset-0 h-full w-full object-cover" draggable={false} />}
        {cover.imageUrl && <div className="absolute inset-0 bg-gradient-to-b from-black/45 via-black/5 to-black/55" />}
        {cover.texture && cover.texture !== "none" && <div className={cn("absolute inset-0", `qc-tex-${cover.texture}`)} />}
        {style !== "paper" && <div className="qc-spine absolute inset-y-0 left-0" />}
        <div className={cn("relative flex h-full flex-col items-center text-center", compact ? "px-3 py-4" : "px-[12%] py-[14%]", style !== "paper" && "pl-[16%]")}>
          {style === "hardcover" && !compact && <div className="mb-3 h-px w-10 bg-current opacity-40" />}
          <div className={cn("font-display leading-tight font-semibold [text-wrap:balance]", compact ? "text-sm" : "text-[clamp(1rem,1.9vw,1.6rem)]")}>{t}</div>
          {sub && <div className={cn("mt-2 italic opacity-80 [text-wrap:balance]", compact ? "text-[10px]" : "text-xs")}>{sub}</div>}
          <div className="flex-1" />
          {author && !compact && <div className="text-[11px] tracking-[0.2em] uppercase opacity-75">{author}</div>}
        </div>
      </div>
    </div>
  );
}
