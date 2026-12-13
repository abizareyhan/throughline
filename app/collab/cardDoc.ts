/**
 * Card bodies are ONE TipTap document (fragment "body", like notes). Section titles are headings; media,
 * galleries, tool blocks and embedded documents are nodes inside it.
 *
 * Older cards stored an ordered list of titled blocks (`data.blocks` + `block:<id>` fragments, content
 * `{ blocks: [...] }`). This module converts that shape into the single document, so old rows, imports,
 * revisions and Y.Docs keep loading. Isomorphic: no DOM, no React.
 */
import { stripSecrets } from "~/lib/derive";
import type { CardBlockWithDoc } from "./kinds";

type Json = Record<string, any>;

export const EMPTY_DOC: Json = { type: "doc", content: [{ type: "paragraph" }] };

const EMBED_KINDS = new Set(["map", "canvas", "timeline", "tree", "note", "doc"]);

/** Is this a TipTap doc (the current card content shape)? */
export const isTiptapDoc = (v: unknown): v is Json => !!v && typeof v === "object" && (v as Json).type === "doc";

/** The legacy block list in old card content, or null when the content isn't the old shape. */
export function legacyBlocks(content: unknown): CardBlockWithDoc[] | null {
  const blocks = (content as Json | null)?.blocks;
  if (Array.isArray(blocks)) return blocks;
  if (blocks && typeof blocks === "object") return Object.values(blocks) as CardBlockWithDoc[];
  return null;
}

const withHidden = (node: Json, hidden: boolean): Json => (hidden ? { ...node, attrs: { ...(node.attrs ?? {}), hidden: true } } : node);

/**
 * Old block list → one document. With `lang`, block titles/captions/text use that language's translation
 * (`texts[blockId]` overrides a text block's doc), falling back to the source.
 */
