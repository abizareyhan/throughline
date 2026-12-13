import { playStory } from "~/features/story/flow.server";
import { PlayPage } from "~/features/story/PlayPage";
import { hreflangLinks } from "~/features/wiki/lang";
import { isLocale, makeTranslator } from "~/i18n/core";
import { I18nProvider } from "~/i18n/react";
import type { Route } from "./+types/play";

export async function loader({ request, params }: Route.LoaderArgs) {
  const story = await playStory(params.slug, request);
  if (!story) throw new Response("Story not found", { status: 404 });
  // <html lang> follows the reader's language (root Layout reads `htmlLang`).
  return { story, htmlLang: story.lang.current };
}

export const meta: Route.MetaFunction = ({ loaderData, location }) => {
  const s = loaderData?.story;
  if (!s) return [{ title: "Story · Throughline" }];
  const t = makeTranslator(isLocale(s.lang.current) ? s.lang.current : "en");
  const endings = Object.values(s.flow.graph.scenes).filter((x) => x.ending && x.ending.kind !== "continue").length;
  const description = s.subtitle ?? `${t("play.title.kicker")}${s.author ? ` · ${t("play.title.by", { author: s.author })}` : ""} · ${t("play.title.endings", { count: endings })}`;
  return [
    { title: `${s.title}${s.author ? ` — ${s.author}` : ""} · Throughline` },
    { name: "description", content: description },
    { property: "og:title", content: s.title },
    { property: "og:description", content: description },
    { property: "og:locale", content: s.lang.current },
    ...(s.cover.imageUrl ? [{ property: "og:image", content: s.cover.imageUrl }] : []),
    ...hreflangLinks(s.lang, location.pathname),
  ];
};

export default function PublicPlay({ loaderData }: Route.ComponentProps) {
  const current = loaderData.story.lang.current;
  // The player's chrome follows the reader's language when the UI has a catalog for it.
  return (
    <I18nProvider locale={isLocale(current) ? current : undefined}>
      <PlayPage story={loaderData.story} />
    </I18nProvider>
  );
}
