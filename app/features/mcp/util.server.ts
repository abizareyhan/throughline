// Shared helpers for MCP tools: name/mention resolution, Markdown ⇄ TipTap, pagination, URLs.
import { and, eq, isNull, notInArray } from "drizzle-orm";
import { z } from "zod";
import { markdownToSections, markdownToTiptap, tiptapToMarkdown } from "~/features/world-settings/markdown";
import { db, schema } from "~/lib/db.server";
import { walkTiptap } from "~/lib/derive";
import { fail, type McpContext } from "./context.server";

export type Json = Record<string, any>;
const D = schema.documents;

export interface NameRow {
  id: string;
  title: string;
  aliases: string[];
  kind: string;
  typeId: string | null;
  folderId: string | null;
}

const clean = (ref: string) =>
  ref
    .trim()
    .replace(/^\[\[|\]\]$/g, "")
    .split("|")[0]
    .trim();

/** Every live document of a world by id and by title/alias — resolves `[[Title]]`, `[[id]]` and card references. */
export class Names {
  readonly byId = new Map<string, NameRow>();
  constructor(rows: NameRow[]) {
    for (const r of rows) this.byId.set(r.id, r);
  }
  add(row: NameRow) {
    this.byId.set(row.id, row);
  }
  /** By id, then by exact title / alias (case-insensitive); cards win over other kinds. */
  find(ref: string | null | undefined, kinds?: readonly string[]): NameRow | null {
    if (!ref || typeof ref !== "string") return null;
    const raw = clean(ref);
    const ok = (r: NameRow) => !kinds || kinds.includes(r.kind);
    const hit = this.byId.get(raw);
    if (hit && ok(hit)) return hit;
    const key = raw.toLowerCase();
    let best: NameRow | null = null;
    for (const r of this.byId.values()) {
      if (!ok(r)) continue;
      if (r.title.trim().toLowerCase() === key || r.aliases.some((a) => a.trim().toLowerCase() === key)) {
        if (r.kind === "card") return r;
        best ??= r;
      }
    }
    return best;
  }
  get(ref: string, kinds?: readonly string[], what?: string): NameRow {
    const r = this.find(ref, kinds);
    if (!r) fail(`No ${what ?? (kinds?.length === 1 ? kinds[0] : "document")} matches “${ref}”. Use an id or an exact title/alias (search_documents helps).`);
    return r;
  }
  title(id: string | null | undefined) {
    return id ? (this.byId.get(id)?.title ?? null) : null;
  }
  ref(id: string | null | undefined) {
    if (!id) return null;
    const r = this.byId.get(id);
    return { id, title: r?.title ?? null, kind: r?.kind ?? null };
  }
}

export async function loadNames(worldId: string) {
  const rows = await db
    .select({ id: D.id, title: D.title, aliases: D.aliases, kind: D.kind, typeId: D.typeId, folderId: D.folderId })
    .from(D)
    .where(and(eq(D.worldId, worldId), isNull(D.archivedAt), notInArray(D.kind, ["draft", "storyflow"])));
  return new Names(rows);
}

// ─── Markdown ⇄ TipTap (mentions: [[Card Title]], [[Title|label]], [[id]]) ──

function resolver(names: Names, warnings: string[]) {
  return (name: string) => {
    const r = names.find(name);
    if (!r) warnings.push(`[[${name}]] matched no document — kept as plain text.`);
    return r?.id ?? null;
  };
}

/** `[[id]]` produces a mention labelled with the id — relabel it with the document title. */
function fixMentions(doc: Json, names: Names) {
  walkTiptap(doc, (n) => {
    if (n.type === "mention" && n.attrs?.id && (!n.attrs.label || n.attrs.label === n.attrs.id)) n.attrs.label = names.title(n.attrs.id) ?? n.attrs.label;
  });
  return doc;
}

export function mdToDoc(md: string | null | undefined, names: Names, warnings: string[]): Json {
  return fixMentions(markdownToTiptap(md ?? "", resolver(names, warnings)), names);
}

/** Markdown → titled sections (every `#`/`##` heading starts a new card block). */
export function mdToSections(md: string, names: Names, warnings: string[], fallbackTitle = "Overview") {
  return markdownToSections(md ?? "", resolver(names, warnings), fallbackTitle).map((s) => ({ title: s.title, doc: s.doc ? fixMentions(s.doc, names) : null }));
}

export function docToMd(doc: Json | null | undefined, names: Names): string {
  return tiptapToMarkdown(doc, {
    linkFor: (id, label) => {
      const t = names.title(id);
      if (!t) return label ? `[[${label}]]` : `[[${id}]]`;
      return !label || label === t ? `[[${t}]]` : `[[${t}|${label}]]`;
    },
  });
}

export const EMPTY_DOC = { type: "doc", content: [{ type: "paragraph" }] };

export function appendDocs(a: Json | null | undefined, b: Json): Json {
  const head = (a?.content ?? []).filter((n: Json) => !(n.type === "paragraph" && !n.content?.length));
  return { type: "doc", content: [...head, ...(b.content ?? [])] };
}

// ─── Pagination & URLs ──────────────────────────────────────────────────────

export const pageInput = {
  limit: z.number().int().min(1).max(500).optional().describe("Max items to return (default 100)."),
  offset: z.number().int().min(0).optional().describe("Items to skip — pass nextOffset from the previous page."),
};

export function paginate<T>(items: T[], limit = 100, offset = 0) {
  const slice = items.slice(offset, offset + limit);
  const next = offset + slice.length;
  return { total: items.length, offset, limit, nextOffset: next < items.length ? next : null, items: slice };
}

export const absUrl = (ctx: McpContext, url: string | null | undefined) =>
  url && url.startsWith("/") ? `${ctx.baseUrl.replace(/\/$/, "")}${url}` : (url ?? null);

export const appUrl = (ctx: McpContext, worldId: string, docId?: string) =>
  `${ctx.baseUrl.replace(/\/$/, "")}/worlds/${worldId}${docId ? `/editor/${docId}` : ""}`;

export const isStr = (v: unknown): v is string => typeof v === "string" && v.length > 0;

/** Sort key between two neighbours (fractional ordering). */
export function between(prev: number | undefined, next: number | undefined) {
  if (prev === undefined && next === undefined) return 1;
  if (prev === undefined) return next! - 1;
  if (next === undefined) return prev + 1;
  return (prev + next) / 2;
}
