import { and, desc, eq } from "drizzle-orm";
import * as Y from "yjs";
import { deriveFromYDoc, migrateLegacyCard, seedYDoc } from "~/collab/ydoc.server";
import { canEdit, getSessionToken, getWorldAccess, userFromToken } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { invalidateNameIndex, recomputeLinks } from "~/lib/links.server";
import { normalizeLooks } from "~/lib/looks";
import { publishDocument } from "~/lib/publish.server";
import type { Route } from "./+types/doc-yjs";

const SNAPSHOT_EVERY_MS = 10 * 60 * 1000;

async function authorize(request: Request, docId: string, includeYState: boolean) {
  const row = await db.query.documents.findFirst({
    where: eq(schema.documents.id, docId),
    ...(includeYState ? {} : { columns: { yState: false } }),
  });
  if (!row) throw new Response("Not found", { status: 404 });

  const url = new URL(request.url);
  const tokenParam = url.searchParams.get("token");
  if (tokenParam?.startsWith("share:")) {
    const link = await db.query.shareLinks.findFirst({
      where: and(eq(schema.shareLinks.id, tokenParam.slice(6)), eq(schema.shareLinks.documentId, docId)),
    });
    if (!link) throw new Response("Forbidden", { status: 403 });
    return { row, userId: null, editable: link.permission === "edit" };
  }

  const sessionToken = await getSessionToken(request);
  const user = await userFromToken(sessionToken);
  if (!user) throw new Response("Unauthenticated", { status: 401 });
  const access = await getWorldAccess(user.id, row.worldId);
  if (!access) throw new Response("Forbidden", { status: 403 });
  return { row, userId: user.id, editable: canEdit(access.role) };
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { row } = await authorize(request, params.docId, true);
  const ydoc = new Y.Doc();
  if (row.yState && row.yState.length > 2) {
    Y.applyUpdate(ydoc, row.yState);
    if (row.kind === "card") migrateLegacyCard(ydoc);
  } else {
    seedYDoc(ydoc, row);
  }
  const bytes = Y.encodeStateAsUpdate(ydoc);
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "content-type": "application/octet-stream",
      "cache-control": "no-store",
    },
  });
}

export async function action({ request, params }: Route.ActionArgs) {
  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const { row, userId, editable } = await authorize(request, params.docId, false);
  if (!editable) return new Response("Forbidden", { status: 403 });

  const buf = new Uint8Array(await request.arrayBuffer());
  if (!buf.byteLength) return new Response(null, { status: 204 });

  const ydoc = new Y.Doc();
  Y.applyUpdate(ydoc, buf);

  const { meta, content, contentText, i18n } = deriveFromYDoc(ydoc, row.kind);
  const state = Y.encodeStateAsUpdate(ydoc);
  const title = typeof meta.title === "string" && meta.title.trim() ? meta.title : row.title;
  const properties = Array.isArray(meta.properties) ? meta.properties : row.properties;
  const looks =
    Array.isArray(meta.appearances) && meta.appearances.length
      ? normalizeLooks({
          appearances: meta.appearances,
          coverTemporal: Array.isArray(meta.coverTemporal) ? meta.coverTemporal : [],
        })
      : null;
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
    .where(eq(schema.documents.id, row.id));

  if (title !== row.title || JSON.stringify(aliases) !== JSON.stringify(row.aliases)) {
    invalidateNameIndex(row.worldId);
  }
  const linksChanged =
    contentText !== row.contentText ||
    JSON.stringify(properties) !== JSON.stringify(row.properties) ||
    JSON.stringify(content) !== JSON.stringify(row.content);

  const [last, world] = await Promise.all([
    db.query.revisions.findFirst({
      where: eq(schema.revisions.documentId, row.id),
      orderBy: desc(schema.revisions.createdAt),
      columns: { createdAt: true, contentText: true },
    }),
    db.query.worlds.findFirst({ where: eq(schema.worlds.id, row.worldId), columns: { wiki: true } }),
    linksChanged ? recomputeLinks({ id: row.id, worldId: row.worldId, kind: row.kind, content, contentText, properties }) : Promise.resolve(),
  ]);

  if (!last || (Date.now() - last.createdAt.getTime() > SNAPSHOT_EVERY_MS && last.contentText !== contentText)) {
    await db.insert(schema.revisions).values({
      id: newId(),
      documentId: row.id,
      title,
      content,
      contentText,
      yState: state,
      createdBy: userId,
    });
  }

  if (world?.wiki?.autoPublish) await publishDocument(row.worldId, row.id);

  return new Response(null, { status: 204 });
}
