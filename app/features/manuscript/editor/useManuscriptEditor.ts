// The collaborative TipTap editor used by Manuscript drafts and story notes.
import Collaboration from "@tiptap/extension-collaboration";
import CollaborationCaret from "@tiptap/extension-collaboration-caret";
import Placeholder from "@tiptap/extension-placeholder";
import type { Extensions } from "@tiptap/core";
import { useEditor, type Editor } from "@tiptap/react";
import { useEffect, useMemo, useRef } from "react";
import type { CollabHandle } from "~/collab/client";
import { MentionBase, schemaExtensions } from "~/editor/extensions";
import { buildNameMatcher } from "~/lib/derive";
import { useWorkspace, type Workspace } from "~/workspace/context";
import { useCreateCard } from "~/workspace/TypePicker";
import { CardHighlight, blockText, cardHighlightKey } from "./cardHighlight";
import { cardSuggestion, type CardItem } from "./cardSuggestion";
import { ManuscriptDocEmbed } from "./DocEmbedView";

/** Matcher over the world's card names + aliases (null when auto-linking is off). */
export function useCardMatcher() {
  const ws = useWorkspace();
  return useMemo(
    () =>
      ws.world.preferences?.autoLink === false
        ? null
        : buildNameMatcher(ws.docs.filter((d) => d.kind === "card").map((d) => ({ id: d.id, title: d.title, aliases: d.aliases }))),
    [ws.docs, ws.world.preferences],
  );
}

export function searchCards(ws: Workspace, query: string): CardItem[] {
  const s = query.trim().toLowerCase();
  const cards = ws.docs.filter((d) => d.kind === "card");
  const score = (d: (typeof cards)[number]) => {
    const t = d.title.toLowerCase();
    return t.startsWith(s) ? 0 : t.includes(s) ? 1 : 2;
  };
  const hits = (s ? cards.filter((d) => d.title.toLowerCase().includes(s) || d.aliases.some((a) => a.toLowerCase().includes(s))) : cards)
    .sort((a, b) => score(a) - score(b) || a.title.localeCompare(b.title))
    .slice(0, 8);
  const items: CardItem[] = [];
  for (const d of hits) {
    items.push({ id: d.id, label: d.title, icon: ws.docIcon(d), color: ws.docColor(d), hint: ws.rootType(d.typeId)?.name });
    for (const a of d.aliases) {
      const aTrim = a.trim();
      if (aTrim && aTrim.toLowerCase() !== d.title.toLowerCase() && (!s || aTrim.toLowerCase().includes(s))) {
        items.push({ id: d.id, label: aTrim, icon: "tag", color: ws.docColor(d), hint: `Alias for ${d.title}` });
      }
    }
  }
  if (s && ws.canEdit && !cards.some((d) => d.title.toLowerCase() === s)) items.push({ id: "__create", label: query.trim(), icon: "plus", color: "", create: true });
  return items.slice(0, 10);
}

