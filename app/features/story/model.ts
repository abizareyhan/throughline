// Client-side model of a story flow: Yjs collections, mutations and a live StoryGraph snapshot.
import { yXmlFragmentToProsemirrorJSON } from "@tiptap/y-tiptap";
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import * as Y from "yjs";
import { useYCollection, useYMapValue, type CollabHandle } from "~/collab/client";
import { hasTiptapContent } from "~/i18n/content";
import { newId } from "~/lib/ids";
import { itemTranslations } from "./i18n";
import { sceneField } from "./schema";
import type { CardSnap, FlowChapter, FlowSettings, FlowTranslation, StoryChoice, StoryGraph, StoryScene, StoryVariable, TiptapJSON } from "./types";

export const DEFAULT_SETTINGS: FlowSettings = { startSceneId: null, allowRewind: true, showOdds: true, autoReveal: true, choiceStats: false };
const EMPTY_DOC: TiptapJSON = { type: "doc", content: [{ type: "paragraph" }] };

export { CHAPTER_COLORS, ENDING_META } from "./meta";

/** Bumps (throttled) whenever the Y.Doc changes — scene text included. */
export function useDocVersion(collab: CollabHandle | null, ms = 400) {
  const [v, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!collab) return;
    let t: ReturnType<typeof setTimeout> | null = null;
    const h = () => {
      if (t) return;
      t = setTimeout(() => {
        t = null;
        bump();
      }, ms);
    };
    collab.ydoc.on("update", h);
    return () => {
      collab.ydoc.off("update", h);
      if (t) clearTimeout(t);
    };
  }, [collab, ms]);
  return v;
}

/** A scene's text (TipTap JSON); `lang` = a translation (`scene:<id>@<lang>`), omitted = the default language. */
export function sceneText(ydoc: Y.Doc, sceneId: string, lang?: string | null): TiptapJSON {
  try {
    const field = lang ? `${sceneField(sceneId)}@${lang}` : sceneField(sceneId);
    const json = yXmlFragmentToProsemirrorJSON(ydoc.getXmlFragment(field)) as TiptapJSON;
    return json?.content?.length ? json : EMPTY_DOC;
  } catch {
    return EMPTY_DOC;
  }
}

/** Translated scene texts of the live doc: { <lang>: { <sceneId>: doc } } (scenes with content only). */
export function translatedTexts(ydoc: Y.Doc, sceneIds: string[], langs: string[]) {
  const out: Record<string, Record<string, TiptapJSON>> = {};
  for (const lang of langs) {
    const m: Record<string, TiptapJSON> = {};
    for (const id of sceneIds) {
      const d = sceneText(ydoc, id, lang);
      if (hasTiptapContent(d)) m[id] = d;
    }
    out[lang] = m;
  }
  return out;
}

/**
 * The live translation of a story flow in one language — what its readers would get (texts from the
 * `@lang` fragments, titles / labels / names from the items' `i18n`, chapter titles from Manuscript).
 */
export function liveFlowTranslation(ydoc: Y.Doc, graph: StoryGraph, lang: string, chapters: Array<{ id: string; i18n?: Record<string, { title?: string } | undefined> }>): FlowTranslation {
  const tr: FlowTranslation = itemTranslations(graph, [lang])[lang] ?? {};
  for (const id of Object.keys(graph.scenes)) {
    const doc = sceneText(ydoc, id, lang);
    if (hasTiptapContent(doc)) (tr.scenes ??= {})[id] = { ...(tr.scenes?.[id] ?? {}), doc };
  }
  for (const c of chapters) {
    const title = c.i18n?.[lang]?.title?.trim();
    if (title) (tr.chapters ??= {})[c.id] = { title };
  }
  return tr;
}

export function plainText(doc: TiptapJSON | null | undefined): string {
  if (!doc) return "";
  if (doc.type === "text") return doc.text ?? "";
  if (doc.type === "mention") return String(doc.attrs?.label ?? "");
  const inner = (doc.content ?? []).map(plainText).join(doc.type === "doc" || doc.type === "storyCondition" ? " " : "");
  return inner;
}

