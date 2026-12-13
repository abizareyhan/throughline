import { sql } from "drizzle-orm";
import { json, readBody, worldApi } from "~/lib/api.server";
import { db } from "~/lib/db.server";
import { touchRecent } from "~/lib/world.server";
import type { Route } from "./+types/workspace";

/** Per-user workspace state: open tabs, sidebar width/collapse, graph settings, recents. */
export async function action({ request, params }: Route.ActionArgs) {
  const { user, world } = await worldApi(request, params.worldId);
  const body = await readBody(request);
  if (body.recent) {
    await touchRecent(user.id, world.id, String(body.recent));
    return json({ ok: true });
  }
  if (body.state && typeof body.state === "object") {
    const patch = JSON.stringify(body.state);
    await db.execute(sql`
      insert into workspace_state (user_id, world_id, state)
      values (${user.id}, ${world.id}, ${patch}::jsonb)
      on conflict (user_id, world_id) do update set
        state = coalesce(workspace_state.state, '{}'::jsonb) || ${patch}::jsonb,
        updated_at = now()
    `);
  }
  return json({ ok: true });
}
