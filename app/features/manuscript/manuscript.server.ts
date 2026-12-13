// Manuscript data layer (server only): stories, chapters, drafts (documents kind "draft"),
// story notes (documents kind "note" with meta.storyId) and chapter publishing snapshots.
import { and, asc, count, eq, inArray, isNull, sql } from "drizzle-orm";
import type { Chapter, Story } from "~/db/schema";
import { applyDocPatch } from "~/lib/collab.server";
import { db, schema } from "~/lib/db.server";
import { stripSecrets, tiptapToText, wordCount } from "~/lib/derive";
import { newId, slugify } from "~/lib/ids";
import { limitsEnforced, limitsFor } from "~/lib/plans";
import type { ChapterStyle, StoryCover, StoryStyling } from "~/lib/types";
import { createDocument, LimitError } from "~/lib/world.server";
import { createFlowDoc, FLOW_KIND, sceneCounts } from "~/features/story/flow.server";
import type { StoryChoice, StoryScene, TiptapJSON as FlowDoc } from "~/features/story/types";
import { resolveWikiLang } from "~/features/wiki/lang.server";
import { hasTiptapContent, worldLanguages, type DocI18n } from "~/i18n/content";
import type { ChapterI18n, ChapterInfo, ExportPayload, NoteInfo, ReaderStory, StoryDetail, StoryI18n, StoryQuota, StorySummary, TiptapJSON, TranslationState } from "./types";
import { inlineChats } from "~/features/tools/chat/snapshot.server";

const EMPTY_DOC: TiptapJSON = { type: "doc", content: [{ type: "paragraph" }] };
const D = schema.documents;

type Actor = { worldId: string; userId: string; plan: string };

// ─── Queries ────────────────────────────────────────────────────────────────

function storyDocs(worldId: string, kind: "draft" | "note", storyIds: string[]) {
  if (!storyIds.length) return Promise.resolve([]);
  return db
    .select({
      id: D.id,
      title: D.title,
      meta: D.meta,
      contentText: D.contentText,
      updatedAt: D.updatedAt,
      createdAt: D.createdAt,
      // Languages with a translated body (`body@<lang>`, derived into documents.i18n on collab save).
      langs: sql<string[] | null>`(select array_agg(e.key) from jsonb_each(coalesce(${D.i18n}, '{}'::jsonb)) e where e.value ? 'body')`,
    })
    .from(D)
    .where(and(eq(D.worldId, worldId), eq(D.kind, kind), isNull(D.archivedAt), inArray(sql<string>`${D.meta}->>'storyId'`, storyIds)))
    .orderBy(asc(D.createdAt));
}

const publishedWords = (c: Pick<Chapter, "publishedContent">) => Number((c.publishedContent as any)?.words ?? 0);

export async function storyQuota(world: { ownerId: string }): Promise<StoryQuota> {
  const owner = await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } });
  const limits = limitsFor(owner?.plan);
  const [{ n }] = await db
    .select({ n: count() })
    .from(schema.stories)
    .innerJoin(schema.worlds, eq(schema.worlds.id, schema.stories.worldId))
    .where(eq(schema.worlds.ownerId, world.ownerId));
  return { used: n, max: limitsEnforced() && Number.isFinite(limits.stories) ? limits.stories : null, plan: limits.label };
}

export async function listStories(worldId: string): Promise<StorySummary[]> {
  const stories = await db.select().from(schema.stories).where(eq(schema.stories.worldId, worldId)).orderBy(asc(schema.stories.createdAt));
  if (!stories.length) return [];
  const ids = stories.map((s) => s.id);
  const [chapters, drafts, scenes] = await Promise.all([
    db.select().from(schema.chapters).where(inArray(schema.chapters.storyId, ids)),
    storyDocs(worldId, "draft", ids),
    sceneCounts(worldId, stories.map((s) => s.flowDocId).filter((x): x is string => !!x)),
  ]);
  const wordsByDraft = new Map(drafts.map((d) => [d.id, wordCount(d.contentText)]));
  return stories.map((s) => {
    const own = chapters.filter((c) => c.storyId === s.id);
    return {
      id: s.id,
      title: s.title,
      subtitle: s.subtitle,
      author: s.author,
      cover: s.cover,
      published: s.published,
      publishSlug: s.publishSlug,
      chapterCount: own.length,
      publishedCount: own.filter((c) => c.published).length,
      words: own.reduce((n, c) => n + (c.currentDraftId ? (wordsByDraft.get(c.currentDraftId) ?? 0) : 0), 0),
      updatedAt: s.updatedAt.toISOString(),
      format: s.format ?? "linear",
      sceneCount: s.flowDocId ? (scenes.get(s.flowDocId) ?? 0) : 0,
      i18n: (s.i18n ?? {}) as StoryI18n,
    };
  });
}

