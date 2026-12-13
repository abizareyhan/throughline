import { and, eq } from "drizzle-orm";
import { fail, guard, json, readBody } from "~/lib/api.server";
import { requireUser } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { createWorld, listWorldsForUser } from "~/lib/world.server";
import type { Route } from "./+types/worlds";

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireUser(request);
  return json({ worlds: await listWorldsForUser(user.id) });
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireUser(request);
  const body = await readBody(request);
  return guard(async () => {
    if (request.method === "POST") {
      const id = await createWorld({ userId: user.id, name: String(body.name ?? ""), kit: typeof body.kit === "string" ? body.kit : null, genres: body.genres ?? [] });
      return json({ id });
    }
    if (request.method === "PATCH" && body.worldId) {
      await db
        .update(schema.worldMembers)
        .set({ pinned: !!body.pinned })
        .where(and(eq(schema.worldMembers.worldId, body.worldId), eq(schema.worldMembers.userId, user.id)));
      return json({ ok: true });
    }
    return fail("Unsupported", 405);
  });
}
