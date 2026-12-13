// Static checks for a story flow (authoring "Issues" panel and the publish panel).
import { describeCondition, type DescribeCtx } from "./describe";
import { TOKEN_RE, isGroup, makeContext, norm, sceneChoices, startSceneOf } from "./engine";
import type { CardSnap, Condition, ConditionGroup, Effect, StoryGraph, TiptapJSON } from "./types";

export type IssueLevel = "error" | "warning" | "info";

export interface Issue {
  id: string;
  level: IssueLevel;
  message: string;
  sceneId?: string;
  choiceId?: string;
  varId?: string;
}

function textsOf(doc: TiptapJSON | null | undefined, out: string[] = []) {
  if (!doc) return out;
  if (doc.type === "text" && doc.text) out.push(doc.text);
  for (const c of doc.content ?? []) textsOf(c, out);
  return out;
}

function conditionsOfDoc(doc: TiptapJSON | null | undefined, out: ConditionGroup[] = []) {
  if (!doc) return out;
  if (doc.type === "storyCondition" && doc.attrs?.cond) out.push(doc.attrs.cond as ConditionGroup);
  for (const c of doc.content ?? []) conditionsOfDoc(c, out);
  return out;
}

function leaves(g: ConditionGroup | null | undefined, out: Condition[] = []) {
  for (const it of g?.items ?? []) if (isGroup(it)) leaves(it, out);
  else out.push(it);
  return out;
}

