// Chat documents: write group chats, servers and social feeds the way they look on screen.
// The view (ChatView) is shared with the wiki and Manuscript; this file adds the composer, message actions and
// the inspector (screen, people, message details) on top of the document's Yjs collections.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { useYCollection, useYMapValue, useYUndo } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import {
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownMenu,
  DropdownSeparator,
  DropdownSub,
  DropdownSubContent,
  DropdownSubTrigger,
  DropdownTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { newId } from "~/lib/ids";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";
import type { DocEditorProps } from "~/workspace/editor-types";
import { CardPicker } from "../cards";
import { Segmented } from "../ui";
import { ChatAvatar, ChatView, type ComposerCtx, type ResolvedMember } from "./ChatView";
import { Inspector, type ChatOps, type Selection } from "./Inspector";
import { lookOf } from "./looks";
import {
  ATTACH_TYPES,
  CHAT_SKINS,
  DEFAULT_CHAT_SETTINGS,
  QUICK_REACTIONS,
  attachDefaults,
  nextSort,
  normalizeChat,
  randomGuest,
  type AttachType,
  type ChatChannel,
  type ChatLook,
  type ChatMedia,
  type ChatMember,
  type ChatMessage,
  type ChatSettings,
} from "./types";

const iconBtn = "grid h-8 w-8 place-items-center rounded-lg text-fg/75 hover:bg-white/10 hover:text-fg disabled:opacity-30";