export async function getStory(worldId: string, storyId: string) {
  return db.query.stories.findFirst({ where: and(eq(schema.stories.id, storyId), eq(schema.stories.worldId, worldId)) });
}

export async function loadStory(worldId: string, storyId: string): Promise<StoryDetail | null> {
  const story = await getStory(worldId, storyId);
  if (!story) return null;
  const [chapters, drafts, notes] = await Promise.all([
    db.select().from(schema.chapters).where(eq(schema.chapters.storyId, story.id)).orderBy(asc(schema.chapters.sort), asc(schema.chapters.createdAt)),
    storyDocs(worldId, "draft", [story.id]),
    storyDocs(worldId, "note", [story.id]),
  ]);

  const chapterInfos: ChapterInfo[] = chapters.map((c) => {
    const own = drafts.filter((d) => (d.meta as any)?.chapterId === c.id);
    const current = own.find((d) => d.id === c.currentDraftId) ?? own[0];
    const pub = c.publishedContent as { draftId?: string } | null;
    const changed =
      c.published && !!current && (pub?.draftId !== current.id || (!!c.publishedAt && current.updatedAt.getTime() > c.publishedAt.getTime() + 3000));
    return {
      id: c.id,
      title: c.title,
      sort: c.sort,
      currentDraftId: current?.id ?? null,
      published: c.published,
      publishedAt: c.publishedAt?.toISOString() ?? null,
      publishedWords: publishedWords(c),
      changedSincePublish: changed,
      style: c.style ?? {},
      imageUrl: c.imageUrl,
      audioUrl: c.audioUrl,
      drafts: own.map((d) => ({
        id: d.id,
        name: String((d.meta as any)?.draftName ?? d.title ?? "Draft"),
        words: wordCount(d.contentText),
        updatedAt: d.updatedAt.toISOString(),
      })),
      words: current ? wordCount(current.contentText) : 0,
      i18n: (c.i18n ?? {}) as ChapterI18n,
      bodyLangs: current?.langs ?? [],
    };
  });

  const noteInfos: NoteInfo[] = notes
    .map((n) => ({
      id: n.id,
      title: n.title,
      chapterId: ((n.meta as any)?.chapterId as string | undefined) ?? null,
      anchorText: ((n.meta as any)?.anchorText as string | undefined) ?? null,
      preview: n.contentText.slice(0, 160),
      updatedAt: n.updatedAt.toISOString(),
    }))
    .reverse();

  return {
    id: story.id,
    worldId: story.worldId,
    title: story.title,
    subtitle: story.subtitle,
    author: story.author,
    cover: story.cover,
    styling: story.styling ?? {},
    publishSlug: story.publishSlug,
    published: story.published,
    chapters: chapterInfos,
    notes: noteInfos,
    updatedAt: story.updatedAt.toISOString(),
    format: story.format ?? "linear",
    flowDocId: story.flowDocId ?? null,
    flowPublishedAt: story.flowPublishedAt?.toISOString() ?? null,
    i18n: (story.i18n ?? {}) as StoryI18n,
  };
}

// ─── Per-language metadata ──────────────────────────────────────────────────

const LANG_RE = /^[a-z]{2,3}(-[a-z0-9]+)?$/i;

/**
 * Merge a per-language patch (`{ id: { title: "…" } }`, `{ id: null }` removes a language) into an i18n map.
 * Empty strings remove a field; only `fields` are accepted, each capped at its max length.
 */
export function mergeI18n<T extends Record<string, Record<string, string | undefined> | undefined>>(cur: T | null | undefined, patch: unknown, fields: Record<string, number>): T {
  const out: Record<string, Record<string, string | undefined> | undefined> = { ...(cur ?? {}) };
  if (!patch || typeof patch !== "object") return out as T;
  for (const [lang, tr] of Object.entries(patch as Record<string, unknown>)) {
    if (!LANG_RE.test(lang)) continue;
    if (tr === null) {
      delete out[lang];
      continue;
    }
    if (!tr || typeof tr !== "object") continue;
    const next: Record<string, string | undefined> = { ...(out[lang] ?? {}) };
    for (const [field, max] of Object.entries(fields)) {
      if (!(field in tr)) continue;
      const v = (tr as Record<string, unknown>)[field];
      const s = typeof v === "string" ? v.trim().slice(0, max) : "";
      if (s) next[field] = s;
      else delete next[field];
    }
    if (Object.keys(next).length) out[lang] = next;
    else delete out[lang];
  }
  return out as T;
}

