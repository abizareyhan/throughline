import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import Placeholder from "@tiptap/extension-placeholder";
import type { Range } from "@tiptap/core";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { NodeSelection } from "@tiptap/pm/state";
import type * as Y from "yjs";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { BubbleMenu } from "@tiptap/react/menus";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import type { CollabHandle } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverAnchor, PopoverContent, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MentionBase, schemaExtensions } from "~/editor/extensions";
import { buildNameMatcher } from "~/lib/derive";
import { useWorkspace } from "~/workspace/context";
import { usePanels } from "~/workspace/panels";
import { useTerms } from "~/workspace/terms";
import { useT } from "~/i18n/react";
import { useCreateCard } from "~/workspace/TypePicker";
import { TOOL_BLOCKS } from "~/features/tools/blocks";
import { newId } from "~/lib/ids";
import { BlockHandle } from "./BlockHandle";
import { blockCatalog, type BlockInsert, type ToolBlockRef } from "./BlockPicker";
import { CardPicker } from "./CardPicker";
import { BLOCK_NODE_NAMES, blockNodeViews } from "./nodes";
import { LoreHighlights, SlashCommand, reactSuggestionRender, refreshHighlights, type MenuItem } from "./editor-client";

interface EditingMentionState {
  pos: number;
  cardId: string;
  label: string;
  rect: { left: number; top: number };
}

function findMentionAt(doc: ProseMirrorNode, pos: number, cardId?: string) {
  let n = doc.nodeAt(pos);
  if (n?.type.name === "mention" && (!cardId || n.attrs.id === cardId)) return { node: n, pos };

  if (pos > 0) {
    n = doc.nodeAt(pos - 1);
    if (n?.type.name === "mention" && (!cardId || n.attrs.id === cardId)) return { node: n, pos: pos - 1 };
  }

  const $pos = doc.resolve(pos);
  if ($pos.nodeAfter?.type.name === "mention" && (!cardId || $pos.nodeAfter.attrs.id === cardId)) {
    return { node: $pos.nodeAfter, pos: $pos.pos };
  }
  if ($pos.nodeBefore?.type.name === "mention" && (!cardId || $pos.nodeBefore.attrs.id === cardId)) {
    return { node: $pos.nodeBefore, pos: $pos.pos - $pos.nodeBefore.nodeSize };
  }

  const parent = $pos.parent;
  let offset = $pos.start();
  for (let i = 0; i < parent.childCount; i++) {
    const child = parent.child(i);
    if (child.type.name === "mention" && (!cardId || child.attrs.id === cardId)) {
      if (offset <= pos && pos <= offset + child.nodeSize) {
        return { node: child, pos: offset };
      }
    }
    offset += child.nodeSize;
  }
  return null;
}

/** The node a block-catalog entry inserts. */
function blockNode(insert: BlockInsert): Record<string, unknown> {
  switch (insert.kind) {
    case "text":
      return { type: "paragraph" };
    case "media":
      return { type: "mediaBlock", attrs: { src: null } };
    case "gallery":
      return { type: "galleryBlock", attrs: { id: newId(), data: { layout: "grid", items: [] } } };
    case "tool": {
      const def = TOOL_BLOCKS[insert.tool ?? ""];
      return { type: "toolBlock", attrs: { tool: insert.tool ?? null, data: def ? def.initialData() : {} } };
    }
    default:
      return { type: "docEmbed", attrs: { docId: null, kind: insert.kind === "doc" ? null : insert.kind } };
  }
}

