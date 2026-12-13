import { useNavigate, useOutletContext } from "react-router";
import { resolveWikiAccess, searchPublished, unlockAction } from "~/features/wiki/data.server";
import { WikiHome, type SearchResult } from "~/features/wiki/Home";
import type { WikiModel } from "~/features/wiki/model";
import { usePublicLinks } from "~/features/wiki/PublicShell";
import { withLang } from "~/features/wiki/lang";
import { resolveWikiLang } from "~/features/wiki/lang.server";
import type { Route } from "./+types/wiki-home";

export async function loader({ request, params }: Route.LoaderArgs) {
  const access = await resolveWikiAccess(request, params.slug);
  if (access.status !== "ok") return { locked: true as const, query: "", results: null };
  const q = new URL(request.url).searchParams.get("q")?.trim().slice(0, 100) ?? "";
  const lang = resolveWikiLang(request, access.world);
  const results: SearchResult[] | null = q ? await searchPublished(access.world, q, lang.current === lang.default ? undefined : lang.current) : null;
  return { locked: false as const, query: q, results };
}

export async function action({ request, params }: Route.ActionArgs) {
  return unlockAction(request, params.slug);
}

export default function WikiHomeRoute({ loaderData }: Route.ComponentProps) {
  const model = useOutletContext<WikiModel | undefined>();
  const links = usePublicLinks(model ?? { world: { slug: "" }, docs: [] } as unknown as WikiModel);
  const navigate = useNavigate();
  if (!model || loaderData.locked) return null;
  return (
    <WikiHome
      key={loaderData.query}
      model={model}
      links={links}
      search={{
        query: loaderData.query,
        results: loaderData.results,
        onSubmit: (q) => navigate(withLang(q.trim() ? `/wiki/${model.world.slug}?q=${encodeURIComponent(q.trim())}` : `/wiki/${model.world.slug}`, model.lang)),
      }}
    />
  );
}
