// Read side of the MCP server: world overview, type index, structured documents, Markdown rendering.
import { cardBodyFromContent, docToBlocks } from "~/collab/cardDoc";
import { and, asc, count, desc, eq, isNotNull, isNull, sql } from "drizzle-orm";
import type { Doc, Role, World } from "~/db/schema";
import type { CardBlockWithDoc } from "~/collab/kinds";
import { db, schema } from "~/lib/db.server";
import { chronological, epochRangeText } from "~/lib/epochs";
import { listEpochs } from "~/lib/epochs.server";
import { cardContextIds } from "~/lib/contexts";
import { listContexts } from "~/lib/contexts.server";
import { backlinks } from "~/lib/links.server";
import { resolveTerms } from "~/lib/terms";
import { gallerySettings } from "~/lib/gallery";
import { looksOf } from "~/lib/looks";
import type { GalleryBlockData, PropertyEntry, TemporalValue } from "~/lib/types";
import { fail, type McpContext } from "./context.server";
import { absUrl, appUrl, docToMd, isStr, type Json, type Names } from "./util.server";
import { normalizeChat } from "~/features/tools/chat/types";

type DocRow = Omit<Doc, "yState">;
const D = schema.documents;

// ─── Types ──────────────────────────────────────────────────────────────────

export async function loadTypes(worldId: string) {
  const all = await db.select().from(schema.cardTypes).where(eq(schema.cardTypes.worldId, worldId)).orderBy(asc(schema.cardTypes.sort), asc(schema.cardTypes.name));
  const byId = new Map(all.map((t) => [t.id, t]));
  const chain = (id: string | null | undefined) => {
    const out: typeof all = [];
    let t = id ? byId.get(id) : undefined;
    for (let g = 0; t && g < 20; g++) {
      out.unshift(t);
      t = t.parentId ? byId.get(t.parentId) : undefined;
    }
    return out;
  };
  const path = (id: string | null | undefined) => chain(id).map((t) => t.name);
  const defs = (id: string | null | undefined) => chain(id).flatMap((t) => t.properties ?? []);
  const descendants = (id: string): string[] => all.filter((x) => x.parentId === id).flatMap((x) => [x.id, ...descendants(x.id)]);
  /** id, "Name", "Plural name" or a path "Character/Student" (also "Character > Student"). */
  const find = (ref: string | null | undefined) => {
    if (!ref) return null;
    const hit = byId.get(ref.trim());
    if (hit) return hit;
    const parts = ref.split(/\s*(?:\/|>|›)\s*/).map((p) => p.trim().toLowerCase()).filter(Boolean);
    const named = (t: (typeof all)[number], n: string) => t.name.toLowerCase() === n || (t.pluralName ?? "").toLowerCase() === n;
    if (parts.length > 1) return all.find((t) => { const p = chain(t.id); return p.length === parts.length && p.every((x, i) => named(x, parts[i])); }) ?? null;
    const matches = all.filter((t) => named(t, parts[0] ?? ""));
    return matches.find((t) => !t.parentId) ?? matches[0] ?? null;
  };
  const get = (ref: string) => find(ref) ?? fail(`No type matches “${ref}”. Types: ${all.map((t) => path(t.id).join("/")).join(", ") || "(none)"}.`);
  return { all, byId, chain, path, defs, descendants, find, get };
}

export type TypeIndex = Awaited<ReturnType<typeof loadTypes>>;

