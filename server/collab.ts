/**
 * Real-time collaboration server (Hocuspocus / Yjs).
 * Run with: npm run dev:collab   (tsx server/collab.ts)
 *
 * - Auth: provider token = session token (or "share:<token>" for edit share links).
 * - Persistence: Y state in documents.y_state; on store we derive content/contentText/meta
 *   columns, recompute graph links, snapshot revisions and auto-publish the wiki.
 * - POST /internal/apply  { docId, patch }  lets the web app modify live docs safely.
 */
import "dotenv/config";
import { Server } from "@hocuspocus/server";
import { and, desc, eq } from "drizzle-orm";
import * as Y from "yjs";
import { docIdFromRoom, docRoomName } from "~/collab/kinds";
import { applyPatch, deriveFromYDoc, migrateLegacyCard, seedYDoc, type DocPatch } from "~/collab/ydoc.server";
import { canEdit, getWorldAccess, userFromToken } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { normalizeLooks } from "~/lib/looks";
import { invalidateNameIndex, recomputeLinks } from "~/lib/links.server";
import { publishDocument } from "~/lib/publish.server";

const PORT = Number(process.env.COLLAB_PORT ?? 5181);
const SECRET = process.env.SESSION_SECRET ?? "dev-secret";
const SNAPSHOT_EVERY_MS = 10 * 60 * 1000;

interface Ctx {
  user?: { id: string; name: string; color: string };
  docId: string;
  worldId: string;
}

async function loadRow(docId: string) {
  return db.query.documents.findFirst({ where: eq(schema.documents.id, docId) });
}

async function persist(docId: string, ydoc: Y.Doc, userId: string | null) {
  const row = await loadRow(docId);
  if (!row) return;
  const { meta, content, contentText, i18n } = deriveFromYDoc(ydoc, row.kind);
  const state = Y.encodeStateAsUpdate(ydoc);
  const title = typeof meta.title === "string" && meta.title.trim() ? meta.title : row.title;
  const properties = Array.isArray(meta.properties) ? meta.properties : row.properties;
  // Looks: old per-look `epochId`s become "By period" rules and dead fields are dropped (cover URL untouched).
  const looks = Array.isArray(meta.appearances) && meta.appearances.length ? normalizeLooks({ appearances: meta.appearances, coverTemporal: Array.isArray(meta.coverTemporal) ? meta.coverTemporal : [] }) : null;
  const aliases = Array.isArray(meta.aliases) ? meta.aliases : row.aliases;

  await db
    .update(schema.documents)
    .set({
      yState: state,
      content,
      contentText,
      i18n,
      title,
      aliases,
      properties,
      coverUrl: meta.coverUrl === undefined ? row.coverUrl : meta.coverUrl,
      coverOrientation: meta.coverOrientation ?? row.coverOrientation,
      typeId: meta.typeId === undefined ? row.typeId : meta.typeId,
      icon: meta.icon === undefined ? row.icon : meta.icon,
      hidden: typeof meta.hidden === "boolean" ? meta.hidden : row.hidden,
      meta: {
        ...(row.meta ?? {}),
        ...(meta.coverSize ? { coverSize: meta.coverSize } : {}),
        ...(meta.coverFocus !== undefined ? { coverFocus: meta.coverFocus } : {}),
        ...(meta.coverLooks ? { coverLooks: meta.coverLooks } : {}),
        ...(Array.isArray(meta.contexts) ? { contexts: meta.contexts } : {}),
        ...(Array.isArray(meta.appearances) ? { appearances: looks?.appearances ?? [] } : {}),
        ...(Array.isArray(meta.coverTemporal) || looks ? { coverTemporal: looks?.coverTemporal ?? meta.coverTemporal } : {}),
      },
      updatedAt: new Date(),
      updatedBy: userId ?? row.updatedBy,
    })
    .where(eq(schema.documents.id, docId));

  if (title !== row.title || JSON.stringify(aliases) !== JSON.stringify(row.aliases)) invalidateNameIndex(row.worldId);
  await recomputeLinks({ id: docId, worldId: row.worldId, kind: row.kind, content, contentText, properties });

  // Version history: at most one automatic snapshot every 10 minutes per document.
  const last = await db.query.revisions.findFirst({
    where: eq(schema.revisions.documentId, docId),
    orderBy: desc(schema.revisions.createdAt),
    columns: { createdAt: true, contentText: true },
  });
  if (!last || (Date.now() - last.createdAt.getTime() > SNAPSHOT_EVERY_MS && last.contentText !== contentText)) {
    await db.insert(schema.revisions).values({ id: newId(), documentId: docId, title, content, contentText, yState: state, createdBy: userId });
  }

  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, row.worldId), columns: { wiki: true } });
  if (world?.wiki?.autoPublish) await publishDocument(row.worldId, docId);
}

