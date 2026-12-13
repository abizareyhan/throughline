import { blocksToDoc } from "~/collab/cardDoc";
import { and, asc, count, desc, eq, inArray, isNull, notInArray, sql } from "drizzle-orm";
import type { DocKind } from "~/db/schema";
import { db, schema } from "./db.server";
import { DEFAULT_TOOLS } from "./defaults";
import { newId, slugify } from "./ids";
import { DEFAULT_KIT_ID, kitById } from "./kits";
import { applyKit } from "./kits.server";
import { limitsEnforced, limitsFor } from "./plans";
import { DEFAULT_THEME } from "./themes";
import type { CoverShape, DocSummary, PropertyDef, PropertyEntry, TypeSummary } from "./types";
import { emptyChat } from "~/features/tools/chat/types";

// ─── Tools registry ─────────────────────────────────────────────────────────

let toolsEnsured = false;
let ensuringTools: Promise<void> | null = null;

/** Idempotently upserts the built-in tools. */
export async function ensureBuiltinTools() {
  if (toolsEnsured) return;
  if (ensuringTools) return ensuringTools;
  ensuringTools = (async () => {
    const existing = await db
      .select({ slug: schema.tools.slug, version: schema.tools.version })
      .from(schema.tools)
      .where(eq(schema.tools.runtime, "builtin"));
    const bySlug = new Map(existing.map((r) => [r.slug, r.version]));
    const missingOrOutdated = DEFAULT_TOOLS.filter((t) => bySlug.get(t.slug) !== t.version);
    for (const t of missingOrOutdated) {
      await db
        .insert(schema.tools)
        .values({
          id: `tool_${t.slug}`,
          slug: t.slug,
          name: t.name,
          tagline: t.tagline,
          description: t.description,
          category: t.category,
          badge: t.badge,
          icon: t.icon,
          version: t.version,
          runtime: "builtin",
          docKind: t.docKind as DocKind | null,
          providesBlock: !!t.providesBlock,
          defaultInstalled: !!t.defaultInstalled,
          status: "published",
        })
        .onConflictDoUpdate({
          target: schema.tools.slug,
          set: {
            name: t.name,
            tagline: t.tagline,
            description: t.description,
            category: t.category,
            badge: t.badge,
            icon: t.icon,
            version: t.version,
            docKind: t.docKind as DocKind | null,
            providesBlock: !!t.providesBlock,
            defaultInstalled: !!t.defaultInstalled,
          },
        });
    }
    toolsEnsured = true;
  })().finally(() => {
    ensuringTools = null;
  });
  return ensuringTools;
}

// ─── Worlds ─────────────────────────────────────────────────────────────────

export class LimitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LimitError";
  }
}

export async function listWorldsForUser(userId: string) {
  return db
    .select({
      id: schema.worlds.id,
      name: schema.worlds.name,
      description: schema.worlds.description,
      iconUrl: schema.worlds.iconUrl,
      role: schema.worldMembers.role,
      pinned: schema.worldMembers.pinned,
      updatedAt: schema.worlds.updatedAt,
    })
    .from(schema.worldMembers)
    .innerJoin(schema.worlds, eq(schema.worlds.id, schema.worldMembers.worldId))
    .where(eq(schema.worldMembers.userId, userId))
    .orderBy(desc(schema.worldMembers.pinned), asc(schema.worlds.createdAt));
}

async function uniqueSlug(name: string) {
  const base = slugify(name);
  for (let i = 0; i < 50; i++) {
    const slug = i === 0 ? base : `${base}-${i + 1}`;
    const hit = await db.query.worlds.findFirst({ where: eq(schema.worlds.slug, slug), columns: { id: true } });
    if (!hit) return slug;
  }
  return `${base}-${newId().slice(0, 4)}`;
}

