// Engine self-test. Run: npx tsx app/features/story/engine.selftest.ts
import assert from "node:assert/strict";
import { demoFlow, type DemoIds } from "./demo";
import {
  allChoices,
  availableChoices,
  checkOdds,
  choose,
  deserializeSession,
  endingsOf,
  explain,
  initialState,
  interpolate,
  makeContext,
  propValue,
  renderSceneDoc,
  replayStates,
  serializeSession,
  sessionChoose,
  sessionRewind,
  startSession,
  varValue,
} from "./engine";
import { localizeFlow } from "./i18n";
import { validateFlow } from "./validate";
import type { CardSnap, PlayState, PublishedFlow, TiptapJSON } from "./types";

const ids: DemoIds = {
  chapters: ["ch1", "ch2"],
  cards: { maelis: "maelis", oren: "oren", grayharrow: "gray", astrolabe: "astro", tide: "tide", spire: "spire", council: "council" },
  props: { orenTrust: "p_trust", grayStatus: "p_status", grayRuler: "p_ruler" },
};
const card = (id: string, title: string, properties: CardSnap["properties"] = [], extra: Partial<CardSnap> = {}): CardSnap => ({
  id,
  title,
  aliases: [],
  typeName: null,
  icon: "file",
  color: "#999",
  coverUrl: null,
  properties,
  summary: null,
  ...extra,
});
const cards: Record<string, CardSnap> = {
  oren: card("oren", "Oren Duskmere", [{ id: "p_trust", name: "Trust", kind: "number", value: 4 }], { aliases: ["Oren"] }),
  gray: card("gray", "Grayharrow", [
    { id: "p_status", name: "Status", kind: "select", value: "Guarded", options: ["Guarded", "Alarm raised", "Open"] },
    { id: "p_ruler", name: "Ruler", kind: "card", value: "council" },
  ], { refs: { council: "The Salt Council", tide: "The Tidebreakers" } }),
  astro: card("astro", "The Ember Astrolabe"),
  tide: card("tide", "The Tidebreakers"),
  spire: card("spire", "Emberfall Spire"),
  council: card("council", "The Salt Council"),
};