// ─── Stories ────────────────────────────────────────────────────────────────

export async function createStory(
  actor: Actor,
  world: { ownerId: string },
  input: { title?: string; subtitle?: string | null; author?: string | null; cover?: Partial<StoryCover>; format?: "linear" | "interactive" },
) {
  const quota = await storyQuota(world);
  if (quota.max !== null && quota.used >= quota.max) {
    throw new LimitError(
      `Your ${quota.plan} plan includes ${quota.max} ${quota.max === 1 ? "story" : "stories"}. Upgrade your plan to start another one.`,
    );
  }
  const id = newId();
  const title = (input.title ?? "").trim().slice(0, 140) || "Untitled story";
  await db.insert(schema.stories).values({
    id,
    worldId: actor.worldId,
    title,
    subtitle: input.subtitle?.toString().trim().slice(0, 200) || null,
    author: input.author?.toString().trim().slice(0, 120) || null,
    cover: { style: "hardcover", color: "#3b2a4d", texture: "linen", ...(input.cover ?? {}) } as StoryCover,
    createdBy: actor.userId,
    format: input.format === "interactive" ? "interactive" : "linear",
  });
  if (input.format === "interactive") {
    const chapterId = await createChapter(actor, id, { title: "Chapter 1", noDraft: true });
    await createFlowDoc({ worldId: actor.worldId, userId: actor.userId, story: { id, title }, firstChapterId: chapterId });
  } else {
    await createChapter(actor, id, { title: "Chapter 1" });
  }
  return id;
}

/**
 * Turn a linear manuscript into an interactive story: every chapter's current draft becomes a scene,
 * chained with “Continue” choices, the last one an ending. Drafts are kept untouched.
 */
export async function convertToInteractive(actor: Actor, story: Story) {
  if (story.format === "interactive" && story.flowDocId) return story.flowDocId;
  const chapters = await db.select().from(schema.chapters).where(eq(schema.chapters.storyId, story.id)).orderBy(asc(schema.chapters.sort), asc(schema.chapters.createdAt));
  const draftIds = chapters.map((c) => c.currentDraftId).filter(Boolean) as string[];
  const drafts = draftIds.length ? await db.select({ id: D.id, content: D.content }).from(D).where(and(eq(D.worldId, actor.worldId), inArray(D.id, draftIds))) : [];
  const docOf = new Map(drafts.map((d) => [d.id, d.content as FlowDoc]));
  const scenes: Record<string, StoryScene> = {};
  const choices: Record<string, StoryChoice> = {};
  const texts: Record<string, FlowDoc> = {};
  const ids = chapters.map(() => newId());
  chapters.forEach((c, i) => {
    const last = i === chapters.length - 1;
    scenes[ids[i]] = { id: ids[i], chapterId: c.id, title: c.title, x: i * 340, y: 0, onEnter: [], ...(last ? { ending: { kind: "neutral", title: "The end" } } : {}) };
    const d = c.currentDraftId ? docOf.get(c.currentDraftId) : null;
    texts[ids[i]] = d?.type === "doc" ? d : (EMPTY_DOC as FlowDoc);
    if (!last) {
      const cid = newId();
      choices[cid] = { id: cid, sceneId: ids[i], sort: 1, kind: "choice", label: "Continue", target: ids[i + 1], effects: [] };
    }
  });
  if (!chapters.length) {
    const chapterId = await createChapter(actor, story.id, { title: "Chapter 1", noDraft: true });
    ids.push(newId());
    scenes[ids[0]] = { id: ids[0], chapterId, title: "Opening scene", x: 0, y: 0, onEnter: [] };
    texts[ids[0]] = EMPTY_DOC as FlowDoc;
  }
  return createFlowDoc({
    worldId: actor.worldId,
    userId: actor.userId,
    story,
    graph: { scenes, choices, variables: {}, texts, settings: { startSceneId: ids[0] ?? null, allowRewind: true, showOdds: true, autoReveal: true } },
  });
}

