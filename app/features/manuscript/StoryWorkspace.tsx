// The Manuscript story workspace: chapter list · draft editor(s) · side panel, with Write ↔ Publish modes.
import type { Editor } from "@tiptap/react";
import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { useEditorLang } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { googleFontsHref } from "~/lib/themes";
import { useWorkspace } from "~/workspace/context";
import { useCreateCard } from "~/workspace/TypePicker";
import { ChapterList } from "./ChapterList";
import { ChapterView, DEFAULT_READER_FONT, resolveChapterTheme } from "./ChapterView";
import { DraftPane, type LiveDoc, type WriteStyle } from "./DraftPane";
import type { Mutate, MutateResult } from "./hooks";
import { PublishPanel, type PublishTab } from "./PublishPanel";
import { SidePanel, type WriteTab } from "./SidePanel";
import { fmt, readingTime } from "./stats";
import type { StoryDetail } from "./types";
import "./manuscript.css";

export function StoryWorkspace({ initial }: { initial: StoryDetail }) {
  const ws = useWorkspace();
  const createCard = useCreateCard();
  const t = useT();
  const L = useEditorLang();
  const [story, setStory] = useState(initial);
  const storyId = initial.id;
  useEffect(() => setStory(initial), [initial]);

  const mutate: Mutate = useCallback(
    async (body) => {
      const res = await ws.api<MutateResult>("manuscript", { body: { storyId, ...body } });
      if (res.story) setStory(res.story);
      return res;
    },
    [ws.api, storyId],
  );

  // Pick up collaborators' structural changes (new chapters, drafts, notes) quietly.
  useEffect(() => {
    let last = Date.now();
    const refresh = () => {
      if (Date.now() - last < 15_000) return;
      last = Date.now();
      return fetch(`/api/worlds/${ws.world.id}/manuscript?storyId=${storyId}`)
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

  const [savedChapter, setSavedChapter] = useLocalState<string | null>(`manuscript:${storyId}:chapter`, null);
  const active = story.chapters.find((c) => c.id === savedChapter) ?? story.chapters[0] ?? null;
  const activeIndex = active ? story.chapters.indexOf(active) : -1;
  const [besideId, setBesideId] = useState<string | null>(null);
  const beside = besideId && besideId !== active?.id ? (story.chapters.find((c) => c.id === besideId) ?? null) : null;

  const [mode, setMode] = useState<"write" | "publish">("write");
  const [panelOpen, setPanelOpen] = useLocalState("manuscript:panel-open", true);
  const [tab, setTab] = useState<WriteTab>("notes");
  const [pubTab, setPubTab] = useState<PublishTab>("publish");
  const [focus, setFocus] = useState(false);
  const [writeStyle, setWriteStyle] = useLocalState<WriteStyle>(`manuscript:${storyId}:view`, {});
  const [cardId, setCardId] = useState<string | null>(null);
  const [focusNoteId, setFocusNoteId] = useState<string | null>(null);
  const [liveWords, setLiveWords] = useState<Record<string, number>>({});
  const [live, setLive] = useState<LiveDoc | null>(null);
  const editorRef = useRef<Editor | null>(null);
  const liveRef = useRef<LiveDoc | null>(null);
  liveRef.current = live;
  const getEditor = useCallback(() => editorRef.current, []);

  useEffect(() => {
    if (!focus) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setFocus(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [focus]);

  const openCard = useCallback(
    (id: string) => {
      setCardId(id);
      setTab("cards");
      setMode("write");
      setPanelOpen(true);
    },
    [setPanelOpen],
  );
  const addNote = useCallback(
    async (text: string, chapterId: string) => {
      const r = await mutate({ intent: "createNote", chapterId, anchorText: text });
      if (r.noteId) {
        setFocusNoteId(r.noteId);
        setTab("notes");
        setPanelOpen(true);
        setFocus(false);
      }
    },
    [mutate, setPanelOpen],
  );
  const cardFromText = useCallback(
    async (text: string) => {
      if (!text) return;
      const id = await createCard({ title: text, open: false });
      if (id) {
        toast.success(t("manuscript.ws.cardCreated", { title: text }));
        openCard(id);
      }
    },
    [createCard, openCard, t],
  );
  const onWords = useCallback((chapterId: string, words: number) => setLiveWords((p) => (p[chapterId] === words ? p : { ...p, [chapterId]: words })), []);

  const words = active ? (liveWords[active.id] ?? active.words) : 0;
  const previewDoc = active && live?.chapterId === active.id ? live.doc : null;
  const theme = resolveChapterTheme(active?.style, story.styling);

  const paneProps = {
    mutate,
    writeStyle,
    onWords,
    onAddNote: ws.canEdit ? addNote : undefined,
    onCreateCard: ws.canEdit ? cardFromText : undefined,
    onOpenCard: openCard,
  };

  return (
    <div className="flex h-full gap-2 p-2">
      <ChapterList
        className={cn(focus && "hidden")}
        story={story}
        activeId={active?.id ?? null}
        besideId={beside?.id ?? null}
        liveWords={liveWords}
        mutate={mutate}
        onSelect={(id) => {
          setSavedChapter(id);
          if (id === besideId) setBesideId(null);
        }}
        onBeside={(id) => {
          setBesideId(id);
          setMode("write");
        }}
      />

      <div className={cn("relative flex min-w-0 flex-1 gap-2", focus && "fixed inset-0 z-40 bg-[#08070b]/95 p-4 backdrop-blur-sm")}>
        <section className={cn("panel relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl", focus && "mx-auto w-full max-w-5xl")}>
          {active ? (
            <>
              <DraftPane
                {...paneProps}
                chapter={active}
                number={activeIndex + 1}
                hidden={mode === "publish" && !focus}
                onEditor={(e) => {
                  editorRef.current = e;
                  if (!e) setLive(null);
                }}
                onLiveDoc={setLive}
              />
              {mode === "publish" && !focus && (
                <div className="relative min-h-0 flex-1 overflow-hidden">
                  <link rel="stylesheet" href={googleFontsHref([theme.font || DEFAULT_READER_FONT])} />
                  {previewDoc ? (
                    <ChapterView key={active.id} chapter={active} doc={previewDoc} number={activeIndex + 1} storyStyling={story.styling} />
                  ) : (
                    <div className="grid h-full place-items-center text-sm text-muted">
                      <span className="flex items-center gap-2">
                        <Icon name="loader-circle" size={15} className="animate-spin" /> {t("manuscript.ws.preparingPreview")}
                      </span>
                    </div>
                  )}
                  <div className="pointer-events-none absolute top-3 left-3 rounded-full bg-black/50 px-2.5 py-1 text-[11px] text-white/80 backdrop-blur">
                    {L.translating ? t("manuscript.ws.readerPreviewIn", { language: L.name(L.lang) }) : t("manuscript.ws.readerPreview")}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="grid flex-1 place-items-center p-6 text-center">
              <div>
                <Icon name="pen-line" size={26} className="mx-auto mb-3 text-accent" />
                <p className="text-sm text-muted">{t("manuscript.ws.noChapters")}</p>
                {ws.canEdit && (
                  <Button
                    variant="primary"
                    size="sm"
                    className="mt-4"
                    onClick={async () => {
                      const r = await mutate({ intent: "createChapter" });
                      if (r.chapterId) setSavedChapter(r.chapterId);
                    }}
                  >
                    <Icon name="plus" size={14} /> {t("manuscript.ws.firstChapter")}
                  </Button>
                )}
              </div>
            </div>
          )}

          {/* Bottom menu: Write ↔ Publish, stats, focus, panel */}
          <div className="pointer-events-none absolute inset-x-0 bottom-3 z-20 flex justify-center">
            <div className="panel-raised pointer-events-auto flex items-center gap-1 rounded-full p-1 shadow-2xl">
              {!focus && (
                <div className="flex rounded-full bg-white/5 p-0.5">
                  {(
                    [
                      { id: "write", icon: "pen-line", labelKey: "manuscript.ws.write" },
                      { id: "publish", icon: "book-open-check", labelKey: "manuscript.ws.publish" },
                    ] as const
                  ).map((m) => (
                    <button
                      key={m.id}
                      type="button"
                      onClick={() => {
                        if (m.id === "publish" && editorRef.current && active && !editorRef.current.isDestroyed && active.currentDraftId) {
                          setLive({ chapterId: active.id, draftId: active.currentDraftId, doc: editorRef.current.getJSON() as LiveDoc["doc"], ...(L.translating ? { lang: L.lang } : {}) });
                        }
                        setMode(m.id);
                      }}
                      className={cn("flex h-7 items-center gap-1.5 rounded-full px-3 text-xs font-medium transition", mode === m.id ? "bg-white text-neutral-900" : "text-fg/75 hover:text-fg")}
                    >
                      <Icon name={m.icon} size={13} /> {t(m.labelKey)}
                    </button>
                  ))}
                </div>
              )}
              <Tooltip content={t("manuscript.ws.toRead", { time: readingTime(words) })}>
                <span className="px-2.5 text-xs text-muted tabular-nums">{t("manuscript.ws.words", { count: words, n: fmt(words) })}</span>
              </Tooltip>
              <Tooltip content={focus ? t("manuscript.ws.exitFocusHint") : t("manuscript.ws.focus")}>
                <button
                  type="button"
                  aria-label={focus ? t("manuscript.ws.exitFocus") : t("manuscript.ws.focus")}
                  onClick={() => {
                    setFocus((f) => !f);
                    setMode("write");
                  }}
                  className={cn("grid h-7 w-7 place-items-center rounded-full transition", focus ? "bg-white/15 text-accent" : "text-fg/75 hover:bg-white/10")}
                >
                  <Icon name={focus ? "minimize-2" : "scan"} size={14} />
                </button>
              </Tooltip>
              {!focus && (
                <Tooltip content={panelOpen ? t("manuscript.ws.hidePanel") : t("manuscript.ws.showPanel")}>
                  <button
                    type="button"
                    aria-label={t("manuscript.ws.togglePanel")}
                    onClick={() => setPanelOpen(!panelOpen)}
                    className={cn("grid h-7 w-7 place-items-center rounded-full transition", panelOpen ? "text-accent" : "text-fg/75", "hover:bg-white/10")}
                  >
                    <Icon name="panel-right" size={14} />
                  </button>
                </Tooltip>
              )}
            </div>
          </div>
        </section>

        {beside && !focus && mode === "write" && (
          <section className="panel relative flex min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
            <DraftPane {...paneProps} chapter={beside} number={story.chapters.indexOf(beside) + 1} onClose={() => setBesideId(null)} />
          </section>
        )}
      </div>

      {panelOpen &&
        !focus &&
        (mode === "write" ? (
          <SidePanel
            story={story}
            chapter={active}
            mutate={mutate}
            tab={tab}
            setTab={setTab}
            getEditor={getEditor}
            textVersion={words}
            cardId={cardId}
            setCardId={setCardId}
            focusNoteId={focusNoteId}
            setFocusNoteId={setFocusNoteId}
            writeStyle={writeStyle}
            setWriteStyle={setWriteStyle}
            onOpenCard={openCard}
            onClose={() => setPanelOpen(false)}
          />
        ) : (
          <PublishPanel
            story={story}
            chapter={active}
            mutate={mutate}
            tab={pubTab}
            setTab={setPubTab}
            liveWords={liveWords}
            getLive={() => liveRef.current}
            onSelectChapter={setSavedChapter}
            onClose={() => setPanelOpen(false)}
          />
        ))}
    </div>
  );
}
