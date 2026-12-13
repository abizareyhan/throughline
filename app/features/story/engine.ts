// Story engine: pure, framework-free and deterministic (seeded RNG). The in-app playtest and the
// public player (/play/:slug) run exactly this code.
//
//   const ctx = makeContext(graph, cards, { endingsReached });
//   let session = startSession(ctx, { seed });
//   const options = availableChoices(ctx, session.state);
//   session = sessionChoose(ctx, session, choiceId, { input });
//   session = sessionRewind(session);
//   const doc = renderSceneDoc(ctx, session.state, sceneId);   // interpolated + conditional sections
//   localStorage.setItem(key, serializeSession(session));
import type {
  CardSnap,
  Change,
  CheckConfig,
  CheckFormula,
  Condition,
  ConditionGroup,
  Effect,
  PlayState,
  Ref,
  RollResult,
  Session,
  Step,
  StoryChoice,
  StoryGraph,
  StoryScene,
  StoryVariable,
  TiptapJSON,
  Value,
} from "./types";

export const MAX_AUTO_HOPS = 25;
export const MAX_PAST = 60;

// ─── Context ────────────────────────────────────────────────────────────────

export interface EngineContext {
  graph: StoryGraph;
  cards: Record<string, CardSnap>;
  /** Scene ids of endings this reader reached in earlier playthroughs. */
  endingsReached: Set<string>;
  /** Choices per scene, sorted. */
  choicesByScene: Map<string, StoryChoice[]>;
  /** Bound variable per `${cardId}:${propId}`. */
  boundVar: Map<string, StoryVariable>;
  varByName: Map<string, StoryVariable>;
  cardByName: Map<string, CardSnap>;
}

export const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");
export const propKey = (cardId: string, propId: string) => `${cardId}:${propId}`;

export function makeContext(graph: StoryGraph, cards: Record<string, CardSnap> = {}, opts: { endingsReached?: Iterable<string> } = {}): EngineContext {
  const choicesByScene = new Map<string, StoryChoice[]>();
  for (const c of Object.values(graph.choices ?? {})) {
    if (!c?.sceneId) continue;
    const list = choicesByScene.get(c.sceneId) ?? [];
    list.push(c);
    choicesByScene.set(c.sceneId, list);
  }
  for (const list of choicesByScene.values()) list.sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0) || a.id.localeCompare(b.id));
  const boundVar = new Map<string, StoryVariable>();
  const varByName = new Map<string, StoryVariable>();
  for (const v of Object.values(graph.variables ?? {})) {
    if (v.bind?.cardId && v.bind.propId) boundVar.set(propKey(v.bind.cardId, v.bind.propId), v);
    if (v.name) varByName.set(norm(v.name), v);
  }
  // Other languages' names also resolve `{{tokens}}` (translated text may use either).
  for (const v of Object.values(graph.variables ?? {})) {
    const names = [...(v.aliases ?? []), ...Object.values(v.i18n ?? {}).map((x) => x?.name)];
    for (const n of names) if (typeof n === "string" && n.trim() && !varByName.has(norm(n))) varByName.set(norm(n), v);
  }
  const cardByName = new Map<string, CardSnap>();
  for (const c of Object.values(cards)) {
    for (const n of [c.title, ...(c.aliases ?? [])]) if (n && !cardByName.has(norm(n))) cardByName.set(norm(n), c);
  }
  return { graph, cards, endingsReached: new Set(opts.endingsReached ?? []), choicesByScene, boundVar, varByName, cardByName };
}

export const sceneChoices = (ctx: EngineContext, sceneId: string) => ctx.choicesByScene.get(sceneId) ?? [];

// ─── RNG (mulberry32; state is a uint32 kept in PlayState.rng) ──────────────

export function nextRandom(seed: number): [number, number] {
  const t = (seed + 0x6d2b79f5) >>> 0;
  let r = Math.imul(t ^ (t >>> 15), t | 1);
  r ^= r + Math.imul(r ^ (r >>> 7), r | 61);
  return [((r ^ (r >>> 14)) >>> 0) / 4294967296, t];
}

