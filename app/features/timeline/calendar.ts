// Calendar math for timelines. Positions on the axis are measured in (fractional) years:
// pos = absoluteDays / daysPerYear, where absoluteDays = year·dpy + dayOfYear + hour/hpd.
// Months and days are 1-based; hours are 0-based. Years are absolute (eras mode maps them to
// era-relative years for display).
import type { CalendarEra, CalendarPreset } from "~/lib/types";

export type Unit = "year" | "month" | "day" | "hour";
export const UNITS: Unit[] = ["year", "month", "day", "hour"];
export const unitIndex = (u: Unit) => UNITS.indexOf(u);
export const finer = (a: Unit, b: Unit) => (unitIndex(a) >= unitIndex(b) ? a : b);
export const coarser = (a: Unit, b: Unit) => (unitIndex(a) <= unitIndex(b) ? a : b);

export interface TLDate {
  year: number;
  month?: number;
  day?: number;
  hour?: number;
}

const EARTH_MONTHS: Array<[string, number]> = [
  ["January", 31], ["February", 28], ["March", 31], ["April", 30], ["May", 31], ["June", 30],
  ["July", 31], ["August", 31], ["September", 30], ["October", 31], ["November", 30], ["December", 31],
];

export const EARTH: CalendarPreset = {
  id: "earth",
  name: "Earth",
  hoursPerDay: 24,
  months: EARTH_MONTHS.map(([name, days]) => ({ name, days })),
  // Only BC dates get a suffix — nobody writes "2025 AD" for a modern year. Add "AD"/"CE" back in
  // Timeline settings for a world that actually needs to distinguish eras around year 0.
  suffixBefore: "",
  suffixAfter: "",
  mode: "linear",
  eras: [],
};

export const GENERIC: CalendarPreset = {
  id: "generic",
  name: "Generic",
  hoursPerDay: 24,
  months: Array.from({ length: 12 }, (_, i) => ({ name: `Month ${i + 1}`, days: 30 })),
  suffixBefore: "",
  suffixAfter: "",
  mode: "linear",
  eras: [],
};

export const BUILTIN_CALENDARS = [EARTH, GENERIC];

/** Fill in defaults so partially-specified calendars never break the math. */
export function normalizeCalendar(c: Partial<CalendarPreset> | null | undefined): CalendarPreset {
  const src = c ?? GENERIC;
  const months = (src.months ?? []).filter((m) => m && m.days > 0).map((m) => ({ name: String(m.name ?? ""), days: Math.max(1, Math.round(m.days)) }));
  return {
    id: src.id ?? "custom",
    name: src.name ?? "Custom",
    hoursPerDay: Math.max(1, Math.round(src.hoursPerDay ?? 24)),
    months: months.length ? months : GENERIC.months,
    suffixBefore: src.suffixBefore ?? "",
    suffixAfter: src.suffixAfter ?? "",
    mode: src.mode === "eras" ? "eras" : "linear",
    eras: (src.eras ?? []).map((e, i) => ({ id: e.id ?? `era${i}`, name: e.name ?? `Era ${i + 1}`, suffix: e.suffix ?? "", length: e.length == null ? null : Math.max(1, Math.round(e.length)) })),
  };
}

export class Cal {
  readonly c: CalendarPreset;
  readonly dpy: number;
  readonly hpd: number;
  readonly monthStarts: number[];
  constructor(c: Partial<CalendarPreset> | null | undefined) {
    this.c = normalizeCalendar(c);
    this.hpd = this.c.hoursPerDay;
    this.monthStarts = [];
    let acc = 0;
    for (const m of this.c.months) {
      this.monthStarts.push(acc);
      acc += m.days;
    }
    this.dpy = acc;
  }

  get monthCount() {
    return this.c.months.length;
  }
  monthDays(m: number) {
    return this.c.months[clamp(m, 1, this.monthCount) - 1].days;
  }
  monthName(m: number) {
    return this.c.months[clamp(m, 1, this.monthCount) - 1]?.name || `Month ${m}`;
  }

