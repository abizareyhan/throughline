// Temporal periods (server): listing, and forgetting a deleted period in the documents that use it.
import { and, asc, eq, or, sql } from "drizzle-orm";
import { db, schema } from "./db.server";
import { epochIndex, type Epoch } from "./epochs";
import { withContext } from "./contexts";
import type { PropertyEntry, TemporalValue } from "./types";

const COLUMNS = {
  id: schema.epochs.id,
  name: schema.epochs.name,
  startYear: schema.epochs.startYear,
  startMonth: schema.epochs.startMonth,
  startDay: schema.epochs.startDay,
  endYear: schema.epochs.endYear,
  endMonth: schema.epochs.endMonth,
  endDay: schema.epochs.endDay,
  color: schema.epochs.color,
  sort: schema.epochs.sort,
};

/** A world's periods in manual order (then by start year). */
export async function listEpochs(worldId: string): Promise<Epoch[]> {
  return db.select(COLUMNS).from(schema.epochs).where(eq(schema.epochs.worldId, worldId)).orderBy(asc(schema.epochs.sort), asc(schema.epochs.startYear));
}

export async function worldEpochIndex(worldId: string) {
  return epochIndex(await listEpochs(worldId));
}

/**
 * Delete a period. Its derived link rows go with it; tree relationships and card property
 * overrides that used it are rewritten live (a relationship tied to it becomes timeless on that side, a
 * property override starting in it is dropped) — which re-derives their links.
 */
export async function forgetEpoch(worldId: string, epochId: string) {
  await db.transaction(async (tx) => {
    await tx.delete(schema.epochs).where(and(eq(schema.epochs.id, epochId), eq(schema.epochs.worldId, worldId)));
    await tx.delete(schema.links).where(and(eq(schema.links.worldId, worldId), or(eq(schema.links.sinceEpochId, epochId), eq(schema.links.untilEpochId, epochId))));
  });
  // lazy: collab.server → links.server → this module would otherwise be an import cycle
  const { applyDocPatch } = await import("./collab.server");
  const like = `%${epochId}%`;
  const D = schema.documents;
  const [trees, cards] = await Promise.all([
    db.select({ id: D.id, content: D.content }).from(D).where(and(eq(D.worldId, worldId), eq(D.kind, "tree"), sql`${D.content}::text like ${like}`)),
    db.select({ id: D.id, properties: D.properties }).from(D).where(and(eq(D.worldId, worldId), eq(D.kind, "card"), sql`${D.properties}::text like ${like}`)),
  ]);
  for (const t of trees) {
    const edges: Record<string, Record<string, null>> = {};
    for (const e of Object.values((t.content?.edges ?? {}) as Record<string, { id: string; sinceEpochId?: string | null; untilEpochId?: string | null }>)) {
      const set: Record<string, null> = {};
      if (e.sinceEpochId === epochId) set.sinceEpochId = null;
      if (e.untilEpochId === epochId) set.untilEpochId = null;
      if (Object.keys(set).length) edges[e.id] = set;
    }
    if (Object.keys(edges).length) await applyDocPatch(t.id, { data: { edges }, mergeItems: true });
  }
  for (const c of cards) {
    let changed = false;
    const uses = (list?: TemporalValue[]) => !!list?.some((o) => o.sinceEpochId === epochId || o.untilEpochId === epochId);
    const strip = (list: TemporalValue[]) => list.filter((o) => o.sinceEpochId !== epochId).map((o) => (o.untilEpochId === epochId ? { ...o, untilEpochId: null } : o));
    const properties = (c.properties ?? []).map((p: PropertyEntry) => {
      // the default timeline and every context's own timeline (app/lib/contexts.ts)
      if (!uses(p.temporal) && !p.contexts?.some((x) => uses(x.temporal))) return p;
      changed = true;
      let next: PropertyEntry = p.temporal ? { ...p, temporal: strip(p.temporal) } : p;
      for (const x of p.contexts ?? []) if (uses(x.temporal)) next = withContext(next, x.contextId, { ...x, temporal: strip(x.temporal!) });
      return next;
    });
    if (changed) await applyDocPatch(c.id, { meta: { properties } });
  }
}
