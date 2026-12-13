import { count, eq } from "drizzle-orm";
import { Form, Link, data, redirect, useNavigation } from "react-router";
import { Logo } from "~/components/Logo";
import { Button } from "~/components/ui/Button";
import { Input, Label, Select } from "~/components/ui/Input";
import { Switch } from "~/components/ui/Overlay";
import { Icon } from "~/components/ui/Icon";
import { publicOrigin } from "~/features/mcp/origin.server";
import { TokensSection } from "~/features/mcp/TokensSection";
import { listApiTokens, tokenAction } from "~/features/mcp/tokens.server";
import { listWorldsForUser } from "~/lib/world.server";
import { destroySession, hashPassword, requireUser, verifyPassword } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { storageUsed } from "~/lib/media.server";
import { BACKGROUNDS } from "~/lib/themes";
import type { Route } from "./+types/account";
import { UI_LOCALES, isLocale, makeTranslator } from "~/i18n/core";
import { nativeName } from "~/i18n/languages";
import { useLocale, useT } from "~/i18n/react";
import { getT, localeCookie } from "~/i18n/server";

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { locale?: string } | undefined;
  return [{ title: makeTranslator(isLocale(root?.locale) ? root.locale : "en")("account.metaTitle") }];
};

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireUser(request);
  const owned = await db.select({ id: schema.worlds.id }).from(schema.worlds).where(eq(schema.worlds.ownerId, user.id));
  let used = 0;
  for (const w of owned) used += await storageUsed(w.id);
  return {
    user: { username: user.username, email: user.email, isAdmin: user.isAdmin, useCase: user.useCase, language: user.language, dyslexicFont: user.dyslexicFont },
    worlds: owned.length,
    usedMb: Math.round((used / 1024 / 1024) * 10) / 10,
    tokens: await listApiTokens(user.id),
    tokenWorlds: (await listWorldsForUser(user.id)).map((w) => ({ id: w.id, name: w.name })),
    mcpUrl: `${publicOrigin(request)}/mcp`,
  };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireUser(request);
  const form = await request.formData();
  const intent = form.get("intent");
  const t = await getT(request, user);

  if (intent === "profile") {
    const username = String(form.get("username") ?? "").trim();
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    if (username.length < 2 || !email.includes("@")) return data({ error: t("account.err.profile"), ok: false }, { status: 400 });
    // Only languages the interface speaks (content languages are per world, in World settings → Languages).
    const lang = String(form.get("language") ?? "");
    const language = isLocale(lang) ? lang : isLocale(user.language) ? user.language : "en";
    try {
      await db
        .update(schema.users)
        .set({
          username,
          email,
          useCase: String(form.get("useCase") ?? "") || null,
          language,
          dyslexicFont: form.get("dyslexicFont") === "on",
        })
        .where(eq(schema.users.id, user.id));
    } catch {
      return data({ error: t("account.err.taken"), ok: false }, { status: 400 });
    }
    return data({ ok: true, error: null }, { headers: { "Set-Cookie": await localeCookie.serialize(language) } });
  }

  if (intent === "password") {
    if (!(await verifyPassword(String(form.get("current") ?? ""), user.passwordHash))) return data({ error: t("account.err.currentPassword"), ok: false }, { status: 400 });
    const next = String(form.get("next") ?? "");
    if (next.length < 8) return data({ error: t("account.err.passwordLength"), ok: false }, { status: 400 });
    await db.update(schema.users).set({ passwordHash: await hashPassword(next) }).where(eq(schema.users.id, user.id));
    return { ok: true, error: null };
  }

  if (intent === "token-create" || intent === "token-revoke") return tokenAction(user, form);

  if (intent === "delete") {
    if (form.get("confirm") !== user.username) return data({ error: t("account.err.confirm"), ok: false }, { status: 400 });
    const cookie = await destroySession(request);
    await db.delete(schema.users).where(eq(schema.users.id, user.id));
    throw redirect("/", { headers: { "Set-Cookie": cookie } });
  }
  return { ok: false, error: t("account.err.unknown") };
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="panel rounded-2xl p-5">
      <h2 className="mb-4 text-sm font-semibold">{title}</h2>
      {children}
    </section>
  );
}