function rollDie(state: PlayState, sides: number): number {
  const [x, next] = nextRandom(state.rng);
  state.rng = next;
  return 1 + Math.floor(x * sides);
}

export function seedFrom(input: string | number): number {
  if (typeof input === "number") return input >>> 0;
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) h = Math.imul(h ^ input.charCodeAt(i), 16777619);
  return h >>> 0;
}

// ─── Values ─────────────────────────────────────────────────────────────────

export function coerce(v: StoryVariable | undefined, value: unknown): Value {
  if (!v) return (value ?? null) as Value;
  switch (v.kind) {
    case "number": {
      let n = typeof value === "number" ? value : typeof value === "boolean" ? Number(value) : parseFloat(String(value ?? ""));
      if (!Number.isFinite(n)) n = typeof v.initial === "number" ? v.initial : 0;
      if (typeof v.min === "number") n = Math.max(v.min, n);
      if (typeof v.max === "number") n = Math.min(v.max, n);
      return n;
    }
    case "boolean":
      return typeof value === "string" ? value === "true" || value === "yes" || value === "1" : !!value;
    case "enum":
    case "text":
      return value == null ? "" : Array.isArray(value) ? value.join(", ") : String(value);
  }
}

function cardProp(ctx: EngineContext, cardId: string, propId: string) {
  return ctx.cards[cardId]?.properties.find((p) => p.id === propId) ?? null;
}

/** Display text of a raw card property value (card references → titles). */
export function propDisplay(ctx: EngineContext, cardId: string, value: unknown): string {
  const refs = ctx.cards[cardId]?.refs ?? {};
  const one = (x: unknown) => (typeof x === "string" && (refs[x] || ctx.cards[x]?.title)) || (x == null ? "" : String(x));
  if (Array.isArray(value)) return value.map(one).filter(Boolean).join(", ");
  if (typeof value === "boolean") return value ? "Yes" : "No";
  return one(value);
}

/** Initial value of a variable (bound variables start from the card's published value). */
export function initialVar(ctx: EngineContext, v: StoryVariable): Value {
  if (v.bind?.cardId && v.bind.propId) {
    const p = cardProp(ctx, v.bind.cardId, v.bind.propId);
    if (p && p.value != null && !(Array.isArray(p.value) && !p.value.length)) {
      const raw = Array.isArray(p.value) ? propDisplay(ctx, v.bind.cardId, p.value) : p.value;
      return coerce(v, raw);
    }
  }
  return coerce(v, v.initial);
}

export function varValue(ctx: EngineContext, state: PlayState, varId: string): Value {
  if (varId in state.vars) return state.vars[varId];
  const v = ctx.graph.variables[varId];
  return v ? initialVar(ctx, v) : null;
}

/** The reader's current value of a card property (bound variable → its value; else override; else published). */
export function propValue(ctx: EngineContext, state: PlayState, cardId: string, propId: string): Value {
  const bound = ctx.boundVar.get(propKey(cardId, propId));
  if (bound) return varValue(ctx, state, bound.id);
  const key = propKey(cardId, propId);
  const p = cardProp(ctx, cardId, propId);
  const isRef = p?.kind === "card" || p?.kind === "cards";
  if (key in state.props) return isRef ? propDisplay(ctx, cardId, state.props[key]) : state.props[key];
  if (!p) return null;
  return Array.isArray(p.value) || isRef ? propDisplay(ctx, cardId, p.value) : (p.value as Value);
}

