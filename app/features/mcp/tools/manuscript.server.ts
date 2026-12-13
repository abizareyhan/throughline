// Manuscript (linear manuscripts): stories, chapters (text = the chapter's current draft), publishing.
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  createChapter,
  createStory,
  deleteChapter,
  deleteStory,
  getChapter,
  getStory,
  listStories,
  loadStory,
  publishAll,
  publishChapter,
  unpublishAll,
  unpublishChapter,
  updateChapter,
  updateStory,
} from "~/features/manuscript/manuscript.server";
import { db, schema } from "~/lib/db.server";
import { actorOf, fail, worldFor, type McpContext } from "../context.server";
import { defineTool } from "../registry.server";
import { absUrl, appendDocs, docToMd, loadNames, mdToDoc, type Json, type Names } from "../util.server";
import { patchDoc } from "../write.server";

const worldId = z.string();
const storyId = z.string().describe("Story id (list_stories).");
const chapterRef = z.string().describe("Chapter id or exact title.");
const cover = z
  .object({ style: z.enum(["hardcover", "paperback", "paper"]).optional(), color: z.string().optional(), imageUrl: z.string().optional(), texture: z.enum(["none", "linen", "leather", "grain", "dots"]).optional(), title: z.string().optional(), subtitle: z.string().optional(), textColor: z.string().optional() })
  .optional();

async function storyFor(ctx: McpContext, wId: string, sId: string, write: boolean) {
  const access = await worldFor(ctx, wId, write ? "editor" : "viewer", write);
  const story = (await getStory(wId, sId)) ?? fail(`Story ${sId} not found in this world (list_stories).`);
  return { ...access, story };
}

async function chapterFor(storyIdValue: string, ref: string) {
  const byId = await getChapter(storyIdValue, ref);
  if (byId) return byId;
  const all = await db.select().from(schema.chapters).where(eq(schema.chapters.storyId, storyIdValue));
  return all.find((c) => c.title.trim().toLowerCase() === ref.trim().toLowerCase()) ?? fail(`No chapter “${ref}”. Chapters: ${all.map((c) => c.title).join(", ")}.`);
}

async function writeDraft(wId: string, draftId: string | null, names: Names, warnings: string[], md?: string, appendMd?: string) {
  if (md === undefined && !appendMd) return;
  if (!draftId) fail("This chapter has no draft (interactive stories keep their text in scenes — use edit_story_flow).");
  let base: Json;
  if (md !== undefined) base = mdToDoc(md, names, warnings);
  else {
    const row = await db.query.documents.findFirst({ where: eq(schema.documents.id, draftId), columns: { content: true } });
    base = (row?.content as Json) ?? { type: "doc", content: [] };
  }
  await patchDoc(wId, draftId, { body: appendMd ? appendDocs(base, mdToDoc(appendMd, names, warnings)) : base });
}

async function storyResult(ctx: McpContext, wId: string, sId: string, withText = true) {
  const story = await loadStory(wId, sId);
  if (!story) fail("Story not found.");
  let texts = new Map<string, string>();
  if (withText) {
    const ids = story.chapters.map((c) => c.currentDraftId).filter((x): x is string => !!x);
    const names = await loadNames(wId);
    const rows = ids.length ? await db.select({ id: schema.documents.id, content: schema.documents.content }).from(schema.documents).where(and(eq(schema.documents.worldId, wId), inArray(schema.documents.id, ids))) : [];
    texts = new Map(rows.map((r) => [r.id, docToMd(r.content as Json, names)]));
  }
  return {
    ...story,
    publicUrl: story.published && story.publishSlug ? absUrl(ctx, `/${story.format === "interactive" ? "play" : "read"}/${story.publishSlug}`) : null,
    chapters: story.chapters.map((c) => ({ ...c, drafts: c.drafts.map((d) => ({ id: d.id, name: d.name, words: d.words })), ...(withText && c.currentDraftId ? { markdown: texts.get(c.currentDraftId) ?? "" } : {}) })),
  };
}

