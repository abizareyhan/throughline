// Property contexts (server): listing, creating by name, and forgetting a deleted context in the cards that use it.
import { and, asc, eq, sql } from "drizzle-orm";
import { CONTEXT_COLORS, cardContextIds, withoutContext, type PropContext } from "./contexts";
import { db, schema } from "./db.server";
import { newId } from "./ids";
import type { PropertyEntry } from "./types";

const C = schema.contexts;
const COLUMNS = { id: C.id, name: C.name, color: C.color, sort: C.sort };

export async function listContexts(worldId: string): Promise<PropContext[]> {
  return db.select(COLUMNS).from(C).where(eq(C.worldId, worldId)).orderBy(asc(C.sort), asc(C.name));
}

export const cleanContextName = (v: unknown) => (typeof v === "string" ? v.trim().replace(/\s+/g, " ").slice(0, 80) : "");

/** The context with this name (case-insensitive), created when missing. */
export async function ensureContext(worldId: string, name: string, existing?: PropContext[]): Promise<{ context: PropContext; created: boolean }> {
  const all = existing ?? (await listContexts(worldId));
  const clean = cleanContextName(name);
  const hit = all.find((c) => c.name.toLowerCase() === clean.toLowerCase());
  if (hit) return { context: hit, created: false };
  const context: PropContext = {
    id: newId(),
    name: clean || "Context",
    color: CONTEXT_COLORS[all.length % CONTEXT_COLORS.length],
    sort: Math.max(-1, ...all.map((c) => c.sort)) + 1,
  };
  await db.insert(C).values({ ...context, worldId });
  all.push(context);
  return { context, created: true };
}

/**
 * Delete a context: it leaves every card's list (`meta.contexts`) and every property's values for it go —
 * rewritten live through the collab server, like a deleted period (app/lib/epochs.server.ts).
 */
export async function forgetContext(worldId: string, contextId: string) {
  await db.delete(C).where(and(eq(C.id, contextId), eq(C.worldId, worldId)));
  // lazy: collab.server → links.server → … would otherwise be an import cycle
  const { applyDocPatch } = await import("./collab.server");
  const D = schema.documents;
  const like = `%${contextId}%`;
  const cards = await db
    .select({ id: D.id, properties: D.properties, meta: D.meta })
    .from(D)
    .where(and(eq(D.worldId, worldId), eq(D.kind, "card"), sql`(${D.properties}::text like ${like} or ${D.meta}::text like ${like})`));
  for (const c of cards) {
    const ids = cardContextIds(c.meta);
    const props = (c.properties ?? []) as PropertyEntry[];
    const used = props.some((p) => p.contexts?.some((x) => x.contextId === contextId));
    const meta: Record<string, unknown> = {};
    if (used) meta.properties = props.map((p) => withoutContext(p, contextId));
    if (ids.includes(contextId)) meta.contexts = ids.filter((id) => id !== contextId);
    if (Object.keys(meta).length) await applyDocPatch(c.id, { meta });
  }
}

/**
 * Merge `fromId` into `intoId`: cards listing `fromId` list `intoId` instead, and property values move over
 * (values already set in `intoId` win). Then `fromId` is deleted.
 */
export async function mergeContext(worldId: string, fromId: string, intoId: string) {
  const { applyDocPatch } = await import("./collab.server");
  const D = schema.documents;
  const like = `%${fromId}%`;
  const cards = await db
    .select({ id: D.id, properties: D.properties, meta: D.meta })
    .from(D)
    .where(and(eq(D.worldId, worldId), eq(D.kind, "card"), sql`(${D.properties}::text like ${like} or ${D.meta}::text like ${like})`));
  for (const c of cards) {
    const ids = cardContextIds(c.meta);
    const props = (c.properties ?? []) as PropertyEntry[];
    const meta: Record<string, unknown> = {};
    if (ids.includes(fromId)) meta.contexts = [...new Set(ids.map((id) => (id === fromId ? intoId : id)))];
    if (props.some((p) => p.contexts?.some((x) => x.contextId === fromId)))
      meta.properties = props.map((p) => {
        const from = p.contexts?.find((x) => x.contextId === fromId);
        if (!from) return p;
        const into = p.contexts?.find((x) => x.contextId === intoId);
        const rest = (p.contexts ?? []).filter((x) => x.contextId !== fromId && x.contextId !== intoId);
        const merged = {
          contextId: intoId,
          ...(into?.value !== undefined ? { value: into.value } : from.value !== undefined ? { value: from.value } : {}),
          temporal: [...(into?.temporal ?? []), ...(from.temporal ?? []).filter((o) => !into?.temporal?.some((x) => x.sinceEpochId === o.sinceEpochId))],
        };
        if (!merged.temporal.length) delete (merged as { temporal?: unknown }).temporal;
        return { ...p, contexts: [...rest, merged] };
      });
    if (Object.keys(meta).length) await applyDocPatch(c.id, { meta });
  }
  await forgetContext(worldId, fromId);
}
