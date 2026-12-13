// World Home card: this world's stories (published / draft) with Play · Read · Edit, and quick create.
import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import type { StorySummary } from "~/features/manuscript/types";
import { useT } from "~/i18n/react";
import { useContentLang } from "~/workspace/contentLang";
import { useWorkspace } from "~/workspace/context";

export function HomeStories() {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const t = useT();
  // Titles in the user's content language; the public links open in it too.
  const cl = useContentLang();
  const titleOf = (s: StorySummary) => (!cl.isDefault && s.i18n?.[cl.lang]?.title) || s.title;
  const langQuery = cl.isDefault ? "" : `?lang=${cl.lang}`;
  const [stories, setStories] = useState<StorySummary[] | null>(null);
  useEffect(() => {
    let alive = true;
    fetch(`/api/worlds/${ws.world.id}/manuscript`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setStories(d?.stories ?? []))
      .catch(() => alive && setStories([]));
    return () => {
      alive = false;
    };
  }, [ws.world.id]);
  if (!stories) return null;
  const sorted = [...stories].sort((a, b) => Number(b.format === "interactive") - Number(a.format === "interactive") || b.updatedAt.localeCompare(a.updatedAt));

  return (
    <div className="panel pointer-events-auto rounded-2xl p-2">
      <div className="flex items-center gap-2 px-2 pt-1 pb-1.5">
        <Icon name="library-big" size={14} className="text-accent" />
        <span className="flex-1 text-xs font-medium text-muted">{t("story.home.title")}</span>
        <Link to={`${ws.base}/manuscript`} className="text-[11px] text-muted hover:text-fg">
          {t("story.home.manuscript")}
        </Link>
      </div>
      {!sorted.length && <p className="px-2 pb-2 text-[13px] text-muted">{t("story.home.empty")}</p>}
      {sorted.slice(0, 5).map((s) => {
        const interactive = s.format === "interactive";
        const live = s.published && !!s.publishSlug;
        return (
          <div key={s.id} className="group flex items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-white/5">
            <span className="h-8 w-6 shrink-0 rounded-[3px] shadow" style={{ background: s.cover.imageUrl ? `center/cover url(${s.cover.imageUrl})` : (s.cover.color ?? "#3b2a4d") }} />
            <Link to={`${ws.base}/manuscript/${s.id}`} className="min-w-0 flex-1">
              <span className="block truncate text-[13px]">{titleOf(s)}</span>
              <span className="flex items-center gap-1.5 text-[11px] text-muted">
                {interactive ? (
                  <span className="flex items-center gap-0.5 text-cyan-300">
                    <Icon name="git-fork" size={10} /> {t("story.home.interactiveMeta", { count: s.sceneCount })}
                  </span>
                ) : (
                  <span>{t("manuscript.reader.chapters", { count: s.chapterCount })}</span>
                )}
                <span className={cn("rounded px-1 text-[9px] tracking-wide uppercase", live ? "bg-emerald-400/15 text-emerald-300" : "bg-white/10")}>{live ? t("story.home.live") : t("story.home.draft")}</span>
              </span>
            </Link>
            {live && (
              <Tooltip content={interactive ? t("story.home.playHint") : t("story.home.readHint")}>
                <a
                  href={`/read/${s.publishSlug}${langQuery}`}
                  target="_blank"
                  rel="noreferrer"
                  className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg"
                  aria-label={interactive ? t("story.home.playAria", { title: titleOf(s) }) : t("story.home.readAria", { title: titleOf(s) })}
                >
                  <Icon name={interactive ? "play" : "book-open"} size={14} />
                </a>
              </Tooltip>
            )}
            <Tooltip content={t("story.home.edit")}>
              <button type="button" onClick={() => navigate(`${ws.base}/manuscript/${s.id}`)} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg" aria-label={t("story.home.editAria", { title: titleOf(s) })}>
                <Icon name="pencil" size={13} />
              </button>
            </Tooltip>
          </div>
        );
      })}
      {ws.canEdit && (
        <div className="mt-1 grid grid-cols-2 gap-1.5 px-1 pb-1">
          <button type="button" onClick={() => navigate(`${ws.base}/manuscript?new=interactive`)} className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-cyan-400/15 text-xs font-medium text-cyan-200 hover:bg-cyan-400/25">
            <Icon name="git-fork" size={13} /> {t("manuscript.shelf.interactiveStory")}
          </button>
          <button type="button" onClick={() => navigate(`${ws.base}/manuscript?new=linear`)} className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white/5 text-xs text-fg/80 hover:bg-white/10">
            <Icon name="pen-line" size={13} /> {t("manuscript.shelf.manuscript")}
          </button>
        </div>
      )}
    </div>
  );
}
