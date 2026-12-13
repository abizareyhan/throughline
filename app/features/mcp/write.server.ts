// Write side of the MCP server. Every document change goes through applyDocPatch (collab server's
// /internal/apply, or the offline Y-state path) so open editors update live; the collab server then
// derives content/links on store. Auto-publish is re-applied here so the offline path behaves the same.
import { blocksToDoc } from "~/collab/cardDoc";
import { and, eq } from "drizzle-orm";
import type { CardBlock, CardBlockWithDoc } from "~/collab/kinds";
import type { DocPatch } from "~/collab/ydoc.server";
import { applyDocPatch } from "~/lib/collab.server";
import { db, schema } from "~/lib/db.server";
import { dateToToken, parseAtParam } from "~/lib/epochs";
import { newId } from "~/lib/ids";
import { invalidateNameIndex } from "~/lib/links.server";
import { publishDocument } from "~/lib/publish.server";
import { contextOf, withContext } from "~/lib/contexts";
import type { ContextValue, PropertyEntry, PropertyKind, PropertyValue } from "~/lib/types";
import { fail } from "./context.server";
import { sortedBlocks } from "./read.server";
import { EMPTY_DOC, appendDocs, between, mdToDoc, type Json, type Names } from "./util.server";

const D = schema.documents;

export async function patchDoc(worldId: string, docId: string, patch: DocPatch) {
  // Wait generously for the live collab server: falling back to the offline path while it is merely slow
  // (not down) would let its next store overwrite this change.
  await applyDocPatch(docId, patch, { timeoutMs: 15_000 });
  if (patch.meta && ("title" in patch.meta || "aliases" in patch.meta)) invalidateNameIndex(worldId);
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, worldId), columns: { wiki: true } });
  if (world?.wiki?.autoPublish) await publishDocument(worldId, docId);
}

export async function freshDoc(docId: string) {
  const doc = await db.query.documents.findFirst({ where: eq(D.id, docId), columns: { yState: false } });
  if (!doc) fail(`Document ${docId} disappeared.`);
  return doc;
}

/** Column-only fields (not part of the Yjs doc): folder, parent, sort, archived. Mirrors PATCH /api/worlds/:id/docs. */
export async function setColumns(worldId: string, docId: string, cols: { folderId?: string | null; parentId?: string | null; sort?: number; archived?: boolean }) {
  const set: Record<string, unknown> = {};
  if (cols.folderId !== undefined) set.folderId = cols.folderId;
  if (cols.parentId !== undefined) {
    if (cols.parentId === docId) fail("A document can't be its own parent.");
    set.parentId = cols.parentId;
  }
  if (cols.sort !== undefined) set.sort = cols.sort;
  if (cols.archived !== undefined) set.archivedAt = cols.archived ? new Date() : null;
  if (!Object.keys(set).length) return;
  await db.update(D).set(set).where(and(eq(D.id, docId), eq(D.worldId, worldId)));
  if (cols.archived) await db.update(D).set({ parentId: null }).where(and(eq(D.worldId, worldId), eq(D.parentId, docId)));
  if (cols.archived !== undefined) {
    invalidateNameIndex(worldId);
    const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, worldId), columns: { wiki: true } });
    if (world?.wiki?.autoPublish) await publishDocument(worldId, docId);
  }
}

// ─── Properties (by name) ───────────────────────────────────────────────────

export interface PropInput {
  name: string;
  value?: unknown;
  kind?: PropertyKind;
  options?: string[];
}

const emptyValue = (kind: PropertyKind): PropertyValue => (kind === "cards" || kind === "tags" ? [] : null);
const inferKind = (v: unknown): PropertyKind => (typeof v === "number" ? "number" : typeof v === "boolean" ? "boolean" : Array.isArray(v) ? "tags" : "text");
const listOf = (v: unknown) => (Array.isArray(v) ? v.map(String) : String(v).split(/\s*,\s*/)).map((s) => s.trim()).filter(Boolean);

