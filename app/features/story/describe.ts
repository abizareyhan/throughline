// Human-readable text for conditions, effects and checks (inspector summaries, playtest HUD, validation).
import type { CardSnap, CheckConfig, Condition, ConditionGroup, Effect, Op, Ref, StoryGraph, Value } from "./types";
import { isGroup } from "./engine";

export interface DescribeCtx {
  graph: Pick<StoryGraph, "scenes" | "choices" | "variables">;
  cards: Record<string, Pick<CardSnap, "title" | "properties">>;
}

export const OP_LABEL: Record<Op, string> = {
  eq: "is",
  ne: "is not",
  gt: ">",
  gte: "≥",
  lt: "<",
  lte: "≤",
  contains: "contains",
  is: "yes",
  not: "no",
};

export const BOOL_REFS = new Set<Ref["kind"]>(["visited", "chose", "item", "revealed", "ending"]);

const q = (s: string) => `“${s}”`;
const fmt = (v: Value | undefined) => (v == null || v === "" ? "empty" : typeof v === "boolean" ? (v ? "true" : "false") : typeof v === "string" ? q(v) : String(v));

export function cardName(d: DescribeCtx, id: string | null | undefined) {
  return (id && d.cards[id]?.title) || "a card";
}
export function propName(d: DescribeCtx, cardId: string, propId: string) {
  return d.cards[cardId]?.properties.find((p) => p.id === propId)?.name ?? "property";
}
export function sceneName(d: DescribeCtx, id: string | null | undefined) {
  return (id && d.graph.scenes[id]?.title) || "(missing scene)";
}
export function varName(d: DescribeCtx, id: string | null | undefined) {
  return (id && d.graph.variables[id]?.name) || "(missing variable)";
}

export function describeRef(d: DescribeCtx, r: Ref): string {
  switch (r.kind) {
    case "var":
      return varName(d, r.varId);
    case "prop":
      return `${cardName(d, r.cardId)} · ${propName(d, r.cardId, r.propId)}`;
    case "visited":
      return `visited ${q(sceneName(d, r.sceneId))}`;
    case "chose": {
      const c = d.graph.choices[r.choiceId];
      return `chose ${q(c?.label || "(missing choice)")}`;
    }
    case "item":
      return `carries ${cardName(d, r.cardId)}`;
    case "revealed":
      return `knows ${cardName(d, r.cardId)}`;
    case "ending":
      return `reached ending ${q(sceneName(d, r.sceneId))} before`;
  }
}

export function describeCondition(d: DescribeCtx, c: Condition): string {
  const left = describeRef(d, c.ref);
  if (BOOL_REFS.has(c.ref.kind) || c.op === "is" || c.op === "not") {
    const negate = c.op === "not" || c.op === "ne" || (c.op === "eq" && c.value === false);
    if (c.ref.kind === "var" || c.ref.kind === "prop") return negate ? `${left} is off` : `${left} is on`;
    return negate ? `not ${left}` : left;
  }
  return `${left} ${OP_LABEL[c.op]} ${fmt(c.value)}`;
}

export function describeGroup(d: DescribeCtx, g: ConditionGroup | null | undefined): string {
  if (!g || !g.items?.length) return "";
  const parts = g.items.map((it) => (isGroup(it) ? `(${describeGroup(d, it)})` : describeCondition(d, it)));
  return parts.join(g.mode === "any" ? " or " : " and ");
}

export function describeEffect(d: DescribeCtx, e: Effect): string {
  switch (e.type) {
    case "set":
      return `${varName(d, e.varId)} = ${fmt(e.value)}`;
    case "add": {
      const n = Number(e.amount) || 0;
      return `${varName(d, e.varId)} ${n >= 0 ? "+" : "−"}${Math.abs(n)}`;
    }
    case "setProp":
      return `${cardName(d, e.cardId)} · ${propName(d, e.cardId, e.propId)} → ${fmt(e.value)}`;
    case "reveal":
      return `Unlock ${cardName(d, e.cardId)} in the codex`;
    case "give":
      return `Gain ${cardName(d, e.cardId)}`;
    case "take":
      return `Lose ${cardName(d, e.cardId)}`;
  }
}

export const FORMULA_LABEL: Record<CheckConfig["formula"], string> = {
  d20: "d20 + stat ≥ DC",
  "2d6": "2d6 + stat ≥ DC",
  chance: "50% ± 10% per point vs. difficulty",
  threshold: "stat ≥ target (no dice)",
};

export function describeCheck(d: DescribeCtx, c: CheckConfig): string {
  const stat = varName(d, c.varId);
  if (c.formula === "threshold") return `${stat} ≥ ${c.dc}`;
  if (c.formula === "chance") return `${stat} vs. ${c.dc}`;
  return `${c.formula} + ${stat} vs. DC ${c.dc}`;
}

export const pct = (x: number) => `${Math.round(x * 100)}%`;