export async function updateStory(
  story: Story,
  patch: { title?: string; subtitle?: string | null; author?: string | null; cover?: Partial<StoryCover>; styling?: Partial<StoryStyling>; i18n?: unknown },
) {
  const set: Partial<typeof schema.stories.$inferInsert> = { updatedAt: new Date() };
  if (patch.i18n && typeof patch.i18n === "object") set.i18n = mergeI18n(story.i18n, patch.i18n, { title: 140, subtitle: 200, description: 2000 }) as typeof story.i18n;
  if (typeof patch.title === "string") set.title = patch.title.trim().slice(0, 140) || "Untitled story";
  if (patch.subtitle !== undefined) set.subtitle = patch.subtitle?.toString().trim().slice(0, 200) || null;
  if (patch.author !== undefined) set.author = patch.author?.toString().trim().slice(0, 120) || null;
  if (patch.cover && typeof patch.cover === "object") set.cover = { ...story.cover, ...patch.cover } as StoryCover;
  if (patch.styling && typeof patch.styling === "object") set.styling = { ...(story.styling ?? {}), ...patch.styling };
  await db.update(schema.stories).set(set).where(eq(schema.stories.id, story.id));
}

export async function deleteStory(worldId: string, storyId: string) {
  await db
    .delete(D)
    .where(and(eq(D.worldId, worldId), inArray(D.kind, ["draft", "note", FLOW_KIND]), sql`${D.meta}->>'storyId' = ${storyId}`));
  await db.delete(schema.stories).where(and(eq(schema.stories.id, storyId), eq(schema.stories.worldId, worldId)));
}

const touchStory = (storyId: string) => db.update(schema.stories).set({ updatedAt: new Date() }).where(eq(schema.stories.id, storyId));

// ─── Chapters ───────────────────────────────────────────────────────────────

export async function getChapter(storyId: string, chapterId: string) {
  return db.query.chapters.findFirst({ where: and(eq(schema.chapters.id, chapterId), eq(schema.chapters.storyId, storyId)) });
}

async function normalizeSorts(storyId: string, orderedIds?: string[]) {
  const rows = await db.select({ id: schema.chapters.id }).from(schema.chapters).where(eq(schema.chapters.storyId, storyId)).orderBy(asc(schema.chapters.sort), asc(schema.chapters.createdAt));
  const ids = orderedIds ?? rows.map((r) => r.id);
  const known = new Set(rows.map((r) => r.id));
  const final = [...ids.filter((i) => known.has(i)), ...rows.map((r) => r.id).filter((i) => !ids.includes(i))];
  await db.transaction(async (tx) => {
    for (const [i, id] of final.entries()) await tx.update(schema.chapters).set({ sort: i }).where(eq(schema.chapters.id, id));
  });
}

export async function createChapter(actor: Actor, storyId: string, opts: { title?: string; afterId?: string | null; noDraft?: boolean } = {}) {
  const existing = await db.select({ id: schema.chapters.id, sort: schema.chapters.sort }).from(schema.chapters).where(eq(schema.chapters.storyId, storyId)).orderBy(asc(schema.chapters.sort));
  const id = newId();
  const title = opts.title?.trim().slice(0, 140) || `Chapter ${existing.length + 1}`;
  await db.insert(schema.chapters).values({ id, storyId, title, sort: existing.length });
  // Interactive stories group scenes by chapter; their text lives in the story flow, not in drafts.
  if (opts.noDraft) {
    if (opts.afterId) {
      const order = existing.map((e) => e.id);
      const at = order.indexOf(opts.afterId);
      order.splice(at < 0 ? order.length : at + 1, 0, id);
      await normalizeSorts(storyId, order);
    }
    await touchStory(storyId);
    return id;
  }
  const draftId = await createDocument({
    worldId: actor.worldId,
    userId: actor.userId,
    plan: actor.plan,
    kind: "draft",
    title: "Draft 1",
    content: EMPTY_DOC as Record<string, unknown>,
    meta: { storyId, chapterId: id, draftName: "Draft 1" },
  });
  await db.update(schema.chapters).set({ currentDraftId: draftId }).where(eq(schema.chapters.id, id));
  if (opts.afterId) {
    const order = existing.map((e) => e.id);
    const at = order.indexOf(opts.afterId);
    order.splice(at < 0 ? order.length : at + 1, 0, id);
    await normalizeSorts(storyId, order);
  }
  await touchStory(storyId);
  return id;
}

