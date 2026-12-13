import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db, schema } from "./db.server";
import { buildNameMatcher, deriveLinks, type NameIndexEntry } from "./derive";
import { datePos, dateEndPos, linksDuring, type EpochDate } from "./epochs";
import { worldEpochIndex } from "./epochs.server";
import type { PropertyEntry } from "./types";

const cache = new Map<string, { at: number; entries: NameIndexEntry[] }>();

/** Card names + aliases for a world (cached briefly; invalidated on title changes). */
export async function nameIndex(worldId: string): Promise<NameIndexEntry[]> {
  const hit = cache.get(worldId);
  if (hit && Date.now() - hit.at < 5000) return hit.entries;
  const rows = await db
    .select({ id: schema.documents.id, title: schema.documents.title, aliases: schema.documents.aliases })
    .from(schema.documents)
    .where(and(eq(schema.documents.worldId, worldId), eq(schema.documents.kind, "card"), isNull(schema.documents.archivedAt)));
  cache.set(worldId, { at: Date.now(), entries: rows });
  return rows;
}

export function invalidateNameIndex(worldId: string) {
  cache.delete(worldId);
}

export async function recomputeLinks(doc: {
  id: string;
  worldId: string;
  kind: string;
  content: Record<string, unknown>;
  contentText: string;
  properties: PropertyEntry[];
}) {
  const [world, epochs] = await Promise.all([
    db.query.worlds.findFirst({ where: eq(schema.worlds.id, doc.worldId), columns: { preferences: true } }),
    worldEpochIndex(doc.worldId),
  ]);
  const matcher = world?.preferences?.autoLink !== false ? buildNameMatcher(await nameIndex(doc.worldId)) : null;
  const derived = deriveLinks({ ...doc, autoLinkMatcher: matcher, epochs });

  // Only keep links whose endpoints exist in this world.
  const ids = [...new Set(derived.flatMap((l) => [l.sourceId ?? doc.id, l.targetId]))];
  const existing = ids.length
    ? new Set(
        (
          await db
            .select({ id: schema.documents.id })
            .from(schema.documents)
            .where(and(eq(schema.documents.worldId, doc.worldId), inArray(schema.documents.id, ids)))
        ).map((r) => r.id),
      )
    : new Set<string>();
  // "" = no period (the columns are part of the key). An epoch ID or date token like @2014-08-15 is kept; deleted periods count as none.
  const epochId = (id: string | null | undefined) => (id && (epochs.byId.has(id) || id.startsWith("@")) ? id : "");

  const rows = derived
    .filter((l) => existing.has(l.targetId) && existing.has(l.sourceId ?? doc.id))
    .map((l) => ({
      worldId: doc.worldId,
      originId: doc.id,
      sourceId: l.sourceId ?? doc.id,
      targetId: l.targetId,
      kind: l.kind,
      label: l.label ?? "",
      sinceEpochId: epochId(l.sinceEpochId),
      untilEpochId: epochId(l.untilEpochId),
    }));

  await db.transaction(async (tx) => {
    await tx.delete(schema.links).where(eq(schema.links.originId, doc.id));
    if (rows.length) await tx.insert(schema.links).values(rows).onConflictDoNothing();
  });
}

/** The key stores "" for "no period"; the API speaks null. */
const withEpochs = <T extends { sinceEpochId: string; untilEpochId: string }>(rows: T[]) =>
  rows.map((r) => ({ ...r, sinceEpochId: r.sinceEpochId || null, untilEpochId: r.untilEpochId || null }));

