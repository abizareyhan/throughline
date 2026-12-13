import { and, asc, eq } from "drizzle-orm";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import type { Route } from "./+types/relationships";

/** World-level relationship types (persisted — an improvement over session-only custom types). */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  return json({
    relationships: await db
      .select()
      .from(schema.relationshipTypes)
      .where(eq(schema.relationshipTypes.worldId, world.id))
      .orderBy(asc(schema.relationshipTypes.name)),
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world } = await worldApi(request, params.worldId, "editor");
  const body = await readBody(request);
  const inWorld = (id: string) => and(eq(schema.relationshipTypes.id, id), eq(schema.relationshipTypes.worldId, world.id));
  if (request.method === "POST") {
    const id = newId();
    await db.insert(schema.relationshipTypes).values({
      id,
      worldId: world.id,
      name: String(body.name || "Related"),
      inverseName: body.inverseName || null,
      icon: body.icon || "link",
      color: body.color || "#94a3b8",
      lineStyle: ["solid", "dashed", "dotted"].includes(body.lineStyle) ? body.lineStyle : "solid",
    });
    return json({ id });
  }
  if (request.method === "PATCH") {
    const set: Record<string, unknown> = {};
    for (const k of ["name", "inverseName", "icon", "color", "lineStyle"] as const) if (k in body) set[k] = body[k];
    if (Object.keys(set).length > 0) {
      await db.update(schema.relationshipTypes).set(set).where(inWorld(body.id));
    }
    return json({ ok: true });
  }
  if (request.method === "DELETE") {
    await db.delete(schema.relationshipTypes).where(inWorld(body.id));
    return json({ ok: true });
  }
  return fail("Unsupported", 405);
}
