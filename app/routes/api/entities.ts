import { json, readBody, worldApi } from "~/lib/api.server";
import { detectEntities } from "~/lib/derive";
import { nameIndex } from "~/lib/links.server";
import type { Route } from "./+types/entities";

/**
 * On-device entity detection: finds recurring proper nouns that are not cards yet.
 * Runs entirely on our server with heuristics — no third-party AI, no data leaves the app.
 */
export async function action({ request, params }: Route.ActionArgs) {
  const { world } = await worldApi(request, params.worldId);
  if (world.preferences?.entityDetection === false) return json({ entities: [] });
  const body = await readBody<{ text: string }>(request);
  const text = String(body.text ?? "").slice(0, 200_000);
  const entities = detectEntities(text, await nameIndex(world.id), 1).slice(0, 25);
  return json({ entities });
}
