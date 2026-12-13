import { useEffect, useMemo, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { Select, type SelectOption } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { DateCalendar, toEpochDate, useGregorianCal } from "~/features/timeline/DateInput";
import type { TLDate } from "~/features/timeline/calendar";
import { useT } from "~/i18n/react";
import {
  atGranularity,
  dateToToken,
  epochRangeText,
  formatEpochDate,
  parseAtParam,
  type Epoch,
  type EpochDate,
} from "~/lib/epochs";
import type { TemporalGranularity } from "~/lib/types";
import type { WorldTimelineEvent } from "~/routes/api/timeline-events";

const NONE = "__none";
const CUSTOM = "__custom";

interface TemporalRefSelectProps {
  value: string | null | undefined;
  onChange: (spec: string | null) => void;
  epochs: Epoch[];
  emptyLabel: string;
  emptyIcon?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  granularity?: TemporalGranularity;
  worldId?: string;
}

export function TemporalRefSelect({
  value,
  onChange,
  epochs,
  emptyLabel,
  emptyIcon = "infinity",
  disabled,
  className,
  "aria-label": ariaLabel,
  granularity = "day",
  worldId,
}: TemporalRefSelectProps) {
  const t = useT();
  const [timelineEvents, setTimelineEvents] = useState<WorldTimelineEvent[]>([]);
  const [customOpen, setCustomOpen] = useState(false);

  // Fetch timeline events for quick selection if worldId is provided
  useEffect(() => {
    if (!worldId) return;
    let alive = true;
    fetch(`/api/worlds/${worldId}/timeline-events`)
      .then((r) => (r.ok ? r.json() : { events: [] }))
      .then((d) => {
        if (alive && Array.isArray(d.events)) {
          setTimelineEvents(d.events);
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [worldId]);

  const isDateToken = !!value && value.startsWith("@");
  const parsedDate = useMemo(() => (isDateToken ? parseAtParam(value.slice(1)) : null), [isDateToken, value]);

  // Draft date for the custom picker, at the world's precision.
  const cal = useGregorianCal();
  const draftFrom = (d: { year: number; month?: number | null; day?: number | null } | null): TLDate => {
    const base = d ?? { year: new Date().getFullYear() };
    return { year: base.year, ...(granularity !== "year" ? { month: base.month ?? 1 } : {}), ...(granularity === "day" ? { day: base.day ?? 1 } : {}) };
  };
  const [draft, setDraft] = useState<TLDate>(() => draftFrom(parsedDate));

  useEffect(() => {
    if (parsedDate) setDraft(draftFrom(parsedDate));
  }, [parsedDate, granularity]);

  const options: SelectOption[] = useMemo(() => {
    const list: SelectOption[] = [
      {
        value: NONE,
        label: emptyLabel,
        icon: emptyIcon,
      },
    ];

    // Epochs
    if (epochs.length > 0) {
      for (const e of epochs) {
        list.push({
          value: e.id,
          label: e.name,
          text: e.name,
          icon: "circle",
          color: e.color,
          hint: epochRangeText(e, t.locale),
          group: t("worldSettings.epochs.title"),
        });
      }
    }

    // Timeline events
    if (timelineEvents.length > 0) {
      for (const ev of timelineEvents) {
        const token = dateToToken(ev.date);
        list.push({
          value: token,
          label: ev.title,
          text: ev.title,
          icon: ev.icon || "calendar",
          color: ev.color,
          hint: formatEpochDate(ev.date, t.locale),
          group: "Timeline Events",
        });
      }
    }

    // If current value is a custom date not in timeline events, include it
    if (isDateToken && parsedDate) {
      const alreadyListed = list.some((o) => o.value === value);
      if (!alreadyListed) {
        list.push({
          value,
          label: formatEpochDate(parsedDate, t.locale),
          text: formatEpochDate(parsedDate, t.locale),
          icon: "calendar-days",
          hint: "Custom",
          group: "Custom Date",
        });
      }
    }

    list.push({
      value: CUSTOM,
      label: "Specific date…",
      icon: "calendar-days",
    });

    return list;
  }, [emptyLabel, emptyIcon, epochs, timelineEvents, isDateToken, parsedDate, value, t]);

  const selectValue = value ? (options.some((o) => o.value === value) ? value : isDateToken ? value : NONE) : NONE;

  const handleSelectChange = (v: string) => {
    if (v === NONE) {
      onChange(null);
    } else if (v === CUSTOM) {
      setCustomOpen(true);
    } else {
      onChange(v);
    }
  };

  const applyCustomDate = (d: TLDate = draft) => {
    const date: EpochDate = atGranularity(toEpochDate(d), granularity);
    onChange(dateToToken(date));
    setCustomOpen(false);
  };

  return (
    <div className="flex items-center gap-1">
      <Select
        aria-label={ariaLabel}
        value={selectValue}
        disabled={disabled}
        onValueChange={handleSelectChange}
        className={cn("h-7 text-xs", className)}
        options={options}
      />

      <Popover open={customOpen} onOpenChange={setCustomOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            title="Specific date"
            aria-label="Specific date"
            className={cn(
              "grid h-7 w-7 shrink-0 place-items-center rounded-md border text-muted transition hover:border-accent/50 hover:text-fg",
              isDateToken ? "border-accent/60 bg-accent/10 text-fg" : "border-line bg-white/[0.02]"
            )}
          >
            <Icon name="calendar" size={12} />
          </button>
        </PopoverTrigger>
        <PopoverContent side="bottom" align="end" className="w-[300px] p-3 shadow-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
          <div className="space-y-2.5">
            <div className="flex items-center justify-between border-b border-line pb-1.5 text-xs font-semibold text-fg">
              <span>Specific Date</span>
              {isDateToken && (
                <button
                  type="button"
                  onClick={() => {
                    onChange(null);
                    setCustomOpen(false);
                  }}
                  className="text-[11px] text-muted hover:text-danger"
                >
                  {t("common.clear")}
                </button>
              )}
            </div>

            <DateCalendar cal={cal} value={draft} precision={granularity} onChange={setDraft} onPick={applyCustomDate} autoFocus />

            <div className="flex items-center justify-end gap-1.5 pt-1">
              <Button size="xs" variant="ghost" onClick={() => setCustomOpen(false)}>
                {t("common.cancel")}
              </Button>
              <Button size="xs" variant="primary" onClick={() => applyCustomDate()}>
                {t("common.apply")}
              </Button>
            </div>
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
