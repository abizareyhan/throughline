// Story notes: per chapter + general, optionally anchored to a highlighted passage.
import { EditorContent, type Editor } from "@tiptap/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import type { CollabHandle } from "~/collab/client";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { timeAgo } from "~/lib/time";
import { useWorkspace } from "~/workspace/context";
import { useDocCollab } from "~/workspace/EditorHost";
import { findAndSelect, useManuscriptEditor } from "./editor/useManuscriptEditor";
import type { Mutate } from "./hooks";
import type { ChapterInfo, NoteInfo, StoryDetail } from "./types";

export function NotesTab({
  story,
  chapter,
  mutate,
  focusNoteId,
  setFocusNoteId,
  getEditor,
  onOpenCard,
}: {
  story: StoryDetail;
  chapter: ChapterInfo | null;
  mutate: Mutate;
  focusNoteId: string | null;
  setFocusNoteId: (id: string | null) => void;
  getEditor: () => Editor | null;
  onOpenCard: (id: string) => void;
}) {
  const ws = useWorkspace();
  const [showOthers, setShowOthers] = useState(false);
  const mine = chapter ? story.notes.filter((n) => n.chapterId === chapter.id) : [];
  const general = story.notes.filter((n) => !n.chapterId);
  const others = story.notes.filter((n) => n.chapterId && n.chapterId !== chapter?.id);
  const chapterTitle = (id: string | null) => story.chapters.find((c) => c.id === id)?.title ?? "";

  const add = async (chapterId: string | null) => {
    const r = await mutate({ intent: "createNote", chapterId });
    if (r.noteId) setFocusNoteId(r.noteId);
  };

  const card = (n: NoteInfo, label?: string) => (
    <NoteCard
      key={n.id}
      note={n}
      label={label}
      chapter={chapter}
      mutate={mutate}
      expanded={focusNoteId === n.id}
      onToggle={() => setFocusNoteId(focusNoteId === n.id ? null : n.id)}
      getEditor={getEditor}
      onOpenCard={onOpenCard}
    />
  );

  return (
    <div className="h-full space-y-5 overflow-y-auto p-3 scrollbar-thin">
      {ws.canEdit && (
        <div className="flex gap-1.5">
          <Button size="sm" variant="panel" className="flex-1 justify-center" disabled={!chapter} onClick={() => chapter && add(chapter.id)}>
            <Icon name="plus" size={13} /> Chapter note
          </Button>
          <Button size="sm" variant="panel" className="flex-1 justify-center" onClick={() => add(null)}>
            <Icon name="plus" size={13} /> General note
          </Button>
        </div>
      )}
      <p className="-mt-2 text-[11px] leading-snug text-muted">Tip: select a passage and choose the note icon in the bubble to anchor a note to it.</p>

      {chapter && (
        <section>
          <h3 className="mb-1.5 truncate text-[11px] font-medium tracking-wide text-muted uppercase">{chapter.title}</h3>
          {mine.length ? <div className="space-y-2">{mine.map((n) => card(n))}</div> : <Empty text="No notes on this chapter yet." />}
        </section>
      )}
      <section>
        <h3 className="mb-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">General</h3>
        {general.length ? <div className="space-y-2">{general.map((n) => card(n))}</div> : <Empty text="Story-wide notes — themes, threads, reminders." />}
      </section>
      {others.length > 0 && (
        <section>
          <button type="button" onClick={() => setShowOthers((v) => !v)} className="mb-1.5 flex items-center gap-1 text-[11px] font-medium tracking-wide text-muted uppercase hover:text-fg">
            <Icon name={showOthers ? "chevron-down" : "chevron-right"} size={12} /> Other chapters ({others.length})
          </button>
          {showOthers && <div className="space-y-2">{others.map((n) => card(n, chapterTitle(n.chapterId)))}</div>}
        </section>
      )}
    </div>
  );
}

const Empty = ({ text }: { text: string }) => <div className="rounded-xl border border-dashed border-line px-3 py-3 text-xs text-muted">{text}</div>;

