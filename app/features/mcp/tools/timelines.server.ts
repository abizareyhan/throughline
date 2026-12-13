// Timelines: events, ages (spans), lanes and calendar settings.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { BUILTIN_CALENDARS, normalizeCalendar } from "~/features/timeline/calendar";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { docFor, fail } from "../context.server";
import { defineTool } from "../registry.server";
import { loadNames, type Json } from "../util.server";
import { patchDoc } from "../write.server";

const date = z
  .object({ year: z.number().int(), month: z.number().int().min(1).optional(), day: z.number().int().min(1).optional(), hour: z.number().int().min(0).optional() })
  .describe("Calendar date; months and days are 1-based. Negative years are before the epoch (e.g. BC).");

const item = z.object({
  id: z.string().optional().describe("Existing item id to update; omit to create."),
  type: z.enum(["event", "phase", "age"]).optional().describe("event = a moment, phase = a span with optional `end` (ongoing if null/omitted)."),
  title: z.string().optional(),
  description: z.string().optional(),
  start: date.optional(),
  end: date.nullable().optional(),
  color: z.string().optional(),
  icon: z.string().optional().describe("lucide icon, e.g. sparkles, swords, crown."),
  cards: z.array(z.string()).optional().describe("Linked cards (titles, aliases or ids) — they show the event in their timeline appearances."),
  lane: z.string().nullable().optional().describe("Lane name or id (unknown names are created)."),
  imageUrl: z.string().nullable().optional(),
  hidden: z.boolean().optional().describe("Hide from the published wiki."),
});

export const timelineTools = [
  defineTool({
    name: "edit_timeline",
    title: "Edit timeline",
    kind: "write",
    description:
      "Add, update or remove timeline events and phases (spans/periods) and lanes in ONE live change; optionally switch the calendar (earth, generic, or one of the world's calendar presets by id/name) or granularity. Items with an existing id are partially updated.",
    input: {
      timelineId: z.string(),
      calendar: z.string().optional().describe("Calendar preset id or name."),
      granularity: z.enum(["year", "month", "day", "hour"]).optional(),
      items: z.array(item).optional(),
      lanes: z.array(z.object({ id: z.string().optional(), name: z.string().optional(), sort: z.number().optional() })).optional(),
      remove: z.array(z.object({ kind: z.enum(["item", "lane"]), id: z.string() })).optional(),
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.timelineId, "editor", true, ["timeline"]);
      const names = await loadNames(doc.worldId);
      const content = (doc.content ?? {}) as Json;
      const warnings: string[] = [];
      const data: Json = {};

      if (args.calendar) {
        const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, doc.worldId), columns: { calendarPresets: true } });
        const all = [...BUILTIN_CALENDARS, ...(world?.calendarPresets ?? [])];
        const key = args.calendar.toLowerCase();
        const cal = all.find((c) => c.id === args.calendar || c.name.toLowerCase() === key) ?? fail(`No calendar “${args.calendar}”. Available: ${all.map((c) => c.name).join(", ")}.`);
        data.calendar = normalizeCalendar(cal);
      }
      if (args.granularity) data.granularity = args.granularity;

      const lanes = Object.values((content.lanes ?? {}) as Record<string, Json>);
      const laneData: Record<string, Json> = {};
      for (const l of args.lanes ?? []) {
        const exists = l.id && content.lanes?.[l.id];
        const id = l.id || `l${newId()}`;
        const v = exists ? Object.fromEntries(Object.entries(l).filter(([, x]) => x !== undefined)) : { id, name: l.name ?? "Lane", sort: l.sort ?? lanes.length };
        laneData[id] = v;
        if (!exists) lanes.push(v);
      }
      const laneId = (ref: string | null | undefined) => {
        if (ref === undefined) return undefined;
        if (ref === null || ref === "") return null;
        let l = lanes.find((x) => x.id === ref || String(x.name).toLowerCase() === ref.toLowerCase());
        if (!l) {
          l = { id: `l${newId()}`, name: ref, sort: lanes.length };
          lanes.push(l);
          laneData[l.id] = l;
        }
        return l.id as string;
      };

      const itemData: Record<string, Json> = {};
      const created: string[] = [];
      for (const raw of args.items ?? []) {
        const exists = !!(raw.id && content.items?.[raw.id]);
        const { cards, lane, ...rest } = raw;
        const v: Json = Object.fromEntries(Object.entries(rest).filter(([, x]) => x !== undefined));
        if (cards) {
          v.cardIds = cards.map((c) => names.find(c, ["card"])?.id ?? (warnings.push(`No card matches “${c}” (skipped).`), null)).filter(Boolean);
        }
        const lid = laneId(lane);
        if (lid !== undefined) v.laneId = lid;
        if (!exists) {
          if (!raw.start) fail(`New timeline items need a start date (item “${raw.title ?? "untitled"}”).`);
          const isPhaseType = raw.type === "phase" || raw.type === "age" || (!raw.type && Boolean(raw.end));
          const type = raw.type ? (raw.type === "age" ? "phase" : raw.type) : (raw.end ? "phase" : "event");
          const id = raw.id || `i${newId()}`;
          Object.assign(v, {
            id,
            type,
            title: raw.title ?? (type === "event" ? "New event" : "New phase"),
            description: raw.description ?? "",
            end: isPhaseType ? (raw.end ?? null) : null,
            color: raw.color ?? (type === "event" ? "#a78bfa" : "#60a5fa"),
            icon: raw.icon ?? (type === "event" ? "sparkles" : "hourglass"),
            imageUrl: raw.imageUrl ?? null,
            cardIds: v.cardIds ?? [],
            hidden: !!raw.hidden,
            laneId: v.laneId ?? null,
          });
          created.push(id);
          itemData[id] = v;
        } else itemData[raw.id!] = v;
      }

      const removeItems: Record<string, string[]> = {};
      for (const r of args.remove ?? []) (removeItems[r.kind === "item" ? "items" : "lanes"] ??= []).push(r.id);
      await patchDoc(doc.worldId, doc.id, { data: { ...data, ...(Object.keys(itemData).length ? { items: itemData } : {}), ...(Object.keys(laneData).length ? { lanes: laneData } : {}) }, mergeItems: true, removeItems });
      return { ok: true, createdItems: created, updatedItems: Object.keys(itemData).filter((id) => !created.includes(id)), lanes: Object.keys(laneData), removed: removeItems, warnings };
    },
  }),
];