export default function ChatEditor({ doc, collab, embedded, readOnly = false }: DocEditorProps) {
  const ws = useWorkspace();
  const docTitle = useDocTitle();
  const membersCol = useYCollection<ChatMember>(collab, "members");
  const channelsCol = useYCollection<ChatChannel>(collab, "channels");
  const messagesCol = useYCollection<ChatMessage>(collab, "messages");
  const [rawSettings, setRawSettings] = useYMapValue<Partial<ChatSettings>>(collab.data, "settings", DEFAULT_CHAT_SETTINGS);
  const undo = useYUndo(collab, ["members", "channels", "messages"]);

  const data = useMemo(
    () => normalizeChat({ settings: rawSettings, members: membersCol.items, channels: channelsCol.items, messages: messagesCol.items }),
    [rawSettings, membersCol.items, channelsCol.items, messagesCol.items],
  );
  const settings = data.settings;
  /** Settings as stored right now (several writes in one handler must not overwrite each other). */
  const settingsNow = useCallback(() => ({ ...DEFAULT_CHAT_SETTINGS, ...((collab.data.get("settings") as Partial<ChatSettings>) ?? {}) }), [collab.data]);
  const setSettings = useCallback((patch: Partial<ChatSettings>) => setRawSettings({ ...settingsNow(), ...patch }), [setRawSettings, settingsNow]);

  const resolve = useCallback(
    (m: ChatMember): ResolvedMember => {
      const c = m.cardId ? ws.docById.get(m.cardId) : undefined;
      return { name: c ? docTitle(c) : m.name || "Unnamed", avatarUrl: m.avatarUrl || c?.coverUrl || null };
    },
    [ws.docById, docTitle],
  );

  const [frame, setFrame] = useLocalState<boolean>(`lf:chat-frame:${doc.id}`, true);
  const [showInspector, setShowInspector] = useLocalState<boolean>("tl:chat-inspector", true);
  const [channelId, setChannelId] = useState<string | null>(null);
  const [authorRaw, setAuthorId] = useLocalState<string | null>(`lf:chat-author:${doc.id}`, null);
  const authorId = data.members.some((m) => m.id === authorRaw) ? authorRaw : (settings.povId ?? data.members.find((m) => !m.guest)?.id ?? data.members[0]?.id ?? null);
  const [time, setTime] = useLocalState<string>(`lf:chat-time:${doc.id}`, "");
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sel, setSel] = useState<Selection>(null);

  // ── mutations ──
  const addMember = (patch: Partial<ChatMember>) => {
    const m: ChatMember = { id: newId(), name: "", sort: nextSort(membersCol.items), ...patch };
    membersCol.transact(() => {
      membersCol.set(m);
      if (!settingsNow().povId && !m.guest) setSettings({ povId: m.id });
    });
    if (!authorRaw && !m.guest) setAuthorId(m.id);
    return m.id;
  };
  const newGuest = () => addMember({ guest: true, ...randomGuest() });
  const removeMember = (id: string) => {
    membersCol.transact(() => {
      membersCol.remove(id);
      const s = settingsNow();
      if (s.povId === id) setSettings({ povId: data.members.find((m) => m.id !== id && !m.guest)?.id ?? null });
    });
  };
  const clean = <T extends object>(o: T) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== null && v !== "")) as T;
  const send = (msg: Partial<ChatMessage> & Pick<ChatMessage, "kind">) => {
    const m: ChatMessage = { id: newId(), text: "", authorId: null, sort: nextSort(messagesCol.items), ...msg };
    messagesCol.set(clean(m));
    return m.id;
  };
  const toggleIn = (list: string[] | undefined, id: string) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list ?? []), id]);
  const react = (m: ChatMessage, emoji: string) => {
    if (!authorId) return toast.message("Add a member first — reactions come from the person you're writing as.");
    messagesCol.update(m.id, (prev) => {
      const next = { ...(prev.reactions ?? {}), [emoji]: toggleIn(prev.reactions?.[emoji], authorId) };
      return { reactions: next };
    });
  };
  const like = (m: ChatMessage) => {
    if (!authorId) return;
    messagesCol.update(m.id, (prev) => ({ likedBy: toggleIn(prev.likedBy, authorId) }));
  };
  const siblings = (m: ChatMessage) =>
    data.messages.filter((x) => (x.parentId ?? null) === (m.parentId ?? null) && (settings.skin !== "server" || (x.channelId ?? null) === (m.channelId ?? null)));
  const move = (m: ChatMessage, dir: -1 | 1) => {
    const list = siblings(m);
    const other = list[list.findIndex((x) => x.id === m.id) + dir];
    if (!other) return;
    messagesCol.transact(() => {
      messagesCol.update(m.id, { sort: other.sort });
      messagesCol.update(other.id, { sort: m.sort });
    });
  };
  const sortAfter = (m: ChatMessage) => {
    const list = siblings(m);
    const next = list[list.findIndex((x) => x.id === m.id) + 1];
    return next ? (m.sort + next.sort) / 2 : nextSort(data.messages);
  };
  const duplicate = (m: ChatMessage) => {
    const id = send({ ...m, id: newId(), sort: sortAfter(m), attachments: m.attachments?.map((a) => ({ ...a, id: newId() })) });
    setSel({ type: "msg", id });
  };
  const insertAbove = (m: ChatMessage, kind: "day" | "system") => {
    const list = siblings(m);
    const prev = list[list.findIndex((x) => x.id === m.id) - 1];
    const id = send({ kind, text: kind === "day" ? "Today" : "Someone joined the chat", sort: prev ? (prev.sort + m.sort) / 2 : m.sort - 1, channelId: m.channelId, parentId: m.parentId });
    setSel({ type: "msg", id });
    setShowInspector(true);
  };
  const removeMessage = (m: ChatMessage) =>
    messagesCol.transact(() => {
      messagesCol.remove(m.id);
      for (const c of data.messages) if (c.parentId === m.id) messagesCol.remove(c.id);
      if (settingsNow().pinnedId === m.id) setSettings({ pinnedId: null });
    });
  const setLook = (patch: Partial<ChatLook> | null) => {
    const s = settingsNow();
    const cur = lookOf(s, s.skin);
    const next = patch === null ? { preset: cur.preset, mode: cur.mode } : { ...cur, ...patch };
    setSettings({ looks: { ...(s.looks ?? {}), [s.skin]: clean(next) } });
  };

  const ops: ChatOps = {
    data,
    resolve,
    setSettings,
    setLook,
    updateMsg: (id, patch) => messagesCol.update(id, patch),
    removeMsg: removeMessage,
    move,
    duplicate,
    addMember,
    updateMember: (id, patch) => membersCol.update(id, patch),
    removeMember,
    newGuest,
    addChannel: () => {
      const id = newId();
      channelsCol.set({ id, name: "new-channel", type: "text", category: data.channels[0]?.category, sort: nextSort(data.channels) });
      setChannelId(id);
    },
    updateChannel: (id, patch) => channelsCol.update(id, patch),
    removeChannel: (id) => {
      if (data.channels.filter((c) => c.type !== "voice").length <= 1 && data.channels.find((c) => c.id === id)?.type !== "voice") return toast.message("A server needs at least one text channel.");
      channelsCol.remove(id);
    },
    select: (s) => {
      setSel(s);
      if (s) setShowInspector(true);
    },
    readOnly,
  };

  // Delete removes the selected message, Escape deselects (when not typing).
  const live = useRef({ sel, data, removeMessage, editingId });
  live.current = { sel, data, removeMessage, editingId };
  useEffect(() => {
    if (readOnly || embedded) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t?.closest("input, textarea, select, [contenteditable=true], [role=dialog], [role=menu]")) return;
      const { sel, data, removeMessage, editingId } = live.current;
      if (e.key === "Escape" && sel) setSel(null);
      if ((e.key === "Delete" || e.key === "Backspace") && sel?.type === "msg" && !editingId) {
        const m = data.messages.find((x) => x.id === sel.id);
        if (m) {
          e.preventDefault();
          removeMessage(m);
          setSel(null);
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [readOnly, embedded]);

  // ── view hooks ──
  // A reply shows in the composer of its own thread: the chat / channel, or (feed) the post it belongs to.
  const replyMsg = replyTo ? data.messages.find((m) => m.id === replyTo) : undefined;
  const replyFor = (ctx: ComposerCtx) => {
    if (!replyMsg || (ctx.skin === "feed" && !ctx.parentId)) return undefined;
    return (replyMsg.parentId ?? null) === (ctx.parentId ?? null) || replyMsg.id === ctx.parentId ? replyMsg : undefined;
  };
  const composer = (ctx: ComposerCtx) =>
    readOnly ? null : (
      <Composer
        key={`${ctx.skin}:${ctx.parentId ?? ""}`}
        ctx={ctx}
        members={data.members}
        resolve={resolve}
        authorId={authorId}
        setAuthorId={setAuthorId}
        time={time}
        setTime={setTime}
        replyTo={replyFor(ctx)}
        onCancelReply={() => setReplyTo(null)}
        onAddMember={() => ops.select({ type: "member", id: addMember({ name: "New member" }) })}
        onNewGuest={() => setAuthorId(newGuest())}
        onSend={(m) => {
          const r = replyFor(ctx);
          const id = send({ ...m, channelId: ctx.skin === "server" ? ctx.channelId : undefined, parentId: ctx.parentId ?? undefined, replyToId: r && r.id !== ctx.parentId ? r.id : undefined });
          if (r) setReplyTo(null);
          if (m.attach) ops.select({ type: "msg", id });
        }}
      />
    );

  const actions = (m: ChatMessage) => (
    <MessageActions
      m={m}
      members={data.members}
      resolve={resolve}
      onReact={(e) => react(m, e)}
      onReply={() => setReplyTo(m.id)}
      onEdit={() => setEditingId(m.id)}
      onDetails={() => ops.select({ type: "msg", id: m.id })}
      onAuthor={(id) => messagesCol.update(m.id, { authorId: id })}
      onMove={(d) => move(m, d)}
      onInsert={(k) => insertAbove(m, k)}
      onToggle={(k) => messagesCol.update(m.id, { [k]: !m[k] })}
      onDuplicate={() => duplicate(m)}
      onDelete={() => {
        removeMessage(m);
        if (sel?.id === m.id) setSel(null);
      }}
    />
  );

  const editing = (m: ChatMessage): ReactNode | null =>
    editingId === m.id ? (
      <InlineEdit
        value={m.text}
        time={m.time ?? ""}
        onCancel={() => setEditingId(null)}
        onSave={(text, t) => {
          messagesCol.update(m.id, { text, time: t || undefined, edited: m.kind === "text" && m.text !== text && !!m.text ? true : m.edited });
          setEditingId(null);
        }}
      />
    ) : null;

  const edit = readOnly
    ? undefined
    : {
        composer,
        actions,
        editing,
        onLike: like,
        actorId: authorId,
        selectedId: sel?.type === "msg" ? sel.id : null,
        onSelect: (id: string | null) => (id ? ops.select({ type: "msg", id }) : setSel(null)),
        onEditText: (id: string) => setEditingId(id),
        onSelectMember: (id: string) => ops.select({ type: "member", id }),
      };

  if (embedded)
    return (
      <div className={cn("h-full", settings.skin !== "server" && "overflow-y-auto p-2")}>
        <ChatView data={data} resolve={resolve} frame={settings.skin !== "server"} height={settings.skin === "server" ? "100%" : 600} />
      </div>
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-12 shrink-0 items-center gap-1.5 overflow-x-auto border-b border-line/60 px-2 scrollbar-none">
        <Segmented
          value={settings.skin}
          options={CHAT_SKINS.map((s) => ({ value: s.value, label: s.label, icon: s.icon }))}
          onChange={(v) => {
            if (readOnly) return;
            setSettings({ skin: v });
            setSel(null);
          }}
          className="shrink-0"
        />
        <span className="mx-1 h-5 w-px shrink-0 bg-line" />
        <PovPicker members={data.members} resolve={resolve} povId={settings.povId} readOnly={readOnly} onChange={(id) => setSettings({ povId: id })} />
        {!readOnly && (
          <button type="button" onClick={() => {
              setSel(null);
              setShowInspector(true);
            }} className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs text-fg/80 hover:bg-white/10">
            <Icon name="users" size={14} className="text-muted" /> People <span className="text-muted">{data.members.length}</span>
          </button>
        )}
        <div className="flex-1" />
        <Tooltip content={frame ? "Hide the device frame" : "Show the device frame"}>
          <button type="button" aria-label="Toggle frame" onClick={() => setFrame(!frame)} className={cn(iconBtn, frame && "text-accent")}>
            <Icon name={settings.skin === "server" ? "app-window" : "smartphone"} size={16} />
          </button>
        </Tooltip>
        {!readOnly && (
          <>
            <Tooltip content="Undo (⌘Z)">
              <button type="button" aria-label="Undo" disabled={!undo.canUndo} onClick={undo.undo} className={iconBtn}>
                <Icon name="undo-2" size={16} />
              </button>
            </Tooltip>
            <Tooltip content="Redo (⇧⌘Z)">
              <button type="button" aria-label="Redo" disabled={!undo.canRedo} onClick={undo.redo} className={iconBtn}>
                <Icon name="redo-2" size={16} />
              </button>
            </Tooltip>
            <Tooltip content={showInspector ? "Hide inspector" : "Show inspector"}>
              <button type="button" aria-label="Toggle inspector" onClick={() => setShowInspector(!showInspector)} className={cn(iconBtn, showInspector && "text-accent")}>
                <Icon name="panel-right" size={16} />
              </button>
            </Tooltip>
          </>
        )}
      </div>
      {!readOnly && data.members.filter((m) => !m.guest).length === 0 && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-line/60 bg-accent/10 px-3 py-2 text-sm">
          <Icon name="users" size={15} className="text-accent" />
          <span className="mr-auto">Start by adding who's in this chat — link characters from your cards, or just type a name.</span>
          <CardPicker
            title="Add a card to the chat"
            onSelect={(c) => addMember({ name: c.title, cardId: c.id })}
            trigger={
              <button type="button" className="flex h-8 items-center gap-1.5 rounded-lg bg-accent px-3 text-xs font-medium text-white hover:brightness-110">
                <Icon name="id-card" size={14} /> Add from cards
              </button>
            }
          />
          <button type="button" onClick={() => addMember({ name: "New member" })} className="flex h-8 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs hover:bg-white/15">
            <Icon name="user-plus" size={14} /> Add a name
          </button>
        </div>
      )}
      <div className="flex min-h-0 flex-1">
        <div className={cn("min-w-0 flex-1", frame ? "flex justify-center overflow-hidden bg-black/15 p-4" : "")} onClick={() => sel && setSel(null)}>
          <ChatView
            data={data}
            resolve={resolve}
            frame={frame}
            height="100%"
            edit={edit}
            channelId={channelId}
            onChannel={setChannelId}
            className={frame && settings.skin === "server" ? "w-full max-w-5xl" : undefined}
          />
        </div>
        {!readOnly && showInspector && <Inspector ops={ops} sel={sel} onClose={() => setShowInspector(false)} />}
      </div>
    </div>
  );
}

