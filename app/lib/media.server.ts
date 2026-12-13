import { and, eq, inArray, isNotNull, sum } from "drizzle-orm";
import { db, schema } from "./db.server";
import { newId } from "./ids";
import { creditOf, mediaIdFromUrl, type MediaCredit, type MediaSource } from "./media-source";
import { limitsEnforced, limitsFor } from "./plans";
import { storage, storageKey } from "./storage.server";
import { LimitError } from "./world.server";

export const MAX_FILE_BYTES = 25 * 1024 * 1024;

const ALLOWED = /^(image\/(png|jpe?g|gif|webp|svg\+xml|avif)|audio\/(mpeg|ogg|wav|webm|mp4|x-m4a|aac|flac)|video\/(mp4|webm|quicktime)|application\/pdf|model\/gltf-binary|model\/gltf\+json)$/;

/** Browsers often send "" or octet-stream for 3D models — infer from the extension. */
function effectiveType(file: File) {
  const ext = (file.name.split(".").pop() ?? "").toLowerCase();
  if (!file.type || file.type === "application/octet-stream") {
    if (ext === "glb") return "model/gltf-binary";
    if (ext === "gltf") return "model/gltf+json";
    if (ext === "pdf") return "application/pdf";
  }
  return file.type;
}

export async function storageUsed(worldId: string) {
  const [{ total }] = await db.select({ total: sum(schema.media.size) }).from(schema.media).where(eq(schema.media.worldId, worldId));
  return Number(total ?? 0);
}

export async function saveUpload(opts: { worldId: string; userId: string; file: File; tags?: string[] }) {
  const { file } = opts;
  const mime = effectiveType(file);
  if (!ALLOWED.test(mime)) throw new LimitError(`Unsupported file type: ${mime || "unknown"}`);
  if (file.size > MAX_FILE_BYTES) throw new LimitError("Files must be under 25 MB.");
  if (limitsEnforced()) {
    const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, opts.worldId), columns: { ownerId: true } });
    const owner = world && (await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } }));
    const limitMb = limitsFor(owner?.plan).storageMb;
    if ((await storageUsed(opts.worldId)) + file.size > limitMb * 1024 * 1024) throw new LimitError(`Storage limit reached (${limitMb} MB).`);
  }
  const id = newId();
  const ext = (file.name.split(".").pop() ?? "bin").toLowerCase().replace(/[^a-z0-9]/g, "").slice(0, 6) || "bin";
  const rel = storageKey(opts.worldId, `${id}.${ext}`);
  await storage.put(rel, Buffer.from(await file.arrayBuffer()), mime);
  await db.insert(schema.media).values({
    id,
    worldId: opts.worldId,
    uploaderId: opts.userId,
    filename: file.name.slice(0, 200),
    mime,
    size: file.size,
    path: rel,
    tags: opts.tags ?? [],
  });
  return { id, url: `/media/${id}`, mime, filename: file.name };
}

export async function mediaInWorld(worldId: string, id: string) {
  return db.query.media.findFirst({ where: and(eq(schema.media.id, id), eq(schema.media.worldId, worldId)) });
}

/** Store generated / imported bytes (stock photos, avatars) with their source + licence. */
export async function saveBuffer(opts: {
  worldId: string;
  userId: string | null;
  data: Buffer | string;
  mime: string;
  ext: string;
  filename: string;
  tags?: string[];
  width?: number | null;
  height?: number | null;
  source?: MediaSource | null;
}) {
  const bytes = typeof opts.data === "string" ? Buffer.from(opts.data) : opts.data;
  if (limitsEnforced()) {
    const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, opts.worldId), columns: { ownerId: true } });
    const owner = world && (await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } }));
    const limitMb = limitsFor(owner?.plan).storageMb;
    if ((await storageUsed(opts.worldId)) + bytes.length > limitMb * 1024 * 1024) throw new LimitError(`Storage limit reached (${limitMb} MB).`);
  }
  const id = newId();
  const rel = storageKey(opts.worldId, `${id}.${opts.ext}`);
  await storage.put(rel, bytes, opts.mime);
  const filename = opts.filename.slice(0, 200);
  await db.insert(schema.media).values({
    id,
    worldId: opts.worldId,
    uploaderId: opts.userId,
    filename,
    mime: opts.mime,
    size: bytes.length,
    path: rel,
    width: opts.width ?? null,
    height: opts.height ?? null,
    tags: opts.tags ?? [],
    source: opts.source ?? null,
  });
  return { id, url: `/media/${id}`, mime: opts.mime, filename };
}

/** Credits for imported images among `urls` (keyed by media id). Uploads have no source → no entry. */
export async function mediaCredits(urls: Array<string | null | undefined>): Promise<Record<string, MediaCredit>> {
  const ids = [...new Set(urls.map(mediaIdFromUrl).filter((x): x is string => !!x))];
  if (!ids.length) return {};
  const rows = await db.select({ id: schema.media.id, source: schema.media.source }).from(schema.media).where(and(inArray(schema.media.id, ids.slice(0, 500)), isNotNull(schema.media.source)));
  const out: Record<string, MediaCredit> = {};
  for (const r of rows) {
    const c = creditOf(r.source);
    if (c) out[r.id] = c;
  }
  return out;
}