function coerce(p: PropertyEntry, raw: unknown, names: Names, warnings: string[]): PropertyValue | undefined {
  if (raw === null || raw === undefined || raw === "") return emptyValue(p.kind);
  switch (p.kind) {
    case "number": {
      const n = Number(raw);
      if (!Number.isFinite(n)) return void warnings.push(`Property “${p.name}” is a number; “${raw}” was ignored.`);
      return n;
    }
    case "boolean":
      return typeof raw === "boolean" ? raw : /^(true|yes|y|1|on)$/i.test(String(raw));
    case "tags":
      return listOf(raw);
    case "card": {
      const ref = String(Array.isArray(raw) ? raw[0] : raw);
      const r = names.find(ref, ["card"]);
      if (!r) return void warnings.push(`Property “${p.name}”: no card matches “${ref}” (left unchanged).`);
      return r.id;
    }
    case "cards": {
      const ids: string[] = [];
      for (const ref of listOf(raw)) {
        const r = names.find(ref, ["card"]);
        if (r) ids.push(r.id);
        else warnings.push(`Property “${p.name}”: no card matches “${ref}” (skipped).`);
      }
      return [...new Set(ids)];
    }
    case "select": {
      const s = String(Array.isArray(raw) ? raw[0] : raw).trim();
      if (p.options?.length && !p.options.includes(s)) {
        const m = p.options.find((o) => o.toLowerCase() === s.toLowerCase());
        if (m) return m;
        warnings.push(`Property “${p.name}”: “${s}” is not one of [${p.options.join(", ")}] — stored anyway.`);
      }
      return s;
    }
    default:
      return Array.isArray(raw) ? raw.map(String).join(", ") : String(raw);
  }
}

export interface TemporalPropInput {
  name: string;
  /** Period id or name, or specific date token (@YYYY-MM-DD) or date string (YYYY-MM-DD). */
  period: string;
  value?: unknown;
  /** Drop the value set for this period (it inherits the one before again). */
  clear?: boolean;
}

/** A period (id or name) → its id; a date (@YYYY-MM-DD, YYYY-MM or YYYY) → its date token; else null. */
export function periodRef(ref: string, periods: Array<{ id: string; name: string }>): string | null {
  const key = ref.trim().toLowerCase();
  const period = periods.find((x) => x.id === ref || x.name.toLowerCase() === key);
  if (period) return period.id;
  const raw = ref.trim();
  const parsed = parseAtParam(raw.startsWith("@") ? raw.slice(1) : raw);
  return parsed ? dateToToken(parsed) : null;
}

/** Temporal worlds: set or clear the value a property has from a period on (inherited forward). */
export function applyTemporalProperties(existing: PropertyEntry[], updates: TemporalPropInput[], periods: Array<{ id: string; name: string }>, names: Names, warnings: string[]): PropertyEntry[] {
  const props = existing.map((p) => ({ ...p }));
  for (const u of updates) {
    const p = props.find((x) => x.id === u.name || x.name.trim().toLowerCase() === u.name.trim().toLowerCase());
    if (!p) {
      warnings.push(`No property “${u.name}” — add it with \`properties\` first.`);
      continue;
    }
    const sinceId = periodRef(u.period, periods);
    if (!sinceId) {
      warnings.push(`No period or valid date “${u.period}” (list_epochs or YYYY-MM-DD).`);
      continue;
    }

    const rest = (p.temporal ?? []).filter((o) => o.sinceEpochId !== sinceId);
    let next = rest;
    if (!u.clear) {
      const v = coerce(p, u.value, names, warnings);
      if (v === undefined) continue;
      next = [...rest, { sinceEpochId: sinceId, value: v }];
    }
    if (next.length) p.temporal = next;
    else delete p.temporal;
  }
  return props;
}

export interface ContextPropInput {
  name: string;
  /** Context name or id (unknown names are created by the caller). */
  context: string;
  /** Period id or name, or a date — omit to set the context's baseline. */
  period?: string;
  value?: unknown;
  /** With a period: drop that period's value in this context. Without: drop all of this property's values in the context. */
  clear?: boolean;
}

/**
 * Values per context (app/lib/contexts.ts): a context's baseline, or its value from a period on. `contextIds`
 * maps each update's `context` to a resolved id (the caller creates missing contexts).
 */