  /** Absolute days since year 0, day 1. */
  absDays(d: TLDate) {
    const m = clamp(d.month ?? 1, 1, this.monthCount);
    const day = clamp(d.day ?? 1, 1, this.monthDays(m));
    const h = clamp(d.hour ?? 0, 0, this.hpd - 1);
    return d.year * this.dpy + this.monthStarts[m - 1] + (day - 1) + h / this.hpd;
  }
  pos(d: TLDate) {
    return this.absDays(d) / this.dpy;
  }

  /** The date containing `pos`, truncated to `unit`. */
  dateAt(pos: number, unit: Unit): TLDate {
    const totalHours = Math.floor(pos * this.dpy * this.hpd + 1e-6);
    const dayIdx = Math.floor(totalHours / this.hpd);
    const hour = totalHours - dayIdx * this.hpd;
    const year = Math.floor(dayIdx / this.dpy);
    let doy = dayIdx - year * this.dpy;
    let month = 1;
    for (let i = this.monthCount - 1; i >= 0; i--) {
      if (doy >= this.monthStarts[i]) {
        month = i + 1;
        doy -= this.monthStarts[i];
        break;
      }
    }
    const d: TLDate = { year };
    if (unitIndex(unit) >= 1) d.month = month;
    if (unitIndex(unit) >= 2) d.day = doy + 1;
    if (unitIndex(unit) >= 3) d.hour = hour;
    return d;
  }

  /** Nearest unit boundary to `pos`. */
  snap(pos: number, unit: Unit): TLDate {
    const a = this.dateAt(pos, unit);
    const b = this.add(a, unit, 1);
    return Math.abs(this.pos(b) - pos) < Math.abs(pos - this.pos(a)) ? b : a;
  }

  /** Shift a date by n units, keeping its finer fields where possible. */
  add(d: TLDate, unit: Unit, n: number): TLDate {
    if (!n) return d;
    if (unit === "year") return { ...d, year: d.year + n };
    if (unit === "month") {
      const total = d.year * this.monthCount + ((d.month ?? 1) - 1) + n;
      const year = Math.floor(total / this.monthCount);
      const month = total - year * this.monthCount + 1;
      const out: TLDate = { ...d, year, month };
      if (out.day != null) out.day = Math.min(out.day, this.monthDays(month));
      return out;
    }
    const hours = Math.round(this.absDays(d) * this.hpd) + (unit === "day" ? n * this.hpd : n);
    const next = this.dateAt(hours / this.hpd / this.dpy, "hour");
    const keep = unit === "hour" ? "hour" : finer(precisionOf(d), "day");
    return truncate(next, keep);
  }

  // ─── Eras ────────────────────────────────────────────────────────────────
  eraSpans(): Array<{ era: CalendarEra; start: number; end: number | null; index: number }> {
    let start = 0;
    return this.c.eras.map((era, index) => {
      const span = { era, start, end: era.length == null ? null : start + era.length, index };
      start = span.end ?? start;
      return span;
    });
  }
  eraOf(year: number) {
    const spans = this.eraSpans();
    if (this.c.mode !== "eras" || !spans.length) return null;
    if (year < 0) return spans[0];
    for (const s of spans) if (s.end == null || year < s.end) return s;
    return spans[spans.length - 1];
  }

