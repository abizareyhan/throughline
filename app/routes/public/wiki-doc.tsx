import { useOutletContext } from "react-router";
import { loadPublishedDocPage, notFound, resolveWikiAccess, unlockAction } from "~/features/wiki/data.server";
import { DocView } from "~/features/wiki/DocView";
import { WikiFooter } from "~/features/wiki/Home";
import { pageImage, type WikiModel } from "~/features/wiki/model";
import { usePublicLinks } from "~/features/wiki/PublicShell";
import { hreflangLinks } from "~/features/wiki/lang";
import { localizePage, resolveWikiLang } from "~/features/wiki/lang.server";
import type { Route } from "./+types/wiki-doc";

export async function loader({ request, params }: Route.LoaderArgs) {
  const access = await resolveWikiAccess(request, params.slug);
  if (access.status !== "ok") return { locked: true as const, page: null };
  const page = await loadPublishedDocPage(access.world, params.docId);
  if (!page) throw notFound();
  // In the reader's language (published translations, falling back to the default language).
  return { locked: false as const, page: await localizePage(page, access.world.id, resolveWikiLang(request, access.world)) };
}

export async function action({ request, params }: Route.ActionArgs) {
  return unlockAction(request, params.slug);
}

export const meta: Route.MetaFunction = ({ loaderData, matches, location }) => {
  const page = loaderData?.page;
  if (!page) return [];
  const parent = matches.find((m) => m?.id.endsWith("wiki-layout"))?.loaderData as { model?: WikiModel } | undefined;
  const site = parent?.model ? parent.model.settings.title || parent.model.world.name : "Wiki";
  const listed = (parent as { listed?: boolean } | undefined)?.listed;
  const image = pageImage(page.doc);
  return [
    { title: `${page.doc.title} · ${site}` },
    { property: "og:title", content: page.doc.title },
    ...(image ? [{ property: "og:image", content: image }] : []),
    ...(parent?.model?.lang ? [{ property: "og:locale", content: parent.model.lang.current }] : []),
    ...hreflangLinks(parent?.model?.lang, location.pathname),
    ...(listed ? [] : [{ name: "robots", content: "noindex, nofollow" }]),
  ];
};

export default function WikiDocRoute({ loaderData }: Route.ComponentProps) {
  const model = useOutletContext<WikiModel | undefined>();
  const links = usePublicLinks(model ?? ({ world: { slug: "" }, docs: [] } as unknown as WikiModel));
  if (!model || !loaderData.page) return null;
  return (
    <div className="pb-10">
      <DocView key={loaderData.page.doc.id} page={loaderData.page} model={model} links={links} />
      <div className="mx-auto max-w-5xl px-5 @3xl:px-10">
        <WikiFooter model={model} />
      </div>
    </div>
  );
}