export function serializeType(t: TypeIndex["all"][number], types: TypeIndex, cardCount?: number) {
  return {
    id: t.id,
    name: t.name,
    pluralName: t.pluralName,
    parentId: t.parentId,
    path: types.path(t.id),
    icon: t.icon,
    color: t.color,
    ...(cardCount !== undefined ? { cardCount } : {}),
    properties: (t.properties ?? []).map((p) => ({
      id: p.id,
      name: p.name,
      kind: p.kind,
      ...(p.precision ? { precision: p.precision } : {}),
      ...(p.placeholder ? { placeholder: p.placeholder } : {}),
      ...(p.options?.length ? { options: p.options } : {}),
      ...(p.targetTypeIds?.length ? { targetTypes: p.targetTypeIds.map((id) => types.byId.get(id)?.name ?? id) } : {}),
    })),
    inheritedProperties: types.chain(t.id).slice(0, -1).flatMap((x) => (x.properties ?? []).map((p) => p.name)),
    templateBlocks: (((t.template as Json | null)?.blocks ?? []) as Json[]).map((b) => b.title),
    settings: t.settings,
  };
}

// ─── Links ──────────────────────────────────────────────────────────────────

export async function linksOf(worldId: string, docId: string, names: Names) {
  const out = await db
    .select({ targetId: schema.links.targetId, kind: schema.links.kind, label: schema.links.label, originId: schema.links.originId })
    .from(schema.links)
    .where(and(eq(schema.links.worldId, worldId), eq(schema.links.sourceId, docId)));
  const seen = new Set<string>();
  const links = out
    .filter((l) => {
      const k = `${l.targetId}|${l.kind}|${l.label}`;
      if (seen.has(k) || !names.byId.has(l.targetId)) return false;
      seen.add(k);
      return true;
    })
    .map((l) => ({ ...names.ref(l.targetId)!, via: l.kind, ...(l.label ? { label: l.label } : {}), ...(l.originId !== docId ? { recordedIn: names.ref(l.originId) } : {}) }));
  const back = (await backlinks(worldId, docId))
    .filter((b) => b.originId !== docId)
    .map((b) => ({
      id: b.originId,
      title: b.title,
      kind: b.originKind,
      via: b.kind,
      ...(b.label ? { label: b.label } : {}),
      ...(b.sourceId !== b.originId ? { from: names.ref(b.sourceId) } : {}),
      ...(b.storyId ? { storyId: b.storyId } : {}),
    }));
  return { links, backlinks: back };
}

// ─── Documents ──────────────────────────────────────────────────────────────

export type Format = "full" | "markdown" | "tiptap";

/** Period and context names for property values (ids stay alongside). */
export interface ValueLabels {
  period: (id: string) => string;
  context: (id: string) => string;
}

export async function loadValueLabels(worldId: string): Promise<ValueLabels> {
  const [epochs, contexts] = await Promise.all([listEpochs(worldId), listContexts(worldId)]);
  const periods = new Map(epochs.map((e) => [e.id, e.name]));
  const ctxs = new Map(contexts.map((c) => [c.id, c.name]));
  // specific-date overrides are tokens (@YYYY-MM-DD) — shown as-is
  return { period: (id) => periods.get(id) ?? id, context: (id) => ctxs.get(id) ?? id };
}

const overTime = (list: TemporalValue[] | undefined, labels: ValueLabels) =>
  list?.length
    ? list.map((o) => ({ period: labels.period(o.sinceEpochId), periodId: o.sinceEpochId, ...(o.untilEpochId ? { until: labels.period(o.untilEpochId) } : {}), value: o.value }))
    : undefined;

export function serializeProperties(props: PropertyEntry[] | null | undefined, names: Names, labels?: ValueLabels) {
  return (props ?? []).map((p) => ({
    id: p.id,
    name: p.name,
    kind: p.kind,
    value: p.value,
    // values over time (temporal worlds) and per context (app/lib/contexts.ts); `value` is the default baseline
    ...(labels && p.temporal?.length ? { overTime: overTime(p.temporal, labels) } : {}),
    ...(labels && p.contexts?.length
      ? {
          contexts: p.contexts.map((c) => ({
            context: labels.context(c.contextId),
            contextId: c.contextId,
            ...(c.value !== undefined ? { value: c.value } : {}),
            ...(c.temporal?.length ? { overTime: overTime(c.temporal, labels) } : {}),
          })),
        }
      : {}),
    ...(p.precision ? { precision: p.precision } : {}),
    ...(p.placeholder ? { placeholder: p.placeholder } : {}),
    ...(p.options?.length ? { options: p.options } : {}),
    ...(p.kind === "card" || p.kind === "cards" ? { cards: [p.value].flat().filter(isStr).map((id) => ({ id, title: names.title(id) })) } : {}),
    ...(p.fromType ? {} : { adHoc: true }),
  }));
}

