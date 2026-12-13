import { eq } from "drizzle-orm";
import { useMemo } from "react";
import { Icon } from "~/components/ui/Icon";
import { loadSharePage } from "~/features/wiki/data.server";
import { DocView, type LinkCtx } from "~/features/wiki/DocView";
import { TranslationNotice, WikiLangSwitch, withLang } from "~/features/wiki/lang";
import { localizeModel, localizePage, resolveWikiLang } from "~/features/wiki/lang.server";
import { RouterLink, ThemedRoot } from "~/features/wiki/PublicShell";
import { isLocale, makeTranslator } from "~/i18n/core";
import { I18nProvider, useT } from "~/i18n/react";
import { db, schema } from "~/lib/db.server";
import type { Route } from "./+types/share";

export async function loader({ request, params }: Route.LoaderArgs) {
  const data = await loadSharePage(request, params.token);
  // Reader language (?lang= → cookie → Accept-Language → world default): the LIVE doc's translations
  // (sanitised like a publish); link chips use the published wiki's translated titles.
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, data.worldId), columns: { preferences: true } });
  const lang = resolveWikiLang(request, { preferences: world?.preferences ?? ({} as never) });
  const [model, page] = await Promise.all([
    data.wikiLive ? localizeModel(data.model, data.worldId, lang, "published") : Promise.resolve({ ...data.model, lang }),
    localizePage(data.page, data.worldId, lang, "live"),
  ]);
  return { ...data, model, page, htmlLang: lang.current };
}

export const meta: Route.MetaFunction = ({ loaderData, matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { locale?: string } | undefined;
  const t = makeTranslator(isLocale(loaderData?.htmlLang) ? loaderData.htmlLang : isLocale(root?.locale) ? root.locale : "en");
  return loaderData
    ? [
        { title: `${loaderData.page.doc.title} · ${loaderData.model.world.name}` },
        { property: "og:title", content: loaderData.page.doc.title },
        ...(loaderData.page.doc.coverUrl ? [{ property: "og:image", content: loaderData.page.doc.coverUrl }] : []),
        { name: "robots", content: "noindex, nofollow" },
      ]
    : [{ title: t("wiki.share.metaTitle") }];
};

export default function ShareRoute({ loaderData }: Route.ComponentProps) {
  const lang = loaderData.model.lang;
  return (
    <I18nProvider locale={isLocale(lang?.current) ? lang.current : undefined}>
      <SharePage data={loaderData} />
    </I18nProvider>
  );
}

function SharePage({ data }: { data: Route.ComponentProps["loaderData"] }) {
  const { model, page, permission, member, loggedIn, worldId, wikiLive } = data;
  const t = useT();
  const links: LinkCtx = useMemo(() => {
    const ids = new Set(model.docs.map((d) => d.id));
    return { linkFor: (id: string) => (wikiLive && ids.has(id) ? withLang(`/wiki/${model.world.slug}/${id}`, model.lang) : null), Link: RouterLink };
  }, [model, wikiLive]);
  const editorHref = `/worlds/${worldId}/editor/${page.doc.id}`;
  const worldLink = wikiLive ? (
    <a href={withLang(`/wiki/${model.world.slug}`, model.lang)} className="font-medium underline-offset-2 hover:underline">
      {model.world.name}
    </a>
  ) : (
    <span className="font-medium">{model.world.name}</span>
  );

  return (
    <ThemedRoot settings={model.settings} className="min-h-screen" lang={model.lang?.current}>
      <header
        className="wk-border sticky top-0 z-20 flex items-center gap-3 border-b px-4 py-2.5 text-sm"
        style={{ background: "var(--wk-bg)" }}
      >
        <Icon name="share-2" size={15} className="wk-muted" />
        <span className="min-w-0 flex-1 truncate">
          {t.rich("wiki.share.from", { world: worldLink })}
          <span className="wk-muted"> · {t("wiki.share.readOnly")}</span>
        </span>
        {model.lang && model.lang.enabled.length > 1 && <WikiLangSwitch lang={model.lang} />}
        {member ? (
          <a href={editorHref} className="wk-btn">
            <Icon name="pencil" size={13} /> {t("wiki.share.openEditor")}
          </a>
        ) : permission === "edit" ? (
          loggedIn ? (
            <span className="wk-muted text-xs">{t("wiki.share.askOwner")}</span>
          ) : (
            <a href={`/login?redirectTo=${encodeURIComponent(editorHref)}`} className="wk-btn">
              <Icon name="log-in" size={13} /> {t("wiki.share.logInToEdit")}
            </a>
          )
        ) : null}
      </header>
      {["card", "map", "timeline", "tree", "canvas", "note"].includes(page.doc.kind) ? (
        <>
          <div className="mx-auto w-full max-w-5xl px-5 pt-6 @3xl:px-10">
            <TranslationNotice translation={page.translation} />
          </div>
          <DocView page={{ ...page, translation: undefined }} model={model} links={links} />
        </>
      ) : (
        <div className="wk-muted mx-auto max-w-xl p-10 text-center">
          <h1 className="wk-heading mb-2 text-3xl text-[var(--wk-text)]">{page.doc.title}</h1>
          {t("wiki.share.appOnly")}
        </div>
      )}
    </ThemedRoot>
  );
}
