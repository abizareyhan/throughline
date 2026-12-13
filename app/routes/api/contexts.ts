import { and, eq, sql } from "drizzle-orm";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { cleanContextName, ensureContext, forgetContext, listContexts, mergeContext } from "~/lib/contexts.server";
import { db, schema } from "~/lib/db.server";
import type { Route } from "./+types/contexts";

/** World-level property contexts (World settings → Contexts; created on the fly from cards). */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const contexts = await listContexts(world.id);
  // ?usage=1 → how many (non-archived) cards list each context
  if (new URL(request.url).searchParams.get("usage")) {
    const D = schema.documents;
    const res = await db.execute<{ id: string; n: number }>(
      sql`select c.id, count(*)::int as n from ${D}, jsonb_array_elements_text(coalesce(${D.meta}->'contexts', '[]'::jsonb)) as c(id)
          where ${D.worldId} = ${world.id} and ${D.kind} = 'card' and ${D.archivedAt} is null and jsonb_typeof(coalesce(${D.meta}->'contexts', '[]'::jsonb)) = 'array'
          group by c.id`,
    );
    const list = Array.isArray(res) ? res : res.rows;
    const usage = Object.fromEntries(list.map((r) => [r.id, Number(r.n)]));
    return json({ contexts, usage });
  }
  return json({ contexts });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world } = await worldApi(request, params.worldId, "editor");
  const body = await readBody(request);
  const inWorld = (id: unknown) => and(eq(schema.contexts.id, String(id)), eq(schema.contexts.worldId, world.id));

  if (request.method === "POST") {
    // Create by name — an existing context with the same name (any case) is returned instead.
    const name = cleanContextName(body.name);
    if (!name) return fail("A context needs a name");
    const { context, created } = await ensureContext(world.id, name);
    if (created && typeof body.color === "string" && /^#[0-9a-f]{3,8}$/i.test(body.color)) {
      await db.update(schema.contexts).set({ color: body.color }).where(inWorld(context.id));
      context.color = body.color;
    }
    return json({ context, created });
  }

  if (request.method === "PATCH") {
    // Reorder: { order: [id, id, …] } → sort 0, 1, 2…
    if (Array.isArray(body.order)) {
      await db.transaction(async (tx) => {
        for (const [i, id] of (body.order as unknown[]).entries()) await tx.update(schema.contexts).set({ sort: i }).where(inWorld(id));
      });
      return json({ ok: true });
    }
    // Merge: { id, into } → cards and values move to `into`, `id` is deleted.
    if (typeof body.into === "string") {
      const [from, into] = await Promise.all([db.query.contexts.findFirst({ where: inWorld(body.id) }), db.query.contexts.findFirst({ where: inWorld(body.into) })]);
      if (!from || !into || from.id === into.id) return fail("Context not found", 404);
      await mergeContext(world.id, from.id, into.id);
      return json({ ok: true });
    }
    const current = await db.query.contexts.findFirst({ where: inWorld(body.id) });
    if (!current) return fail("Context not found", 404);
    const set: { name?: string; color?: string } = {};
    if ("name" in body) {
      const name = cleanContextName(body.name);
      if (!name) return fail("A context needs a name");
      const all = await listContexts(world.id);
      if (all.some((c) => c.id !== current.id && c.name.toLowerCase() === name.toLowerCase())) return fail("Another context already has that name — merge them instead");
      set.name = name;
    }
    if (typeof body.color === "string" && /^#[0-9a-f]{3,8}$/i.test(body.color)) set.color = body.color;
    if (Object.keys(set).length) await db.update(schema.contexts).set(set).where(inWorld(current.id));
    return json({ ok: true });
  }

  if (request.method === "DELETE") {
    await forgetContext(world.id, String(body.id));
    return json({ ok: true });
  }
  return fail("Unsupported", 405);
}
