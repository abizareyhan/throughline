// An original sample interactive story set in the demo world ("The Ashen Reach").
// Used by the Fantasy sample world (scripts/samples/worlds/fantasy.ts) and by the engine self-test. Pure data — no DB access.
import type { ConditionGroup, Effect, StoryChoice, StoryGraph, StoryScene, StoryVariable, TiptapJSON } from "./types";

export interface DemoIds {
  chapters: [string, string];
  cards: { maelis: string; oren: string; grayharrow: string; astrolabe: string; tide: string; spire: string; council: string };
  /** Property ids on existing cards: Oren's "Trust" (number) and Grayharrow's "Status" (select) and "Ruler" (card). */
  props: { orenTrust: string; grayStatus: string; grayRuler: string };
}

type N = TiptapJSON;
const t = (text: string, marks?: N["marks"]): N => ({ type: "text", text, ...(marks ? { marks } : {}) });
const it = (text: string) => t(text, [{ type: "italic" }]);
const p = (...parts: Array<string | N>): N => ({ type: "paragraph", content: parts.map((x) => (typeof x === "string" ? t(x) : x)) });
const doc = (...blocks: N[]): N => ({ type: "doc", content: blocks });
const cond = (c: ConditionGroup, ...blocks: N[]): N => ({ type: "storyCondition", attrs: { cond: c }, content: blocks });