export function blocksToDoc(
  blocks: CardBlockWithDoc[],
  opts: { lang?: string; texts?: Record<string, Json | undefined> } = {},
): Json {
  const content: Json[] = [];
  const sorted = [...blocks].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  for (const b of sorted) {
    const hidden = !!b.hidden;
    const tr = opts.lang ? b.i18n?.[opts.lang] : undefined;
    const title = (tr?.title?.trim() ? tr.title : b.title) ?? "";
    if (title.trim() && !b.hideTitle) content.push(withHidden({ type: "heading", attrs: { level: 2 }, content: [{ type: "text", text: title }] }, hidden));
    const data = (b.data ?? {}) as Json;
    switch (b.kind) {
      case "text": {
        const doc = opts.texts?.[b.id] ?? b.doc;
        const nodes = ((doc as Json | null)?.content ?? []) as Json[];
        for (const n of nodes) content.push(withHidden(n, hidden));
        // An empty section still gets a line to write on.
        if (!nodes.length && content.length) content.push(withHidden({ type: "paragraph" }, hidden));
        break;
      }
      case "media":
        content.push(withHidden({ type: "mediaBlock", attrs: { src: data.src ?? null, mime: data.mime ?? "image/png", caption: (tr?.caption?.trim() ? tr.caption : data.caption) ?? "" } }, hidden));
        break;
      case "gallery":
        content.push(withHidden({ type: "galleryBlock", attrs: { id: b.id, data } }, hidden));
        break;
      case "tool": {
        const { tool, ...rest } = data;
        content.push(withHidden({ type: "toolBlock", attrs: { tool: tool ?? null, data: rest } }, hidden));
        break;
      }
      default:
        if (EMBED_KINDS.has(b.kind)) {
          const { height, ...config } = data;
          content.push(
            withHidden(
              { type: "docEmbed", attrs: { docId: b.docId ?? null, kind: b.kind === "doc" ? null : b.kind, height: Number(height) || (b.kind === "note" ? 260 : 400), config } },
              hidden,
            ),
          );
        }
    }
  }
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/**
 * Translated bodies of an old card: `{ [lang]: doc }` for every language that has any translated part
 * (title, caption or text). Untranslated text blocks keep their source text.
 */
export function blocksToTranslatedDocs(
  blocks: CardBlockWithDoc[],
  translated: Record<string, { blocks?: Record<string, { title?: string; caption?: string; doc?: Json }> }>,
): Record<string, Json> {
  const out: Record<string, Json> = {};
  for (const [lang, tr] of Object.entries(translated ?? {})) {
    const parts = tr?.blocks ?? {};
    const inline = blocks.some((b) => b.i18n?.[lang]?.title?.trim() || b.i18n?.[lang]?.caption?.trim());
    if (!Object.keys(parts).length && !inline) continue;
    // Merge titles/captions from the translation record into the blocks' own i18n.
    const merged = blocks.map((b) => {
      const p = parts[b.id];
      if (!p || (p.title === undefined && p.caption === undefined)) return b;
      return { ...b, i18n: { ...(b.i18n ?? {}), [lang]: { ...(b.i18n?.[lang] ?? {}), ...(p.title !== undefined ? { title: p.title } : {}), ...(p.caption !== undefined ? { caption: p.caption } : {}) } } };
    });
    const texts = Object.fromEntries(Object.entries(parts).filter(([, p]) => p.doc).map(([id, p]) => [id, p.doc]));
    out[lang] = blocksToDoc(merged, { lang, texts });
  }
  return out;
}

/** A card's body document from any stored content shape (doc, old block list, nothing). */
export function cardBodyFromContent(content: unknown): Json {
  if (isTiptapDoc(content)) return content;
  const blocks = legacyBlocks(content);
  return blocks ? blocksToDoc(blocks) : EMPTY_DOC;
}

/** Section headings of a card body (level ≤ 2), for tables of contents. */
export function cardSections(doc: Json | null | undefined): Array<{ index: number; text: string; level: number }> {
  const out: Array<{ index: number; text: string; level: number }> = [];
  ((doc?.content ?? []) as Json[]).forEach((n, index) => {
    if (n.type !== "heading" || n.attrs?.hidden || (n.attrs?.level ?? 1) > 2) return;
    const text = ((n.content ?? []) as Json[]).map((c) => c.text ?? c.attrs?.label ?? "").join("").trim();
    if (text) out.push({ index, text, level: n.attrs?.level ?? 2 });
  });
  return out;
}

/**
 * A card's translated body for `lang` from a DocTranslation: `tr.body`, or — for a card still stored as
 * blocks — the per-block translations assembled into one document. Null when nothing is translated.
 */
export function cardTranslationBody(content: unknown, tr: { body?: Json; blocks?: Record<string, any> } | null | undefined, lang: string): Json | null {
  if (!tr) return null;
  if (tr.body) return tr.body;
  const blocks = legacyBlocks(content);
  if (!blocks || !tr.blocks) return null;
  return blocksToTranslatedDocs(blocks, { [lang]: { blocks: tr.blocks } })[lang] ?? null;
}

/**
 * The public body of a published / live card's `data`: `data.body`, or an older `data.blocks` snapshot
 * (hidden sections and secrets removed either way).
 */
export function publishedCardBody(data: Json | null | undefined): Json | null {
  if (!data) return null;
  if (isTiptapDoc(data.body)) return data.body;
  const blocks = legacyBlocks(data);
  return blocks ? stripSecrets(blocksToDoc(blocks)) : null;
}

const ATOMS = new Set(["mediaBlock", "galleryBlock", "toolBlock", "docEmbed"]);

/** A level-2 heading whose content is plain text (so it round-trips as a block title). */
function plainSectionTitle(n: Json): string | null {
  if (n.type !== "heading" || n.attrs?.level !== 2) return null;
  const kids = (n.content ?? []) as Json[];
  if (!kids.every((c) => c.type === "text" && !(c.marks ?? []).length) || n.attrs?.textAlign) return null;
  const text = kids.map((c) => c.text ?? "").join("");
  return text.trim() ? text : null;
}

/**
 * A card body seen as the old ordered block list — for tools (MCP) that edit "sections". Plain `##`
 * headings title the text or block below them; media / gallery / tool / embed nodes are their own
 * blocks. `blocksToDoc(docToBlocks(doc))` reproduces the document. Ids are positional (`s<n>`), except
 * galleries, which keep their node id.
 */
export function docToBlocks(doc: Json | null | undefined): CardBlockWithDoc[] {
  const out: CardBlockWithDoc[] = [];
  let title: { text: string; hidden: boolean } | null = null;
  let text: Json[] | null = null;
  const push = (b: Omit<CardBlockWithDoc, "id" | "sort">) => out.push({ id: `s${out.length + 1}`, sort: out.length + 1, ...b } as CardBlockWithDoc);
  const flushText = () => {
    if (!text && !title) return;
    const content = text ?? [];
    const hidden = !!title?.hidden && content.every((n) => n.attrs?.hidden);
    push({
      kind: "text",
      title: title?.text ?? "",
      ...(title ? {} : { hideTitle: true }),
      ...(hidden ? { hidden: true } : {}),
      doc: { type: "doc", content: hidden ? content.map(stripHiddenAttr) : content },
    });
    title = null;
    text = null;
  };
  for (const n of ((doc?.content ?? []) as Json[])) {
    const t = plainSectionTitle(n);
    if (t !== null) {
      flushText();
      title = { text: t, hidden: !!n.attrs?.hidden };
      continue;
    }
    if (ATOMS.has(n.type)) {
      const t0 = title as { text: string; hidden: boolean } | null;
      // A title right above a node names that node's block; text in between closes the section first.
      if (text) flushText();
      const own = t0 && !text ? t0 : null;
      if (own) title = null;
      const hidden = !!n.attrs?.hidden && (!own || own.hidden);
      const titleText = own?.text ?? "";
      const base = { title: titleText, ...(own ? {} : { hideTitle: true }), ...(hidden ? { hidden: true } : {}) };
      const a = (n.attrs ?? {}) as Json;
      if (n.type === "mediaBlock") push({ ...base, kind: "media", data: { src: a.src ?? null, mime: a.mime ?? "image/png", caption: a.caption ?? "" } });
      else if (n.type === "galleryBlock") {
        out.push({ ...base, id: a.id || `s${out.length + 1}`, sort: out.length + 1, kind: "gallery", data: a.data ?? {} } as CardBlockWithDoc);
      } else if (n.type === "toolBlock") push({ ...base, kind: "tool", data: { tool: a.tool ?? null, ...(a.data ?? {}) } });
      else
        push({
          ...base,
          kind: (a.kind ?? "doc") as CardBlockWithDoc["kind"],
          docId: a.docId ?? null,
          data: { height: a.height, ...(a.config ?? {}) },
        });
      continue;
    }
    (text ??= []).push(n);
  }
  flushText();
  return out;
}

const stripHiddenAttr = (n: Json): Json => {
  if (!n.attrs || !("hidden" in n.attrs)) return n;
  const { hidden: _h, ...attrs } = n.attrs;
  return Object.keys(attrs).length ? { ...n, attrs } : (({ attrs: _a, ...rest }) => rest)(n);
};
