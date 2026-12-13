// Server-side locale resolution: signed-in user's language → `lf_lang` cookie → Accept-Language → English.
import { createCookie } from "react-router";
import { DEFAULT_LOCALE, isLocale, makeTranslator, matchLocale, type Locale } from "./core";

export const localeCookie = createCookie("lf_lang", {
  path: "/",
  sameSite: "lax",
  httpOnly: true,
  maxAge: 60 * 60 * 24 * 365,
});

/** Best match from an Accept-Language header ("id-ID,id;q=0.9,en;q=0.8"). */
export function negotiate(header: string | null | undefined, match: (tag: string) => string | null = matchLocale): string | null {
  if (!header) return null;
  const tags = header
    .split(",")
    .map((part) => {
      const [tag, ...params] = part.trim().split(";");
      const q = Number(params.find((p) => p.trim().startsWith("q="))?.split("=")[1] ?? 1);
      return { tag: tag.trim(), q: Number.isFinite(q) ? q : 0 };
    })
    .filter((x) => x.tag && x.q > 0)
    .sort((a, b) => b.q - a.q);
  for (const { tag } of tags) {
    const m = match(tag);
    if (m) return m;
  }
  return null;
}

export async function cookieLocale(request: Request): Promise<Locale | null> {
  const v = await localeCookie.parse(request.headers.get("Cookie")).catch(() => null);
  return isLocale(v) ? v : null;
}

/** Resolve the UI locale for a request. Pass the signed-in user when you have it. */
export async function resolveLocale(request: Request, user?: { language?: string | null } | null): Promise<Locale> {
  if (user && isLocale(user.language)) return user.language;
  return (await cookieLocale(request)) ?? (negotiate(request.headers.get("Accept-Language")) as Locale | null) ?? DEFAULT_LOCALE;
}

/** Translator for loaders/actions: `const t = await getT(request, user)`. */
export async function getT(request: Request, user?: { language?: string | null } | null) {
  return makeTranslator(await resolveLocale(request, user));
}