  // ─── Formatting ──────────────────────────────────────────────────────────
  yearLabel(year: number) {
    const era = this.eraOf(year);
    if (era) return `${year - era.start}${era.era.suffix ? ` ${era.era.suffix}` : ""}`;
    if (year < 0) return `${-year}${this.c.suffixBefore ? ` ${this.c.suffixBefore}` : ""}`;
    return `${year}${this.c.suffixAfter ? ` ${this.c.suffixAfter}` : ""}`;
  }
  hourLabel(h: number) {
    return this.hpd === 24 ? `${String(h).padStart(2, "0")}:00` : `h${h}`;
  }
  format(d: TLDate) {
    const parts: string[] = [];
    if (d.day != null) parts.push(String(d.day));
    if (d.month != null) parts.push(this.monthName(d.month));
    parts.push(this.yearLabel(d.year));
    let s = parts.join(" ");
    if (d.hour != null) s += `, ${this.hourLabel(d.hour)}`;
    return s;
  }
  formatRange(a: TLDate, b?: TLDate | null) {
    return b ? `${this.format(a)} – ${this.format(b)}` : this.format(a);
  }
}

export function precisionOf(d: TLDate): Unit {
  if (d.hour != null) return "hour";
  if (d.day != null) return "day";
  if (d.month != null) return "month";
  return "year";
}

export function truncate(d: TLDate, unit: Unit): TLDate {
  const out: TLDate = { year: d.year };
  const i = unitIndex(unit);
  if (i >= 1) out.month = d.month ?? 1;
  if (i >= 2) out.day = d.day ?? 1;
  if (i >= 3) out.hour = d.hour ?? 0;
  return out;
}

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

// ─── Axis ticks ─────────────────────────────────────────────────────────────

export interface Tick {
  pos: number;
  label: string;
}

const NICE = [1, 2, 5];
function niceStep(minUnits: number) {
  let mag = 1;
  for (;;) {
    for (const n of NICE) if (n * mag >= minUnits) return n * mag;
    mag *= 10;
  }
}

/** Unit the axis shows at this zoom level. */
export function axisUnit(cal: Cal, pxPerYear: number): Unit {
  const pxDay = pxPerYear / cal.dpy;
  if (pxDay / cal.hpd >= 26) return "hour";
  if (pxDay >= 20) return "day";
  if (pxPerYear / cal.monthCount >= 34) return "month";
  return "year";
}

/** Minor and major ticks for the visible range [from, to] (in years). */
export function axisTicks(cal: Cal, from: number, to: number, pxPerYear: number): { unit: Unit; minor: Tick[]; major: Tick[]; pxPerUnit: number } {
  const unit = axisUnit(cal, pxPerYear);
  const minor: Tick[] = [];
  const major: Tick[] = [];
  const LIMIT = 3000;

  if (unit === "year") {
    const step = niceStep(70 / pxPerYear);
    const spans = cal.c.mode === "eras" ? cal.eraSpans() : [];
    if (spans.length) {
      // Ticks restart at each era boundary so labels read 0, step, 2·step… inside every era.
      for (const s of spans) {
        const end = s.end ?? Infinity;
        if (end < from || s.start > to) continue;
        major.push({ pos: s.start, label: s.era.name });
        let k = Math.max(0, Math.ceil((from - s.start) / step));
        for (let y = s.start + k * step; y < Math.min(end, to + step) && minor.length < LIMIT; y = s.start + ++k * step) {
          if (y - s.start > 0 || !major.length) minor.push({ pos: y, label: cal.yearLabel(y) });
        }
      }
      // before the first era
      for (let y = Math.floor(from / step) * step; y < Math.min(0, to) && minor.length < LIMIT; y += step) minor.push({ pos: y, label: cal.yearLabel(y) });
    } else {
      for (let y = Math.floor(from / step) * step; y <= to && minor.length < LIMIT; y += step) minor.push({ pos: y, label: cal.yearLabel(y) });
    }
    return { unit, minor, major, pxPerUnit: pxPerYear };
  }

  if (unit === "month") {
    const pxMonth = pxPerYear / cal.monthCount;
    const step = [1, 2, 3, 4, 6, 12].find((s) => s * pxMonth >= 44) ?? 12;
    const short = pxMonth * step < 80;
    for (let y = Math.floor(from); y <= Math.ceil(to) && minor.length < LIMIT; y++) {
      major.push({ pos: y, label: cal.yearLabel(y) });
      for (let m = 1; m <= cal.monthCount; m += step) {
        const name = cal.monthName(m);
        minor.push({ pos: cal.pos({ year: y, month: m }), label: short ? name.slice(0, 3) : name });
      }
    }
    return { unit, minor, major, pxPerUnit: pxMonth };
  }

  const pxDay = pxPerYear / cal.dpy;
  if (unit === "day") {
    const step = [1, 2, 5, 10, 15].find((s) => s * pxDay >= 32) ?? 15;
    const start = cal.dateAt(from, "month");
    let cur: TLDate = { ...start, day: 1 };
    while (cal.pos(cur) <= to && minor.length < LIMIT) {
      const m = cur.month!;
      major.push({ pos: cal.pos(cur), label: `${cal.monthName(m)} ${cal.yearLabel(cur.year)}` });
      for (let d = 1; d <= cal.monthDays(m); d += step) {
        if (step > 1 && d > 1 && cal.monthDays(m) - d < step / 2) continue;
        minor.push({ pos: cal.pos({ year: cur.year, month: m, day: d }), label: String(d) });
      }
      cur = cal.add(cur, "month", 1);
    }
    return { unit, minor, major, pxPerUnit: pxDay };
  }

  const pxHour = pxDay / cal.hpd;
  const step = [1, 2, 3, 4, 6, 12].find((s) => s * pxHour >= 40) ?? Math.max(1, Math.round(cal.hpd / 2));
  let cur = cal.dateAt(from, "day");
  while (cal.pos(cur) <= to && minor.length < LIMIT) {
    major.push({ pos: cal.pos(cur), label: cal.format(cur) });
    for (let h = 0; h < cal.hpd; h += step) minor.push({ pos: cal.pos({ ...cur, hour: h }), label: cal.hourLabel(h) });
    cur = cal.add(cur, "day", 1);
  }
  return { unit, minor, major, pxPerUnit: pxHour };
}

