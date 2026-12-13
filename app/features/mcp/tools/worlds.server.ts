// Worlds, starter kits, types, relationship types and folders.
import { and, asc, eq, inArray, isNull } from "drizzle-orm";
import { z } from "zod";
import { syncProps } from "~/routes/api/types";
import { applyDocPatch } from "~/lib/collab.server";
import { db, schema } from "~/lib/db.server";
import { newId, slugify } from "~/lib/ids";
import { KITS, kitById } from "~/lib/kits";
import { applyKit } from "~/lib/kits.server";
import { invalidateNameIndex } from "~/lib/links.server";
import { TERM_KEYS, type TermOverrides } from "~/lib/terms";
import { storage } from "~/lib/storage.server";
import { THEME_PRESETS } from "~/lib/themes";
import { COVER_SHAPES, type PropertyDef, type PropertyKind } from "~/lib/types";
import { createWorld, listWorldsForUser } from "~/lib/world.server";
import { fail, worldFor } from "../context.server";
import { defineTool } from "../registry.server";
import { loadTypes, serializeType, worldOverview } from "../read.server";
import { appUrl, loadNames, mdToDoc } from "../util.server";

const worldId = z.string().describe("World id (see list_worlds).");
const PROPERTY_KINDS = ["text", "number", "card", "cards", "tags", "date", "select", "url", "boolean"] as const;
const propDef = z.object({
  name: z.string().min(1),
  kind: z.enum(PROPERTY_KINDS).describe("card = one card reference, cards = several, tags = list of strings, select = one of `options`."),
  options: z.array(z.string()).optional().describe("select: allowed values."),
  targetTypes: z.array(z.string()).optional().describe("card/cards: restrict the picker to these types (names or ids)."),
  icon: z.string().optional().describe("lucide icon name, kebab-case."),
  precision: z.enum(["year", "month", "day", "hour"]).optional().describe("date: default precision (year, month, day, hour)."),
  placeholder: z.string().optional().describe("custom placeholder text."),
});
const templateBlock = z.union([z.string(), z.object({ title: z.string(), markdown: z.string().optional() })]);

function toDefs(input: z.infer<typeof propDef>[], existing: PropertyDef[], types: Awaited<ReturnType<typeof loadTypes>>): PropertyDef[] {
  return input.map((p) => {
    const prev = existing.find((e) => e.name.trim().toLowerCase() === p.name.trim().toLowerCase());
    return {
      id: prev?.id ?? newId(),
      name: p.name.trim(),
      kind: p.kind as PropertyKind,
      ...(p.icon ?? prev?.icon ? { icon: p.icon ?? prev?.icon } : {}),
      ...(p.options?.length ? { options: p.options } : {}),
      ...(p.targetTypes?.length ? { targetTypeIds: p.targetTypes.map((t) => types.get(t).id) } : {}),
      ...(p.precision ?? prev?.precision ? { precision: p.precision ?? prev?.precision } : {}),
      ...(p.placeholder ?? prev?.placeholder ? { placeholder: p.placeholder ?? prev?.placeholder } : {}),
    };
  });
}

function toTemplate(blocks: z.infer<typeof templateBlock>[], names: Awaited<ReturnType<typeof loadNames>>, warnings: string[]) {
  return {
    blocks: blocks.map((b, i) => {
      const { title, markdown } = typeof b === "string" ? { title: b, markdown: undefined } : b;
      return { id: `t${i}`, kind: "text" as const, title, sort: i + 1, doc: markdown ? mdToDoc(markdown, names, warnings) : null };
    }),
  };
}

/** Sync a type's property definitions onto every card of that type and its subtypes (like the Types panel). */
async function syncCards(worldIdValue: string, typeId: string) {
  const types = await loadTypes(worldIdValue);
  const ids = [typeId, ...types.descendants(typeId)];
  const cards = await db
    .select({ id: schema.documents.id, typeId: schema.documents.typeId, properties: schema.documents.properties })
    .from(schema.documents)
    .where(and(eq(schema.documents.worldId, worldIdValue), inArray(schema.documents.typeId, ids)));
  for (const c of cards) await applyDocPatch(c.id, { meta: { properties: syncProps(c.properties ?? [], types.defs(c.typeId)) } });
  return cards.length;
}

