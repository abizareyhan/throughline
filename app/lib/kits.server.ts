import { eq, inArray } from "drizzle-orm";
import { db, schema } from "./db.server";
import { newId } from "./ids";
import type { StarterKit } from "./kits";
import type { PropertyDef } from "./types";

type Db = typeof db;
type Tx = Db | Parameters<Parameters<Db["transaction"]>[0]>[0];

/**
 * Add a starter kit to a world: its types (two passes so card-reference properties can target type ids),
 * relationship types and tools. Types/relationships whose name already exists are skipped, never changed.
 */
export async function applyKit(
  tx: Tx,
  worldId: string,
  kit: StarterKit,
  opts: { typeKeys?: Set<string> | null; relationships?: boolean; tools?: boolean } = {},
) {
  const existing = await tx
    .select({ id: schema.cardTypes.id, name: schema.cardTypes.name, parentId: schema.cardTypes.parentId, sort: schema.cardTypes.sort })
    .from(schema.cardTypes)
    .where(eq(schema.cardTypes.worldId, worldId));
  const roots = existing.filter((t) => !t.parentId);
  const byName = new Map(roots.map((t) => [t.name.toLowerCase(), t.id]));

  const chosen = kit.types.filter((t) => (!opts.typeKeys || opts.typeKeys.has(t.key)) && !byName.has(t.name.toLowerCase()));
  // References resolve to a same-name type already in the world, or to a type added now.
  const keyToId = new Map<string, string>();
  for (const t of kit.types) {
    const hit = byName.get(t.name.toLowerCase());
    if (hit) keyToId.set(t.key, hit);
  }
  for (const t of chosen) keyToId.set(t.key, newId());

  let sort = Math.max(-1, ...roots.map((r) => r.sort)) + 1;
  for (const t of chosen) {
    const id = keyToId.get(t.key)!;
    const properties: PropertyDef[] = t.properties.map((p) => ({
      id: newId(),
      name: p.name,
      kind: p.kind,
      icon: p.icon,
      options: p.options,
      targetTypeIds: p.targetKeys?.map((k) => keyToId.get(k)).filter((x): x is string => !!x),
    }));
    await tx.insert(schema.cardTypes).values({
      id,
      worldId,
      name: t.name,
      pluralName: t.pluralName,
      icon: t.icon,
      color: t.color,
      sort: sort++,
      properties,
      template: t.template as unknown as Record<string, unknown>,
      settings: { imageOrientation: t.orientation, siteVisible: true },
    });
    let subSort = 0;
    for (const sub of t.subtypes) {
      await tx.insert(schema.cardTypes).values({
        id: newId(),
        worldId,
        parentId: id,
        name: sub,
        icon: t.icon,
        color: t.color,
        sort: subSort++,
        properties: [],
        template: null,
        settings: { imageOrientation: t.orientation, siteVisible: true },
      });
    }
  }

  let relationships = 0;
  if (opts.relationships !== false && kit.relationships.length) {
    const have = new Set(
      (await tx.select({ name: schema.relationshipTypes.name }).from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, worldId))).map((r) =>
        r.name.toLowerCase(),
      ),
    );
    const add = kit.relationships.filter((r) => !have.has(r.name.toLowerCase()));
    if (add.length)
      await tx.insert(schema.relationshipTypes).values(
        add.map((r) => ({ id: newId(), worldId, name: r.name, inverseName: r.inverseName ?? null, icon: r.icon, color: r.color, lineStyle: r.lineStyle ?? "solid" })),
      );
    relationships = add.length;
  }

  if (opts.tools && kit.tools.length) {
    const tools = await tx.select({ id: schema.tools.id }).from(schema.tools).where(inArray(schema.tools.slug, kit.tools));
    const installed = new Set((await tx.select({ toolId: schema.worldTools.toolId }).from(schema.worldTools).where(eq(schema.worldTools.worldId, worldId))).map((r) => r.toolId));
    const add = tools.filter((t) => !installed.has(t.id));
    if (add.length) await tx.insert(schema.worldTools).values(add.map((t) => ({ worldId, toolId: t.id })));
  }

  return { types: chosen.length, relationships };
}
