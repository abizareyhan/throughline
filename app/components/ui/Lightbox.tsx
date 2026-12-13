// Full-screen image viewer shared by card covers, gallery blocks and the public wiki: ←/→ and
// Home/End to move, Esc to close (focus stays inside while open), swipe on touch screens, and a
// thumbnail strip when there's more than one image. `actions` renders buttons for the current image.
import { Dialog as D } from "radix-ui";
import { useEffect, useRef } from "react";
import { useT } from "~/i18n/react";
import { cn } from "./cn";
import { Icon } from "./Icon";

export interface LightboxImage {
  url: string;
  alt?: string;
  caption?: string;
  /** Small label above the caption (e.g. a look's name). */
  label?: string;
}

export function Lightbox({
  images,
  index,
  onIndexChange,
  onClose,
  actions,
}: {
  images: LightboxImage[];
  /** Open at this image; null = closed. */
  index: number | null;
  onIndexChange: (i: number) => void;
  onClose: () => void;
  actions?: (image: LightboxImage, index: number) => React.ReactNode;
}) {
  const t = useT();
  const open = index != null && !!images[index];
  const i = open ? index! : 0;
  const cur = images[i];
  const many = images.length > 1;
  const go = (n: number) => onIndexChange((n + images.length) % images.length);
  const swipe = useRef<number | null>(null);
  const strip = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (open) strip.current?.querySelector<HTMLElement>(`[data-i="${i}"]`)?.scrollIntoView({ inline: "center", block: "nearest" });
  }, [open, i]);

  return (
    <D.Root open={open} onOpenChange={(o) => !o && onClose()}>
      <D.Portal>
        <D.Overlay data-privacy-ignore className="fixed inset-0 z-[70] bg-black/90 backdrop-blur-md animate-fade-in" />
        <D.Content
          data-privacy-ignore
          aria-describedby={undefined}
          className="fixed inset-0 z-[70] flex flex-col items-center justify-center gap-3 p-4 text-white outline-none sm:p-8"
          onKeyDown={(e) => {
            if (!many) return;
            if (e.key === "ArrowLeft") go(i - 1);
            else if (e.key === "ArrowRight") go(i + 1);
            else if (e.key === "Home") onIndexChange(0);
            else if (e.key === "End") onIndexChange(images.length - 1);
            else return;
            e.preventDefault();
          }}
          onPointerDown={(e) => {
            if (e.pointerType !== "mouse") swipe.current = e.clientX;
          }}
          onPointerUp={(e) => {
            const start = swipe.current;
            swipe.current = null;
            if (start == null || !many) return;
            const dx = e.clientX - start;
            if (Math.abs(dx) > 50) go(dx < 0 ? i + 1 : i - 1);
          }}
          onClick={(e) => e.target === e.currentTarget && onClose()}
        >
          <D.Title className="sr-only">{cur?.label || cur?.caption || t("common.imageOf", { n: i + 1, count: images.length })}</D.Title>
          {cur && (
            <>
              <div className="relative flex min-h-0 w-full flex-1 items-center justify-center" onClick={(e) => e.target === e.currentTarget && onClose()}>
                <img key={cur.url} src={cur.url} alt={cur.alt || cur.caption || cur.label || ""} className="max-h-full max-w-full rounded-lg object-contain shadow-2xl animate-fade-in" draggable={false} />
                {many && (
                  <>
                    <NavButton side="left" label={t("common.previous")} onClick={() => go(i - 1)} />
                    <NavButton side="right" label={t("common.next")} onClick={() => go(i + 1)} />
                  </>
                )}
              </div>
              <div className="flex max-w-full flex-wrap items-center justify-center gap-2 text-sm">
                {many && <span className="rounded-full bg-white/10 px-2.5 py-0.5 font-mono text-xs tabular-nums text-white/70">{i + 1} / {images.length}</span>}
                {cur.label && <span className="font-medium text-white/95">{cur.label}</span>}
                {cur.caption && <span className="max-w-[60ch] text-white/75">{cur.caption}</span>}
                {actions?.(cur, i)}
              </div>
              {many && (
                <div ref={strip} className="flex max-w-full shrink-0 gap-1.5 overflow-x-auto px-1 pb-1 scrollbar-thin">
                  {images.map((im, n) => (
                    <button
                      key={`${im.url}-${n}`}
                      data-i={n}
                      type="button"
                      aria-label={t("common.imageOf", { n: n + 1, count: images.length })}
                      aria-current={n === i || undefined}
                      onClick={() => onIndexChange(n)}
                      className={cn("h-12 w-16 shrink-0 overflow-hidden rounded-md border-2 transition", n === i ? "border-white" : "border-transparent opacity-50 hover:opacity-90")}
                    >
                      <img src={im.url} alt="" className="h-full w-full object-cover" loading="lazy" draggable={false} />
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
          <D.Close aria-label={t("common.close")} className="absolute top-3 right-3 grid h-9 w-9 place-items-center rounded-full bg-white/10 text-white/90 hover:bg-white/20">
            <Icon name="x" size={18} />
          </D.Close>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}

function NavButton({ side, label, onClick }: { side: "left" | "right"; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn(
        "absolute top-1/2 grid h-10 w-10 -translate-y-1/2 place-items-center rounded-full bg-black/50 text-white/90 backdrop-blur hover:bg-black/80",
        side === "left" ? "left-1 sm:left-3" : "right-1 sm:right-3",
      )}
    >
      <Icon name={side === "left" ? "chevron-left" : "chevron-right"} size={20} />
    </button>
  );
}