export function demoFlow(ids: DemoIds): StoryGraph {
  const { chapters: [ch1, ch2], cards: c, props } = ids;
  const m = (id: string, label: string): N => ({ type: "mention", attrs: { id, label } });

  const V = {
    name: "v_name",
    nerve: "v_nerve",
    trust: "v_trust",
  };
  const variables: Record<string, StoryVariable> = {
    [V.name]: { id: V.name, name: "Your name", kind: "text", initial: "Mapwright", visible: false, group: "You", description: "What the refugees call you.", sort: 1 },
    [V.nerve]: { id: V.nerve, name: "Nerve", kind: "number", initial: 2, min: 0, max: 5, visible: true, group: "You", display: "bar", description: "Steadiness under pressure. Added to tide rolls.", sort: 2 },
    [V.trust]: {
      id: V.trust,
      name: "Oren's trust",
      kind: "number",
      initial: 3,
      min: 0,
      max: 10,
      visible: true,
      group: "Relationships",
      display: "bar",
      cardId: c.oren,
      bind: { cardId: c.oren, propId: props.orenTrust },
      description: "Starts from the Trust on Oren's card. Only your playthrough changes.",
      sort: 3,
    },
  };

  const S = (id: string, chapterId: string, title: string, x: number, y: number, extra: Partial<StoryScene> = {}): StoryScene => ({ id, chapterId, title, x, y, onEnter: [], ...extra });
  const scenes: Record<string, StoryScene> = Object.fromEntries(
    [
      S("s_start", ch1, "The chart-room", 0, 0),
      S("s_astrolabe", ch1, "The brass case", 320, -170, { onEnter: [{ id: "e1", type: "give", cardId: c.astrolabe }] }),
      S("s_steps", ch1, "The lower steps", 640, 0),
      S("s_oren", ch1, "Oren's bargain", 960, 0),
      S("s_plan", ch1, "The plan", 1280, 0, { ending: { kind: "continue", title: "Chapter one: the bargain is struck" } }),
      S("s_shelf", ch2, "The basalt shelf", 1600, 0),
      S("s_aground", ch2, "Aground", 1920, 200, { onEnter: [{ id: "e2", type: "setProp", cardId: c.grayharrow, propId: props.grayStatus, value: "Alarm raised" }] }),
      S("s_rescue", ch2, "Oren's oar", 2240, 120),
      S("s_through", ch2, "Through the gap", 2240, -120),
      S("s_good", ch2, "The Open Harbour", 2560, -240, {
        ending: { kind: "good", title: "The Open Harbour" },
        onEnter: [
          { id: "e3", type: "setProp", cardId: c.grayharrow, propId: props.grayStatus, value: "Open" },
          { id: "e4", type: "setProp", cardId: c.grayharrow, propId: props.grayRuler, value: c.tide },
          { id: "e5", type: "reveal", cardId: c.tide },
        ],
      }),
      S("s_neutral", ch2, "One Crossing", 2560, -40, { ending: { kind: "neutral", title: "One Crossing" } }),
      S("s_taken", ch2, "Taken by the Tide", 2240, 360, { ending: { kind: "bad", title: "Taken by the Tide" } }),
    ].map((s) => [s.id, s]),
  );

  let sort = 0;
  const C = (id: string, sceneId: string, label: string, target: string | null, extra: Partial<StoryChoice> = {}): StoryChoice => ({
    id,
    sceneId,
    sort: ++sort,
    kind: "choice",
    label,
    target,
    effects: [],
    ...extra,
  });
  const add = (varId: string, amount: number, id: string): Effect => ({ id, type: "add", varId, amount });
  const trustAtLeast = (n: number, id: string): ConditionGroup => ({ mode: "all", items: [{ id, ref: { kind: "var", varId: V.trust }, op: "gte", value: n }] });

  const choices: Record<string, StoryChoice> = Object.fromEntries(
    [
      C("c_steps", "s_start", "Go down to the lower steps", "s_steps"),
      C("c_case", "s_start", "Open the brass case on the chart table", "s_astrolabe", { once: true }),
      C("c_case_steps", "s_astrolabe", "Pocket it and go down to the steps", "s_steps"),
      C("c_name", "s_steps", "Tell him your name", "s_oren", { kind: "input", input: { varId: V.name, placeholder: "Your name", maxLength: 40 } }),
      C("c_show_chart", "s_oren", "Unroll the chart for him", "s_plan", { effects: [add(V.trust, 2, "e6")] }),
      C("c_hide_chart", "s_oren", "Keep the chart rolled tight", "s_plan", { effects: [add(V.trust, -1, "e7"), add(V.nerve, 1, "e8")] }),
      C("c_show_astro", "s_oren", "Show him where the astrolabe points", "s_plan", {
        conditions: { mode: "all", items: [{ id: "k1", ref: { kind: "item", cardId: c.astrolabe }, op: "is" }] },
        showWhenLocked: true,
        lockedHint: "You'd need something from the chart-room.",
        effects: [add(V.trust, 1, "e9"), { id: "e10", type: "reveal", cardId: c.spire }],
      }),
      C("c_wait", "s_plan", "Wait for low tide", "s_shelf"),
      C("c_read_tide", "s_shelf", "Read the tide yourself", "s_through", {
        kind: "check",
        effects: [add(V.nerve, 1, "e11")],
        check: { varId: V.nerve, formula: "d20", dc: 12, failTarget: "s_aground", failEffects: [add(V.trust, -1, "e12")] },
      }),
      C("c_oren_steers", "s_shelf", "Hand Oren the tiller", "s_through", {
        conditions: trustAtLeast(5, "k2"),
        showWhenLocked: true,
        lockedHint: "Oren doesn't trust you with his life yet.",
        effects: [add(V.trust, 1, "e13")],
      }),
      C("c_auto_rescue", "s_aground", "Oren hauls you off the rocks", "s_rescue", { kind: "auto", conditions: trustAtLeast(3, "k3") }),
      C("c_auto_taken", "s_aground", "Nobody comes", "s_taken", { kind: "auto" }),
      C("c_row", "s_rescue", "Row for the gap", "s_through"),
      C("c_burn", "s_through", "Burn the chart, as you promised", "s_neutral"),
      C("c_give", "s_through", "Give Oren the chart — and the astrolabe", "s_good", {
        conditions: {
          mode: "all",
          items: [
            { id: "k4", ref: { kind: "var", varId: V.trust }, op: "gte", value: 4 },
            { id: "k5", ref: { kind: "item", cardId: c.astrolabe }, op: "is" },
          ],
        },
        showWhenLocked: true,
        lockedHint: "Only if Oren trusts you — and you carry the astrolabe.",
        effects: [{ id: "e14", type: "take", cardId: c.astrolabe }],
      }),
    ].map((x) => [x.id, x]),
  );

  const texts: Record<string, N> = {
    s_start: doc(
      p("The boom closed at dusk, as it always did, and the whole harbour of ", m(c.grayharrow, "Grayharrow"), " seemed to exhale."),
      p("You stand at the chart-room window with ink drying on your fingers. Out past the chain, three skiffs wait with their lanterns hooded."),
      p("In an hour the water will drop far enough to show the old basalt shelf — and a small boat could slip over it, if someone guided it."),
    ),
    s_astrolabe: doc(
      p("The case opens with a sigh of old leather. Inside lies ", m(c.astrolabe, "the Ember Astrolabe"), ", its needle trembling."),
      p("It does not point north. It points, stubbornly, at the red light of ", m(c.spire, "Emberfall Spire"), "."),
    ),
    s_steps: doc(
      p("You find ", m(c.oren, "Oren Duskmere"), " on the lower steps, where the Lantern priests leave their spent wicks."),
      p("“You're the one who draws the Council's maps,” he says, without turning. “I'd like to know who I'm trusting with three boats.”"),
    ),
    s_oren: doc(
      p("“{{Your name}},” Oren repeats, tasting it. “All right, {{Your name}}. You've drawn it, then. The shelf.”"),
      p("It isn't a question. Behind him the skiffs knock softly against the pilings."),
      cond(
        { mode: "all", items: [{ id: "k6", ref: { kind: "item", cardId: c.astrolabe }, op: "is" }] },
        p(it("The astrolabe is heavy in your pocket. Its needle has not stopped shivering since you left the chart-room.")),
      ),
    ),
    s_plan: doc(
      p("You agree on the only plan there is: wait for the lowest water, then cross the shelf with the lanterns out."),
      p("Oren's trust in you: {{Oren's trust}} out of 10. Your nerve: {{Nerve}}."),
    ),
    s_shelf: doc(
      p("The tide goes out like a held breath. Black rock shows through the water, slick and close."),
      cond({ mode: "all", items: [{ id: "k7", ref: { kind: "var", varId: V.trust }, op: "gte", value: 5 }] }, p("Oren sits by the tiller, watching you rather than the water. He is waiting for you to ask.")),
      cond({ mode: "all", items: [{ id: "k8", ref: { kind: "var", varId: V.trust }, op: "lt", value: 5 }] }, p("Oren keeps one hand on the tiller and one eye on you.")),
      p("Somewhere beneath the hull is the gap in the shelf you drew in pencil. Somewhere."),
    ),
    s_aground: doc(
      p("Rock bites the keel. The skiff lurches, and on the Boom Towers the braziers flare one after another."),
      p("Grayharrow is {{Grayharrow.Status}}."),
    ),
    s_rescue: doc(p("An oar blade slams against the rock beside you. Oren leans on it with his whole weight, cursing, and the skiff slides free.")),
    s_through: doc(
      p("The shelf falls away beneath you and the water turns deep and quiet. Behind, the three skiffs follow your wake through the gap."),
      p("The chart is still rolled in your coat."),
    ),
    s_good: doc(
      p("Oren takes the chart and the astrolabe as if they might burn him. By the next new moon, ", m(c.tide, "the Tidebreakers"), " have a hundred boats that know the way."),
      p("The boom never closes again. Grayharrow is {{Grayharrow.Status}}, and its ruler is {{Grayharrow.Ruler}}."),
    ),
    s_neutral: doc(p("You feed the chart to a lantern flame, a corner at a time. One crossing — that was the promise. The three skiffs are safe. The rest will have to wait for another mapwright.")),
    s_taken: doc(p("Nobody reaches you in time. The Council's patrol boat comes alongside with its lanterns unhooded, and the chart goes into a sealed box with your name on it.")),
  };

  return {
    scenes,
    choices,
    variables,
    texts,
    settings: { startSceneId: "s_start", allowRewind: true, showOdds: true, autoReveal: true, choiceStats: true },
    chapters: [
      { id: ch1, title: "The Chart-Room" },
      { id: ch2, title: "The Crossing" },
    ],
  };
}
