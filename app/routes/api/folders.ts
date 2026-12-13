import { and, eq } from "drizzle-orm";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import type { Route } from "./+types/folders";

export async function action({ request, params }: Route.ActionArgs) {
  const { world } = await worldApi(request, params.worldId, "editor");
  const body = await readBody(request);
  const inWorld = (id: string) => and(eq(schema.folders.id, id), eq(schema.folders.worldId, world.id));

  if (request.method === "POST") {
    const id = newId();
    await db.insert(schema.folders).values({
      id,
      worldId: world.id,
      name: String(body.name || "New folder"),
      parentId: body.parentId ?? null,
      color: body.color ?? null,
      defaultTypeId: body.defaultTypeId ?? null,
    });
    return json({ id });
  }
  if (request.method === "PATCH") {
    const set: Record<string, unknown> = {};
    if (typeof body.name === "string") set.name = body.name.trim() || "Folder";
    if ("parentId" in body) set.parentId = body.parentId === body.id ? null : (body.parentId ?? null);
    if (typeof body.sort === "number") set.sort = body.sort;
    if ("color" in body) set.color = body.color ?? null;
    if ("defaultTypeId" in body) set.defaultTypeId = body.defaultTypeId ?? null;
    if (Object.keys(set).length > 0) {
      await db.update(schema.folders).set(set).where(inWorld(body.id));
    }
    return json({ ok: true });
  }
  if (request.method === "DELETE") {
    const folder = await db.query.folders.findFirst({ where: inWorld(body.id) });
    if (!folder) return fail("Not found", 404);
    // Contents move to the folder's parent.
    await db.update(schema.documents).set({ folderId: folder.parentId }).where(and(eq(schema.documents.worldId, world.id), eq(schema.documents.folderId, folder.id)));
    await db.update(schema.folders).set({ parentId: folder.parentId }).where(and(eq(schema.folders.worldId, world.id), eq(schema.folders.parentId, folder.id)));
    await db.delete(schema.folders).where(inWorld(body.id));
    return json({ ok: true });
  }
  return fail("Unsupported", 405);
}
