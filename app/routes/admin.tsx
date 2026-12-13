// Instance settings for self-hosters: server name, sign-up policy, demo login and accounts.
import { and, asc, count, eq, ne } from "drizzle-orm";
import { Form, Link, data, useNavigation } from "react-router";
import { z } from "zod";
import { Logo } from "~/components/Logo";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Label } from "~/components/ui/Input";
import { Switch } from "~/components/ui/Overlay";
import type { Registration } from "~/db/schema";
import { isLocale, makeTranslator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { getT } from "~/i18n/server";
import { hashPassword } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { DEMO_EMAIL, REGISTRATION_OPTIONS } from "~/lib/instance";
import { getInstance, requireAdmin, saveInstance } from "~/lib/instance.server";
import { BACKGROUNDS } from "~/lib/themes";
import type { Route } from "./+types/admin";

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { locale?: string } | undefined;
  const t = makeTranslator(isLocale(root?.locale) ? root.locale : "en");
  return [{ title: t("admin.metaTitle") }];
};

export async function loader({ request }: Route.LoaderArgs) {
  const me = await requireAdmin(request);
  const [inst, users, owned, [{ docs }], demo] = await Promise.all([
    getInstance(),
    db
      .select({
        id: schema.users.id,
        username: schema.users.username,
        email: schema.users.email,
        isAdmin: schema.users.isAdmin,
        avatarColor: schema.users.avatarColor,
        createdAt: schema.users.createdAt,
      })
      .from(schema.users)
      .orderBy(asc(schema.users.createdAt)),
    db.select({ ownerId: schema.worlds.ownerId, n: count() }).from(schema.worlds).groupBy(schema.worlds.ownerId),
    db.select({ docs: count() }).from(schema.documents),
    db.query.users.findFirst({ where: eq(schema.users.email, DEMO_EMAIL), columns: { id: true } }),
  ]);
  const worldsBy = new Map(owned.map((o) => [o.ownerId, Number(o.n)]));
  return {
    meId: me.id,
    instance: { name: inst.name, registration: inst.registration, demoLogin: inst.demoLogin, setupAt: inst.setupAt?.toISOString() ?? null },
    demoExists: !!demo,
    users: users.map((u) => ({ ...u, createdAt: u.createdAt.toISOString(), worlds: worldsBy.get(u.id) ?? 0 })),
    stats: { users: users.length, worlds: owned.reduce((a, o) => a + Number(o.n), 0), documents: Number(docs) },
  };
}

const NewUser = z.object({
  username: z
    .string()
    .trim()
    .min(2, "admin.validation.usernameShort")
    .max(32, "auth.validation.usernameLong")
    .regex(/^[a-zA-Z0-9_.-]+$/, "auth.validation.usernameChars"),
  email: z.string().trim().toLowerCase().email("auth.validation.email"),
  password: z.string().min(8, "admin.validation.passwordShort"),
});

type Result = { ok: boolean; error: string | null; message?: string };
const fail = (error: string, status = 400) => data<Result>({ ok: false, error }, { status });

