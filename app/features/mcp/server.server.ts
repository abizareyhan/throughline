// The Throughline MCP server: one tool registry shared by the HTTP endpoint (/mcp) and stdio (scripts/mcp-stdio.ts).
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { McpContext } from "./context.server";
import { registerTools, type ToolDef } from "./registry.server";
import { registerPrompts, registerResources } from "./resources.server";
import { canvasTools } from "./tools/canvases.server";
import { cardTools } from "./tools/cards.server";
import { documentTools } from "./tools/documents.server";
import { contextTools } from "./tools/contexts.server";
import { epochTools } from "./tools/epochs.server";
import { graphTools } from "./tools/graph.server";
import { imageTools } from "./tools/images.server";
import { mapTools } from "./tools/maps.server";
import { mediaTools } from "./tools/media.server";
import { manuscriptTools } from "./tools/manuscript.server";
import { storyTools } from "./tools/stories.server";
import { timelineTools } from "./tools/timelines.server";
import { treeTools } from "./tools/trees.server";
import { wikiTools } from "./tools/wiki.server";
import { worldTools } from "./tools/worlds.server";

export const MCP_VERSION = "1.0.0";

export const ALL_TOOLS: ToolDef[] = [
  ...worldTools,
  ...documentTools,
  ...cardTools,
  ...imageTools,
  ...mapTools,
  ...timelineTools,
  ...treeTools,
  ...epochTools,
  ...contextTools,
  ...canvasTools,
  ...manuscriptTools,
  ...storyTools,
  ...wikiTools,
  ...mediaTools,
  ...graphTools,
];

const INSTRUCTIONS = `Throughline is a worldbuilding workspace. Everything lives in a world: typed cards (characters, places, items… with properties and titled text blocks), maps, timelines, relation trees, canvases, notes, Manuscript stories (linear or interactive) and a publishable wiki.

How to work:
- Start with list_worlds, then get_world (types + their properties, vocabulary, relationship types, folders, counts).
- Find things with search_documents / list_documents; read with get_document (or get_documents for several).
- Refer to documents by id, or by exact title/alias where a tool says so. In Markdown, [[Card Title]] (or [[id]]) creates a mention link.
- Card properties are set by name; card-reference properties take titles or ids.
- Card images: a card's Looks are its cover images (list_card_looks, add_card_look, update_card_look, set_primary_card_look, remove_card_look, set_card_look_period); gallery blocks hold photo sets (list_card_galleries, add_gallery_images, update_gallery_image, remove_gallery_images, reorder_gallery_images, set_gallery_options). Image links are imported into the media library.
- Temporal worlds (get_world → temporal, list_epochs): relationships (edit_tree since/until), property values (update_card temporalProperties) and a card's look (set_card_look_period) can change per period; graph tools take \`at\` to show a date.
- Property contexts (get_world → contexts, list_contexts): a card's property values can differ per context — Public, Private, With family… — set with update_card contexts / contextProperties (optionally per period).
- All edits are applied live to anyone who has the document open. Prefer edit_card_blocks for small changes over replacing a whole card.
- Permissions follow the token owner's role in each world (viewer = read, editor = write, admin/owner = world settings & wiki) and the token scope (read / write).`;

export function createMcpServer(ctx: McpContext) {
  const server = new McpServer({ name: "throughline", title: "Throughline", version: MCP_VERSION }, { capabilities: { logging: {} }, instructions: INSTRUCTIONS });
  // Read-only tokens only see read tools (world roles are still checked on every call).
  registerTools(server, ctx, ctx.scope === "write" ? ALL_TOOLS : ALL_TOOLS.filter((t) => t.kind === "read"));
  registerResources(server, ctx);
  registerPrompts(server, ctx);
  return server;
}
