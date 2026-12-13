import { and, asc, eq } from "drizzle-orm";
import { Outlet, useLocation, type ShouldRevalidateFunctionArgs } from "react-router";
import { ensureCatalog } from "~/features/tools/catalog.server";
import { requireWorld } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { listContexts } from "~/lib/contexts.server";
import { listEpochs } from "~/lib/epochs.server";
import { DEFAULT_THEME, googleFontsHref } from "~/lib/themes";
import { listDocSummaries, listFolders, listTypes } from "~/lib/world.server";
import { CommandPalette } from "~/workspace/CommandPalette";
import { WorkspaceProvider, type WorkspaceData } from "~/workspace/context";
import { WorkspaceI18n } from "~/workspace/I18nTerms";
import { ContentLangProvider } from "~/workspace/contentLang";
import { LinkLayer } from "~/workspace/LinkLayer";
import { TabsProvider } from "~/workspace/tabs";
import { ThemeRoot } from "~/workspace/ThemeRoot";
import { TopBar } from "~/workspace/TopBar";
import { TypePickerProvider } from "~/workspace/TypePicker";
import { WorldSettingsPanel } from "~/workspace/WorldSettingsPanel";
import type { Route } from "./+types/layout";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.world.name ?? "World"} · Throughline` }];

export async function loader({ request, params }: Route.LoaderArgs) {
  const { user, world, role, token } = await requireWorld(request, params.worldId);
  await ensureCatalog();
  const [types, docs, folders, tools, relationshipTypes, state, epochs, contexts] = await Promise.all([
    listTypes(world.id),
    listDocSummaries(world.id),
    listFolders(world.id),
    db
      .select({
        id: schema.tools.id,
        slug: schema.tools.slug,
        name: schema.tools.name,
        icon: schema.tools.icon,
        docKind: schema.tools.docKind,
        providesBlock: schema.tools.providesBlock,
        runtime: schema.tools.runtime,
      })
      .from(schema.worldTools)
      .innerJoin(schema.tools, eq(schema.tools.id, schema.worldTools.toolId))
      .where(eq(schema.worldTools.worldId, world.id))
      .orderBy(asc(schema.tools.name)),
    db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, world.id)).orderBy(asc(schema.relationshipTypes.name)),
    db.query.workspaceState.findFirst({
      where: and(eq(schema.workspaceState.userId, user.id), eq(schema.workspaceState.worldId, world.id)),
    }),
    listEpochs(world.id),
    listContexts(world.id),
  ]);

  const data: WorkspaceData = {
    user: {
      id: user.id,
      username: user.username,
      email: user.email,
      avatarColor: user.avatarColor,
      plan: user.plan,
      dyslexicFont: user.dyslexicFont,
    },
    world: {
      id: world.id,
      name: world.name,
      slug: world.slug,
      description: world.description,
      iconUrl: world.iconUrl,
      genres: world.genres,
      theme: world.theme ?? DEFAULT_THEME,
      themeId: world.themeId,
      preferences: world.preferences,
      wiki: world.wiki,
      wikiPublishedAt: world.wikiPublishedAt?.toISOString() ?? null,
      ownerId: world.ownerId,
      calendarPresets: world.calendarPresets ?? [],
    },
    role,
    token,
    collabUrl:
      process.env.VITE_COLLAB_URL ||
      `${new URL(request.url).protocol === "https:" ? "wss:" : "ws:"}//${new URL(request.url).hostname || "localhost"}:${process.env.COLLAB_PORT ?? 5181}`,
    types,
    docs,
    folders,
    tools: tools as WorkspaceData["tools"],
    relationshipTypes,
    epochs,
    contexts,
    recentDocIds: state?.recentDocIds ?? [],
    workspaceState: state?.state ?? {},
  };
  return data;
}

export const links: Route.LinksFunction = () => [];

/**
 * Opening/switching the World settings panel only changes `?settings=`, and switching workspace tabs
 * or tagging a trail with its tab only changes `?tab=` — neither needs the workspace refetched.
 */
export function shouldRevalidate({
  currentUrl,
  nextUrl,
  currentParams,
  nextParams,
  formMethod,
  defaultShouldRevalidate,
}: ShouldRevalidateFunctionArgs) {
  const changed = (k: string) => currentUrl.searchParams.get(k) !== nextUrl.searchParams.get(k);
  if (changed("settings") || changed("tab")) {
    const strip = (u: URL) => {
      const p = new URLSearchParams(u.search);
      p.delete("settings");
      p.delete("tab");
      return p.toString();
    };
    if (strip(currentUrl) === strip(nextUrl)) return false;
  }
  // Navigating between documents in the same world doesn't need to reload the entire workspace tree.
  // Explicit revalidator.revalidate() keeps currentUrl.href === nextUrl.href, so that still revalidates.
  if (
    !formMethod &&
    currentParams.worldId &&
    currentParams.worldId === nextParams.worldId &&
    currentParams.docId &&
    nextParams.docId &&
    currentUrl.href !== nextUrl.href
  ) {
    return false;
  }
  return defaultShouldRevalidate;
}

export default function WorkspaceLayout({ loaderData }: Route.ComponentProps) {
  const location = useLocation();
  const theme = loaderData.world.theme ?? DEFAULT_THEME;
  const fonts = googleFontsHref([theme.headingFont, theme.bodyFont]);
  return (
    <WorkspaceProvider value={loaderData}>
      <WorkspaceI18n>
      <ContentLangProvider>
      <link rel="stylesheet" href={fonts} />
      <ThemeRoot>
          <TypePickerProvider>
            <TabsProvider key={loaderData.world.id}>
              <div className="flex h-dvh flex-col overflow-hidden">
                <TopBar />
                <main className="relative min-h-0 flex-1" key={location.pathname.split("/")[3] ?? "home"}>
                  <Outlet />
                </main>
              </div>
              <WorldSettingsPanel />
              <CommandPalette />
              <LinkLayer />
            </TabsProvider>
          </TypePickerProvider>
      </ThemeRoot>
      </ContentLangProvider>
      </WorkspaceI18n>
    </WorkspaceProvider>
  );
}
