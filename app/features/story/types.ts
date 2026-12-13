// Interactive stories ("story flows"): shared, isomorphic types.
// A story flow lives in one collaborative document (documents.kind = "storyflow", meta.storyId) whose
// Y.Map "data" holds the collections below; each scene's rich text is the XmlFragment `scene:<id>`.
import type { TiptapJSON } from "~/features/manuscript/types";
import type { PropertyValue } from "~/lib/types";

export type { TiptapJSON };

export type Value = number | boolean | string | null;
export type VarKind = "number" | "boolean" | "text" | "enum";

export interface StoryVariable {
  id: string;
  /** Used in text as {{name}}. */
  name: string;
  kind: VarKind;
  initial: Value;
  min?: number | null;
  max?: number | null;
  /** enum options */
  options?: string[];
  /** Shown to readers in the character sheet. */
  visible?: boolean;
  /** Character-sheet section, e.g. "Stats", "Relationships". */
  group?: string;
  description?: string;
  display?: "value" | "bar" | "hearts";
  /** Card the value is about (portrait in the sheet), e.g. the character of a relationship meter. */
  cardId?: string | null;
  /** Bound to a card property: starts at the card's published value; choices change only the reader's copy. */
  bind?: { cardId: string; propId: string } | null;
  sort?: number;
  /** Other names `{{tokens}}` may use (a localised flow keeps the default-language name here). */
  aliases?: string[];
  /** Editor only: translations per content language (never in the published graph). */
  i18n?: Record<string, VariableTranslation | undefined>;
}

// ─── Translations (see ./i18n.ts) ───────────────────────────────────────────

export interface SceneTranslation {
  title?: string;
  /** Title of the ending readers collect (default language: `scene.ending.title`). */
  endingTitle?: string;
}
export interface ChoiceTranslation {
  label?: string;
  lockedHint?: string;
  /** Reader-input placeholder (default language: `choice.input.placeholder`). */
  placeholder?: string;
}
export interface VariableTranslation {
  name?: string;
  description?: string;
  /** Character-sheet section. */
  group?: string;
}

/** One language of a published flow (sanitised). Anything missing falls back to the default language. */
export interface FlowTranslation {
  scenes?: Record<string, SceneTranslation & { doc?: TiptapJSON }>;
  choices?: Record<string, ChoiceTranslation>;
  variables?: Record<string, VariableTranslation>;
  chapters?: Record<string, { title?: string }>;
}

export type Ref =
  | { kind: "var"; varId: string }
  | { kind: "prop"; cardId: string; propId: string }
  | { kind: "visited"; sceneId: string }
  | { kind: "chose"; choiceId: string }
  | { kind: "item"; cardId: string }
  | { kind: "revealed"; cardId: string }
  /** An ending reached in an earlier playthrough (per reader, stored locally). */
  | { kind: "ending"; sceneId: string };

export type Op = "eq" | "ne" | "gt" | "gte" | "lt" | "lte" | "contains" | "is" | "not";

export interface Condition {
  id: string;
  ref: Ref;
  op: Op;
  value?: Value;
}

export interface ConditionGroup {
  id?: string;
  mode: "all" | "any";
  items: Array<Condition | ConditionGroup>;
}

export type Effect =
  | { id: string; type: "set"; varId: string; value: Value }
  | { id: string; type: "add"; varId: string; amount: number }
  /** Change the reader's copy of a card property (e.g. a Location's Status → "Burned"). */
  | { id: string; type: "setProp"; cardId: string; propId: string; value: Value }
  /** Unlock a card in the reader's codex. */
  | { id: string; type: "reveal"; cardId: string }
  /** Inventory: add / remove an Item card. */
  | { id: string; type: "give"; cardId: string }
  | { id: string; type: "take"; cardId: string };

export type EffectType = Effect["type"];

export type EndingKind = "good" | "bad" | "neutral" | "continue";

export interface SceneEnding {
  kind: EndingKind;
  title: string;
}

export interface StoryScene {
  id: string;
  /** Manuscript chapter this scene belongs to (chapter order = Manuscript chapter order). */
  chapterId: string | null;
  title: string;
  /** Position on the scene map. */
  x: number;
  y: number;
  ending?: SceneEnding | null;
  onEnter?: Effect[];
  tags?: string[];
  /** Timed decision: after `seconds`, the reader is sent down `choiceId`. */
  timer?: { seconds: number; choiceId: string | null } | null;
  /** Author-only note (never published). */
  note?: string;
  /** Editor only: translated title / ending title per content language. */
  i18n?: Record<string, SceneTranslation | undefined>;
}

export type ChoiceKind = "choice" | "check" | "input" | "auto";
export type CheckFormula = "d20" | "2d6" | "chance" | "threshold";

