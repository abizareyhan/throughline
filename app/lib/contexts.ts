// Property contexts ("Public", "Private", "With family"…): pure, isomorphic helpers. A second axis for card
// property values next to periods (app/lib/epochs.ts). The world keeps a registry (`contexts` table) so the same
// context on two cards is the same id; each card lists the ones it uses (`meta.contexts`, ordered ids); a
// property's values per context are `PropertyEntry.contexts` — each its own baseline + timeline.
//
// Resolution in a context, at a position: that context's override in effect → else its own baseline → else the
// default timeline at that position. A context keeps its value forward until changed or ended (`untilEpochId`),
// the same inheritance rule as the default timeline.
import { activeOverride, latestOverride, latestValue, valueAt, type EpochIndex } from "./epochs";
import type { ContextValue, PropertyEntry, PropertyValue, TemporalValue } from "./types";

export interface PropContext {
  id: string;
  name: string;
  color: string;
  sort: number;
}

export const CONTEXT_COLORS = ["#94a3b8", "#60a5fa", "#f472b6", "#34d399", "#fbbf24", "#a78bfa", "#f87171", "#22d3ee"];

type Prop = Pick<PropertyEntry, "value" | "temporal" | "contexts">;

export const contextOf = (p: Pick<PropertyEntry, "contexts">, contextId: string | null | undefined): ContextValue | null =>
  (contextId && p.contexts?.find((c) => c.contextId === contextId)) || null;

/** Whether a context entry holds anything (a baseline or at least one override). */
export const hasContextValues = (c: ContextValue | null | undefined) => !!c && (c.value !== undefined || !!c.temporal?.length);

/** A property's value in a context at a position (null pos = no date: the baseline). Null context = default. */
export function valueIn(p: Prop, contextId: string | null | undefined, pos: number | null | undefined, idx: EpochIndex): PropertyValue {
  const c = contextOf(p, contextId);
  if (!c) return valueAt(p, pos, idx);
  const o = activeOverride(c.temporal, pos, idx);
  if (o) return o.value;
  return c.value !== undefined ? c.value : valueAt(p, pos, idx);
}

/** The latest value in a context (its latest override, else its baseline, else the default's latest value). */
export function latestValueIn(p: Prop, contextId: string | null | undefined, idx: EpochIndex): PropertyValue {
  const c = contextOf(p, contextId);
  if (!c) return latestValue(p, idx);
  const o = latestOverride(c, idx);
  if (o) return o.value;
  return c.value !== undefined ? c.value : latestValue(p, idx);
}

/** The context's baseline as shown before any period: its own, else the default baseline. */
export const baselineIn = (p: Prop, contextId: string | null | undefined): PropertyValue => {
  const c = contextOf(p, contextId);
  return c && c.value !== undefined ? c.value : p.value;
};

/** A property with one context's entry replaced (`null`, or an empty entry, removes it; the key goes when none are left). */
export function withContext<P extends Prop>(p: P, contextId: string, entry: ContextValue | null): P {
  const rest = (p.contexts ?? []).filter((c) => c.contextId !== contextId);
  const clean = entry && cleanEntry(entry);
  const next = clean ? [...rest, clean] : rest;
  const { contexts: _old, ...base } = p;
  return (next.length ? { ...base, contexts: next } : base) as P;
}

function cleanEntry(c: ContextValue): ContextValue | null {
  const out: ContextValue = { contextId: c.contextId };
  if (c.value !== undefined) out.value = c.value;
  if (c.temporal?.length) out.temporal = c.temporal;
  return hasContextValues(out) ? out : null;
}

/** Drop a context from a property (no-op when it has none). */
export const withoutContext = <P extends Prop>(p: P, contextId: string): P => (contextOf(p, contextId) ? withContext(p, contextId, null) : p);

/** Every value a property holds, in any context and period (for conversions that must touch them all). */
export function mapAllValues<P extends Prop>(p: P, fn: (v: PropertyValue) => PropertyValue): P {
  const t = (list?: TemporalValue[]) => list?.map((o) => ({ ...o, value: fn(o.value) }));
  return {
    ...p,
    value: fn(p.value),
    ...(p.temporal ? { temporal: t(p.temporal) } : {}),
    ...(p.contexts ? { contexts: p.contexts.map((c) => ({ ...c, ...(c.value !== undefined ? { value: fn(c.value) } : {}), ...(c.temporal ? { temporal: t(c.temporal) } : {}) })) } : {}),
  };
}

/** How many properties have values in a context. */
export const countInContext = (props: Prop[], contextId: string) => props.filter((p) => hasContextValues(contextOf(p, contextId))).length;

/** Context ids a card lists (its `meta.contexts`), tolerant of junk. */
export const cardContextIds = (meta: unknown): string[] => {
  const v = (meta as { contexts?: unknown } | null | undefined)?.contexts;
  return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
};
