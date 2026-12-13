// Temporal periods (epochs): temporal mode, listing and editing the world's periods.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db, schema } from "~/lib/db.server";
import { EPOCH_COLORS, chronological, dateEndPos, datePos, epochEnd, epochRangeText, epochStart, formatEpochDate, parseAtParam, type Epoch } from "~/lib/epochs";
import { forgetEpoch, listEpochs } from "~/lib/epochs.server";
import { newId } from "~/lib/ids";
import type { TemporalSettings } from "~/lib/types";
import { fail, worldFor } from "../context.server";
import { defineTool } from "../registry.server";

const worldId = z.string().describe("World id (see list_worlds).");
const date = z.string().describe("YEAR, YEAR-MONTH or YEAR-MONTH-DAY, e.g. 2014 or 2014-7 (negative years allowed).");

const iso = (d: { year: number; month?: number | null; day?: number | null } | null) => (d ? [d.year, d.month, d.day].filter((x) => x != null).join("-") : null);
const serialize = (e: Epoch) => ({
  id: e.id,
  name: e.name,
  start: iso(epochStart(e)),
  end: iso(epochEnd(e)),
  range: epochRangeText(e),
  startLabel: epochStart(e) ? formatEpochDate(epochStart(e)!) : null,
  color: e.color,
});

export const epochTools = [
  defineTool({
    name: "list_epochs",
    title: "List periods",
    kind: "read",
    description:
      "A world's temporal mode and its periods (epochs) in time order. A period without an end lasts until the next one starts. Relation-tree relationships can be tied to periods (edit_tree `since`/`until`), card property values can change per period (update_card `temporalProperties`), and get_world_graph / get_neighbours / find_path take `at` to see the graph at a date.",
    input: { worldId },
    output: { temporal: z.any(), periods: z.array(z.any()) },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId);
      return {
        temporal: world.preferences?.temporal ?? { enabled: false, granularity: "year" },
        periods: chronological(await listEpochs(world.id)).map(serialize),
      };
    },
  }),

  defineTool({
    name: "edit_epochs",
    title: "Edit periods",
    kind: "write",
    description:
      "Turn temporal mode on/off and set its date precision, and create / update / delete periods in one call. Existing periods are matched by id or name. Deleting a period unties the relationships and property values that used it (a relationship becomes timeless on that side; a value set for that period is removed).",
    input: {
      worldId,
      temporal: z
        .object({ enabled: z.boolean().optional(), granularity: z.enum(["year", "month", "day"]).optional() })
        .optional()
        .describe("Temporal mode (needs an admin)."),
      periods: z
        .array(
          z.object({
            id: z.string().optional().describe("Id or current name of the period to update; omit to create one."),
            name: z.string().optional(),
            start: date.optional().describe("Required for new periods."),
            end: date.nullable().optional().describe("Inclusive at its precision; null = until the next period starts."),
            color: z.string().optional(),
          }),
        )
        .optional(),
      remove: z.array(z.string()).optional().describe("Ids or names of periods to delete."),
    },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId, args.temporal ? "admin" : "editor", true);
      const all = await listEpochs(world.id);
      const find = (ref: string) => {
        const key = ref.trim().toLowerCase();
        return all.find((e) => e.id === ref || e.name.toLowerCase() === key);
      };
      const dateOf = (s: string, what: string) => parseAtParam(s) ?? fail(`${what} must be YEAR, YEAR-MONTH or YEAR-MONTH-DAY (got “${s}”).`);

      if (args.temporal) {
        const cur: TemporalSettings = world.preferences?.temporal ?? { enabled: false, granularity: "year" };
        const temporal = { enabled: args.temporal.enabled ?? cur.enabled, granularity: args.temporal.granularity ?? cur.granularity };
        await db.update(schema.worlds).set({ preferences: { ...world.preferences, temporal }, updatedAt: new Date() }).where(eq(schema.worlds.id, world.id));
      }

      const created: string[] = [];
      const updated: string[] = [];
      for (const p of args.periods ?? []) {
        const existing = p.id ? find(p.id) : undefined;
        if (p.id && !existing) fail(`No period “${p.id}”.`);
        const set: Partial<Epoch> = {};
        if (p.name !== undefined) set.name = p.name.trim() || "Period";
        if (p.start !== undefined) {
          const d = dateOf(p.start, "start");
          Object.assign(set, { startYear: d.year, startMonth: d.month ?? null, startDay: d.day ?? null });
        }
        if (p.end !== undefined) {
          const d = p.end ? dateOf(p.end, "end") : null;
          Object.assign(set, { endYear: d?.year ?? null, endMonth: d?.month ?? null, endDay: d?.day ?? null });
        }
        if (p.color) set.color = p.color;
        const merged = { ...(existing ?? {}), ...set } as Partial<Epoch>;
        if (merged.startYear == null) fail(`Period “${p.name ?? p.id ?? "?"}” needs a start.`);
        if (
          merged.endYear != null &&
          dateEndPos({ year: merged.endYear, month: merged.endMonth, day: merged.endDay }) <= datePos({ year: merged.startYear!, month: merged.startMonth, day: merged.startDay })
        )
          fail(`Period “${merged.name ?? "?"}” ends before it starts.`);
        if (existing) {
          if (Object.keys(set).length) await db.update(schema.epochs).set(set).where(eq(schema.epochs.id, existing.id));
          Object.assign(existing, set);
          updated.push(existing.id);
        } else {
          const row: Epoch = {
            id: newId(),
            name: set.name ?? "Period",
            startYear: merged.startYear!,
            startMonth: merged.startMonth ?? null,
            startDay: merged.startDay ?? null,
            endYear: merged.endYear ?? null,
            endMonth: merged.endMonth ?? null,
            endDay: merged.endDay ?? null,
            color: set.color ?? EPOCH_COLORS[all.length % EPOCH_COLORS.length],
            sort: Math.max(-1, ...all.map((e) => e.sort)) + 1,
          };
          await db.insert(schema.epochs).values({ ...row, worldId: world.id });
          all.push(row);
          created.push(row.id);
        }
      }

      const removed: string[] = [];
      for (const ref of args.remove ?? []) {
        const e = find(ref) ?? fail(`No period “${ref}”.`);
        await forgetEpoch(world.id, e.id);
        all.splice(all.indexOf(e), 1);
        removed.push(e.id);
      }

      return { created, updated, removed, periods: chronological(await listEpochs(world.id)).map(serialize) };
    },
  }),
];
