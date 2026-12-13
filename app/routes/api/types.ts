import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { roleAtLeast } from "~/lib/auth.server";
import { kitById } from "~/lib/kits";
import { applyKit } from "~/lib/kits.server";
import { applyDocPatch } from "~/lib/collab.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import type { PropertyDef, PropertyEntry } from "~/lib/types";
import type { Route } from "./+types/types";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const types = await db
    .select()
    .from(schema.cardTypes)
    .where(eq(schema.cardTypes.worldId, world.id))
    .orderBy(asc(schema.cardTypes.sort), asc(schema.cardTypes.name));
  return json({ types });
}

/** Merge a type's property defs into a card's property list (keeps values and ad-hoc props). */
export function syncProps(existing: PropertyEntry[], defs: PropertyDef[]): PropertyEntry[] {
  const byId = new Map(existing.map((p) => [p.id, p]));
  const fromDefs: PropertyEntry[] = defs.map((d) => {
    const prev = byId.get(d.id);
    const keepValue = prev && prev.kind === d.kind;
    return {
      ...d,
      value: keepValue ? prev.value : d.kind === "cards" || d.kind === "tags" ? [] : null,
      // values over time (temporal worlds) survive a type re-sync like the value does
      ...(keepValue && prev.temporal?.length ? { temporal: prev.temporal } : {}),
      // …and so do values per context (app/lib/contexts.ts)
      ...(keepValue && prev.contexts?.length ? { contexts: prev.contexts } : {}),
      fromType: true,
    };
  });
  const defIds = new Set(defs.map((d) => d.id));
  const adHoc = existing.filter((p) => !p.fromType && !defIds.has(p.id));
  return [...fromDefs, ...adHoc];
}

async function typeChain(worldId: string, typeId: string) {
  const all = await db.select().from(schema.cardTypes).where(eq(schema.cardTypes.worldId, worldId));
  const byId = new Map(all.map((t) => [t.id, t]));
  const chain = [];
  let t = byId.get(typeId);
  while (t) {
    chain.unshift(t);
    t = t.parentId ? byId.get(t.parentId) : undefined;
  }
  const descendants = (id: string): string[] => all.filter((x) => x.parentId === id).flatMap((x) => [x.id, ...descendants(x.id)]);
  return { chain, all, descendants };
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world, role } = await worldApi(request, params.worldId, "editor");
  const body = await readBody(request);
  const inWorld = (id: string) => and(eq(schema.cardTypes.id, id), eq(schema.cardTypes.worldId, world.id));

  if (request.method === "POST" && body.intent === "reorder") {
    for (const [i, id] of (body.ids as string[]).entries()) await db.update(schema.cardTypes).set({ sort: i }).where(inWorld(id));
    return json({ ok: true });
  }

  // Add (some of) a starter kit's types and relationship types; existing names are left alone.
  if (request.method === "POST" && body.intent === "import-kit") {
    const kit = kitById(body.kit);
    if (!kit) return fail("Unknown starter kit");
    const keys = Array.isArray(body.keys) ? new Set((body.keys as unknown[]).map(String)) : null;
    const result = await applyKit(db, world.id, kit, { typeKeys: keys, relationships: body.relationships !== false });
    if (body.terms && kit.terms && roleAtLeast(role, "admin")) {
      await db
        .update(schema.worlds)
        .set({ preferences: { ...world.preferences, terms: kit.terms } })
        .where(eq(schema.worlds.id, world.id));
    }
    return json(result);
  }

  if (request.method === "POST") {
    const parent = body.parentId ? await db.query.cardTypes.findFirst({ where: inWorld(body.parentId) }) : null;
    const siblings = await db
      .select({ sort: schema.cardTypes.sort })
      .from(schema.cardTypes)
      .where(and(eq(schema.cardTypes.worldId, world.id), parent ? eq(schema.cardTypes.parentId, parent.id) : isNull(schema.cardTypes.parentId)));
    const nextSort = Math.max(-1, ...siblings.map((s) => s.sort)) + 1;
    const id = newId();
    await db.insert(schema.cardTypes).values({
      id,
      worldId: world.id,
      parentId: parent?.id ?? null,
      name: String(body.name || "New type"),
      pluralName: body.pluralName ?? null,
      icon: body.icon ?? parent?.icon ?? "file-text",
      color: body.color ?? parent?.color ?? "#a78bfa",
      sort: nextSort,
      properties: [],
      settings: parent?.settings ?? { imageOrientation: "portrait", siteVisible: true },
    });
    return json({ id });
  }

  if (request.method === "PATCH") {
    const type = await db.query.cardTypes.findFirst({ where: inWorld(body.id) });
    if (!type) return fail("Not found", 404);
    const set: Record<string, unknown> = {};
    for (const k of ["name", "pluralName", "icon", "color", "sort", "template", "settings"] as const) if (k in body) set[k] = body[k];
    // Type names per content language: { id: { name, pluralName } } (strings only).
    if (body.i18n && typeof body.i18n === "object")
      set.i18n = Object.fromEntries(
        Object.entries(body.i18n as Record<string, Record<string, unknown>>).map(([lang, v]) => [
          lang,
          Object.fromEntries(Object.entries(v ?? {}).filter(([k, x]) => (k === "name" || k === "pluralName") && typeof x === "string" && x.trim())),
        ]),
      );
    if ("parentId" in body && body.parentId !== body.id) set.parentId = body.parentId ?? null;
    if (Array.isArray(body.properties)) {
      set.properties = (body.properties as PropertyDef[]).map((p) => ({ ...p, id: p.id || newId() }));
    }
    if (Object.keys(set).length > 0) {
      await db.update(schema.cardTypes).set(set).where(inWorld(body.id));
    }

    // Sync property definitions to every card of this type and its subtypes.
    if (body.syncProperties) {
      const { descendants } = await typeChain(world.id, body.id);
      const typeIds = [body.id, ...descendants(body.id)];
      const cards = await db
        .select({ id: schema.documents.id, typeId: schema.documents.typeId, properties: schema.documents.properties })
        .from(schema.documents)
        .where(and(eq(schema.documents.worldId, world.id), inArray(schema.documents.typeId, typeIds)));
      for (const card of cards) {
        const { chain } = await typeChain(world.id, card.typeId!);
        const defs = chain.flatMap((t) => (t.id === body.id ? (set.properties as PropertyDef[]) ?? t.properties : t.properties));
        await applyDocPatch(card.id, { meta: { properties: syncProps(card.properties ?? [], defs) } });
      }
      return json({ ok: true, synced: cards.length });
    }
    return json({ ok: true });
  }

  if (request.method === "DELETE") {
    const type = await db.query.cardTypes.findFirst({ where: inWorld(body.id) });
    if (!type) return fail("Not found", 404);
    const { descendants } = await typeChain(world.id, type.id);
    const ids = [type.id, ...descendants(type.id)];
    await db
      .update(schema.documents)
      .set({ typeId: type.parentId })
      .where(and(eq(schema.documents.worldId, world.id), inArray(schema.documents.typeId, ids)));
    await db.delete(schema.cardTypes).where(and(eq(schema.cardTypes.worldId, world.id), inArray(schema.cardTypes.id, ids)));
    return json({ ok: true });
  }
  return fail("Unsupported", 405);
}
