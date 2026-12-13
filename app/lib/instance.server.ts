import { count, eq, sql } from "drizzle-orm";
import { redirect } from "react-router";
import type { Registration } from "~/db/schema";
import { requireUser } from "./auth.server";
import { db, schema } from "./db.server";

const ID = "default";

export async function getInstance() {
  const row = await db.query.instance.findFirst({ where: eq(schema.instance.id, ID) });
  return row ?? { id: ID, name: "Throughline", registration: "invite" as Registration, demoLogin: true, setupAt: null as Date | null, createdAt: new Date() };
}

export async function saveInstance(patch: Partial<{ name: string; registration: Registration; demoLogin: boolean; setupAt: Date }>) {
  await db
    .insert(schema.instance)
    .values({ id: ID, ...patch })
    .onConflictDoUpdate({ target: schema.instance.id, set: patch });
}

/**
 * A fresh instance (no accounts yet) goes through /setup first.
 * Existing installs without an admin get their oldest account promoted, so someone can manage the server.
 */
export async function needsSetup() {
  const [{ n }] = await db.select({ n: count() }).from(schema.users);
  if (n === 0) return true;
  await db.execute(
    sql`UPDATE users SET is_admin = true WHERE id = (SELECT id FROM users ORDER BY created_at LIMIT 1) AND NOT EXISTS (SELECT 1 FROM users WHERE is_admin)`,
  );
  return false;
}

export async function redirectToSetupIfNeeded() {
  if (await needsSetup()) throw redirect("/setup");
}

/** May someone create an account right now? Invite-only servers accept real invite links. */
export async function canRegister(registration: Registration, redirectTo: string | null | undefined) {
  if (registration === "open") return true;
  if (registration === "closed") return false;
  const token = redirectTo?.match(/^\/invite\/([^/?#]+)/)?.[1];
  if (!token) return false;
  return !!(await db.query.invites.findFirst({ where: eq(schema.invites.id, token), columns: { id: true } }));
}

export async function requireAdmin(request: Request) {
  const user = await requireUser(request);
  if (!user.isAdmin) throw new Response("Only instance admins can open this page.", { status: 403 });
  return user;
}
