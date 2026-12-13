// Personal access tokens for MCP / API clients.
// Only a sha256 hash is stored; the token is shown once at creation. Scope "write" implies "read".
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import { data } from "react-router";
import type { ApiTokenScope, User } from "~/db/schema";
import { getWorldAccess } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { newId, newToken } from "~/lib/ids";

export const TOKEN_PREFIX = "lf_";
const T = schema.apiTokens;

export const hashToken = (token: string) => createHash("sha256").update(token.trim()).digest("hex");

export interface ApiTokenInfo {
  id: string;
  name: string;
  prefix: string;
  scope: ApiTokenScope;
  worldId: string | null;
  worldName: string | null;
  lastUsedAt: string | null;
  expiresAt: string | null;
  createdAt: string;
  expired: boolean;
}

export async function createApiToken(
  userId: string,
  input: { name: string; scope: ApiTokenScope; worldId?: string | null; expiresInDays?: number | null },
) {
  const token = `${TOKEN_PREFIX}${newToken()}`;
  const id = newId();
  const days = input.expiresInDays && input.expiresInDays > 0 ? Math.min(input.expiresInDays, 3650) : null;
  await db.insert(T).values({
    id,
    userId,
    name: input.name.trim().slice(0, 80) || "MCP token",
    tokenHash: hashToken(token),
    prefix: token.slice(0, TOKEN_PREFIX.length + 6),
    scope: input.scope === "write" ? "write" : "read",
    worldId: input.worldId || null,
    expiresAt: days ? new Date(Date.now() + days * 864e5) : null,
  });
  return { id, token };
}

export async function listApiTokens(userId: string): Promise<ApiTokenInfo[]> {
  const rows = await db
    .select({ t: T, worldName: schema.worlds.name })
    .from(T)
    .leftJoin(schema.worlds, eq(schema.worlds.id, T.worldId))
    .where(eq(T.userId, userId))
    .orderBy(desc(T.createdAt));
  const now = Date.now();
  return rows.map(({ t, worldName }) => ({
    id: t.id,
    name: t.name,
    prefix: t.prefix,
    scope: t.scope,
    worldId: t.worldId,
    worldName: worldName ?? null,
    lastUsedAt: t.lastUsedAt?.toISOString() ?? null,
    expiresAt: t.expiresAt?.toISOString() ?? null,
    createdAt: t.createdAt.toISOString(),
    expired: !!t.expiresAt && t.expiresAt.getTime() < now,
  }));
}

export async function revokeApiToken(userId: string, id: string) {
  await db.delete(T).where(and(eq(T.id, id), eq(T.userId, userId)));
}

const lastTouch = new Map<string, number>();

/** Resolve a raw bearer token to its user + restrictions (null when unknown or expired). */
export async function verifyApiToken(raw: string | null | undefined) {
  const token = raw?.trim();
  if (!token || !token.startsWith(TOKEN_PREFIX) || token.length > 200) return null;
  const rows = await db
    .select({ t: T, user: schema.users })
    .from(T)
    .innerJoin(schema.users, eq(schema.users.id, T.userId))
    .where(eq(T.tokenHash, hashToken(token)))
    .limit(1);
  const hit = rows[0];
  if (!hit) return null;
  if (hit.t.expiresAt && hit.t.expiresAt.getTime() < Date.now()) return null;
  // lastUsedAt at most once a minute per token (no write on every call).
  const now = Date.now();
  if ((lastTouch.get(hit.t.id) ?? 0) < now - 60_000) {
    lastTouch.set(hit.t.id, now);
    await db.update(T).set({ lastUsedAt: new Date(now) }).where(eq(T.id, hit.t.id));
  }
  return { user: hit.user, tokenId: hit.t.id, scope: hit.t.scope, worldId: hit.t.worldId };
}

/** Bearer token from an Authorization header. */
export function bearer(request: Request) {
  const h = request.headers.get("authorization") ?? "";
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m ? m[1].trim() : null;
}

/** Account settings form intents: "token-create" and "token-revoke". */
export async function tokenAction(user: User, form: FormData) {
  const intent = form.get("intent");
  if (intent === "token-revoke") {
    await revokeApiToken(user.id, String(form.get("id") ?? ""));
    return { ok: true, error: null, token: null };
  }
  const name = String(form.get("name") ?? "").trim();
  if (!name) return data({ ok: false, error: "Give the token a name (e.g. “Claude Desktop”).", token: null }, { status: 400 });
  const scope = form.get("scope") === "write" ? "write" : "read";
  const worldId = String(form.get("worldId") ?? "") || null;
  if (worldId && !(await getWorldAccess(user.id, worldId))) return data({ ok: false, error: "Unknown world.", token: null }, { status: 400 });
  const expiresInDays = Number(form.get("expiresInDays") ?? 0) || null;
  const { token } = await createApiToken(user.id, { name, scope, worldId, expiresInDays });
  return { ok: true, error: null, token: { name, value: token } };
}