export const worldTools = [
  defineTool({
    name: "list_worlds",
    title: "List worlds",
    kind: "read",
    description: "Worlds this token can reach, with your role in each (viewer = read, editor = write content, admin/owner = settings & wiki).",
    input: {},
    output: { worlds: z.array(z.any()) },
    run: async (_args, ctx) => {
      const worlds = (await listWorldsForUser(ctx.user.id)).filter((w) => !ctx.worldId || w.id === ctx.worldId);
      return { worlds: worlds.map((w) => ({ id: w.id, name: w.name, role: w.role, pinned: w.pinned, updatedAt: w.updatedAt.toISOString(), url: appUrl(ctx, w.id) })) };
    },
  }),

  defineTool({
    name: "list_starter_kits",
    title: "List starter kits",
    kind: "read",
    description: "Starter kits a world can be created from (or whose types can be added later): their types, subtypes, properties and relationship types.",
    input: {},
    output: { kits: z.array(z.any()) },
    run: async () => ({
      kits: KITS.map((k) => ({
        id: k.id,
        name: k.name,
        tagline: k.tagline,
        genres: k.genres,
        types: k.types.map((t) => ({ key: t.key, name: t.name, subtypes: t.subtypes, properties: t.properties.map((p) => `${p.name} (${p.kind})`), templateBlocks: t.template.blocks.map((b) => b.title) })),
        relationships: k.relationships.map((r) => (r.inverseName ? `${r.name} / ${r.inverseName}` : r.name)),
        vocabulary: k.terms ?? null,
      })),
    }),
  }),

  defineTool({
    name: "get_world",
    title: "World overview",
    kind: "read",
    description:
      "Everything needed to work in a world: description, vocabulary (what this world calls cards, maps, wiki…), types with properties/templates and card counts, relationship types, folders, stories, wiki status, counts per document kind and recently updated documents.",
    input: { worldId },
    run: async ({ worldId }, ctx) => {
      const { world, role } = await worldFor(ctx, worldId);
      return worldOverview(ctx, world, role);
    },
  }),

  defineTool({
    name: "create_world",
    title: "Create world",
    kind: "write",
    description: "Create a new world (you become its owner) from a starter kit (list_starter_kits). Not available to world-restricted tokens.",
    input: {
      name: z.string().min(1),
      kit: z.string().optional().describe("Starter kit id, e.g. fantasy, school, scifi, blank (default fantasy)."),
      description: z.string().optional(),
      genres: z.array(z.string()).max(8).optional(),
    },
    run: async (args, ctx) => {
      if (ctx.worldId) fail("This token is restricted to one world and cannot create worlds.");
      if (args.kit && !kitById(args.kit)) fail(`Unknown starter kit “${args.kit}”. Kits: ${KITS.map((k) => k.id).join(", ")}.`);
      const id = await createWorld({ userId: ctx.user.id, name: args.name, kit: args.kit ?? null, description: args.description, genres: args.genres });
      const { world, role } = await worldFor(ctx, id);
      return worldOverview(ctx, world, role);
    },
  }),

  defineTool({
    name: "update_world_settings",
    title: "Update world settings",
    kind: "write",
    idempotent: true,
    description:
      "Admin/owner: rename the world, change description/genres/icon/address (slug), theme (themeId preset or partial theme config), preferences (auto-link, entity detection, graph options) and vocabulary (e.g. {\"card\":{\"one\":\"Entry\",\"many\":\"Entries\"}}; keys: world, card, wiki, map, canvas, timeline, tree, note, story). Wiki settings: update_wiki_settings.",
    input: {
      worldId,
      name: z.string().optional(),
      description: z.string().optional(),
      genres: z.array(z.string()).max(8).optional(),
      iconUrl: z.string().nullable().optional(),
      slug: z.string().optional().describe("Public address used by the wiki (/wiki/<slug>)."),
      themeId: z.enum(THEME_PRESETS.map((t) => t.id) as [string, ...string[]]).optional().describe("Theme preset; also applies its colours unless `theme` is given."),
      theme: z.record(z.string(), z.any()).optional().describe("Partial ThemeConfig: mode, background, headingFont, bodyFont, accent, surface (panels are always opaque), text."),
      preferences: z
        .object({ entityDetection: z.boolean().optional(), autoLink: z.boolean().optional(), graphIncludeTrees: z.boolean().optional(), graphIncludePlacements: z.boolean().optional() })
        .optional(),
      vocabulary: z.record(z.string(), z.object({ one: z.string().optional(), many: z.string().optional() })).nullable().optional().describe("null resets to the defaults."),
      calendarPresets: z.array(z.record(z.string(), z.any())).optional().describe("World calendar presets used by timelines (id, name, hoursPerDay, months[{name,days}], suffixBefore, suffixAfter, mode linear|eras, eras[])."),
    },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId, "admin", true);
      const set: Record<string, unknown> = { updatedAt: new Date() };
      if (args.name !== undefined) set.name = args.name.trim() || world.name;
      if (args.description !== undefined) set.description = args.description;
      if (args.genres) set.genres = args.genres.slice(0, 8);
      if (args.iconUrl !== undefined) set.iconUrl = args.iconUrl || null;
      if (args.slug !== undefined && args.slug !== world.slug) {
        const slug = slugify(args.slug);
        if (slug.length < 3) fail("Addresses need at least 3 characters (letters, numbers, dashes).");
        const taken = await db.query.worlds.findFirst({ where: eq(schema.worlds.slug, slug), columns: { id: true } });
        if (taken && taken.id !== world.id) fail("That address is already taken.");
        set.slug = slug;
      }
      if (args.themeId) {
        set.themeId = args.themeId;
        if (!args.theme) set.theme = THEME_PRESETS.find((t) => t.id === args.themeId)!.config;
      }
      if (args.theme) set.theme = { ...(world.theme ?? {}), ...args.theme };
      let prefs = world.preferences;
      if (args.preferences) prefs = { ...prefs, ...Object.fromEntries(Object.entries(args.preferences).filter(([, v]) => v !== undefined)) };
      if (args.vocabulary !== undefined) {
        const terms: TermOverrides = {};
        for (const [k, v] of Object.entries(args.vocabulary ?? {})) {
          if (!TERM_KEYS.includes(k as never)) fail(`Unknown vocabulary key “${k}”. Keys: ${TERM_KEYS.join(", ")}.`);
          terms[k as keyof TermOverrides] = v;
        }
        prefs = { ...prefs, terms: { ...(args.vocabulary === null ? {} : (prefs.terms ?? {})), ...terms } };
      }
      if (prefs !== world.preferences) {
        set.preferences = prefs;
        invalidateNameIndex(world.id);
      }
      if (args.calendarPresets) set.calendarPresets = args.calendarPresets;
      await db.update(schema.worlds).set(set).where(eq(schema.worlds.id, world.id));
      const fresh = await worldFor(ctx, world.id);
      return worldOverview(ctx, fresh.world, fresh.role);
    },
  }),

  defineTool({
    name: "delete_world",
    title: "Delete world",
    kind: "destructive",
    description: "Owner only: permanently delete a world and everything in it. `confirm` must equal the world's exact name.",
    input: { worldId, confirm: z.string().describe("The world's exact name.") },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId, "owner", true);
      if (args.confirm !== world.name) fail(`Type the world name exactly to confirm (“${world.name}”).`);
      await db.delete(schema.worlds).where(eq(schema.worlds.id, world.id));
      await storage.deletePrefix(`${world.id}/`).catch(() => {});
      return { ok: true, deleted: { id: world.id, name: world.name } };
    },
  }),

  // ─── Types ────────────────────────────────────────────────────────────
  defineTool({
    name: "list_types",
    title: "List card types",
    kind: "read",
    description: "Card types of a world (with subtypes as `path`), their property definitions, template block titles, settings and card counts.",
    input: { worldId },
    output: { types: z.array(z.any()) },
    run: async ({ worldId }, ctx) => {
      await worldFor(ctx, worldId);
      const types = await loadTypes(worldId);
      const counts = await db
        .select({ typeId: schema.documents.typeId, id: schema.documents.id })
        .from(schema.documents)
        .where(and(eq(schema.documents.worldId, worldId), eq(schema.documents.kind, "card"), isNull(schema.documents.archivedAt)));
      const n = new Map<string | null, number>();
      for (const c of counts) n.set(c.typeId, (n.get(c.typeId) ?? 0) + 1);
      return { types: types.all.map((t) => serializeType(t, types, n.get(t.id) ?? 0)) };
    },
  }),

  defineTool({
    name: "create_type",
    title: "Create card type",
    kind: "write",
    description: "Create a card type (or a subtype with `parent`). Properties and template blocks (the sections new cards start with) are optional.",
    input: {
      worldId,
      name: z.string().min(1),
      pluralName: z.string().optional(),
      parent: z.string().optional().describe("Parent type (name, path or id) to create a subtype."),
      icon: z.string().optional().describe("lucide icon name in kebab-case, e.g. user, castle, sword."),
      color: z.string().optional().describe("Hex colour."),
      properties: z.array(propDef).optional(),
      templateBlocks: z.array(templateBlock).optional().describe('Section titles (or {title, markdown}) new cards of this type start with, e.g. ["Overview","History"].'),
      imageOrientation: z.enum(COVER_SHAPES).optional().describe('Cover shape: portrait 3:4, square, wide 4:3, or "landscape" (full-width banner).'),
      siteVisible: z.boolean().optional().describe("false hides cards of this type from the published wiki."),
    },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const types = await loadTypes(args.worldId);
      const parent = args.parent ? types.get(args.parent) : null;
      const siblings = types.all.filter((t) => (t.parentId ?? null) === (parent?.id ?? null));
      const dup = siblings.find((t) => t.name.trim().toLowerCase() === args.name.trim().toLowerCase());
      if (dup) fail(`A type named “${dup.name}” already exists ${parent ? `under ${parent.name}` : "at the top level"} (id ${dup.id}). Change it with update_type, or pick another name.`);
      const warnings: string[] = [];
      const id = newId();
      await db.insert(schema.cardTypes).values({
        id,
        worldId: args.worldId,
        parentId: parent?.id ?? null,
        name: args.name.trim(),
        pluralName: args.pluralName ?? null,
        icon: args.icon ?? parent?.icon ?? "file-text",
        color: args.color ?? parent?.color ?? "#a78bfa",
        sort: Math.max(-1, ...siblings.map((s) => s.sort)) + 1,
        properties: toDefs(args.properties ?? [], [], types),
        template: args.templateBlocks?.length ? toTemplate(args.templateBlocks, await loadNames(args.worldId), warnings) : null,
        settings: {
          imageOrientation: args.imageOrientation ?? parent?.settings?.imageOrientation ?? "portrait",
          siteVisible: args.siteVisible ?? parent?.settings?.siteVisible ?? true,
        },
      });
      const fresh = await loadTypes(args.worldId);
      return { type: serializeType(fresh.byId.get(id)!, fresh), warnings };
    },
  }),

  defineTool({
    name: "update_type",
    title: "Update card type",
    kind: "write",
    description:
      "Change a type: name, icon, colour, parent, template blocks, settings and properties. `properties` replaces the whole list (existing properties are matched by name so card values survive); or use addProperties / removeProperties. Property changes are synced to every card of the type and its subtypes (syncCards, default true), live.",
    input: {
      worldId,
      type: z.string().describe("Type name, path (Character/Student) or id."),
      name: z.string().optional(),
      pluralName: z.string().nullable().optional(),
      parent: z.string().nullable().optional().describe("New parent type, or null to make it a root type."),
      icon: z.string().optional(),
      color: z.string().optional(),
      properties: z.array(propDef).optional(),
      addProperties: z.array(propDef).optional(),
      removeProperties: z.array(z.string()).optional().describe("Property names or ids."),
      templateBlocks: z.array(templateBlock).nullable().optional(),
      imageOrientation: z.enum(COVER_SHAPES).optional(),
      siteVisible: z.boolean().optional(),
      syncCards: z.boolean().optional(),
    },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const types = await loadTypes(args.worldId);
      const t = types.get(args.type);
      const warnings: string[] = [];
      const set: Record<string, unknown> = {};
      if (args.name !== undefined) set.name = args.name.trim() || t.name;
      if (args.pluralName !== undefined) set.pluralName = args.pluralName;
      if (args.icon !== undefined) set.icon = args.icon;
      if (args.color !== undefined) set.color = args.color;
      if (args.parent !== undefined) {
        const p = args.parent ? types.get(args.parent) : null;
        if (p && (p.id === t.id || types.descendants(t.id).includes(p.id))) fail("A type can't be nested under itself or its subtypes.");
        set.parentId = p?.id ?? null;
      }
      let props: PropertyDef[] = t.properties ?? [];
      const propsChanged = !!(args.properties || args.addProperties?.length || args.removeProperties?.length);
      if (args.removeProperties?.length) {
        const drop = new Set(args.removeProperties.map((r) => r.trim().toLowerCase()));
        props = props.filter((p) => !drop.has(p.id.toLowerCase()) && !drop.has(p.name.trim().toLowerCase()));
      }
      if (args.properties) props = toDefs(args.properties, props, types);
      if (args.addProperties?.length) props = [...props, ...toDefs(args.addProperties, props, types).filter((p) => !props.some((x) => x.id === p.id))];
      if (propsChanged) set.properties = props;
      if (args.templateBlocks !== undefined) set.template = args.templateBlocks ? toTemplate(args.templateBlocks, await loadNames(args.worldId), warnings) : null;
      if (args.imageOrientation !== undefined || args.siteVisible !== undefined)
        set.settings = { ...t.settings, ...(args.imageOrientation ? { imageOrientation: args.imageOrientation } : {}), ...(args.siteVisible !== undefined ? { siteVisible: args.siteVisible } : {}) };
      if (Object.keys(set).length) await db.update(schema.cardTypes).set(set).where(and(eq(schema.cardTypes.id, t.id), eq(schema.cardTypes.worldId, args.worldId)));
      const synced = propsChanged && args.syncCards !== false ? await syncCards(args.worldId, t.id) : 0;
      const fresh = await loadTypes(args.worldId);
      return { type: serializeType(fresh.byId.get(t.id)!, fresh), syncedCards: synced, warnings };
    },
  }),

  defineTool({
    name: "delete_type",
    title: "Delete card type",
    kind: "destructive",
    description: "Delete a type and its subtypes. Cards of those types are kept and move to the deleted type's parent (or become untyped).",
    input: { worldId, type: z.string() },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const types = await loadTypes(args.worldId);
      const t = types.get(args.type);
      const ids = [t.id, ...types.descendants(t.id)];
      await db.update(schema.documents).set({ typeId: t.parentId }).where(and(eq(schema.documents.worldId, args.worldId), inArray(schema.documents.typeId, ids)));
      await db.delete(schema.cardTypes).where(and(eq(schema.cardTypes.worldId, args.worldId), inArray(schema.cardTypes.id, ids)));
      return { ok: true, deletedTypeIds: ids };
    },
  }),

  defineTool({
    name: "add_types_from_kit",
    title: "Add types from a starter kit",
    kind: "write",
    description: "Add (some of) a starter kit's types and relationship types to a world. Existing names are skipped, never changed. `vocabulary: true` (admin) also applies the kit's wording.",
    input: {
      worldId,
      kit: z.string().describe("Kit id (list_starter_kits)."),
      typeKeys: z.array(z.string()).optional().describe("Only these type keys from the kit (default: all)."),
      relationships: z.boolean().optional().describe("Also add the kit's relationship types (default true)."),
      vocabulary: z.boolean().optional(),
    },
    run: async (args, ctx) => {
      const { world, role } = await worldFor(ctx, args.worldId, "editor", true);
      const kit = kitById(args.kit) ?? fail(`Unknown starter kit “${args.kit}”. Kits: ${KITS.map((k) => k.id).join(", ")}.`);
      const result = await applyKit(db, world.id, kit, { typeKeys: args.typeKeys ? new Set(args.typeKeys) : null, relationships: args.relationships !== false });
      let vocabulary = false;
      if (args.vocabulary && kit.terms) {
        if (role !== "admin" && role !== "owner") fail("Applying a kit's vocabulary needs the admin role.");
        await db.update(schema.worlds).set({ preferences: { ...world.preferences, terms: kit.terms } }).where(eq(schema.worlds.id, world.id));
        vocabulary = true;
      }
      return { addedTypes: result.types, addedRelationshipTypes: result.relationships, vocabulary };
    },
  }),

  // ─── Relationship types ───────────────────────────────────────────────
  defineTool({
    name: "list_relationship_types",
    title: "List relationship types",
    kind: "read",
    description: "Relationship types used by relation trees (and optionally by card-reference properties): name, inverse name, colour, line style.",
    input: { worldId },
    output: { relationshipTypes: z.array(z.any()) },
    run: async ({ worldId }, ctx) => {
      await worldFor(ctx, worldId);
      return { relationshipTypes: await db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, worldId)).orderBy(asc(schema.relationshipTypes.name)) };
    },
  }),

  defineTool({
    name: "create_relationship_type",
    title: "Create relationship type",
    kind: "write",
    description: "Create a relationship type (e.g. “Mentor of” / inverse “Student of”).",
    input: {
      worldId,
      name: z.string().min(1),
      inverseName: z.string().optional(),
      icon: z.string().optional(),
      color: z.string().optional(),
      lineStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
    },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const id = newId();
      await db.insert(schema.relationshipTypes).values({
        id,
        worldId: args.worldId,
        name: args.name.trim(),
        inverseName: args.inverseName || null,
        icon: args.icon || "link",
        color: args.color || "#94a3b8",
        lineStyle: args.lineStyle ?? "solid",
      });
      return { relationshipType: await db.query.relationshipTypes.findFirst({ where: eq(schema.relationshipTypes.id, id) }) };
    },
  }),

  defineTool({
    name: "update_relationship_type",
    title: "Update relationship type",
    kind: "write",
    idempotent: true,
    description: "Rename or restyle a relationship type (by id or name).",
    input: {
      worldId,
      relationshipType: z.string().describe("Id or name."),
      name: z.string().optional(),
      inverseName: z.string().nullable().optional(),
      icon: z.string().optional(),
      color: z.string().optional(),
      lineStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
    },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const all = await db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, args.worldId));
      const key = args.relationshipType.trim().toLowerCase();
      const r = all.find((x) => x.id === args.relationshipType || x.name.toLowerCase() === key) ?? fail(`No relationship type “${args.relationshipType}”.`);
      const set: Record<string, unknown> = {};
      for (const k of ["name", "inverseName", "icon", "color", "lineStyle"] as const) if (args[k] !== undefined) set[k] = args[k];
      if (Object.keys(set).length) await db.update(schema.relationshipTypes).set(set).where(eq(schema.relationshipTypes.id, r.id));
      return { relationshipType: await db.query.relationshipTypes.findFirst({ where: eq(schema.relationshipTypes.id, r.id) }) };
    },
  }),

  defineTool({
    name: "delete_relationship_type",
    title: "Delete relationship type",
    kind: "destructive",
    description: "Delete a relationship type. Existing tree edges keep their label.",
    input: { worldId, relationshipType: z.string().describe("Id or name.") },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const all = await db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, args.worldId));
      const key = args.relationshipType.trim().toLowerCase();
      const r = all.find((x) => x.id === args.relationshipType || x.name.toLowerCase() === key) ?? fail(`No relationship type “${args.relationshipType}”.`);
      await db.delete(schema.relationshipTypes).where(eq(schema.relationshipTypes.id, r.id));
      return { ok: true, deleted: r.id };
    },
  }),

  // ─── Folders ──────────────────────────────────────────────────────────
  defineTool({
    name: "list_folders",
    title: "List folders",
    kind: "read",
    description: "Folders of the World Editor sidebar (nested via parentId), with document counts.",
    input: { worldId },
    output: { folders: z.array(z.any()) },
    run: async ({ worldId }, ctx) => {
      await worldFor(ctx, worldId);
      const [folders, docs] = await Promise.all([
        db.select().from(schema.folders).where(eq(schema.folders.worldId, worldId)).orderBy(asc(schema.folders.sort), asc(schema.folders.name)),
        db.select({ folderId: schema.documents.folderId }).from(schema.documents).where(and(eq(schema.documents.worldId, worldId), isNull(schema.documents.archivedAt))),
      ]);
      const n = new Map<string | null, number>();
      for (const d of docs) n.set(d.folderId, (n.get(d.folderId) ?? 0) + 1);
      return { folders: folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId, sort: f.sort, documents: n.get(f.id) ?? 0 })) };
    },
  }),

  defineTool({
    name: "create_folder",
    title: "Create folder",
    kind: "write",
    description: "Create a folder (optionally inside another folder).",
    input: { worldId, name: z.string().min(1), parent: z.string().optional().describe("Parent folder id or name.") },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const folders = await db.select().from(schema.folders).where(eq(schema.folders.worldId, args.worldId));
      const parent = args.parent ? (folders.find((f) => f.id === args.parent || f.name.toLowerCase() === args.parent!.toLowerCase()) ?? fail(`No folder “${args.parent}”.`)) : null;
      const id = newId();
      await db.insert(schema.folders).values({ id, worldId: args.worldId, name: args.name.trim(), parentId: parent?.id ?? null, sort: folders.length });
      return { folder: { id, name: args.name.trim(), parentId: parent?.id ?? null } };
    },
  }),

  defineTool({
    name: "update_folder",
    title: "Rename / move folder",
    kind: "write",
    idempotent: true,
    description: "Rename a folder or move it under another folder (parent null = top level).",
    input: { worldId, folder: z.string().describe("Folder id or name."), name: z.string().optional(), parent: z.string().nullable().optional(), sort: z.number().int().optional() },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const folders = await db.select().from(schema.folders).where(eq(schema.folders.worldId, args.worldId));
      const pick = (ref: string) => folders.find((f) => f.id === ref || f.name.toLowerCase() === ref.toLowerCase()) ?? fail(`No folder “${ref}”.`);
      const f = pick(args.folder);
      const set: Record<string, unknown> = {};
      if (args.name !== undefined) set.name = args.name.trim() || f.name;
      if (args.parent !== undefined) {
        const p = args.parent ? pick(args.parent) : null;
        if (p?.id === f.id) fail("A folder can't be its own parent.");
        set.parentId = p?.id ?? null;
      }
      if (args.sort !== undefined) set.sort = args.sort;
      if (Object.keys(set).length) await db.update(schema.folders).set(set).where(eq(schema.folders.id, f.id));
      return { folder: await db.query.folders.findFirst({ where: eq(schema.folders.id, f.id) }) };
    },
  }),

  defineTool({
    name: "delete_folder",
    title: "Delete folder",
    kind: "destructive",
    description: "Delete a folder. Its documents and subfolders move to the folder's parent — nothing is deleted.",
    input: { worldId, folder: z.string().describe("Folder id or name.") },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const folders = await db.select().from(schema.folders).where(eq(schema.folders.worldId, args.worldId));
      const f = folders.find((x) => x.id === args.folder || x.name.toLowerCase() === args.folder.toLowerCase()) ?? fail(`No folder “${args.folder}”.`);
      await db.update(schema.documents).set({ folderId: f.parentId }).where(and(eq(schema.documents.worldId, args.worldId), eq(schema.documents.folderId, f.id)));
      await db.update(schema.folders).set({ parentId: f.parentId }).where(and(eq(schema.folders.worldId, args.worldId), eq(schema.folders.parentId, f.id)));
      await db.delete(schema.folders).where(eq(schema.folders.id, f.id));
      return { ok: true, deleted: f.id };
    },
  }),
];
