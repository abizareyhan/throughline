import { Outlet, useMatches } from "react-router";
import { loadPublicModel, resolveWikiAccess, wikiVisibility } from "~/features/wiki/data.server";
import { LockedScreen, WikiShell, type LockedInfo } from "~/features/wiki/PublicShell";
import type { WikiModel } from "~/features/wiki/model";
import type { WikiSettingsExt } from "~/features/wiki/theme";
import { hreflangLinks } from "~/features/wiki/lang";
import { localizeModel, resolveWikiLang } from "~/features/wiki/lang.server";
import type { Route } from "./+types/wiki-layout";

type LayoutData = ({ locked: LockedInfo; model: null; listed: boolean } | { locked: null; model: WikiModel; listed: boolean }) & { htmlLang: string };

export async function loader({ request, params }: Route.LoaderArgs): Promise<LayoutData> {
  const slug = (params as { slug?: string }).slug ?? "";
  const access = await resolveWikiAccess(request, slug);
  const listed = wikiVisibility(access.world) === "public";
  // Reader language: ?lang= → remembered cookie → Accept-Language → the world's default language.
  const lang = resolveWikiLang(request, access.world);
  if (access.status !== "ok") {
    const w = access.world;
    const s = w.wiki as WikiSettingsExt;
    return {
      locked: {
        kind: access.status,
        worldName: s.title || w.name,
        slug: w.slug,
        iconUrl: w.iconUrl,
        loggedIn: access.status === "invite" ? access.loggedIn : false,
        settings: { visibility: s.visibility, layout: s.layout, colors: s.colors, headerFont: s.headerFont, bodyFont: s.bodyFont },
      },
      model: null,
      listed,
      htmlLang: lang.current,
    };
  }
  return { locked: null, model: await localizeModel(await loadPublicModel(access.world), access.world.id, lang), listed, htmlLang: lang.current };
}

export const meta: Route.MetaFunction = ({ loaderData, location }) => {
  const d = loaderData as LayoutData | undefined;
  if (!d) return [{ title: "Wiki · Throughline" }];
  const robots = d.listed ? [] : [{ name: "robots", content: "noindex, nofollow" }];
  if (d.locked) return [{ title: `${d.locked.worldName} · Wiki` }, ...robots];
  const m = d.model;
  const alternates = hreflangLinks(m.lang, location.pathname);
  const title = m.settings.title || m.world.name;
  const description = m.settings.description || m.world.description;
  const image = m.settings.shareImageUrl || m.settings.bannerUrl;
  return [
    { title: `${title} · Wiki` },
    { name: "description", content: description },
    { property: "og:title", content: title },
    { property: "og:description", content: description },
    ...(image ? [{ property: "og:image", content: image }, { name: "twitter:card", content: "summary_large_image" }] : []),
    ...(m.lang ? [{ property: "og:locale", content: m.lang.current }] : []),
    ...alternates,
    ...robots,
  ];
};

export default function WikiLayout({ loaderData }: Route.ComponentProps) {
  const data = loaderData as LayoutData;
  const matches = useMatches();
  if (data.locked) return <LockedScreen info={data.locked} />;
  const onDoc = matches.some((m) => m.id.endsWith("wiki-doc"));
  return (
    <WikiShell model={data.model} sidebar={onDoc}>
      <Outlet context={data.model} />
    </WikiShell>
  );
}
