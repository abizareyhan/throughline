// MCP resources (throughline:// URIs) and prompts.
import { ResourceTemplate, type McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { and, asc, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "~/lib/db.server";
import { listWorldsForUser } from "~/lib/world.server";
import { docFor, fail, worldFor, type McpContext } from "./context.server";
import { docMarkdown, loadTypes, loadValueLabels, serializeDoc, serializeType, worldOverview } from "./read.server";
import { loadNames } from "./util.server";

const one = (v: string | string[] | undefined) => String(Array.isArray(v) ? v[0] : (v ?? ""));

async function visibleWorlds(ctx: McpContext) {
  return (await listWorldsForUser(ctx.user.id)).filter((w) => !ctx.worldId || w.id === ctx.worldId);
}

export function registerResources(server: McpServer, ctx: McpContext) {
  server.registerResource(
    "worlds",
    "throughline://worlds",
    { title: "Your worlds", description: "Worlds reachable with this token and your role in each.", mimeType: "application/json" },
    async (uri) => ({
      contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify((await visibleWorlds(ctx)).map((w) => ({ id: w.id, name: w.name, role: w.role, uri: `throughline://world/${w.id}` }))) }],
    }),
  );

  server.registerResource(
    "world",
    new ResourceTemplate("throughline://world/{worldId}", {
      list: async () => ({ resources: (await visibleWorlds(ctx)).map((w) => ({ uri: `throughline://world/${w.id}`, name: w.name, description: `World overview (${w.role})`, mimeType: "application/json" })) }),
    }),
    { title: "World overview", description: "Types, properties, vocabulary, relationship types, folders, stories, wiki status and counts of a world.", mimeType: "application/json" },
    async (uri, vars) => {
      const { world, role } = await worldFor(ctx, one(vars.worldId));
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(await worldOverview(ctx, world, role)) }] };
    },
  );

  server.registerResource(
    "document",
    new ResourceTemplate("throughline://doc/{docId}", { list: undefined }),
    { title: "Document (Markdown)", description: "Any document as Markdown: cards with type, properties and one section per block; notes as text; maps, timelines, trees and canvases as structured JSON.", mimeType: "text/markdown" },
    async (uri, vars) => {
      const { doc } = await docFor(ctx, one(vars.docId));
      const [names, types] = await Promise.all([loadNames(doc.worldId), loadTypes(doc.worldId)]);
      return { contents: [{ uri: uri.href, mimeType: "text/markdown", text: docMarkdown(ctx, doc, names, types, await loadValueLabels(doc.worldId)) }] };
    },
  );

  server.registerResource(
    "document-json",
    new ResourceTemplate("throughline://doc/{docId}/json", { list: undefined }),
    { title: "Document (structured JSON)", description: "Same shape as the get_document tool.", mimeType: "application/json" },
    async (uri, vars) => {
      const { doc } = await docFor(ctx, one(vars.docId));
      const [names, types] = await Promise.all([loadNames(doc.worldId), loadTypes(doc.worldId)]);
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: JSON.stringify(await serializeDoc(ctx, doc, names, types)) }] };
    },
  );
}

// ─── Prompts ────────────────────────────────────────────────────────────────

const text = (t: string) => ({ role: "user" as const, content: { type: "text" as const, text: t } });
const embedded = (uri: string, mimeType: string, body: string) => ({ role: "user" as const, content: { type: "resource" as const, resource: { uri, mimeType, text: body } } });

