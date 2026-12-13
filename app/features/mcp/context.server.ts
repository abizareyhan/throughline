// Per-call context for MCP tools: who is calling, with which token restrictions, plus the access guards
// every tool uses (world role + token scope + optional world restriction).
import { eq } from "drizzle-orm";
import type { ApiTokenScope, Doc, DocKind, Role, User } from "~/db/schema";
import { getWorldAccess, roleAtLeast } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";

export interface McpContext {
  user: User;
  /** "write" implies "read". */
  scope: ApiTokenScope;
  /** Token restricted to a single world (null = every world the user belongs to). */
  worldId: string | null;
  tokenId: string | null;
  /** Absolute origin used for media links (e.g. https://lore.example.com). */
  baseUrl: string;
}

/** A user-facing tool failure (returned to the client as an MCP tool error, not a protocol error). */
export class ToolError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ToolError";
  }
}

export function fail(message: string): never {
  throw new ToolError(message);
}

export function assertWrite(ctx: McpContext) {
  if (ctx.scope !== "write") fail('This token is read-only (scope "read"). Create a token with the "write" scope under Account settings → MCP & API tokens.');
}

/**
 * World guard. Roles: viewer = read, editor = content writes, admin/owner = world settings, wiki, members.
 * Mirrors the checks in app/routes/api/*.ts.
 */
export async function worldFor(ctx: McpContext, worldId: string, min: Role = "viewer", write = false) {
  if (ctx.worldId && ctx.worldId !== worldId) fail(`This token is restricted to world ${ctx.worldId}.`);
  if (write) assertWrite(ctx);
  const access = await getWorldAccess(ctx.user.id, worldId);
  if (!access) fail(`World ${worldId} not found (or you are not a member). Use list_worlds to see your worlds.`);
  if (!roleAtLeast(access.role, min)) fail(`This needs the ${min} role in “${access.world.name}”; your role is ${access.role}.`);
  return access;
}

type DocRow = Omit<Doc, "yState">;

/** Document guard: loads the document (without its Yjs state) and checks access to its world. */
export async function docFor(ctx: McpContext, docId: string, min: Role = "viewer", write = false, kinds?: DocKind[] | string[]) {
  const doc = (await db.query.documents.findFirst({ where: eq(schema.documents.id, docId), columns: { yState: false } })) as DocRow | undefined;
  if (!doc) fail(`Document ${docId} not found.`);
  const access = await worldFor(ctx, doc.worldId, min, write);
  if (kinds && !(kinds as string[]).includes(doc.kind)) fail(`Document ${docId} is a ${doc.kind}, expected ${(kinds as string[]).join(" or ")}.`);
  return { ...access, doc };
}

export const actorOf = (ctx: McpContext, worldId: string) => ({ worldId, userId: ctx.user.id, plan: ctx.user.plan });