const server = new Server<Ctx>({
  port: PORT,
  debounce: 1200,
  maxDebounce: 6000,
  unloadImmediately: false,

  async onAuthenticate({ token, documentName, connectionConfig }) {
    const docId = docIdFromRoom(documentName);
    if (!docId) throw new Error("Unknown room");
    const row = await db.query.documents.findFirst({
      where: eq(schema.documents.id, docId),
      columns: { id: true, worldId: true },
    });
    if (!row) throw new Error("Not found");

    if (token?.startsWith("share:")) {
      const link = await db.query.shareLinks.findFirst({
        where: and(eq(schema.shareLinks.id, token.slice(6)), eq(schema.shareLinks.documentId, docId)),
      });
      if (!link) throw new Error("Forbidden");
      if (link.permission !== "edit") connectionConfig.readOnly = true;
      return { docId, worldId: row.worldId };
    }

    const user = await userFromToken(token);
    if (!user) throw new Error("Unauthenticated");
    const access = await getWorldAccess(user.id, row.worldId);
    if (!access) throw new Error("Forbidden");
    if (!canEdit(access.role)) connectionConfig.readOnly = true;
    return { user: { id: user.id, name: user.username, color: user.avatarColor }, docId, worldId: row.worldId };
  },

  async onLoadDocument({ document, documentName }) {
    const docId = docIdFromRoom(documentName)!;
    const row = await loadRow(docId);
    if (!row) return document;
    if (row.yState && row.yState.length > 2) {
      Y.applyUpdate(document, row.yState);
      // Cards saved as an ordered block list become one body document before anyone connects.
      if (row.kind === "card") migrateLegacyCard(document);
    } else {
      seedYDoc(document, row);
    }
    return document;
  },

  async onStoreDocument({ document, documentName, lastContext }) {
    const docId = docIdFromRoom(documentName);
    if (!docId) return;
    try {
      await persist(docId, document, lastContext?.user?.id ?? null);
    } catch (err) {
      console.error(`[collab] store failed for ${docId}`, err);
    }
  },

  async onRequest({ request, response }) {
    if (request.method !== "POST" || !request.url?.startsWith("/internal/apply")) return;
    // Handle it here and stop the default hook chain.
    throw await (async () => {
      try {
        if (request.headers["x-internal-secret"] !== SECRET) {
          response.writeHead(403).end("forbidden");
          return null;
        }
        const chunks: Buffer[] = [];
        for await (const c of request) chunks.push(c as Buffer);
        const { docId, patch } = JSON.parse(Buffer.concat(chunks).toString("utf8")) as { docId: string; patch: DocPatch };
        const row = await loadRow(docId);
        if (!row) {
          response.writeHead(404).end("not found");
          return null;
        }
        const conn = await server.hocuspocus.openDirectConnection(docRoomName(docId), { docId, worldId: row.worldId });
        await conn.transact((doc) => applyPatch(doc, row.kind, patch));
        await conn.disconnect();
        response.writeHead(200, { "content-type": "application/json" }).end('{"ok":true}');
      } catch (err) {
        console.error("[collab] /internal/apply", err);
        response.writeHead(500).end("error");
      }
      return null;
    })();
  },
});

server.listen().then(() => console.log(`[collab] Hocuspocus listening on ws://localhost:${PORT}`));