const TEXT_COMMANDS: Array<Omit<MenuItem, "run"> & { run: (e: Editor) => void }> = [
  { id: "p", title: "Paragraph", subtitle: "Normal text", icon: "pilcrow", run: (e) => e.chain().focus().setParagraph().run() },
  { id: "h1", title: "Heading 1", subtitle: "Large section heading", icon: "heading-1", run: (e) => e.chain().focus().toggleHeading({ level: 1 }).run() },
  { id: "h2", title: "Heading 2", subtitle: "Medium section heading", icon: "heading-2", run: (e) => e.chain().focus().toggleHeading({ level: 2 }).run() },
  { id: "h3", title: "Heading 3", subtitle: "Small section heading", icon: "heading-3", run: (e) => e.chain().focus().toggleHeading({ level: 3 }).run() },
  { id: "ul", title: "Bullet List", subtitle: "Create a bullet list", icon: "list", run: (e) => e.chain().focus().toggleBulletList().run() },
  { id: "ol", title: "Numbered List", subtitle: "Create a numbered list", icon: "list-ordered", run: (e) => e.chain().focus().toggleOrderedList().run() },
  { id: "bq", title: "Blockquote", subtitle: "Create a blockquote", icon: "text-quote", run: (e) => e.chain().focus().toggleBlockquote().run() },
  {
    id: "quote",
    title: "Quote",
    subtitle: "Quote with attribution",
    icon: "quote",
    run: (e) =>
      e
        .chain()
        .focus()
        .insertContent({ type: "attributedQuote", attrs: { attribution: "" }, content: [{ type: "paragraph" }] })
        .run(),
  },
  { id: "hr", title: "Divider", subtitle: "Horizontal rule separator", icon: "minus", run: (e) => e.chain().focus().setHorizontalRule().run() },
  { id: "table", title: "Table", subtitle: "Rows and columns, with a header row", icon: "table", run: (e) => e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run() },
  { id: "code", title: "Code block", subtitle: "Monospaced block", icon: "code", run: (e) => e.chain().focus().toggleCodeBlock().run() },
  {
    id: "secret",
    title: "GM secret",
    subtitle: "Visible to collaborators, never published",
    icon: "lock",
    run: (e) =>
      e
        .chain()
        .focus()
        .insertContent({ type: "secretBlock", content: [{ type: "paragraph" }] })
        .run(),
  },
];

