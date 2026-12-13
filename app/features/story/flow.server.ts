// Interactive stories (server only): the story-flow document, card snapshots, publishing and the
// public player payload. The public side reads ONLY stories.published_flow (a sanitised snapshot).
import { cardBodyFromContent } from "~/collab/cardDoc";
import { TiptapTransformer } from "@hocuspocus/transformer";
import { and, asc, eq, inArray, isNull, sql } from "drizzle-orm";
import * as Y from "yjs";
import type { DocKind, Story } from "~/db/schema";
import { db, schema } from "~/lib/db.server";
import { stripSecrets } from "~/lib/derive";
import { newId } from "~/lib/ids";
import { isPublishable, publishContext } from "~/lib/publish.server";
import type { ReaderLang, StoryI18n, TranslationState } from "~/features/manuscript/types";
import { resolveWikiLang } from "~/features/wiki/lang.server";
import { hasTiptapContent, splitLangKey, worldLanguages } from "~/i18n/content";
import { flowWordCount, mentionIdsIn } from "./engine";
import { flowLanguages, itemTranslations, localizeFlow, translationHasContent, withoutI18n } from "./i18n";
import { cardIdsOf } from "./refs";
import { sceneField, storyExtensions } from "./schema";
import type { CardSnap, CardSnapProperty, FlowSettings, FlowTranslation, PublishedFlow, StoryChoice, StoryGraph, StoryScene, StoryVariable, TiptapJSON } from "./types";

export const FLOW_KIND = "storyflow" as string as DocKind;
const D = schema.documents;
const EMPTY_DOC: TiptapJSON = { type: "doc", content: [{ type: "paragraph" }] };
const LANG_RE = /^[a-z]{2,3}(-[a-z0-9]+)?$/i;

// ─── Y.Doc <-> graph ────────────────────────────────────────────────────────

type GraphCore = Omit<StoryGraph, "chapters"> & {
  /** Translated scene texts (`scene:<id>@<lang>`): lang → sceneId → TipTap JSON. */
  textsI18n?: Record<string, Record<string, TiptapJSON>>;
};

/** A fresh Y.Doc holding a whole graph (used to create / seed story-flow documents). */
export function buildFlowYDoc(graph: Partial<GraphCore>, title = "Story flow"): Y.Doc {
  const ydoc = new Y.Doc();
  const extensions = storyExtensions({ collaborative: true });
  ydoc.transact(() => {
    ydoc.getMap("meta").set("title", title);
    const data = ydoc.getMap("data");
    for (const key of ["scenes", "choices", "variables"] as const) {
      const col = new Y.Map<unknown>();
      data.set(key, col);
      for (const [id, item] of Object.entries(graph[key] ?? {})) col.set(id, item);
    }
    data.set("settings", graph.settings ?? { startSceneId: null });
  });
  for (const [id, json] of Object.entries(graph.texts ?? {})) {
    const incoming = TiptapTransformer.toYdoc(json?.type === "doc" ? json : EMPTY_DOC, sceneField(id), extensions);
    Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(incoming));
  }
  for (const [lang, texts] of Object.entries(graph.textsI18n ?? {})) {
    if (!LANG_RE.test(lang)) continue;
    for (const [id, json] of Object.entries(texts ?? {})) {
      if (json?.type !== "doc") continue;
      const incoming = TiptapTransformer.toYdoc(json, `${sceneField(id)}@${lang}`, extensions);
      Y.applyUpdate(ydoc, Y.encodeStateAsUpdate(incoming));
    }
  }
  return ydoc;
}

/** Read the graph (with scene texts) from a stored story-flow row. */
export function graphFromRow(row: { yState: Uint8Array | null; content: Record<string, unknown> }): GraphCore {
  const ydoc = new Y.Doc();
  let data: Record<string, any> = row.content ?? {};
  if (row.yState && row.yState.length > 2) {
    Y.applyUpdate(ydoc, row.yState);
    data = ydoc.getMap("data").toJSON();
  }
  const scenes = (data.scenes ?? {}) as Record<string, StoryScene>;
  const hasY = !!row.yState && row.yState.length > 2;
  const texts: Record<string, TiptapJSON> = {};
  for (const id of Object.keys(scenes)) {
    const json = hasY ? TiptapTransformer.fromYdoc(ydoc, sceneField(id)) : null;
    texts[id] = json && json.type === "doc" ? json : EMPTY_DOC;
  }
  // Translations: every `scene:<id>@<lang>` fragment with content.
  const textsI18n: Record<string, Record<string, TiptapJSON>> = {};
  if (hasY)
    for (const name of [...ydoc.share.keys()]) {
      const { base, lang } = splitLangKey(name);
      if (!lang || !base.startsWith("scene:") || !scenes[base.slice(6)]) continue;
      const json = TiptapTransformer.fromYdoc(ydoc, name) as TiptapJSON | null;
      if (json?.type === "doc" && hasTiptapContent(json)) (textsI18n[lang] ??= {})[base.slice(6)] = json;
    }
  return {
    scenes,
    choices: (data.choices ?? {}) as Record<string, StoryChoice>,
    variables: (data.variables ?? {}) as Record<string, StoryVariable>,
    settings: (data.settings ?? { startSceneId: null }) as FlowSettings,
    texts,
    textsI18n,
  };
}

