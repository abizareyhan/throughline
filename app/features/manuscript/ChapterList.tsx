// Left rail: story title, chapter list with word counts and hover actions.
import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Dialog, DialogContent, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useEditorLang } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { compact, type Mutate } from "./hooks";
import type { ChapterInfo, StoryDetail } from "./types";

function RowBtn({ icon, label, onClick, disabled, danger }: { icon: string; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className={cn("grid h-6 w-6 place-items-center rounded-md text-fg/60 hover:bg-white/10 hover:text-fg disabled:opacity-25", danger && "hover:text-rose-300")}
    >
      <Icon name={icon} size={13} />
    </button>
  );
}

export function ChapterList({
  story,
  activeId,
  besideId,
  liveWords,
  mutate,
  onSelect,
  onBeside,
  className,
}: {
  story: StoryDetail;
  activeId: string | null;
  besideId: string | null;
  liveWords: Record<string, number>;
  mutate: Mutate;
  onSelect: (id: string) => void;
  onBeside: (id: string) => void;
  className?: string;
}) {
  const ws = useWorkspace();
  const t = useT();
  const readOnly = !ws.canEdit;
  const words = (c: ChapterInfo) => liveWords[c.id] ?? c.words;
  const total = story.chapters.reduce((n, c) => n + words(c), 0);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ChapterInfo | null>(null);
  // Content language: titles show (and rename) in it, falling back to the default language.
  const L = useEditorLang();
  const trTitle = (c: ChapterInfo) => (L.translating ? (c.i18n?.[L.lang]?.title ?? "") : "");
  const written = story.chapters.filter((c) => words(c) > 0);
  const translated = written.filter((c) => c.bodyLangs.includes(L.lang)).length;

  const addChapter = async () => {
    const r = await mutate({ intent: "createChapter", afterId: activeId });
    if (r.chapterId) onSelect(r.chapterId);
  };

  return (
    <aside className={cn("panel flex w-64 shrink-0 flex-col overflow-hidden rounded-2xl", className)}>
      <div className="border-b border-line/60 p-3">
        <Link to={`${ws.base}/manuscript`} className="mb-2 inline-flex items-center gap-1 text-[11px] text-muted hover:text-fg">
          <Icon name="arrow-left" size={12} /> {t("manuscript.shelf.title")}
        </Link>
        <StoryTitle story={story} mutate={mutate} readOnly={readOnly} />
        <div className="mt-1 text-[11px] text-muted">
          {t("manuscript.chapters.summary", { count: story.chapters.length, words: total })}
        </div>
        {L.translating && written.length > 0 && (
          <div className={cn("mt-1 flex items-center gap-1 text-[11px]", translated === written.length ? "text-emerald-300" : "text-muted")} data-testid="translation-status">
            <Icon name="languages" size={11} /> {t("manuscript.chapters.translatedCount", { done: translated, count: written.length, language: L.name(L.lang) })}
          </div>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto p-1.5 scrollbar-thin">
        {story.chapters.map((c, i) => {
          const active = c.id === activeId;
          return (
            <div
              key={c.id}
              role="button"
              tabIndex={0}
              onClick={() => onSelect(c.id)}
              onKeyDown={(e) => e.key === "Enter" && onSelect(c.id)}
              onDoubleClick={() => !readOnly && setRenameId(c.id)}
              className={cn("group relative flex h-9 cursor-pointer items-center gap-2 rounded-lg px-2 outline-none", active ? "bg-white/10" : "hover:bg-white/5 focus-visible:bg-white/5")}
            >
              <span className="w-5 shrink-0 text-right font-mono text-[11px] text-muted">{i + 1}</span>
              {renameId === c.id ? (
                <RenameInput
                  value={L.translating ? trTitle(c) : c.title}
                  placeholder={L.translating ? c.title : undefined}
                  onDone={(v) => {
                    setRenameId(null);
                    if (L.translating) {
                      if (v !== trTitle(c)) mutate({ intent: "updateChapter", chapterId: c.id, i18n: { [L.lang]: { title: v } } });
                    } else if (v && v !== c.title) mutate({ intent: "updateChapter", chapterId: c.id, title: v });
                  }}
                />
              ) : (
                <span
                  className={cn("min-w-0 flex-1 truncate text-[13px]", active ? "text-fg" : "text-fg/85", L.translating && !trTitle(c) && "text-muted italic")}
                >
                  {trTitle(c) || c.title}
                </span>
              )}
              {renameId !== c.id && (
                <>
                  {L.translating && words(c) > 0 && !c.bodyLangs.includes(L.lang) && (
                    <Tooltip content={t("manuscript.chapters.untranslated", { language: L.name(L.lang) })}>
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-300/80" />
                    </Tooltip>
                  )}
                  {c.published && (
                    <Tooltip content={c.changedSincePublish ? t("manuscript.chapters.publishedChanged") : t("manuscript.chapters.published")}>
                      <Icon name="globe" size={11} className={cn("shrink-0", c.changedSincePublish ? "text-amber-300" : "text-emerald-300")} />
                    </Tooltip>
                  )}
                  {besideId === c.id && <Icon name="columns-2" size={11} className="shrink-0 text-accent" />}
                  <span className="shrink-0 text-[11px] text-muted tabular-nums group-hover:hidden group-focus-within:hidden">{compact(words(c))}</span>
                  <div className="hidden shrink-0 items-center group-hover:flex group-focus-within:flex">
                    {!readOnly && <RowBtn icon="pencil" label={t("common.rename")} onClick={() => setRenameId(c.id)} />}
                    {!readOnly && <RowBtn icon="arrow-up" label={t("common.moveUp")} disabled={i === 0} onClick={() => mutate({ intent: "moveChapter", chapterId: c.id, dir: -1 })} />}
                    {!readOnly && (
                      <RowBtn icon="arrow-down" label={t("common.moveDown")} disabled={i === story.chapters.length - 1} onClick={() => mutate({ intent: "moveChapter", chapterId: c.id, dir: 1 })} />
                    )}
                    <RowBtn icon="columns-2" label={t("manuscript.chapters.openBeside")} disabled={active} onClick={() => onBeside(c.id)} />
                    {!readOnly && <RowBtn icon="trash-2" label={t("manuscript.chapters.delete")} danger onClick={() => setConfirm(c)} />}
                  </div>
                </>
              )}
            </div>
          );
        })}
        {!story.chapters.length && <div className="px-3 py-6 text-center text-xs text-muted">{t("manuscript.chapters.empty")}</div>}
      </div>
      {!readOnly && (
        <button
          type="button"
          onClick={addChapter}
          className="m-2 flex h-8 items-center justify-center gap-1.5 rounded-lg border border-dashed border-line text-xs text-muted transition hover:bg-white/5 hover:text-fg"
        >
          <Icon name="plus" size={13} /> {t("manuscript.chapters.new")}
        </button>
      )}

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent title={t("manuscript.shelf.deleteTitle", { title: confirm?.title })} description={t("manuscript.chapters.deleteBody")}>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const c = confirm!;
                setConfirm(null);
                mutate({ intent: "deleteChapter", chapterId: c.id });
              }}
            >
              {t("manuscript.chapters.delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </aside>
  );
}

function RenameInput({ value, placeholder, onDone }: { value: string; placeholder?: string; onDone: (v: string) => void }) {
  const [v, setV] = useState(value);
  return (
    <input
      autoFocus
      value={v}
      placeholder={placeholder}
      maxLength={140}
      onClick={(e) => e.stopPropagation()}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => onDone(v.trim())}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onDone(value);
      }}
      className="h-7 min-w-0 flex-1 rounded-md bg-white/10 px-1.5 text-[13px] outline-none"
    />
  );
}

function StoryTitle({ story, mutate, readOnly }: { story: StoryDetail; mutate: Mutate; readOnly: boolean }) {
  const tr = useT();
  const L = useEditorLang();
  // While translating: `stories.i18n[lang].title` (placeholder = the original; empty = use the original).
  const current = L.translating ? (story.i18n?.[L.lang]?.title ?? "") : story.title;
  const [v, setV] = useState(current);
  useEffect(() => setV(current), [current]);
  return (
    <input
      aria-label={tr("manuscript.chapters.storyTitle")}
      value={v}
      readOnly={readOnly}
      maxLength={140}
      placeholder={L.translating ? story.title : undefined}
      lang={L.lang}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const t = v.trim();
        if (L.translating) {
          if (t !== current) mutate({ intent: "updateStory", i18n: { [L.lang]: { title: t } } });
          return;
        }
        if (!t) return setV(story.title);
        if (t !== story.title) mutate({ intent: "updateStory", title: t });
      }}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="w-full truncate bg-transparent font-heading text-[15px] font-semibold outline-none placeholder:font-normal placeholder:text-muted/60 placeholder:italic"
    />
  );
}