/**
 * A card body as an ordered list of sections/blocks (cards are one document; see app/collab/cardDoc.ts):
 * `##` headings title the text or block below them. Ids are positional (`s<n>`) except galleries.
 */
export function sortedBlocks(doc: Pick<DocRow, "content">): CardBlockWithDoc[] {
  return docToBlocks(cardBodyFromContent(doc.content));
}

export function serializeBlocks(doc: DocRow, names: Names, format: Format) {
  return sortedBlocks(doc).map((b) => {
    const base: Json = { id: b.id, kind: b.kind, title: b.title };
    if (b.hidden) base.hidden = true;
    if (b.hideTitle) base.hideTitle = true;
    if (b.kind === "text") {
      if (format !== "tiptap") base.markdown = docToMd(b.doc, names);
      if (format !== "markdown") base.tiptap = b.doc ?? null;
    } else if (b.docId) {
      base.docId = b.docId;
      base.embed = names.ref(b.docId);
    } else if (b.data) base.data = b.data;
    return base;
  });
}

async function folderName(id: string | null) {
  if (!id) return null;
  const f = await db.query.folders.findFirst({ where: eq(schema.folders.id, id), columns: { id: true, name: true } });
  return f ?? { id, name: null };
}

function common(ctx: McpContext, doc: DocRow) {
  return {
    id: doc.id,
    worldId: doc.worldId,
    kind: doc.kind,
    title: doc.title,
    icon: doc.icon,
    hidden: doc.hidden,
    archived: !!doc.archivedAt,
    parentId: doc.parentId,
    updatedAt: doc.updatedAt.toISOString(),
    createdAt: doc.createdAt.toISOString(),
    url: appUrl(ctx, doc.worldId, doc.id),
  };
}

const cardRef = (names: Names, id: unknown) => (isStr(id) ? { id, title: names.title(id) } : null);
const list = (col: unknown) => (col && typeof col === "object" ? (Object.values(col as Json) as Json[]) : []);
const byZ = (a: Json, b: Json) => (a.z ?? 0) - (b.z ?? 0);

