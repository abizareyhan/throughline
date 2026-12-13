import { and, eq, inArray, isNotNull, isNull, sql } from "drizzle-orm";
import type { DocKind } from "~/db/schema";
import { fail, guard, json, readBody, worldApi } from "~/lib/api.server";
import { applyDocPatch } from "~/lib/collab.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { invalidateNameIndex } from "~/lib/links.server";
import { publishDocument } from "~/lib/publish.server";
import { createDocument } from "~/lib/world.server";
import type { Route } from "./+types/docs";

const KINDS = new Set<DocKind>(["card", "map", "canvas", "tree", "timeline", "graph", "dialogue", "chat", "soundscape", "tradeRoutes", "tool", "note", "draft"]);

/** GET ?archived=1 → archived docs (for the Archive panel). */
export async function loader({ request, params }: Route.LoaderArgs) {
  await worldApi(request, params.worldId);
  const url = new URL(request.url);
  if (url.searchParams.get("archived")) {
    const rows = await db
      .select({ id: schema.documents.id, title: schema.documents.title, kind: schema.documents.kind, typeId: schema.documents.typeId, archivedAt: schema.documents.archivedAt })
      .from(schema.documents)
      .where(and(eq(schema.documents.worldId, params.worldId), isNotNull(schema.documents.archivedAt)));
    return json({ docs: rows });
  }
  const id = url.searchParams.get("id");
  if (id) {
    const doc = await db.query.documents.findFirst({
      where: and(eq(schema.documents.id, id), eq(schema.documents.worldId, params.worldId)),
      columns: { yState: false },
    });
    return doc ? json({ doc }) : fail("Not found", 404);
  }
  return fail("Missing query", 400);
}

export async function action({ request, params }: Route.ActionArgs) {
  const { user, world } = await worldApi(request, params.worldId, "editor");
  const body = await readBody(request);
  const worldId = world.id;
  const inWorld = (id: string) => and(eq(schema.documents.id, id), eq(schema.documents.worldId, worldId));

  return guard(async () => {
    // ─── Create / duplicate / reorder ─────────────────────────────────
    if (request.method === "POST") {
      if (body.intent === "create") {
        if (!KINDS.has(body.kind)) return fail("Unknown document kind");
        const id = await createDocument({
          worldId,
          userId: user.id,
          plan: user.plan,
          kind: body.kind,
          title: body.title,
          typeId: body.typeId ?? null,
          folderId: body.folderId ?? null,
          parentId: body.parentId ?? null,
          toolId: body.toolId ?? null,
          content: body.content,
          meta: body.meta,
          aliases: body.aliases,
        });
        if (body.kind === "card") invalidateNameIndex(worldId);
        return json({ id });
      }

      if (body.intent === "duplicate") {
        const src = await db.query.documents.findFirst({ where: inWorld(body.id), columns: { yState: false } });
        if (!src) return fail("Not found", 404);
        const id = await createDocument({
          worldId,
          userId: user.id,
          plan: user.plan,
          kind: src.kind,
          title: `${src.title} (copy)`,
          typeId: src.typeId,
          folderId: src.folderId,
          parentId: src.parentId,
          toolId: src.toolId,
          content: src.content,
          meta: src.meta,
          properties: src.properties,
          aliases: [],
        });
        await db.update(schema.documents).set({ coverUrl: src.coverUrl, coverOrientation: src.coverOrientation, icon: src.icon }).where(eq(schema.documents.id, id));
        return json({ id });
      }

      if (body.intent === "reorder" && Array.isArray(body.ids)) {
        const ids = body.ids as string[];
        if (ids.length) {
          const cases = sql.join(
            ids.map((id, i) => sql`when ${id} then ${i}`),
            sql` `,
          );
          const set: Record<string, unknown> = { sort: sql`case ${schema.documents.id} ${cases} end` };
          if ("folderId" in body) set.folderId = body.folderId ?? null;
          if ("parentId" in body) set.parentId = body.parentId ?? null;
          await db.update(schema.documents).set(set).where(and(eq(schema.documents.worldId, worldId), inArray(schema.documents.id, ids)));
        }
        return json({ ok: true });
      }

      if (body.intent === "restore") {
        await db.update(schema.documents).set({ archivedAt: null }).where(inWorld(body.id));
        invalidateNameIndex(worldId);
        return json({ ok: true });
      }

      return fail("Unknown intent");
    }

    // ─── Update ───────────────────────────────────────────────────────
    if (request.method === "PATCH") {
      const doc = await db.query.documents.findFirst({ where: inWorld(body.id), columns: { id: true, kind: true } });
      if (!doc) return fail("Not found", 404);

      // Column-only fields
      const cols: Record<string, unknown> = {};
      if ("folderId" in body) cols.folderId = body.folderId ?? null;
      if ("parentId" in body) {
        if (body.parentId === body.id) return fail("A document can't be its own parent");
        cols.parentId = body.parentId ?? null;
      }
      if (typeof body.sort === "number") cols.sort = body.sort;
      if ("archived" in body) cols.archivedAt = body.archived ? new Date() : null;
      if (body.meta && typeof body.meta === "object") cols.meta = body.meta;
      if (Object.keys(cols).length) await db.update(schema.documents).set(cols).where(inWorld(body.id));
      if (body.archived) {
        // Children move up a level so nothing is orphaned.
        await db.update(schema.documents).set({ parentId: null }).where(and(eq(schema.documents.worldId, worldId), eq(schema.documents.parentId, body.id)));
        invalidateNameIndex(worldId);
      }

      // Live (Yjs) fields — routed through the collab server so open editors update.
      const meta: Record<string, unknown> = {};
      for (const k of ["title", "typeId", "hidden", "icon", "coverUrl", "coverOrientation", "aliases", "properties"] as const) {
        if (k in body) meta[k] = body[k];
      }
      if (Object.keys(meta).length) await applyDocPatch(body.id, { meta });
      // Auto-publish: archived/hidden pages leave the live wiki immediately.
      if (("archived" in body || "hidden" in body) && world.wiki?.autoPublish) await publishDocument(worldId, body.id);
      return json({ ok: true });
    }

    // ─── Permanent delete (only from the Archive) ─────────────────────
    if (request.method === "DELETE") {
      const ids: string[] = Array.isArray(body.ids) ? body.ids : [body.id];
      await db
        .delete(schema.documents)
        .where(and(eq(schema.documents.worldId, worldId), inArray(schema.documents.id, ids), isNotNull(schema.documents.archivedAt)));
      return json({ ok: true });
    }

    return fail("Unsupported", 405);
  });
}

export { isNull, newId };
