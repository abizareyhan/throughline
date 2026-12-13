// Interactive stories in several content languages (isomorphic, no React / Yjs).
//
// Editor (the story-flow Y.Doc) — per-language twins next to the default language:
//   scene text      fragment `scene:<id>` → `scene:<id>@<lang>`
//   scene           scene.i18n.<lang>    = { title?, endingTitle? }          (endingTitle ↔ scene.ending.title)
//   choice          choice.i18n.<lang>   = { label?, lockedHint?, placeholder? } (placeholder ↔ choice.input.placeholder)
//   variable        variable.i18n.<lang> = { name?, description?, group? }
//   chapter titles  chapters.i18n (SQL)  = { <lang>: { title } }
// Published (`stories.published_flow`): the graph WITHOUT item `i18n` maps + `i18n: { <lang>: FlowTranslation }`
// (sanitised: secrets stripped, only the world's enabled languages).
// Readers: `localizeFlow(published, lang)` → the same shape with texts / titles / labels swapped, so ids,
// conditions, effects and saves are unaffected. Variables keep their default-language name as an alias so
// `{{tokens}}` written in either language resolve.
import { hasTiptapContent } from "~/i18n/content";
import type { FlowTranslation, PublishedFlow, StoryChoice, StoryGraph, StoryScene, StoryVariable } from "./types";

const str = (v: unknown): string | undefined => (typeof v === "string" && v.trim() ? v : undefined);

type Items = { scenes: Record<string, StoryScene>; choices: Record<string, StoryChoice>; variables: Record<string, StoryVariable> };

/** The structured translations carried by the items' `i18n` maps, per language (empty parts dropped). */
export function itemTranslations(core: Items, langs: string[]): Record<string, FlowTranslation> {
  const out: Record<string, FlowTranslation> = {};
  for (const lang of langs) {
    const tr: FlowTranslation = {};
    for (const s of Object.values(core.scenes ?? {})) {
      const x = s?.i18n?.[lang];
      const title = str(x?.title);
      const endingTitle = s.ending ? str(x?.endingTitle) : undefined;
      if (title || endingTitle) (tr.scenes ??= {})[s.id] = { ...(title ? { title } : {}), ...(endingTitle ? { endingTitle } : {}) };
    }
    for (const c of Object.values(core.choices ?? {})) {
      const x = c?.i18n?.[lang];
      const label = str(x?.label);
      const lockedHint = str(x?.lockedHint);
      const placeholder = c.kind === "input" ? str(x?.placeholder) : undefined;
      if (label || lockedHint || placeholder) (tr.choices ??= {})[c.id] = { ...(label ? { label } : {}), ...(lockedHint ? { lockedHint } : {}), ...(placeholder ? { placeholder } : {}) };
    }
    for (const v of Object.values(core.variables ?? {})) {
      const x = v?.i18n?.[lang];
      const name = str(x?.name);
      const description = str(x?.description);
      const group = str(x?.group);
      if (name || description || group) (tr.variables ??= {})[v.id] = { ...(name ? { name } : {}), ...(description ? { description } : {}), ...(group ? { group } : {}) };
    }
    out[lang] = tr;
  }
  return out;
}

/** Items without their editor-only `i18n` maps (the published graph is language-neutral). */
export function withoutI18n<T extends { i18n?: unknown }>(items: Record<string, T>): Record<string, T> {
  const out: Record<string, T> = {};
  for (const [id, item] of Object.entries(items ?? {})) {
    if (!item || typeof item !== "object" || !("i18n" in item)) {
      out[id] = item;
      continue;
    }
    const { i18n: _drop, ...rest } = item;
    out[id] = rest as T;
  }
  return out;
}

/** Whether a translation has any content at all. */
export function translationHasContent(tr: FlowTranslation | null | undefined): boolean {
  if (!tr) return false;
  const any = (m: Record<string, Record<string, unknown>> | undefined) => Object.values(m ?? {}).some((x) => Object.values(x ?? {}).some((v) => (typeof v === "string" ? !!v.trim() : !!v)));
  return any(tr.scenes as never) || any(tr.choices as never) || any(tr.variables as never) || any(tr.chapters as never);
}

