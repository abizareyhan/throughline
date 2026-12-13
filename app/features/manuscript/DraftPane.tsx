// One chapter's writing pane: draft switcher, presence, revision history and the collaborative editor.
import { EditorContent, type Editor } from "@tiptap/react";
import { useEffect, useRef, useState } from "react";
import { usePresence, type CollabHandle } from "~/collab/client";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { Dialog, DialogContent, DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownSeparator, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { ContentLangSwitch, UntranslatedOverlay, copyFragment, useEditorLang, useFragmentFilled } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { googleFontsHref } from "~/lib/themes";
import { useWorkspace } from "~/workspace/context";
import { EditorLoading, useDocCollab } from "~/workspace/EditorHost";
import type { EditorDoc } from "~/workspace/editor-types";
import { VersionHistory } from "~/workspace/VersionHistory";
import { isLight } from "./BookCover";
import { SelectionBubble } from "./editor/SelectionBubble";
import { useManuscriptEditor } from "./editor/useManuscriptEditor";
import type { Mutate } from "./hooks";
import { fmt, wordCount } from "./stats";
import type { ChapterInfo, TiptapJSON } from "./types";

export interface WriteStyle {
  background?: string | null;
  font?: string | null;
  page?: boolean;
  width?: "narrow" | "normal" | "wide";
}

export interface LiveDoc {
  chapterId: string;
  draftId: string;
  doc: TiptapJSON;
  /** Set when `doc` is a translation (`body@<lang>`), not the default-language body. */
  lang?: string;
}

export interface DraftPaneProps {
  chapter: ChapterInfo;
  number: number;
  mutate: Mutate;
  writeStyle: WriteStyle;
  hidden?: boolean;
  className?: string;
  onEditor?: (editor: Editor | null) => void;
  onWords?: (chapterId: string, words: number) => void;
  onLiveDoc?: (v: LiveDoc) => void;
  onAddNote?: (text: string, chapterId: string) => void;
  onCreateCard?: (text: string) => void;
  onOpenCard?: (id: string) => void;
  onClose?: () => void;
}

export function DraftPane(props: DraftPaneProps) {
  const draftId = props.chapter.currentDraftId;
  const t = useT();
  return (
    <div className={cn("relative flex min-h-0 flex-1 flex-col", props.hidden && "hidden", props.className)}>
      {draftId ? (
        <DraftPaneInner key={draftId} draftId={draftId} {...props} />
      ) : (
        <div className="grid flex-1 place-items-center text-sm text-muted">{t("manuscript.draft.noDraft")}</div>
      )}
    </div>
  );
}

function DraftPaneInner({ draftId, chapter, number, mutate, writeStyle, onEditor, onWords, onLiveDoc, onAddNote, onCreateCard, onOpenCard, onClose }: DraftPaneProps & { draftId: string }) {
  const ws = useWorkspace();
  const collab = useDocCollab({ id: draftId });
  const presence = usePresence(collab);
  const [history, setHistory] = useState(false);
  const [editor, setEditor] = useState<Editor | null>(null);
  const readOnly = !ws.canEdit;
  const bg = writeStyle.background ?? null;
  const lightBg = !!bg && isLight(bg);
  const t = useT();

  return (
    <>
      <header className="flex h-11 shrink-0 items-center gap-2 border-b border-line/60 px-3">
        <span className="shrink-0 text-[11px] tracking-wider whitespace-nowrap text-muted uppercase">{t("manuscript.reader.chapterNo", { n: number })}</span>
        <DraftMenu chapter={chapter} mutate={mutate} editor={editor} readOnly={readOnly} />
        <div className="flex-1" />
        {/* EN · ID: write this chapter in another content language (`body@<lang>` of the same draft). */}
        <ContentLangSwitch />
        <div className="flex -space-x-1.5">
          {presence.others.slice(0, 5).map((s) => (
            <Tooltip key={s.clientId} content={t("manuscript.draft.writingHere", { name: s.user?.name ?? "" })}>
              <span className="grid h-6 w-6 place-items-center rounded-full border-2 border-black/40 text-[9px] font-bold text-neutral-900" style={{ background: s.user?.color }}>
                {s.user?.name.slice(0, 2).toUpperCase()}
              </span>
            </Tooltip>
          ))}
        </div>
        {collab && collab.status !== "connected" && collab.synced && (
          <Tooltip content={t("manuscript.draft.offline")}>
            <Icon name="cloud-off" size={14} className="text-amber-300" />
          </Tooltip>
        )}
        <Tooltip content={t("manuscript.draft.historyHint")}>
          <button aria-label={t("manuscript.draft.history")} onClick={() => setHistory(true)} className="grid h-7 w-7 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
            <Icon name="history" size={15} />
          </button>
        </Tooltip>
        {onClose && (
          <Tooltip content={t("manuscript.draft.closePaneHint")}>
            <button aria-label={t("manuscript.draft.closePane")} onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
              <Icon name="x" size={15} />
            </button>
          </Tooltip>
        )}
      </header>
      <div
        data-manuscript-scroll
        className="relative min-h-0 flex-1 overflow-y-auto scrollbar-thin"
        style={
          bg
            ? ({
                background: bg,
                ...(lightBg ? { color: "#27221c", "--tl-text": "#27221c", "--tl-muted": "rgba(39,34,28,.55)", "--tl-border": "rgba(0,0,0,.12)" } : {}),
              } as React.CSSProperties)
            : undefined
        }
      >
        {collab?.synced ? (
          <EditorArea
            collab={collab}
            chapter={chapter}
            mutate={mutate}
            readOnly={readOnly}
            writeStyle={writeStyle}
            onEditor={(e) => {
              setEditor(e);
              onEditor?.(e);
            }}
            onWords={onWords}
            onLiveDoc={onLiveDoc}
            onAddNote={onAddNote}
            onCreateCard={onCreateCard}
            onOpenCard={onOpenCard}
          />
        ) : (
          <EditorLoading collab={collab} />
        )}
      </div>
      {history && (
        <VersionHistory doc={{ id: draftId, worldId: ws.world.id, kind: "draft", title: chapter.title } as EditorDoc} onClose={() => setHistory(false)} />
      )}
    </>
  );
}

function EditorArea({
  collab,
  chapter,
  mutate,
  readOnly,
  writeStyle,
  onEditor,
  onWords,
  onLiveDoc,
  onAddNote,
  onCreateCard,
  onOpenCard,
}: {
  collab: CollabHandle;
  chapter: ChapterInfo;
  mutate: Mutate;
  readOnly: boolean;
  writeStyle: WriteStyle;
  onEditor: (e: Editor | null) => void;
  onWords?: DraftPaneProps["onWords"];
  onLiveDoc?: DraftPaneProps["onLiveDoc"];
  onAddNote?: DraftPaneProps["onAddNote"];
  onCreateCard?: DraftPaneProps["onCreateCard"];
  onOpenCard?: DraftPaneProps["onOpenCard"];
}) {
  const pageRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<Editor | null>(null);
  // Content language: a translation is the same draft's `body@<lang>` fragment (collaborative, derived, published).
  const L = useEditorLang();
  const field = L.translating ? `body@${L.lang}` : "body";
  const sourceFilled = useFragmentFilled(collab, "body");
  const filled = useFragmentFilled(collab, field);
  const showSource = L.translating && sourceFilled && !filled;

  const font = writeStyle.font;
  const width = writeStyle.width === "narrow" ? "max-w-[36rem]" : writeStyle.width === "wide" ? "max-w-[60rem]" : "max-w-[46rem]";
  return (
    <div className={cn("mx-auto w-full px-4 pt-8 pb-28", width)} lang={L.lang}>
      {font && <link rel="stylesheet" href={googleFontsHref([font])} />}
      <div
        ref={pageRef}
        className={cn("relative", writeStyle.page ? "manuscript-page min-h-[calc(100vh-12rem)] px-[clamp(1.5rem,6vw,4.5rem)] py-14" : "px-2")}
        style={font ? { fontFamily: `"${font}", Georgia, serif` } : undefined}
      >
        <ChapterTitle chapter={chapter} mutate={mutate} readOnly={readOnly} customFont={!!font} onEnter={() => editorRef.current?.commands.focus("start")} />
        {showSource ? (
          // Untranslated chapter: the source greyed out + "Translate" (copies it into `body@<lang>` to edit).
          <UntranslatedOverlay readOnly={readOnly} onTranslate={() => copyFragment(collab, "body", field)}>
            <div lang={L.defaultLang}>
              <SourcePreview collab={collab} chapterId={chapter.id} onLiveDoc={onLiveDoc} />
            </div>
          </UntranslatedOverlay>
        ) : (
          <DraftEditor
            key={field}
            collab={collab}
            field={field}
            lang={L.translating ? L.lang : null}
            chapter={chapter}
            readOnly={readOnly}
            pageRef={pageRef}
            onEditor={(e) => {
              editorRef.current = e;
              onEditor(e);
            }}
            onWords={onWords}
            onLiveDoc={onLiveDoc}
            onAddNote={onAddNote}
            onCreateCard={onCreateCard}
            onOpenCard={onOpenCard}
          />
        )}
      </div>
    </div>
  );
}

/** The collaborative editor on one fragment of the draft (`body`, or `body@<lang>` while translating). */
function DraftEditor({
  collab,
  field,
  lang,
  chapter,
  readOnly,
  pageRef,
  onEditor,
  onWords,
  onLiveDoc,
  onAddNote,
  onCreateCard,
  onOpenCard,
}: {
  collab: CollabHandle;
  field: string;
  /** Translation language (null = the default language). */
  lang: string | null;
  chapter: ChapterInfo;
  readOnly: boolean;
  pageRef: React.RefObject<HTMLDivElement | null>;
  onEditor: (e: Editor | null) => void;
  onWords?: DraftPaneProps["onWords"];
  onLiveDoc?: DraftPaneProps["onLiveDoc"];
  onAddNote?: DraftPaneProps["onAddNote"];
  onCreateCard?: DraftPaneProps["onCreateCard"];
  onOpenCard?: DraftPaneProps["onOpenCard"];
}) {
  const t = useT();
  const L = useEditorLang();
  const cb = useRef({ onEditor, onWords, onLiveDoc, chapterId: chapter.id, draftId: collab.docId, lang });
  cb.current = { onEditor, onWords, onLiveDoc, chapterId: chapter.id, draftId: collab.docId, lang };
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const editor = useManuscriptEditor({
    collab,
    readOnly,
    field,
    placeholder: readOnly ? "" : lang ? t("manuscript.draft.translatePlaceholder", { language: L.name(lang) }) : t("manuscript.draft.placeholder"),
    onOpenCard,
    onUpdate: (e) => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (e.isDestroyed) return;
        const c = cb.current;
        // Word counts stay the manuscript's (default language); a translation is reported with its language.
        if (!c.lang) c.onWords?.(c.chapterId, wordCount(e.getText()));
        c.onLiveDoc?.({ chapterId: c.chapterId, draftId: c.draftId, doc: e.getJSON() as TiptapJSON, ...(c.lang ? { lang: c.lang } : {}) });
      }, 350);
    },
  });

  useEffect(() => {
    cb.current.onEditor(editor);
    return () => cb.current.onEditor(null);
  }, [editor]);
  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  return (
    <>
      <EditorContent editor={editor} className="[&_.ProseMirror]:min-h-[45vh]" />
      {editor && !readOnly && (
        <SelectionBubble editor={editor} container={pageRef} onAddNote={onAddNote ? (x) => onAddNote(x, chapter.id) : undefined} onCreateCard={onCreateCard} />
      )}
    </>
  );
}

