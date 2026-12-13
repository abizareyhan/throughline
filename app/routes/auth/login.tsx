import { eq } from "drizzle-orm";
import { Form, Link, data, redirect, useNavigation, useSearchParams } from "react-router";
import { AuthInput, AuthShell } from "~/components/AuthShell";
import { isLocale, makeTranslator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { getT } from "~/i18n/server";
import { createSession, getUser, verifyPassword } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { DEMO_EMAIL, DEMO_PASSWORD } from "~/lib/instance";
import { getInstance, redirectToSetupIfNeeded } from "~/lib/instance.server";
import type { Route } from "./+types/login";

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { locale?: string } | undefined;
  const t = makeTranslator(isLocale(root?.locale) ? root.locale : "en");
  return [{ title: t("auth.login.metaTitle") }];
};

async function demoEnabled() {
  const [inst, demo] = await Promise.all([getInstance(), db.query.users.findFirst({ where: eq(schema.users.email, DEMO_EMAIL), columns: { id: true } })]);
  return { inst, demo: !!demo && inst.demoLogin };
}

export async function loader({ request }: Route.LoaderArgs) {
  await redirectToSetupIfNeeded();
  if (await getUser(request)) throw redirect("/worlds");
  const { inst, demo } = await demoEnabled();
  return { demoAvailable: demo, canSignUp: inst.registration !== "closed", serverName: inst.name };
}

function safeRedirect(to: FormDataEntryValue | null) {
  const s = typeof to === "string" ? to : "";
  return s.startsWith("/") && !s.startsWith("//") ? s : "/worlds";
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const intent = form.get("intent");
  const t = await getT(request);
  if (intent === "demo" && !(await demoEnabled()).demo) return data({ error: t("auth.login.demoDisabled") }, { status: 403 });
  const email = intent === "demo" ? DEMO_EMAIL : String(form.get("email") ?? "").trim().toLowerCase();
  const password = intent === "demo" ? DEMO_PASSWORD : String(form.get("password") ?? "");
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, email) });
  if (!user || !(await verifyPassword(password, user.passwordHash))) {
    return data({ error: t("auth.login.badCredentials") }, { status: 400 });
  }
  return redirect(safeRedirect(form.get("redirectTo")), { headers: { "Set-Cookie": await createSession(user.id) } });
}

export default function Login({ loaderData, actionData }: Route.ComponentProps) {
  const [params] = useSearchParams();
  const t = useT();
  const busy = useNavigation().state !== "idle";
  const redirectTo = params.get("redirectTo") ?? "";
  return (
    <AuthShell>
      <Form method="post" className="space-y-3">
        <input type="hidden" name="redirectTo" value={redirectTo} />
        <AuthInput name="email" type="email" placeholder={t("common.email")} autoComplete="email" required autoFocus />
        <AuthInput name="password" type="password" placeholder={t("common.password")} autoComplete="current-password" required />
        {actionData?.error && <p className="text-center text-sm text-rose-300">{actionData.error}</p>}
        <button
          disabled={busy}
          className="h-11 w-full rounded-xl bg-white text-sm font-medium text-neutral-900 transition hover:bg-white/90 disabled:opacity-60"
        >
          {busy ? t("auth.login.submitting") : t("auth.login.submit")}
        </button>
      </Form>
      {loaderData.demoAvailable && (
        <Form method="post" className="mt-3">
          <input type="hidden" name="redirectTo" value={redirectTo} />
          <button
            name="intent"
            value="demo"
            className="h-11 w-full rounded-xl border border-white/15 bg-white/[0.07] text-sm text-white backdrop-blur transition hover:bg-white/15"
          >
            {t("auth.login.demo")}
          </button>
        </Form>
      )}
      {loaderData.canSignUp && (
        <p className="mt-5 text-center text-sm text-white/60">
          {t.rich("auth.login.newTo", {
            server: loaderData.serverName,
            link: (
              <Link to={redirectTo ? `/signup?redirectTo=${encodeURIComponent(redirectTo)}` : "/signup"} className="text-white hover:underline">
                {t("auth.login.signUp")}
              </Link>
            ),
          })}
        </p>
      )}
    </AuthShell>
  );
}
