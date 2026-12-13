// Server-side Y.Doc helpers shared by the collab server and React Router actions.
import { TiptapTransformer } from "@hocuspocus/transformer";
import { getSchema } from "@tiptap/core";
import { prosemirrorJSONToYXmlFragment } from "y-prosemirror";
import * as Y from "yjs";
import { schemaExtensions } from "~/editor/extensions";
import { storyExtensions } from "~/features/story/schema";
import { hasTiptapContent, splitLangKey, type DocI18n, type DocTranslation } from "~/i18n/content";
import { structuredText, tiptapToText } from "~/lib/derive";
import type { PropertyEntry } from "~/lib/types";
import { blocksToDoc, blocksToTranslatedDocs, cardBodyFromContent, legacyBlocks } from "./cardDoc";
import { COLLECTIONS, TEXT_KINDS, blockField, type CardBlock, type CardBlockWithDoc, type META_KEYS } from "./kinds";

const extensions = schemaExtensions({ collaborative: true });
const EMPTY_DOC = { type: "doc", content: [{ type: "paragraph" }] };

export interface DocRowLike {
  kind: string;
  title: string;
  aliases: string[];
  properties: PropertyEntry[];
  coverUrl: string | null;
  coverOrientation: string | null;
  typeId: string | null;
  icon: string | null;
  hidden: boolean;
  content: Record<string, unknown>;
  meta?: Record<string, unknown> | null;
  /** Content translations to seed into `@lang` fields (documents.i18n). */
  i18n?: DocI18n | null;
}

type MetaPatch = Partial<Record<(typeof META_KEYS)[number], unknown>>;

function setMeta(ydoc: Y.Doc, patch: MetaPatch) {
  const meta = ydoc.getMap("meta");
  for (const [k, v] of Object.entries(patch)) if (v !== undefined) meta.set(k, v);
}

function collection(ydoc: Y.Doc, key: string) {
  const data = ydoc.getMap("data");
  let col = data.get(key);
  if (!(col instanceof Y.Map)) {
    col = new Y.Map();
    data.set(key, col);
  }
  return col as Y.Map<any>;
}

const isPlainObject = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);

function setData(ydoc: Y.Doc, kind: string, data: Record<string, unknown>, replace = false, merge = false) {
  const map = ydoc.getMap("data");
  const collections = COLLECTIONS[kind] ?? [];
  for (const [key, value] of Object.entries(data)) {
    if (collections.includes(key)) {
      const ycol = collection(ydoc, key);
      const incoming = (value as Record<string, unknown>) ?? {};
      if (replace) for (const id of [...ycol.keys()]) if (!(id in incoming)) ycol.delete(id);
      for (const [id, item] of Object.entries(incoming)) {
        const prev = merge ? ycol.get(id) : undefined;
        ycol.set(id, isPlainObject(prev) && isPlainObject(item) ? { ...prev, ...item } : item);
      }
    } else {
      map.set(key, value);
    }
  }
}

const pmSchema = getSchema(extensions);
// Interactive-story scenes (`scene:<id>` and `scene:<id>@<lang>`) also use the conditional-text node.
const storySchema = getSchema(storyExtensions({ collaborative: true }));

/**
 * Replace the content of one XmlFragment with TipTap JSON, written directly by `ydoc` (its own client id —
 * so a seed doc with a fixed id produces identical structs every time; see seedYDoc).
 */
function replaceFragment(ydoc: Y.Doc, field: string, json: Record<string, unknown> | null | undefined) {
  const frag = ydoc.getXmlFragment(field);
  const schema = field.startsWith("scene:") ? storySchema : pmSchema;
  ydoc.transact(() => {
    frag.delete(0, frag.length);
    prosemirrorJSONToYXmlFragment(schema, json && (json as any).type === "doc" ? json : EMPTY_DOC, frag);
  });
}

/** Client id used only while building a document's initial state (never by a live editor). */
const SEED_CLIENT_ID = 1;

