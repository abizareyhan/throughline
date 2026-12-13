import { Suspense, lazy, useEffect, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { loadStory } from "~/features/manuscript/manuscript.server";
import { StoryWorkspace } from "~/features/manuscript/StoryWorkspace";
import { requireWorld } from "~/lib/auth.server";
import type { Route } from "./+types/story";

// Interactive stories: the scene map/editor (React Flow, TipTap) loads on the client only.
const InteractiveWorkspace = lazy(() => import("~/features/story/InteractiveWorkspace"));

function Loading() {
  return (
    <div className="grid h-full place-items-center text-sm text-muted">
      <span className="flex items-center gap-2">
        <Icon name="loader-circle" size={15} className="animate-spin" /> Opening story…
      </span>
    </div>
  );
}

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.story.title ?? "Story"} · Manuscript · Throughline` }];

export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await requireWorld(request, params.worldId);
  const story = await loadStory(world.id, params.storyId);
  if (!story) throw new Response("Story not found", { status: 404 });
  return { story };
}

export default function ManuscriptStory({ loaderData }: Route.ComponentProps) {
  const story = loaderData.story;
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (story.format === "interactive" && story.flowDocId) {
    if (!mounted) return <Loading />;
    return (
      <Suspense fallback={<Loading />}>
        <InteractiveWorkspace key={story.id} initial={story} />
      </Suspense>
    );
  }
  return <StoryWorkspace key={story.id} initial={story} />;
}