// ─── Composer ───────────────────────────────────────────────────────────────

function Composer(p: {
  ctx: ComposerCtx;
  members: ChatMember[];
  resolve: (m: ChatMember) => ResolvedMember;
  authorId: string | null;
  setAuthorId: (id: string) => void;
  time: string;
  setTime: (t: string) => void;
  replyTo?: ChatMessage;
  onCancelReply: () => void;
  onAddMember: () => void;
  onNewGuest: () => void;
  onSend: (m: Partial<ChatMessage> & Pick<ChatMessage, "kind">) => void;
}) {
  const { ctx, members, resolve } = p;
  const [text, setText] = useState("");
  const [media, setMedia] = useState<ChatMedia[]>([]);
  const area = useRef<HTMLTextAreaElement>(null);
  const author = members.find((m) => m.id === p.authorId);
  const who = author ? resolve(author) : null;
  const feedPost = ctx.skin === "feed" && !ctx.parentId;
  const comment = ctx.skin === "feed" && !!ctx.parentId;
  const chars = members.filter((m) => !m.guest);
  const guests = members.filter((m) => m.guest);

  useEffect(() => {
    if (p.replyTo) area.current?.focus();
  }, [p.replyTo]);

  const submit = (kind: "text" | "system" | "day" = "text", attach?: AttachType) => {
    const t = text.trim();
    if (kind === "text" && !t && !media.length && !attach) return;
    if (kind === "text" && !author) return toast.message("Add a member first, then write as them.");
    p.onSend({
      kind,
      text: kind === "day" && !t ? "Today" : kind === "system" && !t ? "Someone joined the chat" : t,
      authorId: kind === "text" ? author!.id : null,
      attachments: kind === "text" && media.length ? media : undefined,
      attach: attach ? attachDefaults(attach) : undefined,
      time: p.time.trim() || undefined,
    });
    setText("");
    setMedia([]);
    area.current?.focus();
  };

  const onKey = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      submit();
    } else if (e.key === "Escape" && p.replyTo) p.onCancelReply();
    else if ((e.metaKey || e.ctrlKey) && /^[1-9]$/.test(e.key)) {
      const m = members[Number(e.key) - 1];
      if (m) {
        e.preventDefault();
        p.setAuthorId(m.id);
      }
    }
  };

  const memberItem = (m: ChatMember, i: number) => (
    <DropdownItem key={m.id} onSelect={() => p.setAuthorId(m.id)} shortcut={i < 9 ? `⌘${i + 1}` : undefined}>
      <span className="flex items-center gap-2">
        <ChatAvatar name={resolve(m).name} url={resolve(m).avatarUrl} size={20} />
        <span className="truncate">{resolve(m).name}</span>
        {m.id === p.authorId && <Icon name="check" size={13} className="text-accent" />}
      </span>
    </DropdownItem>
  );

  const authorMenu = (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <button type="button" aria-label="Write as" className="flex shrink-0 items-center gap-1 rounded-full hover:opacity-80" title="Write as… (⌘1–9)">
          {who ? (
            <ChatAvatar name={who.name} url={who.avatarUrl} size={comment ? 24 : 30} />
          ) : (
            <span className="grid h-7 w-7 place-items-center rounded-full bg-[var(--ch-panel-2)]">
              <Icon name="user" size={14} />
            </span>
          )}
          {!comment && <Icon name="chevron-down" size={12} className="text-[var(--ch-muted)]" />}
        </button>
      </DropdownTrigger>
      <DropdownContent align="start" className="w-64">
        <DropdownLabel>Write as</DropdownLabel>
        {chars.map((m) => memberItem(m, members.indexOf(m)))}
        {guests.length > 0 && <DropdownLabel>Guests</DropdownLabel>}
        {guests.map((m) => memberItem(m, members.indexOf(m)))}
        <DropdownSeparator />
        <DropdownItem icon="user-round-plus" onSelect={p.onNewGuest}>
          New guest (a stranger)
        </DropdownItem>
        <DropdownItem icon="user-plus" onSelect={p.onAddMember}>
          Add a member
        </DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );

  const plusMenu = (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <button type="button" aria-label="Add" title="Voice note, file, location, poll…" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--ch-muted)] hover:text-[var(--ch-text)]">
          <Icon name="circle-plus" size={19} />
        </button>
      </DropdownTrigger>
      <DropdownContent align="start" side="top" className="w-56">
        <DropdownLabel>Send as {who?.name.split(" ")[0] ?? "…"}</DropdownLabel>
        {ATTACH_TYPES.map((a) => (
          <DropdownItem key={a.type} icon={a.icon} onSelect={() => submit("text", a.type)}>
            {a.label}
          </DropdownItem>
        ))}
        {!ctx.parentId && (
          <>
            <DropdownSeparator />
            <DropdownItem icon="calendar-days" onSelect={() => submit("day")}>
              Day divider{text.trim() ? ` “${text.trim().slice(0, 18)}”` : ""}
            </DropdownItem>
            <DropdownItem icon="info" onSelect={() => submit("system")}>
              System line{text.trim() ? ` “${text.trim().slice(0, 18)}”` : ""}
            </DropdownItem>
          </>
        )}
      </DropdownContent>
    </DropdownMenu>
  );

  const replyChip = p.replyTo && (
    <div className="mb-1.5 flex items-center gap-2 rounded-lg border-l-[3px] border-[var(--ch-accent)] bg-[var(--ch-panel-2)] px-2 py-1 text-[12px]">
      <Icon name="reply" size={12} className="text-[var(--ch-accent)]" />
      <span className="min-w-0 flex-1 truncate">
        Replying to{" "}
        <b>
          {(() => {
            const a = members.find((m) => m.id === p.replyTo!.authorId);
            return a ? resolve(a).name : "message";
          })()}
        </b>
        : {p.replyTo.text}
      </span>
      <button type="button" aria-label="Cancel reply" onClick={p.onCancelReply} className="text-[var(--ch-muted)] hover:text-[var(--ch-text)]">
        <Icon name="x" size={13} />
      </button>
    </div>
  );

  const mediaChips = media.length > 0 && (
    <div className="mb-1.5 flex flex-wrap gap-1.5">
      {media.map((x) => (
        <span key={x.id} className="relative inline-block">
          {x.mime.startsWith("video") ? <video src={x.src} className="h-16 w-16 rounded-lg object-cover" muted /> : <img src={x.src} alt="" className="h-16 w-16 rounded-lg object-cover" />}
          <button type="button" aria-label="Remove" onClick={() => setMedia(media.filter((y) => y.id !== x.id))} className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full bg-black/80 text-white">
            <Icon name="x" size={11} />
          </button>
        </span>
      ))}
    </div>
  );

  const attachBtn = (
    <MediaPicker
      accept="any"
      onSelect={(m) => setMedia((cur) => [...cur, { id: newId(), src: m.url, mime: m.mime }])}
      trigger={
        <button type="button" aria-label="Attach photo or video" title="Photos & videos (add several)" className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[var(--ch-muted)] hover:text-[var(--ch-text)]">
          <Icon name="image-plus" size={17} />
        </button>
      }
    />
  );

  const timeInput = (
    <input
      value={p.time}
      onChange={(e) => p.setTime(e.target.value)}
      placeholder="time"
      aria-label="In-story time"
      title="In-story time stamp (kept for the next messages)"
      className="h-7 w-14 shrink-0 rounded-md bg-transparent px-1 text-center text-[11px] text-[var(--ch-muted)] outline-none placeholder:text-[var(--ch-muted)]/60 focus:bg-[var(--ch-panel-2)]"
    />
  );

  const input = (placeholder: string) => (
    <textarea
      ref={area}
      value={text}
      rows={1}
      onChange={(e) => setText(e.target.value)}
      onKeyDown={onKey}
      placeholder={who ? `${placeholder}${ctx.skin === "messenger" ? ` as ${who.name.split(" ")[0]}` : ""}` : "Add a member to start writing"}
      className="max-h-32 min-w-0 flex-1 resize-none bg-transparent py-1.5 text-[14px] leading-snug outline-none [field-sizing:content] placeholder:text-[var(--ch-muted)]"
    />
  );

  if (comment)
    return (
      <div className="px-3 pt-2" data-noselect="">
        {replyChip}
        {mediaChips}
        <div className="flex items-center gap-2 border-t border-[var(--ch-line)] pt-2">
          {authorMenu}
          {input(ctx.placeholder)}
          {timeInput}
          <button type="button" onClick={() => submit()} disabled={!text.trim() && !media.length} className="text-[13px] font-semibold text-[var(--ch-accent)] disabled:opacity-40">
            Post
          </button>
        </div>
      </div>
    );

  if (feedPost)
    return (
      <div className="border-b border-[var(--ch-line)] bg-[var(--ch-panel)] p-3" data-noselect="">
        {mediaChips}
        <div className="flex items-start gap-2.5">
          {authorMenu}
          {input(ctx.placeholder)}
        </div>
        <div className="mt-1 flex items-center gap-1 pl-10">
          {attachBtn}
          {plusMenu}
          {timeInput}
          <span className="flex-1" />
          <button type="button" onClick={() => submit()} disabled={!text.trim() && !media.length} className="h-8 rounded-full bg-[var(--ch-accent)] px-4 text-[13px] font-semibold text-white disabled:opacity-40">
            Post
          </button>
        </div>
      </div>
    );

  if (ctx.skin === "server")
    return (
      <div className="shrink-0 px-4 pb-4" data-noselect="">
        {replyChip}
        {mediaChips}
        <div className="flex items-center gap-1.5 rounded-lg bg-[var(--ch-panel-2)] px-2">
          {plusMenu}
          {input(ctx.placeholder)}
          {timeInput}
          {attachBtn}
          {authorMenu}
        </div>
      </div>
    );

  return (
    <div className="shrink-0 border-t border-[var(--ch-line)] bg-[var(--ch-panel)] px-2 py-2" data-noselect="">
      {replyChip}
      {mediaChips}
      <div className="flex items-end gap-1">
        {authorMenu}
        {plusMenu}
        <div className="flex min-w-0 flex-1 items-center rounded-3xl bg-[var(--ch-panel-2)] pr-1 pl-3">
          {input(ctx.placeholder)}
          {timeInput}
          {attachBtn}
        </div>
        <button
          type="button"
          aria-label="Send"
          onClick={() => submit()}
          disabled={!text.trim() && !media.length}
          className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[var(--ch-accent)] text-white transition disabled:opacity-40"
        >
          <Icon name="send-horizontal" size={16} />
        </button>
      </div>
    </div>
  );
}

