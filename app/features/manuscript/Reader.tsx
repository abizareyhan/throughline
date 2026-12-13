// Public, login-free story reader (/read/:slug).
import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { Logo } from "~/components/Logo";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { useT } from "~/i18n/react";
import { googleFontsHref } from "~/lib/themes";
import { ReaderLangSwitch, ReaderTranslationNotice, UntranslatedNote } from "~/features/story/ReaderLang";
import { BookCover } from "./BookCover";
import { ChapterView, DEFAULT_READER_FONT, readerRootProps, resolveChapterTheme } from "./ChapterView";
import { readingTime } from "./stats";
import type { ReaderStory } from "./types";
import "./manuscript.css";

export function Reader({ story }: { story: ReaderStory }) {
  const [params, setParams] = useSearchParams();
  const index = story.chapters.findIndex((c) => c.id === params.get("c"));
  const chapter = index >= 0 ? story.chapters[index] : null;
  const [scale, setScale] = useLocalState("manuscript:reader-scale", 1);
  // Keyed by slug, so switching the reading language keeps your place.
  const [lastRead, setLastRead] = useLocalState<string | null>(`manuscript:read:${story.slug}`, null);
  const [toc, setToc] = useState(false);
  const t = useT();

  const fonts = useMemo(
    () => googleFontsHref([DEFAULT_READER_FONT, ...(story.styling.font ? [story.styling.font] : []), ...story.chapters.map((c) => c.style.font ?? "").filter(Boolean)]),
    [story],
  );

  useEffect(() => {
    if (chapter) setLastRead(chapter.id);
    setToc(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter?.id]);

  // Keep ?lang= (and anything else) while moving between chapters.
  const go = (i: number | null) =>
    setParams((prev) => {
      const next = new URLSearchParams(prev);
      if (i == null) next.delete("c");
      else next.set("c", story.chapters[i].id);
      return next;
    });
  const totalWords = story.chapters.reduce((n, c) => n + c.words, 0);
  const resume = story.chapters.findIndex((c) => c.id === lastRead);

  const contents = (
    <ol className="space-y-0.5">
      {story.chapters.map((c, i) => (
        <li key={c.id}>
          <button
            type="button"
            onClick={() => go(i)}
            className={cn("flex w-full items-baseline gap-3 rounded-lg px-3 py-2 text-left transition hover:bg-[color-mix(in_oklab,var(--qr-fg)_7%,transparent)]", i === index && "bg-[color-mix(in_oklab,var(--qr-fg)_9%,transparent)]")}
          >
            <span className="w-6 shrink-0 text-right text-[0.8em] tabular-nums" style={{ color: "var(--qr-muted)" }}>
              {i + 1}
            </span>
            <span className="flex-1">{c.title}</span>
            <span className="shrink-0 text-[0.75em]" style={{ color: "var(--qr-muted)", fontFamily: "ui-sans-serif, system-ui" }}>
              {readingTime(c.words)}
            </span>
          </button>
        </li>
      ))}
    </ol>
  );

  // ─── Title page ──────────────────────────────────────────────────────
  if (!chapter) {
    const theme = resolveChapterTheme(undefined, story.styling);
    const root = readerRootProps(theme, "relative min-h-screen");
    return (
      <div {...root}>
        <link rel="stylesheet" href={fonts} />
        <ReaderLangSwitch lang={story.lang} className="absolute top-4 right-4 z-10" />
        <div className="mx-auto grid max-w-5xl gap-12 px-6 py-16 md:grid-cols-[minmax(0,300px)_1fr] md:py-24">
          <div className="mx-auto w-56 md:w-full">
            <BookCover cover={story.cover} title={story.title} subtitle={story.subtitle} author={story.author} />
          </div>
          <div>
            {story.worldName && (
              <div className="mb-3 text-[11px] tracking-[0.3em] uppercase" style={{ color: "var(--qr-muted)" }}>
                {t("manuscript.reader.storyOf", { worldName: story.worldName })}
              </div>
            )}
            <h1 className="text-4xl leading-tight [text-wrap:balance] md:text-5xl">{story.title}</h1>
            {story.subtitle && <p className="mt-3 text-xl italic" style={{ color: "var(--qr-muted)" }}>{story.subtitle}</p>}
            {story.author && <p className="mt-6 text-sm tracking-[0.2em] uppercase">{t("manuscript.reader.by", { author: story.author })}</p>}
            <ReaderTranslationNotice lang={story.lang} state={story.translation} className="mt-6 max-w-md" />
            <div className="mt-6 flex flex-wrap items-center gap-3 text-sm" style={{ color: "var(--qr-muted)", fontFamily: "ui-sans-serif, system-ui" }}>
              <span>
                {t("manuscript.reader.chapters", { count: story.chapters.length })}
              </span>
              <span>·</span>
              <span>{t("manuscript.reader.words", { count: totalWords })}</span>
              <span>·</span>
              <span>{t("manuscript.reader.readTime", { time: readingTime(totalWords) })}</span>
            </div>
            {story.chapters.length > 0 ? (
              <div className="mt-8 flex flex-wrap gap-2" style={{ fontFamily: "ui-sans-serif, system-ui" }}>
                <button type="button" onClick={() => go(0)} className="rounded-full bg-[var(--qr-fg)] px-5 py-2.5 text-sm font-medium text-[var(--qr-bg)] transition hover:opacity-90">
                  {t("manuscript.reader.start")}
                </button>
                {resume > 0 && (
                  <button type="button" onClick={() => go(resume)} className="rounded-full border border-[var(--qr-rule)] px-5 py-2.5 text-sm transition hover:bg-[color-mix(in_oklab,var(--qr-fg)_8%,transparent)]">
                    {t("manuscript.reader.continue", { n: resume + 1 })}
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-8" style={{ color: "var(--qr-muted)" }}>
                {t("manuscript.reader.noChapters")}
              </p>
            )}
            {story.chapters.length > 0 && (
              <section className="mt-12">
                <h2 className="mb-3 text-[11px] tracking-[0.3em] uppercase" style={{ color: "var(--qr-muted)" }}>
                  {t("manuscript.reader.contents")}
                </h2>
                {contents}
              </section>
            )}
          </div>
        </div>
        <ReaderFooter />
      </div>
    );
  }

  // ─── Chapter ─────────────────────────────────────────────────────────
  const theme = resolveChapterTheme(chapter.style, story.styling);
  const root = readerRootProps(theme, "flex h-screen flex-col overflow-hidden");
  const prev = index > 0 ? index - 1 : null;
  const next = index < story.chapters.length - 1 ? index + 1 : null;
  const chapterNav = (
    <nav className="grid gap-3 border-t border-[var(--qr-rule)] pt-8 sm:grid-cols-2" style={{ fontFamily: "ui-sans-serif, system-ui" }}>
      {prev != null ? (
        <button type="button" onClick={() => go(prev)} className="rounded-xl p-3 text-left transition hover:bg-[color-mix(in_oklab,var(--qr-fg)_7%,transparent)]">
          <div className="text-[11px] tracking-wider uppercase" style={{ color: "var(--qr-muted)" }}>
            {t("manuscript.reader.previous")}
          </div>
          <div className="mt-1 text-sm">{story.chapters[prev].title}</div>
        </button>
      ) : (
        <button type="button" onClick={() => go(null)} className="rounded-xl p-3 text-left transition hover:bg-[color-mix(in_oklab,var(--qr-fg)_7%,transparent)]">
          <div className="text-[11px] tracking-wider uppercase" style={{ color: "var(--qr-muted)" }}>
            {t("manuscript.reader.titlePage")}
          </div>
          <div className="mt-1 text-sm">{story.title}</div>
        </button>
      )}
      {next != null ? (
        <button type="button" onClick={() => go(next)} className="rounded-xl p-3 text-right transition hover:bg-[color-mix(in_oklab,var(--qr-fg)_7%,transparent)]">
          <div className="text-[11px] tracking-wider uppercase" style={{ color: "var(--qr-muted)" }}>
            {t("manuscript.reader.next")}
          </div>
          <div className="mt-1 text-sm">{story.chapters[next].title}</div>
        </button>
      ) : (
        <div className="p-3 text-right text-sm" style={{ color: "var(--qr-muted)" }}>
          {t("manuscript.reader.theEnd")}
        </div>
      )}
    </nav>
  );

  return (
    <div {...root}>
      <link rel="stylesheet" href={fonts} />
      <header className="relative z-20 flex h-12 shrink-0 items-center gap-1 border-b border-[var(--qr-rule)] px-2" style={{ fontFamily: "ui-sans-serif, system-ui" }}>
        <button type="button" onClick={() => setToc((v) => !v)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[color-mix(in_oklab,var(--qr-fg)_8%,transparent)]" aria-label={t("manuscript.reader.contents")}>
          <Icon name="list" size={17} />
        </button>
        <button type="button" onClick={() => go(null)} className="min-w-0 truncate px-1 text-sm hover:underline">
          {story.title}
        </button>
        <span className="truncate text-sm" style={{ color: "var(--qr-muted)" }}>
          · {chapter.title}
        </span>
        <div className="flex-1" />
        <button type="button" disabled={prev == null} onClick={() => prev != null && go(prev)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[color-mix(in_oklab,var(--qr-fg)_8%,transparent)] disabled:opacity-30" aria-label={t("manuscript.reader.prevChapter")}>
          <Icon name="chevrons-left" size={16} />
        </button>
        <span className="px-1 text-xs tabular-nums" style={{ color: "var(--qr-muted)" }}>
          {index + 1}/{story.chapters.length}
        </span>
        <button type="button" disabled={next == null} onClick={() => next != null && go(next)} className="grid h-8 w-8 place-items-center rounded-lg hover:bg-[color-mix(in_oklab,var(--qr-fg)_8%,transparent)] disabled:opacity-30" aria-label={t("manuscript.reader.nextChapter")}>
          <Icon name="chevrons-right" size={16} />
        </button>
        <span className="mx-1 h-5 w-px bg-[var(--qr-rule)]" />
        <button type="button" onClick={() => setScale(Math.max(0.8, +(scale - 0.1).toFixed(2)))} className="grid h-8 w-8 place-items-center rounded-lg text-xs hover:bg-[color-mix(in_oklab,var(--qr-fg)_8%,transparent)]" aria-label={t("manuscript.reader.smaller")}>
          A−
        </button>
        <button type="button" onClick={() => setScale(Math.min(1.5, +(scale + 0.1).toFixed(2)))} className="grid h-8 w-8 place-items-center rounded-lg text-sm hover:bg-[color-mix(in_oklab,var(--qr-fg)_8%,transparent)]" aria-label={t("manuscript.reader.larger")}>
          A+
        </button>
        <ReaderLangSwitch lang={story.lang} className="ml-1" />
      </header>
      <div className="relative min-h-0 flex-1">
        <ChapterView
          key={chapter.id}
          chapter={chapter}
          doc={chapter.doc}
          number={index + 1}
          storyStyling={story.styling}
          cardLinks={story.cardLinks}
          footer={chapterNav}
          keyboard
          fontScale={scale}
          contentLang={chapter.untranslated ? story.lang.default : undefined}
          notice={chapter.untranslated ? <UntranslatedNote kind="chapter" lang={story.lang.current} source={story.lang.default} className="justify-center" /> : undefined}
        />
        {toc && (
          <>
            <div className="absolute inset-0 z-10 bg-black/30" onClick={() => setToc(false)} />
            <aside className="absolute inset-y-0 left-0 z-20 w-[min(88vw,340px)] overflow-y-auto border-r border-[var(--qr-rule)] bg-[var(--qr-bg)] p-3 shadow-2xl">
              <div className="mb-2 px-3 pt-2 text-[11px] tracking-[0.3em] uppercase" style={{ color: "var(--qr-muted)" }}>
                {t("manuscript.reader.contents")}
              </div>
              {contents}
            </aside>
          </>
        )}
      </div>
    </div>
  );
}

function ReaderFooter() {
  const t = useT();
  return (
    <footer className="flex items-center justify-center gap-2 pb-10 text-xs" style={{ color: "var(--qr-muted)", fontFamily: "ui-sans-serif, system-ui" }}>
      <Link to="/" className="flex items-center gap-2 opacity-80 hover:opacity-100">
        <Logo size={16} /> {t("manuscript.reader.publishedWith")}
      </Link>
    </footer>
  );
}
