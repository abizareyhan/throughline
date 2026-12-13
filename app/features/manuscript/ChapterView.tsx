// A styled chapter as readers see it (public reader + publish-mode preview).
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { ChapterStyle, StoryStyling } from "~/lib/types";
import { AudioButton, TiptapView } from "./render";
import type { TiptapJSON } from "./types";

export const READER_PALETTE: Array<{ id: string; label: string; bg: string; mode: "dark" | "light" }> = [
  { id: "ink", label: "Ink", bg: "#14110f", mode: "dark" },
  { id: "night", label: "Night", bg: "#0e1320", mode: "dark" },
  { id: "moss", label: "Moss", bg: "#111a14", mode: "dark" },
  { id: "wine", label: "Wine", bg: "#1c0f14", mode: "dark" },
  { id: "parchment", label: "Parchment", bg: "#f6f0e4", mode: "light" },
  { id: "linen", label: "Linen", bg: "#f2eee7", mode: "light" },
  { id: "mist", label: "Mist", bg: "#e7ecf0", mode: "light" },
  { id: "rose", label: "Rose", bg: "#f4e8e5", mode: "light" },
];

export const DEFAULT_READER_FONT = "EB Garamond";

export function resolveChapterTheme(style: ChapterStyle | undefined, story?: StoryStyling) {
  const s = style ?? {};
  return {
    mode: s.mode ?? story?.mode ?? "dark",
    font: s.font ?? story?.font ?? DEFAULT_READER_FONT,
    background: s.background ?? story?.background ?? null,
    readingMode: s.readingMode ?? story?.readingMode ?? "scroll",
    imagePosition: s.imagePosition ?? "top",
    titlePosition: s.titlePosition ?? "center",
  };
}

export interface ChapterLike {
  id?: string;
  title: string;
  style: ChapterStyle;
  imageUrl: string | null;
  audioUrl: string | null;
}

/** Root wrapper carrying reader colours for a chapter (used by the reader chrome too). */
export function readerRootProps(theme: ReturnType<typeof resolveChapterTheme>, extra?: string) {
  return {
    className: cn("qr-root", theme.mode === "light" && "qr-light", extra),
    style: {
      ...(theme.background ? { ["--qr-bg" as string]: theme.background } : {}),
      ["--qr-heading" as string]: `"${theme.font}", Georgia, serif`,
      fontFamily: `"${theme.font}", Georgia, serif`,
    } as React.CSSProperties,
  };
}

export function ChapterView({
  chapter,
  doc,
  number,
  storyStyling,
  cardLinks,
  footer,
  keyboard,
  fontScale = 1,
  className,
  notice,
  contentLang,
}: {
  chapter: ChapterLike;
  doc: TiptapJSON | null | undefined;
  number?: number;
  storyStyling?: StoryStyling;
  cardLinks?: Record<string, string>;
  footer?: ReactNode;
  keyboard?: boolean;
  fontScale?: number;
  className?: string;
  /** Shown between the title and the text (e.g. "not translated yet"). */
  notice?: ReactNode;
  /** `lang` of the text when it differs from the page's (a default-language fallback). */
  contentLang?: string;
}) {
  const t = resolveChapterTheme(chapter.style, storyStyling);
  const tr = useT();
  const root = readerRootProps(t, cn("h-full", className));
  const image = chapter.imageUrl && t.imagePosition !== "none" ? chapter.imageUrl : null;
  const header = (
    <header className={cn("mb-10", t.titlePosition === "center" ? "text-center" : "text-left")}>
      {number != null && (
        <div className="mb-3 text-[0.7em] tracking-[0.3em] uppercase" style={{ color: "var(--qr-muted)" }}>
          {tr("manuscript.reader.chapterNo", { n: number })}
        </div>
      )}
      <h1 className="text-[2.1em] leading-tight [text-wrap:balance]">{chapter.title}</h1>
      <div className={cn("mt-5 flex items-center gap-2", t.titlePosition === "center" ? "justify-center" : "justify-start")} style={{ color: "var(--qr-muted)" }}>
        <span className="h-px w-10 bg-current opacity-50" />
        {chapter.audioUrl && (
          <span className="flex items-center gap-1.5 text-[0.75em]">
            <AudioButton
              src={chapter.audioUrl}
              label={tr("manuscript.reader.chapterAudio")}
              className="grid h-7 w-7 place-items-center rounded-full bg-[color-mix(in_oklab,var(--qr-accent)_16%,transparent)] text-[var(--qr-accent)]"
            />
            {tr("manuscript.reader.chapterAudio")}
          </span>
        )}
        {chapter.audioUrl && <span className="h-px w-10 bg-current opacity-50" />}
      </div>
      {notice && <div className="mt-6">{notice}</div>}
    </header>
  );
  const body = (
    <div className="qr-prose" lang={contentLang}>
      {doc && (doc.content?.length ?? 0) > 0 ? <TiptapView doc={doc} cardLinks={cardLinks} audio animate /> : <p style={{ color: "var(--qr-muted)", textIndent: 0 }}>{tr("manuscript.reader.blank")}</p>}
    </div>
  );

  if (t.readingMode === "paged") {
    return (
      <div {...root} style={{ ...root.style, fontSize: `${16 * fontScale}px` }}>
        <div className="flex h-full flex-col">
          <PagedFrame keyboard={keyboard} resetKey={chapter.id ?? chapter.title}>
            {image && <img src={image} alt="" className="mb-8 max-h-[45%] w-full rounded-md object-cover" />}
            {header}
            {body}
          </PagedFrame>
          {footer && <div className="shrink-0 px-6 pb-4">{footer}</div>}
        </div>
      </div>
    );
  }

  const article = (
    <article className="mx-auto w-full max-w-[38em] px-6 py-16">
      {header}
      {body}
      {footer && <div className="mt-16">{footer}</div>}
    </article>
  );

  return (
    <div {...root} style={{ ...root.style, fontSize: `${16 * fontScale}px` }}>
      <div className="h-full overflow-y-auto scrollbar-thin">
        {image && t.imagePosition === "side" ? (
          <div className="grid min-h-full md:grid-cols-[minmax(0,42%)_1fr]">
            <div className="relative h-64 md:sticky md:top-0 md:h-screen">
              <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <div className="absolute inset-0 bg-gradient-to-t from-[var(--qr-bg)] via-transparent to-transparent md:bg-gradient-to-l" />
            </div>
            {article}
          </div>
        ) : (
          <>
            {image && (
              <div className="relative h-[42vh] min-h-56 w-full">
                <img src={image} alt="" className="absolute inset-0 h-full w-full object-cover" />
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[var(--qr-bg)]" />
              </div>
            )}
            {article}
          </>
        )}
      </div>
    </div>
  );
}