export function validateFlow(graph: StoryGraph, cards: Record<string, CardSnap> = {}): Issue[] {
  const issues: Issue[] = [];
  const add = (i: Omit<Issue, "id">) => issues.push({ ...i, id: `${issues.length}` });
  const ctx = makeContext(graph, cards);
  const d: DescribeCtx = { graph, cards };
  const scenes = Object.values(graph.scenes);
  const sceneTitle = (id: string) => graph.scenes[id]?.title || "Untitled scene";

  if (!scenes.length) {
    add({ level: "info", message: "No scenes yet — double-click the map to write the first one." });
    return issues;
  }

  const start = startSceneOf(graph);
  if (!graph.settings?.startSceneId || !graph.scenes[graph.settings.startSceneId]) {
    add({ level: "warning", message: `No start scene set — readers will begin at “${start ? sceneTitle(start) : "?"}”.`, sceneId: start ?? undefined });
  }

  // Reachability (every kind of exit counts, including both check outcomes).
  const reached = new Set<string>();
  const queue = start ? [start] : [];
  while (queue.length) {
    const id = queue.shift()!;
    if (reached.has(id)) continue;
    reached.add(id);
    for (const c of sceneChoices(ctx, id)) {
      for (const t of [c.target, c.kind === "check" ? c.check?.failTarget : null]) if (t && graph.scenes[t] && !reached.has(t)) queue.push(t);
    }
  }
  for (const s of scenes) if (!reached.has(s.id)) add({ level: "warning", message: `“${s.title || "Untitled scene"}” can't be reached from the start.`, sceneId: s.id });

  const usedVar = (varId: string | null | undefined, where: Omit<Issue, "id" | "level" | "message">, what: string) => {
    if (!varId) return;
    if (!graph.variables[varId]) add({ level: "error", message: `${what} uses a variable that was deleted.`, ...where });
  };
  const effects = (list: Effect[] | undefined, where: Omit<Issue, "id" | "level" | "message">, what: string) => {
    for (const e of list ?? []) {
      if (e.type === "set" || e.type === "add") usedVar(e.varId, where, what);
      if ((e.type === "setProp" || e.type === "reveal" || e.type === "give" || e.type === "take") && !e.cardId)
        add({ level: "warning", message: `${what} has an effect without a card.`, ...where });
      if (e.type === "setProp" && e.cardId && cards[e.cardId] && !cards[e.cardId].properties.some((p) => p.id === e.propId))
        add({ level: "warning", message: `${what} changes a card property that no longer exists.`, ...where });
    }
  };
  const conditions = (g: ConditionGroup | null | undefined, where: Omit<Issue, "id" | "level" | "message">, what: string) => {
    for (const c of leaves(g)) {
      if (c.ref.kind === "var") {
        const v = graph.variables[c.ref.varId];
        if (!v) {
          add({ level: "error", message: `${what}: a condition uses a variable that was deleted.`, ...where });
          continue;
        }
        const n = Number(c.value);
        if (v.kind === "number" && Number.isFinite(n)) {
          const never =
            (typeof v.max === "number" && ((c.op === "gt" && n >= v.max) || (c.op === "gte" && n > v.max) || (c.op === "eq" && n > v.max))) ||
            (typeof v.min === "number" && ((c.op === "lt" && n <= v.min) || (c.op === "lte" && n < v.min) || (c.op === "eq" && n < v.min)));
          if (never) add({ level: "warning", message: `${what}: “${describeCondition(d, c)}” can never be true (range ${v.min ?? "−∞"}–${v.max ?? "∞"}).`, ...where });
        }
        if (v.kind === "enum" && (c.op === "eq" || c.op === "ne") && c.value != null && !(v.options ?? []).some((o) => norm(o) === norm(String(c.value))))
          add({ level: "warning", message: `${what}: “${String(c.value)}” is not an option of ${v.name}.`, ...where });
      }
      if ((c.ref.kind === "visited" || c.ref.kind === "ending") && !graph.scenes[c.ref.sceneId]) add({ level: "error", message: `${what}: a condition points at a deleted scene.`, ...where });
      if (c.ref.kind === "visited" && graph.scenes[c.ref.sceneId] && !reached.has(c.ref.sceneId) && (c.op === "is" || c.op === "eq"))
        add({ level: "warning", message: `${what}: “${describeCondition(d, c)}” can never be true — that scene is unreachable.`, ...where });
      if (c.ref.kind === "chose" && !graph.choices[c.ref.choiceId]) add({ level: "error", message: `${what}: a condition points at a deleted choice.`, ...where });
    }
  };

  for (const s of scenes) {
    const where = { sceneId: s.id };
    const name = `“${s.title || "Untitled scene"}”`;
    const own = sceneChoices(ctx, s.id);
    const isEnding = !!s.ending && s.ending.kind !== "continue";
    if (!own.length && !isEnding) add({ level: "warning", message: `${name} is a dead end — add a choice or mark it as an ending.`, ...where });
    if (isEnding && own.length) add({ level: "info", message: `${name} is an ending, so its ${own.length} choice${own.length === 1 ? " is" : "s are"} never shown.`, ...where });
    if (own.length && own.every((c) => c.kind === "auto" && (c.conditions?.items?.length ?? 0) > 0) && !isEnding)
      add({ level: "warning", message: `${name} only has conditional redirects — readers get stuck when none of them apply.`, ...where });
    const text = graph.texts[s.id];
    if (!textsOf(text).join("").trim()) add({ level: "info", message: `${name} has no text yet.`, ...where });
    effects(s.onEnter, where, name);
    for (const g of conditionsOfDoc(text)) conditions(g, where, `${name} (conditional text)`);
    if (s.timer && s.timer.seconds > 0 && (!s.timer.choiceId || !graph.choices[s.timer.choiceId])) add({ level: "warning", message: `${name} has a timer without a default choice.`, ...where });
    // Interpolation tokens
    const tokens = [...textsOf(text).join("\n").matchAll(TOKEN_RE)].map((m) => m[1]);
    for (const tok of new Set(tokens)) if (!tokenKnown(ctx, tok)) add({ level: "warning", message: `${name} mentions {{${tok}}}, which isn't a variable or card property.`, ...where });
  }

  for (const c of Object.values(graph.choices)) {
    if (!graph.scenes[c.sceneId]) continue;
    const where = { sceneId: c.sceneId, choiceId: c.id };
    const name = `Choice “${c.label || "Untitled"}” in “${sceneTitle(c.sceneId)}”`;
    if (!c.target) add({ level: "error", message: `${name} doesn't lead anywhere.`, ...where });
    else if (!graph.scenes[c.target]) add({ level: "error", message: `${name} points at a deleted scene.`, ...where });
    if (c.kind === "check") {
      if (!c.check?.varId) add({ level: "warning", message: `${name} is a check without a stat (it rolls with +0).`, ...where });
      else usedVar(c.check.varId, where, name);
      if (!c.check?.failTarget) add({ level: "error", message: `${name} has no scene for failure.`, ...where });
      else if (!graph.scenes[c.check.failTarget]) add({ level: "error", message: `${name}: the failure scene was deleted.`, ...where });
      effects(c.check?.failEffects, where, name);
    }
    if (c.kind === "input") {
      if (!c.input?.varId) add({ level: "error", message: `${name} asks for input but doesn't store it in a variable.`, ...where });
      else usedVar(c.input.varId, where, name);
    }
    if (c.kind === "auto" && !c.conditions?.items?.length && sceneChoices(ctx, c.sceneId).some((o) => o.kind !== "auto"))
      add({ level: "info", message: `${name} is an unconditional redirect, so the other choices in that scene are never shown.`, ...where });
    effects(c.effects, where, name);
    conditions(c.conditions, where, name);
    for (const tok of [...(c.label ?? "").matchAll(TOKEN_RE)].map((m) => m[1]))
      if (!tokenKnown(ctx, tok)) add({ level: "warning", message: `${name} mentions {{${tok}}}, which isn't a variable or card property.`, ...where });
  }

  const names = new Map<string, string>();
  for (const v of Object.values(graph.variables)) {
    const where = { varId: v.id };
    if (!v.name?.trim()) add({ level: "warning", message: "A variable has no name.", ...where });
    else if (names.has(norm(v.name))) add({ level: "warning", message: `Two variables are called “${v.name}” — {{${v.name}}} is ambiguous.`, ...where });
    else names.set(norm(v.name), v.id);
    if (v.bind?.cardId) {
      const card = cards[v.bind.cardId];
      if (Object.keys(cards).length && !card) add({ level: "warning", message: `“${v.name}” is bound to a card that was deleted.`, ...where });
      else if (card?.hidden) add({ level: "info", message: `“${v.name}” is bound to ${card.title}, which is hidden from readers — they'll see the variable's own start value.`, ...where });
      else if (card && !card.properties.some((p) => p.id === v.bind!.propId)) add({ level: "warning", message: `“${v.name}” is bound to a property of ${card.title} that no longer exists.`, ...where });
    }
    if (v.kind === "number" && typeof v.min === "number" && typeof v.max === "number" && v.min > v.max) add({ level: "error", message: `“${v.name}”: minimum is above maximum.`, ...where });
  }

  const order: Record<string, number> = { error: 0, warning: 1, info: 2 };
  return issues.sort((a, b) => order[a.level] - order[b.level]);
}

export function tokenKnown(ctx: ReturnType<typeof makeContext>, token: string) {
  const t = norm(token);
  if (ctx.varByName.has(t) || ctx.graph.variables[token.trim()]) return true;
  const dot = token.lastIndexOf(".");
  if (dot > 0) {
    const card = ctx.cardByName.get(norm(token.slice(0, dot)));
    if (card && (card.properties.some((p) => norm(p.name) === norm(token.slice(dot + 1))) || ["title", "name"].includes(norm(token.slice(dot + 1))))) return true;
  }
  if (ctx.cardByName.has(t)) return true;
  // Without card data (e.g. before it loads) we can't tell — don't nag.
  return Object.keys(ctx.cards).length === 0 && dot > 0;
}