/** Pixels per one unit at this zoom (used for drag snapping). */
export function pxPerUnit(cal: Cal, pxPerYear: number, unit: Unit) {
  if (unit === "year") return pxPerYear;
  if (unit === "month") return pxPerYear / cal.monthCount;
  if (unit === "day") return pxPerYear / cal.dpy;
  return pxPerYear / cal.dpy / cal.hpd;
}

/** Parse loose date strings from card "Date" properties: "312", "-40", "312-4-12", "12 Tidecall 3". */
export function parseLooseDate(cal: Cal, raw: unknown): TLDate | null {
  if (typeof raw === "number" && Number.isFinite(raw)) return { year: Math.round(raw) };
  if (typeof raw !== "string") return null;
  const s = raw.trim();
  const iso = s.match(/^(-?\d+)(?:[-/.](\d{1,2})(?:[-/.](\d{1,2}))?)?$/);
  if (iso) {
    const d: TLDate = { year: Number(iso[1]) };
    if (iso[2]) d.month = clamp(Number(iso[2]), 1, cal.monthCount);
    if (iso[3]) d.day = clamp(Number(iso[3]), 1, cal.monthDays(d.month ?? 1));
    return d;
  }
  const words = s.split(/[\s,]+/);
  const yearTok = [...words].reverse().find((w) => /^-?\d+$/.test(w));
  if (!yearTok) return null;
  const d: TLDate = { year: Number(yearTok) };
  const before = cal.c.suffixBefore.toLowerCase();
  if (before && words.some((w) => w.toLowerCase() === before)) d.year = -Math.abs(d.year);
  const mIdx = cal.c.months.findIndex((m) => words.some((w) => w.toLowerCase() === m.name.toLowerCase()));
  if (mIdx >= 0) {
    d.month = mIdx + 1;
    const dayTok = words.find((w) => /^\d{1,2}$/.test(w) && w !== yearTok);
    if (dayTok) d.day = clamp(Number(dayTok), 1, cal.monthDays(d.month));
  }
  return d;
}