function InlineEdit({ value, time, onSave, onCancel }: { value: string; time: string; onSave: (text: string, time: string) => void; onCancel: () => void }) {
  const [text, setText] = useState(value);
  const [t, setT] = useState(time);
  return (
    <span className="block" data-noselect="">
      <textarea
        autoFocus
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            onSave(text, t);
          } else if (e.key === "Escape") onCancel();
        }}
        rows={2}
        className="block w-full min-w-[200px] resize-none rounded-md bg-black/20 px-1.5 py-1 text-[14px] text-inherit outline-none [field-sizing:content]"
      />
      <span className="mt-1 flex items-center gap-1.5 text-[11px]">
        <input value={t} onChange={(e) => setT(e.target.value)} placeholder="time" className="h-6 w-16 rounded bg-black/20 px-1.5 text-inherit outline-none" />
        <span className="flex-1" />
        <button type="button" onClick={onCancel} className="rounded px-1.5 py-0.5 opacity-75 hover:opacity-100">
          Cancel
        </button>
        <button type="button" onClick={() => onSave(text, t)} className="rounded bg-black/25 px-2 py-0.5 font-semibold">
          Save
        </button>
      </span>
    </span>
  );
}

// ─── Message actions ────────────────────────────────────────────────────────

function MessageActions(p: {
  m: ChatMessage;
  members: ChatMember[];
  resolve: (m: ChatMember) => ResolvedMember;
  onReact: (emoji: string) => void;
  onReply: () => void;
  onEdit: () => void;
  onDetails: () => void;
  onAuthor: (id: string) => void;
  onMove: (dir: -1 | 1) => void;
  onInsert: (kind: "day" | "system") => void;
  onToggle: (key: "deleted" | "hidden") => void;
  onDuplicate: () => void;
  onDelete: () => void;
}) {
  const { m } = p;
  const btn = "grid h-7 w-7 place-items-center rounded-md text-[var(--ch-muted)] hover:bg-[var(--ch-line)] hover:text-[var(--ch-text)]";
  const isText = m.kind === "text";
  return (
    <div className="flex items-center gap-0.5 rounded-lg border border-[var(--ch-line)] bg-[var(--ch-panel)] p-0.5 text-[var(--ch-text)] shadow-lg">
      {isText && (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label="React" className={btn}>
              <Icon name="smile-plus" size={14} />
            </button>
          </PopoverTrigger>
          <PopoverContent side="top" className="flex gap-0.5 rounded-full p-1">
            {QUICK_REACTIONS.map((e) => (
              <button key={e} type="button" onClick={() => p.onReact(e)} className="grid h-8 w-8 place-items-center rounded-full text-lg transition hover:scale-125 hover:bg-white/10">
                {e}
              </button>
            ))}
          </PopoverContent>
        </Popover>
      )}
      {isText && (
        <Tooltip content="Reply">
          <button type="button" aria-label="Reply" onClick={p.onReply} className={btn}>
            <Icon name="reply" size={14} />
          </button>
        </Tooltip>
      )}
      <Tooltip content="Edit text (or double-click)">
        <button type="button" aria-label="Edit" onClick={p.onEdit} className={btn}>
          <Icon name="pencil" size={13} />
        </button>
      </Tooltip>
      <Tooltip content="All details">
        <button type="button" aria-label="Details" onClick={p.onDetails} className={btn}>
          <Icon name="sliders-horizontal" size={13} />
        </button>
      </Tooltip>
      <DropdownMenu>
        <DropdownTrigger asChild>
          <button type="button" aria-label="More" className={btn}>
            <Icon name="ellipsis" size={14} />
          </button>
        </DropdownTrigger>
        <DropdownContent align="end" className="w-56">
          {isText && (
            <DropdownSub>
              <DropdownSubTrigger icon="user-round-pen">Change author</DropdownSubTrigger>
              <DropdownSubContent className="w-52">
                {p.members.map((mm) => (
                  <DropdownItem key={mm.id} onSelect={() => p.onAuthor(mm.id)}>
                    <span className="flex items-center gap-2">
                      <ChatAvatar name={p.resolve(mm).name} url={p.resolve(mm).avatarUrl} size={18} />
                      <span className="truncate">{p.resolve(mm).name}</span>
                      {mm.id === m.authorId && <Icon name="check" size={13} className="text-accent" />}
                    </span>
                  </DropdownItem>
                ))}
              </DropdownSubContent>
            </DropdownSub>
          )}
          <DropdownItem icon="arrow-up" onSelect={() => p.onMove(-1)}>
            Move up
          </DropdownItem>
          <DropdownItem icon="arrow-down" onSelect={() => p.onMove(1)}>
            Move down
          </DropdownItem>
          <DropdownItem icon="copy" onSelect={p.onDuplicate}>
            Duplicate
          </DropdownItem>
          {!m.parentId && (
            <>
              <DropdownItem icon="calendar-days" onSelect={() => p.onInsert("day")}>
                Day divider above
              </DropdownItem>
              <DropdownItem icon="info" onSelect={() => p.onInsert("system")}>
                System line above
              </DropdownItem>
            </>
          )}
          <DropdownSeparator />
          {isText && (
            <DropdownItem icon={m.deleted ? "undo-2" : "ban"} onSelect={() => p.onToggle("deleted")}>
              {m.deleted ? "Restore message" : "Show as deleted"}
            </DropdownItem>
          )}
          <DropdownItem icon={m.hidden ? "eye" : "eye-off"} onSelect={() => p.onToggle("hidden")}>
            {m.hidden ? "Show in wiki & Manuscript" : "Hide from wiki & Manuscript"}
          </DropdownItem>
          <DropdownItem icon="trash-2" danger onSelect={p.onDelete}>
            Delete
          </DropdownItem>
        </DropdownContent>
      </DropdownMenu>
    </div>
  );
}

