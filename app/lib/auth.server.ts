import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { and, eq, gt } from "drizzle-orm";
import { createCookie, redirect } from "react-router";
import type { Role, User, World } from "~/db/schema";
import { db, schema } from "./db.server";
import { newToken } from "./ids";
import { getEnv, getRuntimeContext } from "./runtime.server";

const scryptAsync = promisify(scrypt) as (pw: string, salt: Buffer, keylen: number) => Promise<Buffer>;
const SESSION_DAYS = 30;

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await scryptAsync(password, salt, 64);
  return `scrypt$${salt.toString("hex")}$${key.toString("hex")}`;
}

export async function verifyPassword(password: string, stored: string) {
  const [algo, saltHex, keyHex] = stored.split("$");
  if (algo !== "scrypt" || !saltHex || !keyHex) return false;
  const expected = Buffer.from(keyHex, "hex");
  const actual = await scryptAsync(password, Buffer.from(saltHex, "hex"), expected.length);
  return timingSafeEqual(expected, actual);
}

function getSessionCookie() {
  return createCookie("lf_session", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: getEnv("NODE_ENV") === "production",
    secrets: [getEnv("SESSION_SECRET") ?? "dev-secret"],
    maxAge: 60 * 60 * 24 * SESSION_DAYS,
  });
}

/** Creates a DB session and returns the Set-Cookie header value. */
export async function createSession(userId: string) {
  const id = newToken();
  await db.insert(schema.sessions).values({
    id,
    userId,
    expiresAt: new Date(Date.now() + SESSION_DAYS * 864e5),
  });
  return getSessionCookie().serialize(id);
}

export async function getSessionToken(request: Request): Promise<string | null> {
  const value = await getSessionCookie().parse(request.headers.get("Cookie"));
  return typeof value === "string" ? value : null;
}

export async function userFromToken(token: string | null | undefined): Promise<User | null> {
  if (!token) return null;
  const ctx = getRuntimeContext();
  const key = `user:${token}`;
  if (ctx?.cache?.has(key)) return ctx.cache.get(key) as Promise<User | null>;
  const promise = db
    .select({ user: schema.users })
    .from(schema.sessions)
    .innerJoin(schema.users, eq(schema.users.id, schema.sessions.userId))
    .where(and(eq(schema.sessions.id, token), gt(schema.sessions.expiresAt, new Date())))
    .limit(1)
    .then((rows) => rows[0]?.user ?? null);
  if (ctx) {
    ctx.cache ??= new Map();
    ctx.cache.set(key, promise);
  }
  return promise;
}

export async function getUser(request: Request) {
  return userFromToken(await getSessionToken(request));
}

export async function requireUser(request: Request) {
  const user = await getUser(request);
  if (!user) {
    const url = new URL(request.url);
    const redirectTo = url.pathname + url.search;
    throw redirect(`/login?redirectTo=${encodeURIComponent(redirectTo)}`);
  }
  return user;
}

export async function destroySession(request: Request) {
  const token = await getSessionToken(request);
  if (token) {
    getRuntimeContext()?.cache?.delete(`user:${token}`);
    await db.delete(schema.sessions).where(eq(schema.sessions.id, token));
  }
  return getSessionCookie().serialize("", { maxAge: 0 });
}

// ─── World access ───────────────────────────────────────────────────────────

const ROLE_RANK: Record<Role, number> = { viewer: 0, editor: 1, admin: 2, owner: 3 };

export function roleAtLeast(role: Role | null | undefined, min: Role) {
  return role != null && ROLE_RANK[role] >= ROLE_RANK[min];
}

export const canEdit = (role: Role | null | undefined) => roleAtLeast(role, "editor");

export async function getWorldAccess(userId: string, worldId: string): Promise<{ world: World; role: Role } | null> {
  const ctx = getRuntimeContext();
  const key = `worldAccess:${userId}:${worldId}`;
  if (ctx?.cache?.has(key)) return ctx.cache.get(key) as Promise<{ world: World; role: Role } | null>;
  const promise = db
    .select({ world: schema.worlds, role: schema.worldMembers.role })
    .from(schema.worlds)
    .innerJoin(
      schema.worldMembers,
      and(eq(schema.worldMembers.worldId, schema.worlds.id), eq(schema.worldMembers.userId, userId)),
    )
    .where(eq(schema.worlds.id, worldId))
    .limit(1)
    .then((rows) => rows[0] ?? null);
  if (ctx) {
    ctx.cache ??= new Map();
    ctx.cache.set(key, promise);
  }
  return promise;
}

/** Loads the world for the current user or throws 404/403. */
export async function requireWorld(request: Request, worldId: string, min: Role = "viewer") {
  const user = await requireUser(request);
  const access = await getWorldAccess(user.id, worldId);
  if (!access) throw new Response("World not found", { status: 404 });
  if (!roleAtLeast(access.role, min)) throw new Response("Forbidden", { status: 403 });
  const token = (await getSessionToken(request))!;
  return { user, world: access.world, role: access.role, token };
}