export function refValue(ctx: EngineContext, state: PlayState, ref: Ref): Value {
  switch (ref.kind) {
    case "var":
      return varValue(ctx, state, ref.varId);
    case "prop":
      return propValue(ctx, state, ref.cardId, ref.propId);
    case "visited":
      return (state.visited[ref.sceneId] ?? 0) > 0;
    case "chose":
      return (state.chosen[ref.choiceId] ?? 0) > 0;
    case "item":
      return state.items.includes(ref.cardId);
    case "revealed":
      return state.revealed.includes(ref.cardId);
    case "ending":
      return ctx.endingsReached.has(ref.sceneId) || state.ended?.sceneId === ref.sceneId;
  }
}

// ─── Conditions ─────────────────────────────────────────────────────────────

export const isGroup = (x: Condition | ConditionGroup): x is ConditionGroup => Array.isArray((x as ConditionGroup).items);

const num = (v: unknown) => (typeof v === "number" ? v : typeof v === "boolean" ? Number(v) : parseFloat(String(v ?? "")));
const eqLoose = (a: unknown, b: unknown) => {
  if (typeof a === "number" || typeof b === "number") return num(a) === num(b);
  if (typeof a === "boolean" || typeof b === "boolean") return !!a === (b === "false" ? false : !!b);
  return norm(String(a ?? "")) === norm(String(b ?? ""));
};

export function evalCondition(ctx: EngineContext, state: PlayState, c: Condition): boolean {
  const left = refValue(ctx, state, c.ref);
  const right = c.value ?? null;
  switch (c.op) {
    case "is":
      return !!left;
    case "not":
      return !left;
    case "eq":
      return eqLoose(left, right);
    case "ne":
      return !eqLoose(left, right);
    case "gt":
      return num(left) > num(right);
    case "gte":
      return num(left) >= num(right);
    case "lt":
      return num(left) < num(right);
    case "lte":
      return num(left) <= num(right);
    case "contains":
      return norm(String(left ?? "")).includes(norm(String(right ?? "")));
  }
  return false;
}

export function evaluate(ctx: EngineContext, state: PlayState, group: ConditionGroup | null | undefined): boolean {
  if (!group || !group.items?.length) return true;
  const results = group.items.map((it) => (isGroup(it) ? evaluate(ctx, state, it) : evalCondition(ctx, state, it)));
  return group.mode === "any" ? results.some(Boolean) : results.every(Boolean);
}

/** Flat list of leaf conditions with their current truth value (debug HUD, "why is this locked?"). */
export function explain(ctx: EngineContext, state: PlayState, group: ConditionGroup | null | undefined): Array<{ cond: Condition; pass: boolean; current: Value }> {
  const out: Array<{ cond: Condition; pass: boolean; current: Value }> = [];
  const walk = (g: ConditionGroup) => {
    for (const it of g.items ?? []) {
      if (isGroup(it)) walk(it);
      else out.push({ cond: it, pass: evalCondition(ctx, state, it), current: refValue(ctx, state, it.ref) });
    }
  };
  if (group) walk(group);
  return out;
}

// ─── Checks ─────────────────────────────────────────────────────────────────

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));

/** Chance (0..1) that a check succeeds for a given stat value. */
export function checkOdds(formula: CheckFormula, stat: number, dc: number): number {
  switch (formula) {
    case "d20": {
      let ok = 0;
      for (let r = 1; r <= 20; r++) if (r + stat >= dc) ok++;
      return ok / 20;
    }
    case "2d6": {
      let ok = 0;
      for (let a = 1; a <= 6; a++) for (let b = 1; b <= 6; b++) if (a + b + stat >= dc) ok++;
      return ok / 36;
    }
    case "chance":
      return clamp(50 + (stat - dc) * 10, 5, 95) / 100;
    case "threshold":
      return stat >= dc ? 1 : 0;
  }
}

function statOf(ctx: EngineContext, state: PlayState, check: CheckConfig) {
  const v = check.varId ? ctx.graph.variables[check.varId] : undefined;
  const raw = check.varId ? varValue(ctx, state, check.varId) : 0;
  const stat = Number.isFinite(num(raw)) ? num(raw) : 0;
  return { stat, statName: v?.name ?? "Luck" };
}

