// Temporal periods ("epochs"): pure, isomorphic helpers shared by the server (links, graph API, MCP) and the
// client (World settings → Periods, tree editor, world graph time slider, card properties).
//
// Time is one number, a fractional year ("position"): 2014 → 2014.0, July 2014 → 2014.5. Every month counts
// 31 days, so positions are monotonic rather than calendar-exact — ordering is all they are used for.
// A period spans [start, end): an explicit end date is inclusive at its own precision (end 2015 → up to
// 2016.0); without one the period lasts until the next one starts (the last one is ongoing).
// Something tied to periods holds from the start of `since` (null = from the beginning) through the end of
// `until` (null = for ever). Unknown period ids (deleted periods) count as null.
import type { PropertyEntry, PropertyValue, TemporalGranularity, TemporalValue } from "./types";

export interface Epoch {
  id: string;
  name: string;
  startYear: number | null;
  startMonth: number | null;
  startDay: number | null;
  endYear: number | null;
  endMonth: number | null;
  endDay: number | null;
  color: string;
  sort: number;
}

export interface EpochDate {
  year: number;
  month?: number | null;
  day?: number | null;
}

export const EPOCH_COLORS = ["#a78bfa", "#60a5fa", "#34d399", "#fbbf24", "#f87171", "#f472b6", "#22d3ee", "#a3e635"];

const DAYS = 31;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const cmp = (a: number, b: number) => (a === b ? 0 : a < b ? -1 : 1);

/** Position of the start of a date (2014-07 → 2014.5). */
export function datePos(d: EpochDate): number {
  const m = d.month ? clamp(d.month, 1, 12) : 1;
  const day = d.month && d.day ? clamp(d.day, 1, DAYS) : 1;
  return d.year + (m - 1) / 12 + (day - 1) / (12 * DAYS);
}

/** Exclusive end of a date at its own precision (2014 → 2015.0, 2014-07 → 2014-08, 2014-07-15 → the 16th). */
export function dateEndPos(d: EpochDate): number {
  if (!d.month) return d.year + 1;
  if (!d.day) return datePos(d) + 1 / 12;
  return datePos(d) + 1 / (12 * DAYS);
}

/** One step of the world's granularity, in years. */
export const unitOf = (g: TemporalGranularity) => (g === "year" ? 1 : g === "month" ? 1 / 12 : 1 / (12 * DAYS));

/** The date a position falls in, at a granularity. */
export function posToDate(pos: number, g: TemporalGranularity): EpochDate {
  const year = Math.floor(pos + 1e-9);
  if (g === "year") return { year };
  const months = (pos - year) * 12;
  const month = clamp(Math.floor(months + 1e-9) + 1, 1, 12);
  if (g === "month") return { year, month };
  return { year, month, day: clamp(Math.floor((months - (month - 1)) * DAYS + 1e-9) + 1, 1, DAYS) };
}

export const epochStart = (e: Epoch): EpochDate | null => (e.startYear == null ? null : { year: e.startYear, month: e.startMonth, day: e.startDay });
export const epochEnd = (e: Epoch): EpochDate | null => (e.endYear == null ? null : { year: e.endYear, month: e.endMonth, day: e.endDay });
const startPosOf = (e: Epoch) => (e.startYear == null ? -Infinity : datePos(epochStart(e)!));

/** Periods in time order (start date, then manual order, then name). */
export function chronological<E extends Epoch>(epochs: E[]): E[] {
  return [...epochs].sort((a, b) => cmp(startPosOf(a), startPosOf(b)) || a.sort - b.sort || a.name.localeCompare(b.name));
}

export interface EpochSpan {
  start: number;
  end: number;
}

export interface EpochIndex {
  /** Chronological. */
  list: Epoch[];
  spans: Map<string, EpochSpan>;
  byId: Map<string, Epoch>;
}

