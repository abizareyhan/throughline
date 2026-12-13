import { and, desc, eq, or } from "drizzle-orm";
import { fail, guard, json, readBody, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { mediaInWorld, saveUpload, storageUsed } from "~/lib/media.server";
import { storage } from "~/lib/storage.server";
import { limitsFor } from "~/lib/plans";
import type { Route } from "./+types/media";

/** Media gallery: world uploads + bundled library. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const rows = await db
    .select()
    .from(schema.media)
    .where(or(eq(schema.media.worldId, world.id), eq(schema.media.bundled, true)))
    .orderBy(desc(schema.media.createdAt));
  const owner = await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } });
  return json({
    media: rows.map((m) => ({ ...m, url: `/media/${m.id}` })),
    usedBytes: await storageUsed(world.id),
    limitMb: limitsFor(owner?.plan).storageMb,
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world, user } = await worldApi(request, params.worldId, "editor");
  return guard(async () => {
    if (request.method === "POST") {
      const form = await request.formData();
      const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
      if (!files.length) return fail("No file uploaded");
      const tags = String(form.get("tags") ?? "")
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
      const saved = [];
      for (const file of files) saved.push(await saveUpload({ worldId: world.id, userId: user.id, file, tags }));
      return json({ files: saved, ...saved[0] });
    }
    const body = await readBody(request);
    const item = await mediaInWorld(world.id, body.id);
    if (!item) return fail("Not found", 404);
    if (request.method === "PATCH") {
      await db
        .update(schema.media)
        .set({ tags: Array.isArray(body.tags) ? body.tags.map(String) : item.tags, filename: body.filename ?? item.filename })
        .where(and(eq(schema.media.id, item.id), eq(schema.media.worldId, world.id)));
      return json({ ok: true });
    }
    if (request.method === "DELETE") {
      await db.delete(schema.media).where(eq(schema.media.id, item.id));
      await storage.delete(item.path);
      return json({ ok: true });
    }
    return fail("Unsupported", 405);
  });
}
