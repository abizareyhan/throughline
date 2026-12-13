// Which cards a story flow refers to (pure — used by publishing and the publish panel).
import { mentionIdsIn } from "./engine";
import type { ConditionGroup, Effect, StoryGraph, TiptapJSON } from "./types";

export function cardIdsOf(graph: Pick<StoryGraph, "scenes" | "choices" | "variables" | "texts">): Set<string> {
  const ids = new Set<string>();
  const eff = (list: Effect[] | undefined) => {
    for (const e of list ?? []) {
      if ("cardId" in e && e.cardId) ids.add(e.cardId);
      // card-reference values (e.g. a Location's Ruler → another card); non-cards are filtered later
      if (e.type === "setProp" && typeof e.value === "string" && e.value) ids.add(e.value);
    }
  };
  const cond = (g: ConditionGroup | null | undefined) => {
    for (const it of g?.items ?? []) {
      if ("items" in it) cond(it);
      else if ("cardId" in it.ref && it.ref.cardId) ids.add(it.ref.cardId);
    }
  };
  for (const v of Object.values(graph.variables)) {
    if (v.cardId) ids.add(v.cardId);
    if (v.bind?.cardId) ids.add(v.bind.cardId);
  }
  for (const s of Object.values(graph.scenes)) eff(s.onEnter);
  for (const c of Object.values(graph.choices)) {
    eff(c.effects);
    eff(c.check?.failEffects);
    cond(c.conditions);
  }
  const walk = (d: TiptapJSON | undefined) => {
    if (!d) return;
    if (d.type === "storyCondition") cond(d.attrs?.cond as ConditionGroup);
    for (const k of d.content ?? []) walk(k);
  };
  for (const t of Object.values(graph.texts)) {
    mentionIdsIn(t, ids);
    walk(t);
  }
  return ids;
}
