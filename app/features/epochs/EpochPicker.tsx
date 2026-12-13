// Small shared pieces for temporal periods: a colour dot, a period select, and the stacked period bands
// drawn under timelines (World settings → Periods preview, world graph time slider).
import { useMemo } from "react";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { epochRangeText, type Epoch, type EpochIndex } from "~/lib/epochs";

export function EpochDot({ color, className }: { color: string; className?: string }) {
  return <span aria-hidden className={cn("inline-block h-2 w-2 shrink-0 rounded-full", className)} style={{ background: color }} />;
}

const NONE = "__none";

/** Pick a period, or none (`emptyLabel`: "From the beginning", "Never ends"…). */
export function EpochSelect({
  value,
  onChange,
  epochs,
  emptyLabel,
  emptyIcon = "infinity",
  disabled,
  className,
  "aria-label": ariaLabel,
}: {
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  epochs: Epoch[];
  emptyLabel: string;
  emptyIcon?: string;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}) {
  const t = useT();
  const known = value && epochs.some((e) => e.id === value);
  return (
    <Select
      aria-label={ariaLabel}
      value={known ? value : NONE}
      disabled={disabled}
      onValueChange={(v) => onChange(v === NONE ? null : v)}
      className={cn("h-7 text-xs", className)}
      options={[
        { value: NONE, label: emptyLabel, icon: emptyIcon },
        ...epochs.map((e) => ({ value: e.id, label: e.name, text: e.name, icon: "circle", color: e.color, hint: epochRangeText(e, t.locale) })),
      ]}
    />
  );
}

/** Lanes so overlapping periods don't cover each other. */
function laneLayout(index: EpochIndex, min: number, max: number) {
  const ends: number[] = [];
  return index.list.map((e) => {
    const span = index.spans.get(e.id)!;
    const start = Math.max(min, span.start);
    const end = Math.min(max, span.end);
    let lane = ends.findIndex((x) => x <= start + 1e-9);
    if (lane < 0) lane = ends.push(end) - 1;
    else ends[lane] = end;
    return { e, start, end, lane };
  });
}

/** Coloured period bands between `min` and `max` (positions in fractional years). */
export function EpochBands({
  index,
  min,
  max,
  compact,
  active,
  onPick,
}: {
  index: EpochIndex;
  min: number;
  max: number;
  compact?: boolean;
  /** Highlight these periods (the ones the slider is in). */
  active?: Set<string>;
  onPick?: (e: Epoch) => void;
}) {
  const t = useT();
  const bands = useMemo(() => laneLayout(index, min, max), [index, min, max]);
  const lanes = Math.max(1, ...bands.map((b) => b.lane + 1));
  const rowH = compact ? 5 : 15;
  const pct = (v: number) => ((v - min) / (max - min || 1)) * 100;
  return (
    <div className="relative w-full" style={{ height: lanes * (rowH + 2) }}>
      {bands.map(({ e, start, end, lane }) =>
        end > start ? (
          <button
            key={e.id}
            type="button"
            tabIndex={onPick ? 0 : -1}
            title={`${e.name} · ${epochRangeText(e, t.locale)}`}
            onClick={() => onPick?.(e)}
            className={cn(
              "absolute truncate rounded-[3px] border-l-2 px-1 text-left text-[10px] leading-[13px] font-medium transition",
              !onPick && "pointer-events-none",
              active && !active.has(e.id) && "opacity-45",
            )}
            style={{
              left: `${pct(start)}%`,
              width: `${pct(end) - pct(start)}%`,
              top: lane * (rowH + 2),
              height: rowH,
              borderColor: e.color,
              background: `color-mix(in oklab, ${e.color} ${active?.has(e.id) ? 38 : 22}%, transparent)`,
              color: e.color,
            }}
          >
            {!compact && e.name}
          </button>
        ) : null,
      )}
    </div>
  );
}
