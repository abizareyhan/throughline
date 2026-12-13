import { and, count, eq, isNull, ne } from "drizzle-orm";
import type { Role } from "~/db/schema";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { roleAtLeast } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { newToken } from "~/lib/ids";
import { limitsEnforced, limitsFor } from "~/lib/plans";
import type { Route } from "./+types/members";

const ROLES: Role[] = ["viewer", "editor", "admin"];

export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const members = await db
    .select({
      userId: schema.users.id,
      username: schema.users.username,
      email: schema.users.email,
      avatarColor: schema.users.avatarColor,
      role: schema.worldMembers.role,
    })
    .from(schema.worldMembers)
    .innerJoin(schema.users, eq(schema.users.id, schema.worldMembers.userId))
    .where(eq(schema.worldMembers.worldId, world.id));
  const invites = await db
    .select()
    .from(schema.invites)
    .where(and(eq(schema.invites.worldId, world.id), isNull(schema.invites.acceptedAt)));
  const owner = await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } });
  const limits = limitsFor(owner?.plan);
  return json({ members, invites, limit: limits.collaborators, rolesEnabled: limits.roles || !limitsEnforced() });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world, role: myRole } = await worldApi(request, params.worldId, "admin");
  const body = await readBody(request);

  if (request.method === "POST") {
    const email = String(body.email ?? "").trim().toLowerCase();
    if (!email.includes("@")) return fail("Enter an email address");
    const role: Role = ROLES.includes(body.role) ? body.role : "editor";
    if (limitsEnforced()) {
      const owner = await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } });
      const [{ n }] = await db.select({ n: count() }).from(schema.worldMembers).where(and(eq(schema.worldMembers.worldId, world.id), ne(schema.worldMembers.role, "owner")));
      const [{ p }] = await db.select({ p: count() }).from(schema.invites).where(and(eq(schema.invites.worldId, world.id), isNull(schema.invites.acceptedAt)));
      const limit = limitsFor(owner?.plan).collaborators;
      if (n + p >= limit) return fail(limit === 0 ? "Collaborators need a paid plan." : `Your plan allows ${limit} collaborator(s).`, 402);
    }
    const id = newToken();
    await db.insert(schema.invites).values({ id, worldId: world.id, email, role });
    // No email is sent: the inviter shares the link themselves.
    return json({ id, link: `/invite/${id}` });
  }

  if (request.method === "PATCH") {
    const role: Role = ROLES.includes(body.role) ? body.role : "editor";
    const target = await db.query.worldMembers.findFirst({ where: and(eq(schema.worldMembers.worldId, world.id), eq(schema.worldMembers.userId, body.userId)) });
    if (!target || target.role === "owner") return fail("Can't change that member");
    if (role === "admin" && !roleAtLeast(myRole, "owner")) return fail("Only the owner can make admins", 403);
    await db.update(schema.worldMembers).set({ role }).where(and(eq(schema.worldMembers.worldId, world.id), eq(schema.worldMembers.userId, body.userId)));
    return json({ ok: true });
  }

  if (request.method === "DELETE") {
    if (body.inviteId) {
      await db.delete(schema.invites).where(and(eq(schema.invites.id, body.inviteId), eq(schema.invites.worldId, world.id)));
      return json({ ok: true });
    }
    const target = await db.query.worldMembers.findFirst({ where: and(eq(schema.worldMembers.worldId, world.id), eq(schema.worldMembers.userId, body.userId)) });
    if (!target || target.role === "owner") return fail("Can't remove the owner");
    await db.delete(schema.worldMembers).where(and(eq(schema.worldMembers.worldId, world.id), eq(schema.worldMembers.userId, body.userId)));
    return json({ ok: true });
  }
  return fail("Unsupported", 405);
}