function roll(ctx: EngineContext, state: PlayState, check: CheckConfig): RollResult {
  const { stat, statName } = statOf(ctx, state, check);
  const dc = Number(check.dc) || 0;
  const odds = checkOdds(check.formula, stat, dc);
  let dice: number[] = [];
  let total = stat;
  let success = false;
  switch (check.formula) {
    case "d20":
      dice = [rollDie(state, 20)];
      total = dice[0] + stat;
      success = total >= dc;
      break;
    case "2d6":
      dice = [rollDie(state, 6), rollDie(state, 6)];
      total = dice[0] + dice[1] + stat;
      success = total >= dc;
      break;
    case "chance": {
      dice = [rollDie(state, 100)];
      total = dice[0];
      success = dice[0] <= Math.round(odds * 100);
      break;
    }
    case "threshold":
      success = stat >= dc;
      break;
  }
  return { formula: check.formula, dice, stat, statName, total, dc, odds, success };
}

// ─── Effects ────────────────────────────────────────────────────────────────

function varLabel(ctx: EngineContext, v: StoryVariable) {
  if (v.bind?.cardId) {
    const card = ctx.cards[v.bind.cardId];
    const p = cardProp(ctx, v.bind.cardId, v.bind.propId);
    if (card && p && norm(v.name) === norm(p.name)) return `${card.title} · ${p.name}`;
  }
  return v.name;
}

function setVar(ctx: EngineContext, state: PlayState, v: StoryVariable, value: Value, out: Change[]) {
  const from = varValue(ctx, state, v.id);
  const to = coerce(v, value);
  if (from === to) return;
  state.vars[v.id] = to;
  const delta = typeof from === "number" && typeof to === "number" ? to - from : undefined;
  out.push({ kind: "var", key: v.id, label: varLabel(ctx, v), from, to, delta, cardId: v.cardId ?? v.bind?.cardId ?? null });
}

function reveal(ctx: EngineContext, state: PlayState, cardId: string, out: Change[]) {
  if (!cardId || state.revealed.includes(cardId)) return;
  state.revealed.push(cardId);
  // Unknown (hidden) cards are tracked but never announced.
  if (ctx.cards[cardId]) out.push({ kind: "reveal", key: cardId, label: ctx.cards[cardId].title, from: false, to: true, cardId });
}

export function applyEffects(ctx: EngineContext, state: PlayState, effects: Effect[] | undefined, out: Change[] = []): Change[] {
  for (const e of effects ?? []) {
    switch (e.type) {
      case "set": {
        const v = ctx.graph.variables[e.varId];
        if (v) setVar(ctx, state, v, e.value, out);
        break;
      }
      case "add": {
        const v = ctx.graph.variables[e.varId];
        if (!v) break;
        const cur = varValue(ctx, state, v.id);
        if (v.kind === "number") setVar(ctx, state, v, num(cur) + (Number(e.amount) || 0), out);
        else if (v.kind === "boolean") setVar(ctx, state, v, !cur, out);
        break;
      }
      case "setProp": {
        const bound = ctx.boundVar.get(propKey(e.cardId, e.propId));
        if (bound) {
          setVar(ctx, state, bound, e.value, out);
          break;
        }
        const key = propKey(e.cardId, e.propId);
        const card = ctx.cards[e.cardId];
        const p = cardProp(ctx, e.cardId, e.propId);
        const isRef = p?.kind === "card" || p?.kind === "cards";
        const from = propValue(ctx, state, e.cardId, e.propId);
        // Card-reference values are card ids — compare and report them by title.
        const to: Value = isRef ? propDisplay(ctx, e.cardId, e.value) : (e.value ?? null);
        if (eqLoose(from, to) && typeof from === typeof to) break;
        state.props[key] = e.value ?? null;
        if (card && p) out.push({ kind: "prop", key, label: `${card.title} · ${p.name}`, from, to, cardId: e.cardId });
        break;
      }
      case "reveal":
        reveal(ctx, state, e.cardId, out);
        break;
      case "give":
        if (e.cardId && !state.items.includes(e.cardId)) {
          state.items.push(e.cardId);
          if (ctx.cards[e.cardId]) out.push({ kind: "item", key: e.cardId, label: ctx.cards[e.cardId].title, from: false, to: true, cardId: e.cardId });
          reveal(ctx, state, e.cardId, []);
        }
        break;
      case "take":
        if (state.items.includes(e.cardId)) {
          state.items = state.items.filter((x) => x !== e.cardId);
          if (ctx.cards[e.cardId]) out.push({ kind: "item", key: e.cardId, label: ctx.cards[e.cardId].title, from: true, to: false, cardId: e.cardId });
        }
        break;
    }
  }
  return out;
}

