// Connection graph: neighbours of a document, shortest path between two, whole-world graph.
import { z } from "zod";
import { parseAtParam } from "~/lib/epochs";
import { worldGraph } from "~/lib/links.server";
import { docFor, fail, worldFor } from "../context.server";
import { defineTool } from "../registry.server";
import { loadTypes } from "../read.server";
import { loadNames } from "../util.server";

type Edge = { source: string; target: string; kind: string; label: string; sinceEpochId?: string | null; untilEpochId?: string | null };

function adjacency(edges: Edge[]) {
  const adj = new Map<string, Array<{ other: string; edge: Edge; forward: boolean }>>();
  for (const e of edges) {
    (adj.get(e.source) ?? adj.set(e.source, []).get(e.source)!).push({ other: e.target, edge: e, forward: true });
    (adj.get(e.target) ?? adj.set(e.target, []).get(e.target)!).push({ other: e.source, edge: e, forward: false });
  }
  return adj;
}

const includePlacements = z.boolean().optional().describe("Also traverse maps, canvases, timelines and dialogues that place cards (default: only card↔card links, incl. relation trees).");
const at = z
  .string()
  .optional()
  .describe("Temporal worlds: only links in effect at some point of this date — YEAR, YEAR-MONTH or YEAR-MONTH-DAY (periods: list_epochs). Edges carry sinceEpochId/untilEpochId either way.");
const atDateOf = (s: string | undefined) => (s ? (parseAtParam(s) ?? fail("`at` must be YEAR, YEAR-MONTH or YEAR-MONTH-DAY, e.g. 2014 or 2014-7.")) : null);

export const graphTools = [
  defineTool({
    name: "get_neighbours",
    title: "Card neighbours",
    kind: "read",
    description: "Documents connected to a card within `depth` hops (mentions, card-reference properties, relation-tree relationships; optionally map/canvas/timeline placements), with the edges between them.",
    input: { docId: z.string(), depth: z.number().int().min(1).max(3).optional(), includePlacements, at },
    output: { nodes: z.array(z.any()), edges: z.array(z.any()) },
    run: async (args, ctx) => {
      const { doc, world } = await docFor(ctx, args.docId);
      const placements = args.includePlacements ?? doc.kind !== "card";
      const g = await worldGraph(world.id, { includeTrees: true, includePlacements: placements, atDate: atDateOf(args.at) });
      const adj = adjacency(g.edges);
      const types = await loadTypes(world.id);
      const dist = new Map<string, number>([[doc.id, 0]]);
      let frontier = [doc.id];
      for (let d = 1; d <= (args.depth ?? 1); d++) {
        const next: string[] = [];
        for (const id of frontier) for (const { other } of adj.get(id) ?? []) if (!dist.has(other)) (dist.set(other, d), next.push(other));
        frontier = next;
      }
      const byId = new Map(g.nodes.map((n) => [n.id, n]));
      const nodes = [...dist.entries()].map(([id, distance]) => {
        const n = byId.get(id);
        return { id, title: n?.title ?? doc.title, kind: n?.kind ?? doc.kind, type: n?.typeId ? types.path(n.typeId).join("/") : null, distance };
      });
      const edges = g.edges.filter((e) => dist.has(e.source) && dist.has(e.target));
      return { center: { id: doc.id, title: doc.title }, nodes: nodes.sort((a, b) => a.distance - b.distance || a.title.localeCompare(b.title)), edges };
    },
  }),

  defineTool({
    name: "find_path",
    title: "Shortest path between cards",
    kind: "read",
    description: "How two cards are connected: the shortest chain of links between them (ignoring direction), each step with its link kind and label (e.g. a relationship name or property name).",
    input: { worldId: z.string(), from: z.string().describe("Card title, alias or id."), to: z.string(), maxDepth: z.number().int().min(1).max(12).optional(), includePlacements, at },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId);
      const names = await loadNames(world.id);
      const a = names.get(args.from);
      const b = names.get(args.to);
      const g = await worldGraph(world.id, { includeTrees: true, includePlacements: args.includePlacements ?? false, atDate: atDateOf(args.at) });
      const adj = adjacency(g.edges);
      const prev = new Map<string, { from: string; edge: Edge; forward: boolean } | null>([[a.id, null]]);
      let frontier = [a.id];
      for (let d = 0; d < (args.maxDepth ?? 6) && frontier.length && !prev.has(b.id); d++) {
        const next: string[] = [];
        for (const id of frontier)
          for (const step of adj.get(id) ?? [])
            if (!prev.has(step.other)) {
              prev.set(step.other, { from: id, edge: step.edge, forward: step.forward });
              next.push(step.other);
            }
        frontier = next;
      }
      if (!prev.has(b.id)) return { connected: false, from: names.ref(a.id), to: names.ref(b.id), path: [], steps: [] };
      const steps = [];
      for (let cur = b.id; cur !== a.id; ) {
        const p = prev.get(cur);
        if (!p) fail("Path reconstruction failed.");
        steps.unshift({ from: names.ref(p.from), to: names.ref(cur), via: p.edge.kind, label: p.edge.label || null, direction: p.forward ? "forward" : "backward" });
        cur = p.from;
      }
      return { connected: true, hops: steps.length, path: [names.ref(a.id), ...steps.map((s) => s.to)], steps };
    },
  }),

  defineTool({
    name: "get_world_graph",
    title: "World graph",
    kind: "read",
    description: "The whole connection graph of a world (card nodes + link edges), as shown on the Graph view. Large worlds are capped at `limit` edges.",
    input: { worldId: z.string(), includePlacements, at, limit: z.number().int().min(1).max(10000).optional() },
    output: { nodes: z.array(z.any()), edges: z.array(z.any()) },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId);
      const types = await loadTypes(world.id);
      const g = await worldGraph(world.id, {
        includeTrees: world.preferences?.graphIncludeTrees ?? true,
        includePlacements: args.includePlacements ?? world.preferences?.graphIncludePlacements ?? false,
        atDate: atDateOf(args.at),
      });
      const limit = args.limit ?? 3000;
      return {
        nodes: g.nodes.map((n) => ({ id: n.id, title: n.title, kind: n.kind, type: n.typeId ? types.path(n.typeId).join("/") : null })),
        edges: g.edges.slice(0, limit),
        truncated: g.edges.length > limit,
      };
    },
  }),
];