/** Create a world from a starter kit (types, relationship types, tools and vocabulary). */
export async function createWorld(opts: { userId: string; plan?: string; name: string; kit?: string | null; genres?: string[]; description?: string }) {
  await ensureBuiltinTools();
  const kit = kitById(opts.kit) ?? kitById(DEFAULT_KIT_ID)!;
  const worldId = newId();
  const name = opts.name.trim() || "Untitled world";
  await db.transaction(async (tx) => {
    await tx.insert(schema.worlds).values({
      id: worldId,
      ownerId: opts.userId,
      name,
      slug: await uniqueSlug(name),
      description: opts.description ?? "",
      genres: opts.genres?.length ? opts.genres : kit.genres,
      theme: DEFAULT_THEME,
      themeId: "nightfall",
      preferences: { entityDetection: true, autoLink: true, kit: kit.id, ...(kit.terms ? { terms: kit.terms } : {}) },
    });
    await tx.insert(schema.worldMembers).values({ worldId, userId: opts.userId, role: "owner" });
    await applyKit(tx, worldId, kit, { tools: true });
  });
  return worldId;
}

// ─── Types ──────────────────────────────────────────────────────────────────

export async function listTypes(worldId: string): Promise<TypeSummary[]> {
  return db
    .select({
      id: schema.cardTypes.id,
      parentId: schema.cardTypes.parentId,
      name: schema.cardTypes.name,
      pluralName: schema.cardTypes.pluralName,
      icon: schema.cardTypes.icon,
      color: schema.cardTypes.color,
      sort: schema.cardTypes.sort,
      settings: schema.cardTypes.settings,
      i18n: schema.cardTypes.i18n,
    })
    .from(schema.cardTypes)
    .where(eq(schema.cardTypes.worldId, worldId))
    .orderBy(asc(schema.cardTypes.sort), asc(schema.cardTypes.name));
}

/** The root type for a (sub)type id. */
export async function rootTypeOf(typeId: string) {
  let t = await db.query.cardTypes.findFirst({ where: eq(schema.cardTypes.id, typeId) });
  while (t?.parentId) t = await db.query.cardTypes.findFirst({ where: eq(schema.cardTypes.id, t.parentId) });
  return t ?? null;
}

// ─── Documents ──────────────────────────────────────────────────────────────

/** Kinds that never appear in the World Editor sidebar. */
// "storyflow" = interactive Manuscript story documents (owned by Manuscript).
const HIDDEN_KINDS: DocKind[] = ["draft", "storyflow"];

export async function listDocSummaries(worldId: string): Promise<DocSummary[]> {
  const rows = await db
    .select({
      id: schema.documents.id,
      kind: schema.documents.kind,
      title: schema.documents.title,
      typeId: schema.documents.typeId,
      folderId: schema.documents.folderId,
      parentId: schema.documents.parentId,
      icon: schema.documents.icon,
      coverUrl: schema.documents.coverUrl,
      aliases: schema.documents.aliases,
      hidden: schema.documents.hidden,
      sort: schema.documents.sort,
      updatedAt: schema.documents.updatedAt,
      meta: schema.documents.meta,
      // Translated titles only ({ id: "…" }) — the full translations stay in the column.
      titles: sql<Record<string, string> | null>`(select jsonb_object_agg(e.key, e.value->>'title') from jsonb_each(${schema.documents.i18n}) e where e.value ? 'title')`,
    })
    .from(schema.documents)
    .where(
      and(
        eq(schema.documents.worldId, worldId),
        isNull(schema.documents.archivedAt),
        notInArray(schema.documents.kind, [...HIDDEN_KINDS]),
      ),
    )
    .orderBy(asc(schema.documents.sort), asc(schema.documents.title));
  return rows
    .filter((r) => !(r.kind === "note" && (r.meta as any)?.storyId))
    .map(({ meta, updatedAt, titles, ...r }) => ({
      ...r,
      ...(Array.isArray((meta as any)?.appearances) ? { appearances: (meta as any).appearances } : {}),
      ...(Array.isArray((meta as any)?.coverTemporal) ? { coverTemporal: (meta as any).coverTemporal } : {}),
      ...(titles ? { titles } : {}),
      updatedAt: updatedAt.toISOString(),
    }));
}

