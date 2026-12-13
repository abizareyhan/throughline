// "My Stories": a shelf of book covers + new-story dialog, with plan limits.
import { useEffect, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Label } from "~/components/ui/Input";
import { Dialog, DialogContent, DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import type { StoryCover } from "~/lib/types";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { BookCover, COVER_COLORS, COVER_STYLES, COVER_TEXTURES } from "./BookCover";
import type { StoryQuota, StorySummary } from "./types";
import "./manuscript.css";

export function StoriesShelf({ initial, quota: initialQuota }: { initial: StorySummary[]; quota: StoryQuota }) {
  const ws = useWorkspace();
  const t = useT();
  const [stories, setStories] = useState(initial);
  const [quota, setQuota] = useState(initialQuota);
  const [creating, setCreating] = useState<null | "linear" | "interactive">(null);
  const [limitOpen, setLimitOpen] = useState(false);
  const [renaming, setRenaming] = useState<StorySummary | null>(null);
  const [deleting, setDeleting] = useState<StorySummary | null>(null);
  const [converting, setConverting] = useState<StorySummary | null>(null);
  const navigate = useNavigate();
  useEffect(() => setStories(initial), [initial]);
  useEffect(() => setQuota(initialQuota), [initialQuota]);

  const full = quota.max !== null && quota.used >= quota.max;
  const refresh = async () => {
    const d = await ws.api<{ stories: StorySummary[]; quota: StoryQuota }>("manuscript");
    setStories(d.stories);
    setQuota(d.quota);
  };
  const startNew = (format: "linear" | "interactive" = "linear") => (full ? setLimitOpen(true) : setCreating(format));
  // Deep link from Home / ⌘K: /manuscript?new=interactive opens the dialog with the right kind selected.
  const [params, setParams] = useSearchParams();
  useEffect(() => {
    const n = params.get("new");
    if (n !== "interactive" && n !== "linear") return;
    if (ws.canEdit) startNew(n);
    const next = new URLSearchParams(params);
    next.delete("new");
    setParams(next, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params]);
  const totalWords = stories.reduce((n, s) => n + s.words, 0);

  return (
    <div className="h-full overflow-y-auto scrollbar-thin">
      <div className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-8 flex flex-wrap items-end gap-3">
          <div className="flex-1">
            <h1 className="font-heading text-2xl">{t("manuscript.shelf.title")}</h1>
            <p className="mt-1 text-sm text-muted">
              {stories.length
                ? t("manuscript.shelf.summary", { count: stories.length, words: totalWords, worldName: ws.world.name })
                : t("manuscript.shelf.emptySummary", { worldName: ws.world.name })}
            </p>
          </div>
          {quota.max !== null && (
            <span className={cn("rounded-full border px-2.5 py-1 text-[11px]", full ? "border-amber-400/40 text-amber-200" : "border-line text-muted")}>
              {t("manuscript.shelf.quota", { used: quota.used, count: quota.max, plan: quota.plan })}
            </span>
          )}
          {ws.canEdit && (
            <>
              <Button variant="outline" size="sm" onClick={() => startNew("linear")}>
                <Icon name="plus" size={14} /> {t("manuscript.shelf.newStory")}
              </Button>
              <Button variant="primary" size="sm" onClick={() => startNew("interactive")}>
                <Icon name="git-fork" size={14} /> {t("manuscript.shelf.newInteractive")}
              </Button>
            </>
          )}
        </div>

        {stories.length === 0 ? (
          <div className="panel mx-auto mt-10 flex max-w-md flex-col items-center rounded-3xl px-8 py-14 text-center">
            <div className="mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-white/5 text-accent">
              <Icon name="library-big" size={26} />
            </div>
            <h2 className="text-lg font-semibold">{t("manuscript.shelf.emptyTitle")}</h2>
            <p className="mt-2 text-sm text-muted">
              {t("manuscript.shelf.emptyBody")}
            </p>
            {ws.canEdit && (
              <div className="mt-6 flex flex-wrap justify-center gap-2">
                <Button variant="primary" size="md" onClick={() => startNew("interactive")}>
                  <Icon name="git-fork" size={15} /> {t("manuscript.shelf.newInteractive")}
                </Button>
                <Button variant="outline" size="md" onClick={() => startNew("linear")}>
                  <Icon name="pen-line" size={15} /> {t("manuscript.shelf.manuscript")}
                </Button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-x-8 gap-y-10">
            {stories.map((s) => (
              <div key={s.id} className="group relative">
                <Link to={`${ws.base}/manuscript/${s.id}`} className="relative block outline-none" aria-label={t("manuscript.shelf.openStory", { title: s.title })}>
                  <BookCover cover={s.cover} title={s.title} subtitle={s.subtitle} author={s.author} />
                  {s.format === "interactive" && (
                    <span className="pointer-events-none absolute top-3 -right-1.5 z-10 flex items-center gap-1 rounded-l-full rounded-r-sm bg-cyan-300 px-2 py-0.5 text-[10px] font-semibold tracking-wide text-neutral-900 uppercase shadow-lg">
                      <Icon name="git-fork" size={10} /> {t("manuscript.shelf.interactive")}
                    </span>
                  )}
                </Link>
                <div className="mt-3 flex items-start gap-1">
                  <div className="min-w-0 flex-1">
                    <Link to={`${ws.base}/manuscript/${s.id}`} className="block truncate text-sm font-medium hover:underline">
                      {s.title}
                    </Link>
                    <div className="mt-0.5 flex items-center gap-1.5 text-[11px] text-muted">
                      <span>{s.format === "interactive" ? t("manuscript.shelf.interactiveMeta", { scenes: s.sceneCount, chapters: s.chapterCount }) : t("manuscript.shelf.linearMeta", { chapters: s.chapterCount, words: s.words })}</span>
                      {s.format === "interactive" && (
                        <span className="flex items-center gap-0.5 text-cyan-300">
                          <Icon name="git-fork" size={10} />
                        </span>
                      )}
                      {s.published && s.publishedCount > 0 && (
                        <span className="flex items-center gap-0.5 text-emerald-300">
                          <Icon name="globe" size={10} /> {t("manuscript.shelf.live", { count: s.publishedCount })}
                        </span>
                      )}
                    </div>
                  </div>
                  <DropdownMenu>
                    <DropdownTrigger asChild>
                      <button aria-label={t("manuscript.shelf.actions")} className="grid h-7 w-7 place-items-center rounded-lg text-muted opacity-0 transition group-hover:opacity-100 hover:bg-white/10 hover:text-fg data-[state=open]:opacity-100">
                        <Icon name="ellipsis" size={15} />
                      </button>
                    </DropdownTrigger>
                    <DropdownContent align="end" className="w-52">
                      <DropdownItem icon="pen-line" asChild>
                        <Link to={`${ws.base}/manuscript/${s.id}`}>{t("common.open")}</Link>
                      </DropdownItem>
                      {s.published && s.publishSlug && (
                        <DropdownItem icon={s.format === "interactive" ? "play" : "book-open"} onSelect={() => window.open(`/read/${s.publishSlug}`, "_blank")}>
                          {s.format === "interactive" ? t("manuscript.shelf.playPublished") : t("manuscript.shelf.readPublished")}
                        </DropdownItem>
                      )}
                      {ws.canEdit && (
                        <>
                          <DropdownItem icon="pencil" onSelect={() => setRenaming(s)}>
                            {t("manuscript.shelf.rename")}
                          </DropdownItem>
                          {s.format !== "interactive" && (
                            <DropdownItem icon="git-fork" onSelect={() => setConverting(s)}>
                              {t("manuscript.shelf.makeInteractiveMenu")}
                            </DropdownItem>
                          )}
                          <DropdownSeparator />
                          <DropdownItem icon="trash-2" danger onSelect={() => setDeleting(s)}>
                            {t("manuscript.shelf.delete")}
                          </DropdownItem>
                        </>
                      )}
                    </DropdownContent>
                  </DropdownMenu>
                </div>
              </div>
            ))}
            {ws.canEdit && (
              <>
                <button
                  type="button"
                  onClick={() => startNew("interactive")}
                  className="flex aspect-[2/3] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-cyan-300/50 bg-cyan-300/[0.06] px-4 text-center text-sm text-cyan-100 transition hover:border-cyan-300 hover:bg-cyan-300/10"
                >
                  <Icon name="git-fork" size={22} />
                  <span className="font-medium">{t("manuscript.shelf.newInteractive")}</span>
                  <span className="text-[11px] leading-snug text-cyan-100/70">{t("manuscript.shelf.newInteractiveHint")}</span>
                </button>
                <button
                  type="button"
                  onClick={() => startNew("linear")}
                  className="flex aspect-[2/3] flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-line text-sm text-muted transition hover:border-accent/50 hover:bg-white/5 hover:text-fg"
                >
                  <Icon name="plus" size={20} />
                  {t("manuscript.shelf.newStory")}
                </button>
              </>
            )}
          </div>
        )}
      </div>

      <NewStoryDialog open={!!creating} initialFormat={creating ?? "linear"} onOpenChange={(o) => !o && setCreating(null)} onLimit={() => (refresh(), setLimitOpen(true))} />

      <Dialog open={limitOpen} onOpenChange={setLimitOpen}>
        <DialogContent title={t("manuscript.shelf.limitTitle")}>
          <p className="text-sm text-muted">
            {quota.max === null ? t("manuscript.shelf.limitBodyUnlimited", { plan: quota.plan, used: quota.used }) : t("manuscript.shelf.limitBody", { plan: quota.plan, count: quota.max, used: quota.used })}
          </p>
          <div className="mt-5 flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setLimitOpen(false)}>
              {t("manuscript.shelf.notNow")}
            </Button>
            <Button variant="primary" onClick={() => window.open("/pricing", "_blank")}>
              <Icon name="sparkles" size={14} /> {t("manuscript.shelf.seePlans")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <RenameDialog story={renaming} onClose={() => setRenaming(null)} onSaved={refresh} />

      <Dialog open={!!converting} onOpenChange={(o) => !o && setConverting(null)}>
        <DialogContent
          title={t("manuscript.shelf.convertTitle", { title: converting?.title })}
          description={t("manuscript.shelf.convertBody")}
        >
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConverting(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                const s = converting!;
                setConverting(null);
                await ws.api("manuscript", { body: { intent: "convertToInteractive", storyId: s.id } });
                navigate(`${ws.base}/manuscript/${s.id}`);
              }}
            >
              <Icon name="git-fork" size={14} /> {t("manuscript.shelf.makeInteractive")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <DialogContent title={t("manuscript.shelf.deleteTitle", { title: deleting?.title })} description={t("manuscript.shelf.deleteBody")}>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setDeleting(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={async () => {
                const s = deleting!;
                setDeleting(null);
                await ws.api("manuscript", { body: { intent: "deleteStory", storyId: s.id } });
                toast.success(t("manuscript.shelf.deleted", { title: s.title }));
                refresh();
              }}
            >
              {t("manuscript.shelf.delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

function NewStoryDialog({
  open,
  initialFormat = "linear",
  onOpenChange,
  onLimit,
}: {
  open: boolean;
  initialFormat?: "linear" | "interactive";
  onOpenChange: (o: boolean) => void;
  onLimit: () => void;
}) {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [cover, setCover] = useState<StoryCover>({ style: "hardcover", color: COVER_COLORS[0], texture: "linen" });
  const [format, setFormat] = useState<"linear" | "interactive">("linear");
  const [busy, setBusy] = useState(false);
  const t = useT();
  useEffect(() => {
    if (open) {
      setTitle("");
      setSubtitle("");
      setFormat(initialFormat);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const submit = async () => {
    setBusy(true);
    try {
      const { id } = await ws.api<{ id: string }>("manuscript", { body: { intent: "createStory", title, subtitle, cover, format } });
      onOpenChange(false);
      navigate(`${ws.base}/manuscript/${id}`);
    } catch (e) {
      if (/plan/i.test((e as Error).message)) {
        onOpenChange(false);
        onLimit();
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("manuscript.new.title")} className="w-[min(94vw,620px)]">
        <form
          className="grid gap-5 sm:grid-cols-[1fr_170px]"
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <div className="space-y-3">
            <div>
              <Label>{t("manuscript.new.kind")}</Label>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    { id: "linear", icon: "book-text", title: t("manuscript.shelf.manuscript"), hint: t("manuscript.new.manuscriptHint") },
                    { id: "interactive", icon: "git-fork", title: t("manuscript.shelf.interactive"), hint: t("manuscript.new.interactiveHint") },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setFormat(o.id)}
                    aria-pressed={format === o.id}
                    className={cn("flex items-start gap-2 rounded-xl border p-2.5 text-left transition", format === o.id ? "border-accent/60 bg-white/10" : "border-line hover:bg-white/5")}
                  >
                    <Icon name={o.icon} size={16} className={cn("mt-0.5 shrink-0", format === o.id ? "text-accent" : "text-muted")} />
                    <span>
                      <span className="block text-sm font-medium">{o.title}</span>
                      <span className="block text-[11px] leading-snug text-muted">{o.hint}</span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <Label htmlFor="story-title">{t("manuscript.new.fieldTitle")}</Label>
              <Input id="story-title" autoFocus value={title} onChange={(e) => setTitle(e.target.value)} placeholder={t("manuscript.new.titlePlaceholder")} maxLength={140} />
            </div>
            <div>
              <Label htmlFor="story-sub">{t("manuscript.new.subtitle")}</Label>
              <Input id="story-sub" value={subtitle} onChange={(e) => setSubtitle(e.target.value)} placeholder={t("manuscript.new.optional")} maxLength={200} />
            </div>
            <div>
              <Label>{t("manuscript.new.cover")}</Label>
              <div className="flex gap-1">
                {COVER_STYLES.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCover((p) => ({ ...p, style: c.id, color: c.id === "paper" && !p.imageUrl ? "#ece5d6" : p.color }))}
                    className={cn("flex h-8 flex-1 items-center justify-center gap-1.5 rounded-lg border text-xs", cover.style === c.id ? "border-accent/60 bg-white/10" : "border-line text-muted hover:bg-white/5")}
                  >
                    <Icon name={c.icon} size={13} /> {t.dyn(`manuscript.cover.style.${c.id}`, undefined, c.label)}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1.5">
                {COVER_COLORS.map((c) => (
                  <button
                    key={c}
                    type="button"
                    aria-label={t("manuscript.new.colour", { c })}
                    onClick={() => setCover((p) => ({ ...p, color: c }))}
                    className={cn("h-6 w-6 rounded-full border border-white/15", cover.color === c && "ring-2 ring-accent ring-offset-2 ring-offset-black/40")}
                    style={{ background: c }}
                  />
                ))}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {COVER_TEXTURES.map((tx) => (
                  <button
                    key={tx.id}
                    type="button"
                    onClick={() => setCover((p) => ({ ...p, texture: tx.id }))}
                    className={cn("h-6 rounded-md px-2 text-[11px]", cover.texture === tx.id ? "bg-white/15 text-fg" : "text-muted hover:bg-white/5")}
                  >
                    {t.dyn(`manuscript.cover.texture.${tx.id}`, undefined, tx.label)}
                  </button>
                ))}
              </div>
            </div>
          </div>
          <div className="hidden sm:block">
            <BookCover cover={cover} title={title || t("manuscript.new.untitled")} subtitle={subtitle} author={ws.user.username} />
          </div>
          <div className="flex justify-end gap-2 sm:col-span-2">
            <Button variant="ghost" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="primary" disabled={busy}>
              {busy ? t("manuscript.new.creating") : t("manuscript.new.create")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function RenameDialog({ story, onClose, onSaved }: { story: StorySummary | null; onClose: () => void; onSaved: () => void }) {
  const ws = useWorkspace();
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const t = useT();
  useEffect(() => {
    setTitle(story?.title ?? "");
    setSubtitle(story?.subtitle ?? "");
  }, [story]);
  return (
    <Dialog open={!!story} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={t("manuscript.rename.title")}>
        <form
          className="space-y-3"
          onSubmit={async (e) => {
            e.preventDefault();
            await ws.api("manuscript", { body: { intent: "updateStory", storyId: story!.id, title, subtitle } });
            onClose();
            onSaved();
          }}
        >
          <div>
            <Label>{t("manuscript.new.fieldTitle")}</Label>
            <Input autoFocus value={title} onChange={(e) => setTitle(e.target.value)} maxLength={140} />
          </div>
          <div>
            <Label>{t("manuscript.new.subtitle")}</Label>
            <Input value={subtitle} onChange={(e) => setSubtitle(e.target.value)} maxLength={200} />
          </div>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={onClose}>
              {t("common.cancel")}
            </Button>
            <Button type="submit" variant="primary">
              {t("common.save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