/** Structured content of non-card documents (card references resolved to {id,title}). */
export function structuredContent(ctx: McpContext, doc: DocRow, names: Names, format: Format): Json {
  const c = (doc.content ?? {}) as Json;
  const withCard = (x: Json) => (x.cardId ? { ...x, card: cardRef(names, x.cardId) } : x);
  switch (doc.kind) {
    case "note":
    case "draft":
      return { ...(format !== "tiptap" ? { markdown: docToMd(c, names) } : {}), ...(format !== "markdown" ? { tiptap: c } : {}) };
    case "map": {
      const base = c.base ?? (c.background ? "image" : null);
      return {
        base,
        coordinates:
          base === "world" ? "x = longitude, y = latitude (WGS84)" : base === "indoor" ? "floor-plan units (40 ≈ 1 m), origin top-left" : "background-image pixels, origin top-left",
        background: c.background ? { ...c.background, url: absUrl(ctx, c.background.url) } : null,
        ...(c.worldCamera ? { camera: c.worldCamera } : {}),
        ...(c.worldStyle ? { stylePreset: c.worldStyle.preset ?? null } : {}),
        ...(c.worldBounds ? { bounds: c.worldBounds } : {}),
        ...(c.plan ? { plan: c.plan } : {}),
        layers: list(c.layers).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
        floors: list(c.floors).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
        pins: list(c.pins).sort(byZ).map(withCard),
        zones: list(c.zones).sort(byZ).map(withCard),
        labels: list(c.labels).sort(byZ),
        paths: list(c.paths).sort(byZ).map(withCard),
        walls: list(c.walls),
        fixtures: list(c.fixtures).map(withCard),
      };
    }
    case "timeline": {
      const key = (d: Json | null | undefined) => (d ? [d.year ?? 0, d.month ?? 0, d.day ?? 0, d.hour ?? 0] : [0, 0, 0, 0]);
      const cmp = (a: Json, b: Json) => { const x = key(a.start), y = key(b.start); for (let i = 0; i < 4; i++) if (x[i] !== y[i]) return x[i] - y[i]; return 0; };
      return {
        calendar: c.calendar ?? null,
        granularity: c.granularity ?? "year",
        lanes: list(c.lanes).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
        items: list(c.items)
          .sort(cmp)
          .map((it) => ({ ...it, cards: (it.cardIds ?? []).map((id: string) => cardRef(names, id)) })),
      };
    }
    case "tree": {
      const nodes = list(c.nodes);
      const nameOf = new Map(nodes.map((n) => [n.id, n.cardId ? (names.title(n.cardId) ?? n.name) : n.name]));
      return {
        activeVariant: c.activeVariant ?? null,
        variants: list(c.variants).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
        people: nodes.map((n) => ({ ...withCard(n), displayName: nameOf.get(n.id) || "(unnamed)" })),
        relationships: list(c.edges).map((e) => ({ ...e, fromName: nameOf.get(e.source) ?? null, toName: nameOf.get(e.target) ?? null })),
        notes: list(c.texts),
      };
    }
    case "canvas": {
      const nodes = list(c.nodes).sort(byZ);
      return {
        nodes: nodes.map((n) => ({ ...withCard(n), ...(n.src ? { src: absUrl(ctx, n.src) } : {}) })),
        edges: list(c.edges),
        viewport: c.viewport ?? null,
      };
    }
    case "dialogue":
      return { startId: c.startId ?? null, nodes: list(c.nodes).map((n) => (n.speakerCardId ? { ...n, speakerCard: cardRef(names, n.speakerCardId) } : n)) };
    case "chat": {
      const d = normalizeChat(c);
      return { settings: d.settings, members: d.members.map((m) => (m.cardId ? { ...m, card: cardRef(names, m.cardId) } : m)), channels: d.channels, messages: d.messages };
    }
    default:
      return { content: c };
  }
}

/** A card's looks (cover images) — see ~/lib/looks; list_card_looks has the full detail. */
function cardLooks(doc: DocRow) {
  const m = (doc.meta ?? {}) as Json;
  return looksOf({ coverUrl: doc.coverUrl, coverFocus: m.coverFocus ?? null, appearances: Array.isArray(m.appearances) ? m.appearances : [] });
}

export async function serializeDoc(ctx: McpContext, doc: DocRow, names: Names, types: TypeIndex, opts: { format?: Format; links?: boolean } = {}) {
  const format = opts.format ?? "full";
  const out: Json = { ...common(ctx, doc), folder: await folderName(doc.folderId) };
  if (doc.kind === "card") {
    const t = doc.typeId ? types.byId.get(doc.typeId) : undefined;
    const labels = await loadValueLabels(doc.worldId);
    const ctxIds = cardContextIds(doc.meta);
    Object.assign(out, {
      aliases: doc.aliases,
      type: t ? { id: t.id, name: t.name, path: types.path(t.id) } : null,
      coverUrl: absUrl(ctx, doc.coverUrl),
      coverOrientation: doc.coverOrientation,
      looks: cardLooks(doc).map((a) => ({ id: a.id, label: a.label ?? "", url: absUrl(ctx, a.url), ...(a.isDefault ? { isPrimary: true } : {}) })),
      ...(ctxIds.length ? { contexts: ctxIds.map(labels.context) } : {}),
      properties: serializeProperties(doc.properties, names, labels),
      blocks: serializeBlocks(doc, names, format),
    });
  } else {
    if (doc.aliases?.length) out.aliases = doc.aliases;
    if (doc.meta && Object.keys(doc.meta).length) out.meta = doc.meta;
    Object.assign(out, structuredContent(ctx, doc, names, format));
  }
  if (opts.links !== false) Object.assign(out, await linksOf(doc.worldId, doc.id, names));
  return out;
}