// ─── Text ───────────────────────────────────────────────────────────────────

export const TOKEN_RE = /\{\{\s*([^{}]+?)\s*\}\}/g;

function formatValue(v: Value): string {
  if (v == null) return "";
  if (typeof v === "boolean") return v ? "yes" : "no";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : v.toFixed(1);
  return v;
}

/** Resolve one `{{…}}` token: a variable name, `Card.Property`, or a card title. null = unknown. */
export function resolveToken(ctx: EngineContext, state: PlayState, token: string): string | null {
  const t = norm(token);
  const v = ctx.varByName.get(t) ?? ctx.graph.variables[token.trim()];
  if (v) return formatValue(varValue(ctx, state, v.id));
  const dot = token.lastIndexOf(".");
  if (dot > 0) {
    const card = ctx.cardByName.get(norm(token.slice(0, dot)));
    const propName = norm(token.slice(dot + 1));
    if (card) {
      const p = card.properties.find((x) => norm(x.name) === propName);
      if (p) return formatValue(propValue(ctx, state, card.id, p.id));
      if (propName === "title" || propName === "name") return card.title;
    }
  }
  const card = ctx.cardByName.get(t);
  if (card) return card.title;
  return null;
}

/** Replace `{{name}}` / `{{Card.Property}}` tokens. Unknown tokens are kept verbatim so authors notice them. */
export function interpolate(ctx: EngineContext, state: PlayState, text: string): string {
  if (!text || !text.includes("{{")) return text;
  return text.replace(TOKEN_RE, (all, token: string) => resolveToken(ctx, state, token) ?? all);
}

/** A scene's text for this reader: tokens interpolated, conditional sections resolved. */
export function renderDoc(ctx: EngineContext, state: PlayState, doc: TiptapJSON | null | undefined): TiptapJSON {
  const walk = (node: TiptapJSON): TiptapJSON[] => {
    if (node.type === "storyCondition") {
      const cond = (node.attrs?.cond ?? null) as ConditionGroup | null;
      return evaluate(ctx, state, cond) ? (node.content ?? []).flatMap(walk) : [];
    }
    if (node.type === "text") {
      const text = interpolate(ctx, state, node.text ?? "");
      return text ? [{ ...node, text }] : [];
    }
    if (!node.content) return [node];
    return [{ ...node, content: node.content.flatMap(walk) }];
  };
  if (!doc) return { type: "doc", content: [] };
  return { ...doc, content: (doc.content ?? []).flatMap(walk) };
}

export function renderSceneDoc(ctx: EngineContext, state: PlayState, sceneId: string) {
  return renderDoc(ctx, state, ctx.graph.texts[sceneId]);
}

export function mentionIdsIn(doc: TiptapJSON | null | undefined, out = new Set<string>()) {
  if (!doc) return out;
  if (doc.type === "mention" && doc.attrs?.id) out.add(String(doc.attrs.id));
  for (const c of doc.content ?? []) mentionIdsIn(c, out);
  return out;
}

// ─── Choices ────────────────────────────────────────────────────────────────