export function TextBlock({
  collab,
  field,
  readOnly,
  excludeCardId,
  placeholder,
  blocks,
  className,
}: {
  collab: CollabHandle;
  field: string;
  readOnly?: boolean;
  excludeCardId?: string;
  placeholder?: string;
  /**
   * A full page editor: media / gallery / tool / embedded-document nodes, the / menu entries that insert them,
   * and the + / drag handle beside every block. `meta`: the card's collab meta (gallery → cover looks).
   */
  blocks?: { meta?: Y.Map<any> | null; title?: () => string };
  className?: string;
}) {
  const ws = useWorkspace();
  const t = useTerms();
  const tr = useT();
  const navigate = useNavigate();
  const panels = usePanels();
  const createCard = useCreateCard();
  const [entities, setEntities] = useState<string[]>([]);
  const [entityMenu, setEntityMenu] = useState<null | { name: string; rect: DOMRect }>(null);
  const [linkPicker, setLinkPicker] = useState(false);
  const [linkRect, setLinkRect] = useState<{ left: number; top: number } | null>(null);

  const [editingMention, setEditingMention] = useState<EditingMentionState | null>(null);
  const [changeCardOpen, setChangeCardOpen] = useState(false);
  const [mentionLabelInput, setMentionLabelInput] = useState("");

  useEffect(() => {
    if (editingMention) {
      setMentionLabelInput(editingMention.label);
      setChangeCardOpen(false);
    }
  }, [editingMention]);

  const targetDoc = editingMention ? ws.docById.get(editingMention.cardId) : null;

  const handleUpdateLabel = (newLabel: string) => {
    if (!editor || !editingMention) return;
    const match = findMentionAt(editor.state.doc, editingMention.pos, editingMention.cardId);
    const finalLabel = newLabel.trim() || targetDoc?.title || editingMention.cardId;
    if (match) {
      editor.commands.command(({ tr }) => {
        tr.setNodeMarkup(match.pos, undefined, {
          ...match.node.attrs,
          label: finalLabel,
        });
        return true;
      });
    }
    setEditingMention(null);
  };

  const handleChangeCard = (newCardId: string) => {
    if (!editor || !editingMention) return;
    const match = findMentionAt(editor.state.doc, editingMention.pos, editingMention.cardId);
    const newDoc = ws.docById.get(newCardId);
    const label = mentionLabelInput.trim() || newDoc?.title || "";
    if (match) {
      editor.commands.command(({ tr }) => {
        tr.setNodeMarkup(match.pos, undefined, {
          ...match.node.attrs,
          id: newCardId,
          label,
        });
        return true;
      });
    }
    setChangeCardOpen(false);
    setEditingMention(null);
  };

  const handleUnlink = () => {
    if (!editor || !editingMention) return;
    const match = findMentionAt(editor.state.doc, editingMention.pos, editingMention.cardId);
    const textToInsert = editingMention.label.trim() || targetDoc?.title || "";
    if (match) {
      editor.chain().focus().insertContentAt({ from: match.pos, to: match.pos + match.node.nodeSize }, textToInsert).run();
    }
    setEditingMention(null);
  };

  const handleDelete = () => {
    if (!editor || !editingMention) return;
    const match = findMentionAt(editor.state.doc, editingMention.pos, editingMention.cardId);
    if (match) {
      editor.chain().focus().deleteRange({ from: match.pos, to: match.pos + match.node.nodeSize }).run();
    }
    setEditingMention(null);
  };

  const handleOpenCard = (e: React.MouseEvent) => {
    if (!editingMention) return;
    if (e.shiftKey || e.altKey || e.metaKey || e.ctrlKey) {
      panels.open(editingMention.cardId);
    } else {
      navigate(ws.docHref(editingMention.cardId));
    }
    setEditingMention(null);
  };

  const matcher = useMemo(
    () =>
      ws.world.preferences.autoLink === false
        ? null
        : buildNameMatcher(ws.docs.filter((d) => d.kind === "card" && d.id !== excludeCardId).map((d) => ({ id: d.id, title: d.title, aliases: d.aliases }))),
    [ws.docs, ws.world.preferences.autoLink, excludeCardId],
  );

  // Latest values for plugin callbacks (TipTap extensions are created once).
  const toolBlocks = useMemo<ToolBlockRef[]>(
    () => ws.tools.filter((x) => x.providesBlock && TOOL_BLOCKS[x.slug]).map((x) => ({ slug: x.slug, name: TOOL_BLOCKS[x.slug].name, icon: TOOL_BLOCKS[x.slug].icon })),
    [ws.tools],
  );
  const container = useRef<HTMLDivElement>(null);
  const rich = !!blocks;
  const live = useRef({ matcher, entities, ws, toolBlocks, panels, navigate, t, tr, readOnly, blocks });
  live.current = { matcher, entities, ws, toolBlocks, panels, navigate, t, tr, readOnly, blocks };

  const editor = useEditor(
    {
      immediatelyRender: false,
      editable: !readOnly,
      editorProps: {
        attributes: { class: cn("tl-prose tl-editing min-h-[1.7em]", className) },
        handleClick(view, _pos, event) {
          if (live.current.readOnly || event.metaKey || event.ctrlKey || event.shiftKey) return false;
          const target = event.target as HTMLElement | null;
          const mentionEl = target?.closest?.("a[data-card-id]") as HTMLElement | null;
          if (!mentionEl) return false;

          const cardId = mentionEl.getAttribute("data-card-id");
          if (!cardId) return false;

          const nodePos = view.posAtDOM(mentionEl, 0);
          const match = findMentionAt(view.state.doc, nodePos, cardId);
          if (match) {
            const rect = mentionEl.getBoundingClientRect();
            setEditingMention({
              pos: match.pos,
              cardId,
              label: String(match.node.attrs.label ?? ""),
              rect: { left: rect.left, top: rect.bottom + 4 },
            });
            return true;
          }
          return false;
        },
      },
      extensions: [
        ...schemaExtensions({ collaborative: true }).filter((e) => e.name !== "mention" && !(rich && BLOCK_NODE_NAMES.has(e.name))),
        ...(rich ? blockNodeViews({ meta: blocks?.meta, title: () => live.current.blocks?.title?.() ?? "" }) : []),
        MentionBase.configure({
          suggestion: {
            char: "@",
            items: ({ query }: { query: string }): MenuItem[] => {
              const { ws, tr } = live.current;
              const q = query.toLowerCase().trim();
              const items: MenuItem[] = [];
              const matchingDocs = ws.docs
                .filter((d) => d.kind === "card" && d.id !== excludeCardId && (!q || `${d.title} ${d.aliases.join(" ")}`.toLowerCase().includes(q)))
                .slice(0, 8);

              for (const d of matchingDocs) {
                const titleLower = d.title.toLowerCase();
                items.push({
                  id: d.id,
                  title: d.title,
                  subtitle: ws.typeById.get(d.typeId ?? "")?.name,
                  icon: ws.docIcon(d),
                  color: ws.docColor(d),
                  coverUrl: d.coverUrl,
                  run: (editor, range) =>
                    editor
                      .chain()
                      .focus()
                      .insertContentAt(range, [{ type: "mention", attrs: { id: d.id, label: d.title } }, { type: "text", text: " " }])
                      .run(),
                });

                for (const alias of d.aliases) {
                  const aTrim = alias.trim();
                  if (aTrim && aTrim.toLowerCase() !== titleLower && (!q || aTrim.toLowerCase().includes(q))) {
                    items.push({
                      id: `${d.id}:alias:${aTrim}`,
                      title: aTrim,
                      subtitle: tr("card.mention.aliasFor", { name: d.title }),
                      icon: "tag",
                      color: ws.docColor(d),
                      run: (editor, range) =>
                        editor
                          .chain()
                          .focus()
                          .insertContentAt(range, [{ type: "mention", attrs: { id: d.id, label: aTrim } }, { type: "text", text: " " }])
                          .run(),
                    });
                  }
                }
              }

              if (query.trim())
                items.push({
                  id: "__create",
                  title: live.current.tr("card.text.create", { name: query.trim() }),
                  subtitle: live.current.tr("card.text.newCard"),
                  icon: "plus",
                  run: async (editor, range) => {
                    const id = await createCard({ title: query.trim(), open: false });
                    if (id) editor.chain().focus().insertContentAt(range, [{ type: "mention", attrs: { id, label: query.trim() } }, { type: "text", text: " " }]).run();
                  },
                });
              return items.slice(0, 12);
            },
            command: ({ editor, range, props }: { editor: Editor; range: { from: number; to: number }; props: MenuItem }) => props.run(editor, range),
            render: reactSuggestionRender({ emptyText: tr("card.text.noMatches") }),
          } as any,
        }),
        Collaboration.configure({ document: collab.ydoc, field }),
        CollaborationCaret.configure({ provider: collab.provider, user: { name: collab.user.name, color: collab.user.color } }),
        Placeholder.configure({
          includeChildren: true,
          placeholder: ({ editor, node }) => {
            const { tr } = live.current;
            if (editor.isEmpty) return placeholder ?? tr("card.text.placeholder");
            if (!rich) return "";
            // Pages: the empty line you're on says what you can do there (Notion-style).
            if (node.type.name === "heading") return tr.dyn(`card.cmd.h${node.attrs.level}`, undefined, "");
            return node.type.name === "paragraph" ? tr("card.text.linePlaceholder") : "";
          },
        }),
        SlashCommand.configure({
          getItems: (query) => {
            const q = query.toLowerCase();
            const { toolBlocks, tr, t } = live.current;
            const text: MenuItem[] = TEXT_COMMANDS.map((c) => ({
              ...c,
              title: tr.dyn(`card.cmd.${c.id}`, undefined, c.title),
              subtitle: tr.dyn(`card.cmd.${c.id}.sub`, undefined, c.subtitle),
              group: tr("card.text.formatGroup"),
              run: (editor, range) => {
                editor.chain().focus().deleteRange(range).run();
                c.run(editor);
              },
            }));
            const blocks: MenuItem[] = rich
              ? blockCatalog(tr, t.kindLabel, toolBlocks).map((b) => ({
                  id: b.id,
                  title: b.title,
                  subtitle: b.subtitle,
                  icon: b.icon,
                  group: b.group,
                  run: (editor: Editor, range: Range) => {
                    editor.chain().focus().deleteRange(range).insertContent(blockNode(b.insert)).run();
                    // Keep writing below the new block (like Notion): make sure a line follows it.
                    const after = editor.state.selection.to;
                    if (editor.state.doc.resolve(after).nodeAfter?.type.name !== "paragraph") editor.chain().insertContentAt(after, { type: "paragraph" }).setTextSelection(after + 1).run();
                  },
                }))
              : [];
            return [...text, ...blocks].filter((i) => !q || i.title.toLowerCase().includes(q) || i.subtitle?.toLowerCase().includes(q));
          },
        }),
        LoreHighlights.configure({
          getMatcher: () => live.current.matcher,
          getEntities: () => live.current.entities,
          onOpenCard: (id, e) => {
            const { panels, navigate, ws } = live.current;
            if (e.shiftKey || e.altKey) panels.open(id);
            else navigate(ws.docHref(id));
          },
          onEntity: (name, rect) => setEntityMenu({ name, rect }),
        }),
      ],
    },
    [collab.ydoc, field, readOnly, rich],
  );

  useEffect(() => refreshHighlights(editor), [matcher, entities, editor]);

  // On-device entity detection (debounced; nothing leaves our server).
  useEffect(() => {
    if (!editor || readOnly || ws.world.preferences.entityDetection === false) return;
    let timer: ReturnType<typeof setTimeout>;
    const run = () => {
      clearTimeout(timer);
      timer = setTimeout(async () => {
        const text = editor.getText();
        if (text.trim().length < 20) return setEntities([]);
        const res = await fetch(`/api/worlds/${ws.world.id}/entities`, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ text }),
        }).catch(() => null);
        const json = res?.ok ? await res.json() : { entities: [] };
        setEntities((json.entities ?? []).map((e: { name: string }) => e.name).slice(0, 12));
      }, 2500);
    };
    run();
    editor.on("update", run);
    return () => {
      clearTimeout(timer);
      editor.off("update", run);
    };
  }, [editor, readOnly, ws.world.id, ws.world.preferences.entityDetection]);

  if (!editor) return <div className="tl-prose min-h-[1.7em] opacity-40">…</div>;

  return (
    <>
      {!readOnly && (
        <FormatBubble
          editor={editor}
          onLinkCard={() => {
            const coords = editor.view.coordsAtPos(editor.state.selection.to);
            setLinkRect({ left: coords.left, top: coords.bottom });
            setLinkPicker(true);
          }}
        />
      )}
      {rich ? (
        <div ref={container} className="relative @md:-ml-14 @md:pl-14">
          <EditorContent editor={editor} />
          {!readOnly && <BlockHandle editor={editor} container={container} />}
        </div>
      ) : (
        <EditorContent editor={editor} />
      )}

      {/* Link selected text to a card */}
      <Popover open={linkPicker} onOpenChange={setLinkPicker}>
        <PopoverAnchor className="fixed" style={linkRect ?? { left: 0, top: 0 }} />
        <PopoverContent align="start" className="p-2">
          <CardPicker
            excludeIds={excludeCardId ? [excludeCardId] : []}
            onPick={(id) => {
              const { from, to } = editor.state.selection;
              const label = editor.state.doc.textBetween(from, to) || ws.docById.get(id)?.title || "";
              editor.chain().focus().insertContentAt({ from, to }, { type: "mention", attrs: { id, label } }).run();
              setLinkPicker(false);
            }}
          />
        </PopoverContent>
      </Popover>

      {/* Entity suggestion → create card */}
      <Popover open={!!entityMenu} onOpenChange={(o) => !o && setEntityMenu(null)}>
        <PopoverAnchor className="fixed" style={entityMenu ? { left: entityMenu.rect.left, top: entityMenu.rect.bottom } : {}} />
        <PopoverContent align="start" className="w-64 p-2">
          <div className="px-1 pb-2 text-xs text-muted">
            <Icon name="sparkles" size={12} className="mr-1 inline" />
            {tr("card.text.entityNotCard", { name: entityMenu?.name ?? "" })}
          </div>
          <button
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/10"
            onClick={async () => {
              const name = entityMenu!.name;
              setEntityMenu(null);
              await createCard({ title: name, open: false });
              setEntities((e) => e.filter((x) => x !== name));
            }}
          >
            <Icon name="plus" size={14} /> {tr("card.text.entityCreate")}
          </button>
          <button
            className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm text-muted hover:bg-white/10"
            onClick={() => {
              setEntities((e) => e.filter((x) => x !== entityMenu!.name));
              setEntityMenu(null);
            }}
          >
            <Icon name="x" size={14} /> {tr("card.text.entityIgnore")}
          </button>
        </PopoverContent>
      </Popover>

      {/* Edit Mention Popover */}
      <Popover open={!!editingMention} onOpenChange={(o) => !o && setEditingMention(null)}>
        <PopoverAnchor className="fixed" style={editingMention?.rect ?? { left: 0, top: 0 }} />
        <PopoverContent align="start" className="w-80 p-3 shadow-2xl panel-raised border border-line rounded-xl space-y-3">
          {changeCardOpen ? (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 pb-1 border-b border-line text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setChangeCardOpen(false)}
                  className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg"
                >
                  <Icon name="arrow-left" size={13} />
                </button>
                <span>{tr("card.mention.changeCard")}</span>
              </div>
              <CardPicker
                excludeIds={excludeCardId ? [excludeCardId] : []}
                onPick={(id) => handleChangeCard(id)}
              />
            </div>
          ) : (
            <>
              {/* Header with target doc */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  {targetDoc ? (
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-black/40">
                      <Icon name={ws.docIcon(targetDoc)} size={14} style={{ color: ws.docColor(targetDoc) }} />
                    </span>
                  ) : (
                    <Icon name="file" size={14} className="text-muted shrink-0" />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold truncate text-fg">
                      {targetDoc?.title ?? editingMention?.cardId}
                    </div>
                    {targetDoc?.typeId && (
                      <div className="text-[10px] text-muted truncate">
                        {ws.typeById.get(targetDoc.typeId)?.name}
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={handleOpenCard}
                  className="flex items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted hover:bg-white/10 hover:text-fg"
                  title={tr("card.mention.openCard")}
                >
                  <Icon name="file-symlink" size={13} />
                </button>
              </div>

              {/* Display label field */}
              <div>
                <label className="block text-[11px] font-medium text-muted mb-1">
                  {tr("card.mention.label")}
                </label>
                <div className="flex items-center gap-1.5">
                  <input
                    autoFocus
                    value={mentionLabelInput}
                    onChange={(e) => setMentionLabelInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        handleUpdateLabel(mentionLabelInput);
                      } else if (e.key === "Escape") {
                        setEditingMention(null);
                      }
                    }}
                    placeholder={targetDoc?.title ?? tr("card.mention.labelPlaceholder")}
                    className="h-7 min-w-0 flex-1 rounded-lg bg-white/10 px-2 text-xs text-fg outline-none border border-transparent focus:border-accent"
                  />
                  <button
                    type="button"
                    onClick={() => handleUpdateLabel(mentionLabelInput)}
                    className="h-7 px-2.5 rounded-lg bg-accent text-[var(--tl-on-accent)] text-xs font-medium hover:brightness-110"
                  >
                    {tr("common.done")}
                  </button>
                </div>

                {/* Quick Pills for Full Name & Aliases */}
                {targetDoc && (
                  <div className="mt-2 space-y-1">
                    <div className="text-[10px] text-muted font-medium">
                      {tr("card.mention.aliases")}:
                    </div>
                    <div className="flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMentionLabelInput(targetDoc.title);
                          handleUpdateLabel(targetDoc.title);
                        }}
                        className={cn(
                          "rounded-md px-1.5 py-0.5 text-[11px] border transition-colors",
                          mentionLabelInput === targetDoc.title
                            ? "border-accent bg-accent/20 text-fg font-medium"
                            : "border-line bg-white/5 text-muted hover:text-fg hover:bg-white/10"
                        )}
                      >
                        {targetDoc.title}
                      </button>
                      {targetDoc.aliases.map((alias) => (
                        <button
                          key={alias}
                          type="button"
                          onClick={() => {
                            setMentionLabelInput(alias);
                            handleUpdateLabel(alias);
                          }}
                          className={cn(
                            "rounded-md px-1.5 py-0.5 text-[11px] border transition-colors",
                            mentionLabelInput === alias
                              ? "border-accent bg-accent/20 text-fg font-medium"
                              : "border-line bg-white/5 text-muted hover:text-fg hover:bg-white/10"
                          )}
                        >
                          {alias}
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {/* Actions footer: Change card, Unlink, Delete */}
              <div className="flex items-center justify-between border-t border-line pt-2 text-xs">
                <button
                  type="button"
                  onClick={() => setChangeCardOpen(true)}
                  className="flex items-center gap-1 rounded-md px-1.5 py-1 text-muted hover:text-fg hover:bg-white/10"
                >
                  <Icon name="refresh-cw" size={12} />
                  {tr("card.mention.changeCard")}
                </button>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={handleUnlink}
                    className="flex items-center gap-1 rounded-md px-1.5 py-1 text-muted hover:text-fg hover:bg-white/10"
                    title={tr("card.mention.unlink")}
                  >
                    <Icon name="unlink" size={12} />
                    {tr("card.mention.unlink")}
                  </button>
                  <button
                    type="button"
                    onClick={handleDelete}
                    className="flex items-center gap-1 rounded-md px-1.5 py-1 text-rose-400 hover:bg-rose-500/15"
                    title={tr("common.delete")}
                  >
                    <Icon name="trash" size={12} />
                  </button>
                </div>
              </div>
            </>
          )}
        </PopoverContent>
      </Popover>
    </>
  );
}

/** Selection toolbar: marks, links (edited inline, no prompt), card links, and wiki-only marks. */
function FormatBubble({ editor, onLinkCard }: { editor: Editor; onLinkCard: () => void }) {
  const tr = useT();
  const [linking, setLinking] = useState(false);
  const [href, setHref] = useState("");
  const btn = (active: boolean) =>
    cn("grid h-7 w-7 place-items-center rounded-md text-fg/75 transition hover:bg-white/10 hover:text-fg", active && "bg-accent/20 text-accent hover:bg-accent/25 hover:text-accent");
  const sep = <span className="mx-0.5 h-4 w-px bg-line" />;
  const mark = (label: string, icon: string, active: boolean, run: () => void) => (
    <Tooltip content={label}>
      <button type="button" aria-label={label} aria-pressed={active} className={btn(active)} onClick={run}>
        <Icon name={icon} size={14} />
      </button>
    </Tooltip>
  );
  const applyLink = () => {
    const url = href.trim();
    const chain = editor.chain().focus().extendMarkRange("link");
    if (url) chain.setLink({ href: /^[a-z][a-z0-9+.-]*:|^\/|^#/i.test(url) ? url : `https://${url}` }).run();
    else chain.unsetLink().run();
    setLinking(false);
  };
  const current = (editor.getAttributes("link").href as string | undefined) ?? "";

  return (
    <BubbleMenu
      editor={editor}
      options={{ onHide: () => setLinking(false) }}
      // Text formatting only: a selected block (map, image, gallery…) has its own controls.
      shouldShow={({ editor: ed, state, from, to }) => {
        if (from === to || !ed.isEditable || state.selection instanceof NodeSelection) return false;
        return ed.view.hasFocus() || !!document.activeElement?.closest(".tl-format-bubble");
      }}
      className="tl-format-bubble panel-raised flex items-center gap-0.5 rounded-xl p-1 shadow-xl"
    >
      {linking ? (
        <form
          className="flex items-center gap-1"
          onSubmit={(e) => {
            e.preventDefault();
            applyLink();
          }}
        >
          <Icon name="link" size={13} className="ml-1.5 text-muted" />
          <input
            autoFocus
            value={href}
            onChange={(e) => setHref(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Escape") {
                e.preventDefault();
                setLinking(false);
                editor.commands.focus();
              }
            }}
            placeholder={tr("card.text.linkPlaceholder")}
            className="h-7 w-56 bg-transparent px-1 text-[13px] outline-none placeholder:text-muted/70"
          />
          <button type="submit" className="h-7 rounded-md bg-accent px-2.5 text-xs font-medium text-[var(--tl-on-accent)] hover:brightness-110">
            {tr("common.apply")}
          </button>
          {current && (
            <>
              <Tooltip content={tr("card.text.openLink")}>
                <a href={current} target="_blank" rel="noreferrer" aria-label={tr("card.text.openLink")} className={btn(false)}>
                  <Icon name="external-link" size={13} />
                </a>
              </Tooltip>
              <Tooltip content={tr("card.text.removeLink")}>
                <button
                  type="button"
                  aria-label={tr("card.text.removeLink")}
                  className={cn(btn(false), "hover:text-rose-300")}
                  onClick={() => {
                    editor.chain().focus().extendMarkRange("link").unsetLink().run();
                    setLinking(false);
                  }}
                >
                  <Icon name="unlink" size={13} />
                </button>
              </Tooltip>
            </>
          )}
        </form>
      ) : (
        <>
          {mark(tr("card.text.bold"), "bold", editor.isActive("bold"), () => editor.chain().focus().toggleBold().run())}
          {mark(tr("card.text.italic"), "italic", editor.isActive("italic"), () => editor.chain().focus().toggleItalic().run())}
          {mark(tr("card.text.underline"), "underline", editor.isActive("underline"), () => editor.chain().focus().toggleUnderline().run())}
          {mark(tr("card.text.strike"), "strikethrough", editor.isActive("strike"), () => editor.chain().focus().toggleStrike().run())}
          {mark(tr("card.text.highlight"), "highlighter", editor.isActive("highlight"), () => editor.chain().focus().toggleHighlight().run())}
          {sep}
          {mark(tr("card.text.link"), "link", editor.isActive("link"), () => {
            setHref(current);
            setLinking(true);
          })}
          {mark(tr("card.text.linkCard"), "at-sign", false, onLinkCard)}
          {sep}
          {mark(tr("card.text.spoilerHint"), "eye-closed", editor.isActive("spoiler"), () => editor.chain().focus().toggleMark("spoiler").run())}
          {mark(tr("card.text.hiddenHint"), "lock", editor.isActive("hiddenText"), () => editor.chain().focus().toggleMark("hiddenText").run())}
        </>
      )}
    </BubbleMenu>
  );
}