export function registerPrompts(server: McpServer, ctx: McpContext) {
  server.registerPrompt(
    "summarize_world",
    { title: "Summarize this world", description: "A briefing on a world: premise, main types and cards, key relationships, open threads.", argsSchema: { worldId: z.string().describe("World id") } },
    async ({ worldId }) => {
      const { world, role } = await worldFor(ctx, worldId);
      const overview = await worldOverview(ctx, world, role);
      return {
        description: `Summarize ${world.name}`,
        messages: [
          embedded(`throughline://world/${world.id}`, "application/json", JSON.stringify(overview)),
          text(
            `Summarize the Throughline world “${world.name}” for someone joining the project. Use the overview above, then read the most important cards (search_documents, list_documents with a type, get_documents) before writing.\n\nCover: the premise and tone; the main types and the most central cards of each (use get_world_graph or get_neighbours to find hubs); key relationships and factions; places and maps; the timeline's big events; stories in Manuscript; gaps or contradictions worth fixing. Refer to cards as [[Card Title]]. Use the world's own vocabulary (${overview.vocabulary.card.many}, ${overview.vocabulary.wiki.one}…). Do not modify anything.`,
          ),
        ],
      };
    },
  );

  server.registerPrompt(
    "draft_character",
    {
      title: "Draft a new character",
      description: "Draft a character card that fits the world's existing people, places and rules, then create it.",
      argsSchema: { worldId: z.string().describe("World id"), concept: z.string().optional().describe("A seed idea, e.g. “a disgraced royal cartographer”"), type: z.string().optional().describe("Card type to use (default: the world's character-like type)") },
    },
    async ({ worldId, concept, type }) => {
      const { world } = await worldFor(ctx, worldId);
      const types = await loadTypes(world.id);
      const t = (type ? types.find(type) : null) ?? types.all.find((x) => !x.parentId && /character|person|people|npc|student|suspect|crew|member/i.test(`${x.name} ${x.pluralName ?? ""}`)) ?? types.all.find((x) => !x.parentId) ?? fail("This world has no card types yet.");
      const sameType = await db
        .select({ title: schema.documents.title })
        .from(schema.documents)
        .where(and(eq(schema.documents.worldId, world.id), eq(schema.documents.typeId, t.id), isNull(schema.documents.archivedAt)))
        .orderBy(asc(schema.documents.title))
        .limit(60);
      const rels = await db.select({ name: schema.relationshipTypes.name }).from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, world.id));
      return {
        description: `Draft a ${t.name} for ${world.name}`,
        messages: [
          text(
            [
              `Draft a new ${t.name} card for the Throughline world “${world.name}” (id ${world.id})${concept ? ` based on this idea: ${concept}` : ""}.`,
              "",
              `World: ${world.description || "(no description)"} — genres: ${world.genres.join(", ") || "n/a"}.`,
              `The type and its fields:\n${JSON.stringify(serializeType(t, types), null, 1)}`,
              `Existing ${t.pluralName ?? t.name}: ${sameType.map((r) => r.title).join(", ") || "(none yet)"}.`,
              `Relationship types: ${rels.map((r) => r.name).join(", ") || "(none)"}.`,
              "",
              "Steps: 1) Read 3–6 related cards (search_documents / get_documents) so the character fits the canon — reuse existing places, factions and people instead of inventing duplicates. 2) Propose the character: name, aliases, every property value, and text for each template block, linking existing cards as [[Card Title]]. 3) After I confirm, call create_card with `type`, `properties` (by name; card references by title) and `markdown` using the template block titles as `##` headings. 4) Optionally add relationships in an existing relation tree with edit_tree.",
            ].join("\n"),
          ),
        ],
      };
    },
  );

  server.registerPrompt(
    "expand_card",
    { title: "Expand a card", description: "Suggest consistent additions to an existing card (history, relationships, hooks) and apply them block by block.", argsSchema: { cardId: z.string().describe("Card id"), focus: z.string().optional().describe("What to develop, e.g. “their childhood”") } },
    async ({ cardId, focus }) => {
      const { doc } = await docFor(ctx, cardId, "viewer", false, ["card"]);
      const [names, types] = await Promise.all([loadNames(doc.worldId), loadTypes(doc.worldId)]);
      const card = await serializeDoc(ctx, doc, names, types, { format: "markdown" });
      return {
        description: `Expand ${doc.title}`,
        messages: [
          embedded(`throughline://doc/${doc.id}`, "text/markdown", docMarkdown(ctx, doc, names, types, await loadValueLabels(doc.worldId))),
          text(
            `Expand the card “${doc.title}”${focus ? ` — focus: ${focus}` : ""}. Its links and backlinks: ${JSON.stringify({ links: card.links, backlinks: card.backlinks })}.\n\nRead the linked cards first (get_documents) so nothing contradicts canon. Propose additions as new or updated blocks (Markdown, [[Card Title]] mentions) and any property values that are empty. After confirmation apply them with edit_card_blocks (add/update ops) and update_card (properties).`,
          ),
        ],
      };
    },
  );
}
