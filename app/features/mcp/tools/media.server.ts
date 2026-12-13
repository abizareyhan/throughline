// Media library: list, import from URL (server-side download with SSRF guard), delete.
import path from "node:path";
import { and, desc, eq, or } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "~/lib/db.server";
import { MAX_FILE_BYTES, mediaInWorld, saveUpload } from "~/lib/media.server";
import { getEnv } from "~/lib/runtime.server";
import { storage } from "~/lib/storage.server";
import { fail, worldFor, type McpContext } from "../context.server";
import { imageSize } from "../image.server";
import { defineTool } from "../registry.server";
import { absUrl, pageInput, paginate } from "../util.server";

const worldId = z.string();
const MIME_BY_EXT: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif", webp: "image/webp", svg: "image/svg+xml", avif: "image/avif", mp3: "audio/mpeg", ogg: "audio/ogg", wav: "audio/wav", m4a: "audio/mp4", flac: "audio/flac", mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", pdf: "application/pdf", glb: "model/gltf-binary", gltf: "model/gltf+json" };
const EXT_BY_MIME = Object.fromEntries(Object.entries(MIME_BY_EXT).map(([e, m]) => [m, e]));

function isIPv4(ip: string): boolean {
  const parts = ip.split(".");
  return parts.length === 4 && parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}

function privateAddress(ip: string): boolean {
  if (ip.startsWith("::ffff:")) return privateAddress(ip.slice(7));
  if (isIPv4(ip)) {
    const [a, b] = ip.split(".").map(Number);
    return a === 0 || a === 10 || a === 127 || a >= 224 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
  }
  const x = ip.toLowerCase();
  return x === "::" || x === "::1" || x.startsWith("fc") || x.startsWith("fd") || x.startsWith("fe8") || x.startsWith("fe9") || x.startsWith("fea") || x.startsWith("feb");
}

async function assertPublic(host: string) {
  if (getEnv("THROUGHLINE_MCP_ALLOW_PRIVATE_URLS") === "1") return;
  const h = host.replace(/^\[|\]$/g, "");
  if (h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local") || privateAddress(h)) {
    fail(`Refusing to download from ${host}: it points at a private or loopback address (set THROUGHLINE_MCP_ALLOW_PRIVATE_URLS=1 on the server to allow).`);
  }
}

/** Download with a size cap, following at most 3 redirects (each hop re-checked). */
async function download(raw: string) {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    fail("That is not a valid URL.");
  }
  for (let hop = 0; hop < 4; hop++) {
    if (url.protocol !== "https:" && url.protocol !== "http:") fail("Only http(s) URLs can be imported.");
    await assertPublic(url.hostname);
    const res = await fetch(url, { redirect: "manual", signal: AbortSignal.timeout(25_000), headers: { "user-agent": "Throughline-MCP/1.0 (+self-hosted worldbuilding)" } });
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      url = new URL(loc, url);
      continue;
    }
    if (!res.ok || !res.body) fail(`Download failed: HTTP ${res.status}.`);
    if (Number(res.headers.get("content-length") ?? 0) > MAX_FILE_BYTES) fail("Files must be under 25 MB.");
    const chunks: Uint8Array[] = [];
    let total = 0;
    const reader = res.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > MAX_FILE_BYTES) {
        await reader.cancel();
        fail("Files must be under 25 MB.");
      }
      chunks.push(value);
    }
    return { buf: Buffer.concat(chunks), mime: (res.headers.get("content-type") ?? "").split(";")[0].trim().toLowerCase(), url };
  }
  fail("Too many redirects.");
}

/**
 * Download a public http(s) URL into the world's media library (caller checks the editor role). `accept` rejects
 * the file by its type before anything is stored (e.g. images only).
 */
export async function importFromUrl(ctx: McpContext, worldIdValue: string, raw: string, opts: { filename?: string; tags?: string[]; accept?: (mime: string) => boolean; what?: string } = {}) {
  const { buf, mime: served, url } = await download(raw);
  const fromName = (opts.filename ?? path.basename(decodeURIComponent(url.pathname)) ?? "").trim();
  const ext = /\.([a-z0-9]+)$/i.exec(fromName)?.[1]?.toLowerCase();
  const mime = served && served !== "application/octet-stream" && served !== "binary/octet-stream" ? served : (ext && MIME_BY_EXT[ext]) || served;
  if (opts.accept && !opts.accept(mime)) fail(`${raw} is not ${opts.what ?? "a supported file"} (it was served as ${mime || "an unknown type"}).`);
  const filename = ext ? fromName : `${fromName || "download"}.${EXT_BY_MIME[mime] ?? "bin"}`;
  const saved = await saveUpload({ worldId: worldIdValue, userId: ctx.user.id, file: new File([new Uint8Array(buf)], filename.slice(0, 200), { type: mime }), tags: opts.tags });
  const dims = saved.mime.startsWith("image/") ? imageSize(buf) : null;
  if (dims) await db.update(schema.media).set({ width: dims.width, height: dims.height }).where(eq(schema.media.id, saved.id));
  return { id: saved.id, url: saved.url, absoluteUrl: absUrl(ctx, saved.url), mime: saved.mime, filename: saved.filename, size: buf.length, ...(dims ?? {}) };
}

