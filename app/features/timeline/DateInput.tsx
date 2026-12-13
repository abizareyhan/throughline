import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { monthName, type EpochDate } from "~/lib/epochs";
import { Cal, EARTH, type TLDate, type Unit, parseLooseDate, precisionOf, unitIndex } from "./calendar";

const field = "h-7 rounded-md border border-line bg-white/[0.04] px-2 text-[13px] text-fg outline-none focus:border-accent/60 disabled:opacity-60";
const navBtn = "grid h-7 w-7 shrink-0 place-items-center rounded-md text-fg/70 hover:bg-white/10 hover:text-fg disabled:pointer-events-none disabled:opacity-40";
const cell =
  "flex h-8 min-w-0 items-center justify-center rounded-md px-1 text-[13px] tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-accent/60 disabled:pointer-events-none disabled:opacity-40";
const cellOn = "bg-accent font-semibold text-[var(--tl-on-accent,#0b0b10)]";
const cellOff = "text-fg/85 hover:bg-white/10";
const heading = "text-[11px] font-medium uppercase tracking-wide text-muted";

/** Fill in (or drop) fields so the date sits exactly at precision index `p`. */
function conform(cal: Cal, d: TLDate, p: number): TLDate {
  const out: TLDate = { year: d.year };
  if (p >= 1) out.month = Math.min(Math.max(d.month ?? 1, 1), cal.monthCount);
  if (p >= 2) out.day = Math.min(Math.max(d.day ?? 1, 1), cal.monthDays(out.month!));
  if (p >= 3) out.hour = Math.min(Math.max(d.hour ?? 0, 0), cal.hpd - 1);
  return out;
}

/** parseLooseDate, plus era-relative years ("40 AE", or the current era by default) and "…, 14:00". */
function parseTyped(cal: Cal, raw: string, current: TLDate): TLDate | null {
  const d = parseLooseDate(cal, raw);
  if (!d) return null;
  const spans = cal.eraSpans();
  if (cal.c.mode === "eras" && spans.length) {
    const lower = raw.toLowerCase();
    const words = lower.split(/[\s,]+/);
    const named = spans.find((s) => (s.era.suffix && words.includes(s.era.suffix.toLowerCase())) || (s.era.name && lower.includes(s.era.name.toLowerCase())));
    const era = named ?? cal.eraOf(current.year);
    if (era) d.year = era.start + Math.abs(d.year);
  }
  const hour = raw.match(/(?:^|[\s,])(\d{1,2}):\d{2}\b/) ?? raw.match(/\bh(\d{1,2})\b/i);
  if (hour) d.hour = Number(hour[1]);
  return d;
}

/** Year in the calendar's own terms: era-relative with an era picker, or unsigned with BC/AD-style suffixes. */
function YearField({ cal, value, onChange, disabled }: { cal: Cal; value: TLDate; onChange: (year: number) => void; disabled?: boolean }) {
  const t = useT();
  const spans = cal.eraSpans();
  const era = cal.eraOf(value.year);
  const hasSuffixes = !!(cal.c.suffixAfter || (cal.c.suffixBefore && value.year < 0));

  if (era) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <NumberInput
          aria-label={t("views.timeline.yearInEra")}
          className={cn(field, "w-20")}
          disabled={disabled}
          value={value.year - era.start}
          onChange={(e) => onChange(era.start + (Number(e.target.value) || 0))}
        />
        <Select
          className={cn(field, "w-auto min-w-0 max-w-40")}
          aria-label={t("views.timeline.era")}
          disabled={disabled}
          value={era.index}
          onChange={(e) => {
            const next = spans[Number(e.target.value)];
            const rel = Math.max(0, value.year - era.start);
            onChange(next.start + (next.end == null ? rel : Math.min(rel, next.end - next.start - 1)));
          }}
        >
          {spans.map((s) => (
            <option key={s.era.id} value={s.index}>
              {s.era.suffix ? `${s.era.suffix} · ${s.era.name}` : s.era.name}
            </option>
          ))}
        </Select>
      </div>
    );
  }
  if (hasSuffixes) {
    return (
      <div className="flex min-w-0 items-center gap-1">
        <NumberInput
          aria-label={t("views.timeline.year")}
          min={0}
          className={cn(field, "w-20")}
          disabled={disabled}
          value={Math.abs(value.year)}
          onChange={(e) => {
            const n = Math.abs(Number(e.target.value) || 0);
            onChange(value.year < 0 ? -n : n);
          }}
        />
        <Select
          className={cn(field, "w-auto")}
          aria-label={t("views.timeline.yearSuffix")}
          disabled={disabled}
          value={value.year < 0 ? "before" : "after"}
          onChange={(e) => onChange(e.target.value === "before" ? -Math.max(1, Math.abs(value.year)) : Math.abs(value.year))}
        >
          <option value="after">{cal.c.suffixAfter || (cal.c.suffixBefore === "BC" ? "AD" : cal.c.suffixBefore === "BCE" ? "CE" : t("views.timeline.ad"))}</option>
          <option value="before">{cal.c.suffixBefore || t("views.timeline.before0")}</option>
        </Select>
      </div>
    );
  }
  return (
    <NumberInput
      aria-label={t("views.timeline.year")}
      className={cn(field, "w-24")}
      disabled={disabled}
      value={value.year}
      onChange={(e) => onChange(Number(e.target.value) || 0)}
    />
  );
}

