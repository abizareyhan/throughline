// Wiki publishing: builds a sanitised snapshot in `published_documents`.
// The public wiki ONLY reads that table, so secrets can never leak from live documents.
// The in-app wiki preview uses the same helpers (snapshot / isPublishable) so it is a true preview.
import { and, eq, isNull } from "drizzle-orm";
import type { Doc } from "~/db/schema";
import { db, schema } from "./db.server";
import { cardBodyFromContent, cardTranslationBody } from "~/collab/cardDoc";
import { hasTiptapContent, type DocI18n, type DocTranslation } from "~/i18n/content";
import { stripSecrets, tiptapToText } from "./derive";
import { sanitizeChat } from "~/features/tools/chat/types";
import { COVER_LOOKS_DISPLAYS, looksOf } from "./looks";
import type { CardAppearance, CoverLooksDisplay } from "./types";

export const PUBLISHABLE_KINDS = new Set(["card", "map", "timeline", "tree", "canvas", "note", "chat"]);

export interface PublishContext {
  hiddenTypes: Set<string>;
  hiddenKinds: Set<string>;
}

export function sanitizeStructured(kind: string, content: Record<string, any>) {
  const drop = (col: Record<string, any> | undefined) =>
    Object.fromEntries(Object.entries(col ?? {}).filter(([, v]) => !(v && typeof v === "object" && (v as any).hidden)));
  if (kind === "map")
    return {
      ...content,
      pins: drop(content.pins),
      zones: drop(content.zones),
      labels: drop(content.labels),
      paths: drop(content.paths),
      walls: drop(content.walls),
      fixtures: drop(content.fixtures),
    };
  if (kind === "timeline") return { ...content, items: drop(content.items) };
  if (kind === "tree") return { ...content, nodes: drop(content.nodes) };
  if (kind === "canvas") return { ...content, nodes: drop(content.nodes) };
  if (kind === "chat") return sanitizeChat(content);
  return content;
}

/** Type ids hidden from the site (types with siteVisible=false, and all their subtypes). */
export async function hiddenTypeIds(worldId: string) {
  const types = await db.select().from(schema.cardTypes).where(eq(schema.cardTypes.worldId, worldId));
  const hidden = new Set(types.filter((t) => t.settings?.siteVisible === false).map((t) => t.id));
  let grew = true;
  while (grew) {
    grew = false;
    for (const t of types) if (t.parentId && hidden.has(t.parentId) && !hidden.has(t.id)) (hidden.add(t.id), (grew = true));
  }
  return hidden;
}

export async function publishContext(worldId: string, hiddenKinds?: string[]): Promise<PublishContext> {
  return { hiddenTypes: await hiddenTypeIds(worldId), hiddenKinds: new Set(hiddenKinds ?? []) };
}

/** Whether a (live) document belongs on the published site. */
export function isPublishable(doc: Pick<Doc, "kind" | "hidden" | "typeId" | "archivedAt" | "meta">, ctx: PublishContext) {
  if (doc.archivedAt || doc.hidden) return false;
  if (!PUBLISHABLE_KINDS.has(doc.kind) || ctx.hiddenKinds.has(doc.kind)) return false;
  if (doc.typeId && ctx.hiddenTypes.has(doc.typeId)) return false;
  if (doc.kind === "note" && (doc.meta as any)?.storyId) return false;
  return true;
}

/**
 * Translations safe to publish: secrets and hidden blocks stripped from every translated body (they never
 * leak in any language); `contentText` = the language's search text.
 */
export function sanitizeTranslations(doc: Pick<Doc, "kind" | "i18n" | "content">): DocI18n {
  const out: DocI18n = {};
  for (const [lang, tr] of Object.entries(doc.i18n ?? {})) {
    if (!tr) continue;
    const t: DocTranslation = {};
    const text: string[] = [];
    if (tr.title?.trim()) (t.title = tr.title), text.push(tr.title);
    if (tr.aliases?.length) (t.aliases = tr.aliases), text.push(...tr.aliases);
    if (doc.kind === "card") {
      if (tr.props) {
        t.props = tr.props;
        for (const p of Object.values(tr.props)) text.push(Array.isArray(p.value) ? p.value.join(" ") : typeof p.value === "string" ? p.value : "", ...Object.values(p.options ?? {}));
      }
      const body = cardTranslationBody(doc.content, tr, lang);
      const d = body && stripSecrets(body as any);
      if (d && hasTiptapContent(d)) (t.body = d), text.push(tiptapToText(d));
    } else if (doc.kind === "note" && tr.body) {
      const d = stripSecrets(tr.body as any);
      if (d && hasTiptapContent(d)) (t.body = d), text.push(tiptapToText(d));
    }
    t.contentText = text.filter(Boolean).join("\n").trim();
    if (Object.keys(t).length > 1 || t.contentText) out[lang] = t;
  }
  return out;
}