export const manuscriptTools = [
  defineTool({
    name: "list_stories",
    title: "List Manuscript stories",
    kind: "read",
    description: "Manuscript manuscripts of a world: title, format (linear manuscript or interactive story), chapter / published counts, words.",
    input: { worldId },
    output: { stories: z.array(z.any()) },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId);
      return { stories: await listStories(args.worldId) };
    },
  }),

  defineTool({
    name: "get_story",
    title: "Get Manuscript story",
    kind: "read",
    description: "A story with its chapters (current draft text as Markdown, drafts, publish state), notes and public link. Interactive stories: the scenes are in get_story_flow.",
    input: { worldId, storyId, includeText: z.boolean().optional().describe("Chapter Markdown (default true).") },
    run: async (args, ctx) => {
      await storyFor(ctx, args.worldId, args.storyId, false);
      return storyResult(ctx, args.worldId, args.storyId, args.includeText !== false);
    },
  }),

  defineTool({
    name: "create_story",
    title: "Create Manuscript story",
    kind: "write",
    description: "Start a manuscript (linear, default) or an interactive story. Linear stories can be given their chapters as Markdown right away.",
    input: {
      worldId,
      title: z.string().min(1),
      subtitle: z.string().optional(),
      author: z.string().optional(),
      format: z.enum(["linear", "interactive"]).optional(),
      cover,
      chapters: z.array(z.object({ title: z.string(), markdown: z.string().optional() })).optional().describe("Linear stories: initial chapters. [[Card Title]] mentions link to cards."),
    },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId, "editor", true);
      const actor = actorOf(ctx, args.worldId);
      const id = await createStory(actor, world, { title: args.title, subtitle: args.subtitle, author: args.author ?? ctx.user.username, cover: args.cover, format: args.format });
      const warnings: string[] = [];
      if (args.chapters?.length && args.format !== "interactive") {
        const names = await loadNames(args.worldId);
        const first = (await loadStory(args.worldId, id))!.chapters[0];
        for (const [i, ch] of args.chapters.entries()) {
          const chapter = i === 0 && first ? (await getChapter(id, first.id))! : (await getChapter(id, await createChapter(actor, id, { title: ch.title })))!;
          if (i === 0) await updateChapter(chapter, { title: ch.title });
          await writeDraft(args.worldId, chapter.currentDraftId, names, warnings, ch.markdown);
        }
      }
      return { ...(await storyResult(ctx, args.worldId, id, false)), warnings };
    },
  }),

  defineTool({
    name: "update_story",
    title: "Update Manuscript story",
    kind: "write",
    idempotent: true,
    description: "Change a story's title, subtitle, author, cover or reader styling.",
    input: {
      worldId,
      storyId,
      title: z.string().optional(),
      subtitle: z.string().nullable().optional(),
      author: z.string().nullable().optional(),
      cover,
      styling: z.object({ font: z.string().optional(), mode: z.enum(["dark", "light"]).optional(), background: z.string().optional(), readingMode: z.enum(["scroll", "paged"]).optional() }).optional(),
    },
    run: async (args, ctx) => {
      const { story } = await storyFor(ctx, args.worldId, args.storyId, true);
      await updateStory(story, { title: args.title, subtitle: args.subtitle, author: args.author, cover: args.cover, styling: args.styling });
      return storyResult(ctx, args.worldId, story.id, false);
    },
  }),

  defineTool({
    name: "delete_story",
    title: "Delete Manuscript story",
    kind: "destructive",
    description: "Permanently delete a story with its chapters, drafts, notes and (for interactive stories) its scene graph.",
    input: { worldId, storyId },
    run: async (args, ctx) => {
      const { story } = await storyFor(ctx, args.worldId, args.storyId, true);
      await deleteStory(args.worldId, story.id);
      return { ok: true, deleted: story.id };
    },
  }),

  defineTool({
    name: "create_chapter",
    title: "Create chapter",
    kind: "write",
    description: "Add a chapter (at the end, or after another chapter) with optional Markdown text. Changes appear live for anyone writing in Manuscript.",
    input: { worldId, storyId, title: z.string().min(1), markdown: z.string().optional(), after: chapterRef.optional() },
    run: async (args, ctx) => {
      const { story } = await storyFor(ctx, args.worldId, args.storyId, true);
      const after = args.after ? (await chapterFor(story.id, args.after)).id : null;
      const id = await createChapter(actorOf(ctx, args.worldId), story.id, { title: args.title, afterId: after, noDraft: story.format === "interactive" });
      const warnings: string[] = [];
      const chapter = (await getChapter(story.id, id))!;
      if (args.markdown) await writeDraft(args.worldId, chapter.currentDraftId, await loadNames(args.worldId), warnings, args.markdown);
      return { chapterId: id, warnings, story: await storyResult(ctx, args.worldId, story.id, false) };
    },
  }),

  defineTool({
    name: "update_chapter",
    title: "Update chapter",
    kind: "write",
    description: "Rename a chapter and/or replace or append the text of its current draft (Markdown; [[Card Title]] mentions). Applied live to open Manuscript editors. Published chapters keep their published snapshot until publish_story.",
    input: {
      worldId,
      storyId,
      chapter: chapterRef,
      title: z.string().optional(),
      markdown: z.string().optional().describe("Replace the current draft's text."),
      appendMarkdown: z.string().optional(),
      imageUrl: z.string().nullable().optional(),
    },
    run: async (args, ctx) => {
      const { story } = await storyFor(ctx, args.worldId, args.storyId, true);
      const chapter = await chapterFor(story.id, args.chapter);
      if (args.title !== undefined || args.imageUrl !== undefined) await updateChapter(chapter, { title: args.title, imageUrl: args.imageUrl });
      const warnings: string[] = [];
      await writeDraft(args.worldId, chapter.currentDraftId, await loadNames(args.worldId), warnings, args.markdown, args.appendMarkdown);
      const result = await storyResult(ctx, args.worldId, story.id, true);
      return { chapter: result.chapters.find((c) => c.id === chapter.id), warnings };
    },
  }),

  defineTool({
    name: "delete_chapter",
    title: "Delete chapter",
    kind: "destructive",
    description: "Delete a chapter and its drafts (its notes become general story notes).",
    input: { worldId, storyId, chapter: chapterRef },
    run: async (args, ctx) => {
      const { story } = await storyFor(ctx, args.worldId, args.storyId, true);
      const chapter = await chapterFor(story.id, args.chapter);
      await deleteChapter(args.worldId, chapter);
      return { ok: true, deleted: chapter.id };
    },
  }),

  defineTool({
    name: "publish_story",
    title: "Publish story / chapter",
    kind: "write",
    description: "Publish one chapter (or every chapter) of a linear story to its public reader link (/read/<slug>). Secrets are stripped from the published snapshot. Interactive stories: publish_story_flow.",
    input: { worldId, storyId, chapter: chapterRef.optional().describe("Omit to publish every chapter.") },
    run: async (args, ctx) => {
      const { story } = await storyFor(ctx, args.worldId, args.storyId, true);
      if (args.chapter) await publishChapter(args.worldId, story, await chapterFor(story.id, args.chapter));
      else await publishAll(args.worldId, story);
      return storyResult(ctx, args.worldId, story.id, false);
    },
  }),

  defineTool({
    name: "unpublish_story",
    title: "Unpublish story / chapter",
    kind: "write",
    description: "Take one chapter (or the whole story) off the public reader.",
    input: { worldId, storyId, chapter: chapterRef.optional() },
    run: async (args, ctx) => {
      const { story } = await storyFor(ctx, args.worldId, args.storyId, true);
      if (args.chapter) await unpublishChapter(story, (await chapterFor(story.id, args.chapter)).id);
      else await unpublishAll(story.id);
      return storyResult(ctx, args.worldId, story.id, false);
    },
  }),
];