/**
 * Seed a brand-new Y.Doc from a document row.
 * The initial state is built in a scratch doc with a fixed client id, so two processes that seed the same
 * row independently (the collab server loading it, and the offline patch path when the collab server is
 * slow) produce byte-identical updates — merging them is a no-op instead of duplicating every paragraph.
 */
export function seedYDoc(ydoc: Y.Doc, row: DocRowLike) {
  const seed = new Y.Doc();
  seed.clientID = SEED_CLIENT_ID;
  seedInto(seed, row);
  Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(seed));
  seed.destroy();
}

function seedInto(ydoc: Y.Doc, row: DocRowLike) {
  ydoc.transact(() => {
    setMeta(ydoc, {
      title: row.title,
      aliases: row.aliases ?? [],
      properties: row.properties ?? [],
      coverUrl: row.coverUrl,
      coverOrientation: row.coverOrientation,
      coverSize: (row.meta as any)?.coverSize,
      coverFocus: (row.meta as any)?.coverFocus,
      appearances: (row.meta as any)?.appearances ?? [],
      coverTemporal: (row.meta as any)?.coverTemporal ?? [],
      coverLooks: (row.meta as any)?.coverLooks,
      contexts: Array.isArray((row.meta as any)?.contexts) ? (row.meta as any).contexts : undefined,
      typeId: row.typeId,
      icon: row.icon,
      hidden: row.hidden,
    });
    if (!TEXT_KINDS.has(row.kind)) setData(ydoc, row.kind, row.content ?? {});
  });
  if (TEXT_KINDS.has(row.kind)) replaceFragment(ydoc, "body", row.kind === "card" ? cardBodyFromContent(row.content) : row.content);
  if (row.i18n) setTranslations(ydoc, row.kind, row.i18n, row.kind === "card" ? legacyBlocks(row.content) : null);
}

/**
 * Write translations into the `@lang` fields of a Y.Doc (meta title@id / aliases@id / props@id, fragment body@id).
 * Only the languages present in `i18n` are touched. Translations of a legacy card (per-block `blocks`) are
 * assembled into one body per language — pass the card's old block list as `legacy`.
 */
export function setTranslations(ydoc: Y.Doc, kind: string, i18n: DocI18n, legacy?: CardBlockWithDoc[] | null) {
  const meta = ydoc.getMap("meta");
  ydoc.transact(() => {
    for (const [lang, tr] of Object.entries(i18n ?? {})) {
      if (!tr) continue;
      if (tr.title !== undefined) meta.set(`title@${lang}`, tr.title ?? "");
      if (tr.aliases !== undefined) meta.set(`aliases@${lang}`, tr.aliases ?? []);
      if (tr.props !== undefined) meta.set(`props@${lang}`, tr.props ?? {});
    }
  });
  for (const [lang, tr] of Object.entries(i18n ?? {})) {
    if (!tr) continue;
    if (TEXT_KINDS.has(kind)) {
      if (tr.body) replaceFragment(ydoc, `body@${lang}`, tr.body);
      else if (kind === "card" && legacy && tr.blocks) {
        const doc = blocksToTranslatedDocs(legacy, { [lang]: tr })[lang];
        if (doc) replaceFragment(ydoc, `body@${lang}`, doc);
      }
    }
    for (const [base, doc] of Object.entries(tr.fragments ?? {})) replaceFragment(ydoc, `${base}@${lang}`, doc);
  }
}