export function epochIndex(epochs: Epoch[]): EpochIndex {
  const list = chronological(epochs);
  const spans = new Map<string, EpochSpan>();
  list.forEach((e, i) => {
    const start = startPosOf(e);
    let end = Infinity;
    if (e.endYear != null) end = dateEndPos(epochEnd(e)!);
    else
      for (let j = i + 1; j < list.length; j++) {
        const s = startPosOf(list[j]);
        if (s > start) {
          end = s;
          break;
        }
      }
    spans.set(e.id, { start, end: Math.max(end, start) });
  });
  return { list, spans, byId: new Map(list.map((e) => [e.id, e])) };
}

export interface TimeRange {
  from: number;
  to: number;
}

/** When something tied to `since`/`until` holds. Supports epoch IDs and date tokens like `@2014-08-15` or raw date strings. */
export function rangeOf(sinceId: string | null | undefined, untilId: string | null | undefined, idx: EpochIndex): TimeRange {
  let from = -Infinity;
  if (sinceId) {
    if (sinceId.startsWith("@")) {
      const d = parseAtParam(sinceId.slice(1));
      if (d) from = datePos(d);
    } else {
      const s = idx.spans.get(sinceId);
      if (s) {
        from = s.start;
      } else {
        const d = parseAtParam(sinceId);
        if (d) from = datePos(d);
      }
    }
  }
  let to = Infinity;
  if (untilId) {
    if (untilId.startsWith("@")) {
      const d = parseAtParam(untilId.slice(1));
      if (d) to = dateEndPos(d);
    } else {
      const u = idx.spans.get(untilId);
      if (u) {
        to = u.end;
      } else {
        const d = parseAtParam(untilId);
        if (d) to = dateEndPos(d);
      }
    }
  }
  return { from, to };
}

export const isTimeless = (r: TimeRange) => r.from === -Infinity && r.to === Infinity;
export const activeAt = (r: TimeRange, pos: number) => r.from <= pos && pos < r.to;
export const overlaps = (r: TimeRange, span: EpochSpan) => r.from < span.end && span.start < r.to;

/** Find which epoch contains a given fractional year position. */
export function findEpochForPos(pos: number, epochs: Epoch[]): Epoch | null {
  if (!epochs || !epochs.length) return null;
  const idx = epochIndex(epochs);
  const matches: Epoch[] = [];
  for (const e of idx.list) {
    const span = idx.spans.get(e.id);
    if (span && span.start <= pos && pos < span.end) {
      matches.push(e);
    }
  }
  if (!matches.length) return null;
  // If multiple epochs match (e.g. sub-period "Perkenalan" inside "Tahun Pertama"),
  // prioritize the one with explicit end date (more specific) or higher sort
  matches.sort((a, b) => {
    const aFinite = a.endYear != null ? 1 : 0;
    const bFinite = b.endYear != null ? 1 : 0;
    if (aFinite !== bFinite) return bFinite - aFinite;
    return b.sort - a.sort;
  });
  return matches[0];
}

/** Find which epoch contains a given EpochDate or TLDate. */
export function findEpochForDate(date: { year: number; month?: number | null; day?: number | null } | null | undefined, epochs: Epoch[]): Epoch | null {
  if (!date || typeof date.year !== "number") return null;
  return findEpochForPos(datePos({ year: date.year, month: date.month, day: date.day }), epochs);
}

/** The first and last finite moments of the world's periods (null without dated periods). */
export function timeBounds(idx: EpochIndex, extraPoints?: number[]): { min: number; max: number } | null {
  const pts: number[] = [];
  for (const s of idx.spans.values()) for (const v of [s.start, s.end]) if (Number.isFinite(v)) pts.push(v);
  if (extraPoints) for (const v of extraPoints) if (Number.isFinite(v)) pts.push(v);
  if (!pts.length) return null;
  const min = Math.min(...pts);
  // an ongoing last period still needs some room on a slider
  const max = Math.max(...pts);
  return { min, max: max > min ? max : min + 1 };
}