export async function updateChapter(
  chapter: Chapter,
  patch: { title?: string; style?: Partial<ChapterStyle>; imageUrl?: string | null; audioUrl?: string | null; i18n?: unknown },
) {
  const set: Partial<typeof schema.chapters.$inferInsert> = {};
  if (patch.i18n && typeof patch.i18n === "object") set.i18n = mergeI18n(chapter.i18n, patch.i18n, { title: 140 }) as typeof chapter.i18n;
  if (typeof patch.title === "string") set.title = patch.title.trim().slice(0, 140) || "Untitled chapter";
  if (patch.style && typeof patch.style === "object") set.style = { ...(chapter.style ?? {}), ...patch.style };
  if (patch.imageUrl !== undefined) set.imageUrl = patch.imageUrl || null;
  if (patch.audioUrl !== undefined) set.audioUrl = patch.audioUrl || null;
  if (Object.keys(set).length) await db.update(schema.chapters).set(set).where(eq(schema.chapters.id, chapter.id));
  await touchStory(chapter.storyId);
}

/** Apply a style patch to every chapter of a story. */
export async function styleAllChapters(storyId: string, style: Partial<ChapterStyle>) {
  const rows = await db.select().from(schema.chapters).where(eq(schema.chapters.storyId, storyId));
  await db.transaction(async (tx) => {
    for (const c of rows) await tx.update(schema.chapters).set({ style: { ...(c.style ?? {}), ...style } }).where(eq(schema.chapters.id, c.id));
  });
  await touchStory(storyId);
}