function NoteCard({
  note,
  label,
  chapter,
  mutate,
  expanded,
  onToggle,
  getEditor,
  onOpenCard,
}: {
  note: NoteInfo;
  label?: string;
  chapter: ChapterInfo | null;
  mutate: Mutate;
  expanded: boolean;
  onToggle: () => void;
  getEditor: () => Editor | null;
  onOpenCard: (id: string) => void;
}) {
  const ws = useWorkspace();
  const [title, setTitle] = useState(note.title);
  useEffect(() => setTitle(note.title), [note.title]);
  return (
    <div className={cn("rounded-xl border border-line bg-white/[0.03] p-2", expanded && "border-accent/40 bg-white/[0.05]")}>
      <div className="flex items-center gap-1">
        <button type="button" aria-label={expanded ? "Collapse note" : "Expand note"} onClick={onToggle} className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-white/10">
          <Icon name={expanded ? "chevron-down" : "chevron-right"} size={13} />
        </button>
        <input
          value={title}
          readOnly={!ws.canEdit}
          onChange={(e) => setTitle(e.target.value)}
          onBlur={() => title.trim() && title !== note.title && mutate({ intent: "updateNote", noteId: note.id, title })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          className="min-w-0 flex-1 bg-transparent text-[13px] font-medium outline-none"
        />
        {ws.canEdit && (
          <DropdownMenu>
            <DropdownTrigger asChild>
              <button aria-label="Note actions" className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                <Icon name="ellipsis" size={14} />
              </button>
            </DropdownTrigger>
            <DropdownContent align="end" className="w-52">
              {note.chapterId ? (
                <DropdownItem icon="book-open" onSelect={() => mutate({ intent: "updateNote", noteId: note.id, moveTo: null })}>
                  Make it a general note
                </DropdownItem>
              ) : null}
              {chapter && note.chapterId !== chapter.id && (
                <DropdownItem icon="bookmark" onSelect={() => mutate({ intent: "updateNote", noteId: note.id, moveTo: chapter.id })}>
                  Attach to this chapter
                </DropdownItem>
              )}
              <DropdownSeparator />
              <DropdownItem icon="trash-2" danger onSelect={() => mutate({ intent: "deleteNote", noteId: note.id })}>
                Delete note
              </DropdownItem>
            </DropdownContent>
          </DropdownMenu>
        )}
      </div>
      {label && <div className="mt-0.5 pl-7 text-[10px] text-muted">{label}</div>}
      {note.anchorText && (
        <button
          type="button"
          onClick={() => {
            const e = getEditor();
            if (!e || !findAndSelect(e, note.anchorText)) toast.message("That passage isn't in the open draft.");
          }}
          aria-label="Find this passage in the chapter"
          className="mt-1.5 ml-7 block border-l-2 border-amber-300/60 pl-2 text-left text-xs text-muted italic hover:text-fg"
        >
          <span className="line-clamp-3">“{note.anchorText}”</span>
        </button>
      )}
      {expanded ? (
        <div className="mt-2 ml-7">
          <NoteBody noteId={note.id} onOpenCard={onOpenCard} />
        </div>
      ) : (
        <button type="button" onClick={onToggle} className="mt-1 ml-7 block w-[calc(100%-1.75rem)] text-left text-xs text-fg/70">
          {note.preview ? <span className="line-clamp-2">{note.preview}</span> : <span className="text-muted">Empty — click to write.</span>}
          <span className="mt-0.5 block text-[10px] text-muted" suppressHydrationWarning>
            {timeAgo(note.updatedAt)}
          </span>
        </button>
      )}
    </div>
  );
}

function NoteBody({ noteId, onOpenCard }: { noteId: string; onOpenCard: (id: string) => void }) {
  const collab = useDocCollab({ id: noteId });
  if (!collab?.synced) return <div className="py-2 text-xs text-muted">{collab?.error ?? "Opening…"}</div>;
  return <NoteEditor collab={collab} onOpenCard={onOpenCard} />;
}

function NoteEditor({ collab, onOpenCard }: { collab: CollabHandle; onOpenCard: (id: string) => void }) {
  const editor = useManuscriptEditor({
    collab,
    readOnly: collab.readOnly,
    placeholder: "Jot it down… (@ mentions a card)",
    className: "tl-prose min-h-14 text-[13px] leading-relaxed",
    onOpenCard,
  });
  return <EditorContent editor={editor} />;
}