export async function getFlowRow(worldId: string, story: Pick<Story, "id" | "flowDocId">) {
  if (!story.flowDocId) return null;
  const row = await db.query.documents.findFirst({ where: and(eq(D.id, story.flowDocId), eq(D.worldId, worldId)) });
  return row && (row.meta as any)?.storyId === story.id ? row : null;
}

export async function flowChapters(storyId: string) {
  return db
    .select({ id: schema.chapters.id, title: schema.chapters.title, i18n: schema.chapters.i18n })
    .from(schema.chapters)
    .where(eq(schema.chapters.storyId, storyId))
    .orderBy(asc(schema.chapters.sort), asc(schema.chapters.createdAt));
}

/** Creates the story-flow document for an interactive story (optionally from an existing graph). */
export async function createFlowDoc(opts: { worldId: string; userId: string; story: Pick<Story, "id" | "title">; graph?: Partial<GraphCore>; firstChapterId?: string | null }) {
  let graph = opts.graph;
  if (!graph) {
    const sceneId = newId();
    graph = {
      scenes: { [sceneId]: { id: sceneId, chapterId: opts.firstChapterId ?? null, title: "Opening scene", x: 0, y: 0, onEnter: [] } },
      choices: {},
      variables: {},
      settings: { startSceneId: sceneId, allowRewind: true, showOdds: true, autoReveal: true },
      texts: { [sceneId]: EMPTY_DOC },
    };
  }
  const ydoc = buildFlowYDoc(graph, `${opts.story.title} · story flow`);
  const id = newId();
  await db.insert(D).values({
    id,
    worldId: opts.worldId,
    kind: FLOW_KIND,
    title: `${opts.story.title} · story flow`,
    content: ydoc.getMap("data").toJSON(),
    yState: Y.encodeStateAsUpdate(ydoc),
    meta: { storyId: opts.story.id },
    hidden: true,
    createdBy: opts.userId,
    updatedBy: opts.userId,
  });
  await db.update(schema.stories).set({ flowDocId: id, format: "interactive", updatedAt: new Date() }).where(eq(schema.stories.id, opts.story.id));
  return id;
}

/** Number of scenes per story-flow document (for the shelf). */
export async function sceneCounts(worldId: string, flowDocIds: string[]) {
  if (!flowDocIds.length) return new Map<string, number>();
  const rows = await db
    .select({ id: D.id, n: sql<number>`(select count(*) from jsonb_object_keys(coalesce(${D.content}->'scenes', '{}'::jsonb)))` })
    .from(D)
    .where(and(eq(D.worldId, worldId), inArray(D.id, flowDocIds)));
  return new Map(rows.map((r) => [r.id, Number(r.n)]));
}

// ─── Cards as readers see them ──────────────────────────────────────────────

export { cardIdsOf };

/**
 * Card snapshots. `forAuthor` returns every card (flagging the ones readers won't see);
 * otherwise only publishable cards, with references to non-publishable cards removed.
 */