/** Paged reading: content flows into CSS columns and slides one page at a time. */
export function PagedFrame({ children, keyboard, resetKey }: { children: ReactNode; keyboard?: boolean; resetKey?: string }) {
  const outer = useRef<HTMLDivElement>(null);
  const track = useRef<HTMLDivElement>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [page, setPage] = useState(0);
  const [pages, setPages] = useState(1);
  const GAP = 80;

  useEffect(() => {
    const el = outer.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setBox({ w: el.clientWidth, h: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => setPage(0), [resetKey]);

  useEffect(() => {
    const measure = () => {
      const t = track.current;
      if (!t || !box.w) return;
      setPages(Math.max(1, Math.round((t.scrollWidth + GAP) / (box.w + GAP))));
    };
    measure();
    const id = setTimeout(measure, 400);
    document.fonts?.ready.then(measure).catch(() => {});
    const mo = new MutationObserver(measure);
    if (track.current) mo.observe(track.current, { childList: true, subtree: true, characterData: true });
    return () => {
      clearTimeout(id);
      mo.disconnect();
    };
  }, [box, children]);

  useEffect(() => setPage((p) => Math.min(p, pages - 1)), [pages]);

  const next = () => setPage((p) => Math.min(pages - 1, p + 1));
  const prev = () => setPage((p) => Math.max(0, p - 1));
  const t = useT();

  useEffect(() => {
    if (!keyboard) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.isContentEditable)) return;
      if (e.key === "ArrowRight" || e.key === "PageDown") (e.preventDefault(), next());
      if (e.key === "ArrowLeft" || e.key === "PageUp") (e.preventDefault(), prev());
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative mx-auto min-h-0 w-full max-w-[42em] flex-1 px-6 pt-12 pb-2">
        <div ref={outer} className="qr-paged-viewport h-full w-full">
          <div
            ref={track}
            className="qr-paged-track"
            style={{
              width: box.w || undefined,
              height: box.h || undefined,
              columnWidth: box.w ? `${box.w}px` : undefined,
              columnGap: `${GAP}px`,
              transform: `translateX(-${page * (box.w + GAP)}px)`,
            }}
          >
            {children}
          </div>
        </div>
        <button type="button" aria-label={t("manuscript.reader.prevPage")} onClick={prev} className="absolute inset-y-0 -left-2 w-[14%] cursor-w-resize opacity-0" />
        <button type="button" aria-label={t("manuscript.reader.nextPage")} onClick={next} className="absolute inset-y-0 -right-2 w-[14%] cursor-e-resize opacity-0" />
      </div>
      <div className="flex h-11 shrink-0 items-center justify-center gap-3 text-[13px]" style={{ color: "var(--qr-muted)", fontFamily: "ui-sans-serif, system-ui" }}>
        <button type="button" onClick={prev} disabled={page === 0} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30" aria-label={t("manuscript.reader.prevPage")}>
          <Icon name="chevron-left" size={16} />
        </button>
        <span className="tabular-nums">
          {page + 1} / {pages}
        </span>
        <button type="button" onClick={next} disabled={page >= pages - 1} className="grid h-7 w-7 place-items-center rounded-full hover:bg-white/10 disabled:opacity-30" aria-label={t("manuscript.reader.nextPage")}>
          <Icon name="chevron-right" size={16} />
        </button>
      </div>
    </div>
  );
}
