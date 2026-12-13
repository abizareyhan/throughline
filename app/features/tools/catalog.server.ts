// Server-side tool catalog: idempotent upsert of the extra built-in tools + catalog queries.
import { and, count, desc, eq, inArray, or, sql } from "drizzle-orm";
import { db, schema } from "~/lib/db.server";
import { ensureBuiltinTools } from "~/lib/world.server";
import { EXTRA_TOOLS, NEW_SLUGS, REMOVED_TOOL_SLUGS, builtinToolId, categoriesOf, type CatalogTool } from "./catalog";

let extrasEnsured = false;
let ensuringCatalog: Promise<void> | null = null;

/** Built-in tools (lead) + extra original tools (this module). Safe to call on every request. */
export async function ensureCatalog() {
  if (extrasEnsured) return;
  if (ensuringCatalog) return ensuringCatalog;
  ensuringCatalog = (async () => {
    await ensureBuiltinTools();
    const existing = await db
      .select({ slug: schema.tools.slug, version: schema.tools.version })
      .from(schema.tools)
      .where(eq(schema.tools.runtime, "builtin"));
    const bySlug = new Map(existing.map((r) => [r.slug, r.version]));
    const toDelete = [...REMOVED_TOOL_SLUGS].filter((s) => bySlug.has(s));
    if (toDelete.length) {
      await db.delete(schema.tools).where(inArray(schema.tools.slug, toDelete));
    }
    const missingOrOutdated = EXTRA_TOOLS.filter((t) => bySlug.get(t.slug) !== t.version);
    for (const t of missingOrOutdated) {
      const values = {
        name: t.name,
        tagline: t.tagline,
        description: t.description,
        category: t.category,
        badge: t.badge,
        icon: t.icon,
        version: t.version,
        docKind: t.docKind,
        providesBlock: !!t.providesBlock,
      };
      await db
        .insert(schema.tools)
        .values({ id: builtinToolId(t.slug), slug: t.slug, runtime: "builtin", status: "published", defaultInstalled: false, ...values })
        .onConflictDoUpdate({ target: schema.tools.slug, set: values });
    }
    extrasEnsured = true;
  })().finally(() => {
    ensuringCatalog = null;
  });
  return ensuringCatalog;
}

const toolCols = {
  id: schema.tools.id,
  slug: schema.tools.slug,
  name: schema.tools.name,
  tagline: schema.tools.tagline,
  description: schema.tools.description,
  category: schema.tools.category,
  badge: schema.tools.badge,
  icon: schema.tools.icon,
  version: schema.tools.version,
  runtime: schema.tools.runtime,
  docKind: schema.tools.docKind,
  providesBlock: schema.tools.providesBlock,
  defaultInstalled: schema.tools.defaultInstalled,
  status: schema.tools.status,
  creatorId: schema.tools.creatorId,
  createdAt: schema.tools.createdAt,
  updatedAt: schema.tools.updatedAt,
  creatorName: schema.users.username,
};

type ToolRow = Awaited<ReturnType<typeof selectTools>>[number];

function selectTools(where: ReturnType<typeof and>) {
  return db.select(toolCols).from(schema.tools).leftJoin(schema.users, eq(schema.users.id, schema.tools.creatorId)).where(where);
}

function toCatalog(row: ToolRow, installed: Set<string>): CatalogTool {
  const recent = Date.now() - row.createdAt.getTime() < 21 * 864e5;
  return {
    id: row.id,
    slug: row.slug,
    name: row.name,
    tagline: row.tagline,
    description: row.description,
    category: row.category,
    categories: categoriesOf(row),
    badge: row.badge,
    icon: row.icon,
    version: row.version,
    runtime: row.runtime,
    docKind: row.docKind,
    providesBlock: row.providesBlock,
    defaultInstalled: row.defaultInstalled,
    status: row.status,
    creatorId: row.creatorId,
    creatorName: row.creatorName ?? null,
    updatedAt: row.updatedAt.toISOString(),
    installed: installed.has(row.id),
    isNew: NEW_SLUGS.includes(row.slug) || (row.runtime === "sandbox" && row.status === "published" && recent),
  };
}

/** Published extensions (+ the user's own drafts), with per-world enabled state. */
export async function listCatalog(opts: { userId?: string | null; worldId?: string | null } = {}): Promise<CatalogTool[]> {
  await ensureCatalog();
  const t = schema.tools;
  const visible = opts.userId ? or(eq(t.status, "published"), eq(t.creatorId, opts.userId)) : eq(t.status, "published");
  const [rows, installedRows] = await Promise.all([
    selectTools(and(visible)),
    opts.worldId
      ? db.select({ toolId: schema.worldTools.toolId }).from(schema.worldTools).where(eq(schema.worldTools.worldId, opts.worldId))
      : Promise.resolve([] as Array<{ toolId: string }>),
  ]);
  const installed = new Set(installedRows.map((r) => r.toolId));
  return rows
    .map((r) => toCatalog(r, installed))
    .sort((a, b) => Number(b.badge === "core") - Number(a.badge === "core") || a.name.localeCompare(b.name));
}

/** One tool by slug or id, if visible to the user. Includes `code` for sandbox tools. */
export async function findTool(slugOrId: string, userId?: string | null) {
  await ensureCatalog();
  const t = schema.tools;
  const rows = await db
    .select({ ...toolCols, code: t.code })
    .from(t)
    .leftJoin(schema.users, eq(schema.users.id, t.creatorId))
    .where(or(eq(t.slug, slugOrId), eq(t.id, slugOrId)))
    .limit(1);
  const row = rows[0];
  if (!row) return null;
  if (row.status !== "published" && row.creatorId !== userId) return null;
  return { ...toCatalog(row, new Set()), code: row.code ?? null };
}

export type FoundTool = NonNullable<Awaited<ReturnType<typeof findTool>>>;

export async function installTool(worldId: string, toolId: string) {
  await db.insert(schema.worldTools).values({ worldId, toolId }).onConflictDoNothing();
}

export async function uninstallTool(worldId: string, toolId: string) {
  await db.delete(schema.worldTools).where(and(eq(schema.worldTools.worldId, worldId), eq(schema.worldTools.toolId, toolId)));
}