/** A card's looks for the wiki (legacy shapes normalised) and how its cover shows them — nothing else from `meta`. */
export function publicLooks(doc: Pick<Doc, "coverUrl" | "meta">): { appearances: CardAppearance[]; coverLooks?: CoverLooksDisplay } {
  const meta = (doc.meta ?? {}) as { appearances?: CardAppearance[]; coverFocus?: { x: number; y: number } | null; coverLooks?: unknown };
  const appearances = looksOf({ coverUrl: doc.coverUrl, coverFocus: meta.coverFocus, appearances: Array.isArray(meta.appearances) ? meta.appearances : [] });
  const coverLooks = COVER_LOOKS_DISPLAYS.find((d) => d === meta.coverLooks);
  return coverLooks ? { appearances, coverLooks } : { appearances };
}

/** The sanitised row stored in published_documents. */
export function snapshot(doc: Doc) {
  let data: Record<string, unknown>;
  let searchText = doc.title;
  let i18n: DocI18n;
  if (doc.kind === "card") {
    const body = stripSecrets(cardBodyFromContent(doc.content)) ?? { type: "doc", content: [] };
    data = { body, properties: doc.properties, coverOrientation: doc.coverOrientation, ...publicLooks(doc) };
    searchText += "\n" + tiptapToText(body);
    i18n = sanitizeTranslations(doc);
  } else if (doc.kind === "note") {
    const body = stripSecrets(doc.content as any) ?? { type: "doc", content: [] };
    data = { body };
    searchText += "\n" + tiptapToText(body);
    i18n = sanitizeTranslations(doc);
  } else {
    data = { content: sanitizeStructured(doc.kind, doc.content as any) };
    // Structured docs carry element translations inline (`i18n` maps); only the title lives here.
    i18n = sanitizeTranslations(doc);
  }
  return {
    i18n,
    worldId: doc.worldId,
    documentId: doc.id,
    kind: doc.kind,
    title: doc.title,
    typeId: doc.typeId,
    coverUrl: doc.coverUrl,
    aliases: doc.aliases,
    data,
    searchText,
    publishedAt: new Date(),
  };
}

export async function publishWorld(worldId: string) {
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, worldId) });
  if (!world) return 0;
  const ctx = await publishContext(worldId, world.wiki?.hiddenKinds);
  const docs = await db
    .select()
    .from(schema.documents)
    .where(and(eq(schema.documents.worldId, worldId), isNull(schema.documents.archivedAt)));
  const rows = docs.filter((d) => isPublishable(d, ctx)).map(snapshot);
  await db.transaction(async (tx) => {
    await tx.delete(schema.publishedDocuments).where(eq(schema.publishedDocuments.worldId, worldId));
    if (rows.length) await tx.insert(schema.publishedDocuments).values(rows);
    await tx.update(schema.worlds).set({ wikiPublishedAt: new Date() }).where(eq(schema.worlds.id, worldId));
  });
  return rows.length;
}

/** Re-publish a single document (used by auto-publish). No-op unless the wiki is live. */
export async function publishDocument(worldId: string, docId: string) {
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, worldId) });
  if (!world || world.wiki?.visibility === "private" || !world.wikiPublishedAt) return;
  const doc = await db.query.documents.findFirst({ where: eq(schema.documents.id, docId) });
  const ctx = await publishContext(worldId, world.wiki?.hiddenKinds);
  await db
    .delete(schema.publishedDocuments)
    .where(and(eq(schema.publishedDocuments.worldId, worldId), eq(schema.publishedDocuments.documentId, docId)));
  if (!doc || !isPublishable(doc, ctx)) return;
  await db.insert(schema.publishedDocuments).values(snapshot(doc));
}
