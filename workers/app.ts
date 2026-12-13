import { createRequestHandler } from "react-router";
import { getDbHolder } from "~/lib/db.server";
import { getRuntimeContext, runWithRuntime, type WorkerEnv } from "~/lib/runtime.server";

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
  passThroughOnException(): void;
}

const requestHandler = createRequestHandler(
  () => import("virtual:react-router/server-build"),
  import.meta.env.MODE,
);

export default {
  async fetch(request: Request, env: WorkerEnv, ctx: WorkerExecutionContext): Promise<Response> {
    return runWithRuntime({ env }, async () => {
      try {
        return await requestHandler(request);
      } finally {
        const holder = getRuntimeContext()?.db as ReturnType<typeof getDbHolder> | undefined;
        if (holder?.pool) {
          ctx.waitUntil(holder.pool.end().catch(() => {}));
        }
      }
    });
  },
};
