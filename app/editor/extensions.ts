/**
 * Shared TipTap schema. Must stay Node-safe (no DOM / React imports) — the collab server uses it
 * to seed Yjs documents from JSON. Client editors extend these with node views and suggestions.
 */
import { Extension, Mark, Node, mergeAttributes, type Extensions } from "@tiptap/core";
import Highlight from "@tiptap/extension-highlight";
import Image from "@tiptap/extension-image";
import Mention from "@tiptap/extension-mention";
import { TableKit } from "@tiptap/extension-table";
import TextAlign from "@tiptap/extension-text-align";
import StarterKit from "@tiptap/starter-kit";

/** Quote with attribution ("— speaker, source"). */
export const AttributedQuote = Node.create({
  name: "attributedQuote",
  group: "block",
  content: "paragraph+",
  defining: true,
  addAttributes() {
    return { attribution: { default: "" } };
  },
  parseHTML: () => [{ tag: "figure[data-quote]" }],
  renderHTML: ({ HTMLAttributes, node }) => [
    "figure",
    mergeAttributes(HTMLAttributes, { "data-quote": "", class: "tl-quote" }),
    ["blockquote", 0],
    ["figcaption", {}, node.attrs.attribution ? `— ${node.attrs.attribution}` : ""],
  ],
});

const jsonAttr = (name: string, fallback: unknown) => ({
  default: fallback,
  parseHTML: (el: HTMLElement) => {
    try {
      return JSON.parse(el.getAttribute(`data-${name}`) ?? "null") ?? fallback;
    } catch {
      return fallback;
    }
  },
  renderHTML: (attrs: Record<string, unknown>) => ({ [`data-${name}`]: JSON.stringify(attrs[name] ?? fallback) }),
});

/** Embeds another document (map, timeline, tree, canvas…) as a block inside a card. */
export const DocEmbed = Node.create({
  name: "docEmbed",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      docId: { default: null },
      kind: { default: null },
      height: { default: 420 },
      /** Per-embed view settings (e.g. a map's viewport), owned by the embedded editor. */
      config: jsonAttr("config", {}),
    };
  },
  parseHTML: () => [{ tag: "div[data-doc-embed]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-doc-embed": "" })],
});

/** A block provided by a Tool (e.g. the radar chart). Data lives in attrs. */
export const ToolBlock = Node.create({
  name: "toolBlock",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      tool: { default: null },
      data: jsonAttr("data", {}),
    };
  },
  parseHTML: () => [{ tag: "div[data-tool-block]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-tool-block": "" })],
});

/** Media block: image / audio / video with caption. */
export const MediaBlock = Node.create({
  name: "mediaBlock",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      src: { default: null },
      mime: { default: "image/png" },
      caption: { default: "" },
      width: { default: "full" },
    };
  },
  parseHTML: () => [{ tag: "figure[data-media]" }],
  renderHTML: ({ HTMLAttributes }) => ["figure", mergeAttributes(HTMLAttributes, { "data-media": "" })],
});

/** Gallery: several images in a grid, masonry or filmstrip. Settings + items live in `data`. */
export const GalleryBlock = Node.create({
  name: "galleryBlock",
  group: "block",
  atom: true,
  draggable: true,
  addAttributes() {
    return {
      /** Stable id (MCP tools address galleries by it). */
      id: { default: null },
      data: jsonAttr("data", { layout: "grid", items: [] }),
    };
  },
  parseHTML: () => [{ tag: "div[data-gallery]" }],
  renderHTML: ({ HTMLAttributes }) => ["div", mergeAttributes(HTMLAttributes, { "data-gallery": "" })],
});

/** GM-only container: visible to collaborators, never published. */
export const SecretBlock = Node.create({
  name: "secretBlock",
  group: "block",
  content: "block+",
  defining: true,
  addAttributes() {
    return { label: { default: "GM only" } };
  },
  parseHTML: () => [{ tag: "section[data-secret]" }],
  renderHTML: ({ HTMLAttributes }) => ["section", mergeAttributes(HTMLAttributes, { "data-secret": "" }), 0],
});

/** Spoiler: published but masked until the reader clicks it. */
export const Spoiler = Mark.create({
  name: "spoiler",
  parseHTML: () => [{ tag: "span[data-spoiler]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-spoiler": "", class: "tl-spoiler" }), 0],
});

/** Hidden text: removed from the published wiki entirely. */
export const HiddenText = Mark.create({
  name: "hiddenText",
  parseHTML: () => [{ tag: "span[data-hidden-text]" }],
  renderHTML: ({ HTMLAttributes }) => ["span", mergeAttributes(HTMLAttributes, { "data-hidden-text": "", class: "tl-hidden-text" }), 0],
});

/** Manuscript text effects rendered on the reader side (shake, glow, wave, whisper, typewriter). */
export const TextEffect = Mark.create({
  name: "textEffect",
  addAttributes() {
    return { effect: { default: "glow" } };
  },
  parseHTML: () => [{ tag: "span[data-effect]" }],
  renderHTML: ({ HTMLAttributes }) => [
    "span",
    mergeAttributes(HTMLAttributes, { "data-effect": HTMLAttributes.effect, class: `tl-fx tl-fx-${HTMLAttributes.effect}` }),
    0,
  ],
});

/** Block-level flags: `hidden` (unpublished block) and `audio` (per-paragraph audio in Manuscript). */
export const BlockFlags = Extension.create({
  name: "blockFlags",
  addGlobalAttributes() {
    return [
      {
        types: [
          "paragraph",
          "heading",
          "blockquote",
          "bulletList",
          "orderedList",
          "codeBlock",
          "horizontalRule",
          "image",
          "table",
          "attributedQuote",
          "mediaBlock",
          "galleryBlock",
          "docEmbed",
          "toolBlock",
        ],
        attributes: {
          hidden: {
            default: false,
            parseHTML: (el) => el.getAttribute("data-hidden") === "true",
            renderHTML: (a) => (a.hidden ? { "data-hidden": "true" } : {}),
          },
        },
      },
      {
        types: ["paragraph", "heading"],
        attributes: {
          audio: {
            default: null,
            parseHTML: (el) => el.getAttribute("data-audio"),
            renderHTML: (a) => (a.audio ? { "data-audio": a.audio } : {}),
          },
        },
      },
    ];
  },
});

export const MentionBase = Mention.configure({
  HTMLAttributes: { class: "tl-mention" },
  renderText: ({ node }) => node.attrs.label ?? node.attrs.id,
  renderHTML: ({ node, options }) => [
    "a",
    mergeAttributes(options.HTMLAttributes, { "data-card-id": node.attrs.id, href: `#card-${node.attrs.id}` }),
    node.attrs.label ?? node.attrs.id,
  ],
});

/** The schema-defining extension list shared by client and server. */
export function schemaExtensions(opts: { collaborative?: boolean } = {}): Extensions {
  return [
    StarterKit.configure({
      heading: { levels: [1, 2, 3] },
      undoRedo: opts.collaborative ? false : undefined,
      link: { openOnClick: false, autolink: true },
    }),
    Image,
    TableKit.configure({ table: { resizable: false } }),
    AttributedQuote,
    Highlight.configure({ multicolor: true }),
    TextAlign.configure({ types: ["heading", "paragraph"] }),
    MentionBase,
    DocEmbed,
    ToolBlock,
    MediaBlock,
    GalleryBlock,
    SecretBlock,
    Spoiler,
    HiddenText,
    TextEffect,
    BlockFlags,
  ];
}
