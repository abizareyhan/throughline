import { and, eq, inArray, isNull } from "drizzle-orm";
import { json, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { backlinks } from "~/lib/links.server";
import type { Route } from "./+types/backlinks";

/** Incoming references (grouped by kind) and outgoing links for a document. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const incoming = await backlinks(world.id, params.docId);
  const outgoingRows = await db
    .select({ targetId: schema.links.targetId, kind: schema.links.kind, label: schema.links.label })
    .from(schema.links)
    .where(and(eq(schema.links.worldId, world.id), eq(schema.links.originId, params.docId)));
  const ids = [...new Set(outgoingRows.map((r) => r.targetId))];
  const titles = ids.length
    ? await db
        .select({ id: schema.documents.id, title: schema.documents.title, kind: schema.documents.kind })
        .from(schema.documents)
        .where(and(inArray(schema.documents.id, ids), isNull(schema.documents.archivedAt)))
    : [];
  const byId = new Map(titles.map((t) => [t.id, t]));
  return json({
    incoming: incoming.filter((l) => l.originId !== params.docId),
    outgoing: outgoingRows.filter((r) => byId.has(r.targetId)).map((r) => ({ ...r, title: byId.get(r.targetId)!.title, targetKind: byId.get(r.targetId)!.kind })),
  });
}
