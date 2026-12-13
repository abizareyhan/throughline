// Generic document tools: search, list, get, create (non-card kinds), rename/move, archive/restore/delete.
import { and, asc, desc, eq, inArray, isNotNull, isNull, ne, sql } from "drizzle-orm";
import { z } from "zod";
import type { DocKind } from "~/db/schema";
import { db, schema } from "~/lib/db.server";
import { invalidateNameIndex } from "~/lib/links.server";
import { createDocument } from "~/lib/world.server";
import { actorOf, docFor, fail, worldFor } from "../context.server";
import { defineTool } from "../registry.server";
import { loadTypes, serializeDoc } from "../read.server";
import { appUrl, isStr, loadNames, mdToDoc, pageInput, paginate } from "../util.server";
import { freshDoc, patchDoc, setColumns } from "../write.server";

const D = schema.documents;
const worldId = z.string().describe("World id (see list_worlds).");
const docId = z.string().describe("Document id.");
const format = z.enum(["full", "markdown", "tiptap"]).optional().describe("Rich text as Markdown and TipTap JSON (full, default), Markdown only, or TipTap only.");
const LISTABLE = ["card", "map", "canvas", "tree", "timeline", "graph", "dialogue", "chat", "soundscape", "tradeRoutes", "tool", "note"] as const;
const CREATABLE = ["map", "canvas", "tree", "timeline", "graph", "dialogue", "chat", "note"] as const;

async function resolveFolder(worldIdValue: string, ref: string | null | undefined) {
  if (ref === null) return null;
  if (ref === undefined) return undefined;
  const folders = await db.select({ id: schema.folders.id, name: schema.folders.name }).from(schema.folders).where(eq(schema.folders.worldId, worldIdValue));
  return (folders.find((f) => f.id === ref || f.name.toLowerCase() === ref.toLowerCase()) ?? fail(`No folder “${ref}” (list_folders).`)).id;
}

export { resolveFolder };

