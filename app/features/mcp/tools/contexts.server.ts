// Property contexts (Public, Private, With family…): listing and editing the world's registry.
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { cleanContextName, ensureContext, forgetContext, listContexts, mergeContext } from "~/lib/contexts.server";
import { db, schema } from "~/lib/db.server";
import { fail, worldFor } from "../context.server";
import { defineTool } from "../registry.server";

const worldId = z.string().describe("World id (see list_worlds).");

export const contextTools = [
  defineTool({
    name: "list_contexts",
    title: "List contexts",
    kind: "read",
    description:
      "A world's property contexts — e.g. Public, Private, With family. Card property values can differ per context (and per period within a context): each card lists the contexts it uses (get_document → contexts) and sets values with update_card `contextProperties`. In a context a value resolves as: its own value for the period in effect → its own baseline → the default value.",
    input: { worldId },
    output: { contexts: z.array(z.any()) },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId);
      return { contexts: (await listContexts(world.id)).map(({ id, name, color }) => ({ id, name, color })) };
    },
  }),

  defineTool({
    name: "edit_contexts",
    title: "Edit contexts",
    kind: "write",
    description:
      "Create, rename / recolour, merge and delete property contexts in one call. Contexts are matched by id or name. Merging moves every card's values into the target (values already set there win). Deleting removes the context from every card along with its values.",
    input: {
      worldId,
      contexts: z
        .array(
          z.object({
            id: z.string().optional().describe("Id or current name of the context to update; omit to create one."),
            name: z.string().optional(),
            color: z.string().optional().describe("Hex colour, e.g. #60a5fa."),
          }),
        )
        .optional(),
      merge: z.array(z.object({ from: z.string(), into: z.string() })).optional().describe("Contexts (id or name) to fold into another."),
      remove: z.array(z.string()).optional().describe("Ids or names of contexts to delete."),
    },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId, "editor", true);
      const all = await listContexts(world.id);
      const find = (ref: string) => {
        const key = ref.trim().toLowerCase();
        return all.find((c) => c.id === ref || c.name.toLowerCase() === key);
      };
      const color = (c?: string) => (c && /^#[0-9a-f]{3,8}$/i.test(c) ? c : c ? fail(`“${c}” is not a hex colour.`) : undefined);
      const created: string[] = [];
      const updated: string[] = [];
      for (const c of args.contexts ?? []) {
        const existing = c.id ? find(c.id) : undefined;
        if (c.id && !existing) fail(`No context “${c.id}”.`);
        const set: { name?: string; color?: string } = {};
        if (c.name !== undefined) {
          set.name = cleanContextName(c.name) || fail("A context needs a name.");
          const clash = find(set.name);
          if (clash && clash !== existing) fail(`A context named “${clash.name}” already exists — merge instead.`);
        }
        const hex = color(c.color);
        if (hex) set.color = hex;
        if (existing) {
          if (Object.keys(set).length) await db.update(schema.contexts).set(set).where(and(eq(schema.contexts.id, existing.id), eq(schema.contexts.worldId, world.id)));
          Object.assign(existing, set);
          updated.push(existing.id);
        } else {
          const { context } = await ensureContext(world.id, set.name ?? fail("New contexts need a name."), all);
          if (set.color) await db.update(schema.contexts).set({ color: set.color }).where(eq(schema.contexts.id, context.id));
          created.push(context.id);
        }
      }
      const merged: string[] = [];
      for (const m of args.merge ?? []) {
        const from = find(m.from) ?? fail(`No context “${m.from}”.`);
        const into = find(m.into) ?? fail(`No context “${m.into}”.`);
        if (from.id === into.id) continue;
        await mergeContext(world.id, from.id, into.id);
        all.splice(all.indexOf(from), 1);
        merged.push(from.id);
      }
      const removed: string[] = [];
      for (const ref of args.remove ?? []) {
        const c = find(ref) ?? fail(`No context “${ref}”.`);
        await forgetContext(world.id, c.id);
        all.splice(all.indexOf(c), 1);
        removed.push(c.id);
      }
      return { created, updated, merged, removed, contexts: (await listContexts(world.id)).map(({ id, name, color }) => ({ id, name, color })) };
    },
  }),
];
