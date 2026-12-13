// Where uploaded files live. Keys are the media rows' `path` ("<worldId>/<mediaId>.<ext>").
// Uses the Cloudflare R2 binding (`env.BUCKET`).
import path from "node:path";
import { getEnv, getR2Bucket, type R2BucketLike } from "./runtime.server";

export interface FileStorage {
  readonly kind: "r2" | "s3";
  put(key: string, body: Buffer | Uint8Array | string, mime: string): Promise<void>;
  /** The whole file, or null when it isn't there. */
  get(key: string): Promise<Buffer | null>;
  /** The first `bytes` bytes (image headers), or null. */
  head(key: string, bytes: number): Promise<Buffer | null>;
  exists(key: string): Promise<boolean>;
  delete(key: string): Promise<void>;
  /** Everything under a prefix, e.g. a deleted world's "<worldId>/". */
  deletePrefix(prefix: string): Promise<void>;
}

/** Keys are always "<worldId>/<file>" with forward slashes, and never climb out of their folder. */
export function storageKey(...parts: string[]) {
  const key = parts.join("/").replace(/\\/g, "/");
  if (key.split("/").some((p) => p === ".." || p === "")) throw new Error(`Bad storage key: ${key}`);
  return key;
}

function r2Storage(bucket: R2BucketLike): FileStorage {
  return {
    kind: "r2",
    async put(key, body, mime) {
      await bucket.put(key, typeof body === "string" ? Buffer.from(body) : body, {
        httpMetadata: { contentType: mime },
      });
    },
    async get(key) {
      const obj = await bucket.get(key);
      if (!obj) return null;
      return Buffer.from(await obj.arrayBuffer());
    },
    async head(key, bytes) {
      const obj = await bucket.get(key, { range: { offset: 0, length: bytes } });
      if (!obj) return null;
      return Buffer.from(await obj.arrayBuffer());
    },
    async exists(key) {
      const head = await bucket.head(key);
      return head !== null;
    },
    async delete(key) {
      await bucket.delete(key);
    },
    async deletePrefix(prefix) {
      let cursor: string | undefined;
      do {
        const page = await bucket.list({ prefix, cursor, limit: 1000 });
        if (page.objects.length) {
          await bucket.delete(page.objects.map((o) => o.key));
        }
        cursor = page.truncated ? page.cursor : undefined;
      } while (cursor);
    },
  };
}

export const UPLOAD_DIR = path.resolve(getEnv("UPLOAD_DIR") ?? "./uploads");

function resolveStorage(): FileStorage {
  const r2 = getR2Bucket();
  if (r2) return r2Storage(r2);
  throw new Error("No file storage configured: bind Cloudflare R2 (BUCKET) in wrangler.jsonc.");
}

export const storage: FileStorage = new Proxy({} as FileStorage, {
  get(_target, prop) {
    const instance = resolveStorage();
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});