const graph = demoFlow(ids);
const ctx = makeContext(graph, cards);
const textOf = (d: TiptapJSON): string => (d.type === "text" ? (d.text ?? "") : (d.content ?? []).map(textOf).join(d.type === "doc" ? "\n" : ""));
let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  ✓ ${name}`);
};

console.log("story engine");

test("validation: demo story has no errors", () => {
  const issues = validateFlow(graph, cards);
  const errors = issues.filter((i) => i.level === "error");
  assert.deepEqual(errors, [], JSON.stringify(errors, null, 2));
  assert.ok(!issues.some((i) => /can't be reached/.test(i.message)), "every scene reachable");
});

test("bound variable starts from the card's property", () => {
  const { state } = initialState(ctx, { seed: 1 });
  assert.equal(varValue(ctx, state, "v_trust"), 4);
  assert.equal(propValue(ctx, state, "oren", "p_trust"), 4, "card property reads through the bound variable");
  assert.equal(state.sceneId, "s_start");
  assert.ok(state.revealed.includes("gray"), "mentioned cards are auto-revealed");
});

test("hidden card falls back to the variable's own start value", () => {
  const { oren: _drop, ...noOren } = cards;
  const c2 = makeContext(graph, noOren);
  assert.equal(varValue(c2, initialState(c2).state, "v_trust"), 3);
});

test("locked choices are shown greyed; once-choices disappear", () => {
  let s = initialState(ctx, { seed: 1 }).state;
  assert.deepEqual(availableChoices(ctx, s).map((o) => o.choice.id), ["c_steps", "c_case"]);
  s = choose(ctx, s, "c_case").state;
  assert.ok(s.items.includes("astro"), "on-enter effect gave the item");
  s = choose(ctx, s, "c_case_steps").state;
  s = choose(ctx, s, "c_name", { input: "  Wren  " }).state;
  assert.equal(varValue(ctx, s, "v_name"), "Wren");
  assert.match(textOf(renderSceneDoc(ctx, s, "s_oren")), /“Wren,” Oren repeats/);
  assert.match(textOf(renderSceneDoc(ctx, s, "s_oren")), /astrolabe is heavy/, "conditional section shown when carrying the item");
  const opts = availableChoices(ctx, s);
  assert.ok(opts.find((o) => o.choice.id === "c_show_astro")?.available);
});

test("conditional section hidden, locked choice explained", () => {
  let s = initialState(ctx, { seed: 1 }).state;
  s = choose(ctx, s, "c_steps").state;
  s = choose(ctx, s, "c_name", { input: "Ash" }).state;
  assert.doesNotMatch(textOf(renderSceneDoc(ctx, s, "s_oren")), /astrolabe/);
  const locked = allChoices(ctx, s).find((o) => o.choice.id === "c_show_astro")!;
  assert.equal(locked.available, false);
  assert.equal(locked.visible, true);
  assert.equal(explain(ctx, s, locked.choice.conditions)[0].pass, false);
  assert.throws(() => choose(ctx, s, "c_show_astro"), /locked/);
});

test("effects clamp to the variable range and report deltas", () => {
  let s = initialState(ctx, { seed: 1, sceneId: "s_oren", vars: { v_trust: 9 } }).state;
  const r = choose(ctx, s, "c_show_chart");
  assert.equal(varValue(ctx, r.state, "v_trust"), 10, "clamped at max 10");
  assert.equal(r.changes.find((c) => c.key === "v_trust")?.delta, 1);
  s = r.state;
  assert.equal(s.sceneId, "s_plan");
  assert.match(interpolate(ctx, s, "{{Oren's trust}}/10 · {{Oren Duskmere.Trust}} · {{nerve}} · {{Unknown thing}}"), /^10\/10 · 10 · 2 · \{\{Unknown thing\}\}$/);
});

test("continue-endings are milestones, real endings stop the story", () => {
  const s = initialState(ctx, { sceneId: "s_plan" }).state;
  assert.equal(s.ended, null);
  assert.equal(availableChoices(ctx, s).length, 1);
  const e = initialState(ctx, { sceneId: "s_neutral" }).state;
  assert.equal(e.ended?.kind, "neutral");
  assert.equal(availableChoices(ctx, e).length, 0);
  assert.deepEqual(endingsOf(graph).map((x) => x.id).sort(), ["s_good", "s_neutral", "s_taken"]);
});

test("check odds", () => {
  assert.equal(checkOdds("d20", 2, 12), 0.55);
  assert.equal(checkOdds("2d6", 0, 7), 21 / 36);
  assert.equal(checkOdds("chance", 3, 3), 0.5);
  assert.equal(checkOdds("chance", 20, 0), 0.95);
  assert.equal(checkOdds("threshold", 4, 5), 0);
});

test("stat checks are deterministic for a seed and route success / failure", () => {
  const run = (seed: number) => {
    const s = initialState(ctx, { seed, sceneId: "s_shelf" }).state;
    return choose(ctx, s, "c_read_tide");
  };
  const a = run(42);
  const b = run(42);
  assert.deepEqual(a.step.roll, b.step.roll, "same seed → same roll");
  let sawSuccess = false;
  let sawFail = false;
  for (let seed = 1; seed < 60 && !(sawSuccess && sawFail); seed++) {
    const r = run(seed);
    if (r.step.roll!.success) {
      sawSuccess = true;
      assert.equal(r.state.sceneId, "s_through");
      assert.equal(varValue(ctx, r.state, "v_nerve"), 3, "success effect");
    } else {
      sawFail = true;
      // Failure effects (trust 4 → 3) then the aground scene's auto redirect (trust ≥ 3 → rescue).
      assert.equal(r.state.sceneId, "s_rescue");
      assert.equal(propValue(ctx, r.state, "gray", "p_status"), "Alarm raised", "place property changed on enter");
      assert.equal(cards.gray.properties[0].value, "Guarded", "the world's card is untouched");
      assert.ok(r.state.steps.some((st) => st.auto), "auto redirect recorded");
    }
  }
  assert.ok(sawSuccess && sawFail, "both outcomes occur across seeds");
});

test("auto redirect falls through to the unconditional one", () => {
  const s = initialState(ctx, { sceneId: "s_aground", vars: { v_trust: 1 } }).state;
  assert.equal(s.sceneId, "s_taken");
  assert.equal(s.ended?.kind, "bad");
});

test("full good-ending path with card property changes", () => {
  let session = startSession(ctx, { seed: 7 });
  for (const [id, input] of [["c_case"], ["c_case_steps"], ["c_name", "Wren"], ["c_show_astro"], ["c_wait"]] as Array<[string, string?]>) {
    session = sessionChoose(ctx, session, id, { input }).session;
  }
  assert.equal(varValue(ctx, session.state, "v_trust"), 5);
  session = sessionChoose(ctx, session, "c_oren_steers").session;
  assert.equal(session.state.sceneId, "s_through");
  const r = sessionChoose(ctx, session, "c_give");
  const s: PlayState = r.session.state;
  assert.equal(s.ended?.kind, "good");
  assert.equal(propValue(ctx, s, "gray", "p_status"), "Open");
  assert.match(textOf(renderSceneDoc(ctx, s, "s_good")), /Grayharrow is Open, and its ruler is The Tidebreakers\./);
  assert.ok(!s.items.includes("astro"), "item taken");
  assert.ok(s.revealed.includes("tide"));

  // Replay reproduces the state at every step (past scenes render as they were read).
  const states = replayStates(ctx, s)!;
  assert.ok(states, "path replays");
  assert.equal(states.length, s.steps.length);
  states.forEach((st, i) => assert.equal(st.sceneId, s.steps[i].sceneId));
  const atOren = states.findIndex((st) => st.sceneId === "s_oren");
  assert.equal(varValue(ctx, states[atOren], "v_trust"), 4, "trust as it was when Oren's scene was read");
  assert.match(textOf(renderSceneDoc(ctx, states[atOren], "s_oren")), /Wren/);

  // Rewind + save/load
  const back = sessionRewind(r.session);
  assert.equal(back.state.sceneId, "s_through");
  const restored = deserializeSession(ctx, serializeSession(r.session))!;
  assert.deepEqual(restored.state, JSON.parse(JSON.stringify(s)));
  assert.equal(restored.past.length, r.session.past.length);
  assert.equal(deserializeSession(ctx, "{nope"), null);
});

test("localizeFlow: same ids, translated texts / labels, tokens in both languages, saves carry over", () => {
  const para = (text: string): TiptapJSON => ({ type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text }] }] });
  const published: PublishedFlow = {
    v: 1,
    graph,
    cards,
    publishedAt: "",
    i18n: {
      id: {
        scenes: { s_start: { title: "Ruang peta", doc: para("Kepercayaan: {{Kepercayaan Oren}} / {{Oren's trust}}") }, s_good: { endingTitle: "Pelabuhan Terbuka" } },
        choices: { c_steps: { label: "Turun ke tangga" }, c_name: { placeholder: "Nama Anda" } },
        variables: { v_trust: { name: "Kepercayaan Oren", group: "Hubungan" } },
        chapters: { ch1: { title: "Ruang Peta" } },
      },
    },
  };
  const def = localizeFlow(published, "en", "en");
  assert.equal(def.state, "full");
  assert.equal(def.flow.i18n, undefined, "only the reader's language ships");
  assert.equal(def.flow.graph, graph);
  assert.equal(localizeFlow({ ...published, i18n: {} }, "id", "en").state, "none");

  const loc = localizeFlow(published, "id", "en");
  assert.equal(loc.state, "partial");
  assert.ok(loc.untranslated.includes("s_steps") && !loc.untranslated.includes("s_start"));
  const g2 = loc.flow.graph;
  assert.deepEqual(Object.keys(g2.scenes).sort(), Object.keys(graph.scenes).sort(), "same scene ids");
  assert.equal(g2.scenes.s_start.title, "Ruang peta");
  assert.equal(g2.scenes.s_good.ending?.title, "Pelabuhan Terbuka");
  assert.equal(g2.choices.c_steps.label, "Turun ke tangga");
  assert.equal(g2.choices.c_steps.target, graph.choices.c_steps.target, "targets untouched");
  assert.deepEqual(g2.choices.c_show_astro.conditions, graph.choices.c_show_astro.conditions, "conditions untouched");
  assert.equal(g2.choices.c_name.input?.placeholder, "Nama Anda");
  assert.equal(g2.variables.v_trust.name, "Kepercayaan Oren");
  if (graph.chapters.some((c) => c.id === "ch1")) assert.equal(g2.chapters.find((c) => c.id === "ch1")?.title, "Ruang Peta");

  const c2 = makeContext(g2, cards);
  const s = initialState(c2, { seed: 1 }).state;
  assert.equal(textOf(renderSceneDoc(c2, s, "s_start")), "Kepercayaan: 4 / 4", "translated and original variable names both resolve");
  // A save made in English loads in Indonesian (ids only) and offers the same choices.
  const a = sessionChoose(ctx, startSession(ctx, { seed: 3 }), "c_case").session;
  const b = deserializeSession(c2, serializeSession(a))!;
  assert.equal(b.state.sceneId, a.state.sceneId);
  assert.deepEqual(allChoices(c2, b.state).map((o) => o.choice.id), allChoices(ctx, a.state).map((o) => o.choice.id));
});

console.log(`\n${passed} passed`);
