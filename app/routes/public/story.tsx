import { redirect, type ShouldRevalidateFunctionArgs } from "react-router";
import { readerStory } from "~/features/manuscript/manuscript.server";
import { Reader } from "~/features/manuscript/Reader";
import { publicFormat } from "~/features/story/flow.server";
import { hreflangLinks } from "~/features/wiki/lang";
import { isLocale, makeTranslator } from "~/i18n/core";
import { I18nProvider } from "~/i18n/react";
import type { Route } from "./+types/story";

export async function loader({ request, params }: Route.LoaderArgs) {
  // Interactive stories are played, not read page by page (keep ?lang= on the way).
  if ((await publicFormat(params.slug)) === "interactive") throw redirect(`/play/${params.slug}${new URL(request.url).search}`);
  const story = await readerStory(params.slug, request);
  if (!story) throw new Response("Story not found", { status: 404 });
  // <html lang> follows the reader's language (root Layout reads `htmlLang`).
  return { story, htmlLang: story.lang.current };
}

// Switching chapters only changes ?c= — the data is already here. Switching ?lang= reloads.
export function shouldRevalidate({ currentUrl, nextUrl, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (currentUrl.pathname !== nextUrl.pathname) return defaultShouldRevalidate;
  return currentUrl.searchParams.get("lang") !== nextUrl.searchParams.get("lang");
}

export const meta: Route.MetaFunction = ({ loaderData, location }) => {
  const s = loaderData?.story;
  if (!s) return [{ title: "Story · Throughline" }];
  const t = makeTranslator(isLocale(s.lang.current) ? s.lang.current : "en");
  const description = s.subtitle ?? `${t("manuscript.reader.chapters", { count: s.chapters.length })}${s.author ? ` · ${t("manuscript.reader.by", { author: s.author })}` : ""}`;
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

export default function PublicStory({ loaderData }: Route.ComponentProps) {
  const current = loaderData.story.lang.current;
  // The reader's chrome follows the reader's language when the UI has a catalog for it.
  return (
    <I18nProvider locale={isLocale(current) ? current : undefined}>
      <Reader story={loaderData.story} />
    </I18nProvider>
  );
}
