// Modify a document's Yjs state from the web server directly in Postgres.
import { eq } from "drizzle-orm";
import * as Y from "yjs";
import { applyPatch, deriveFromYDoc, seedYDoc, type DocPatch } from "~/collab/ydoc.server";
import { db, schema } from "./db.server";
import { invalidateNameIndex, recomputeLinks } from "./links.server";
import { normalizeLooks } from "./looks";

export async function applyDocPatch(docId: string, patch: DocPatch, _opts: { timeoutMs?: number } = {}) {
  await applyOffline(docId, patch);
}

async function applyOffline(docId: string, patch: DocPatch) {
  const row = await db.query.documents.findFirst({ where: eq(schema.documents.id, docId) });
  if (!row) return;
  const ydoc = new Y.Doc();
  if (row.yState && row.yState.length > 2) Y.applyUpdate(ydoc, row.yState);
  else seedYDoc(ydoc, row);
  applyPatch(ydoc, row.kind, patch);
  const { meta, content, contentText } = deriveFromYDoc(ydoc, row.kind);
  const properties = Array.isArray(meta.properties) ? meta.properties : row.properties;
  // Cover looks live in documents.meta — mirror them like the collab server's store does (server/collab.ts).
  const looks = Array.isArray(meta.appearances) && meta.appearances.length ? normalizeLooks({ appearances: meta.appearances, coverTemporal: Array.isArray(meta.coverTemporal) ? meta.coverTemporal : [] }) : null;
  await db
    .update(schema.documents)
    .set({
      yState: Y.encodeStateAsUpdate(ydoc),
      content,
      contentText,
      title: typeof meta.title === "string" && meta.title ? meta.title : row.title,
      aliases: Array.isArray(meta.aliases) ? meta.aliases : row.aliases,
      properties,
      coverUrl: meta.coverUrl === undefined ? row.coverUrl : meta.coverUrl,
      typeId: meta.typeId === undefined ? row.typeId : meta.typeId,
      icon: meta.icon === undefined ? row.icon : meta.icon,
      hidden: typeof meta.hidden === "boolean" ? meta.hidden : row.hidden,
      meta: {
        ...(row.meta ?? {}),
        ...(meta.coverFocus !== undefined ? { coverFocus: meta.coverFocus } : {}),
        ...(Array.isArray(meta.contexts) ? { contexts: meta.contexts } : {}),
        ...(Array.isArray(meta.appearances) ? { appearances: looks?.appearances ?? [] } : {}),
        ...(Array.isArray(meta.coverTemporal) || looks ? { coverTemporal: looks?.coverTemporal ?? meta.coverTemporal } : {}),
      },
      updatedAt: new Date(),
    })
    .where(eq(schema.documents.id, docId));
  invalidateNameIndex(row.worldId);
  await recomputeLinks({ id: docId, worldId: row.worldId, kind: row.kind, content, contentText, properties });
}
