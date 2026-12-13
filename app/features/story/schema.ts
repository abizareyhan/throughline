// TipTap node for interactive stories (Node-safe: also used on the server to build Y.Docs).
// "Conditional section": its content is only shown to readers when `cond` holds.
import { Node, mergeAttributes, type Extensions } from "@tiptap/core";
import { schemaExtensions } from "~/editor/extensions";
import type { ConditionGroup } from "./types";

export const EMPTY_COND: ConditionGroup = { mode: "all", items: [] };

export const StoryCondition = Node.create({
  name: "storyCondition",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return {
      cond: {
        default: EMPTY_COND,
        parseHTML: (el: HTMLElement) => {
          try {
            return JSON.parse(el.getAttribute("data-cond") ?? "null") ?? EMPTY_COND;
          } catch {
            return EMPTY_COND;
          }
        },
        renderHTML: (attrs: Record<string, unknown>) => ({ "data-cond": JSON.stringify(attrs.cond ?? EMPTY_COND) }),
      },
    };
  },
  parseHTML: () => [{ tag: "section[data-story-condition]" }],
  renderHTML: ({ HTMLAttributes }) => ["section", mergeAttributes(HTMLAttributes, { "data-story-condition": "", class: "sf-cond" }), 0],
});

/** Shared schema + the story nodes (scene editor, server-side Y.Doc building). */
export function storyExtensions(opts: { collaborative?: boolean } = {}): Extensions {
  return [...schemaExtensions(opts), StoryCondition];
}

export const sceneField = (sceneId: string) => `scene:${sceneId}`;