export interface ChoiceOption {
  choice: StoryChoice;
  label: string;
  /** Conditions hold. */
  available: boolean;
  /** Visible to the reader (available, or locked but shown greyed). */
  visible: boolean;
  /** Hidden because it was a one-time choice already taken. */
  spent: boolean;
  odds?: number;
  statName?: string;
}

export function choiceLabel(ctx: EngineContext, state: PlayState, c: StoryChoice) {
  const raw = c.label?.trim() || (c.kind === "input" ? "Continue" : c.kind === "check" ? "Try it" : "Continue");
  return interpolate(ctx, state, raw);
}

/** Every non-auto choice of the current scene with its status (hidden ones included, for the debug HUD). */
export function allChoices(ctx: EngineContext, state: PlayState): ChoiceOption[] {
  if (state.ended) return [];
  return sceneChoices(ctx, state.sceneId)
    .filter((c) => c.kind !== "auto")
    .map((c) => {
      const spent = !!c.once && (state.chosen[c.id] ?? 0) > 0;
      const available = !spent && evaluate(ctx, state, c.conditions);
      const opt: ChoiceOption = { choice: c, label: choiceLabel(ctx, state, c), available, spent, visible: !spent && (available || !!c.showWhenLocked) };
      if (c.kind === "check" && c.check) {
        const { stat, statName } = statOf(ctx, state, c.check);
        opt.odds = checkOdds(c.check.formula, stat, Number(c.check.dc) || 0);
        opt.statName = statName;
      }
      return opt;
    });
}

/** Choices the reader sees right now (locked ones included when `showWhenLocked`). */
export const availableChoices = (ctx: EngineContext, state: PlayState) => allChoices(ctx, state).filter((o) => o.visible);

// ─── Moving ─────────────────────────────────────────────────────────────────

function cloneState(s: PlayState): PlayState {
  return {
    ...s,
    vars: { ...s.vars },
    props: { ...s.props },
    items: [...s.items],
    revealed: [...s.revealed],
    visited: { ...s.visited },
    chosen: { ...s.chosen },
    steps: s.steps.map((x) => ({ ...x })),
  };
}

type Capture = (s: PlayState) => void;

/** Enter a scene: visit, on-enter effects, codex reveals, ending, auto redirects. Mutates `state`. */
function enter(ctx: EngineContext, state: PlayState, sceneId: string, changes: Change[], hops = 0, capture?: Capture) {
  const scene: StoryScene | undefined = ctx.graph.scenes[sceneId];
  state.sceneId = sceneId;
  state.visited[sceneId] = (state.visited[sceneId] ?? 0) + 1;
  state.steps.push({ sceneId });
  if (!scene) {
    capture?.(cloneState(state));
    return;
  }
  applyEffects(ctx, state, scene.onEnter, changes);
  if (ctx.graph.settings?.autoReveal !== false) {
    for (const id of mentionIdsIn(renderSceneDoc(ctx, state, sceneId))) reveal(ctx, state, id, changes);
  }
  capture?.(cloneState(state));
  if (scene.ending && scene.ending.kind !== "continue") {
    state.ended = { sceneId, kind: scene.ending.kind, title: scene.ending.title || scene.title };
    return;
  }
  if (hops >= MAX_AUTO_HOPS) return;
  for (const c of sceneChoices(ctx, sceneId)) {
    if (c.kind !== "auto" || !c.target || !ctx.graph.scenes[c.target]) continue;
    if (!evaluate(ctx, state, c.conditions)) continue;
    const step = state.steps[state.steps.length - 1];
    step.choiceId = c.id;
    step.auto = true;
    state.chosen[c.id] = (state.chosen[c.id] ?? 0) + 1;
    const own: Change[] = [];
    applyEffects(ctx, state, c.effects, own);
    step.changes = own;
    changes.push(...own);
    enter(ctx, state, c.target, changes, hops + 1, capture);
    return;
  }
}

export interface StartOptions {
  seed?: number | string;
  /** Playtest: start somewhere else than the story's start scene. */
  sceneId?: string | null;
  /** Playtest: override starting variable values. */
  vars?: Record<string, Value>;
}

