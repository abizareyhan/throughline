import { Pool, neonConfig } from "@neondatabase/serverless";
import { drizzle, type NeonDatabase } from "drizzle-orm/neon-serverless";
import * as schema from "~/db/schema";
import { getEnv, getRuntimeContext } from "./runtime.server";

// In Node <22 (or if global WebSocket is missing in a CLI script), @neondatabase/serverless
// uses globalThis.WebSocket. Node 22+ and Cloudflare Workers both provide it natively.
if (typeof globalThis.WebSocket !== "undefined") {
  neonConfig.webSocketConstructor = globalThis.WebSocket;
}

type DbInstance = NeonDatabase<typeof schema>;

interface DbHolder {
  pool: Pool;
  db: DbInstance;
}

declare global {
  // eslint-disable-next-line no-var
  var __lfDbHolder: DbHolder | undefined;
}

function createHolder(connectionString: string): DbHolder {
  const pool = new Pool({ connectionString });
  const db = drizzle(pool, { schema });
  return { pool, db };
}

export function getDbHolder(): DbHolder {
  const ctx = getRuntimeContext();
  const url = getEnv("DATABASE_URL");
  if (!url) throw new Error("DATABASE_URL is not set");

  if (ctx) {
    if (!ctx.db) ctx.db = createHolder(url);
    return ctx.db as DbHolder;
  }

  return (globalThis.__lfDbHolder ??= createHolder(url));
}

export const db: DbInstance = new Proxy({} as DbInstance, {
  get(_target, prop, receiver) {
    const instance = getDbHolder().db;
    const value = Reflect.get(instance, prop, instance);
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export const sql = {
  end: () => getDbHolder().pool.end(),
};

export { schema };