/** Read every `@lang` field of a Y.Doc into DocI18n (only languages/parts that have content). */
export function deriveTranslations(ydoc: Y.Doc, kind: string): DocI18n {
  const out: DocI18n = {};
  const tr = (lang: string): DocTranslation => (out[lang] ??= {});
  const meta = ydoc.getMap("meta");
  for (const [key, value] of meta.entries()) {
    const { base, lang } = splitLangKey(key);
    if (!lang) continue;
    if (base === "title" && typeof value === "string" && value.trim()) tr(lang).title = value;
    else if (base === "aliases" && Array.isArray(value) && value.length) tr(lang).aliases = value.map(String);
    else if (base === "props" && value && typeof value === "object" && Object.keys(value).length) tr(lang).props = value as DocTranslation["props"];
  }
  if (TEXT_KINDS.has(kind)) {
    for (const name of [...ydoc.share.keys()]) {
      const { base, lang } = splitLangKey(name);
      if (!lang || base !== "body") continue;
      const doc = TiptapTransformer.fromYdoc(ydoc, name) as Record<string, unknown> | null;
      if (doc && hasTiptapContent(doc)) tr(lang).body = doc;
    }
  } else {
    // Any other `<base>@<lang>` fragment (interactive-story scenes `scene:<id>@id`…).
    for (const name of [...ydoc.share.keys()]) {
      const { base, lang } = splitLangKey(name);
      if (!lang || !base.includes(":")) continue;
      const doc = TiptapTransformer.fromYdoc(ydoc, name) as Record<string, unknown> | null;
      if (doc && hasTiptapContent(doc)) (tr(lang).fragments ??= {})[base] = doc;
    }
  }
  // Searchable text per language (translated parts only; the base contentText covers the default).
  for (const t of Object.values(out)) {
    const parts: string[] = [t.title ?? "", ...(t.aliases ?? [])];
    if (t.body) parts.push(tiptapToText(t.body));
    for (const f of Object.values(t.fragments ?? {})) parts.push(tiptapToText(f));
    for (const p of Object.values(t.props ?? {})) {
      if (Array.isArray(p.value)) parts.push(p.value.join(" "));
      else if (typeof p.value === "string") parts.push(p.value);
      parts.push(...Object.values(p.options ?? {}));
    }
    t.contentText = parts.filter(Boolean).join("\n").trim();
  }
  return out;
}

export interface DocPatch {
  meta?: MetaPatch;
  /** Merge into data (collections merged by id). */
  data?: Record<string, unknown>;
  /** Replace data collections entirely (used by revision restore / import). */
  replaceData?: boolean;
  /** Replace the rich-text body (card / note / draft). */
  body?: Record<string, unknown>;
  /** Legacy: replace a card's body from an old-style block list (converted with blocksToDoc). */
  blocks?: CardBlockWithDoc[];
  /** With `data`: shallow-merge incoming collection items into existing ones instead of replacing each item. */
  mergeItems?: boolean;
  /** Delete collection items by id, e.g. { pins: ["p1"] }. */
  removeItems?: Record<string, string[]>;
  /** Replace single rich-text fragments with TipTap JSON, e.g. { "scene:<id>": doc } (story flows). */
  fragments?: Record<string, Record<string, unknown>>;
  /** Write content translations into `@lang` fields (only the given languages/parts). */
  i18n?: DocI18n;
}

export function applyPatch(ydoc: Y.Doc, kind: string, patch: DocPatch) {
  ydoc.transact(() => {
    if (patch.meta) setMeta(ydoc, patch.meta);
    if (patch.data) setData(ydoc, kind, patch.data, patch.replaceData, patch.mergeItems);
    for (const [key, ids] of Object.entries(patch.removeItems ?? {})) {
      const col = ydoc.getMap("data").get(key);
      if (col instanceof Y.Map) for (const id of ids) col.delete(id);
    }
  });
  if (kind === "card") migrateLegacyCard(ydoc);
  if (patch.body && TEXT_KINDS.has(kind)) replaceFragment(ydoc, "body", patch.body);
  if (patch.blocks && kind === "card") replaceFragment(ydoc, "body", blocksToDoc(patch.blocks));
  for (const [field, json] of Object.entries(patch.fragments ?? {})) replaceFragment(ydoc, field, json);
  if (patch.i18n) setTranslations(ydoc, kind, patch.i18n);
}