export async function moveChapter(storyId: string, chapterId: string, dir: number) {
  const rows = await db.select({ id: schema.chapters.id }).from(schema.chapters).where(eq(schema.chapters.storyId, storyId)).orderBy(asc(schema.chapters.sort), asc(schema.chapters.createdAt));
  const ids = rows.map((r) => r.id);
  const i = ids.indexOf(chapterId);
  const j = i + (dir < 0 ? -1 : 1);
  if (i < 0 || j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await normalizeSorts(storyId, ids);
}

export async function reorderChapters(storyId: string, ids: string[]) {
  await normalizeSorts(storyId, ids.map(String));
}

export async function deleteChapter(worldId: string, chapter: Chapter) {
  await db.delete(D).where(and(eq(D.worldId, worldId), eq(D.kind, "draft"), sql`${D.meta}->>'chapterId' = ${chapter.id}`));
  // Chapter notes become general story notes rather than disappearing.
  await db
    .update(D)
    .set({ meta: sql`${D.meta} - 'chapterId'` })
    .where(and(eq(D.worldId, worldId), eq(D.kind, "note"), sql`${D.meta}->>'chapterId' = ${chapter.id}`));
  await db.delete(schema.chapters).where(eq(schema.chapters.id, chapter.id));
  await normalizeSorts(chapter.storyId);
  await touchStory(chapter.storyId);
}

// ─── Drafts ─────────────────────────────────────────────────────────────────

export async function getDraft(worldId: string, draftId: string) {
  return db.query.documents.findFirst({ where: and(eq(D.id, draftId), eq(D.worldId, worldId), eq(D.kind, "draft")) });
}

const isDoc = (v: unknown): v is TiptapJSON => !!v && typeof v === "object" && (v as any).type === "doc" && JSON.stringify(v).length < 3_000_000;

export async function createDraft(actor: Actor, chapter: Chapter, opts: { name?: string; fromDraftId?: string | null; content?: unknown }) {
  const siblings = await db
    .select({ id: D.id })
    .from(D)
    .where(and(eq(D.worldId, actor.worldId), eq(D.kind, "draft"), sql`${D.meta}->>'chapterId' = ${chapter.id}`));
  let content: TiptapJSON = EMPTY_DOC;
  let name = opts.name?.trim().slice(0, 80) || `Draft ${siblings.length + 1}`;
  if (opts.fromDraftId) {
    const src = await getDraft(actor.worldId, opts.fromDraftId);
    if (src && (src.meta as any)?.chapterId === chapter.id) {
      content = isDoc(opts.content) ? opts.content : ((src.content as TiptapJSON)?.type === "doc" ? (src.content as TiptapJSON) : EMPTY_DOC);
      if (!opts.name) name = `${String((src.meta as any)?.draftName ?? src.title)} (copy)`;
    }
  }
  const id = await createDocument({
    worldId: actor.worldId,
    userId: actor.userId,
    plan: actor.plan,
    kind: "draft",
    title: name,
    content: content as Record<string, unknown>,
    meta: { storyId: chapter.storyId, chapterId: chapter.id, draftName: name },
  });
  await db.update(schema.chapters).set({ currentDraftId: id }).where(eq(schema.chapters.id, chapter.id));
  await touchStory(chapter.storyId);
  return id;
}

export async function renameDraft(worldId: string, draftId: string, name: string) {
  const draft = await getDraft(worldId, draftId);
  if (!draft) return false;
  const clean = name.trim().slice(0, 80) || "Draft";
  await db.update(D).set({ meta: { ...(draft.meta ?? {}), draftName: clean } }).where(eq(D.id, draftId));
  await applyDocPatch(draftId, { meta: { title: clean } });
  return true;
}

export async function switchDraft(chapter: Chapter, draftId: string) {
  await db.update(schema.chapters).set({ currentDraftId: draftId }).where(eq(schema.chapters.id, chapter.id));
}

export async function deleteDraft(worldId: string, chapter: Chapter, draftId: string) {
  const siblings = await db
    .select({ id: D.id })
    .from(D)
    .where(and(eq(D.worldId, worldId), eq(D.kind, "draft"), sql`${D.meta}->>'chapterId' = ${chapter.id}`))
    .orderBy(asc(D.createdAt));
  if (siblings.length <= 1) return false;
  await db.delete(D).where(and(eq(D.id, draftId), eq(D.worldId, worldId), eq(D.kind, "draft")));
  if (chapter.currentDraftId === draftId) {
    const next = siblings.find((s) => s.id !== draftId)!;
    await db.update(schema.chapters).set({ currentDraftId: next.id }).where(eq(schema.chapters.id, chapter.id));
  }
  return true;
}

// ─── Notes ──────────────────────────────────────────────────────────────────

export async function createNote(actor: Actor, storyId: string, opts: { chapterId?: string | null; anchorText?: string | null; title?: string }) {
  const anchor = opts.anchorText?.toString().trim().slice(0, 600) || null;
  const short = anchor ? (anchor.length > 42 ? `${anchor.slice(0, 40)}…` : anchor) : null;
  const meta: Record<string, unknown> = { storyId };
  if (opts.chapterId) meta.chapterId = opts.chapterId;
  if (anchor) meta.anchorText = anchor;
  return createDocument({
    worldId: actor.worldId,
    userId: actor.userId,
    plan: actor.plan,
    kind: "note",
    title: opts.title?.trim().slice(0, 120) || (short ? `On “${short}”` : "New note"),
    content: EMPTY_DOC as Record<string, unknown>,
    meta,
  });
}

export async function getStoryNote(worldId: string, storyId: string, noteId: string) {
  const note = await db.query.documents.findFirst({ where: and(eq(D.id, noteId), eq(D.worldId, worldId), eq(D.kind, "note")) });
  return note && (note.meta as any)?.storyId === storyId ? note : null;
}

export async function updateNote(noteId: string, note: { meta: Record<string, unknown> }, patch: { title?: string; chapterId?: string | null }) {
  if (patch.chapterId !== undefined) {
    const meta = { ...(note.meta ?? {}) };
    if (patch.chapterId) meta.chapterId = patch.chapterId;
    else delete meta.chapterId;
    await db.update(D).set({ meta }).where(eq(D.id, noteId));
  }
  if (typeof patch.title === "string") await applyDocPatch(noteId, { meta: { title: patch.title.trim().slice(0, 120) || "Note" } });
}

export async function deleteNote(worldId: string, noteId: string) {
  await db.delete(D).where(and(eq(D.id, noteId), eq(D.worldId, worldId), eq(D.kind, "note")));
}

// ─── Publishing ─────────────────────────────────────────────────────────────

export async function ensurePublicSlug(story: Story) {
  if (story.publishSlug) {
    if (!story.published) await db.update(schema.stories).set({ published: true }).where(eq(schema.stories.id, story.id));
    return story.publishSlug;
  }
  for (let i = 0; i < 20; i++) {
    const slug = `${slugify(story.title).slice(0, 40) || "story"}-${newId().slice(0, 5)}`;
    const hit = await db.query.stories.findFirst({ where: eq(schema.stories.publishSlug, slug), columns: { id: true } });
    if (hit) continue;
    await db.update(schema.stories).set({ publishSlug: slug, published: true }).where(eq(schema.stories.id, story.id));
    return slug;
  }
  throw new Error("Could not allocate a public link");
}

/** Published translations of a chapter: `publishedContent.i18n = { <lang>: { doc, words } }`. */
export type PublishedChapterI18n = Record<string, { doc: TiptapJSON; words: number }>;

/**
 * Snapshot the chapter's current draft (secrets stripped) into `publishedContent`, with its translations
 * (`body@<lang>` of the world's enabled languages, sanitised the same way) in `publishedContent.i18n`.
 * `override` = the editor's live doc (the last keystrokes may not be persisted yet); `override.lang` marks a
 * translation.
 */
export async function publishChapter(worldId: string, story: Story, chapter: Chapter, override?: { draftId?: string; content?: unknown; lang?: string | null }) {
  const draftId = chapter.currentDraftId;
  const draft = draftId ? await getDraft(worldId, draftId) : null;
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, worldId), columns: { preferences: true } });
  const langs = worldLanguages(world?.preferences);
  const live = (lang: string) => (override && override.draftId === draftId && (override.lang || langs.default) === lang && isDoc(override.content) ? override.content : null);
  const raw = live(langs.default) ?? ((draft?.content as TiptapJSON) ?? EMPTY_DOC);
  const doc = await inlineChats(worldId, (stripSecrets(raw as any) as TiptapJSON | null) ?? EMPTY_DOC);
  const words = wordCount(tiptapToText(doc as any));
  const i18n: PublishedChapterI18n = {};
  const stored = (draft?.i18n ?? {}) as DocI18n;
  for (const lang of langs.enabled) {
    if (lang === langs.default) continue;
    const src = live(lang) ?? (stored[lang]?.body as TiptapJSON | undefined);
    if (!src || !hasTiptapContent(src)) continue;
    const clean = stripSecrets(src as any) as TiptapJSON | null;
    if (clean && hasTiptapContent(clean)) i18n[lang] = { doc: await inlineChats(worldId, clean), words: wordCount(tiptapToText(clean as any)) };
  }
  await db
    .update(schema.chapters)
    .set({ published: true, publishedAt: new Date(), publishedContent: { doc, draftId, words, ...(Object.keys(i18n).length ? { i18n } : {}) } })
    .where(eq(schema.chapters.id, chapter.id));
  await ensurePublicSlug(story);
}