/** Read-only default-language text shown (greyed) under an untranslated chapter. */
function SourcePreview({ collab, chapterId, onLiveDoc }: { collab: CollabHandle; chapterId: string; onLiveDoc?: DraftPaneProps["onLiveDoc"] }) {
  const live = useRef(onLiveDoc);
  live.current = onLiveDoc;
  // Readers get the default language for this chapter, so the publish preview shows it too.
  const editor = useManuscriptEditor({
    collab,
    readOnly: true,
    field: "body",
    highlight: false,
    onUpdate: (e) => !e.isDestroyed && live.current?.({ chapterId, draftId: collab.docId, doc: e.getJSON() as TiptapJSON }),
  });
  return <EditorContent editor={editor} />;
}

function ChapterTitle({ chapter, mutate, readOnly, customFont, onEnter }: { chapter: ChapterInfo; mutate: Mutate; readOnly: boolean; customFont: boolean; onEnter: () => void }) {
  const tr = useT();
  const L = useEditorLang();
  // While translating, the title field edits `chapters.i18n[lang].title` (empty = use the original).
  const current = L.translating ? (chapter.i18n?.[L.lang]?.title ?? "") : chapter.title;
  const [v, setV] = useState(current);
  useEffect(() => setV(current), [current]);
  const save = () => {
    const t = v.trim();
    if (L.translating) {
      if (t !== current) mutate({ intent: "updateChapter", chapterId: chapter.id, i18n: { [L.lang]: { title: t } } });
      return;
    }
    if (!t) return setV(chapter.title);
    if (t !== chapter.title) mutate({ intent: "updateChapter", chapterId: chapter.id, title: t });
  };
  return (
    <input
      aria-label={tr("manuscript.draft.chapterTitle")}
      value={v}
      readOnly={readOnly}
      onChange={(e) => setV(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          save();
          onEnter();
        }
      }}
      placeholder={L.translating ? chapter.title : tr("manuscript.draft.chapterTitle")}
      maxLength={140}
      className={cn("mb-6 w-full bg-transparent text-[2rem] leading-tight font-medium text-fg outline-none placeholder:text-muted/60", !customFont && "font-display")}
    />
  );
}

