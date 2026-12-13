import { AsyncLocalStorage } from "node:async_hooks";

export interface R2ObjectLike {
  key: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

export interface R2BucketLike {
  put(key: string, value: unknown, options?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
  get(key: string, options?: { range?: { offset?: number; length?: number } }): Promise<R2ObjectLike | null>;
  head(key: string): Promise<unknown | null>;
  delete(keys: string | string[]): Promise<void>;
  list(options?: { prefix?: string; cursor?: string; limit?: number }): Promise<{
    objects: Array<{ key: string }>;
    truncated: boolean;
    cursor?: string;
  }>;
}

export interface WorkerEnv {
  DATABASE_URL?: string;
  SESSION_SECRET?: string;
  NODE_ENV?: string;
  THROUGHLINE_PUBLIC_URL?: string;
  THROUGHLINE_MCP_ALLOW_PRIVATE_URLS?: string;
  UNSPLASH_ACCESS_KEY?: string;
  PEXELS_API_KEY?: string;
  PIXABAY_API_KEY?: string;
  S3_BUCKET?: string;
  S3_ENDPOINT?: string;
  S3_REGION?: string;
  S3_FORCE_PATH_STYLE?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  BUCKET?: R2BucketLike;
  [key: string]: unknown;
}

interface RuntimeContext {
  env: WorkerEnv;
  db?: unknown;
  cache?: Map<string, unknown>;
}

const storage = new AsyncLocalStorage<RuntimeContext>();

export function runWithRuntime<T>(ctx: RuntimeContext, fn: () => Promise<T>): Promise<T> {
  return storage.run(ctx, fn);
}

export function getRuntimeContext(): RuntimeContext | undefined {
  return storage.getStore();
}

/** Read a binding/env var from the active Worker request env first, then process.env. */
export function getEnv(key: string): string | undefined {
  const store = storage.getStore();
  const val = store?.env?.[key];
  if (typeof val === "string") return val;
  if (typeof process !== "undefined" && process.env) return process.env[key];
  return undefined;
}

export function getR2Bucket(): R2BucketLike | undefined {
  return storage.getStore()?.env?.BUCKET;
}
