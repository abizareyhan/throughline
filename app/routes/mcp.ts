// MCP (Model Context Protocol) endpoint — Streamable HTTP, stateless, bearer-token auth.
// See README “MCP (connect AI agents)” and NOTES/mcp.md.
import { handleMcpRequest } from "~/features/mcp/http.server";
import type { Route } from "./+types/mcp";

export const loader = ({ request }: Route.LoaderArgs) => handleMcpRequest(request);
export const action = ({ request }: Route.ActionArgs) => handleMcpRequest(request);
