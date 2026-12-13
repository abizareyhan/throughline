// ⌘K entries for stories: new interactive story / manuscript, open and play/read each story.
import { Command } from "cmdk";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { Icon } from "~/components/ui/Icon";
import type { StorySummary } from "~/features/manuscript/types";
import { useT } from "~/i18n/react";
import { useContentLang } from "~/workspace/contentLang";
import { useWorkspace } from "~/workspace/context";

const item = "flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10";

export function StoryCommands({ run }: { run: (fn: () => void) => void }) {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const t = useT();
  const cl = useContentLang();
  const titleOf = (s: StorySummary) => (!cl.isDefault && s.i18n?.[cl.lang]?.title) || s.title;
  const [stories, setStories] = useState<StorySummary[]>([]);
  useEffect(() => {
    let alive = true;
    fetch(`/api/worlds/${ws.world.id}/manuscript`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => alive && setStories(d?.stories ?? []))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [ws.world.id]);
  return (
    <Command.Group heading={t("story.home.title")}>
      {ws.canEdit && (
        <>
          <Command.Item value={`new interactive story playable branching choices ${t("manuscript.shelf.newInteractive")}`} onSelect={() => run(() => navigate(`${ws.base}/manuscript?new=interactive`))} className={item}>
            <Icon name="git-fork" size={15} className="text-cyan-300" /> {t("manuscript.shelf.newInteractive")}
          </Command.Item>
          <Command.Item value={`new story manuscript manuscript ${t("story.cmd.newManuscript")}`} onSelect={() => run(() => navigate(`${ws.base}/manuscript?new=linear`))} className={item}>
            <Icon name="pen-line" size={15} /> {t("story.cmd.newManuscript")}
          </Command.Item>
        </>
      )}
      {stories.map((s) => {
        const interactive = s.format === "interactive";
        return (
          <Command.Item key={`open-${s.id}`} value={`open story ${s.title} ${titleOf(s)} ${s.id}`} onSelect={() => run(() => navigate(`${ws.base}/manuscript/${s.id}`))} className={item}>
            <Icon name={interactive ? "git-fork" : "book-text"} size={15} /> {t("manuscript.shelf.openStory", { title: titleOf(s) })}
            <span className="ml-auto text-[11px] text-muted">{interactive ? t("manuscript.shelf.interactiveStory") : t("story.cmd.story")}</span>
          </Command.Item>
        );
      })}
      {stories
        .filter((s) => s.published && s.publishSlug)
        .map((s) => {
          const interactive = s.format === "interactive";
          return (
            <Command.Item
              key={`play-${s.id}`}
              value={`${interactive ? "play" : "read"} story ${s.title} ${titleOf(s)} ${s.id}`}
              onSelect={() => run(() => window.open(`/read/${s.publishSlug}${cl.isDefault ? "" : `?lang=${cl.lang}`}`, "_blank"))}
              className={item}
            >
              <Icon name={interactive ? "play" : "book-open"} size={15} className="text-emerald-300" /> {interactive ? t("story.cmd.play", { title: titleOf(s) }) : t("story.cmd.read", { title: titleOf(s) })}
              <span className="ml-auto text-[11px] text-muted">{t("story.cmd.publicPage")}</span>
            </Command.Item>
          );
        })}
    </Command.Group>
  );
}
