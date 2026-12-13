import { json } from "~/lib/api.server";
import { recordStat, statsFor } from "~/features/story/flow.server";
import type { Route } from "./+types/play";

/**
 * Anonymous reader statistics for a published interactive story (no auth, no personal data).
 *  GET            → { stats: { [choiceId | "ending:<sceneId>" | "start"]: count } | null }
 *  POST { key }   → counts one event
 */
export async function loader({ params }: Route.LoaderArgs) {
  return json({ stats: await statsFor(params.slug) }, { headers: { "cache-control": "no-store" } });
}

export async function action({ request, params }: Route.ActionArgs) {
  if (request.method !== "POST") return json({ error: "Method not allowed" }, 405);
  const body = (await request.json().catch(() => ({}))) as { key?: unknown };
  const key = typeof body.key === "string" ? body.key.slice(0, 80) : "";
  if (!key) return json({ ok: false }, 400);
  return json({ ok: await recordStat(params.slug, key) });
}
