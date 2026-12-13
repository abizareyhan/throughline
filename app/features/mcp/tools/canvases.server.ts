// Canvases: card nodes, sticky notes / text, sections, images, and labelled edges.
import { z } from "zod";
import { newId } from "~/lib/ids";
import { docFor, fail } from "../context.server";
import { defineTool } from "../registry.server";
import { loadNames, type Json } from "../util.server";
import { patchDoc } from "../write.server";

const SIZE: Record<string, [number, number]> = { card: [220, 280], image: [320, 220], section: [600, 420], text: [240, 160] };

export const canvasTools = [
  defineTool({
    name: "edit_canvas",
    title: "Edit canvas",
    kind: "write",
    description:
      "Add, update or remove canvas nodes and edges in ONE live change. Node types: card (a card or any document, by `card`), text (sticky note by default; sticky:false for plain text), section (a titled frame; children use `parent`), image (`src`). Edges connect nodes — `from`/`to` accept a node id, or a card title/id (a card node is added if missing). Nodes without x/y are laid out in a grid below the existing ones.",
    input: {
      canvasId: z.string(),
      nodes: z
        .array(
          z.object({
            id: z.string().optional(),
            type: z.enum(["card", "text", "section", "image"]).optional(),
            x: z.number().optional(),
            y: z.number().optional(),
            w: z.number().optional(),
            h: z.number().optional(),
            card: z.string().nullable().optional().describe("card nodes: card/document title or id."),
            text: z.string().optional(),
            sticky: z.boolean().optional(),
            color: z.string().nullable().optional(),
            title: z.string().optional().describe("section title."),
            src: z.string().optional().describe("image URL (/media/<id> or https)."),
            parent: z.string().nullable().optional().describe("Section node id or title (child coordinates become relative to it)."),
            fontSize: z.number().optional(),
          }),
        )
        .optional(),
      edges: z
        .array(
          z.object({
            id: z.string().optional(),
            from: z.string().optional(),
            to: z.string().optional(),
            label: z.string().optional(),
            style: z.enum(["solid", "dashed", "dotted"]).optional(),
            arrow: z.enum(["none", "end", "both"]).optional(),
            color: z.string().nullable().optional(),
          }),
        )
        .optional(),
      remove: z.array(z.object({ kind: z.enum(["node", "edge"]), id: z.string() })).optional(),
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.canvasId, "editor", true, ["canvas"]);
      const names = await loadNames(doc.worldId);
      const c = (doc.content ?? {}) as Json;
      const warnings: string[] = [];
      const nodes = new Map<string, Json>(Object.entries((c.nodes ?? {}) as Record<string, Json>));
      const outNodes: Record<string, Json> = {};
      const outEdges: Record<string, Json> = {};
      const created = { nodes: [] as string[], edges: [] as string[] };
      let z = Math.max(0, ...[...nodes.values()].map((n) => n.z ?? 0)) + 1;
      const top = [...nodes.values()].filter((n) => !n.parentId);
      const baseY = top.length ? Math.max(...top.map((n) => n.y + (n.h ?? SIZE[n.type]?.[1] ?? 200))) + 80 : 0;
      const baseX = top.length ? Math.min(...top.map((n) => n.x)) : 0;
      let slot = 0;
      const nextPos = (w: number, h: number) => {
        const col = slot % 4;
        const row = Math.floor(slot++ / 4);
        return { x: baseX + col * (Math.max(w, 260) + 40), y: baseY + row * (Math.max(h, 200) + 40) };
      };
      const section = (ref: string | null | undefined) => {
        if (ref === undefined) return undefined;
        if (!ref) return null;
        const s = nodes.get(ref) ?? [...nodes.values()].find((n) => n.type === "section" && String(n.title ?? "").toLowerCase() === ref.toLowerCase());
        return s?.id ?? fail(`No section “${ref}” on this canvas.`);
      };
      const addCardNode = (cardId: string) => {
        const id = newId();
        const [w, h] = SIZE.card;
        const node = { id, type: "card", ...nextPos(w, h), w, h, cardId, z: z++ };
        nodes.set(id, node);
        outNodes[id] = node;
        created.nodes.push(id);
        return node;
      };

      for (const n of args.nodes ?? []) {
        const existing = n.id ? nodes.get(n.id) : undefined;
        if (n.id && !existing) fail(`No node ${n.id} on this canvas.`);
        const set: Json = {};
        for (const k of ["x", "y", "w", "h", "text", "sticky", "color", "title", "src", "fontSize"] as const) if (n[k] !== undefined) set[k] = n[k];
        if (n.card !== undefined) set.cardId = n.card ? (names.find(n.card)?.id ?? (warnings.push(`No document matches “${n.card}”.`), null)) : null;
        const parentId = section(n.parent);
        if (parentId !== undefined) set.parentId = parentId;
        if (existing) {
          outNodes[existing.id] = set;
          Object.assign(existing, set);
          continue;
        }
        const type = n.type ?? (set.cardId ? "card" : n.src ? "image" : n.title && !n.text ? "section" : "text");
        if (type === "card" && !set.cardId) fail("Card nodes need `card` (a card title or id).");
        if (type === "image" && !n.src) fail("Image nodes need `src`.");
        const [w, h] = SIZE[type];
        const pos = n.x !== undefined && n.y !== undefined ? { x: n.x, y: n.y } : nextPos(n.w ?? w, n.h ?? h);
        const id = newId();
        const node: Json = {
          id,
          type,
          ...pos,
          w: n.w ?? w,
          h: n.h ?? h,
          cardId: set.cardId ?? null,
          parentId: set.parentId ?? null,
          z: type === "section" ? 0 : z++,
          ...(type === "text" ? { text: n.text ?? "", sticky: n.sticky ?? true, color: n.color ?? (n.sticky === false ? null : "#fde68a") } : {}),
          ...(type === "section" ? { title: n.title ?? "Section", color: n.color ?? null } : {}),
          ...(type === "image" ? { src: n.src, fit: "cover" } : {}),
          ...(n.fontSize ? { fontSize: n.fontSize } : {}),
        };
        nodes.set(id, node);
        outNodes[id] = node;
        created.nodes.push(id);
      }

      const endpoint = (ref: string) => {
        const hit = nodes.get(ref);
        if (hit) return hit.id as string;
        const card = names.find(ref);
        if (card) return ([...nodes.values()].find((n) => n.cardId === card.id) ?? addCardNode(card.id)).id as string;
        const key = ref.trim().toLowerCase();
        const byText = [...nodes.values()].find((n) => String(n.title ?? n.text ?? "").trim().toLowerCase() === key);
        return (byText?.id as string) ?? fail(`“${ref}” is not a node on this canvas or a document title.`);
      };
      for (const e of args.edges ?? []) {
        const existing = e.id ? (c.edges?.[e.id] as Json | undefined) : undefined;
        if (e.id && !existing) fail(`No edge ${e.id} on this canvas.`);
        const set: Json = {};
        if (e.from) set.source = endpoint(e.from);
        if (e.to) set.target = endpoint(e.to);
        for (const k of ["label", "style", "arrow", "color"] as const) if (e[k] !== undefined) set[k] = e[k];
        if (existing) outEdges[existing.id] = set;
        else {
          if (!set.source || !set.target) fail("New edges need `from` and `to`.");
          const id = newId();
          outEdges[id] = { id, label: "", style: "solid", arrow: "end", color: null, ...set };
          created.edges.push(id);
        }
      }

      const removeItems: Record<string, string[]> = {};
      for (const r of args.remove ?? []) {
        (removeItems[r.kind === "node" ? "nodes" : "edges"] ??= []).push(r.id);
        if (r.kind === "node")
          for (const e of Object.values((c.edges ?? {}) as Record<string, Json>)) if (e.source === r.id || e.target === r.id) (removeItems.edges ??= []).push(e.id);
      }
      const data: Json = {};
      if (Object.keys(outNodes).length) data.nodes = outNodes;
      if (Object.keys(outEdges).length) data.edges = outEdges;
      await patchDoc(doc.worldId, doc.id, { data, mergeItems: true, removeItems });
      return { ok: true, createdNodes: created.nodes, createdEdges: created.edges, removed: removeItems, warnings };
    },
  }),
];