/** Format a temporal reference (epoch ID or `@YYYY-MM-DD` token) into a human label. */
export function formatTemporalRef(spec: string | null | undefined, idx?: EpochIndex | null, locale = "en"): string | null {
  if (!spec) return null;
  if (spec.startsWith("@")) {
    const d = parseAtParam(spec.slice(1));
    return d ? formatEpochDate(d, locale) : null;
  }
  if (idx && idx.byId.has(spec)) return idx.byId.get(spec)!.name;
  const rawDate = parseAtParam(spec);
  if (rawDate) return formatEpochDate(rawDate, locale);
  return spec;
}

/** Serialize an EpochDate into a date token `@YYYY-MM-DD`. */
export function dateToToken(d: EpochDate): string {
  const y = d.year;
  if (!d.month) return `@${y}`;
  const m = String(d.month).padStart(2, "0");
  if (!d.day) return `@${y}-${m}`;
  const day = String(d.day).padStart(2, "0");
  return `@${y}-${m}-${day}`;
}

/** Whether an ID refers to a valid preset epoch or a valid date token/string. */
export function isKnownEpochOrDate(id: string | null | undefined, idx: EpochIndex): boolean {
  if (!id) return false;
  if (id.startsWith("@")) return true;
  if (idx.spans.has(id)) return true;
  return !!parseAtParam(id);
}

/** Periods a position falls in. */
export const epochsAt = (idx: EpochIndex, pos: number) =>
  idx.list.filter((e) => {
    const s = idx.spans.get(e.id)!;
    return s.start <= pos && pos < s.end;
  });

// ─── Property values ────────────────────────────────────────────────────────

/** The latest-starting override in effect at a position, if any. */
export function activeOverride(temporal: TemporalValue[] | null | undefined, pos: number | null | undefined, idx: EpochIndex): TemporalValue | null {
  if (pos == null || !temporal?.length) return null;
  let best: TimeRange | null = null;
  let hit: TemporalValue | null = null;
  for (const o of temporal) {
    if (!isKnownEpochOrDate(o.sinceEpochId, idx)) continue;
    const r = rangeOf(o.sinceEpochId, o.untilEpochId, idx);
    if (activeAt(r, pos) && (!best || r.from >= best.from)) {
      best = r;
      hit = o;
    }
  }
  return hit;
}

/** A property's value at a position: the latest-starting override in effect, else the default value. */
export function valueAt(p: Pick<PropertyEntry, "value" | "temporal">, pos: number | null | undefined, idx: EpochIndex): PropertyValue {
  const o = activeOverride(p.temporal, pos, idx);
  return o ? o.value : p.value;
}

/** Find the latest active/ongoing override for a property, or the one with the latest start. */
export function latestOverride(p: Pick<PropertyEntry, "temporal">, idx: EpochIndex): TemporalValue | null {
  const overrides = (p.temporal ?? []).filter((o) => isKnownEpochOrDate(o.sinceEpochId, idx));
  if (!overrides.length) return null;
  const withRanges = overrides
    .map((o) => ({
      o,
      range: rangeOf(o.sinceEpochId, o.untilEpochId, idx),
    }))
    .sort((a, b) => b.range.from - a.range.from);

  // If there is an ongoing override (untilEpochId is unset/null), pick the one that started latest
  const ongoing = withRanges.find((x) => x.range.to === Infinity);
  if (ongoing) return ongoing.o;

  return withRanges[0].o;
}

/** The latest value of a property according to its temporal overrides, or its baseline value. */
export function latestValue(p: Pick<PropertyEntry, "value" | "temporal">, idx: EpochIndex): PropertyValue {
  const latest = latestOverride(p, idx);
  return latest ? latest.value : p.value;
}

/** The override that starts in exactly this period, if any. */
export const overrideFor = (p: Pick<PropertyEntry, "temporal">, epochId: string) => p.temporal?.find((o) => o.sinceEpochId === epochId);

/** Card ids a card/cards value refers to. */
export const refIds = (v: PropertyValue): string[] => (Array.isArray(v) ? v.map(String) : v ? [String(v)] : []);