// ─── Toolbar ────────────────────────────────────────────────────────────────

function PovPicker({ members, resolve, povId, readOnly, onChange }: { members: ChatMember[]; resolve: (m: ChatMember) => ResolvedMember; povId: string | null; readOnly: boolean; onChange: (id: string) => void }) {
  const pov = members.find((m) => m.id === povId);
  const r = pov ? resolve(pov) : null;
  const chars = members.filter((m) => !m.guest);
  return (
    <DropdownMenu>
      <DropdownTrigger asChild disabled={readOnly || !chars.length}>
        <button type="button" className="flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 text-xs text-fg/80 hover:bg-white/10 disabled:opacity-60" title="Whose phone is this? Their messages sit on the right.">
          <Icon name="smartphone" size={14} className="text-muted" />
          {r ? (
            <>
              <ChatAvatar name={r.name} url={r.avatarUrl} size={18} />
              <span className="max-w-28 truncate">{r.name}</span>
            </>
          ) : (
            <span className="text-muted">Whose phone?</span>
          )}
          {!readOnly && <Icon name="chevron-down" size={12} className="text-muted" />}
        </button>
      </DropdownTrigger>
      <DropdownContent align="start" className="w-60">
        <DropdownLabel>Whose phone is this?</DropdownLabel>
        {chars.map((m) => (
          <DropdownItem key={m.id} onSelect={() => onChange(m.id)}>
            <span className="flex items-center gap-2">
              <ChatAvatar name={resolve(m).name} url={resolve(m).avatarUrl} size={20} />
              <span className="truncate">{resolve(m).name}</span>
              {m.id === povId && <Icon name="check" size={13} className="text-accent" />}
            </span>
          </DropdownItem>
        ))}
      </DropdownContent>
    </DropdownMenu>
  );
}