export async function unpublishChapter(story: Story, chapterId: string) {
  await db.update(schema.chapters).set({ published: false, publishedContent: null, publishedAt: null }).where(and(eq(schema.chapters.id, chapterId), eq(schema.chapters.storyId, story.id)));
  const [{ n }] = await db.select({ n: count() }).from(schema.chapters).where(and(eq(schema.chapters.storyId, story.id), eq(schema.chapters.published, true)));
  if (n === 0) await db.update(schema.stories).set({ published: false }).where(eq(schema.stories.id, story.id));
}

export async function publishAll(worldId: string, story: Story, overrides: Record<string, { draftId?: string; content?: unknown }> = {}) {
  const rows = await db.select().from(schema.chapters).where(eq(schema.chapters.storyId, story.id));
  for (const c of rows) await publishChapter(worldId, { ...story, publishSlug: story.publishSlug }, c, overrides[c.id]);
  if (!rows.length) await ensurePublicSlug(story);
}

export async function unpublishAll(storyId: string) {
  await db.update(schema.chapters).set({ published: false, publishedContent: null, publishedAt: null }).where(eq(schema.chapters.storyId, storyId));
  await db.update(schema.stories).set({ published: false }).where(eq(schema.stories.id, storyId));
}

// ─── Export & public reader ─────────────────────────────────────────────────

export async function exportPayload(worldId: string, storyId: string): Promise<ExportPayload | null> {
  const story = await getStory(worldId, storyId);
  if (!story) return null;
  const chapters = await db.select().from(schema.chapters).where(eq(schema.chapters.storyId, story.id)).orderBy(asc(schema.chapters.sort));
  const draftIds = chapters.map((c) => c.currentDraftId).filter(Boolean) as string[];
  const drafts = draftIds.length ? await db.select({ id: D.id, content: D.content }).from(D).where(and(eq(D.worldId, worldId), inArray(D.id, draftIds))) : [];
  const byId = new Map(drafts.map((d) => [d.id, d.content]));
  return {
    story: { title: story.title, subtitle: story.subtitle, author: story.author, cover: story.cover, slug: story.publishSlug },
    chapters: await Promise.all(
      chapters.map(async (c) => ({
        id: c.id,
        title: c.title,
        published: c.published,
        style: c.style ?? {},
        imageUrl: c.imageUrl,
        doc: await inlineChats(worldId, ((stripSecrets((byId.get(c.currentDraftId ?? "") as any) ?? EMPTY_DOC) as TiptapJSON | null) ?? EMPTY_DOC) as TiptapJSON),
      })),
    ),
  };
}