/**
 * An image URL for looks and galleries. Local paths (/media/<id>, also given as an absolute link to this server) are kept —
 * uploads must belong to the world (or the bundled library) and be images; http(s) URLs are downloaded into the media
 * library first (same guard as import_media_from_url) unless `keepExternal`. `cache` dedupes repeats within one call.
 */
export async function imageUrlFor(ctx: McpContext, worldIdValue: string, raw: string, opts: { keepExternal?: boolean; cache?: Map<string, string> } = {}) {
  let src = raw.trim();
  const cached = opts.cache?.get(src);
  if (cached) return cached;
  const base = ctx.baseUrl.replace(/\/$/, "");
  if (base && src.startsWith(`${base}/`)) src = src.slice(base.length);
  let out: string;
  if (src.startsWith("/") && !src.startsWith("//")) {
    const id = /^\/media\/([a-z0-9]+)/.exec(src)?.[1];
    if (id) {
      const row = await db.query.media.findFirst({ where: eq(schema.media.id, id), columns: { worldId: true, bundled: true, mime: true } });
      if (!row || (row.worldId !== worldIdValue && !row.bundled)) fail(`No media ${id} in this world (list_media).`);
      if (!row.mime.startsWith("image/")) fail(`${src} is not an image (${row.mime}).`);
    }
    out = src;
  } else {
    let url: URL;
    try {
      url = new URL(src);
    } catch {
      fail(`“${raw}” is not an image URL — use a /media/<id> URL (list_media) or an http(s) link.`);
    }
    if (url.protocol !== "https:" && url.protocol !== "http:") fail(`“${raw}” is not an http(s) image URL.`);
    out = opts.keepExternal ? url.toString() : (await importFromUrl(ctx, worldIdValue, url.toString(), { accept: (m) => m.startsWith("image/"), what: "an image" })).url;
  }
  opts.cache?.set(raw.trim(), out);
  return out;
}

const kindOf = (mime: string) => (mime.startsWith("image/") ? "image" : mime.startsWith("audio/") ? "audio" : mime.startsWith("video/") ? "video" : mime === "application/pdf" ? "pdf" : mime.startsWith("model/") ? "model" : "other");

export const mediaTools = [
  defineTool({
    name: "list_media",
    title: "List media",
    kind: "read",
    description: "The world's uploaded files (and optionally the bundled library): id, URL (/media/<id> — usable as cover, map background, media block or canvas image), type, size, tags.",
    input: { worldId, kind: z.enum(["image", "audio", "video", "pdf", "model"]).optional(), tag: z.string().optional(), includeBundled: z.boolean().optional(), ...pageInput },
    output: { items: z.array(z.any()), total: z.number() },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId);
      const rows = await db
        .select()
        .from(schema.media)
        .where(args.includeBundled ? or(eq(schema.media.worldId, args.worldId), eq(schema.media.bundled, true)) : eq(schema.media.worldId, args.worldId))
        .orderBy(desc(schema.media.createdAt));
      const items = rows
        .filter((m) => (!args.kind || kindOf(m.mime) === args.kind) && (!args.tag || m.tags.some((t) => t.toLowerCase() === args.tag!.toLowerCase())))
        .map((m) => ({ id: m.id, url: `/media/${m.id}`, absoluteUrl: absUrl(ctx, `/media/${m.id}`), filename: m.filename, mime: m.mime, kind: kindOf(m.mime), size: m.size, width: m.width, height: m.height, tags: m.tags, bundled: m.bundled, createdAt: m.createdAt.toISOString() }));
      return paginate(items, args.limit, args.offset);
    },
  }),

  defineTool({
    name: "import_media_from_url",
    title: "Import media from URL",
    kind: "write",
    openWorld: true,
    description: "Download an image, audio, video, PDF or 3D model (max 25 MB) from a public http(s) URL into the world's media library. Returns its /media/<id> URL (and pixel size for images) for covers, map backgrounds, media blocks and canvases.",
    input: { worldId, url: z.string().url(), filename: z.string().optional(), tags: z.array(z.string()).optional() },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      return importFromUrl(ctx, args.worldId, args.url, { filename: args.filename, tags: args.tags });
    },
  }),

  defineTool({
    name: "delete_media",
    title: "Delete media",
    kind: "destructive",
    description: "Permanently delete an uploaded file from the world's media library (documents that use its URL will show a broken image).",
    input: { worldId, mediaId: z.string() },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const item = (await mediaInWorld(args.worldId, args.mediaId)) ?? fail(`No media ${args.mediaId} in this world.`);
      await db.delete(schema.media).where(and(eq(schema.media.id, item.id), eq(schema.media.worldId, args.worldId)));
      await storage.delete(item.path);
      return { ok: true, deleted: item.id };
    },
  }),
];
