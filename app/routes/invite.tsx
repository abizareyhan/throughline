import { and, eq } from "drizzle-orm";
import { Form, Link, redirect } from "react-router";
import { AuthShell } from "~/components/AuthShell";
import { useT } from "~/i18n/react";
import { getUser } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import type { Route } from "./+types/invite";

export async function loader({ request, params }: Route.LoaderArgs) {
  const invite = await db.query.invites.findFirst({ where: eq(schema.invites.id, params.token) });
  if (!invite || invite.acceptedAt) return { state: "invalid" as const };
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, invite.worldId), columns: { id: true, name: true } });
  const user = await getUser(request);
  return { state: user ? ("ready" as const) : ("login" as const), worldName: world?.name ?? null, role: invite.role, email: invite.email };
}

export async function action({ request, params }: Route.ActionArgs) {
  const user = await getUser(request);
  if (!user) throw redirect(`/login?redirectTo=/invite/${params.token}`);
  const invite = await db.query.invites.findFirst({ where: eq(schema.invites.id, params.token) });
  if (!invite || invite.acceptedAt) throw redirect("/worlds");
  const existing = await db.query.worldMembers.findFirst({
    where: and(eq(schema.worldMembers.worldId, invite.worldId), eq(schema.worldMembers.userId, user.id)),
  });
  if (!existing) await db.insert(schema.worldMembers).values({ worldId: invite.worldId, userId: user.id, role: invite.role });
  await db.update(schema.invites).set({ acceptedAt: new Date() }).where(eq(schema.invites.id, invite.id));
  throw redirect(`/worlds/${invite.worldId}`);
}

export default function Invite({ loaderData, params }: Route.ComponentProps) {
  const t = useT();
  return (
    <AuthShell>
      <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 text-center backdrop-blur">
        {loaderData.state === "invalid" ? (
          <p className="text-sm text-white/70">{t("auth.invite.invalid")}</p>
        ) : (
          <>
            <p className="text-sm text-white/70">{t("auth.invite.invited")}</p>
            <p className="mt-1 text-xl font-semibold">{loaderData.worldName ?? t("auth.invite.someWorld")}</p>
            <p className="mt-1 text-xs text-white/50">{t("auth.invite.asRole", { role: t.dyn(`role.${loaderData.role}`, undefined, loaderData.role) })}</p>
            {loaderData.state === "login" ? (
              <div className="mt-5 grid gap-2">
                <Link to={`/login?redirectTo=/invite/${params.token}`} className="rounded-xl bg-white py-2.5 text-sm font-medium text-neutral-900">
                  {t("auth.invite.logInToAccept")}
                </Link>
                <Link to={`/signup?redirectTo=/invite/${params.token}`} className="rounded-xl border border-white/15 py-2.5 text-sm">
                  {t("auth.invite.createAccount")}
                </Link>
              </div>
            ) : (
              <Form method="post" className="mt-5">
                <button className="w-full rounded-xl bg-white py-2.5 text-sm font-medium text-neutral-900">{t("auth.invite.accept")}</button>
              </Form>
            )}
          </>
        )}
      </div>
    </AuthShell>
  );
}