export async function cardSnaps(worldId: string, opts: { ids?: string[]; forAuthor?: boolean } = {}): Promise<Record<string, CardSnap>> {
  if (opts.ids && !opts.ids.length) return {};
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, worldId), columns: { slug: true, wiki: true, wikiPublishedAt: true } });
  if (!world) return {};
  const [ctx, types, rows] = await Promise.all([
    publishContext(worldId, world.wiki?.hiddenKinds),
    db.select().from(schema.cardTypes).where(eq(schema.cardTypes.worldId, worldId)),
    db
      .select()
      .from(D)
      .where(and(eq(D.worldId, worldId), eq(D.kind, "card"), isNull(D.archivedAt), ...(opts.ids ? [inArray(D.id, opts.ids)] : []))),
  ]);
  const typeById = new Map(types.map((t) => [t.id, t]));
  const rootOf = (id: string | null) => {
    let t = id ? typeById.get(id) : undefined;
    while (t?.parentId && typeById.get(t.parentId)) t = typeById.get(t.parentId);
    return t;
  };

  // Titles of referenced cards (for card-reference property values).
  const refIds = new Set<string>();
  for (const r of rows) for (const p of r.properties ?? []) if (p.kind === "card" || p.kind === "cards") for (const x of [p.value].flat()) if (typeof x === "string") refIds.add(x);
  const refRows = refIds.size
    ? await db
        .select({ id: D.id, title: D.title, kind: D.kind, hidden: D.hidden, typeId: D.typeId, archivedAt: D.archivedAt, meta: D.meta })
        .from(D)
        .where(and(eq(D.worldId, worldId), inArray(D.id, [...refIds])))
    : [];
  const refTitle = new Map(refRows.filter((r) => opts.forAuthor || isPublishable(r, ctx)).map((r) => [r.id, r.title]));

  const onWiki = new Set<string>();
  if (world.wiki?.visibility !== "private" && world.wikiPublishedAt && rows.length) {
    const pub = await db
      .select({ id: schema.publishedDocuments.documentId })
      .from(schema.publishedDocuments)
      .where(and(eq(schema.publishedDocuments.worldId, worldId), inArray(schema.publishedDocuments.documentId, rows.map((r) => r.id))));
    for (const p of pub) onWiki.add(p.id);
  }

  const out: Record<string, CardSnap> = {};
  for (const r of rows) {
    const publishable = isPublishable(r, ctx);
    if (!publishable && !opts.forAuthor) continue;
    const type = r.typeId ? typeById.get(r.typeId) : undefined;
    const root = rootOf(r.typeId);
    const refs: Record<string, string> = {};
    const properties: CardSnapProperty[] = (r.properties ?? []).map((p) => {
      let value = p.value;
      if (p.kind === "card" || p.kind === "cards") {
        const list = [p.value].flat().filter((x): x is string => typeof x === "string" && refTitle.has(x));
        for (const x of list) refs[x] = refTitle.get(x)!;
        value = p.kind === "card" ? (list[0] ?? null) : list;
      }
      return { id: p.id, name: p.name, kind: p.kind, value, ...(p.options ? { options: p.options } : {}) };
    });
    // Summary: the first few text nodes of the public body (headings and embeds skipped).
    const body = stripSecrets(cardBodyFromContent(r.content)) as TiptapJSON | null;
    const textNodes = (body?.content ?? []).filter((n: any) => ["paragraph", "bulletList", "orderedList", "blockquote"].includes(n.type) && n.content?.length);
    const summaryDoc = textNodes.length ? ({ type: "doc", content: textNodes } as TiptapJSON) : null;
    out[r.id] = {
      id: r.id,
      title: r.title,
      aliases: r.aliases ?? [],
      typeName: type?.name ?? null,
      icon: r.icon || type?.icon || root?.icon || "file-text",
      color: type?.color ?? root?.color ?? "#a1a1aa",
      coverUrl: r.coverUrl,
      properties,
      summary: summaryDoc ? { ...summaryDoc, content: (summaryDoc.content ?? []).slice(0, 4) } : null,
      refs,
      wikiUrl: onWiki.has(r.id) ? `/wiki/${world.slug}/${r.id}` : null,
      ...(opts.forAuthor && !publishable ? { hidden: true } : {}),
    };
  }
  return out;
}

// ─── Publishing ─────────────────────────────────────────────────────────────

const isObj = (v: unknown): v is Record<string, any> => !!v && typeof v === "object" && !Array.isArray(v);

