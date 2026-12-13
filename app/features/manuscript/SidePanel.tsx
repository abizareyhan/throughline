// Write-mode side panel: Notes · Cards · World docs · Detected entities · Media · Writing style.
import type { Editor } from "@tiptap/react";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { Select } from "~/components/ui/Input";
import { Switch, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { FONT_OPTIONS } from "~/lib/themes";
import { KIND_META, useWorkspace } from "~/workspace/context";
import { EmbeddedDoc } from "~/workspace/EditorHost";
import { useCreateCard } from "~/workspace/TypePicker";
import type { WriteStyle } from "./DraftPane";
import { useCardMatcher } from "./editor/useManuscriptEditor";
import { useElementHeight, type Mutate } from "./hooks";
import { NotesTab } from "./NotesTab";
import { AudioButton } from "./render";
import type { ChapterInfo, StoryDetail } from "./types";

export type WriteTab = "notes" | "cards" | "world" | "detect" | "media" | "style";

const TABS: Array<{ id: WriteTab; icon: string; label: string }> = [
  { id: "notes", icon: "sticky-note", label: "Notes" },
  { id: "cards", icon: "square-user-round", label: "Cards" },
  { id: "world", icon: "map", label: "Maps & boards" },
  { id: "detect", icon: "scan-search", label: "Detected" },
  { id: "media", icon: "image", label: "Media" },
  { id: "style", icon: "palette", label: "View" },
];

export function SidePanel(props: {
  story: StoryDetail;
  chapter: ChapterInfo | null;
  mutate: Mutate;
  tab: WriteTab;
  setTab: (t: WriteTab) => void;
  getEditor: () => Editor | null;
  textVersion: number;
  cardId: string | null;
  setCardId: (id: string | null) => void;
  focusNoteId: string | null;
  setFocusNoteId: (id: string | null) => void;
  writeStyle: WriteStyle;
  setWriteStyle: (s: WriteStyle) => void;
  onOpenCard: (id: string) => void;
  onClose: () => void;
}) {
  const { tab, setTab } = props;
  return (
    <aside className="panel flex w-[340px] shrink-0 flex-col overflow-hidden rounded-2xl">
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-line/60 px-1.5">
        {TABS.map((t) => (
          <Tooltip key={t.id} content={t.label}>
            <button
              type="button"
              aria-label={t.label}
              onClick={() => setTab(t.id)}
              className={cn("flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs transition", tab === t.id ? "bg-white/10 text-fg" : "text-muted hover:bg-white/5 hover:text-fg")}
            >
              <Icon name={t.icon} size={14} />
              {tab === t.id && <span className="max-w-24 truncate">{t.label}</span>}
            </button>
          </Tooltip>
        ))}
        <div className="flex-1" />
        <Tooltip content="Hide panel">
          <button type="button" aria-label="Hide panel" onClick={props.onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg">
            <Icon name="panel-right-close" size={15} />
          </button>
        </Tooltip>
      </div>
      <div className="min-h-0 flex-1">
        {tab === "notes" && (
          <NotesTab
            story={props.story}
            chapter={props.chapter}
            mutate={props.mutate}
            focusNoteId={props.focusNoteId}
            setFocusNoteId={props.setFocusNoteId}
            getEditor={props.getEditor}
            onOpenCard={props.onOpenCard}
          />
        )}
        {tab === "cards" && <CardsTab getEditor={props.getEditor} cardId={props.cardId} setCardId={props.setCardId} textVersion={props.textVersion} />}
        {tab === "world" && <WorldTab getEditor={props.getEditor} />}
        {tab === "detect" && <DetectTab getEditor={props.getEditor} onOpenCard={props.onOpenCard} />}
        {tab === "media" && <MediaTab getEditor={props.getEditor} chapter={props.chapter} mutate={props.mutate} />}
        {tab === "style" && <StyleTab writeStyle={props.writeStyle} setWriteStyle={props.setWriteStyle} />}
      </div>
    </aside>
  );
}

// ─── Cards ──────────────────────────────────────────────────────────────────

function insertMention(editor: Editor | null, id: string, label: string) {
  if (!editor || editor.isDestroyed || !editor.isEditable) return toast.message("Open a chapter you can edit to mention this card.");
  editor.chain().focus().insertContent([{ type: "mention", attrs: { id, label } }, { type: "text", text: " " }]).run();
}

function CardsTab({ getEditor, cardId, setCardId, textVersion }: { getEditor: () => Editor | null; cardId: string | null; setCardId: (id: string | null) => void; textVersion: number }) {
  const ws = useWorkspace();
  const createCard = useCreateCard();
  const matcher = useCardMatcher();
  const [q, setQ] = useState("");
  const cards = useMemo(() => ws.docs.filter((d) => d.kind === "card"), [ws.docs]);

  const inChapter = useMemo(() => {
    const e = getEditor();
    if (!e || e.isDestroyed) return [];
    const ids = new Set(matcher?.idsIn(e.getText()) ?? []);
    e.state.doc.descendants((n) => {
      if (n.type.name === "mention" && n.attrs.id) ids.add(String(n.attrs.id));
    });
    return cards.filter((c) => ids.has(c.id));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textVersion, cards, matcher]);

  if (cardId) {
    const card = ws.docById.get(cardId);
    return <DocView docId={cardId} title={card?.title ?? "Card"} icon={card ? ws.docIcon(card) : "file-text"} onBack={() => setCardId(null)} mention={() => insertMention(getEditor(), cardId, card?.title ?? "")} />;
  }

  const s = q.trim().toLowerCase();
  const list = s ? cards.filter((c) => c.title.toLowerCase().includes(s) || c.aliases.some((a) => a.toLowerCase().includes(s))) : cards;
  const row = (c: (typeof cards)[number]) => (
    <div key={c.id} className="group flex h-9 items-center gap-2 rounded-lg px-2 hover:bg-white/5">
      <button type="button" onClick={() => setCardId(c.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        {c.coverUrl ? <img src={c.coverUrl} alt="" className="h-6 w-6 shrink-0 rounded object-cover" /> : <Icon name={ws.docIcon(c)} size={15} style={{ color: ws.docColor(c) }} className="shrink-0" />}
        <span className="truncate text-[13px]">{c.title}</span>
        {c.aliases.length > 0 && <span className="truncate text-[11px] text-muted">{c.aliases.slice(0, 2).join(", ")}</span>}
      </button>
      {ws.canEdit && (
        <Tooltip content="Mention at cursor">
          <button type="button" aria-label="Mention at cursor" onClick={() => insertMention(getEditor(), c.id, c.title)} className="hidden h-6 w-6 place-items-center rounded-md text-muted group-hover:grid hover:bg-white/10 hover:text-fg">
            <Icon name="at-sign" size={13} />
          </button>
        </Tooltip>
      )}
    </div>
  );

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-1.5 p-3 pb-2">
        <label className="flex h-8 flex-1 items-center gap-2 rounded-lg border border-line bg-white/[0.04] px-2 text-muted focus-within:border-accent/60">
          <Icon name="search" size={14} />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cards…" className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted" />
        </label>
        {ws.canEdit && (
          <Tooltip content="New card">
            <Button
              size="icon"
              variant="panel"
              aria-label="New card"
              onClick={async () => {
                const id = await createCard({ open: false, ...(q.trim() ? { title: q.trim() } : {}) });
                if (id) setCardId(id);
              }}
            >
              <Icon name="plus" size={14} />
            </Button>
          </Tooltip>
        )}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3 scrollbar-thin">
        {!s && inChapter.length > 0 && (
          <>
            <div className="px-2 pt-1 pb-1 text-[11px] font-medium tracking-wide text-muted uppercase">In this chapter</div>
            {inChapter.map(row)}
            <div className="px-2 pt-3 pb-1 text-[11px] font-medium tracking-wide text-muted uppercase">All cards</div>
          </>
        )}
        {list.map(row)}
        {!list.length && <div className="px-3 py-6 text-center text-xs text-muted">{cards.length ? "No cards match." : "No cards in this world yet."}</div>}
      </div>
    </div>
  );
}

function insertDoc(editor: Editor | null, docId: string, kind: string) {
  if (!editor || editor.isDestroyed || !editor.isEditable) return toast.message("Open a chapter you can edit to insert this.");
  editor.chain().focus().insertContent({ type: "docEmbed", attrs: { docId, kind, height: 640 } }).run();
  toast.success("Added to the chapter — readers see it once you publish.");
}

function DocView({ docId, title, icon, onBack, mention, insert }: { docId: string; title: string; icon: string; onBack: () => void; mention?: () => void; insert?: () => void }) {
  const ws = useWorkspace();
  const [ref, h] = useElementHeight<HTMLDivElement>();
  return (
    <div className="flex h-full flex-col">
      <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line/60 px-1.5">
        <button type="button" aria-label="Back" onClick={onBack} className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-fg">
          <Icon name="arrow-left" size={15} />
        </button>
        <Icon name={icon} size={14} className="shrink-0 text-muted" />
        <span className="min-w-0 flex-1 truncate text-[13px] font-medium">{title}</span>
        {mention && ws.canEdit && (
          <Tooltip content="Mention at cursor">
            <button type="button" aria-label="Mention at cursor" onClick={mention} className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-fg">
              <Icon name="at-sign" size={14} />
            </button>
          </Tooltip>
        )}
        {insert && ws.canEdit && (
          <Tooltip content="Insert into the chapter at the cursor">
            <button type="button" aria-label="Insert into chapter" onClick={insert} className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-fg">
              <Icon name="square-plus" size={14} />
            </button>
          </Tooltip>
        )}
        <Tooltip content="Open in the World Editor (new tab)">
          <button type="button" aria-label="Open in the World Editor" onClick={() => window.open(ws.docHref(docId), "_blank", "noopener")} className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-fg">
            <Icon name="square-arrow-out-up-right" size={14} />
          </button>
        </Tooltip>
      </div>
      <div ref={ref} className="min-h-0 flex-1 p-2">
        {h > 40 && <EmbeddedDoc key={docId} docId={docId} readOnly height={h - 16} />}
      </div>
    </div>
  );
}

// ─── Maps, canvases, trees, timelines, graph ────────────────────────────────

const WORLD_KINDS = [
  { kind: "chat", label: "Chats" },
  { kind: "map", label: "Maps" },
  { kind: "canvas", label: "Canvases" },
  { kind: "tree", label: "Trees" },
  { kind: "timeline", label: "Timelines" },
  { kind: "graph", label: "Graph" },
];

function WorldTab({ getEditor }: { getEditor: () => Editor | null }) {
  const ws = useWorkspace();
  const [kind, setKind] = useState("map");
  const [open, setOpen] = useState<string | null>(null);
  const docs = ws.docs.filter((d) => d.kind === kind);
  if (open) {
    const d = ws.docById.get(open);
    return (
      <DocView
        docId={open}
        title={d?.title ?? "Document"}
        icon={KIND_META[d?.kind ?? kind]?.icon ?? "file"}
        onBack={() => setOpen(null)}
        insert={d?.kind === "chat" ? () => insertDoc(getEditor(), open, "chat") : undefined}
      />
    );
  }
  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap gap-1 p-3 pb-2">
        {WORLD_KINDS.map((k) => (
          <button
            key={k.kind}
            type="button"
            onClick={() => setKind(k.kind)}
            className={cn("flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs", kind === k.kind ? "bg-white/12 text-fg" : "text-muted hover:bg-white/5 hover:text-fg")}
          >
            <Icon name={KIND_META[k.kind]?.icon ?? "file"} size={13} /> {k.label}
          </button>
        ))}
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-3 scrollbar-thin">
        {docs.map((d) => (
          <div key={d.id} className="group flex h-9 items-center gap-2 rounded-lg px-2 hover:bg-white/5">
            <button type="button" onClick={() => setOpen(d.id)} className="flex min-w-0 flex-1 items-center gap-2 text-left">
              <Icon name={ws.docIcon(d)} size={15} className="shrink-0 text-muted" />
              <span className="truncate text-[13px]">{d.title}</span>
            </button>
            {d.kind === "chat" && ws.canEdit && (
              <Tooltip content="Insert into the chapter at the cursor">
                <button type="button" aria-label="Insert into chapter" onClick={() => insertDoc(getEditor(), d.id, "chat")} className="hidden h-6 w-6 place-items-center rounded-md text-muted group-hover:grid hover:bg-white/10 hover:text-fg">
                  <Icon name="square-plus" size={13} />
                </button>
              </Tooltip>
            )}
          </div>
        ))}
        {!docs.length && (
          <div className="px-3 py-6 text-center text-xs text-muted">
            No {WORLD_KINDS.find((k) => k.kind === kind)?.label.toLowerCase()} yet — create them in the World Editor and they'll show up here, read-only, beside your chapter.
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Detected entities ──────────────────────────────────────────────────────

interface Entity {
  name: string;
  score: number;
  suggestedKind: string;
}

function DetectTab({ getEditor, onOpenCard }: { getEditor: () => Editor | null; onOpenCard: (id: string) => void }) {
  const ws = useWorkspace();
  const createCard = useCreateCard();
  const [items, setItems] = useState<Entity[] | null>(null);
  const [busy, setBusy] = useState(false);
  const off = ws.world.preferences?.entityDetection === false;

  const scan = async (quiet = false) => {
    const text = getEditor()?.getText() ?? "";
    if (!text.trim()) {
      if (!quiet) toast.message("Write something in this chapter first.");
      setItems([]);
      return;
    }
    setBusy(true);
    try {
      const r = await ws.api<{ entities: Entity[] }>("entities", { body: { text } });
      setItems(r.entities);
    } finally {
      setBusy(false);
    }
  };
  useEffect(() => {
    if (!off) scan(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="h-full overflow-y-auto p-3 scrollbar-thin">
      <p className="text-xs leading-relaxed text-muted">Recurring names in this chapter that aren't cards yet. Detection runs on your Throughline server with simple heuristics — nothing is sent to an AI service.</p>
      {off ? (
        <div className="mt-3 rounded-xl border border-dashed border-line p-3 text-xs text-muted">Entity detection is turned off for this world (World settings → Preferences).</div>
      ) : (
        <>
          <Button size="sm" variant="panel" className="mt-3 w-full justify-center" disabled={busy} onClick={() => scan()}>
            <Icon name={busy ? "loader-circle" : "scan-search"} size={14} className={busy ? "animate-spin" : undefined} /> {busy ? "Scanning…" : "Scan chapter"}
          </Button>
          <div className="mt-3 space-y-1">
            {items?.map((e) => (
              <div key={e.name} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-white/5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px]">{e.name}</div>
                  <div className="text-[11px] text-muted capitalize">
                    Looks like a {e.suggestedKind} · seen {Math.max(1, Math.round(e.score))}×
                  </div>
                </div>
                {ws.canEdit && (
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={async () => {
                      const id = await createCard({ title: e.name, open: false });
                      if (!id) return;
                      setItems((p) => p?.filter((x) => x.name !== e.name) ?? null);
                      toast.success(`Card “${e.name}” created`);
                      onOpenCard(id);
                    }}
                  >
                    Create card
                  </Button>
                )}
              </div>
            ))}
            {items && !items.length && !busy && <div className="py-6 text-center text-xs text-muted">Nothing new detected — every name here already has a card.</div>}
          </div>
        </>
      )}
    </div>
  );
}

// ─── Media ──────────────────────────────────────────────────────────────────

interface MediaRow {
  id: string;
  url: string;
  mime: string;
  filename: string;
}

function MediaTab({ getEditor, chapter, mutate }: { getEditor: () => Editor | null; chapter: ChapterInfo | null; mutate: Mutate }) {
  const ws = useWorkspace();
  const [items, setItems] = useState<MediaRow[] | null>(null);
  const [filter, setFilter] = useState<"image" | "audio">("image");
  const load = () =>
    fetch(`/api/worlds/${ws.world.id}/media`)
      .then((r) => r.json())
      .then((d) => setItems(d.media ?? []))
      .catch(() => setItems([]));
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const editor = () => {
    const e = getEditor();
    if (!e || e.isDestroyed || !e.isEditable) {
      toast.message("Open a chapter you can edit first.");
      return null;
    }
    return e;
  };
  const insertImage = (url: string) => editor()?.chain().focus().setImage({ src: url }).run();
  const attachAudio = (url: string) => {
    const e = editor();
    if (!e) return;
    e.chain().focus().updateAttributes(e.isActive("heading") ? "heading" : "paragraph", { audio: url }).run();
    toast.success("Audio attached to the paragraph at your cursor");
  };
  const shown = (items ?? []).filter((m) => m.mime.startsWith(filter));

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-1 p-3 pb-2">
        {(["image", "audio"] as const).map((f) => (
          <button key={f} type="button" onClick={() => setFilter(f)} className={cn("flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs", filter === f ? "bg-white/12 text-fg" : "text-muted hover:bg-white/5")}>
            <Icon name={f === "image" ? "image" : "music"} size={13} /> {f === "image" ? "Images" : "Audio"}
          </button>
        ))}
        <div className="flex-1" />
        {ws.canEdit && (
          <MediaPicker
            accept={filter}
            onSelect={() => load()}
            trigger={
              <Button size="sm" variant="panel">
                <Icon name="upload" size={13} /> Upload
              </Button>
            }
          />
        )}
      </div>
      {chapter && filter === "audio" && (
        <div className="mx-3 mb-2 rounded-xl border border-line bg-white/[0.03] p-2 text-xs">
          <div className="mb-1 text-[11px] font-medium tracking-wide text-muted uppercase">Chapter audio</div>
          {chapter.audioUrl ? (
            <div className="flex items-center gap-2">
              <AudioButton src={chapter.audioUrl} label="chapter audio" className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-accent" />
              <span className="flex-1 truncate text-muted">{items?.find((m) => m.url === chapter.audioUrl)?.filename ?? "Audio"}</span>
              {ws.canEdit && (
                <Button size="xs" variant="ghost" onClick={() => mutate({ intent: "updateChapter", chapterId: chapter.id, audioUrl: null })}>
                  Remove
                </Button>
              )}
            </div>
          ) : (
            <div className="text-muted">None — plays as an ambient track for readers.</div>
          )}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-3 scrollbar-thin">
        {items === null && <div className="py-6 text-center text-xs text-muted">Loading…</div>}
        {filter === "image" ? (
          <div className="grid grid-cols-3 gap-1.5">
            {shown.map((m) => (
              <button
                key={m.id}
                type="button"
                aria-label={ws.canEdit ? `Insert “${m.filename}” at the cursor` : m.filename}
                onClick={() => ws.canEdit && insertImage(m.url)}
                className="group relative aspect-square overflow-hidden rounded-lg bg-white/5 ring-accent hover:ring-2"
              >
                <img src={m.url} alt="" loading="lazy" className="h-full w-full object-cover" />
                {ws.canEdit && (
                  <span className="absolute inset-x-0 bottom-0 bg-black/60 py-0.5 text-center text-[10px] text-white opacity-0 transition group-hover:opacity-100">Insert</span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <div className="space-y-1">
            {shown.map((m) => (
              <div key={m.id} className="flex items-center gap-2 rounded-lg px-1.5 py-1 hover:bg-white/5">
                <AudioButton src={m.url} label={m.filename} className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white/10 text-accent" />
                <span className="min-w-0 flex-1 truncate text-[13px]">{m.filename}</span>
                {ws.canEdit && (
                  <>
                    <Tooltip content="Attach to the paragraph at your cursor">
                      <button type="button" onClick={() => attachAudio(m.url)} className="h-6 rounded-md px-1.5 text-[11px] text-muted hover:bg-white/10 hover:text-fg">
                        Paragraph
                      </button>
                    </Tooltip>
                    {chapter && (
                      <Tooltip content="Use as this chapter's audio">
                        <button
                          type="button"
                          onClick={() => mutate({ intent: "updateChapter", chapterId: chapter.id, audioUrl: m.url })}
                          className="h-6 rounded-md px-1.5 text-[11px] text-muted hover:bg-white/10 hover:text-fg"
                        >
                          Chapter
                        </button>
                      </Tooltip>
                    )}
                  </>
                )}
              </div>
            ))}
          </div>
        )}
        {items && !shown.length && <div className="py-6 text-center text-xs text-muted">No {filter === "image" ? "images" : "audio"} yet — upload some.</div>}
      </div>
    </div>
  );
}

// ─── Writing view style (personal, not published) ───────────────────────────

const WRITE_BGS = ["#0d0c12", "#15120e", "#0f1a17", "#121826", "#f6f1e6", "#eef1f4"];

function StyleTab({ writeStyle, setWriteStyle }: { writeStyle: WriteStyle; setWriteStyle: (s: WriteStyle) => void }) {
  const set = (patch: Partial<WriteStyle>) => setWriteStyle({ ...writeStyle, ...patch });
  return (
    <div className="h-full space-y-5 overflow-y-auto p-3 text-sm scrollbar-thin">
      <p className="text-xs text-muted">Only changes how the editor looks for you. Readers see the styling from Publish mode.</p>
      <div>
        <div className="mb-1.5 text-xs font-medium text-muted">Background</div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => set({ background: null })}
            className={cn("h-7 rounded-lg border border-line px-2 text-[11px]", !writeStyle.background ? "bg-white/12 text-fg" : "text-muted hover:bg-white/5")}
          >
            Glass
          </button>
          {WRITE_BGS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Background ${c}`}
              onClick={() => set({ background: c })}
              className={cn("h-7 w-7 rounded-lg border border-white/15", writeStyle.background === c && "ring-2 ring-accent")}
              style={{ background: c }}
            />
          ))}
          <ColorPicker
            value={writeStyle.background ?? "#0d0c12"}
            onChange={(c) => set({ background: c })}
            trigger={
              <button
                type="button"
                aria-label="Custom colour"
                className="h-7 w-7 cursor-pointer overflow-hidden rounded-lg border border-white/15"
                style={{ background: "conic-gradient(red, yellow, lime, cyan, blue, magenta, red)" }}
              />
            }
          />
        </div>
      </div>
      <div>
        <div className="mb-1.5 text-xs font-medium text-muted">Font</div>
        <Select value={writeStyle.font ?? ""} onChange={(e) => set({ font: e.target.value || null })} className="h-8 text-sm">
          <option value="">Workspace font</option>
          {FONT_OPTIONS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </Select>
      </div>
      <div>
        <div className="mb-1.5 text-xs font-medium text-muted">Line width</div>
        <div className="flex gap-1">
          {(["narrow", "normal", "wide"] as const).map((w) => (
            <button
              key={w}
              type="button"
              onClick={() => set({ width: w })}
              className={cn("h-7 flex-1 rounded-lg text-xs capitalize", (writeStyle.width ?? "normal") === w ? "bg-white/12 text-fg" : "text-muted hover:bg-white/5")}
            >
              {w}
            </button>
          ))}
        </div>
      </div>
      <label className="flex items-center justify-between gap-3">
        <span>
          <span className="block text-sm">Page mode</span>
          <span className="block text-xs text-muted">Write on a paper sheet with document borders.</span>
        </span>
        <Switch checked={!!writeStyle.page} onCheckedChange={(v) => set({ page: v })} />
      </label>
    </div>
  );
}