/**
 * When each card a card/cards property refers to is referenced, as since/until period ids — sampled at
 * the start of every period and custom date override, consecutive runs merged. Without overrides
 * every target is timeless. A target referenced only before the first period is dropped (not expressible).
 */
export function referenceRuns(p: Pick<PropertyEntry, "value" | "temporal">, idx: EpochIndex) {
  const out: Array<{ targetId: string; sinceEpochId: string | null; untilEpochId: string | null }> = [];
  const overrides = (p.temporal ?? []).filter((o) => isKnownEpochOrDate(o.sinceEpochId, idx));
  if (!overrides.length) {
    for (const targetId of refIds(p.value)) out.push({ targetId, sinceEpochId: null, untilEpochId: null });
    return out;
  }

  // Collect sample points across preset epochs and custom date overrides
  const milestones: Array<{ id: string; pos: number }> = [];
  for (const e of idx.list) {
    const s = idx.spans.get(e.id);
    if (s && Number.isFinite(s.start)) milestones.push({ id: e.id, pos: s.start });
  }
  for (const o of overrides) {
    if (o.sinceEpochId && !idx.spans.has(o.sinceEpochId)) {
      const r = rangeOf(o.sinceEpochId, null, idx);
      if (Number.isFinite(r.from)) milestones.push({ id: o.sinceEpochId, pos: r.from });
    }
  }
  milestones.sort((a, b) => a.pos - b.pos);
  const samplePoints: Array<{ id: string; pos: number }> = [];
  for (const m of milestones) {
    if (!samplePoints.length || samplePoints[samplePoints.length - 1].pos !== m.pos) {
      samplePoints.push(m);
    }
  }

  if (!samplePoints.length) {
    for (const targetId of refIds(p.value)) out.push({ targetId, sinceEpochId: null, untilEpochId: null });
    return out;
  }

  const before = new Set(refIds(p.value));
  const at = samplePoints.map((m) => new Set(refIds(valueAt(p, m.pos, idx))));
  const targets = new Set(at.flatMap((s) => [...s]));
  for (const targetId of targets) {
    for (let i = 0; i < at.length; i++) {
      if (!at[i].has(targetId)) continue;
      let j = i;
      while (j + 1 < at.length && at[j + 1].has(targetId)) j++;
      out.push({
        targetId,
        sinceEpochId: i === 0 && before.has(targetId) ? null : samplePoints[i].id,
        untilEpochId: j === at.length - 1 ? null : samplePoints[j].id,
      });
      i = j;
    }
  }
  return out;
}

// ─── Graph links ────────────────────────────────────────────────────────────

type TemporalLink = { source: string; target: string; kind: string; label: string; sinceEpochId?: string | null; untilEpochId?: string | null };

/**
 * Links in effect at some point of `span` (a moment: `{ start: pos, end: pos }`, or a whole date like
 * `?at=2014`); among identical links (same ends, kind and label) the one that started latest wins.
 */
export function linksDuring<T extends TemporalLink>(links: T[], span: EpochSpan, idx: EpochIndex): T[] {
  const best = new Map<string, { link: T; from: number }>();
  const end = span.end > span.start ? span.end : span.start + 1e-9;
  for (const l of links) {
    const r = rangeOf(l.sinceEpochId, l.untilEpochId, idx);
    if (!overlaps(r, { start: span.start, end })) continue;
    const k = `${l.source}|${l.target}|${l.kind}|${l.label}`;
    const cur = best.get(k);
    if (!cur || r.from > cur.from) best.set(k, { link: l, from: r.from });
  }
  return [...best.values()].map((b) => b.link);
}

/** `?at=2014`, `2014-7` or `2014-7-15` (years may be negative). */
export function parseAtParam(s: string | null | undefined): EpochDate | null {
  const m = /^\s*(-?\d{1,7})(?:-(\d{1,2}))?(?:-(\d{1,2}))?\s*$/.exec(s ?? "");
  if (!m) return null;
  const parts = cleanDateParts(m[1], m[2], m[3]);
  return parts.year == null ? null : { year: parts.year, month: parts.month, day: parts.day };
}

