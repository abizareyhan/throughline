// Relation trees: people (cards or free names), relationships by relationship-type name, variants, notes.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { arrangeTree, classifyRelation } from "~/features/tree/layout";
import { db, schema } from "~/lib/db.server";
import { listEpochs } from "~/lib/epochs.server";
import { newId } from "~/lib/ids";
import { docFor, fail } from "../context.server";
import { defineTool } from "../registry.server";
import { loadNames, type Json } from "../util.server";
import { patchDoc } from "../write.server";

const NODE_W = 212;
const NODE_H = 60;

export const treeTools = [
  defineTool({
    name: "edit_tree",
    title: "Edit relation tree",
    kind: "write",
    description:
      "Add, update or remove people and relationships in a relation (family) tree in ONE live change. People link to cards (`card`) or carry a free `name`. Relationships connect people — `from`/`to` accept a person id, a card title/id (people are added automatically) or a person's name — and take a relationship-type name (list_relationship_types); an inverse name (e.g. “Child of”) is stored as its type with the direction flipped. New people without coordinates are placed next to their relatives; autoLayout re-arranges the whole variant (each connected group as layered generations, a radial star or an organic web — whichever fits, or the one `layout` names). Temporal worlds: `since`/`until` tie a relationship to periods (list_epochs) — it holds from the start of `since` through the end of `until`.",
    input: {
      treeId: z.string(),
      variant: z.string().optional().describe("Variant (alternate version of the tree) name or id for new items (default: the active variant)."),
      variants: z.array(z.object({ id: z.string().optional(), name: z.string(), sort: z.number().optional() })).optional(),
      people: z
        .array(z.object({ id: z.string().optional(), card: z.string().nullable().optional(), name: z.string().optional(), x: z.number().optional(), y: z.number().optional(), deceased: z.boolean().optional(), hidden: z.boolean().optional() }))
        .optional(),
      relationships: z
        .array(
          z.object({
            id: z.string().optional(),
            from: z.string().optional(),
            to: z.string().optional(),
            type: z.string().optional().describe("Relationship type name, inverse name or id; other text becomes a free label."),
            label: z.string().optional().describe("Override the displayed label."),
            lineStyle: z.enum(["solid", "dashed", "dotted"]).optional(),
            since: z.string().nullable().optional().describe("Temporal worlds: period (name or id, list_epochs) the relationship holds from; null = from the beginning."),
            until: z.string().nullable().optional().describe("Period (name or id) it holds through the end of; null = never ends."),
          }),
        )
        .optional(),
      notes: z.array(z.object({ id: z.string().optional(), x: z.number().optional(), y: z.number().optional(), text: z.string().optional(), color: z.string().optional() })).optional(),
      remove: z.array(z.object({ kind: z.enum(["person", "relationship", "variant", "note"]), id: z.string() })).optional(),
      autoLayout: z.boolean().optional().describe("Re-arrange every person of the variant (with the tree's spacing setting)."),
      layout: z
        .enum(["auto", "layered", "radial", "organic"])
        .optional()
        .describe("Arrangement for autoLayout: auto (default) picks per connected group — families/hierarchies layered, a group around one central person radial, social webs organic."),
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.treeId, "editor", true, ["tree"]);
      const names = await loadNames(doc.worldId);
      const rels = await db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, doc.worldId));
      const epochs = await listEpochs(doc.worldId);
      const epochRef = (ref: string | null) => {
        if (ref === null || !ref.trim()) return null;
        const key = ref.trim().toLowerCase();
        const e = epochs.find((x) => x.id === ref || x.name.toLowerCase() === key);
        return e?.id ?? fail(`No period “${ref}”.${epochs.length ? ` Periods: ${epochs.map((x) => x.name).join(", ")}.` : " This world has no periods (World settings → Periods, or edit_epochs)."}`);
      };
      const c = (doc.content ?? {}) as Json;
      const warnings: string[] = [];
      const nodes = new Map<string, Json>(Object.entries((c.nodes ?? {}) as Record<string, Json>));
      const edges = new Map<string, Json>(Object.entries((c.edges ?? {}) as Record<string, Json>));
      const variants = Object.values((c.variants ?? {}) as Record<string, Json>);
      const out = { nodes: {} as Record<string, Json>, edges: {} as Record<string, Json>, variants: {} as Record<string, Json>, texts: {} as Record<string, Json> };
      const created = { people: [] as string[], relationships: [] as string[] };

      for (const v of args.variants ?? []) {
        const exists = v.id && c.variants?.[v.id];
        const id = v.id || newId();
        const item = exists ? { ...(v.sort !== undefined ? { sort: v.sort } : {}), name: v.name } : { id, name: v.name, sort: v.sort ?? variants.length };
        out.variants[id] = item;
        if (!exists) variants.push(item);
      }
      const variantId = (() => {
        if (!args.variant) return (c.activeVariant as string) ?? variants[0]?.id ?? "main";
        const v = variants.find((x) => x.id === args.variant || String(x.name).toLowerCase() === args.variant!.toLowerCase());
        return v?.id ?? fail(`No variant “${args.variant}”. Variants: ${variants.map((x) => x.name).join(", ")}.`);
      })();
      const inVariant = (n: Json) => (n.variantId ?? variantId) === variantId;
      const displayName = (n: Json) => (n.cardId ? (names.title(n.cardId) ?? n.name) : n.name) ?? "";

      const addPerson = (p: { card?: string | null; name?: string; x?: number; y?: number; deceased?: boolean; hidden?: boolean }) => {
        const card = p.card ? names.find(p.card, ["card"]) : null;
        if (p.card && !card) warnings.push(`No card matches “${p.card}” — added as a free name.`);
        const id = newId();
        const node = { id, x: p.x ?? null, y: p.y ?? null, name: p.name ?? card?.title ?? p.card ?? "", cardId: card?.id ?? null, variantId, deceased: !!p.deceased, ...(p.hidden ? { hidden: true } : {}) };
        nodes.set(id, node);
        out.nodes[id] = node;
        created.people.push(id);
        return node;
      };

      for (const p of args.people ?? []) {
        let existing = p.id ? nodes.get(p.id) : undefined;
        if (p.id && !existing) fail(`No person ${p.id} in this tree.`);
        if (!existing && p.card) {
          const card = names.find(p.card, ["card"]);
          existing = card ? [...nodes.values()].find((n) => n.cardId === card.id && inVariant(n)) : undefined;
        }
        if (!existing) {
          addPerson(p);
          continue;
        }
        const set: Json = {};
        if (p.card !== undefined) set.cardId = p.card ? (names.find(p.card, ["card"])?.id ?? (warnings.push(`No card matches “${p.card}”.`), existing.cardId)) : null;
        for (const k of ["name", "x", "y", "deceased", "hidden"] as const) if (p[k] !== undefined) set[k] = p[k];
        out.nodes[existing.id] = { ...(out.nodes[existing.id] ?? {}), ...set };
        Object.assign(existing, set);
      }

      const endpoint = (ref: string) => {
        const byId = nodes.get(ref);
        if (byId) return byId;
        const card = names.find(ref, ["card"]);
        if (card) return [...nodes.values()].find((n) => n.cardId === card.id && inVariant(n)) ?? addPerson({ card: card.id });
        const key = ref.trim().toLowerCase();
        const byName = [...nodes.values()].find((n) => inVariant(n) && displayName(n).trim().toLowerCase() === key);
        return byName ?? fail(`“${ref}” is not a person in this tree, a card, or a person's name.`);
      };
      const relType = (ref: string) => {
        const key = ref.trim().toLowerCase();
        const direct = rels.find((r) => r.id === ref || r.name.toLowerCase() === key);
        if (direct) return { rel: direct, flip: false };
        const inverse = rels.find((r) => (r.inverseName ?? "").toLowerCase() === key);
        return inverse ? { rel: inverse, flip: true } : null;
      };

      for (const r of args.relationships ?? []) {
        const existing = r.id ? edges.get(r.id) : undefined;
        if (r.id && !existing) fail(`No relationship ${r.id} in this tree.`);
        const set: Json = {};
        let from = r.from ? endpoint(r.from).id : existing?.source;
        let to = r.to ? endpoint(r.to).id : existing?.target;
        if (r.type !== undefined) {
          const hit = relType(r.type);
          if (hit) {
            if (hit.flip) [from, to] = [to, from];
            Object.assign(set, { label: hit.rel.name, lineStyle: hit.rel.lineStyle, relationshipTypeId: hit.rel.id });
          } else {
            Object.assign(set, { label: r.type, relationshipTypeId: null });
            warnings.push(`“${r.type}” is not a relationship type of this world — stored as a free label (create_relationship_type adds it).`);
          }
        }
        if (r.label !== undefined) set.label = r.label;
        if (r.lineStyle !== undefined) set.lineStyle = r.lineStyle;
        if (r.since !== undefined) set.sinceEpochId = epochRef(r.since);
        if (r.until !== undefined) set.untilEpochId = epochRef(r.until);
        if (!from || !to) fail("New relationships need `from` and `to`.");
        if (from === to) fail("A relationship needs two different people.");
        set.source = from;
        set.target = to;
        if (existing) {
          out.edges[existing.id] = set;
          Object.assign(existing, set);
        } else {
          const id = newId();
          const edge = { id, label: "", lineStyle: "solid", variantId, relationshipTypeId: null, ...set };
          edges.set(id, edge);
          out.edges[id] = edge;
          created.relationships.push(id);
        }
      }

      for (const t of args.notes ?? []) {
        const exists = t.id && c.texts?.[t.id];
        const id = t.id || newId();
        out.texts[id] = exists ? Object.fromEntries(Object.entries(t).filter(([k, v]) => v !== undefined && k !== "id")) : { id, x: t.x ?? 0, y: t.y ?? -140, text: t.text ?? "", color: t.color ?? "#fde68a", w: 220, variantId };
      }

      // ── placement ──
      // same classification as the editor: the stored type, else a world type whose name matches the label
      const classify = (e: Json) => {
        const label = String(e.label ?? "");
        const r = rels.find((x) => x.id === e.relationshipTypeId) ?? rels.find((x) => x.name.toLowerCase() === label.trim().toLowerCase());
        return classifyRelation(r?.name ?? label, r?.inverseName);
      };
      const vNodes = [...nodes.values()].filter(inVariant);
      const vEdges = [...edges.values()].filter((e) => (e.variantId ?? variantId) === variantId && nodes.has(e.source) && nodes.has(e.target));
      if (args.autoLayout) {
        const pos = arrangeTree(
          vNodes.map((n) => ({ id: n.id, w: NODE_W, h: NODE_H })),
          vEdges.map((e) => ({ source: e.source, target: e.target, label: String(e.label ?? ""), ...classify(e) })),
          { mode: args.layout ?? "auto", spacing: c.layoutSpacing ?? undefined },
        );
        for (const n of vNodes) {
          const p = pos.get(n.id);
          if (!p) continue;
          out.nodes[n.id] = { ...(out.nodes[n.id] ?? {}), x: p.x, y: p.y };
          Object.assign(n, p);
        }
      } else {
        const placed = () => vNodes.filter((n) => typeof n.x === "number" && typeof n.y === "number");
        const taken = (x: number, y: number) => placed().some((n) => Math.abs(n.x - x) < NODE_W + 20 && Math.abs(n.y - y) < NODE_H + 20);
        for (const n of vNodes.filter((x) => typeof x.x !== "number" || typeof x.y !== "number")) {
          let x = 0;
          let y = 0;
          const e = vEdges.find((ed) => (ed.source === n.id || ed.target === n.id) && typeof nodes.get(ed.source === n.id ? ed.target : ed.source)?.x === "number");
          if (e) {
            const other = nodes.get(e.source === n.id ? e.target : e.source)!;
            const { peer, isUpward } = classify(e);
            const elder = isUpward ? e.target : e.source;
            const dy = peer ? 0 : elder === n.id ? -170 : 170;
            [x, y] = [other.x + (peer ? NODE_W + 48 : 0), other.y + dy];
          } else if (placed().length) {
            x = Math.min(...placed().map((p) => p.x));
            y = Math.max(...placed().map((p) => p.y)) + 170;
          }
          while (taken(x, y)) x += NODE_W + 48;
          n.x = x;
          n.y = y;
          out.nodes[n.id] = { ...(out.nodes[n.id] ?? {}), x, y };
        }
      }

      const removeItems: Record<string, string[]> = {};
      const col = { person: "nodes", relationship: "edges", variant: "variants", note: "texts" } as const;
      for (const r of args.remove ?? []) {
        (removeItems[col[r.kind]] ??= []).push(r.id);
        if (r.kind === "person") for (const e of edges.values()) if (e.source === r.id || e.target === r.id) (removeItems.edges ??= []).push(e.id);
      }
      const data: Json = {};
      for (const [k, v] of Object.entries(out)) if (Object.keys(v).length) data[k] = v;
      await patchDoc(doc.worldId, doc.id, { data, mergeItems: true, removeItems });
      return { ok: true, variantId, createdPeople: created.people, createdRelationships: created.relationships, removed: removeItems, warnings };
    },
  }),
];