/** Backlinks for a document: who mentions / references / places it. */
export async function backlinks(worldId: string, docId: string) {
  return withEpochs(await db
    .select({
      originId: schema.links.originId,
      sourceId: schema.links.sourceId,
      kind: schema.links.kind,
      label: schema.links.label,
      sinceEpochId: schema.links.sinceEpochId,
      untilEpochId: schema.links.untilEpochId,
      title: schema.documents.title,
      originKind: schema.documents.kind,
      storyId: sql<string | null>`${schema.documents.meta}->>'storyId'`,
    })
    .from(schema.links)
    .innerJoin(schema.documents, eq(schema.documents.id, schema.links.originId))
    .where(and(eq(schema.links.worldId, worldId), eq(schema.links.targetId, docId), isNull(schema.documents.archivedAt))));
}

/**
 * Graph data for the world web. Edges carry their periods (`sinceEpochId`/`untilEpochId`); with `atDate`
 * only the edges in effect at some point of that date are returned (a year, month or day — app/lib/epochs.ts).
 */
export async function worldGraph(
  worldId: string,
  opts: { includeTrees?: boolean; includePlacements?: boolean; atDate?: EpochDate | null; includeProperties?: boolean } = {},
) {
  const nodes = await db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      typeId: schema.documents.typeId,
      coverUrl: schema.documents.coverUrl,
      kind: schema.documents.kind,
      ...(opts.includeProperties ? { properties: schema.documents.properties } : {}),
    })
    .from(schema.documents)
    .where(
      and(
        eq(schema.documents.worldId, worldId),
        inArray(schema.documents.kind, opts.includePlacements ? ["card", "map", "canvas", "timeline", "dialogue", "chat", "tree"] : ["card"]),
        isNull(schema.documents.archivedAt),
      ),
    );
  const cardIds = new Set(nodes.map((n) => n.id));
  const allowed = new Set<string>(["mention", "property"]);
  if (opts.includeTrees !== false) allowed.add("tree");
  if (opts.includePlacements) ["canvas", "map", "timeline", "dialogue", "chat"].forEach((k) => allowed.add(k));
  let edges = withEpochs(
    await db
      .selectDistinct({
        source: schema.links.sourceId,
        target: schema.links.targetId,
        kind: schema.links.kind,
        label: schema.links.label,
        sinceEpochId: schema.links.sinceEpochId,
        untilEpochId: schema.links.untilEpochId,
      })
      .from(schema.links)
      .where(eq(schema.links.worldId, worldId))
  ).filter((e) => allowed.has(e.kind) && cardIds.has(e.source) && cardIds.has(e.target));
  if (opts.atDate) edges = linksDuring(edges, { start: datePos(opts.atDate), end: dateEndPos(opts.atDate) }, await worldEpochIndex(worldId));
  return { nodes, edges };
}

/**
 * When each card happens, according to the world's timeline documents: the earliest start of the (visible)
 * timeline items that include it, as a fractional year (same scale as periods, app/lib/epochs.ts).
 * Timelines with their own calendar are placed by year/month/day as written; month and day are clamped
 * to the 12 × 31 scale, so a 13-month calendar lands its last month at the end of the year.
 */
export async function cardTimelineDates(worldId: string) {
  const docs = await db
    .select({ content: schema.documents.content })
    .from(schema.documents)
    .where(and(eq(schema.documents.worldId, worldId), eq(schema.documents.kind, "timeline"), isNull(schema.documents.archivedAt)));
  const out: Record<string, number> = {};
  for (const d of docs) {
    const items = (d.content as { items?: Record<string, unknown> } | null)?.items;
    for (const raw of Object.values(items ?? {})) {
      const it = raw as { start?: { year?: unknown; month?: unknown; day?: unknown }; cardIds?: unknown; hidden?: unknown } | null;
      if (!it || it.hidden || !Array.isArray(it.cardIds) || typeof it.start?.year !== "number" || !Number.isFinite(it.start.year)) continue;
      const pos = datePos({
        year: it.start.year,
        month: typeof it.start.month === "number" ? it.start.month : undefined,
        day: typeof it.start.day === "number" ? it.start.day : undefined,
      });
      for (const id of it.cardIds) if (typeof id === "string" && !(out[id] <= pos)) out[id] = pos;
    }
  }
  return out;
}

