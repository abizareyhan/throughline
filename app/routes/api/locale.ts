// POST /api/locale { locale } — switch the UI language: sets the `lf_lang` cookie and, when signed in,
// the account's language. Every loader revalidates afterwards (fetcher submission), so the page re-renders.
import { eq } from "drizzle-orm";
import { data } from "react-router";
import { isLocale } from "~/i18n/core";
import { localeCookie } from "~/i18n/server";
import { getUser } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import type { Route } from "./+types/locale";

export async function action({ request }: Route.ActionArgs) {
  const type = request.headers.get("content-type") ?? "";
  const body = type.includes("json") ? await request.json().catch(() => ({})) : Object.fromEntries(await request.formData());
  const locale = (body as { locale?: unknown }).locale;
  if (!isLocale(locale)) return data({ ok: false, error: "Unsupported language" }, { status: 400 });
  const user = await getUser(request);
  if (user) await db.update(schema.users).set({ language: locale }).where(eq(schema.users.id, user.id));
  return data({ ok: true, locale }, { headers: { "Set-Cookie": await localeCookie.serialize(locale) } });
}

export async function loader() {
  return new Response("Method not allowed", { status: 405 });
}
