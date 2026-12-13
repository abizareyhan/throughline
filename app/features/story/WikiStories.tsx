// Stories on the public wiki: home section, the /wiki/<slug>/stories page and “Appears in” on cards.
import { Icon } from "~/components/ui/Icon";
import { BookCover } from "~/features/manuscript/BookCover";
import { readingTime } from "~/features/manuscript/stats";
import type { LinkCtx } from "~/features/wiki/DocView";
import { withLang, type WikiLang } from "~/features/wiki/lang";
import type { WikiModel } from "~/features/wiki/model";
import type { Translator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import type { PublicStorySummary } from "./public-types";
import "~/features/manuscript/manuscript.css";

/** Title / subtitle in the reader's language (`stories.i18n`, fallback: the default language). */
export function localStory(s: PublicStorySummary, lang?: WikiLang | null) {
  const x = lang && lang.current !== lang.default ? s.i18n?.[lang.current] : undefined;
  return { title: x?.title || s.title, subtitle: x?.subtitle || s.subtitle, fallback: !!lang && lang.current !== lang.default && !x?.title };
}

/** "12 scenes · 3 endings · by …" — in the reader's language when a translator is given. */
export function storyMeta(s: PublicStorySummary, t?: Translator) {
  const parts = t
    ? s.format === "interactive"
      ? [t("story.wiki.scenes", { count: s.scenes }), t("story.wiki.endings", { count: s.endings })]
      : [t("manuscript.reader.chapters", { count: s.chapters }), t("manuscript.reader.readTime", { time: readingTime(s.words) })]
    : s.format === "interactive"
      ? [`${s.scenes} scene${s.scenes === 1 ? "" : "s"}`, `${s.endings} ending${s.endings === 1 ? "" : "s"}`]
      : [`${s.chapters} chapter${s.chapters === 1 ? "" : "s"}`, `${readingTime(s.words)} read`];
  if (s.author) parts.push(t ? t("manuscript.reader.by", { author: s.author }) : `by ${s.author}`);
  return parts.join(" · ");
}

function ActionButton({ story, small, lang }: { story: PublicStorySummary; small?: boolean; lang?: WikiLang | null }) {
  const t = useT();
  return (
    <a
      href={withLang(story.href, lang)}
      hrefLang={lang?.current}
      className={`inline-flex items-center gap-1.5 rounded-full font-semibold hover:brightness-110 ${small ? "px-3 py-1 text-xs" : "px-4 py-1.5 text-sm"}`}
      style={{ background: "var(--wk-accent)", color: "var(--wk-bg)" }}
    >
      <Icon name={story.format === "interactive" ? "play" : "book-open"} size={small ? 12 : 14} /> {story.format === "interactive" ? t("story.wiki.play") : t("story.wiki.read")}
    </a>
  );
}

export function StoryTile({ story, lang }: { story: PublicStorySummary; lang?: WikiLang | null }) {
  const t = useT();
  const interactive = story.format === "interactive";
  const loc = localStory(story, lang);
  return (
    <article className="wk-surface wk-border flex gap-4 rounded-2xl border p-3">
      <a href={withLang(story.href, lang)} className="w-24 shrink-0" aria-label={interactive ? t("story.home.playAria", { title: loc.title }) : t("story.home.readAria", { title: loc.title })}>
        <BookCover cover={story.cover} title={loc.title} subtitle={loc.subtitle} author={story.author} compact />
      </a>
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="wk-muted flex items-center gap-1.5 text-[11px] tracking-wide uppercase">
          <Icon name={interactive ? "git-fork" : "book-text"} size={12} />
          {interactive ? t("story.wiki.interactive") : t("story.wiki.story")}
        </div>
        <h3 className="wk-heading mt-0.5 text-lg leading-snug font-semibold" lang={loc.fallback ? lang?.default : undefined}>
          {loc.title}
        </h3>
        {loc.subtitle && <p className="wk-muted text-sm italic">{loc.subtitle}</p>}
        <p className="wk-muted mt-1 text-xs">{storyMeta(story, t)}</p>
        {interactive && <p className="wk-muted mt-1.5 text-xs">{t("story.wiki.blurb")}</p>}
        <div className="mt-auto pt-3">
          <ActionButton story={story} lang={lang} />
        </div>
      </div>
    </article>
  );
}

export function WikiStoriesSection({ model, links, limit = 4 }: { model: WikiModel; links: LinkCtx; limit?: number }) {
  const t = useT();
  const stories = model.stories ?? [];
  if (!stories.length) return null;
  return (
    <section className="mt-10" aria-labelledby="wk-stories">
      <div className="mb-3 flex items-center gap-2">
        <h2 id="wk-stories" className="wk-heading flex-1 text-2xl font-semibold">
          {t("story.wiki.stories")}
        </h2>
        {stories.length > limit || stories.some((s) => s.format === "interactive") ? (
          <links.Link to={withLang(`/wiki/${model.world.slug}/stories`, model.lang)} className="wk-link text-sm">
            {t("story.wiki.all")}
          </links.Link>
        ) : null}
      </div>
      <div className="grid gap-3 @3xl:grid-cols-2">
        {stories.slice(0, limit).map((s) => (
          <StoryTile key={s.slug} story={s} lang={model.lang} />
        ))}
      </div>
    </section>
  );
}

export function WikiStoriesPage({ model }: { model: WikiModel }) {
  const t = useT();
  const stories = model.stories ?? [];
  const interactive = stories.filter((s) => s.format === "interactive");
  const linear = stories.filter((s) => s.format !== "interactive");
  const name = model.settings.title || model.world.name;
  return (
    <div className="mx-auto w-full max-w-5xl px-5 pt-8 pb-6 @3xl:px-10">
      <h1 className="wk-heading text-4xl font-semibold">{t("story.wiki.pageTitle", { name })}</h1>
      <p className="wk-muted mt-2 max-w-2xl">{t("story.wiki.intro")}</p>
      {!stories.length && <p className="wk-muted mt-10 italic">{t("story.wiki.empty")}</p>}
      {interactive.length > 0 && (
        <section className="mt-8">
          <h2 className="wk-heading mb-3 flex items-center gap-2 text-xl font-semibold">
            <Icon name="git-fork" size={18} /> {t("story.wiki.interactiveHeading")}
          </h2>
          <div className="grid gap-3 @3xl:grid-cols-2">
            {interactive.map((s) => (
              <StoryTile key={s.slug} story={s} lang={model.lang} />
            ))}
          </div>
        </section>
      )}
      {linear.length > 0 && (
        <section className="mt-10">
          <h2 className="wk-heading mb-3 flex items-center gap-2 text-xl font-semibold">
            <Icon name="book-text" size={18} /> {t("story.wiki.readHeading")}
          </h2>
          <div className="grid gap-3 @3xl:grid-cols-2">
            {linear.map((s) => (
              <StoryTile key={s.slug} story={s} lang={model.lang} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

/** “Appears in” — stories that feature this page, with a Play / Read link. */
export function AppearsIn({ model, docId }: { model: WikiModel; docId: string }) {
  const t = useT();
  const stories = (model.stories ?? []).filter((s) => s.cardIds.includes(docId));
  if (!stories.length) return null;
  return (
    <section className="wk-border mt-12 border-t pt-6">
      <h2 className="wk-heading mb-3 text-lg font-semibold">{t("story.wiki.appearsIn")}</h2>
      <ul className="grid gap-2 @xl:grid-cols-2">
        {stories.map((s) => {
          const loc = localStory(s, model.lang);
          return (
            <li key={s.slug} className="wk-surface wk-border flex items-center gap-3 rounded-xl border p-2 pr-3">
              <span className="w-9 shrink-0">
                <BookCover cover={s.cover} title={loc.title} compact />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate font-medium" lang={loc.fallback ? model.lang?.default : undefined}>
                  {loc.title}
                </span>
                <span className="wk-muted block truncate text-xs">
                  {s.format === "interactive" ? t("story.wiki.interactive") : t("story.wiki.story")} · {storyMeta(s, t)}
                </span>
              </span>
              <ActionButton story={s} small lang={model.lang} />
            </li>
          );
        })}
      </ul>
    </section>
  );
}
