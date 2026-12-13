import { useEffect, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { useElementText } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { findEpochForDate } from "~/lib/epochs";
import type { CalendarPreset } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";
import { usePanels } from "~/workspace/panels";
import { Cal } from "./calendar";
import type { TimelineItem } from "./model";

interface Appearance {
  timelineId: string;
  title: string;
  cal: Cal;
  items: TimelineItem[];
}

/** "In timelines" — timeline events and ages that link to this card (for the card's backlinks panel). */
export function TimelineAppearances({ cardId }: { cardId: string }) {
  const ws = useWorkspace();
  const panels = usePanels();
  const t = useT();
  const et = useElementText();
  const docTitle = useDocTitle();
  const [rows, setRows] = useState<Appearance[] | null>(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const bl = await fetch(`/api/worlds/${ws.world.id}/backlinks/${cardId}`).then((r) => (r.ok ? r.json() : { incoming: [] }));
        const ids = [...new Set<string>((bl.incoming ?? []).filter((l: { kind: string }) => l.kind === "timeline").map((l: { originId: string }) => l.originId))];
        const docs = await Promise.all(
          ids.map((id) =>
            fetch(`/api/worlds/${ws.world.id}/docs?id=${id}`)
              .then((r) => (r.ok ? r.json() : null))
              .then((d) => d?.doc ?? null)
              .catch(() => null),
          ),
        );
        const out: Appearance[] = [];
        for (const d of docs) {
          if (!d) continue;
          const cal = new Cal((d.content?.calendar ?? null) as CalendarPreset | null);
          const items = (Object.values(d.content?.items ?? {}) as TimelineItem[])
            .filter((it) => it && Array.isArray(it.cardIds) && it.cardIds.includes(cardId))
            .sort((a, b) => cal.pos(a.start) - cal.pos(b.start));
          if (items.length) out.push({ timelineId: d.id, title: d.title, cal, items });
        }
        if (alive) setRows(out);
      } catch {
        if (alive) setRows([]);
      }
    })();
    return () => {
      alive = false;
    };
  }, [cardId, ws.world.id, ws.docs]);

  const timelines = ws.docs.filter((d) => d.kind === "timeline");

  if (!rows) return <div className="py-2 text-xs text-muted">{t("views.timeline.lookingThrough")}</div>;
  if (!rows.length)
    return (
      <div className="space-y-2 py-2 text-xs text-muted">
        <div>{t("views.timeline.notOnAny")}</div>
        {timelines.length > 0 && (
          <button
            onClick={() => panels.open(timelines[0].id)}
            className="flex items-center gap-1.5 rounded-md border border-line bg-white/[0.04] px-2 py-1 text-[11px] font-medium text-fg/80 hover:bg-white/10 hover:text-fg"
          >
            <Icon name="chart-gantt" size={12} />
            <span>Buka di {docTitle(timelines[0]) || timelines[0].title}</span>
          </button>
        )}
      </div>
    );

  return (
    <div className="space-y-2">
      {rows.map((r) => (
        <div key={r.timelineId}>
          <button onClick={() => panels.open(r.timelineId)} className="mb-1 flex items-center gap-1.5 text-[12px] font-medium text-fg/80 hover:text-fg">
            <Icon name="chart-gantt" size={13} />
            <span className="truncate">{docTitle(ws.docById.get(r.timelineId)) || r.title}</span>
          </button>
          <ul className="space-y-0.5 border-l border-line pl-2.5">
            {r.items.map((it) => {
              const ep = findEpochForDate(it.start, ws.epochs);
              return (
                <li key={it.id}>
                  <button
                    onClick={() => panels.open(r.timelineId)}
                    className="flex w-full items-center gap-2 rounded-md px-1.5 py-1 text-left text-[12px] hover:bg-white/5"
                  >
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full" style={{ background: `${it.color}33`, color: it.color }}>
                      <Icon name={it.icon} size={11} />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate">{et.text(it, "title") || t("common.untitled")}</span>
                      <span className="block text-[11px] text-muted">
                        {it.type === "phase" || it.type === "age"
                          ? it.end == null
                            ? `${r.cal.format(it.start)} — ${t("views.timeline.present")}`
                            : r.cal.formatRange(it.start, it.end)
                          : r.cal.formatRange(it.start, null)}
                        {ep && (
                          <span className="ml-1.5 font-medium" style={{ color: ep.color }}>
                            • {ep.name}
                          </span>
                        )}
                      </span>
                    </span>
                    {it.hidden && <Icon name="eye-off" size={11} className="text-rose-300" />}
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </div>
  );
}

export default TimelineAppearances;
