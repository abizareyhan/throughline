// Manuscript: freeze the chats embedded in a chapter (docEmbed nodes) into the node itself (`attrs.chat`), so the
// public reader and the EPUB / PDF / DOCX exports show them without reading live documents.
// Hidden messages never leave; member names and pictures come from their cards at publish time.
import { and, eq, inArray, isNull } from "drizzle-orm";
import { db, schema } from "~/lib/db.server";
import { normalizeChat, sanitizeChat, type ChatData } from "./types";

type Node = { type?: string; attrs?: Record<string, any>; content?: Node[] };

export async function inlineChats<T>(worldId: string, doc: T): Promise<T> {
  const ids = new Set<string>();
  const walk = (n: Node | undefined) => {
    if (!n) return;
    if (n.type === "docEmbed" && n.attrs?.docId) ids.add(String(n.attrs.docId));
    n.content?.forEach(walk);
  };
  walk(doc as Node);
  if (!ids.size) return doc;

  const D = schema.documents;
  const chats = await db
    .select({ id: D.id, content: D.content })
    .from(D)
    .where(and(eq(D.worldId, worldId), inArray(D.id, [...ids]), eq(D.kind, "chat"), isNull(D.archivedAt)));
  if (!chats.length) return doc;

  const byId = new Map<string, ChatData>();
  const cardIds = new Set<string>();
  for (const c of chats) {
    const data = normalizeChat(sanitizeChat((c.content ?? {}) as Record<string, any>));
    byId.set(c.id, data);
    for (const m of data.members) if (m.cardId) cardIds.add(m.cardId);
  }
  const cards = cardIds.size
    ? await db.select({ id: D.id, title: D.title, coverUrl: D.coverUrl }).from(D).where(and(eq(D.worldId, worldId), inArray(D.id, [...cardIds])))
    : [];
  const cardById = new Map(cards.map((c) => [c.id, c]));
  for (const data of byId.values())
    data.members = data.members.map((m) => {
      const c = m.cardId ? cardById.get(m.cardId) : undefined;
      return c ? { ...m, name: c.title, avatarUrl: m.avatarUrl || c.coverUrl || null } : m;
    });

  const map = (n: Node): Node => {
    if (n.type === "docEmbed" && n.attrs?.docId && byId.has(String(n.attrs.docId))) return { ...n, attrs: { ...n.attrs, kind: "chat", chat: byId.get(String(n.attrs.docId)) } };
    return n.content ? { ...n, content: n.content.map(map) } : n;
  };
  return map(doc as Node) as T;
}
