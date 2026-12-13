// Tool definition + registration: one place that enforces token scope, wraps errors and returns
// structured JSON (structuredContent + a JSON text block for clients that only read text).
import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { LimitError } from "~/lib/world.server";
import { assertWrite, ToolError, type McpContext } from "./context.server";

export type ToolKind = "read" | "write" | "destructive";

export interface ToolDef<S extends z.ZodRawShape = z.ZodRawShape> {
  name: string;
  title: string;
  description: string;
  input: S;
  /** read = viewer-safe, write = needs a "write" token, destructive = write + irreversible. */
  kind: ToolKind;
  idempotent?: boolean;
  /** Reaches outside Throughline (downloads from the web). */
  openWorld?: boolean;
  /** Top-level keys of the JSON result (documentation for clients; extra keys are allowed). */
  output?: z.ZodRawShape;
  run: (args: z.infer<z.ZodObject<S>>, ctx: McpContext) => Promise<Record<string, unknown>>;
}

export const defineTool = <S extends z.ZodRawShape>(def: ToolDef<S>) => def as unknown as ToolDef;

export function registerTools(server: McpServer, ctx: McpContext, defs: ToolDef[]) {
  for (const def of defs) {
    server.registerTool(
      def.name,
      {
        title: def.title,
        description: def.description,
        inputSchema: def.input,
        outputSchema: z.looseObject(def.output ?? {}),
        annotations: {
          title: def.title,
          readOnlyHint: def.kind === "read",
          destructiveHint: def.kind === "destructive",
          idempotentHint: def.kind === "read" || !!def.idempotent,
          openWorldHint: !!def.openWorld,
        },
      },
      (async (args: Record<string, unknown>) => {
        try {
          if (def.kind !== "read") assertWrite(ctx);
          const out = await def.run(args as never, ctx);
          return { content: [{ type: "text", text: JSON.stringify(out) }], structuredContent: out };
        } catch (err) {
          const known = err instanceof ToolError || err instanceof LimitError;
          if (!known) console.error(`[mcp] ${def.name} failed`, err);
          const message = known ? (err as Error).message : `Internal error: ${(err as Error)?.message ?? String(err)}`;
          return { isError: true, content: [{ type: "text", text: message }] };
        }
      }) as never,
    );
  }
}