export async function listFolders(worldId: string) {
  return db
    .select()
    .from(schema.folders)
    .where(eq(schema.folders.worldId, worldId))
    .orderBy(asc(schema.folders.sort), asc(schema.folders.name));
}

export async function countDocuments(worldId: string) {
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.documents)
    .where(
      and(
        eq(schema.documents.worldId, worldId),
        isNull(schema.documents.archivedAt),
        notInArray(schema.documents.kind, ["draft"]),
        // Manuscript notes belong to a story and don't count toward the document limit.
        sql`(${schema.documents.meta}->>'storyId') is null`,
      ),
    );
  return n;
}

const DEFAULT_TITLES: Partial<Record<DocKind, string>> = {
  card: "New Card",
  map: "New Map",
  canvas: "New Canvas",
  tree: "New Relation Tree",
  timeline: "New Timeline",
  graph: "World Graph",
  dialogue: "New Conversation",
  chat: "New Chat",
  soundscape: "New Soundscape",
  tradeRoutes: "New Trade Network",
  note: "New Note",
  draft: "Draft",
};

/** Initial `content` JSON per kind (the collab server seeds Yjs from it on first load). */
function initialContent(kind: DocKind): Record<string, unknown> {
  switch (kind) {
    case "map":
      // `base` (image | world | indoor) is chosen in the editor; see app/features/map/types.ts.
      return {
        background: null,
        layers: { base: { id: "base", name: "Base", visible: true, sort: 0 } },
        pins: {},
        zones: {},
        labels: {},
        paths: {},
        floors: {},
        walls: {},
        fixtures: {},
      };
    case "canvas":
      return { nodes: {}, edges: {}, strokes: {}, viewport: { x: 0, y: 0, zoom: 1 } };
    case "tree":
      return {
        nodes: { root: { id: "root", x: 0, y: 0, name: "", cardId: null, variantId: "main", deceased: false } },
        edges: {},
        variants: { main: { id: "main", name: "Main", sort: 0 } },
        strokes: {},
        texts: {},
        activeVariant: "main",
      };
    case "timeline":
      return {
        calendar: {
          id: "earth",
          name: "Earth",
          hoursPerDay: 24,
          months: [
            ["January", 31], ["February", 28], ["March", 31], ["April", 30], ["May", 31], ["June", 30],
            ["July", 31], ["August", 31], ["September", 30], ["October", 31], ["November", 30], ["December", 31],
          ].map(([name, days]) => ({ name, days })),
          // Only BC dates get a suffix — see the matching comment in app/features/timeline/calendar.ts.
          suffixBefore: "",
          suffixAfter: "",
          mode: "linear",
          eras: [],
        },
        granularity: "year",
        items: {},
        lanes: {},
      };
    case "dialogue":
      return { nodes: { start: { id: "start", x: 0, y: 0, speaker: "", speakerCardId: null, line: "", choices: [] } }, startId: "start" };
    case "chat":
      return emptyChat();
    case "graph":
      return { filters: { typeIds: [], kinds: [] }, settings: { includeTrees: true } };
    case "card":
      // A blank page; type templates add their sections (see instantiateTemplate).
      return { type: "doc", content: [{ type: "paragraph" }] };
    default:
      return kind === "note" || kind === "draft" ? { type: "doc", content: [{ type: "paragraph" }] } : {};
  }
}

/** A type template (its sections: `{ blocks }`, as edited in World settings → Types) as a card body. */
function instantiateTemplate(template: Record<string, unknown> | null | undefined) {
  const blocks = (template as any)?.blocks;
  if (!Array.isArray(blocks) || !blocks.length) return null;
  return blocksToDoc(blocks.map((b: any, i: number) => ({ ...b, id: newId(), sort: i + 1 })));
}

