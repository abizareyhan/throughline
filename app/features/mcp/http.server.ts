// Streamable HTTP transport for /mcp (stateless: one server + transport per POST, JSON responses).
// Auth: `Authorization: Bearer lf_…` personal access token (Account settings → MCP & API tokens).
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type { McpContext } from "./context.server";
import { publicOrigin } from "./origin.server";
import { createMcpServer } from "./server.server";
import { bearer, verifyApiToken } from "./tokens.server";

const CORS: Record<string, string> = {
  "access-control-allow-origin": "*",
  "access-control-allow-methods": "POST, GET, DELETE, OPTIONS",
  "access-control-allow-headers": "authorization, content-type, accept, mcp-session-id, mcp-protocol-version, last-event-id",
  "access-control-expose-headers": "mcp-session-id, mcp-protocol-version, www-authenticate",
};

function withCors(res: Response, extra: Record<string, string> = {}) {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries({ ...CORS, ...extra })) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

const rpcError = (status: number, message: string, headers: Record<string, string> = {}) =>
  withCors(Response.json({ jsonrpc: "2.0", error: { code: status === 401 ? -32001 : -32000, message }, id: null }, { status }), headers);

export { publicOrigin };

export async function handleMcpRequest(request: Request): Promise<Response> {
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: CORS });
  // Stateless server: no standalone SSE stream (GET) and no sessions to delete (DELETE).
  if (request.method !== "POST") return rpcError(405, "Method not allowed — this MCP server is stateless; POST JSON-RPC messages to this URL.", { allow: "POST, OPTIONS" });

  const auth = await verifyApiToken(bearer(request));
  if (!auth)
    return rpcError(401, "Missing or invalid token. Send `Authorization: Bearer <token>` with a personal access token from Account settings → MCP & API tokens.", {
      "www-authenticate": 'Bearer realm="throughline", error="invalid_token"',
    });

  const ctx: McpContext = { user: auth.user, scope: auth.scope, worldId: auth.worldId, tokenId: auth.tokenId, baseUrl: publicOrigin(request) };
  const server = createMcpServer(ctx);
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  await server.connect(transport);
  try {
    return withCors(await transport.handleRequest(request));
  } catch (err) {
    console.error("[mcp] request failed", err);
    return rpcError(500, "Internal server error");
  } finally {
    void transport.close().catch(() => {});
    void server.close().catch(() => {});
  }
}