export default function Account({ loaderData, actionData }: Route.ComponentProps) {
  const { user, worlds, usedMb } = loaderData;
  const busy = useNavigation().state !== "idle";
  const t = useT();
  const locale = useLocale();
  return (
    <div className="tl-root min-h-screen" data-mode="dark">
      <div className="tl-backdrop" style={{ ["--tl-bg" as string]: BACKGROUNDS.harbor.css }} />
      <div className="tl-overlay" />
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
        <Link to="/worlds" className="flex items-center gap-2 text-sm text-muted hover:text-fg">
          <Logo size={18} /> {t("common.backToWorlds")}
        </Link>
      </header>
      <main className="mx-auto grid max-w-3xl gap-4 px-6 pb-16">
        <h1 className="text-2xl font-semibold">{t("account.title")}</h1>
        {actionData?.error && <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{actionData.error}</p>}
        {actionData?.ok && <p className="rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200">{t("common.saved")}</p>}

        <Section title={t("account.profile")}>
          <Form method="post" className="grid gap-4 sm:grid-cols-2">
            <input type="hidden" name="intent" value="profile" />
            <div>
              <Label>{t("common.username")}</Label>
              <Input name="username" defaultValue={user.username} />
            </div>
            <div>
              <Label>{t("common.email")}</Label>
              <Input name="email" type="email" defaultValue={user.email} />
            </div>
            <div>
              <Label>{t("lang.interface")}</Label>
              <Select name="language" defaultValue={isLocale(user.language) ? user.language : locale} key={locale}>
                {UI_LOCALES.map((l) => (
                  <option key={l} value={l} lang={l}>
                    {nativeName(l)}
                  </option>
                ))}
              </Select>
              <p className="mt-1.5 text-xs text-muted">{t("lang.moreSoon")}</p>
            </div>
            <div>
              <Label>{t("account.useCase")}</Label>
              <Select name="useCase" defaultValue={user.useCase ?? ""}>
                <option value="">—</option>
                <option value="writer">{t("account.useCase.writer")}</option>
                <option value="gm">{t("account.useCase.gm")}</option>
                <option value="gamedev">{t("account.useCase.gamedev")}</option>
                <option value="hobby">{t("account.useCase.hobby")}</option>
              </Select>
            </div>
            <label className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-sm sm:col-span-2">
              <span>
                {t("account.dyslexic")}
                <span className="block text-xs text-muted">{t("account.dyslexicHint")}</span>
              </span>
              <Switch name="dyslexicFont" defaultChecked={user.dyslexicFont} />
            </label>
            <div className="sm:col-span-2">
              <Button variant="primary" type="submit" disabled={busy}>
                {t("common.saveChanges")}
              </Button>
            </div>
          </Form>
        </Section>

        <Section title={t("account.password")}>
          <Form method="post" className="grid gap-3 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
            <input type="hidden" name="intent" value="password" />
            <div>
              <Label>{t("account.currentPassword")}</Label>
              <Input name="current" type="password" autoComplete="current-password" />
            </div>
            <div>
              <Label>{t("account.newPassword")}</Label>
              <Input name="next" type="password" autoComplete="new-password" />
            </div>
            <Button variant="panel" type="submit">
              {t("account.update")}
            </Button>
          </Form>
        </Section>

        <Section title={t("account.usage")}>
          <p className="text-sm text-muted">{t("account.usageText", { count: worlds, mb: usedMb })}</p>
          {user.isAdmin && (
            <Link to="/admin" className="mt-3 inline-flex items-center gap-1.5 text-sm text-accent hover:underline">
              <Icon name="server" size={14} /> {t("account.instanceSettings")}
            </Link>
          )}
        </Section>

        <TokensSection
          tokens={loaderData.tokens}
          worlds={loaderData.tokenWorlds}
          created={actionData && "token" in actionData ? (actionData.token ?? null) : null}
          mcpUrl={loaderData.mcpUrl}
        />

        <Section title={t("account.danger")}>
          <Form method="post" className="flex flex-wrap items-end gap-3">
            <input type="hidden" name="intent" value="delete" />
            <div className="min-w-60 flex-1">
              <Label>{t("account.deleteLabel")}</Label>
              <Input name="confirm" placeholder={user.username} />
            </div>
            <Button variant="danger" type="submit">
              {t("account.delete")}
            </Button>
          </Form>
        </Section>
      </main>
    </div>
  );
}

export { count };