export function useManuscriptEditor(opts: {
  collab: CollabHandle;
  readOnly?: boolean;
  placeholder?: string;
  className?: string;
  highlight?: boolean;
  onOpenCard?: (id: string) => void;
  onUpdate?: (editor: Editor) => void;
  /** Yjs fragment to edit (default "body"; interactive scenes use `scene:<id>`). */
  field?: string;
  /** Extra (stable, memoised) extensions, e.g. the interactive-story nodes. */
  extensions?: Extensions;
}) {
  const ws = useWorkspace();
  const createCard = useCreateCard();
  const matcher = useCardMatcher();
  const live = useRef({ ws, createCard, matcher, onOpenCard: opts.onOpenCard, onUpdate: opts.onUpdate, readOnly: opts.readOnly });
  live.current = { ws, createCard, matcher, onOpenCard: opts.onOpenCard, onUpdate: opts.onUpdate, readOnly: opts.readOnly };

  const extensions = useMemo(
    () => [
      ...schemaExtensions({ collaborative: true }).filter((e) => e.name !== "mention" && e.name !== "docEmbed"),
      ManuscriptDocEmbed,
      MentionBase.configure({
        suggestion: cardSuggestion({
          search: (q) => searchCards(live.current.ws, q),
          create: async (title) => (await live.current.createCard({ title, open: false })) ?? null,
        }) as any,
      }),
      Collaboration.configure({ document: opts.collab.ydoc, field: opts.field ?? "body" }),
      CollaborationCaret.configure({ provider: opts.collab.provider, user: { name: opts.collab.user.name, color: opts.collab.user.color } }),
      Placeholder.configure({
        placeholder: ({ editor }) => (editor.isEmpty ? (opts.placeholder ?? "Write…") : ""),
      }),
      ...(opts.highlight === false ? [] : [CardHighlight.configure({ getMatcher: () => live.current.matcher, onOpen: (id) => live.current.onOpenCard?.(id) })]),
      ...(opts.extensions ?? []),
    ],
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [opts.collab.ydoc, opts.collab.provider, opts.field, opts.extensions],
  );

  const editor = useEditor(
    {
      immediatelyRender: false,
      editable: !opts.readOnly,
      extensions,
      editorProps: {
        attributes: { class: opts.className ?? "tl-prose manuscript-prose", spellcheck: "true" },
        handleKeyDown(view, event) {
          if (live.current.readOnly) return false;
          if (event.key === "Backspace") {
            const { state, dispatch } = view;
            const { selection } = state;
            if (selection.empty) {
              const $pos = selection.$from;
              if ($pos.parent.isTextblock && $pos.parent.content.size === 0) {
                if ($pos.depth === 1 && $pos.index(0) > 0) {
                  if (dispatch) {
                    const tr = state.tr.delete($pos.before(), $pos.after());
                    dispatch(tr.scrollIntoView());
                  }
                  return true;
                }
              }
              if ($pos.parentOffset === 0 && $pos.depth === 1 && $pos.index(0) > 0) {
                const prevNode = state.doc.child($pos.index(0) - 1);
                if (prevNode.isTextblock && prevNode.content.size === 0) {
                  if (dispatch) {
                    const prevPos = $pos.before();
                    const tr = state.tr.delete(prevPos - prevNode.nodeSize, prevPos);
                    dispatch(tr.scrollIntoView());
                  }
                  return true;
                }
              }
            }
          }
          return false;
        },
      },
      onUpdate: ({ editor }) => live.current.onUpdate?.(editor as Editor),
    },
    [extensions],
  );

  useEffect(() => {
    if (editor && !editor.isDestroyed) editor.setEditable(!opts.readOnly);
  }, [editor, opts.readOnly]);

  // Re-decorate when cards are added/renamed; report initial stats once content has synced in.
  useEffect(() => {
    if (!editor || editor.isDestroyed) return;
    editor.view.dispatch(editor.state.tr.setMeta(cardHighlightKey, true));
  }, [editor, matcher]);
  useEffect(() => {
    if (!editor) return;
    const t = setTimeout(() => !editor.isDestroyed && live.current.onUpdate?.(editor), 150);
    return () => clearTimeout(t);
  }, [editor]);

  return editor;
}

/** Select + scroll to the first occurrence of `needle` (used by notes anchored to a passage). */
export function findAndSelect(editor: Editor, needle: string | null | undefined) {
  const target = (needle ?? "").trim().split("\n")[0].trim();
  if (!target) return false;
  const hit: { from?: number; to?: number } = {};
  editor.state.doc.descendants((node, pos) => {
    if (hit.from != null) return false;
    if (!node.isTextblock) return true;
    const i = blockText(node).indexOf(target);
    if (i >= 0) {
      hit.from = pos + 1 + i;
      hit.to = hit.from + target.length;
    }
    return false;
  });
  if (hit.from == null) return false;
  editor.chain().focus().setTextSelection({ from: hit.from, to: hit.to! }).scrollIntoView().run();
  return true;
}