export function applyContextProperties(
  existing: PropertyEntry[],
  updates: ContextPropInput[],
  contextIds: Map<string, string>,
  periods: Array<{ id: string; name: string }>,
  names: Names,
  warnings: string[],
): PropertyEntry[] {
  let props = existing.map((p) => ({ ...p }));
  for (const u of updates) {
    const i = props.findIndex((x) => x.id === u.name || x.name.trim().toLowerCase() === u.name.trim().toLowerCase());
    if (i < 0) {
      warnings.push(`No property “${u.name}” — add it with \`properties\` first.`);
      continue;
    }
    const ctxId = contextIds.get(u.context);
    if (!ctxId) continue;
    const p = props[i];
    const cur = contextOf(p, ctxId) ?? { contextId: ctxId };
    let next: ContextValue | null = cur;
    if (u.period === undefined) {
      if (u.clear) next = null;
      else {
        const v = coerce(p, u.value, names, warnings);
        if (v === undefined) continue;
        next = { ...cur, value: v };
      }
    } else {
      const sinceId = periodRef(u.period, periods);
      if (!sinceId) {
        warnings.push(`No period or valid date “${u.period}” (list_epochs or YYYY-MM-DD).`);
        continue;
      }
      const rest = (cur.temporal ?? []).filter((o) => o.sinceEpochId !== sinceId);
      if (u.clear) next = { ...cur, temporal: rest };
      else {
        const v = coerce(p, u.value, names, warnings);
        if (v === undefined) continue;
        next = { ...cur, temporal: [...rest, { sinceEpochId: sinceId, value: v }] };
      }
    }
    props = props.map((x, j) => (j === i ? withContext(x, ctxId, next) : x));
  }
  return props;
}

/** Set / add / remove card properties by name. Card references accept titles, aliases or ids. */
export function applyProperties(existing: PropertyEntry[], updates: PropInput[], remove: string[], names: Names, warnings: string[]): PropertyEntry[] {
  const props = existing.map((p) => ({ ...p }));
  const byName = (ref: string) => props.findIndex((p) => p.id === ref || p.name.trim().toLowerCase() === ref.trim().toLowerCase());
  for (const r of remove) {
    const i = byName(r);
    if (i < 0) warnings.push(`No property “${r}” to remove.`);
    else if (props[i].fromType) {
      props[i].value = emptyValue(props[i].kind);
      warnings.push(`“${props[i].name}” is defined by the card's type, so its value was cleared instead (remove it from the type with update_type).`);
    } else props.splice(i, 1);
  }
  for (const u of updates) {
    let i = byName(u.name);
    if (i < 0) {
      const kind = u.kind ?? inferKind(u.value);
      props.push({ id: newId(), name: u.name.trim(), kind, value: emptyValue(kind), fromType: false, ...(u.options?.length ? { options: u.options } : {}) });
      i = props.length - 1;
    } else if (u.options?.length) props[i].options = u.options;
    const v = coerce(props[i], u.value, names, warnings);
    if (v !== undefined) props[i].value = v;
  }
  return props;
}

// ─── Card blocks ────────────────────────────────────────────────────────────

export const EMBED_KINDS = ["map", "canvas", "timeline", "tree", "note"] as const;

export type Position = "start" | "end" | { after: string } | { before: string };

export type BlockOp =
  | { op: "add"; kind?: "text" | "media" | "embed"; title?: string; markdown?: string; docId?: string; src?: string; caption?: string; position?: Position; hidden?: boolean; hideTitle?: boolean }
  | { op: "update"; block: string; title?: string; markdown?: string; appendMarkdown?: string; hidden?: boolean; hideTitle?: boolean; src?: string; caption?: string }
  | { op: "remove"; block: string }
  | { op: "move"; block: string; position: Position };

const MIME: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", pdf: "application/pdf" };

