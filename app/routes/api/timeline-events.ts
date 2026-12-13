import { and, eq, isNull } from "drizzle-orm";
import { json, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { datePos, type EpochDate } from "~/lib/epochs";
import type { Route } from "./+types/timeline-events";

export interface WorldTimelineEvent {
  id: string;
  timelineDocId: string;
  timelineTitle: string;
  title: string;
  type: "event" | "phase" | "age";
  color: string;
  icon: string;
  date: EpochDate;
  endDate?: EpochDate | null;
}

export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);

  const docs = await db
    .select({
      id: schema.documents.id,
      title: schema.documents.title,
      content: schema.documents.content,
    })
    .from(schema.documents)
    .where(and(eq(schema.documents.worldId, world.id), eq(schema.documents.kind, "timeline"), isNull(schema.documents.archivedAt)));

  const events: WorldTimelineEvent[] = [];

  for (const doc of docs) {
    const items = (doc.content as any)?.items;
    if (!items || typeof items !== "object") continue;
    for (const item of Object.values(items) as any[]) {
      if (!item || !item.title || !item.start || typeof item.start.year !== "number") continue;
      const date: EpochDate = {
        year: item.start.year,
        month: item.start.month ?? null,
        day: item.start.day ?? null,
      };
      const endDate: EpochDate | null =
        item.end && typeof item.end.year === "number"
          ? {
              year: item.end.year,
              month: item.end.month ?? null,
              day: item.end.day ?? null,
            }
          : null;

      events.push({
        id: item.id,
        timelineDocId: doc.id,
        timelineTitle: doc.title,
        title: item.title,
        type: item.type === "phase" || item.type === "age" ? "phase" : "event",
        color: item.color || "#34d399",
        icon: item.icon || "calendar",
        date,
        endDate,
      });
    }
  }

  events.sort((a, b) => datePos(a.date) - datePos(b.date) || a.title.localeCompare(b.title));

  return json({ events });
}