/** Languages of a published flow that have content (the default language not included). */
export function flowLanguages(flow: Pick<PublishedFlow, "i18n"> | null | undefined): string[] {
  return Object.entries(flow?.i18n ?? {})
    .filter(([, tr]) => translationHasContent(tr))
    .map(([lang]) => lang);
}

export interface LocalizedGraph {
  graph: StoryGraph;
  /** Scenes whose TEXT is still shown in the default language. */
  untranslated: string[];
  /** Scenes with text in the translation. */
  translated: number;
}

/**
 * A graph in another language: scene texts, scene / ending titles, choice labels, locked hints, input
 * placeholders, variable names / descriptions / sections and chapter titles swapped where translated.
 * Same ids and shape — the engine runs on it unchanged. `tr` null/undefined = the default language.
 */
export function localizeGraph(graph: StoryGraph, tr: FlowTranslation | null | undefined): LocalizedGraph {
  if (!tr) return { graph, untranslated: [], translated: 0 };
  const untranslated: string[] = [];
  let translated = 0;
  const scenes: Record<string, StoryScene> = {};
  const texts = { ...graph.texts };
  for (const [id, s] of Object.entries(graph.scenes)) {
    const x = tr.scenes?.[id];
    const title = str(x?.title);
    const endingTitle = str(x?.endingTitle);
    scenes[id] = title || (endingTitle && s.ending) ? { ...s, ...(title ? { title } : {}), ...(s.ending && endingTitle ? { ending: { ...s.ending, title: endingTitle } } : {}) } : s;
    if (x?.doc && hasTiptapContent(x.doc)) {
      texts[id] = x.doc;
      translated++;
    } else if (hasTiptapContent(graph.texts[id])) untranslated.push(id);
  }
  const choices: Record<string, StoryChoice> = {};
  for (const [id, c] of Object.entries(graph.choices)) {
    const x = tr.choices?.[id];
    const label = str(x?.label);
    const lockedHint = str(x?.lockedHint);
    const placeholder = str(x?.placeholder);
    choices[id] =
      label || lockedHint || (placeholder && c.input)
        ? { ...c, ...(label ? { label } : {}), ...(lockedHint ? { lockedHint } : {}), ...(placeholder && c.input ? { input: { ...c.input, placeholder } } : {}) }
        : c;
  }
  const variables: Record<string, StoryVariable> = {};
  for (const [id, v] of Object.entries(graph.variables)) {
    const x = tr.variables?.[id];
    const name = str(x?.name);
    const description = str(x?.description);
    const group = str(x?.group);
    variables[id] =
      name || description || group
        ? {
            ...v,
            ...(name && name !== v.name ? { name, aliases: [v.name, ...(v.aliases ?? [])] } : {}),
            ...(description ? { description } : {}),
            ...(group ? { group } : {}),
          }
        : v;
  }
  const chapters = graph.chapters.map((c) => {
    const title = str(tr.chapters?.[c.id]?.title);
    return title ? { ...c, title } : c;
  });
  return { graph: { ...graph, scenes, choices, variables, texts, chapters }, untranslated, translated };
}

/**
 * A published flow for one reader language — same shape, `i18n` removed (only this language ships to the
 * browser). `state`: how much of the story exists in `lang` ("full" when it's the default language).
 */
export function localizeFlow(published: PublishedFlow, lang: string | null | undefined, defaultLang?: string) {
  const { i18n, ...rest } = published;
  const base: PublishedFlow = rest;
  const tr = lang && lang !== defaultLang ? i18n?.[lang] : undefined;
  if (!lang || lang === defaultLang) return { flow: base, untranslated: [] as string[], state: "full" as const };
  if (!tr || !translationHasContent(tr)) return { flow: base, untranslated: [] as string[], state: "none" as const };
  const r = localizeGraph(published.graph, tr);
  const state = r.untranslated.length === 0 ? ("full" as const) : r.translated === 0 && !tr.choices && !tr.scenes ? ("none" as const) : ("partial" as const);
  return { flow: { ...base, graph: r.graph }, untranslated: r.untranslated, state };
}