/** A document as Markdown (resources, prompts). Cards: header + properties + one `##` section per block. */
export function docMarkdown(ctx: McpContext, doc: DocRow, names: Names, types: TypeIndex, labels?: ValueLabels) {
  const lines: string[] = [`# ${doc.title}`, ""];
  if (doc.kind === "card") {
    const t = doc.typeId ? types.path(doc.typeId).join(" › ") : null;
    if (t) lines.push(`**Type:** ${t}  `);
    if (doc.aliases?.length) lines.push(`**Aliases:** ${doc.aliases.join(", ")}  `);
    const fmt = (p: PropertyEntry, value: PropertyEntry["value"] | undefined) =>
      p.kind === "card" || p.kind === "cards" ? [value].flat().filter(isStr).map((id) => `[[${names.title(id) ?? id}]]`).join(", ") : Array.isArray(value) ? value.join(", ") : value;
    const filled = (v: unknown) => v !== null && v !== "" && v !== undefined;
    for (const p of doc.properties ?? []) {
      const v = fmt(p, p.value);
      // per context / per period, as "Private: guarded; from Year 3: …"
      const extra: string[] = [];
      if (labels) {
        for (const o of p.temporal ?? []) extra.push(`from ${labels.period(o.sinceEpochId)}: ${fmt(p, o.value) || "—"}`);
        for (const c of p.contexts ?? []) {
          const name = labels.context(c.contextId);
          if (c.value !== undefined) extra.push(`${name}: ${fmt(p, c.value) || "—"}`);
          for (const o of c.temporal ?? []) extra.push(`${name} from ${labels.period(o.sinceEpochId)}: ${fmt(p, o.value) || "—"}`);
        }
      }
      if (filled(v) || extra.length) lines.push(`**${p.name}:** ${filled(v) ? v : "—"}${extra.length ? ` (${extra.join("; ")})` : ""}  `);
    }
    if (doc.coverUrl) lines.push(`**Cover:** ${absUrl(ctx, doc.coverUrl)}  `);
    lines.push("");
    for (const b of sortedBlocks(doc)) {
      if (!b.hideTitle) lines.push(`## ${b.title || "Untitled"}${b.hidden ? " (hidden from wiki)" : ""}`, "");
      if (b.kind === "text") lines.push(docToMd(b.doc, names), "");
      else if (b.docId) lines.push(`![[${names.title(b.docId) ?? b.docId}]]`, "");
      else if (b.kind === "gallery") lines.push(gallerySettings(b.data as Partial<GalleryBlockData>).items.map((it) => `![${it.caption ?? ""}](${absUrl(ctx, it.url)})`).join("\n"), "");
      else if (b.kind === "media") lines.push(`![${String((b.data as Json)?.caption ?? "")}](${absUrl(ctx, String((b.data as Json)?.src ?? ""))})`, "");
      else if (b.kind === "tool") lines.push(`<!-- ${String((b.data as Json)?.tool ?? "tool")} block -->`, "");
    }
  } else if (doc.kind === "note" || doc.kind === "draft") {
    lines.push(docToMd(doc.content as Json, names));
  } else {
    lines.push(`*${doc.kind} document — structured data:*`, "", "```json", JSON.stringify(structuredContent(ctx, doc, names, "markdown"), null, 1), "```");
  }
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}

// ─── World overview ─────────────────────────────────────────────────────────