function DraftMenu({ chapter, mutate, editor, readOnly }: { chapter: ChapterInfo; mutate: Mutate; editor: Editor | null; readOnly: boolean }) {
  const current = chapter.drafts.find((d) => d.id === chapter.currentDraftId) ?? chapter.drafts[0];
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const t = useT();
  return (
    <>
      <DropdownMenu>
        <DropdownTrigger asChild>
          <button className="panel flex h-7 max-w-52 items-center gap-1.5 rounded-lg px-2 text-xs hover:bg-white/10" aria-label={t("manuscript.draft.drafts")}>
            <Icon name="git-branch" size={13} />
            <span className="truncate">{current?.name ?? t("manuscript.draft.draft")}</span>
            {chapter.drafts.length > 1 && <span className="rounded bg-white/10 px-1 text-[10px] text-muted">{chapter.drafts.length}</span>}
            <Icon name="chevron-down" size={12} className="opacity-60" />
          </button>
        </DropdownTrigger>
        <DropdownContent align="start" className="w-64">
          <DropdownLabel>{t("manuscript.draft.menuLabel")}</DropdownLabel>
          {chapter.drafts.map((d) => (
            <DropdownItem
              key={d.id}
              icon={d.id === current?.id ? "check" : "file-text"}
              shortcut={`${fmt(d.words)} w`}
              onSelect={() => d.id !== current?.id && mutate({ intent: "switchDraft", chapterId: chapter.id, draftId: d.id })}
            >
              {d.name}
            </DropdownItem>
          ))}
          {!readOnly && (
            <>
              <DropdownSeparator />
              <DropdownItem icon="file-plus" onSelect={() => mutate({ intent: "createDraft", chapterId: chapter.id })}>
                {t("manuscript.draft.newBlank")}
              </DropdownItem>
              <DropdownItem
                icon="copy"
                onSelect={() => mutate({ intent: "createDraft", chapterId: chapter.id, fromDraftId: current?.id, content: editor && !editor.isDestroyed ? editor.getJSON() : undefined })}
              >
                {t("manuscript.draft.duplicate")}
              </DropdownItem>
              <DropdownItem
                icon="pencil"
                onSelect={() => {
                  setName(current?.name ?? "");
                  setRenaming(true);
                }}
              >
                {t("manuscript.draft.renameMenu")}
              </DropdownItem>
              {chapter.drafts.length > 1 && (
                <DropdownItem icon="trash-2" danger onSelect={() => setConfirmDelete(true)}>
                  {t("manuscript.draft.deleteMenu")}
                </DropdownItem>
              )}
            </>
          )}
        </DropdownContent>
      </DropdownMenu>

      <Dialog open={renaming} onOpenChange={setRenaming}>
        <DialogContent title={t("manuscript.draft.renameTitle")}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (current) mutate({ intent: "renameDraft", chapterId: chapter.id, draftId: current.id, name });
              setRenaming(false);
            }}
          >
            <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={80} placeholder={t("manuscript.draft.renamePlaceholder")} />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" onClick={() => setRenaming(false)}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" variant="primary">
                {t("common.rename")}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent title={t("manuscript.shelf.deleteTitle", { title: current?.name ?? "" })} description={t("manuscript.draft.deleteBody")}>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmDelete(false);
                if (current) mutate({ intent: "deleteDraft", chapterId: chapter.id, draftId: current.id });
              }}
            >
              {t("manuscript.draft.delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </>
  );
}