/** Accept a graph sent by an editor's browser (their live Y.Doc) — shape-checked, never trusted blindly. */
export function coerceGraph(input: unknown): GraphCore | null {
  if (!isObj(input) || JSON.stringify(input).length > 6_000_000) return null;
  const col = <T,>(v: unknown) => (isObj(v) ? (Object.fromEntries(Object.entries(v).filter(([k, x]) => isObj(x) && (x as any).id === k)) as Record<string, T>) : {});
  const texts: Record<string, TiptapJSON> = {};
  if (isObj(input.texts)) for (const [k, v] of Object.entries(input.texts)) if (isObj(v) && v.type === "doc") texts[k] = v as TiptapJSON;
  // Translated scene texts from the editor's live Y.Doc: { <lang>: { <sceneId>: doc } }.
  let textsI18n: GraphCore["textsI18n"];
  if (isObj(input.textsI18n)) {
    textsI18n = {};
    for (const [lang, m] of Object.entries(input.textsI18n)) {
      if (!LANG_RE.test(lang) || !isObj(m)) continue;
      const out: Record<string, TiptapJSON> = {};
      for (const [k, v] of Object.entries(m)) if (isObj(v) && v.type === "doc") out[k] = v as TiptapJSON;
      textsI18n[lang] = out;
    }
  }
  return {
    scenes: col<StoryScene>(input.scenes),
    choices: col<StoryChoice>(input.choices),
    variables: col<StoryVariable>(input.variables),
    settings: isObj(input.settings) ? (input.settings as FlowSettings) : { startSceneId: null },
    texts,
    ...(textsI18n ? { textsI18n } : {}),
  };
}

/**
 * The sanitised snapshot readers get: secrets stripped, author notes dropped, only publishable cards.
 * Translations (`langs` = the world's enabled non-default languages) go to `i18n`: scene texts (secrets
 * stripped, conditional-text nodes kept for the engine), scene / ending titles, choice labels / hints /
 * placeholders, variable names / descriptions / sections, chapter titles. The graph itself carries no `i18n`.
 */
export async function buildPublishedFlow(worldId: string, storyId: string, core: GraphCore, langs: string[] = []): Promise<PublishedFlow> {
  const rows = await flowChapters(storyId);
  const chapters = rows.map((c) => ({ id: c.id, title: c.title }));
  const scenes: Record<string, StoryScene> = {};
  for (const [id, s] of Object.entries(core.scenes)) {
    const { note: _note, ...rest } = s;
    scenes[id] = rest;
  }
  const texts: Record<string, TiptapJSON> = {};
  for (const id of Object.keys(scenes)) texts[id] = ((core.texts[id] && stripSecrets(core.texts[id] as any)) as TiptapJSON | null) ?? EMPTY_DOC;

  const structured = itemTranslations(core, langs);
  const i18n: Record<string, FlowTranslation> = {};
  const extraCards = new Set<string>();
  for (const lang of langs) {
    const tr: FlowTranslation = structured[lang] ?? {};
    for (const id of Object.keys(scenes)) {
      const doc = core.textsI18n?.[lang]?.[id];
      if (!doc || !hasTiptapContent(doc)) continue;
      const clean = stripSecrets(doc as any) as TiptapJSON | null;
      if (!clean || !hasTiptapContent(clean)) continue;
      (tr.scenes ??= {})[id] = { ...(tr.scenes?.[id] ?? {}), doc: clean };
      mentionIdsIn(clean, extraCards);
    }
    for (const c of rows) {
      const title = (c.i18n as Record<string, { title?: string } | undefined> | null)?.[lang]?.title?.trim();
      if (title) (tr.chapters ??= {})[c.id] = { title };
    }
    if (translationHasContent(tr)) i18n[lang] = tr;
  }

  const graph: StoryGraph = { scenes: withoutI18n(scenes), choices: withoutI18n(core.choices), variables: withoutI18n(core.variables), settings: core.settings, texts, chapters };
  const cards = await cardSnaps(worldId, { ids: [...new Set([...cardIdsOf(graph), ...extraCards])] });
  return { v: 1, graph, cards, publishedAt: new Date().toISOString(), ...(Object.keys(i18n).length ? { i18n } : {}) };
}

export async function publishFlow(worldId: string, story: Story, live: unknown, ensureSlug: (s: Story) => Promise<string>) {
  const row = await getFlowRow(worldId, story);
  if (!row) throw new Error("This story has no story flow.");
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, worldId), columns: { preferences: true } });
  const langs = worldLanguages(world?.preferences);
  const others = langs.enabled.filter((l) => l !== langs.default);
  const fromLive = coerceGraph(live);
  const core = fromLive ?? graphFromRow(row);
  // Languages the browser didn't send come from the stored state.
  if (fromLive && others.length) core.textsI18n = { ...graphFromRow(row).textsI18n, ...(fromLive.textsI18n ?? {}) };
  const flow = await buildPublishedFlow(worldId, story.id, core, others);
  await db
    .update(schema.stories)
    .set({ publishedFlow: flow as unknown as Record<string, unknown>, flowPublishedAt: new Date(), updatedAt: new Date() })
    .where(eq(schema.stories.id, story.id));
  await ensureSlug(story);
  return { scenes: Object.keys(flow.graph.scenes).length, cards: Object.keys(flow.cards).length, words: flowWordCount(flow.graph), languages: Object.keys(flow.i18n ?? {}) };
}