// ─── Input + formatting ─────────────────────────────────────────────────────

const int = (v: unknown, lo: number, hi: number) => {
  if (v == null || (typeof v === "string" && !v.trim())) return null;
  const n = Number(v);
  return Number.isFinite(n) ? clamp(Math.round(n), lo, hi) : null;
};

/** Sanitise date parts from user input: a month needs a year, a day needs a month. */
export function cleanDateParts(year: unknown, month: unknown, day: unknown) {
  const y = int(year, -9_999_999, 9_999_999);
  const m = y == null ? null : int(month, 1, 12);
  const d = m == null ? null : int(day, 1, DAYS);
  return { year: y, month: m, day: d };
}

/** Drop date parts finer than the world's granularity. */
export function atGranularity(d: EpochDate, g: TemporalGranularity): EpochDate {
  if (g === "year") return { year: d.year };
  if (g === "month") return { year: d.year, month: d.month ?? null };
  return d;
}

export function monthName(month: number, locale = "en", style: "short" | "long" = "short") {
  try {
    return new Intl.DateTimeFormat(locale, { month: style, timeZone: "UTC" }).format(new Date(Date.UTC(2000, month - 1, 1)));
  } catch {
    return String(month);
  }
}

/** "2014", "Jul 2014", "Jul 15, 2014" (locale order). */
export function formatEpochDate(d: EpochDate, locale = "en"): string {
  if (!d.month) return String(d.year);
  if (d.year >= 1) {
    try {
      const dt = new Date(Date.UTC(2000, d.month - 1, d.day ?? 1));
      dt.setUTCFullYear(d.year);
      return new Intl.DateTimeFormat(locale, { timeZone: "UTC", year: "numeric", month: "short", ...(d.day ? { day: "numeric" } : {}) }).format(dt);
    } catch {
      /* fall through */
    }
  }
  return `${d.day ? `${d.day} ` : ""}${monthName(d.month, locale)} ${d.year}`;
}

/** "2014 – 2015", "2014 –" (open-ended), "… – 2015" (no start). */
export function epochRangeText(e: Epoch, locale = "en") {
  const s = epochStart(e);
  const en = epochEnd(e);
  const a = s ? formatEpochDate(s, locale) : "…";
  if (!en) return `${a} –`;
  const b = formatEpochDate(en, locale);
  return a === b ? a : `${a} – ${b}`;
}

export interface ResolvedEdgeState {
  label: string;
  relationshipTypeId: string | null;
  lineStyle: "solid" | "dashed" | "dotted";
  active: boolean;
  range: TimeRange;
  hasHistory: boolean;
  sinceEpochId?: string | null;
  untilEpochId?: string | null;
}

/**
 * Evaluates the effective state of a relation tree edge at a given epoch or "All Periods".
 * Supports edges with evolutionary `temporal` phases so 1 physical edge replaces its state over time.
 */
