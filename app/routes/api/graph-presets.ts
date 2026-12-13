import { eq } from "drizzle-orm";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import type { GraphPreset } from "~/lib/types";
import type { Route } from "./+types/graph-presets";

const MAX_PRESETS = 50;
/** Settings are small JSON objects; anything bigger is not a graph preset. */
const MAX_JSON = 20_000;

function object(v: unknown): Record<string, unknown> | null {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  return JSON.stringify(v).length <= MAX_JSON ? (v as Record<string, unknown>) : null;
}

/**
 * World graph presets (layout + its settings + filters), stored in the world's preferences so every graph in
 * the world can offer them. Editors can add (POST {name, settings, filters}), change (PATCH {id, …}) and
 * remove (DELETE {id}) them; everyone who can see the world can use them.
 */
export async function action({ request, params }: Route.ActionArgs) {
  const { world, user } = await worldApi(request, params.worldId, "editor");
  const body = await readBody(request);
  const presets: GraphPreset[] = [...(world.preferences?.graphPresets ?? [])];
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 60) : undefined;
  const now = new Date().toISOString();
  let preset: GraphPreset | undefined;

  if (request.method === "POST") {
    const settings = object(body.settings);
    const filters = object(body.filters) ?? {};
    if (!name) return fail("Give the preset a name");
    if (!settings) return fail("Missing layout settings");
    if (presets.length >= MAX_PRESETS) return fail(`A world can keep up to ${MAX_PRESETS} presets`);
    preset = { id: newId(), name, settings, filters, updatedAt: now, updatedBy: user.id };
    presets.push(preset);
  } else if (request.method === "PATCH") {
    const i = presets.findIndex((p) => p.id === body.id);
    if (i < 0) return fail("Preset not found", 404);
    const settings = "settings" in body ? object(body.settings) : undefined;
    const filters = "filters" in body ? object(body.filters) : undefined;
    if (settings === null || filters === null) return fail("Invalid preset");
    if (name === "") return fail("Give the preset a name");
    preset = { ...presets[i], ...(name ? { name } : {}), ...(settings ? { settings } : {}), ...(filters ? { filters } : {}), updatedAt: now, updatedBy: user.id };
    presets[i] = preset;
  } else if (request.method === "DELETE") {
    const i = presets.findIndex((p) => p.id === body.id);
    if (i < 0) return fail("Preset not found", 404);
    presets.splice(i, 1);
  } else return fail("Method not allowed", 405);

  await db
    .update(schema.worlds)
    .set({ preferences: { ...world.preferences, graphPresets: presets }, updatedAt: new Date() })
    .where(eq(schema.worlds.id, world.id));
  return json({ presets, preset: preset ?? null });
}