export async function worldOverview(ctx: McpContext, world: World, role: Role) {
  const [kinds, archived, typeCounts, rels, folders, stories, media, recent, types, epochs, contexts] = await Promise.all([
    db.select({ kind: D.kind, n: count() }).from(D).where(and(eq(D.worldId, world.id), isNull(D.archivedAt), sql`(${D.meta}->>'storyId') is null`)).groupBy(D.kind),
    db.select({ n: count() }).from(D).where(and(eq(D.worldId, world.id), isNotNull(D.archivedAt))),
    db.select({ typeId: D.typeId, n: count() }).from(D).where(and(eq(D.worldId, world.id), eq(D.kind, "card"), isNull(D.archivedAt))).groupBy(D.typeId),
    db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, world.id)).orderBy(asc(schema.relationshipTypes.name)),
    db.select().from(schema.folders).where(eq(schema.folders.worldId, world.id)).orderBy(asc(schema.folders.sort), asc(schema.folders.name)),
    db.select({ id: schema.stories.id, title: schema.stories.title, format: schema.stories.format, published: schema.stories.published }).from(schema.stories).where(eq(schema.stories.worldId, world.id)),
    db.select({ n: count() }).from(schema.media).where(eq(schema.media.worldId, world.id)),
    db
      .select({ id: D.id, title: D.title, kind: D.kind, updatedAt: D.updatedAt })
      .from(D)
      .where(and(eq(D.worldId, world.id), isNull(D.archivedAt), sql`${D.kind} not in ('draft','storyflow')`))
      .orderBy(desc(D.updatedAt))
      .limit(10),
    loadTypes(world.id),
    listEpochs(world.id),
    listContexts(world.id),
  ]);
  const byType = new Map(typeCounts.map((r) => [r.typeId, r.n]));
  const prefs = world.preferences ?? ({} as World["preferences"]);
  return {
    id: world.id,
    name: world.name,
    slug: world.slug,
    description: world.description,
    genres: world.genres,
    iconUrl: absUrl(ctx, world.iconUrl),
    yourRole: role,
    starterKit: prefs.kit ?? null,
    themeId: world.themeId,
    vocabulary: resolveTerms(prefs.terms),
    preferences: { entityDetection: prefs.entityDetection, autoLink: prefs.autoLink, graphIncludeTrees: prefs.graphIncludeTrees ?? true, graphIncludePlacements: prefs.graphIncludePlacements ?? false },
    counts: { ...Object.fromEntries(kinds.map((k) => [k.kind, k.n])), archived: archived[0]?.n ?? 0, stories: stories.length, media: media[0]?.n ?? 0, uncategorisedCards: byType.get(null) ?? 0 },
    types: types.all.map((t) => serializeType(t, types, byType.get(t.id) ?? 0)),
    relationshipTypes: rels.map((r) => ({ id: r.id, name: r.name, inverseName: r.inverseName, lineStyle: r.lineStyle, color: r.color })),
    temporal: {
      enabled: !!prefs.temporal?.enabled,
      granularity: prefs.temporal?.granularity ?? "year",
      periods: chronological(epochs).map((e) => ({ id: e.id, name: e.name, range: epochRangeText(e) })),
    },
    /** Property contexts (Public, Private…): a card's values can differ per context — list_contexts, update_card `contextProperties`. */
    contexts: contexts.map((c) => ({ id: c.id, name: c.name })),
    folders: folders.map((f) => ({ id: f.id, name: f.name, parentId: f.parentId })),
    stories,
    calendarPresets: (world.calendarPresets ?? []).map((c) => ({ id: c.id, name: c.name })),
    wiki: {
      visibility: world.wiki?.visibility ?? "private",
      layout: world.wiki?.layout ?? "default",
      autoPublish: !!world.wiki?.autoPublish,
      publishedAt: world.wikiPublishedAt?.toISOString() ?? null,
      url: absUrl(ctx, `/wiki/${world.slug}`),
    },
    recentlyUpdated: recent.map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() })),
    url: appUrl(ctx, world.id),
  };
}