export function edgeStateAt(
  edge: {
    label: string;
    relationshipTypeId?: string | null;
    lineStyle?: "solid" | "dashed" | "dotted";
    sinceEpochId?: string | null;
    untilEpochId?: string | null;
    temporal?: Array<{
      id?: string;
      sinceEpochId: string;
      untilEpochId?: string | null;
      label: string;
      relationshipTypeId?: string | null;
      lineStyle?: "solid" | "dashed" | "dotted";
    }> | null;
  },
  posOrEpochId: number | string | null | undefined,
  idx: EpochIndex,
): ResolvedEdgeState {
  const lineStyle = edge.lineStyle ?? "solid";
  const temporal = edge.temporal;

  if (!temporal || !temporal.length) {
    const range = rangeOf(edge.sinceEpochId, edge.untilEpochId, idx);
    let active = true;
    if (typeof posOrEpochId === "number") {
      active = activeAt(range, posOrEpochId);
    } else if (typeof posOrEpochId === "string") {
      const span = idx.spans.get(posOrEpochId);
      active = span ? overlaps(range, span) : true;
    }
    return {
      label: edge.label,
      relationshipTypeId: edge.relationshipTypeId ?? null,
      lineStyle,
      active,
      range,
      hasHistory: false,
      sinceEpochId: edge.sinceEpochId,
      untilEpochId: edge.untilEpochId,
    };
  }

  // Multi-phase edge: position in fractional years (e.g. from TimeSlider)
  if (typeof posOrEpochId === "number") {
    let bestPhase: (typeof temporal)[number] | null = null;
    let bestRange: TimeRange | null = null;
    for (const phase of temporal) {
      const r = rangeOf(phase.sinceEpochId, phase.untilEpochId, idx);
      if (activeAt(r, posOrEpochId) && (!bestRange || r.from >= bestRange.from)) {
        bestRange = r;
        bestPhase = phase;
      }
    }
    if (bestPhase && bestRange) {
      return {
        label: bestPhase.label,
        relationshipTypeId: bestPhase.relationshipTypeId ?? null,
        lineStyle: bestPhase.lineStyle ?? lineStyle,
        active: true,
        range: bestRange,
        hasHistory: true,
        sinceEpochId: bestPhase.sinceEpochId,
        untilEpochId: bestPhase.untilEpochId,
      };
    }
    // Not active at this moment in time
    const last = temporal[temporal.length - 1];
    return {
      label: last.label || edge.label,
      relationshipTypeId: last.relationshipTypeId ?? edge.relationshipTypeId ?? null,
      lineStyle: last.lineStyle ?? lineStyle,
      active: false,
      range: rangeOf(last.sinceEpochId, last.untilEpochId, idx),
      hasHistory: true,
      sinceEpochId: last.sinceEpochId,
      untilEpochId: last.untilEpochId,
    };
  }

  // Multi-phase edge: filtered by period epoch ID
  if (typeof posOrEpochId === "string") {
    const span = idx.spans.get(posOrEpochId);
    if (span) {
      let bestPhase: (typeof temporal)[number] | null = null;
      let bestRange: TimeRange | null = null;
      for (const phase of temporal) {
        const r = rangeOf(phase.sinceEpochId, phase.untilEpochId, idx);
        if (overlaps(r, span) && (!bestRange || r.from >= bestRange.from)) {
          bestRange = r;
          bestPhase = phase;
        }
      }
      if (bestPhase && bestRange) {
        return {
          label: bestPhase.label,
          relationshipTypeId: bestPhase.relationshipTypeId ?? null,
          lineStyle: bestPhase.lineStyle ?? lineStyle,
          active: true,
          range: bestRange,
          hasHistory: true,
          sinceEpochId: bestPhase.sinceEpochId,
          untilEpochId: bestPhase.untilEpochId,
        };
      }
      const last = temporal[temporal.length - 1];
      return {
        label: last.label || edge.label,
        relationshipTypeId: last.relationshipTypeId ?? edge.relationshipTypeId ?? null,
        lineStyle: last.lineStyle ?? lineStyle,
        active: false,
        range: rangeOf(last.sinceEpochId, last.untilEpochId, idx),
        hasHistory: true,
        sinceEpochId: last.sinceEpochId,
        untilEpochId: last.untilEpochId,
      };
    }
  }

  // In "All Periods" (overview): return the latest phase
  const latest = temporal[temporal.length - 1];
  return {
    label: latest.label || edge.label,
    relationshipTypeId: latest.relationshipTypeId ?? edge.relationshipTypeId ?? null,
    lineStyle: latest.lineStyle ?? lineStyle,
    active: true,
    range: rangeOf(latest.sinceEpochId, latest.untilEpochId, idx),
    hasHistory: true,
    sinceEpochId: latest.sinceEpochId,
    untilEpochId: latest.untilEpochId,
  };
}