export async function unpublishFlow(storyId: string) {
  await db.update(schema.stories).set({ published: false, publishedFlow: null, flowPublishedAt: null }).where(eq(schema.stories.id, storyId));
}

// ─── Public player ──────────────────────────────────────────────────────────

export interface PlayStory {
  slug: string;
  title: string;
  subtitle: string | null;
  author: string | null;
  cover: Story["cover"];
  styling: Story["styling"];
  worldName: string;
  /** The published flow in the reader's language (`localizeFlow`; no `i18n` — only this language ships). */
  flow: PublishedFlow;
  lang: ReaderLang;
  translation: TranslationState;
  /** Scenes whose text is shown in the default language (not translated yet). */
  untranslated: string[];
}

/** The public player payload in the reader's language (?lang= → cookie → Accept-Language → world default). */
export async function playStory(slug: string, request: Request): Promise<PlayStory | null> {
  const story = await db.query.stories.findFirst({ where: and(eq(schema.stories.publishSlug, slug), eq(schema.stories.published, true), eq(schema.stories.format, "interactive")) });
  if (!story?.publishedFlow) return null;
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, story.worldId), columns: { name: true, preferences: true } });
  const lang = resolveWikiLang(request, world ?? { preferences: {} as never });
  const published = story.publishedFlow as unknown as PublishedFlow;
  const storyI18n = (story.i18n ?? {}) as StoryI18n;
  const withContent = new Set(flowLanguages(published));
  const available = lang.enabled.filter((l) => l === lang.default || withContent.has(l) || !!storyI18n[l]?.title);
  const loc = localizeFlow(published, lang.current, lang.default);
  const storyTr = lang.current !== lang.default ? storyI18n[lang.current] : undefined;
  return {
    slug,
    title: storyTr?.title?.trim() || story.title,
    subtitle: storyTr?.subtitle?.trim() || story.subtitle,
    author: story.author,
    cover: story.cover,
    styling: story.styling ?? {},
    worldName: world?.name ?? "",
    flow: loc.flow,
    lang: { ...lang, enabled: available },
    translation: loc.state === "none" && storyTr?.title ? "partial" : loc.state,
    untranslated: loc.untranslated,
  };
}

/** Which format a public slug belongs to (so /read/:slug can forward interactive stories to /play). */
export async function publicFormat(slug: string) {
  const s = await db.query.stories.findFirst({ where: eq(schema.stories.publishSlug, slug), columns: { format: true, published: true, flowPublishedAt: true } });
  if (!s?.published) return null;
  // A story converted to interactive keeps its linear reader until the interactive version is published.
  return s.format === "interactive" && s.flowPublishedAt ? "interactive" : "linear";
}

// ─── Anonymous choice statistics ────────────────────────────────────────────

async function publishedStory(slug: string) {
  const story = await db.query.stories.findFirst({
    where: and(eq(schema.stories.publishSlug, slug), eq(schema.stories.published, true), eq(schema.stories.format, "interactive")),
    columns: { id: true, publishedFlow: true },
  });
  const flow = story?.publishedFlow as unknown as PublishedFlow | undefined;
  return story && flow ? { id: story.id, flow } : null;
}

/** Counts one anonymous event: a choice id, `ending:<sceneId>` or `start`. No personal data is stored. */
export async function recordStat(slug: string, key: string) {
  const s = await publishedStory(slug);
  if (!s || !s.flow.graph.settings?.choiceStats) return false;
  const g = s.flow.graph;
  const valid = key === "start" || !!g.choices[key] || (key.startsWith("ending:") && !!g.scenes[key.slice(7)]?.ending);
  if (!valid) return false;
  await db
    .insert(schema.storyChoiceStats)
    .values({ storyId: s.id, key, count: 1 })
    .onConflictDoUpdate({ target: [schema.storyChoiceStats.storyId, schema.storyChoiceStats.key], set: { count: sql`${schema.storyChoiceStats.count} + 1` } });
  return true;
}

export async function statsFor(slug: string): Promise<Record<string, number> | null> {
  const s = await publishedStory(slug);
  if (!s || !s.flow.graph.settings?.choiceStats) return null;
  const rows = await db.select({ key: schema.storyChoiceStats.key, count: schema.storyChoiceStats.count }).from(schema.storyChoiceStats).where(eq(schema.storyChoiceStats.storyId, s.id));
  return Object.fromEntries(rows.map((r) => [r.key, r.count]));
}
