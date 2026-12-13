import { eq, or } from "drizzle-orm";
import { Form, Link, data, redirect, useNavigation, useSearchParams } from "react-router";
import { z } from "zod";
import { AuthInput, AuthShell } from "~/components/AuthShell";
import { Select } from "~/components/ui/Select";
import { isLocale, makeTranslator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { getT } from "~/i18n/server";
import { createSession, getUser, hashPassword } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { canRegister, getInstance, redirectToSetupIfNeeded } from "~/lib/instance.server";
import type { Route } from "./+types/signup";

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { locale?: string } | undefined;
  const t = makeTranslator(isLocale(root?.locale) ? root.locale : "en");
  return [{ title: t("auth.signup.metaTitle") }];
};

const COLORS = ["#a855f7", "#f472b6", "#fb923c", "#facc15", "#4ade80", "#2dd4bf", "#60a5fa", "#e879f9"];

// Error messages are i18n keys; the action translates them.
const Schema = z.object({
  username: z
    .string()
    .trim()
    .min(2, "auth.validation.usernameShort")
    .max(32, "auth.validation.usernameLong")
    .regex(/^[a-zA-Z0-9_.-]+$/, "auth.validation.usernameChars"),
  email: z.string().trim().toLowerCase().email("auth.validation.email"),
  password: z.string().min(8, "auth.validation.passwordShort"),
  useCase: z.string().optional(),
  redirectTo: z.string().optional(),
});

export async function loader({ request }: Route.LoaderArgs) {
  await redirectToSetupIfNeeded();
  if (await getUser(request)) throw redirect("/worlds");
  const inst = await getInstance();
  const redirectTo = new URL(request.url).searchParams.get("redirectTo");
  return { allowed: await canRegister(inst.registration, redirectTo), registration: inst.registration, serverName: inst.name };
}

export async function action({ request }: Route.ActionArgs) {
  const t = await getT(request);
  const parsed = Schema.safeParse(Object.fromEntries(await request.formData()));
  if (!parsed.success) return data({ error: t.dyn(parsed.error.issues[0].message) }, { status: 400 });
  const { username, email, password, useCase } = parsed.data;
  const inst = await getInstance();
  if (!(await canRegister(inst.registration, parsed.data.redirectTo))) return data({ error: t("auth.signup.closedError") }, { status: 403 });
  const clash = await db.query.users.findFirst({
    where: or(eq(schema.users.email, email), eq(schema.users.username, username)),
    columns: { email: true },
  });
  if (clash) return data({ error: t(clash.email === email ? "auth.error.emailTaken" : "auth.error.usernameTaken") }, { status: 400 });
  const id = newId();
  await db.insert(schema.users).values({
    id,
    email,
    username,
    passwordHash: await hashPassword(password),
    useCase: useCase || null,
    avatarColor: COLORS[Math.floor(Math.random() * COLORS.length)],
  });
  const to = String(parsed.data.redirectTo ?? "");
  const target = to.startsWith("/") && !to.startsWith("//") ? to : "/worlds?welcome=1";
  return redirect(target, { headers: { "Set-Cookie": await createSession(id) } });
}

export default function Signup({ loaderData, actionData }: Route.ComponentProps) {
  const t = useT();
  const busy = useNavigation().state !== "idle";
  const [params] = useSearchParams();
  if (!loaderData.allowed)
    return (
      <AuthShell>
        <div className="rounded-2xl border border-white/15 bg-white/[0.07] p-5 text-center text-sm text-white/75 backdrop-blur">
          {t(loaderData.registration === "invite" ? "auth.signup.inviteOnly" : "auth.signup.closed", { server: loaderData.serverName })}
        </div>
        <p className="mt-5 text-center text-sm text-white/60">
          {t.rich("auth.signup.haveAccount", {
            link: (
              <Link to="/login" className="text-white hover:underline">
                {t("auth.signup.logIn")}
              </Link>
            ),
          })}
        </p>
      </AuthShell>
    );
  return (
    <AuthShell>
      <Form method="post" className="space-y-3">
        <input type="hidden" name="redirectTo" value={params.get("redirectTo") ?? ""} />
        <AuthInput name="username" placeholder={t("common.username")} autoComplete="username" required autoFocus />
        <AuthInput name="email" type="email" placeholder={t("common.email")} autoComplete="email" required />
        <AuthInput name="password" type="password" placeholder={t("auth.field.newPassword")} autoComplete="new-password" required />
        <Select
          name="useCase"
          defaultValue=""
          mode="dark"
          aria-label={t("auth.signup.useCaseLabel")}
          className="h-11 w-full rounded-xl border border-white/15 bg-white/[0.07] px-4 text-sm text-white/80 outline-none backdrop-blur hover:bg-white/[0.1] light:bg-white/[0.07] light:hover:bg-white/[0.1]"
        >
          <option value="">{t("auth.signup.useCase")}</option>
          <option value="writer">{t("auth.signup.useCaseWriter")}</option>
          <option value="gm">{t("auth.signup.useCaseGm")}</option>
          <option value="gamedev">{t("auth.signup.useCaseGamedev")}</option>
          <option value="hobby">{t("auth.signup.useCaseHobby")}</option>
        </Select>
        {actionData?.error && <p className="text-center text-sm text-rose-300">{actionData.error}</p>}
        <button
          disabled={busy}
          className="h-11 w-full rounded-xl bg-white text-sm font-medium text-neutral-900 transition hover:bg-white/90 disabled:opacity-60"
        >
          {busy ? t("auth.signup.submitting") : t("auth.signup.submit")}
        </button>
      </Form>
      <p className="mt-5 text-center text-sm text-white/60">
        {t.rich("auth.signup.alreadyBuilding", {
          link: (
            <Link to="/login" className="text-white hover:underline">
              {t("auth.signup.logIn")}
            </Link>
          ),
        })}
      </p>
    </AuthShell>
  );
}
