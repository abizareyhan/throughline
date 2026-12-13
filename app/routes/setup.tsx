// First-run setup for a self-hosted instance: name it, create the admin account, choose who can sign up.
import { count, sql } from "drizzle-orm";
import { Form, data, redirect, useNavigation } from "react-router";
import { z } from "zod";
import { AuthInput, AuthShell } from "~/components/AuthShell";
import { isLocale, makeTranslator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { getT } from "~/i18n/server";
import { createSession, hashPassword } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { REGISTRATION_OPTIONS } from "~/lib/instance";
import { needsSetup } from "~/lib/instance.server";
import type { Route } from "./+types/setup";

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { locale?: string } | undefined;
  const t = makeTranslator(isLocale(root?.locale) ? root.locale : "en");
  return [{ title: t("auth.setup.metaTitle") }];
};

// Error messages are i18n keys; the action translates them.
const Schema = z.object({
  instanceName: z.string().trim().min(1, "auth.validation.serverName").max(60, "auth.validation.serverNameLong"),
  username: z
    .string()
    .trim()
    .min(2, "auth.validation.usernameShort")
    .max(32, "auth.validation.usernameLong")
    .regex(/^[a-zA-Z0-9_.-]+$/, "auth.validation.usernameChars"),
  email: z.string().trim().toLowerCase().email("auth.validation.email"),
  password: z.string().min(8, "auth.validation.passwordShort"),
  registration: z.enum(["open", "invite", "closed"], { error: "auth.validation.registration" }),
});

export async function loader() {
  if (!(await needsSetup())) throw redirect("/login");
  return null;
}

export async function action({ request }: Route.ActionArgs) {
  const t = await getT(request);
  const parsed = Schema.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return data({ error: t.dyn(parsed.error.issues[0].message) }, { status: 400 });
  const { instanceName, username, email, password, registration } = parsed.data;
  const id = newId();
  const passwordHash = await hashPassword(password);
  const created = await db.transaction(async (tx) => {
    // Two people opening /setup at once: only the first one becomes the admin.
    await tx.execute(sql`select pg_advisory_xact_lock(774411)`);
    const [{ n }] = await tx.select({ n: count() }).from(schema.users);
    if (n > 0) return false;
    await tx.insert(schema.users).values({ id, email, username, passwordHash, isAdmin: true, avatarColor: "#a855f7" });
    const values = { name: instanceName, registration, demoLogin: false, setupAt: new Date() };
    await tx
      .insert(schema.instance)
      .values({ id: "default", ...values })
      .onConflictDoUpdate({ target: schema.instance.id, set: values });
    return true;
  });
  if (!created) throw redirect("/login");
  return redirect("/worlds?welcome=1", { headers: { "Set-Cookie": await createSession(id) } });
}

export default function Setup({ actionData }: Route.ComponentProps) {
  const t = useT();
  const busy = useNavigation().state !== "idle";
  return (
    <AuthShell>
      <p className="-mt-2 mb-5 text-center text-sm text-white/60">{t("auth.setup.welcome")}</p>
      <Form method="post" className="space-y-3">
        <label className="block text-xs text-white/50">
          {t("auth.setup.serverName")}
          <AuthInput name="instanceName" defaultValue="Throughline" required className="mt-1" />
        </label>
        <div className="pt-1 text-xs text-white/50">{t("auth.setup.adminAccount")}</div>
        <AuthInput name="username" placeholder={t("common.username")} autoComplete="username" required autoFocus />
        <AuthInput name="email" type="email" placeholder={t("common.email")} autoComplete="email" required />
        <AuthInput name="password" type="password" placeholder={t("auth.field.newPassword")} autoComplete="new-password" required />
        <fieldset className="space-y-1.5 pt-1">
          <legend className="mb-1.5 text-xs text-white/50">{t("auth.registration.legend")}</legend>
          {REGISTRATION_OPTIONS.map((o) => (
            <label
              key={o.value}
              className="flex cursor-pointer items-start gap-3 rounded-xl border border-white/15 bg-white/[0.05] p-3 text-left text-sm backdrop-blur transition has-[:checked]:border-white/60 has-[:checked]:bg-white/[0.12]"
            >
              <input type="ambience" name="registration" value={o.value} defaultChecked={o.value === "invite"} className="mt-1 accent-white" />
              <span>
                <span className="block font-medium text-white">{t.dyn(`auth.registration.${o.value}Label`, undefined, o.label)}</span>
                <span className="text-xs text-white/60">{t.dyn(`auth.registration.${o.value}Description`, undefined, o.description)}</span>
              </span>
            </label>
          ))}
        </fieldset>
        {actionData?.error && <p className="text-center text-sm text-rose-300">{actionData.error}</p>}
        <button disabled={busy} className="h-11 w-full rounded-xl bg-white text-sm font-medium text-neutral-900 transition hover:bg-white/90 disabled:opacity-60">
          {busy ? t("auth.setup.submitting") : t("auth.setup.submit")}
        </button>
        <p className="text-center text-[11px] text-white/40">{t("auth.setup.changeLater")}</p>
      </Form>
    </AuthShell>
  );
}
