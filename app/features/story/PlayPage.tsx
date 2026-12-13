// Public interactive story page (/play/:slug).
import { useMemo } from "react";
import { Link } from "react-router";
import { Logo } from "~/components/Logo";
import { useT } from "~/i18n/react";
import type { PlayStory } from "./flow.server";
import { Player, type PlayerStats } from "./Player";
import { ReaderLangSwitch, ReaderTranslationNotice } from "./ReaderLang";

export function PlayPage({ story }: { story: PlayStory }) {
  const t = useT();
  const stats: PlayerStats | null = useMemo(
    () =>
      story.flow.graph.settings?.choiceStats
        ? {
            get: () =>
              fetch(`/api/play/${story.slug}`)
                .then((r) => (r.ok ? r.json() : null))
                .then((d) => (d?.stats as Record<string, number> | null) ?? null),
            record: (key: string) => {
              fetch(`/api/play/${story.slug}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ key }), keepalive: true }).catch(() => {});
            },
          }
        : null,
    [story.slug, story.flow.graph.settings?.choiceStats],
  );
  const lang = useMemo(() => ({ current: story.lang.current, default: story.lang.default }), [story.lang.current, story.lang.default]);
  return (
    <div className="h-dvh">
      {/* Same storage key in every language: saves, autosave and endings carry over when switching. */}
      <Player
        graph={story.flow.graph}
        cards={story.flow.cards}
        meta={story}
        storageKey={`tl-play:${story.slug}`}
        showTitlePage
        stats={stats}
        lang={lang}
        untranslated={story.untranslated}
        headerExtra={story.lang.enabled.length > 1 ? <ReaderLangSwitch lang={story.lang} className="mx-1" /> : undefined}
        titleExtra={<ReaderLangSwitch lang={story.lang} />}
        notice={<ReaderTranslationNotice lang={story.lang} state={story.translation} />}
        footer={
          <footer className="sf-ui flex items-center justify-center gap-2 pb-10 text-xs" style={{ color: "var(--qr-muted)" }}>
            <Link to="/" className="flex items-center gap-2 opacity-80 hover:opacity-100">
              <Logo size={16} /> {t("play.publishedWith")}
            </Link>
          </footer>
        }
      />
    </div>
  );
}