export interface CheckConfig {
  /** Stat that modifies the roll. */
  varId: string | null;
  formula: CheckFormula;
  /** Difficulty (DC for dice, target for threshold, par for chance). */
  dc: number;
  failTarget: string | null;
  failEffects: Effect[];
}

export interface InputConfig {
  varId: string | null;
  placeholder?: string;
  maxLength?: number;
}

export interface StoryChoice {
  id: string;
  sceneId: string;
  sort: number;
  kind: ChoiceKind;
  label: string;
  /** Next scene (the success target for checks). */
  target: string | null;
  conditions?: ConditionGroup | null;
  /** Show the choice greyed out when its conditions fail (instead of hiding it). */
  showWhenLocked?: boolean;
  lockedHint?: string;
  effects: Effect[];
  /** Disappears after it has been chosen once. */
  once?: boolean;
  check?: CheckConfig | null;
  input?: InputConfig | null;
  /** Editor only: translated label / locked hint / input placeholder per content language. */
  i18n?: Record<string, ChoiceTranslation | undefined>;
}

export interface FlowSettings {
  startSceneId: string | null;
  /** Readers may undo their last choice (default true). */
  allowRewind?: boolean;
  /** Show success odds on checks (default true). */
  showOdds?: boolean;
  /** Cards @mentioned in a scene are unlocked in the codex when the reader sees them (default true). */
  autoReveal?: boolean;
  /** Show anonymous "38% of readers chose this" after choosing (default false). */
  choiceStats?: boolean;
}

export interface FlowChapter {
  id: string;
  title: string;
}

/** Everything the engine needs to play a story. */
export interface StoryGraph {
  scenes: Record<string, StoryScene>;
  choices: Record<string, StoryChoice>;
  variables: Record<string, StoryVariable>;
  settings: FlowSettings;
  /** TipTap JSON per scene id. */
  texts: Record<string, TiptapJSON>;
  chapters: FlowChapter[];
}

export interface CardSnapProperty {
  id: string;
  name: string;
  kind: string;
  value: PropertyValue;
  options?: string[];
}

/** A card as a reader of this story may see it (sanitised at publish time). */
export interface CardSnap {
  id: string;
  title: string;
  aliases: string[];
  typeName: string | null;
  icon: string;
  color: string;
  coverUrl: string | null;
  properties: CardSnapProperty[];
  /** Sanitised first text block. */
  summary: TiptapJSON | null;
  /** Card titles for card-reference property values (only publishable cards). */
  refs?: Record<string, string>;
  /** Link to the card on the world's public wiki, when it is published there. */
  wikiUrl?: string | null;
  /** Authoring only: this card will NOT be visible to readers (hidden / type hidden from site). */
  hidden?: boolean;
}

/** The sanitised snapshot stored in stories.published_flow and read by /play/:slug. */
export interface PublishedFlow {
  v: 1;
  graph: StoryGraph;
  cards: Record<string, CardSnap>;
  publishedAt: string;
  /** Other content languages (scene texts, titles, labels, variable names). Readers use `localizeFlow`. */
  i18n?: Record<string, FlowTranslation>;
}

// ─── Play state ─────────────────────────────────────────────────────────────

export interface RollResult {
  formula: CheckFormula;
  dice: number[];
  stat: number;
  statName: string;
  total: number;
  dc: number;
  /** 0..1 */
  odds: number;
  success: boolean;
}

export interface Change {
  kind: "var" | "prop" | "item" | "reveal";
  key: string;
  label: string;
  from: Value;
  to: Value;
  delta?: number;
  cardId?: string | null;
}

export interface Step {
  sceneId: string;
  /** The choice that led OUT of this scene (absent for the current scene). */
  choiceId?: string;
  label?: string;
  roll?: RollResult;
  input?: string;
  /** Left automatically (auto redirect or timer). */
  auto?: boolean;
  timedOut?: boolean;
  /** Changes applied on the way out of this scene + entering the next. */
  changes?: Change[];
}

export interface PlayState {
  v: 1;
  sceneId: string;
  vars: Record<string, Value>;
  /** `${cardId}:${propId}` → the reader's copy of an (unbound) card property. */
  props: Record<string, Value>;
  items: string[];
  revealed: string[];
  visited: Record<string, number>;
  chosen: Record<string, number>;
  steps: Step[];
  /** Seeded RNG state (mulberry32). */
  rng: number;
  ended: { sceneId: string; kind: EndingKind; title: string } | null;
  /** How this playthrough began — lets the engine replay it exactly (past scenes render as they were read). */
  origin?: { seed: number; sceneId: string; vars?: Record<string, Value> };
}

export interface Session {
  state: PlayState;
  /** Previous states for rewind (most recent last). */
  past: PlayState[];
}