export async function mimeOf(src: string) {
  const m = /\/media\/([a-z0-9]+)/.exec(src);
  if (m) {
    const row = await db.query.media.findFirst({ where: eq(schema.media.id, m[1]), columns: { mime: true } });
    if (row) return row.mime;
  }
  const ext = /\.([a-z0-9]+)(?:[?#].*)?$/i.exec(src)?.[1]?.toLowerCase();
  return (ext && MIME[ext]) || "image/png";
}

/**
 * Apply block operations to a card's section list (its body seen as blocks, see sortedBlocks) and turn the
 * result into ONE collab patch that rewrites the body document.
 */
export async function blockOpsPatch(doc: { id: string; worldId: string; content: Record<string, unknown> }, ops: BlockOp[], names: Names, warnings: string[]) {
  const blocks: CardBlockWithDoc[] = sortedBlocks(doc).map((b) => ({ ...b }));
  const results: Array<{ op: string; blockId: string; title: string }> = [];

  const find = (ref: string) => {
    const b = blocks.find((x) => x.id === ref) ?? blocks.find((x) => x.title.trim().toLowerCase() === ref.trim().toLowerCase());
    if (!b) fail(`No block “${ref}” in this card. Blocks: ${blocks.map((x) => `${x.title || "(untitled)"} [${x.id}]`).join(", ") || "(none)"}.`);
    return b;
  };
  const sortAt = (pos: Position | undefined, self?: string) => {
    const others = blocks.filter((b) => b.id !== self);
    if (!pos || pos === "end") return between(others.at(-1)?.sort, undefined);
    if (pos === "start") return between(undefined, others[0]?.sort);
    const anchor = find("after" in pos ? pos.after : pos.before);
    const i = others.findIndex((b) => b.id === anchor.id);
    return "after" in pos ? between(others[i]?.sort, others[i + 1]?.sort) : between(others[i - 1]?.sort, others[i]?.sort);
  };
  const resort = () => blocks.sort((a, b) => a.sort - b.sort);

  for (const op of ops) {
    if (op.op === "add") {
      const id = newId();
      const kind = op.kind ?? (op.docId ? "embed" : op.src ? "media" : "text");
      const block: CardBlockWithDoc = { id, kind: "text", title: op.title ?? "", sort: sortAt(op.position) };
      if (op.hidden) block.hidden = true;
      if (op.hideTitle) block.hideTitle = true;
      if (kind === "embed") {
        const target = names.get(op.docId ?? "", EMBED_KINDS, "map/canvas/timeline/tree/note");
        block.kind = target.kind as CardBlock["kind"];
        block.docId = target.id;
        block.title = op.title ?? target.title;
      } else if (kind === "media") {
        if (!op.src) fail("A media block needs `src` (an uploaded /media/<id> URL or an https image URL; import_media_from_url stores remote files).");
        block.kind = "media";
        block.data = { src: op.src, mime: await mimeOf(op.src), caption: op.caption ?? "" };
      } else {
        block.title = op.title ?? "Notes";
        block.doc = op.markdown ? mdToDoc(op.markdown, names, warnings) : EMPTY_DOC;
      }
      blocks.push(block);
      resort();
      results.push({ op: "add", blockId: id, title: block.title });
    } else if (op.op === "update") {
      const b = find(op.block);
      const set: Partial<CardBlock> = {};
      if (op.title !== undefined) set.title = op.title;
      if (op.hidden !== undefined) set.hidden = op.hidden;
      if (op.hideTitle !== undefined) set.hideTitle = op.hideTitle;
      if (b.kind === "media" && (op.src !== undefined || op.caption !== undefined)) {
        const data = { ...(b.data ?? {}) } as Json;
        if (op.src !== undefined) Object.assign(data, { src: op.src, mime: await mimeOf(op.src) });
        if (op.caption !== undefined) data.caption = op.caption;
        set.data = data;
      }
      if (op.markdown !== undefined || op.appendMarkdown !== undefined) {
        if (b.kind !== "text") fail(`Block “${b.title}” is a ${b.kind} block; only text blocks take Markdown.`);
        const base = op.markdown !== undefined ? mdToDoc(op.markdown, names, warnings) : (b.doc as Json | null);
        b.doc = (op.appendMarkdown ? appendDocs(base, mdToDoc(op.appendMarkdown, names, warnings)) : base) ?? EMPTY_DOC;
      }
      Object.assign(b, set);
      results.push({ op: "update", blockId: b.id, title: b.title });
    } else if (op.op === "remove") {
      const b = find(op.block);
      blocks.splice(blocks.indexOf(b), 1);
      results.push({ op: "remove", blockId: b.id, title: b.title });
    } else if (op.op === "move") {
      const b = find(op.block);
      b.sort = sortAt(op.position, b.id);
      resort();
      results.push({ op: "move", blockId: b.id, title: b.title });
    }
  }
  const patch: DocPatch = { body: blocksToDoc(blocks) };
  return { patch, results };
}

/** Put Markdown sections into a card: fill empty template blocks with the same title, append the rest. */
export function sectionsIntoBlocks(existing: CardBlockWithDoc[], sections: Array<{ title: string; doc: Json | null }>) {
  const blocks = existing.map((b) => ({ ...b }));
  const filled = new Set<string>();
  const isEmpty = (d: Json | null | undefined) => !d || !(d.content ?? []).some((n: Json) => n.content?.length || !["paragraph"].includes(n.type));
  for (const s of sections) {
    const hit = blocks.find((b) => b.kind === "text" && !filled.has(b.id) && b.title.trim().toLowerCase() === s.title.trim().toLowerCase() && isEmpty(b.doc as Json));
    if (hit) {
      hit.doc = s.doc;
      filled.add(hit.id);
    } else {
      const id = newId();
      blocks.push({ id, kind: "text", title: s.title, sort: (blocks.at(-1)?.sort ?? 0) + 1, doc: s.doc });
      filled.add(id);
    }
  }
  return blocks;
}
