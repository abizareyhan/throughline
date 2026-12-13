// Auto-highlights existing card names/aliases in Manuscript text (decorations only — the document is untouched).
import { Extension } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import type { buildNameMatcher } from "~/lib/derive";

type Matcher = ReturnType<typeof buildNameMatcher>;

export const cardHighlightKey = new PluginKey<DecorationSet>("manuscriptCardHighlight");

/** Text of a textblock where every inline leaf (mention, break…) counts as one character, so offsets map to positions. */
export function blockText(node: PMNode) {
  let text = "";
  node.forEach((child) => {
    text += child.isText ? (child.text ?? "") : "￼";
  });
  return text;
}

function build(doc: PMNode, matcher: Matcher | null) {
  if (!matcher) return DecorationSet.empty;
  const decos: Decoration[] = [];
  doc.descendants((node, pos) => {
    if (!node.isTextblock) return true;
    const text = blockText(node);
    if (text.trim()) {
      for (const r of matcher.ranges(text)) {
        decos.push(Decoration.inline(pos + 1 + r.from, pos + 1 + r.to, { class: "tl-autolink", "data-card-id": r.id, title: "⌘/Ctrl-click to open this card" }));
      }
    }
    return false;
  });
  return DecorationSet.create(doc, decos);
}

export const CardHighlight = Extension.create<{ getMatcher: () => Matcher | null; onOpen: (id: string) => void }>({
  name: "manuscriptCardHighlight",
  addOptions: () => ({ getMatcher: () => null, onOpen: () => {} }),
  addProseMirrorPlugins() {
    const opts = this.options;
    return [
      new Plugin<DecorationSet>({
        key: cardHighlightKey,
        state: {
          init: (_, state) => build(state.doc, opts.getMatcher()),
          apply: (tr, old) => (tr.docChanged || tr.getMeta(cardHighlightKey) ? build(tr.doc, opts.getMatcher()) : old),
        },
        props: {
          decorations: (state) => cardHighlightKey.getState(state),
          handleDOMEvents: {
            click: (_view, event) => {
              const el = (event.target as HTMLElement | null)?.closest?.("[data-card-id]");
              if (!el) return false;
              const explicit = el.classList.contains("tl-mention");
              if (explicit || event.metaKey || event.ctrlKey) {
                opts.onOpen(el.getAttribute("data-card-id")!);
                if (!explicit) event.preventDefault();
              }
              return false;
            },
          },
        },
      }),
    ];
  },
});
