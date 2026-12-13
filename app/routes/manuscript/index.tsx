import { listStories, storyQuota } from "~/features/manuscript/manuscript.server";
import { StoriesShelf } from "~/features/manuscript/StoriesShelf";
import { requireWorld } from "~/lib/auth.server";
import type { Route } from "./+types/index";

export const meta: Route.MetaFunction = () => [{ title: "Manuscript · Throughline" }];

export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await requireWorld(request, params.worldId);
  const [stories, quota] = await Promise.all([listStories(world.id), storyQuota(world)]);
  return { stories, quota };
}

export default function ManuscriptIndex({ loaderData }: Route.ComponentProps) {
  return <StoriesShelf initial={loaderData.stories} quota={loaderData.quota} />;
}