export async function action({ request }: Route.ActionArgs) {
  const me = await requireAdmin(request);
  const t = await getT(request, me);
  const form = await request.formData();
  const intent = form.get("intent");

  if (intent === "instance") {
    const registration = String(form.get("registration")) as Registration;
    if (!REGISTRATION_OPTIONS.some((o) => o.value === registration)) return fail(t("auth.validation.registration"));
    const name = String(form.get("name") ?? "").trim().slice(0, 60) || "Throughline";
    await saveInstance({ name, registration, demoLogin: form.get("demoLogin") === "on" });
    return { ok: true, error: null, message: t("admin.saved") } satisfies Result;
  }

  if (intent === "create-user") {
    const parsed = NewUser.safeParse(Object.fromEntries(form));
    if (!parsed.success) return fail(t.dyn(parsed.error.issues[0].message));
    const { username, email, password } = parsed.data;
    const clash = await db.query.users.findFirst({ where: eq(schema.users.email, email), columns: { id: true } });
    const nameClash = await db.query.users.findFirst({ where: eq(schema.users.username, username), columns: { id: true } });
    if (clash || nameClash) return fail(t(clash ? "auth.error.emailTaken" : "auth.error.usernameTaken"));
    await db.insert(schema.users).values({ id: newId(), username, email, passwordHash: await hashPassword(password), isAdmin: form.get("isAdmin") === "on" });
    return { ok: true, error: null, message: t("admin.created", { name: username }) } satisfies Result;
  }

  const userId = String(form.get("userId") ?? "");
  const target = userId ? await db.query.users.findFirst({ where: eq(schema.users.id, userId), columns: { id: true, username: true, isAdmin: true } }) : null;
  if (!target) return fail(t("admin.missingAccount"), 404);

  if (intent === "toggle-admin") {
    if (target.isAdmin) {
      const [{ n }] = await db
        .select({ n: count() })
        .from(schema.users)
        .where(and(eq(schema.users.isAdmin, true), ne(schema.users.id, target.id)));
      if (n === 0) return fail(t("admin.lastAdmin"));
    }
    await db.update(schema.users).set({ isAdmin: !target.isAdmin }).where(eq(schema.users.id, target.id));
    return { ok: true, error: null, message: t(target.isAdmin ? "admin.noLongerAdmin" : "admin.nowAdmin", { name: target.username }) } satisfies Result;
  }

  if (intent === "reset-password") {
    const password = String(form.get("password") ?? "");
    if (password.length < 8) return fail(t("admin.validation.passwordShort"));
    await db.update(schema.users).set({ passwordHash: await hashPassword(password) }).where(eq(schema.users.id, target.id));
    // Sign them out everywhere (not the admin doing it to themselves).
    if (target.id !== me.id) await db.delete(schema.sessions).where(eq(schema.sessions.userId, target.id));
    return { ok: true, error: null, message: t("admin.passwordSet", { name: target.username }) } satisfies Result;
  }

  return fail(t("admin.unknownAction"));
}

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="panel rounded-2xl p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export default function Admin({ loaderData, actionData }: Route.ComponentProps) {
  const { instance, users, stats, demoExists, meId } = loaderData;
  const t = useT();
  const busy = useNavigation().state !== "idle";
  return (
    <div className="tl-root min-h-screen" data-mode="dark">
      <div className="tl-backdrop" style={{ ["--tl-bg" as string]: BACKGROUNDS.harbor.css }} />
      <div className="tl-overlay" />
      <header className="mx-auto flex max-w-3xl items-center justify-between px-6 py-5">
        <Link to="/worlds" className="flex items-center gap-2 text-sm text-muted hover:text-fg">
          <Logo size={18} /> {t("common.backToWorlds")}
        </Link>
        <Link to="/account" className="text-sm text-muted hover:text-fg">
          {t("common.accountSettings")}
        </Link>
      </header>
      <main className="mx-auto grid max-w-3xl gap-4 px-6 pb-16">
        <div>
          <h1 className="text-2xl font-semibold">{t("admin.title")}</h1>
          <p className="mt-1 text-sm text-muted">
            {t("admin.stats.accounts", { count: stats.users })} · {t("admin.stats.worlds", { count: stats.worlds })} · {t("admin.stats.documents", { count: stats.documents })}
            {instance.setupAt && ` · ${t("admin.stats.setUp", { date: t.date(instance.setupAt) })}`}
          </p>
        </div>
        {actionData?.error && <p className="rounded-lg bg-rose-500/15 px-3 py-2 text-sm text-rose-200">{actionData.error}</p>}
        {actionData?.ok && <p className="rounded-lg bg-emerald-500/15 px-3 py-2 text-sm text-emerald-200">{actionData.message ?? t("common.saved")}</p>}

        <Section title={t("admin.server.title")} description={t("admin.server.description")}>
          <Form method="post" className="grid gap-4">
            <input type="hidden" name="intent" value="instance" />
            <div>
              <Label>{t("admin.server.name")}</Label>
              <Input name="name" defaultValue={instance.name} maxLength={60} />
            </div>
            <fieldset className="grid gap-2 sm:grid-cols-3">
              <legend className="mb-1.5 text-xs font-medium text-muted">{t("auth.registration.legend")}</legend>
              {REGISTRATION_OPTIONS.map((o) => (
                <label key={o.value} className="flex cursor-pointer items-start gap-2 rounded-xl border border-line p-3 text-sm has-[:checked]:border-accent/60 has-[:checked]:bg-accent/10">
                  <input type="ambience" name="registration" value={o.value} defaultChecked={instance.registration === o.value} className="mt-1" />
                  <span>
                    <span className="block font-medium">{t.dyn(`auth.registration.${o.value}Label`, undefined, o.label)}</span>
                    <span className="text-xs text-muted">{t.dyn(`auth.registration.${o.value}Description`, undefined, o.description)}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            {demoExists && (
              <label className="flex items-center justify-between gap-3 rounded-xl border border-line px-3 py-2.5 text-sm">
                <span>
                  {t("admin.server.demoLogin")}
                  <span className="block text-xs text-muted">{t("admin.server.demoLoginHint", { button: t("auth.login.demo") })}</span>
                </span>
                <Switch name="demoLogin" defaultChecked={instance.demoLogin} />
              </label>
            )}
            <div>
              <Button variant="primary" type="submit" disabled={busy}>
                {t("common.save")}
              </Button>
            </div>
          </Form>
        </Section>

        <Section title={t("admin.accounts.title")} description={t("admin.accounts.description")}>
          <div className="divide-y divide-line rounded-xl border border-line">
            {users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center gap-3 p-3">
                <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full text-[11px] font-bold text-white" style={{ background: u.avatarColor }}>
                  {u.username.slice(0, 2).toUpperCase()}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 text-sm">
                    {u.username}
                    {u.isAdmin && <span className="rounded bg-accent/20 px-1.5 py-px text-[10px] font-semibold tracking-wide text-accent uppercase">{t("role.admin")}</span>}
                    {u.id === meId && <span className="text-[11px] text-muted">{t("admin.accounts.you")}</span>}
                  </div>
                  <div className="truncate text-xs text-muted">
                    {u.email} · {t("admin.stats.worlds", { count: u.worlds })} · {t("admin.accounts.joined", { date: t.date(u.createdAt) })}
                  </div>
                </div>
                <Form method="post">
                  <input type="hidden" name="intent" value="toggle-admin" />
                  <input type="hidden" name="userId" value={u.id} />
                  <Button size="sm" variant="outline" type="submit" disabled={busy}>
                    {u.isAdmin ? t("admin.accounts.removeAdmin") : t("admin.accounts.makeAdmin")}
                  </Button>
                </Form>
                <details className="group w-full sm:w-auto">
                  <summary className="flex h-8 cursor-pointer list-none items-center gap-1.5 rounded-lg px-2 text-xs text-muted hover:bg-white/5 hover:text-fg">
                    <Icon name="key-round" size={13} /> {t("admin.accounts.resetPassword")}
                  </summary>
                  <Form method="post" className="mt-2 flex gap-2">
                    <input type="hidden" name="intent" value="reset-password" />
                    <input type="hidden" name="userId" value={u.id} />
                    <Input name="password" type="text" placeholder={t("admin.accounts.newPassword")} className="h-8 w-44 text-sm" autoComplete="off" />
                    <Button size="sm" variant="panel" type="submit" disabled={busy}>
                      {t("admin.accounts.setPassword")}
                    </Button>
                  </Form>
                </details>
              </div>
            ))}
          </div>
        </Section>

        <Section title={t("admin.add.title")} description={t("admin.add.description")}>
          <Form method="post" className="grid gap-3 sm:grid-cols-3">
            <input type="hidden" name="intent" value="create-user" />
            <div>
              <Label>{t("common.username")}</Label>
              <Input name="username" autoComplete="off" required />
            </div>
            <div>
              <Label>{t("common.email")}</Label>
              <Input name="email" type="email" autoComplete="off" required />
            </div>
            <div>
              <Label>{t("admin.add.tempPassword")}</Label>
              <Input name="password" type="text" autoComplete="off" required minLength={8} />
            </div>
            <label className="flex items-center gap-2 text-sm sm:col-span-2">
              <Switch name="isAdmin" /> {t("admin.add.makeAdmin")}
            </label>
            <div className="sm:text-right">
              <Button variant="primary" type="submit" disabled={busy}>
                <Icon name="user-plus" size={14} /> {t("admin.add.submit")}
              </Button>
            </div>
          </Form>
        </Section>
      </main>
    </div>
  );
}