export async function createDocument(opts: {
  worldId: string;
  userId: string;
  plan: string;
  kind: DocKind;
  title?: string;
  typeId?: string | null;
  folderId?: string | null;
  parentId?: string | null;
  toolId?: string | null;
  content?: Record<string, unknown>;
  meta?: Record<string, unknown>;
  properties?: PropertyEntry[];
  aliases?: string[];
}) {
  if (limitsEnforced() && opts.kind !== "draft") {
    const n = await countDocuments(opts.worldId);
    const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, opts.worldId), columns: { ownerId: true } });
    const owner = world && (await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } }));
    const limit = limitsFor(owner?.plan ?? opts.plan).documents;
    if (n >= limit) throw new LimitError(`This world has reached its ${limit}-document limit. Upgrade to add more.`);
  }

  let content = opts.content ?? initialContent(opts.kind);
  let properties: PropertyEntry[] = opts.properties ?? [];
  let coverOrientation: CoverShape | null = null;

  if (opts.kind === "card" && opts.typeId) {
    const type = await db.query.cardTypes.findFirst({ where: eq(schema.cardTypes.id, opts.typeId) });
    const root = type?.parentId ? await rootTypeOf(type.id) : type;
    const defs = [...(root?.properties ?? []), ...(type && type !== root ? type.properties : [])];
    if (!opts.properties) properties = defs.map((d) => ({ ...d, value: d.kind === "cards" || d.kind === "tags" ? [] : null, fromType: true }));
    if (!opts.content) content = instantiateTemplate(type?.template) ?? instantiateTemplate(root?.template) ?? content;
    coverOrientation = (type?.settings ?? root?.settings)?.imageOrientation ?? "portrait";
  }

  const [{ maxSort }] = await db
    .select({ maxSort: sql<number>`coalesce(max(${schema.documents.sort}), 0)` })
    .from(schema.documents)
    .where(eq(schema.documents.worldId, opts.worldId));

  const id = newId();
  await db.insert(schema.documents).values({
    id,
    worldId: opts.worldId,
    kind: opts.kind,
    title: opts.title?.trim() || DEFAULT_TITLES[opts.kind] || "Untitled",
    typeId: opts.typeId ?? null,
    folderId: opts.folderId ?? null,
    parentId: opts.parentId ?? null,
    toolId: opts.toolId ?? null,
    sort: Number(maxSort) + 1,
    properties,
    aliases: opts.aliases ?? [],
    coverOrientation,
    content,
    meta: opts.meta ?? {},
    createdBy: opts.userId,
    updatedBy: opts.userId,
  });
  await db.update(schema.worlds).set({ updatedAt: new Date() }).where(eq(schema.worlds.id, opts.worldId));
  return id;
}

export async function getDocument(worldId: string, docId: string) {
  return db.query.documents.findFirst({
    where: and(eq(schema.documents.id, docId), eq(schema.documents.worldId, worldId)),
  });
}

export async function touchRecent(userId: string, worldId: string, docId: string) {
  await db.execute(sql`
    insert into workspace_state (user_id, world_id, recent_doc_ids)
    values (${userId}, ${worldId}, array[${docId}]::text[])
    on conflict (user_id, world_id) do update set
      recent_doc_ids = (array[${docId}]::text[] || array_remove(coalesce(workspace_state.recent_doc_ids, '{}'::text[]), ${docId}))[1:12],
      updated_at = now()
  `);
}

export async function docsByIds(worldId: string, ids: string[]) {
  if (!ids.length) return [];
  return db
    .select({ id: schema.documents.id, title: schema.documents.title, kind: schema.documents.kind, typeId: schema.documents.typeId, coverUrl: schema.documents.coverUrl })
    .from(schema.documents)
    .where(and(eq(schema.documents.worldId, worldId), inArray(schema.documents.id, ids), isNull(schema.documents.archivedAt)));
}
