import { fail, json, worldApi } from "~/lib/api.server";
import { parseAtParam } from "~/lib/epochs";
import { cardTimelineDates, worldGraph } from "~/lib/links.server";
import type { Route } from "./+types/graph";

/**
 * `?trees=0|1&placements=0|1` override the world preferences; `?at=2014` / `2014-7` / `2014-7-15` keeps only
 * edges in effect then (temporal worlds); `?props=1` adds card properties to the nodes (graph tooltips);
 * `?dates=1` adds `cardDates` ({ cardId: fractional year }) from the world's timeline documents (timeline layout).
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const url = new URL(request.url);
  const flag = (k: string, fallback: boolean | undefined) => (url.searchParams.has(k) ? url.searchParams.get(k) === "1" : fallback);
  const at = url.searchParams.get("at");
  const atDate = at ? parseAtParam(at) : null;
  if (at && !atDate) return fail("Use ?at=YEAR, YEAR-MONTH or YEAR-MONTH-DAY");
  const graph = await worldGraph(world.id, {
    includeTrees: flag("trees", world.preferences?.graphIncludeTrees ?? true),
    includePlacements: flag("placements", world.preferences?.graphIncludePlacements ?? false),
    includeProperties: flag("props", false),
    atDate,
  });
  return json(flag("dates", false) ? { ...graph, cardDates: await cardTimelineDates(world.id) } : graph);
}