/** Arrow keys over a grid of `count` cells, `cols` wide. Returns the new index, or null for other keys. */
function gridKey(e: React.KeyboardEvent, index: number, count: number, cols: number) {
  const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -cols, ArrowDown: cols }[e.key];
  if (e.key === "Home") return 0;
  if (e.key === "End") return count - 1;
  if (delta == null) return null;
  return Math.min(count - 1, Math.max(0, index + delta));
}

export interface DateCalendarProps {
  cal: Cal;
  value: TLDate;
  onChange: (d: TLDate) => void;
  /** The unit being picked; defaults to the value's own precision. Finer fields may be missing (nothing selected yet). */
  precision?: Unit;
  /** A cell of the finest unit was clicked (or a typed date entered) — pickers close on this. */
  onPick?: (d: TLDate) => void;
  /** Focus the selected cell on mount (inside a popover). */
  autoFocus?: boolean;
  disabled?: boolean;
}

/**
 * A calendar for the world's own calendar: any number of months of any length, eras or BC/AD-style
 * suffixes, any hours per day. Type a date, step with ‹ ›, or pick from the year / month / day / hour
 * grids — only the grids down to the precision are shown. Arrow keys move within a grid (across
 * months for days), PageUp/PageDown step months (⇧ for years).
 */
export function DateCalendar({ cal, value, onChange, precision, onPick, autoFocus, disabled }: DateCalendarProps) {
  const t = useT();
  const p = unitIndex(precision ?? precisionOf(value));
  const root = useRef<HTMLDivElement>(null);
  /** The grid a keyboard move happened in, to put focus back on its selected cell after the re-render. */
  const keyboard = useRef<Element | null>(null);
  const [typed, setTyped] = useState("");
  const [bad, setBad] = useState(false);
  const [yearPage, setYearPage] = useState(() => Math.floor(value.year / 12) * 12);
  const month = value.month ?? 1;
  const days = cal.monthDays(month);
  // Long month names ("Slaughtermonth") get two columns so they stay readable.
  const monthCols = cal.c.months.some((m) => m.name.length > 10) ? 2 : 3;

  useEffect(() => setYearPage(Math.floor(value.year / 12) * 12), [value.year]);

  // Keep focus on the selected cell while moving with the keyboard (the grids re-render).
  useEffect(() => {
    const grid = keyboard.current;
    if (!grid) return;
    keyboard.current = null;
    grid.querySelector<HTMLElement>("[aria-selected=true]")?.focus();
  });
  useEffect(() => {
    if (!autoFocus) return;
    const el = root.current?.querySelector<HTMLElement>("[data-finest] [aria-selected=true]") ?? root.current?.querySelector<HTMLElement>("[data-finest] button");
    el?.focus();
  }, [autoFocus]);

  const set = (d: TLDate, via: "key" | "click" | "field" = "field") => {
    if (disabled) return;
    if (via === "key") keyboard.current = document.activeElement?.closest("[role=grid]") ?? null;
    onChange(d);
    if (via === "click") onPick?.(d);
  };
  const setYear = (year: number) => set({ ...value, year, ...(value.month != null && value.day != null ? { day: Math.min(value.day, cal.monthDays(value.month)) } : {}) });
  const stepMonth = (n: number) => set(cal.add({ ...value, month }, "month", n));

  const commitTyped = (pick: boolean) => {
    if (!typed.trim()) return setBad(false);
    const d = parseTyped(cal, typed, value);
    if (!d) return setBad(true);
    // The picker's precision wins: missing finer fields default to the first, extra ones are dropped.
    const next = conform(cal, d, p);
    setBad(false);
    setTyped("");
    onChange(next);
    if (pick) onPick?.(next);
  };

  const dayKeys = (e: React.KeyboardEvent) => {
    const base: TLDate = { ...value, month, day: value.day ?? 1 };
    let next: TLDate | null = null;
    if (e.key === "PageUp" || e.key === "PageDown") next = cal.add(base, e.shiftKey ? "year" : "month", e.key === "PageUp" ? -1 : 1);
    else if (e.key === "Home") next = { ...base, day: 1 };
    else if (e.key === "End") next = { ...base, day: days };
    else {
      const delta = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
      if (delta != null) next = cal.add(base, "day", delta);
    }
    if (!next) return;
    e.preventDefault();
    set(p >= 3 ? { ...next, hour: value.hour ?? 0 } : next, "key");
  };

  return (
    <div ref={root} className="w-full space-y-3">
      <div>
        <input
          value={typed}
          disabled={disabled}
          onChange={(e) => {
            setTyped(e.target.value);
            setBad(false);
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commitTyped(true);
            }
          }}
          onBlur={() => commitTyped(false)}
          placeholder={t("views.timeline.typeDate", { example: cal.format(conform(cal, value, p)) })}
          aria-label={t("views.timeline.typeDateLabel")}
          aria-invalid={bad || undefined}
          className={cn(field, "h-8 w-full", bad && "border-rose-400/70 focus:border-rose-400/70")}
        />
        {bad && <p className="mt-1 text-[11px] text-rose-300">{t("views.timeline.dateUnreadable")}</p>}
      </div>

      {/* Year */}
      <div className="flex items-center gap-1">
        <button
          type="button"
          aria-label={p === 0 ? t("views.timeline.prevYears") : t("views.timeline.prevYear")}
          disabled={disabled}
          onClick={() => (p === 0 ? setYearPage((y) => y - 12) : setYear(value.year - 1))}
          className={navBtn}
        >
          <Icon name="chevron-left" size={15} />
        </button>
        <div className="flex min-w-0 flex-1 justify-center">
          <YearField cal={cal} value={value} onChange={setYear} disabled={disabled} />
        </div>
        <button
          type="button"
          aria-label={p === 0 ? t("views.timeline.nextYears") : t("views.timeline.nextYear")}
          disabled={disabled}
          onClick={() => (p === 0 ? setYearPage((y) => y + 12) : setYear(value.year + 1))}
          className={navBtn}
        >
          <Icon name="chevron-right" size={15} />
        </button>
      </div>

      {p === 0 && (
        <div role="grid" aria-label={t("views.timeline.year")} data-finest className="grid grid-cols-4 gap-1">
          {Array.from({ length: 12 }, (_, i) => yearPage + i).map((y, i) => (
            <button
              key={y}
              type="button"
              role="gridcell"
              aria-selected={y === value.year}
              tabIndex={y === value.year || (i === 0 && (value.year < yearPage || value.year >= yearPage + 12)) ? 0 : -1}
              disabled={disabled}
              onClick={() => set({ year: y }, "click")}
              onKeyDown={(e) => {
                const at = gridKey(e, i, 12, 4);
                if (at == null) return;
                e.preventDefault();
                set({ year: yearPage + at }, "key");
              }}
              className={cn(cell, "truncate", y === value.year ? cellOn : cellOff)}
            >
              {cal.yearLabel(y)}
            </button>
          ))}
        </div>
      )}

      {p === 1 && (
        <div role="grid" aria-label={t("views.timeline.month")} data-finest className={cn("grid gap-1", monthCols === 2 ? "grid-cols-2" : "grid-cols-3")}>
          {cal.c.months.map((m, i) => {
            const on = value.month === i + 1;
            return (
              <button
                key={i}
                type="button"
                role="gridcell"
                aria-selected={on}
                tabIndex={on || (value.month == null && i === 0) ? 0 : -1}
                title={m.name}
                disabled={disabled}
                onClick={() => set({ year: value.year, month: i + 1 }, "click")}
                onKeyDown={(e) => {
                  const at = gridKey(e, i, cal.monthCount, monthCols);
                  if (at == null) return;
                  e.preventDefault();
                  set({ year: value.year, month: at + 1 }, "key");
                }}
                className={cn(cell, "block truncate", on ? cellOn : cellOff)}
              >
                {m.name || t("views.timeline.monthN", { n: i + 1 })}
              </button>
            );
          })}
        </div>
      )}

      {p >= 2 && (
        <div className="space-y-1.5">
          <div className="flex items-center gap-1">
            <button type="button" aria-label={t("views.timeline.prevMonth")} disabled={disabled} onClick={() => stepMonth(-1)} className={navBtn}>
              <Icon name="chevron-left" size={15} />
            </button>
            <div className="flex min-w-0 flex-1 justify-center">
              <Select
                className={cn(field, "w-auto min-w-0 border-transparent bg-transparent font-medium")}
                variant="ghost"
                aria-label={t("views.timeline.month")}
                disabled={disabled}
                value={month}
                onChange={(e) => {
                  const m = Number(e.target.value);
                  set({ ...value, month: m, ...(value.day != null ? { day: Math.min(value.day, cal.monthDays(m)) } : {}) });
                }}
              >
                {cal.c.months.map((m, i) => (
                  <option key={i} value={i + 1}>
                    {m.name || t("views.timeline.monthN", { n: i + 1 })}
                  </option>
                ))}
              </Select>
            </div>
            <button type="button" aria-label={t("views.timeline.nextMonth")} disabled={disabled} onClick={() => stepMonth(1)} className={navBtn}>
              <Icon name="chevron-right" size={15} />
            </button>
          </div>
          <div role="grid" aria-label={t("views.timeline.day")} data-finest={p === 2 ? "" : undefined} className="grid max-h-60 grid-cols-7 gap-0.5 overflow-y-auto" onKeyDown={dayKeys}>
            {Array.from({ length: days }, (_, i) => i + 1).map((d) => {
              const on = value.day === d && value.month != null;
              return (
                <button
                  key={d}
                  type="button"
                  role="gridcell"
                  aria-selected={on}
                  tabIndex={on || (value.day == null && d === 1) ? 0 : -1}
                  disabled={disabled}
                  onClick={() => set({ ...value, month, day: d, ...(p >= 3 ? { hour: value.hour ?? 0 } : {}) }, p === 2 ? "click" : "field")}
                  className={cn(cell, on ? cellOn : cellOff)}
                >
                  {d}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {p >= 3 && (
        <div className="space-y-1.5">
          <div className={heading}>{t("views.timeline.hour")}</div>
          <div role="grid" aria-label={t("views.timeline.hour")} data-finest className="grid max-h-40 grid-cols-6 gap-0.5 overflow-y-auto">
            {Array.from({ length: cal.hpd }, (_, h) => {
              const on = value.hour === h;
              return (
                <button
                  key={h}
                  type="button"
                  role="gridcell"
                  aria-selected={on}
                  tabIndex={on || (value.hour == null && h === 0) ? 0 : -1}
                  disabled={disabled}
                  onClick={() => set({ ...value, month, day: value.day ?? 1, hour: h }, "click")}
                  onKeyDown={(e) => {
                    const at = gridKey(e, h, cal.hpd, 6);
                    if (at == null) return;
                    e.preventDefault();
                    set({ ...value, month, day: value.day ?? 1, hour: at }, "key");
                  }}
                  className={cn(cell, "px-0 text-[12px]", on ? cellOn : cellOff)}
                >
                  {cal.hourLabel(h)}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * A date field: shows the date in the calendar's own words and opens a DateCalendar. Picking the
 * finest unit (or typing a date + Enter) closes it; ‹ › and the fields edit live.
 */
export function DatePicker({
  cal,
  value,
  onChange,
  precision,
  disabled,
  className,
  onOpenChange,
}: Omit<DateCalendarProps, "onPick" | "autoFocus"> & { className?: string; onOpenChange?: (open: boolean) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const toggle = (o: boolean) => {
    setOpen(o);
    onOpenChange?.(o);
  };
  return (
    <Popover open={open} onOpenChange={toggle}>
      <PopoverTrigger asChild disabled={disabled}>
        <button
          type="button"
          aria-label={t("views.timeline.pickDate")}
          className={cn(
            "flex h-8 w-full min-w-0 items-center gap-2 rounded-lg border border-line bg-white/[0.04] px-2.5 text-left text-[13px] text-fg transition-colors",
            "hover:border-fg/25 focus-visible:border-accent/60 focus-visible:outline-none disabled:opacity-60 data-[state=open]:border-accent/60",
            className,
          )}
        >
          <Icon name="calendar" size={14} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1 truncate tabular-nums">{cal.format(value)}</span>
          <Icon name="chevron-down" size={13} className="shrink-0 text-muted" />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[300px] p-3" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DateCalendar cal={cal} value={value} onChange={onChange} precision={precision} disabled={disabled} autoFocus onPick={() => toggle(false)} />
      </PopoverContent>
    </Popover>
  );
}

/** The real-world calendar with month names in the reader's language — for periods and dated values. */
export function useGregorianCal() {
  const t = useT();
  return useMemo(() => new Cal({ ...EARTH, months: EARTH.months.map((m, i) => ({ ...m, name: monthName(i + 1, t.locale, "long") })) }), [t.locale]);
}

/** Period dates keep blank month/day as null; the calendar leaves them out. */
export const fromEpochDate = (d: EpochDate): TLDate => ({ year: d.year, ...(d.month ? { month: d.month } : {}), ...(d.day ? { day: d.day } : {}) });
export const toEpochDate = (d: TLDate): EpochDate => ({ year: d.year, month: d.month ?? null, day: d.day ?? null });
