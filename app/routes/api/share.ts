import { and, eq } from "drizzle-orm";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { newToken } from "~/lib/ids";
import { limitsEnforced, limitsFor } from "~/lib/plans";
import type { Route } from "./+types/share";

/** Per-document share links (view for everyone; edit links need a paid plan). */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const docId = new URL(request.url).searchParams.get("docId") ?? "";
  const doc = await db.query.documents.findFirst({ where: and(eq(schema.documents.id, docId), eq(schema.documents.worldId, world.id)), columns: { id: true } });
  if (!doc) return fail("Not found", 404);
  return json({ links: await db.select().from(schema.shareLinks).where(eq(schema.shareLinks.documentId, doc.id)) });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world, user } = await worldApi(request, params.worldId, "editor");
  const body = await readBody(request);
  if (request.method === "POST") {
    const doc = await db.query.documents.findFirst({ where: and(eq(schema.documents.id, body.docId), eq(schema.documents.worldId, world.id)), columns: { id: true } });
    if (!doc) return fail("Not found", 404);
    const permission = body.permission === "edit" ? "edit" : "view";
    if (permission === "edit" && limitsEnforced()) {
      const owner = await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } });
      if (!limitsFor(owner?.plan).privateLinks) return fail("Edit links need a paid plan.", 402);
    }
    const id = newToken();
    await db.insert(schema.shareLinks).values({ id, documentId: doc.id, permission, createdBy: user.id });
    return json({ id, url: `/share/${id}` });
  }
  if (request.method === "DELETE") {
    const link = await db.query.shareLinks.findFirst({ where: eq(schema.shareLinks.id, body.id) });
    if (!link) return fail("Not found", 404);
    const doc = await db.query.documents.findFirst({ where: and(eq(schema.documents.id, link.documentId), eq(schema.documents.worldId, world.id)), columns: { id: true } });
    if (!doc) return fail("Not found", 404);
    await db.delete(schema.shareLinks).where(eq(schema.shareLinks.id, body.id));
    return json({ ok: true });
  }
  return fail("Unsupported", 405);
}
