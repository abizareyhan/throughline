import { useOutletContext } from "react-router";
import { WikiStoriesPage } from "~/features/story/WikiStories";
import { resolveWikiAccess, unlockAction } from "~/features/wiki/data.server";
import { WikiFooter } from "~/features/wiki/Home";
import { hreflangLinks } from "~/features/wiki/lang";
import type { WikiModel } from "~/features/wiki/model";
import { isLocale, makeTranslator } from "~/i18n/core";
import type { Route } from "./+types/wiki-stories";

// /wiki/:slug/stories — published stories of a world (data comes from the wiki layout's model).
export async function loader({ request, params }: Route.LoaderArgs) {
  const access = await resolveWikiAccess(request, params.slug);
  return { locked: access.status !== "ok" };
}

export async function action({ request, params }: Route.ActionArgs) {
  return unlockAction(request, params.slug);
}

export const meta: Route.MetaFunction = ({ matches, location }) => {
  const parent = matches.find((m) => m?.id.endsWith("wiki-layout"))?.loaderData as { model?: WikiModel | null; listed?: boolean } | undefined;
  const model = parent?.model;
  if (!model) return [{ title: "Stories · Wiki" }];
  // In the reader's language (the wiki layout resolved it: ?lang= → cookie → Accept-Language → default).
  const current = model.lang?.current;
  const t = makeTranslator(isLocale(current) ? current : "en");
  const site = model.settings.title || model.world.name;
  const stories = model.stories ?? [];
  const playable = stories.filter((s) => s.format === "interactive").length;
  const description = stories.length
    ? `${t("story.wiki.metaDescription", { count: stories.length, site })}${playable ? ` ${t("story.wiki.metaInteractive", { count: playable })}` : ""}`
    : t("story.wiki.metaEmpty", { site });
  const image = stories.find((s) => s.cover.imageUrl)?.cover.imageUrl ?? model.settings.shareImageUrl ?? model.settings.bannerUrl;
  return [
    { title: t("story.wiki.metaTitle", { site }) },
    { name: "description", content: description },
    { property: "og:title", content: t("story.wiki.pageTitle", { name: site }) },
    { property: "og:description", content: description },
    ...(current ? [{ property: "og:locale", content: current }] : []),
    ...(image ? [{ property: "og:image", content: image }] : []),
    ...hreflangLinks(model.lang, location.pathname),
    ...(parent?.listed ? [] : [{ name: "robots", content: "noindex, nofollow" }]),
  ];
};

export default function WikiStoriesRoute({ loaderData }: Route.ComponentProps) {
  const model = useOutletContext<WikiModel | undefined>();
  if (!model || loaderData.locked) return null;
  return (
    <div className="pb-10">
      <WikiStoriesPage model={model} />
      <div className="mx-auto max-w-5xl px-5 @3xl:px-10">
        <WikiFooter model={model} />
      </div>
    </div>
  );
}