export function startSceneOf(graph: StoryGraph): string | null {
  const s = graph.settings?.startSceneId;
  if (s && graph.scenes[s]) return s;
  const first = Object.values(graph.scenes).sort((a, b) => a.x - b.x || a.y - b.y)[0];
  return first?.id ?? null;
}

export function initialState(ctx: EngineContext, opts: StartOptions = {}, capture?: Capture): { state: PlayState; changes: Change[] } {
  const vars: Record<string, Value> = {};
  for (const v of Object.values(ctx.graph.variables)) vars[v.id] = initialVar(ctx, v);
  for (const [k, val] of Object.entries(opts.vars ?? {})) if (ctx.graph.variables[k]) vars[k] = coerce(ctx.graph.variables[k], val);
  const seed = seedFrom(opts.seed ?? Math.floor(Math.random() * 2 ** 32));
  const start = (opts.sceneId && ctx.graph.scenes[opts.sceneId] ? opts.sceneId : null) ?? startSceneOf(ctx.graph);
  const state: PlayState = {
    v: 1,
    sceneId: "",
    vars,
    props: {},
    items: [],
    revealed: [],
    visited: {},
    chosen: {},
    steps: [],
    rng: seed,
    ended: null,
    origin: { seed, sceneId: start ?? "", ...(opts.vars && Object.keys(opts.vars).length ? { vars: opts.vars } : {}) },
  };
  const changes: Change[] = [];
  if (start) enter(ctx, state, start, changes, 0, capture);
  return { state, changes };
}

export class ChoiceError extends Error {}

export interface ChooseOptions {
  /** Reader text for input choices. */
  input?: string;
  /** Chosen by the scene timer. */
  timedOut?: boolean;
}

/** Take a choice. Returns a new state (the old one is untouched) and everything that changed. */
export function choose(ctx: EngineContext, prev: PlayState, choiceId: string, opts: ChooseOptions = {}, capture?: Capture): { state: PlayState; step: Step; changes: Change[] } {
  const c = ctx.graph.choices[choiceId];
  if (!c || c.sceneId !== prev.sceneId) throw new ChoiceError("That choice is not part of this scene.");
  if (prev.ended) throw new ChoiceError("The story has ended.");
  const option = allChoices(ctx, prev).find((o) => o.choice.id === choiceId);
  if (!opts.timedOut && (!option || !option.available)) throw new ChoiceError("That choice is locked.");

  const state = cloneState(prev);
  const step = state.steps[state.steps.length - 1] ?? { sceneId: state.sceneId };
  if (!state.steps.length) state.steps.push(step);
  const changes: Change[] = [];
  step.choiceId = c.id;
  step.label = choiceLabel(ctx, prev, c);
  if (opts.timedOut) step.timedOut = true;
  state.chosen[c.id] = (state.chosen[c.id] ?? 0) + 1;

  let target = c.target;
  if (c.kind === "input") {
    const v = c.input?.varId ? ctx.graph.variables[c.input.varId] : undefined;
    const text = String(opts.input ?? "").slice(0, c.input?.maxLength || 80).trim();
    step.input = text;
    if (v) setVar(ctx, state, v, v.kind === "number" ? num(text) : text, changes);
    applyEffects(ctx, state, c.effects, changes);
  } else if (c.kind === "check" && c.check) {
    const r = roll(ctx, state, c.check);
    step.roll = r;
    if (r.success) applyEffects(ctx, state, c.effects, changes);
    else {
      applyEffects(ctx, state, c.check.failEffects, changes);
      target = c.check.failTarget;
    }
  } else {
    applyEffects(ctx, state, c.effects, changes);
  }

  if (target && ctx.graph.scenes[target]) enter(ctx, state, target, changes, 0, capture);
  step.changes = changes.slice();
  return { state, step, changes };
}

