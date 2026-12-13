/**
 * Throughline MCP server over stdio — for MCP clients that can only launch a local command.
 *
 *   THROUGHLINE_TOKEN=lf_… npm run --silent mcp
 *
 * Two modes:
 *  - direct (default): talks to the database itself (reads ./.env: DATABASE_URL, SESSION_SECRET, COLLAB_PORT).
 *    Writes still go through the collab server on COLLAB_PORT when it is running, so open editors update live.
 *  - proxy: set THROUGHLINE_URL=https://your-server (or …/mcp) and this process just relays stdio ⇄ the server's
 *    Streamable HTTP endpoint — use it when Throughline runs on another machine.
 *
 * Optional: THROUGHLINE_PUBLIC_URL (absolute links in results, default http://localhost:5180).
 * stdout is the protocol channel, so every log goes to stderr.
 */
import path from "node:path";
import { fileURLToPath } from "node:url";
import { format } from "node:util";
import { config } from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
config({ path: path.join(root, ".env"), quiet: true });
const toStderr = (...args: unknown[]) => void process.stderr.write(format(...args) + "\n");
console.log = console.info = console.debug = console.warn = toStderr;

const token = (process.env.THROUGHLINE_TOKEN || process.env.LOREFORGE_TOKEN)?.trim();
if (!token) {
  toStderr("[throughline-mcp] Set THROUGHLINE_TOKEN or LOREFORGE_TOKEN to a personal access token (Account settings → MCP & API tokens).");
  process.exit(1);
}

async function direct(raw: string) {
  process.chdir(root);
  const { verifyApiToken } = await import("~/features/mcp/tokens.server");
  const { createMcpServer } = await import("~/features/mcp/server.server");
  const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
  const auth = await verifyApiToken(raw);
  if (!auth) {
    toStderr("[throughline-mcp] THROUGHLINE_TOKEN is invalid, revoked or expired.");
    process.exit(1);
  }
  const server = createMcpServer({
    user: auth.user,
    scope: auth.scope,
    worldId: auth.worldId,
    tokenId: auth.tokenId,
    baseUrl: process.env.THROUGHLINE_PUBLIC_URL ?? "http://localhost:5180",
  });
  await server.connect(new StdioServerTransport());
  toStderr(`[throughline-mcp] ready (direct, user ${auth.user.username}, scope ${auth.scope}${auth.worldId ? `, world ${auth.worldId}` : ""})`);
}

async function proxy(base: string, raw: string) {
  const { StdioServerTransport } = await import("@modelcontextprotocol/sdk/server/stdio.js");
  const { StreamableHTTPClientTransport } = await import("@modelcontextprotocol/sdk/client/streamableHttp.js");
  const url = new URL(base.replace(/\/+$/, "").endsWith("/mcp") ? base : `${base.replace(/\/+$/, "")}/mcp`);
  const upstream = new StreamableHTTPClientTransport(url, { requestInit: { headers: { authorization: `Bearer ${raw}` } } });
  const local = new StdioServerTransport();
  local.onmessage = (msg) => {
    upstream.send(msg).catch((err: Error) => {
      toStderr("[throughline-mcp] upstream error:", err.message);
      if ("method" in msg && "id" in msg && msg.id !== undefined)
        void local.send({ jsonrpc: "2.0", id: msg.id, error: { code: -32603, message: `Throughline server unreachable or refused the request: ${err.message}` } });
    });
  };
  upstream.onmessage = (msg) => void local.send(msg);
  upstream.onerror = (err) => toStderr("[throughline-mcp] upstream:", err.message);
  local.onclose = () => void upstream.close().finally(() => process.exit(0));
  await upstream.start();
  await local.start();
  toStderr(`[throughline-mcp] ready (proxy → ${url.href})`);
}

const remote = process.env.THROUGHLINE_URL?.trim();
(remote ? proxy(remote, token) : direct(token)).catch((err) => {
  toStderr("[throughline-mcp] failed to start:", err);
  process.exit(1);
});
