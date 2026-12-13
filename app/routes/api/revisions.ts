import { and, desc, eq } from "drizzle-orm";
import { cardBodyFromContent } from "~/collab/cardDoc";
import { TEXT_KINDS } from "~/collab/kinds";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { applyDocPatch } from "~/lib/collab.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import type { Route } from "./+types/revisions";

async function ownDoc(worldId: string, docId: string) {
  return db.query.documents.findFirst({
    where: and(eq(schema.documents.id, docId), eq(schema.documents.worldId, worldId)),
    columns: { id: true, kind: true, title: true, content: true, contentText: true },
  });
}

/** Version history (Throughline extra): list, view, manual snapshot, restore. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  if (!(await ownDoc(world.id, params.docId))) return fail("Not found", 404);
  const revId = new URL(request.url).searchParams.get("id");
  if (revId) {
    const rev = await db.query.revisions.findFirst({
      where: and(eq(schema.revisions.id, revId), eq(schema.revisions.documentId, params.docId)),
      columns: { yState: false },
    });
    return rev ? json({ revision: rev }) : fail("Not found", 404);
  }
  const rows = await db
    .select({
      id: schema.revisions.id,
      title: schema.revisions.title,
      label: schema.revisions.label,
      createdAt: schema.revisions.createdAt,
      author: schema.users.username,
      preview: schema.revisions.contentText,
    })
    .from(schema.revisions)
    .leftJoin(schema.users, eq(schema.users.id, schema.revisions.createdBy))
    .where(eq(schema.revisions.documentId, params.docId))
    .orderBy(desc(schema.revisions.createdAt))
    .limit(100);
  return json({ revisions: rows.map((r) => ({ ...r, preview: r.preview.slice(0, 200) })) });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world, user } = await worldApi(request, params.worldId, "editor");
  const doc = await ownDoc(world.id, params.docId);
  if (!doc) return fail("Not found", 404);
  const body = await readBody(request);

  if (body.intent === "snapshot") {
    const id = newId();
    await db.insert(schema.revisions).values({
      id,
      documentId: doc.id,
      title: doc.title,
      content: doc.content,
      contentText: doc.contentText,
      label: String(body.label || "Saved version").slice(0, 80),
      createdBy: user.id,
    });
    return json({ id });
  }

  if (body.intent === "restore") {
    const rev = await db.query.revisions.findFirst({ where: and(eq(schema.revisions.id, body.revisionId), eq(schema.revisions.documentId, doc.id)) });
    if (!rev) return fail("Revision not found", 404);
    // Keep the current state as a revision first so restoring is itself undoable.
    await db.insert(schema.revisions).values({
      id: newId(),
      documentId: doc.id,
      title: doc.title,
      content: doc.content,
      contentText: doc.contentText,
      label: "Before restore",
      createdBy: user.id,
    });
    // Older card revisions hold a block list; cardBodyFromContent converts them.
    if (doc.kind === "card") await applyDocPatch(doc.id, { meta: { title: rev.title }, body: cardBodyFromContent(rev.content) });
    else if (TEXT_KINDS.has(doc.kind)) await applyDocPatch(doc.id, { meta: { title: rev.title }, body: rev.content });
    else await applyDocPatch(doc.id, { meta: { title: rev.title }, data: rev.content, replaceData: true });
    return json({ ok: true });
  }
  return fail("Unknown intent");
}