/**
 * Re-run a playthrough from its origin (same seed, same choices and inputs) and return the state right
 * after each step's scene was entered — so earlier scenes render exactly as the reader saw them.
 * null when the story changed underneath the save and the path no longer replays.
 */
export function replayStates(ctx: EngineContext, final: PlayState): PlayState[] | null {
  if (!final.origin) return null;
  const out: PlayState[] = [];
  const cap: Capture = (s) => out.push(s);
  let s = initialState(ctx, { seed: final.origin.seed, sceneId: final.origin.sceneId, vars: final.origin.vars }, cap).state;
  for (let i = 0; i < final.steps.length; i++) {
    const want = final.steps[i];
    if (s.steps[i]?.sceneId !== want.sceneId) return null;
    if (!want.choiceId || want.auto) continue;
    if (i === final.steps.length - 1) break;
    try {
      s = choose(ctx, s, want.choiceId, { input: want.input, timedOut: want.timedOut }, cap).state;
    } catch {
      return null;
    }
  }
  return out.length === final.steps.length ? out : null;
}

// ─── Sessions (rewind + saves) ──────────────────────────────────────────────

export function startSession(ctx: EngineContext, opts: StartOptions = {}): Session {
  return { state: initialState(ctx, opts).state, past: [] };
}

export function sessionChoose(ctx: EngineContext, s: Session, choiceId: string, opts: ChooseOptions = {}) {
  const r = choose(ctx, s.state, choiceId, opts);
  return { session: { state: r.state, past: [...s.past, s.state].slice(-MAX_PAST) }, changes: r.changes, step: r.step };
}

export function sessionRewind(s: Session): Session {
  if (!s.past.length) return s;
  return { state: s.past[s.past.length - 1], past: s.past.slice(0, -1) };
}

export function serializeSession(s: Session): string {
  return JSON.stringify({ v: 1, state: s.state, past: s.past.slice(-20) });
}

export function deserializeSession(ctx: EngineContext, raw: string | null | undefined): Session | null {
  if (!raw) return null;
  try {
    const d = JSON.parse(raw);
    const ok = (x: any): x is PlayState => x && x.v === 1 && typeof x.sceneId === "string" && typeof x.vars === "object" && Array.isArray(x.steps);
    if (!ok(d?.state)) return null;
    // A save from an older version of the story may point at a scene that no longer exists.
    if (!ctx.graph.scenes[d.state.sceneId]) return null;
    const fill = (x: PlayState): PlayState => ({ ...x, props: x.props ?? {}, items: x.items ?? [], revealed: x.revealed ?? [], visited: x.visited ?? {}, chosen: x.chosen ?? {}, ended: x.ended ?? null });
    return { state: fill(d.state), past: Array.isArray(d.past) ? d.past.filter(ok).map(fill) : [] };
  } catch {
    return null;
  }
}

// ─── Queries for the reader UI ──────────────────────────────────────────────

export function endingsOf(graph: StoryGraph) {
  return Object.values(graph.scenes)
    .filter((s) => s.ending && s.ending.kind !== "continue")
    .sort((a, b) => a.x - b.x || a.y - b.y);
}

/** Targets reachable from a scene in one step (all kinds, both check outcomes). */
export function sceneTargets(ctx: EngineContext, sceneId: string): string[] {
  const out: string[] = [];
  for (const c of sceneChoices(ctx, sceneId)) {
    if (c.target) out.push(c.target);
    if (c.kind === "check" && c.check?.failTarget) out.push(c.check.failTarget);
  }
  return out.filter((t) => !!ctx.graph.scenes[t]);
}

/** Word count of every scene text in the graph. */
export function flowWordCount(graph: StoryGraph): number {
  let n = 0;
  const walk = (d: TiptapJSON) => {
    if (d.type === "text") n += (d.text?.match(/[\p{L}\p{N}'’-]+/gu) ?? []).length;
    for (const c of d.content ?? []) walk(c);
  };
  for (const t of Object.values(graph.texts ?? {})) if (t) walk(t);
  return n;
}