/** The old block list of a legacy card Y.Doc (`data.blocks` + `block:<id>` fragments), sorted. */
export function readCardBlocks(ydoc: Y.Doc): CardBlockWithDoc[] {
  const col = ydoc.getMap("data").get("blocks");
  if (!(col instanceof Y.Map)) return [];
  return ([...col.values()] as CardBlock[])
    .sort((a, b) => a.sort - b.sort)
    .map((b) => (b.kind === "text" ? { ...b, doc: TiptapTransformer.fromYdoc(ydoc, blockField(b.id)) ?? null } : b));
}

/** Nothing in it but (at most) empty paragraphs. */
const fragmentEmpty = (frag: Y.XmlFragment) => frag.toArray().every((n) => n instanceof Y.XmlElement && n.nodeName === "paragraph" && n.length === 0);

/**
 * Convert a legacy card Y.Doc (ordered blocks) into the single "body" document, in place: the body and
 * one `body@<lang>` per translated language are written, the old blocks and block fragments are emptied.
 * Returns whether anything was migrated. Idempotent.
 */
export function migrateLegacyCard(ydoc: Y.Doc): boolean {
  const col = ydoc.getMap("data").get("blocks");
  if (!(col instanceof Y.Map) || col.size === 0) return false;
  const blocks = readCardBlocks(ydoc);

  if (fragmentEmpty(ydoc.getXmlFragment("body"))) replaceFragment(ydoc, "body", blocksToDoc(blocks));

  // Per-language parts: translated titles/captions (block.i18n) and text (`block:<id>@<lang>` fragments).
  const translated: Record<string, { blocks: Record<string, { doc?: Record<string, unknown> }> }> = {};
  const ids = new Set(blocks.map((b) => b.id));
  for (const name of [...ydoc.share.keys()]) {
    const { base, lang } = splitLangKey(name);
    if (!lang || !base.startsWith("block:") || !ids.has(base.slice(6))) continue;
    const doc = TiptapTransformer.fromYdoc(ydoc, name) as Record<string, unknown> | null;
    if (doc && hasTiptapContent(doc)) ((translated[lang] ??= { blocks: {} }).blocks[base.slice(6)] = { doc });
  }
  for (const b of blocks) for (const lang of Object.keys(b.i18n ?? {})) translated[lang] ??= { blocks: {} };
  for (const [lang, doc] of Object.entries(blocksToTranslatedDocs(blocks, translated))) {
    if (fragmentEmpty(ydoc.getXmlFragment(`body@${lang}`))) replaceFragment(ydoc, `body@${lang}`, doc);
  }

  ydoc.transact(() => {
    for (const id of [...col.keys()]) col.delete(id);
    for (const name of [...ydoc.share.keys()]) {
      if (!name.startsWith("block:")) continue;
      const frag = ydoc.getXmlFragment(name);
      if (frag.length) frag.delete(0, frag.length);
    }
  });
  return true;
}

/** Derive DB columns from a Y.Doc. */
export function deriveFromYDoc(ydoc: Y.Doc, kind: string) {
  const meta = ydoc.getMap("meta").toJSON() as Record<string, any>;
  let content: Record<string, unknown>;
  let contentText: string;
  if (TEXT_KINDS.has(kind)) {
    content = TiptapTransformer.fromYdoc(ydoc, "body") ?? { type: "doc", content: [] };
    // A legacy card that hasn't been migrated yet (e.g. read on the offline path): convert on the fly.
    if (kind === "card" && !hasTiptapContent(content)) {
      const legacy = readCardBlocks(ydoc);
      if (legacy.length) content = blocksToDoc(legacy);
    }
    contentText = tiptapToText(content);
  } else {
    content = ydoc.getMap("data").toJSON();
    contentText = structuredText(kind, content);
  }
  const i18n = deriveTranslations(ydoc, kind);
  return { meta, content, contentText: contentText.trim(), i18n };
}