function mentionIdsOf(doc: TiptapJSON | undefined, out: Set<string>) {
  if (!doc) return;
  if (doc.type === "mention" && doc.attrs?.id) out.add(String(doc.attrs.id));
  for (const c of doc.content ?? []) mentionIdsOf(c, out);
}

/**
 * Public, login-free reader data. Only published chapters, only sanitised snapshots.
 * Language: `?lang=` → cookie `lf_wiki_lang` → Accept-Language (enabled languages) → the world default; each
 * chapter falls back to the default language (flagged `untranslated`) when it has no published translation.
 */
export async function readerStory(slug: string, request: Request): Promise<ReaderStory | null> {
  const story = await db.query.stories.findFirst({ where: and(eq(schema.stories.publishSlug, slug), eq(schema.stories.published, true)) });
  if (!story) return null;
  const world = await db.query.worlds.findFirst({
    where: eq(schema.worlds.id, story.worldId),
    columns: { name: true, slug: true, wiki: true, wikiPublishedAt: true, preferences: true },
  });
  const chapters = await db
    .select()
    .from(schema.chapters)
    .where(and(eq(schema.chapters.storyId, story.id), eq(schema.chapters.published, true)))
    .orderBy(asc(schema.chapters.sort));
  const lang = resolveWikiLang(request, world ?? { preferences: {} as never });
  const translating = lang.current !== lang.default;
  const pubI18n = (c: (typeof chapters)[number]) => ((c.publishedContent as any)?.i18n ?? {}) as PublishedChapterI18n;
  const storyI18n = (story.i18n ?? {}) as StoryI18n;
  // Languages with any published content (the switcher only offers these).
  const available = lang.enabled.filter(
    (l) => l === lang.default || !!storyI18n[l]?.title || chapters.some((c) => hasTiptapContent(pubI18n(c)[l]?.doc) || !!(c.i18n as ChapterI18n)?.[l]?.title),
  );
  const docs = chapters.map((c) => {
    const tr = translating ? pubI18n(c)[lang.current] : undefined;
    return tr?.doc && hasTiptapContent(tr.doc) ? tr.doc : (((c.publishedContent as any)?.doc as TiptapJSON) ?? EMPTY_DOC);
  });
  const translatedCount = translating ? chapters.filter((c) => hasTiptapContent(pubI18n(c)[lang.current]?.doc)).length : chapters.length;
  const storyTr = translating ? storyI18n[lang.current] : undefined;
  const translation: TranslationState = !translating
    ? "full"
    : chapters.length && translatedCount === chapters.length
      ? "full"
      : !chapters.length
        ? storyTr?.title
          ? "full"
          : "none"
        : translatedCount === 0 && !storyTr?.title
          ? "none"
          : "partial";

  // Mentions link to the world's public wiki only when that card is actually published there.
  const cardLinks: Record<string, string> = {};
  if (world && world.wiki?.visibility !== "private" && world.wikiPublishedAt) {
    const ids = new Set<string>();
    docs.forEach((d) => mentionIdsOf(d, ids));
    if (ids.size) {
      const rows = await db
        .select({ id: schema.publishedDocuments.documentId })
        .from(schema.publishedDocuments)
        .where(and(eq(schema.publishedDocuments.worldId, story.worldId), inArray(schema.publishedDocuments.documentId, [...ids])));
      for (const r of rows) cardLinks[r.id] = `/wiki/${world.slug}/${r.id}`;
    }
  }

  return {
    slug,
    lang: { ...lang, enabled: available },
    translation,
    title: storyTr?.title?.trim() || story.title,
    subtitle: storyTr?.subtitle?.trim() || story.subtitle,
    author: story.author,
    cover: story.cover,
    styling: story.styling ?? {},
    worldName: world?.name ?? "",
    cardLinks,
    chapters: chapters.map((c, i) => {
      const tr = translating ? pubI18n(c)[lang.current] : undefined;
      const translated = !!tr?.doc && hasTiptapContent(tr.doc);
      const base = ((c.publishedContent as any)?.doc as TiptapJSON) ?? EMPTY_DOC;
      return {
        id: c.id,
        title: (translating && (c.i18n as ChapterI18n)?.[lang.current]?.title?.trim()) || c.title,
        style: c.style ?? {},
        imageUrl: c.imageUrl,
        audioUrl: c.audioUrl,
        doc: docs[i],
        words: translated ? tr!.words || wordCount(tiptapToText(docs[i] as any)) : publishedWords(c) || wordCount(tiptapToText(docs[i] as any)),
        ...(translating && !translated && hasTiptapContent(base) ? { untranslated: true } : {}),
      };
    }),
  };
}
