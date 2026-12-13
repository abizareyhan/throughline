// Creation mode for interactive stories: scene map ⇄ scene writer ⇄ playtest, with the inspector.
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router";
import { usePresence, useYUndo } from "~/collab/client";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Dialog, DialogContent, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { ContentLangSwitch, useEditorLang } from "~/features/card/translation";
import type { Mutate, MutateResult } from "~/features/manuscript/hooks";
import { useT } from "~/i18n/react";
import type { ChapterInfo, StoryDetail } from "~/features/manuscript/types";
import { useWorkspace } from "~/workspace/context";
import { EditorLoading, useDocCollab } from "~/workspace/EditorHost";
import { orderedScenes, SceneEditor } from "./editor";
import { endingsOf, flowWordCount, startSceneOf } from "./engine";
import { FlowPublishPanel } from "./FlowPublishPanel";
import { Inspector } from "./Inspector";
import { CHAPTER_COLORS, ENDING_META, useFlow, useFlowCards } from "./model";
import { Playtest } from "./Playtest";
import { SceneGraph } from "./SceneGraph";
import { readLS, writeLS } from "./storage";
import { StoryTour, TOUR_KEY } from "./StoryTour";
import { FlowUIProvider, useFlowUI, type FlowUI, type FlowView, type InspectorTab } from "./ui";
import { useFlowText } from "./useFlowText";
import { validateFlow } from "./validate";
import "~/features/manuscript/manuscript.css";
import "./story.css";