export function useFlow(collab: CollabHandle | null, chapters: FlowChapter[]) {
  const scenes = useYCollection<StoryScene>(collab, "scenes");
  const choices = useYCollection<StoryChoice>(collab, "choices");
  const variables = useYCollection<StoryVariable>(collab, "variables");
  const [rawSettings, setRawSettings] = useYMapValue<FlowSettings | null>(collab?.data, "settings", null);
  const settings = useMemo(() => ({ ...DEFAULT_SETTINGS, ...(rawSettings ?? {}) }), [rawSettings]);
  const version = useDocVersion(collab);
  const readOnly = !collab || collab.readOnly;

  const setSettings = useCallback((patch: Partial<FlowSettings>) => setRawSettings({ ...settings, ...patch }), [settings, setRawSettings]);

  const choicesOf = useCallback(
    (sceneId: string) => choices.items.filter((c) => c.sceneId === sceneId).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
    [choices.items],
  );

  const addScene = useCallback(
    (init: Partial<StoryScene> = {}) => {
      const id = newId();
      const { id: _ignore, ...rest } = init;
      scenes.set({ onEnter: [], ...rest, id, chapterId: rest.chapterId !== undefined ? rest.chapterId : (chapters[0]?.id ?? null), title: rest.title ?? "New scene", x: Math.round(rest.x ?? 0), y: Math.round(rest.y ?? 0) });
      if (!settings.startSceneId || !scenes.byId[settings.startSceneId]) setSettings({ startSceneId: id });
      return id;
    },
    [scenes, chapters, settings.startSceneId, setSettings],
  );

  const addChoice = useCallback(
    (sceneId: string, init: Partial<StoryChoice> = {}) => {
      const id = newId();
      const sort = Math.max(0, ...choicesOf(sceneId).map((c) => c.sort ?? 0)) + 1;
      const { id: _i, sceneId: _s, ...rest } = init;
      choices.set({ sort, kind: "choice", label: "", target: null, effects: [], ...rest, id, sceneId });
      return id;
    },
    [choices, choicesOf],
  );

  const removeChoice = useCallback(
    (id: string) => {
      collab?.ydoc.transact(() => {
        choices.remove(id);
        for (const s of scenes.items) if (s.timer?.choiceId === id) scenes.update(s.id, { timer: { ...s.timer, choiceId: null } });
      });
    },
    [collab, choices, scenes],
  );

  const removeScene = useCallback(
    (id: string) => {
      if (!collab) return;
      collab.ydoc.transact(() => {
        for (const c of choices.items) {
          if (c.sceneId === id) choices.remove(c.id);
          else {
            const patch: Partial<StoryChoice> = {};
            if (c.target === id) patch.target = null;
            if (c.check?.failTarget === id) patch.check = { ...c.check, failTarget: null };
            if (Object.keys(patch).length) choices.update(c.id, patch);
          }
        }
        scenes.remove(id);
        const frag = collab.ydoc.getXmlFragment(sceneField(id));
        if (frag.length) frag.delete(0, frag.length);
        if (settings.startSceneId === id) setRawSettings({ ...settings, startSceneId: scenes.items.find((s) => s.id !== id)?.id ?? null });
      });
    },
    [collab, choices, scenes, settings, setRawSettings],
  );

  const duplicateScene = useCallback(
    (id: string) => {
      const src = scenes.byId[id];
      if (!src || !collab) return null;
      const copy = addScene({ ...src, title: `${src.title} (copy)`, x: src.x + 40, y: src.y + 60, ending: src.ending ?? null });
      const from = collab.ydoc.getXmlFragment(sceneField(id));
      const to = collab.ydoc.getXmlFragment(sceneField(copy));
      collab.ydoc.transact(() => to.insert(0, from.toArray().map((n) => (n as Y.XmlElement).clone())));
      return copy;
    },
    [scenes.byId, collab, addScene],
  );

  const moveChoice = useCallback(
    (id: string, dir: -1 | 1) => {
      const c = choices.byId[id];
      if (!c) return;
      const list = choicesOf(c.sceneId);
      const i = list.findIndex((x) => x.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      collab?.ydoc.transact(() => {
        list.forEach((x, k) => {
          const pos = k === i ? j : k === j ? i : k;
          if ((x.sort ?? 0) !== pos + 1) choices.update(x.id, { sort: pos + 1 });
        });
      });
    },
    [choices, choicesOf, collab],
  );

  const addVariable = useCallback(
    (init: Partial<StoryVariable> = {}) => {
      const id = newId();
      const sort = Math.max(0, ...variables.items.map((v) => v.sort ?? 0)) + 1;
      const { id: _i, ...rest } = init;
      variables.set({ name: "New variable", kind: "number", initial: 0, visible: true, group: "Stats", sort, ...rest, id });
      return id;
    },
    [variables],
  );

  /** A plain StoryGraph of the live document (scene texts included). */
  const graph: StoryGraph = useMemo(() => {
    const texts: Record<string, TiptapJSON> = {};
    if (collab) for (const s of scenes.items) texts[s.id] = sceneText(collab.ydoc, s.id);
    return { scenes: scenes.byId, choices: choices.byId, variables: variables.byId, settings, texts, chapters };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collab, scenes.byId, choices.byId, variables.byId, settings, chapters, version]);

  return {
    collab,
    readOnly,
    scenes,
    choices,
    variables,
    settings,
    setSettings,
    choicesOf,
    addScene,
    removeScene,
    duplicateScene,
    addChoice,
    removeChoice,
    moveChoice,
    addVariable,
    graph,
    version,
    transact: (fn: () => void) => (collab ? collab.ydoc.transact(fn) : fn()),
  };
}

export type Flow = ReturnType<typeof useFlow>;

/** Every card of the world as the story engine sees it (hidden cards flagged). */
export function useFlowCards(worldId: string) {
  const [cards, setCards] = useState<Record<string, CardSnap>>({});
  const [loaded, setLoaded] = useState(false);
  const last = useRef(0);
  const load = useCallback(() => {
    last.current = Date.now();
    return fetch(`/api/worlds/${worldId}/manuscript?flowCards=1`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.cards) setCards(d.cards);
        setLoaded(true);
      })
      .catch(() => setLoaded(true));
  }, [worldId]);
  useEffect(() => {
    load();
    const onFocus = () => Date.now() - last.current > 10_000 && load();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [load]);
  return { cards, loaded, reload: load };
}

/** Cards as readers will see them (hidden ones dropped) — used by playtest so it matches /play. */
export function readerCards(cards: Record<string, CardSnap>) {
  return Object.fromEntries(Object.entries(cards).filter(([, c]) => !c.hidden));
}
