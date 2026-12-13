import { newId } from "~/lib/ids";
import type { TLDate, Unit } from "./calendar";

// Type aliases (not interfaces) so items fit `useElementText()` (implicit index signature).
export type TimelineItemType = "event" | "phase" | "age";

export type TimelineItem = {
  id: string;
  type: TimelineItemType;
  title: string;
  description: string;
  start: TLDate;
  /** Phases only (optional for ongoing). */
  end?: TLDate | null;
  color: string;
  icon: string;
  imageUrl?: string | null;
  cardIds: string[];
  hidden?: boolean;
  laneId?: string | null;
  /** Other content languages: `{ id: { title, description } }` (app/i18n/content.ts). */
  i18n?: Record<string, { title?: string; description?: string }> | null;
};

export const isPhase = (it: Pick<TimelineItem, "type">) => it.type === "phase" || it.type === "age";

export type TimelineLane = {
  id: string;
  name: string;
  sort: number;
  /** Other content languages: `{ id: { name } }`. */
  i18n?: Record<string, { name?: string }> | null;
};

export const ITEM_COLORS = ["#f87171", "#fb923c", "#fbbf24", "#a3e635", "#34d399", "#22d3ee", "#60a5fa", "#a78bfa", "#f472b6", "#94a3b8", "#e8e6f0"];

export const GRANULARITIES: Array<{ id: Unit; label: string }> = [
  { id: "year", label: "Year" },
  { id: "month", label: "Month" },
  { id: "day", label: "Day" },
  { id: "hour", label: "Hour" },
];

export const itemId = () => `i${newId()}`;
export const laneId = () => `l${newId()}`;

export function blankItem(type: TimelineItemType, start: TLDate, end: TLDate | null, patch: Partial<TimelineItem> = {}): TimelineItem {
  const phase = type === "phase" || type === "age";
  return {
    id: itemId(),
    type: phase ? "phase" : "event",
    title: phase ? "New phase" : "New event",
    description: "",
    start,
    end: phase ? end : null,
    color: phase ? "#60a5fa" : "#a78bfa",
    icon: phase ? "hourglass" : "sparkles",
    imageUrl: null,
    cardIds: [],
    hidden: false,
    laneId: null,
    ...patch,
  };
}