export const documentTools = [
  defineTool({
    name: "search_documents",
    title: "Search documents",
    kind: "read",
    description: "Full-text search across a world's documents (titles, aliases, card text, map/timeline labels…). Title matches rank first; each hit has a «highlighted» snippet.",
    input: {
      worldId,
      query: z.string().min(1),
      kinds: z.array(z.enum(LISTABLE)).optional().describe("Only these document kinds."),
      ...pageInput,
    },
    output: { results: z.array(z.any()) },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId);
      const q = args.query.trim();
      const like = `%${q.replace(/[%_]/g, "\\$&")}%`;
      const limit = args.limit ?? 30;
      const offset = args.offset ?? 0;
      const rows = await db
        .select({
          id: D.id,
          title: D.title,
          kind: D.kind,
          typeId: D.typeId,
          aliases: D.aliases,
          rank: sql<number>`(
            case when ${D.title} ilike ${q + "%"} then 3 when ${D.title} ilike ${like} then 2
                 when exists (select 1 from unnest(${D.aliases}) a where a ilike ${like}) then 2 else 0 end
          ) + ts_rank(to_tsvector('simple', ${D.title} || ' ' || ${D.contentText}), plainto_tsquery('simple', ${q}))`,
          snippet: sql<string>`ts_headline('simple', ${D.contentText}, plainto_tsquery('simple', ${q}), 'MaxWords=24, MinWords=8, StartSel=«, StopSel=»')`,
        })
        .from(D)
        .where(
          and(
            eq(D.worldId, args.worldId),
            isNull(D.archivedAt),
            ne(D.kind, "draft"),
            ne(D.kind, "storyflow"),
            sql`(${D.meta}->>'storyId') is null`,
            ...(args.kinds?.length ? [inArray(D.kind, args.kinds as DocKind[])] : []),
            sql`(${D.title} ilike ${like} or ${D.contentText} ilike ${like}
                 or exists (select 1 from unnest(${D.aliases}) a where a ilike ${like})
                 or to_tsvector('simple', ${D.title} || ' ' || ${D.contentText}) @@ plainto_tsquery('simple', ${q}))`,
          ),
        )
        .orderBy(sql`6 desc`, asc(D.title))
        .limit(limit + 1)
        .offset(offset);
      const types = await loadTypes(args.worldId);
      return {
        query: q,
        offset,
        nextOffset: rows.length > limit ? offset + limit : null,
        results: rows.slice(0, limit).map((r) => ({ id: r.id, title: r.title, kind: r.kind, type: r.typeId ? types.path(r.typeId).join("/") : null, aliases: r.aliases, snippet: r.snippet, score: Number(r.rank.toFixed(3)) })),
      };
    },
  }),

  defineTool({
    name: "list_documents",
    title: "List documents",
    kind: "read",
    description: "List a world's documents (paginated), filtered by kind, card type (subtypes included by default), folder, parent card, or title text. `archived: true` lists the Archive instead.",
    input: {
      worldId,
      kind: z.enum(LISTABLE).optional(),
      type: z.string().optional().describe("Card type name/path/id (implies kind card)."),
      includeSubtypes: z.boolean().optional(),
      folder: z.string().nullable().optional().describe("Folder id or name; null = documents not in a folder."),
      parent: z.string().optional().describe("Only children of this document (id)."),
      titleContains: z.string().optional(),
      archived: z.boolean().optional(),
      sort: z.enum(["sidebar", "title", "updated"]).optional().describe("sidebar order (default), title A–Z, or most recently updated first."),
      ...pageInput,
    },
    output: { items: z.array(z.any()), total: z.number(), nextOffset: z.number().nullable() },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId);
      const types = await loadTypes(args.worldId);
      const typeIds = args.type ? (() => { const t = types.get(args.type!); return args.includeSubtypes === false ? [t.id] : [t.id, ...types.descendants(t.id)]; })() : null;
      const folderId = await resolveFolder(args.worldId, args.folder);
      const rows = await db
        .select({ id: D.id, title: D.title, kind: D.kind, typeId: D.typeId, folderId: D.folderId, parentId: D.parentId, aliases: D.aliases, hidden: D.hidden, coverUrl: D.coverUrl, updatedAt: D.updatedAt, archivedAt: D.archivedAt, sort: D.sort, meta: D.meta })
        .from(D)
        .where(
          and(
            eq(D.worldId, args.worldId),
            args.archived ? isNotNull(D.archivedAt) : isNull(D.archivedAt),
            ne(D.kind, "draft"),
            ne(D.kind, "storyflow"),
            ...(args.kind || typeIds ? [eq(D.kind, typeIds ? "card" : args.kind!)] : []),
            ...(typeIds ? [inArray(D.typeId, typeIds)] : []),
            ...(folderId === null ? [isNull(D.folderId)] : folderId ? [eq(D.folderId, folderId)] : []),
            ...(args.parent ? [eq(D.parentId, args.parent)] : []),
            ...(args.titleContains ? [sql`${D.title} ilike ${`%${args.titleContains.replace(/[%_]/g, "\\$&")}%`}`] : []),
          ),
        )
        .orderBy(...(args.sort === "updated" ? [desc(D.updatedAt)] : args.sort === "title" ? [asc(D.title)] : [asc(D.sort), asc(D.title)]));
      const items = rows
        .filter((r) => !(r.kind === "note" && (r.meta as Record<string, unknown>)?.storyId))
        .map((r) => ({
          id: r.id,
          title: r.title,
          kind: r.kind,
          type: r.typeId ? types.path(r.typeId).join("/") : null,
          typeId: r.typeId,
          folderId: r.folderId,
          parentId: r.parentId,
          aliases: r.aliases,
          hidden: r.hidden,
          hasCover: !!r.coverUrl,
          updatedAt: r.updatedAt.toISOString(),
          ...(r.archivedAt ? { archivedAt: r.archivedAt.toISOString() } : {}),
        }));
      return paginate(items, args.limit, args.offset);
    },
  }),

  defineTool({
    name: "get_document",
    title: "Get document",
    kind: "read",
    description:
      "Read one document. Cards come back structured: title, aliases, type path, properties (card references resolved to {id,title}), blocks (text as Markdown + TipTap JSON; embeds; media), cover, outgoing links and backlinks. Maps, timelines, trees, canvases, notes and dialogues come back as their structured content with card references resolved.",
    input: { docId, format, includeLinks: z.boolean().optional().describe("Links + backlinks (default true).") },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.docId);
      if (doc.kind === "storyflow") fail("This is an interactive story's flow document — use get_story_flow.");
      const [names, types] = await Promise.all([loadNames(doc.worldId), loadTypes(doc.worldId)]);
      return serializeDoc(ctx, doc, names, types, { format: args.format, links: args.includeLinks });
    },
  }),

  defineTool({
    name: "get_documents",
    title: "Get several documents",
    kind: "read",
    description: "Read up to 25 documents of one world in one call (same shape as get_document; default Markdown only, no links, to stay compact).",
    input: { docIds: z.array(z.string()).min(1).max(25), format, includeLinks: z.boolean().optional() },
    output: { documents: z.array(z.any()) },
    run: async (args, ctx) => {
      const first = await docFor(ctx, args.docIds[0]);
      const [names, types] = await Promise.all([loadNames(first.doc.worldId), loadTypes(first.doc.worldId)]);
      const documents = [];
      const missing: string[] = [];
      for (const id of args.docIds) {
        const doc = await db.query.documents.findFirst({ where: and(eq(D.id, id), eq(D.worldId, first.doc.worldId)), columns: { yState: false } });
        if (!doc || doc.kind === "storyflow") missing.push(id);
        else documents.push(await serializeDoc(ctx, doc, names, types, { format: args.format ?? "markdown", links: args.includeLinks ?? false }));
      }
      return { documents, missing };
    },
  }),

  defineTool({
    name: "create_document",
    title: "Create document",
    kind: "write",
    description:
      "Create a map, canvas, relation tree, timeline, graph view, dialogue or note (cards: create_card). Notes take `markdown` ([[Card Title]] mentions become links). Fill the others with edit_map / edit_timeline / edit_tree / edit_canvas; maps can also be set up in one go with create_map.",
    input: {
      worldId,
      kind: z.enum(CREATABLE),
      title: z.string().optional(),
      folder: z.string().optional().describe("Folder id or name."),
      parent: z.string().optional().describe("Nest under this document (id)."),
      markdown: z.string().optional().describe("Notes only: the body."),
    },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const folderId = await resolveFolder(args.worldId, args.folder);
      if (args.parent) await docFor(ctx, args.parent);
      const id = await createDocument({ ...actorOf(ctx, args.worldId), kind: args.kind, title: args.title, folderId: folderId ?? null, parentId: args.parent ?? null });
      const warnings: string[] = [];
      if (args.kind === "note" && args.markdown) await patchDoc(args.worldId, id, { body: mdToDoc(args.markdown, await loadNames(args.worldId), warnings) });
      const doc = await freshDoc(id);
      return { id, kind: doc.kind, title: doc.title, url: appUrl(ctx, args.worldId, id), warnings };
    },
  }),

  defineTool({
    name: "update_document",
    title: "Update document",
    kind: "write",
    idempotent: true,
    description: "Rename a document of any kind or change its icon, aliases or wiki visibility (hidden = kept off the published wiki). Applied live to open editors.",
    input: {
      docId,
      title: z.string().optional(),
      icon: z.string().nullable().optional().describe("lucide icon name or null."),
      aliases: z.array(z.string()).optional(),
      hidden: z.boolean().optional(),
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.docId, "editor", true);
      const meta: Record<string, unknown> = {};
      if (args.title !== undefined) meta.title = args.title.trim() || doc.title;
      if (args.icon !== undefined) meta.icon = args.icon;
      if (args.aliases !== undefined) meta.aliases = args.aliases.map((a) => a.trim()).filter(Boolean);
      if (args.hidden !== undefined) meta.hidden = args.hidden;
      if (Object.keys(meta).length) await patchDoc(doc.worldId, doc.id, { meta });
      const fresh = await freshDoc(doc.id);
      return { id: fresh.id, title: fresh.title, icon: fresh.icon, aliases: fresh.aliases, hidden: fresh.hidden };
    },
  }),

  defineTool({
    name: "move_document",
    title: "Move document",
    kind: "write",
    idempotent: true,
    description: "Move a document (card, map…) into a folder (null = no folder), nest it under another document (parent null = top level) and/or set its sidebar sort position.",
    input: { docId, folder: z.string().nullable().optional(), parent: z.string().nullable().optional(), sort: z.number().int().optional() },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.docId, "editor", true);
      const folderId = await resolveFolder(doc.worldId, args.folder);
      let parentId: string | null | undefined = undefined;
      if (args.parent !== undefined) parentId = args.parent ? (await docFor(ctx, args.parent)).doc.id : null;
      if (parentId && parentId !== null) {
        const p = await freshDoc(parentId);
        if (p.worldId !== doc.worldId) fail("The parent must be in the same world.");
      }
      await setColumns(doc.worldId, doc.id, { folderId, parentId, sort: args.sort });
      const fresh = await freshDoc(doc.id);
      return { id: fresh.id, folderId: fresh.folderId, parentId: fresh.parentId, sort: fresh.sort };
    },
  }),

  defineTool({
    name: "archive_document",
    title: "Archive document",
    kind: "write",
    idempotent: true,
    description: "Move a document (card, map…) to the Archive. Its children move up a level; it leaves the live wiki when auto-publish is on. Undo with restore_document.",
    input: { docId },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.docId, "editor", true);
      await setColumns(doc.worldId, doc.id, { archived: true });
      return { ok: true, id: doc.id, archived: true };
    },
  }),

  defineTool({
    name: "restore_document",
    title: "Restore document",
    kind: "write",
    idempotent: true,
    description: "Bring an archived document back.",
    input: { docId },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.docId, "editor", true);
      await setColumns(doc.worldId, doc.id, { archived: false });
      invalidateNameIndex(doc.worldId);
      return { ok: true, id: doc.id, archived: false };
    },
  }),

  defineTool({
    name: "delete_document",
    title: "Delete document permanently",
    kind: "destructive",
    description: "Permanently delete an ARCHIVED document (archive it first with archive_document). Cannot be undone.",
    input: { docId },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.docId, "editor", true);
      if (!doc.archivedAt) fail("Only archived documents can be deleted permanently — call archive_document first.");
      await db.delete(D).where(and(eq(D.id, doc.id), eq(D.worldId, doc.worldId), isNotNull(D.archivedAt)));
      invalidateNameIndex(doc.worldId);
      return { ok: true, deleted: doc.id };
    },
  }),
];

export { isStr };