export default function InteractiveWorkspace({ initial }: { initial: StoryDetail }) {
  const ws = useWorkspace();
  const t = useT();
  const et = useFlowText();
  const [story, setStory] = useState(initial);
  useEffect(() => setStory(initial), [initial]);
  const storyId = initial.id;

  const mutate: Mutate = useCallback(
    async (body) => {
      const res = await ws.api<MutateResult>("manuscript", { body: { storyId, ...body } });
      if (res.story) setStory(res.story);
      return res;
    },
    [ws.api, storyId],
  );

  // Pick up collaborators' chapter changes quietly.
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (Date.now() - last < 15_000) return;
      last = Date.now();
      fetch(`/api/worlds/${ws.world.id}/manuscript?storyId=${storyId}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d?.story && setStory(d.story))
        .catch(() => {});
    };
    const id = setInterval(refresh, 30_000);
    window.addEventListener("focus", refresh);
    return () => {
      clearInterval(id);
      window.removeEventListener("focus", refresh);
    };
  }, [ws.world.id, storyId]);

  const collab = useDocCollab({ id: story.flowDocId! });
  const chapters = useMemo(() => story.chapters.map((c) => ({ id: c.id, title: c.title })), [story.chapters]);
  const flow = useFlow(collab, chapters);
  const { cards, reload } = useFlowCards(ws.world.id);
  const [selectedRaw, setSelected] = useLocalState<string | null>(`story:${storyId}:scene`, null);
  const [view, setView] = useLocalState<FlowView>(`story:${storyId}:view`, "map");
  const [tab, setTab] = useLocalState<InspectorTab>(`story:${storyId}:tab`, "scene");
  const [panelOpen, setPanelOpen] = useLocalState("story:panel-open", true);
  const [mode, setMode] = useState<"build" | "publish">("build");
  const [focusChoice, setFocusChoice] = useState<string | null>(null);
  const [chapterFilter, setChapterFilter] = useState<string | null>(null);
  const [playStart, setPlayStart] = useState<string | null>(null);
  const [playScene, setPlayScene] = useState<string | null>(null);
  const [tour, setTour] = useState(false);
  useEffect(() => {
    if (!readLS(TOUR_KEY)) setTour(true);
  }, []);
  const selected = selectedRaw && flow.scenes.byId[selectedRaw] ? selectedRaw : null;

  const presence = usePresence(collab);
  const { setLocal } = presence;
  useEffect(() => {
    setLocal("scene", selected);
  }, [selected, setLocal]);
  const others = presence.others;
  const issues = useMemo(() => validateFlow(flow.graph, cards), [flow.graph, cards]);
  const undo = useYUndo(collab, ["scenes", "choices", "variables"]);

  const chapterColor = useCallback(
    (id: string | null) => {
      const i = story.chapters.findIndex((c) => c.id === id);
      return i < 0 ? "#71717a" : CHAPTER_COLORS[i % CHAPTER_COLORS.length];
    },
    [story.chapters],
  );

  const select: FlowUI["select"] = useCallback(
    (id, opts = {}) => {
      setSelected(id);
      if (opts.view) setView(opts.view);
      if (opts.tab) setTab(opts.tab);
      else if (id && opts.choiceId) setTab("scene");
      setFocusChoice(opts.choiceId ?? null);
      if (opts.tab || opts.choiceId) {
        setPanelOpen(true);
        setMode("build");
      }
    },
    [setSelected, setView, setTab, setPanelOpen],
  );

  const playFrom = useCallback(
    (id: string | null) => {
      setPlayStart(id);
      if (id) setView("play");
    },
    [setView],
  );

  // ⌘Z / ⇧⌘Z on the map (text undo is handled by the editor itself).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (view !== "map" || !(e.metaKey || e.ctrlKey) || e.key.toLowerCase() !== "z") return;
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      e.preventDefault();
      if (e.shiftKey) undo.redo();
      else undo.undo();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [view, undo]);

  const ui: FlowUI = {
    flow,
    cards,
    reloadCards: reload,
    story,
    mutate,
    selected,
    focusChoice,
    select,
    view,
    setView,
    tab,
    setTab,
    chapterFilter,
    setChapterFilter,
    chapterColor,
    issues,
    others,
    playFrom,
    playStart,
    playScene,
    setPlayScene,
    describe: { graph: flow.graph, cards },
  };

  const synced = !!collab?.synced;
  const words = flowWordCount(flow.graph);

  return (
    <FlowUIProvider value={ui}>
      <div className="flex h-full gap-2 p-2">
        {synced && <StoryRail />}

        <section className="panel relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
          <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line/60 px-2">
            <div className="flex rounded-lg bg-white/5 p-0.5">
              {(
                [
                  { id: "map", icon: "waypoints", labelKey: "story.ws.map" },
                  { id: "write", icon: "pen-line", labelKey: "story.ws.write" },
                  { id: "play", icon: "play", labelKey: "story.ws.playtest" },
                ] as const
              ).map((v) => (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => {
                    if (v.id === "play" && view !== "play") setPlayStart(null);
                    setView(v.id);
                  }}
                  className={cn("flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium transition", view === v.id ? "bg-white text-neutral-900" : "text-fg/75 hover:text-fg")}
                >
                  <Icon name={v.icon} size={13} /> {t(v.labelKey)}
                </button>
              ))}
            </div>
            {!flow.readOnly && view !== "play" && (
              <>
                <Tooltip content={t("story.ws.undoHint")}>
                  <button type="button" aria-label={t("story.ws.undo")} onClick={undo.undo} disabled={!undo.canUndo} className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10 disabled:opacity-30">
                    <Icon name="undo-2" size={15} />
                  </button>
                </Tooltip>
                <Tooltip content={t("story.ws.redoHint")}>
                  <button type="button" aria-label={t("story.ws.redo")} onClick={undo.redo} disabled={!undo.canRedo} className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10 disabled:opacity-30">
                    <Icon name="redo-2" size={15} />
                  </button>
                </Tooltip>
              </>
            )}
            <div className="flex-1" />
            {/* EN · ID: write scenes, titles, choices and variables in another content language. */}
            <ContentLangSwitch className="mr-1" />
            <div className="flex -space-x-1.5">
              {others.slice(0, 5).map((o) => (
                <Tooltip key={o.clientId} content={`${o.user?.name}${o.scene && flow.scenes.byId[o.scene] ? ` · ${et.text(flow.scenes.byId[o.scene], "title")}` : ""}`}>
                  <button
                    type="button"
                    onClick={() => o.scene && flow.scenes.byId[o.scene] && select(o.scene)}
                    className="grid h-6 w-6 place-items-center rounded-full border-2 border-black/40 text-[9px] font-bold text-neutral-900"
                    style={{ background: o.user?.color }}
                  >
                    {o.user?.name.slice(0, 2).toUpperCase()}
                  </button>
                </Tooltip>
              ))}
            </div>
            {collab && collab.status !== "connected" && collab.synced && (
              <Tooltip content={t("manuscript.draft.offline")}>
                <Icon name="cloud-off" size={14} className="mx-1 text-amber-300" />
              </Tooltip>
            )}
            <Tooltip content={t("story.tour.title")}>
              <button type="button" aria-label={t("story.tour.title")} onClick={() => setTour(true)} className="grid h-7 w-7 place-items-center rounded-lg text-fg/70 hover:bg-white/10 hover:text-fg">
                <Icon name="compass" size={14} />
              </button>
            </Tooltip>
            {synced && (
              <Tooltip content={t("story.ws.check")}>
                <button
                  type="button"
                  onClick={() => select(selected, { tab: "issues" })}
                  className={cn(
                    "flex h-7 items-center gap-1 rounded-lg px-2 text-[11px]",
                    issues.some((i) => i.level === "error") ? "text-rose-300 hover:bg-rose-500/10" : issues.some((i) => i.level === "warning") ? "text-amber-300 hover:bg-amber-400/10" : "text-emerald-300 hover:bg-emerald-400/10",
                  )}
                >
                  <Icon name={issues.some((i) => i.level !== "info") ? "stethoscope" : "circle-check"} size={13} />
                  {issues.filter((i) => i.level !== "info").length || t("story.ws.ok")}
                </button>
              </Tooltip>
            )}
            {story.published && story.flowPublishedAt && story.publishSlug && (
              <Tooltip content={t("story.ws.openPublic")}>
                <a
                  href={`/play/${story.publishSlug}${et.translating ? `?lang=${et.lang}` : ""}`}
                  target="_blank"
                  rel="noreferrer"
                  className="flex h-7 items-center gap-1 rounded-lg px-2 text-[11px] text-emerald-300 hover:bg-emerald-400/10"
                >
                  <Icon name="globe" size={13} /> {t("story.ws.live")}
                </a>
              </Tooltip>
            )}
          </div>

          <div className="relative min-h-0 flex-1">
            {!synced ? <EditorLoading collab={collab} /> : view === "map" ? <SceneGraph /> : view === "write" ? <SceneEditor /> : <Playtest />}
            <StoryTour
              open={tour && synced}
              onClose={() => {
                setTour(false);
                writeLS(TOUR_KEY, "1");
              }}
              onStep={(v, m) => {
                if (v) setView(v);
                if (m) {
                  setMode(m);
                  setPanelOpen(true);
                }
              }}
            />
          </div>

          {synced && (
            <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
              <div className="panel-raised pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-2xl">
                <div className="flex rounded-full bg-white/5 p-0.5">
                  {(
                    [
                      { id: "build", icon: "hammer", labelKey: "story.ws.build" },
                      { id: "publish", icon: "book-open-check", labelKey: "story.ws.publish" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        setMode(m.id);
                        setPanelOpen(true);
                      }}
                      className={cn("flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition", mode === m.id ? "bg-white text-neutral-900" : "text-fg/75 hover:text-fg")}
                    >
                      <Icon name={m.icon} size={13} /> {t(m.labelKey)}
                    </button>
                  ))}
                </div>
                <span className="px-2.5 text-xs text-muted tabular-nums">{t("story.ws.stats", { count: flow.scenes.items.length, words: t.number(words) })}</span>
                <Tooltip content={panelOpen ? t("manuscript.ws.hidePanel") : t("manuscript.ws.showPanel")}>
                  <button type="button" aria-label={t("manuscript.ws.togglePanel")} onClick={() => setPanelOpen(!panelOpen)} className={cn("grid h-7 w-7 place-items-center rounded-full transition hover:bg-white/10", panelOpen ? "text-accent" : "text-fg/75")}>
                    <Icon name="panel-right" size={14} />
                  </button>
                </Tooltip>
              </div>
            </div>
          )}
        </section>

        {synced && panelOpen && (mode === "build" ? <Inspector onClose={() => setPanelOpen(false)} /> : <FlowPublishPanel onClose={() => setPanelOpen(false)} onReviewIssues={() => (setMode("build"), setTab("issues"))} />)}
      </div>
    </FlowUIProvider>
  );
}

// ─── Left rail: chapters & scenes ───────────────────────────────────────────

function StoryRail() {
  const ui = useFlowUI();
  const ws = useWorkspace();
  const t = useT();
  const et = useFlowText();
  const L = useEditorLang();
  const ro = ui.flow.readOnly;
  // Chapter titles in the content language (Manuscript `chapters.i18n`), falling back to the default language.
  const trChapter = (ch: ChapterInfo) => (L.translating ? (ch.i18n?.[L.lang]?.title ?? "") : "");
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [renaming, setRenaming] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<ChapterInfo | null>(null);
  const scenes = orderedScenes(ui);
  const known = new Set(ui.story.chapters.map((c) => c.id));
  const loose = scenes.filter((s) => !s.chapterId || !known.has(s.chapterId));
  const g = ui.flow.graph;
  const start = ui.flow.settings.startSceneId ?? startSceneOf(g);

  const addScene = (chapterId: string | null) => {
    const own = ui.flow.scenes.items.filter((s) => s.chapterId === chapterId);
    const x = own.length ? Math.max(...own.map((s) => s.x)) + 330 : Math.max(0, ...ui.flow.scenes.items.map((s) => s.x)) + 330;
    const y = own.length ? own.reduce((a, s) => (s.x > a.x ? s : a), own[0]).y : 0;
    ui.select(ui.flow.addScene({ chapterId, x, y }), { view: "write" });
  };

  const sceneRow = (s: (typeof scenes)[number]) => {
    const end = s.ending ? ENDING_META[s.ending.kind] : null;
    const here = ui.others.filter((o) => o.scene === s.id);
    return (
      <button
        key={s.id}
        type="button"
        onClick={() => ui.select(s.id)}
        onDoubleClick={() => ui.select(s.id, { view: "write" })}
        className={cn("flex w-full items-center gap-1.5 rounded-md py-1 pr-1.5 pl-6 text-left text-xs transition", ui.selected === s.id ? "bg-white/10 text-fg" : "text-fg/75 hover:bg-white/5")}
      >
        <Icon name={start === s.id ? "flag" : end ? end.icon : "file-text"} size={12} className="shrink-0" style={{ color: start === s.id ? "#6ee7b7" : end?.color }} />
        <span className={cn("min-w-0 flex-1 truncate", et.missing(s, "title") && "italic opacity-70")}>{et.text(s, "title") || t("story.scene.untitled")}</span>
        {here.map((o) => (
          <span key={o.clientId} className="h-1.5 w-1.5 rounded-full" style={{ background: o.user?.color }} aria-label={o.user?.name} />
        ))}
      </button>
    );
  };

  return (
    <aside className="panel flex w-[250px] shrink-0 flex-col overflow-hidden rounded-2xl max-md:hidden">
      <div className="border-b border-line/60 p-3">
        <Link to={`${ws.base}/manuscript`} className="mb-2 flex items-center gap-1 text-[11px] text-muted hover:text-fg">
          <Icon name="arrow-left" size={12} /> {t("manuscript.shelf.title")}
        </Link>
        <h2 className="font-heading truncate text-base" lang={L.lang}>
          {(L.translating && ui.story.i18n?.[L.lang]?.title) || ui.story.title}
        </h2>
        <div className="mt-1 flex items-center gap-1 text-[10px] text-cyan-300">
          <Icon name="git-fork" size={11} /> {t("manuscript.shelf.interactiveStory")}
        </div>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-1.5">
        {ui.story.chapters.map((ch, i) => {
          const list = scenes.filter((s) => s.chapterId === ch.id);
          const open = !collapsed[ch.id];
          return (
            <div key={ch.id} className="mb-1">
              <div className="group flex items-center gap-1 rounded-md px-1 py-1 hover:bg-white/5">
                <button type="button" aria-label={open ? t("story.rail.collapse") : t("story.rail.expand")} onClick={() => setCollapsed((c) => ({ ...c, [ch.id]: open }))} className="grid h-5 w-5 place-items-center text-muted">
                  <Icon name={open ? "chevron-down" : "chevron-right"} size={12} />
                </button>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: ui.chapterColor(ch.id) }} />
                {renaming === ch.id ? (
                  <input
                    autoFocus
                    defaultValue={L.translating ? trChapter(ch) : ch.title}
                    placeholder={L.translating ? ch.title : undefined}
                    lang={L.lang}
                    className="h-6 min-w-0 flex-1 rounded bg-white/10 px-1 text-xs outline-none"
                    onBlur={(e) => {
                      setRenaming(null);
                      const v = e.target.value.trim();
                      // While translating, renaming writes the chapter's title in that language (empty = the original).
                      if (L.translating) {
                        if (v !== trChapter(ch)) ui.mutate({ intent: "updateChapter", chapterId: ch.id, i18n: { [L.lang]: { title: v } } });
                      } else if (v && v !== ch.title) ui.mutate({ intent: "updateChapter", chapterId: ch.id, title: v });
                    }}
                    onKeyDown={(e) => (e.key === "Enter" ? e.currentTarget.blur() : e.key === "Escape" && setRenaming(null))}
                  />
                ) : (
                  <button
                    type="button"
                    className={cn("min-w-0 flex-1 truncate text-left text-xs font-medium", L.translating && !trChapter(ch) && "italic opacity-70")}
                    onClick={() => ui.setChapterFilter(ui.chapterFilter === ch.id ? null : ch.id)}
                    onDoubleClick={() => !ro && setRenaming(ch.id)}
                    aria-label={t("story.rail.chapterHint")}
                  >
                    {i + 1}. {trChapter(ch) || ch.title}
                  </button>
                )}
                <span className="text-[10px] text-muted tabular-nums group-hover:hidden">{list.length}</span>
                {!ro && (
                  <span className="hidden items-center group-hover:flex">
                    <RowBtn icon="plus" label={t("story.rail.addScene")} onClick={() => addScene(ch.id)} />
                    <RowBtn icon="pencil" label={t("common.rename")} onClick={() => setRenaming(ch.id)} />
                    <RowBtn icon="arrow-up" label={t("common.moveUp")} disabled={i === 0} onClick={() => ui.mutate({ intent: "moveChapter", chapterId: ch.id, dir: -1 })} />
                    <RowBtn icon="trash-2" label={t("manuscript.chapters.delete")} onClick={() => setConfirm(ch)} />
                  </span>
                )}
              </div>
              {open && list.map(sceneRow)}
              {open && !list.length && !ro && (
                <button type="button" onClick={() => addScene(ch.id)} className="ml-6 py-1 text-[11px] text-muted hover:text-fg">
                  {t("story.rail.firstScene")}
                </button>
              )}
            </div>
          );
        })}
        {loose.length > 0 && (
          <div className="mb-1">
            <div className="px-2 py-1 text-[11px] text-muted">{t("story.noChapter")}</div>
            {loose.map(sceneRow)}
          </div>
        )}
        {!ro && (
          <button
            type="button"
            onClick={async () => {
              const r = await ui.mutate({ intent: "createChapter", afterId: ui.story.chapters[ui.story.chapters.length - 1]?.id ?? null });
              if (r.chapterId) setRenaming(r.chapterId);
            }}
            className="mt-1 flex w-full items-center gap-1.5 rounded-md px-2 py-1.5 text-xs text-muted hover:bg-white/5 hover:text-fg"
          >
            <Icon name="plus" size={13} /> {t("story.rail.chapter")}
          </button>
        )}
      </div>
      <div className="grid grid-cols-3 gap-1 border-t border-line/60 px-2 py-2 text-center text-[10px] text-muted">
        <div>
          <div className="text-sm font-semibold text-fg tabular-nums">{Object.values(g.choices).filter((c) => c.kind !== "auto").length}</div>
          {t("story.rail.choices")}
        </div>
        <div>
          <div className="text-sm font-semibold text-fg tabular-nums">{endingsOf(g).length}</div>
          {t("story.rail.endings")}
        </div>
        <div>
          <div className="text-sm font-semibold text-fg tabular-nums">{Object.keys(g.variables).length}</div>
          {t("story.rail.variables")}
        </div>
      </div>

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent title={t("manuscript.shelf.deleteTitle", { title: confirm?.title ?? "" })} description={t("story.rail.deleteChapterBody")}>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const ch = confirm!;
                setConfirm(null);
                ui.mutate({ intent: "deleteChapter", chapterId: ch.id });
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

function RowBtn({ icon, label, onClick, disabled }: { icon: string; label: string; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      aria-label={label}
      disabled={disabled}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="grid h-5 w-5 place-items-center rounded text-fg/60 hover:bg-white/10 hover:text-fg disabled:opacity-25"
    >
      <Icon name={icon} size={11} />
    </button>
  );
}
