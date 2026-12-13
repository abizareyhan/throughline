import { fail, guard, json, readBody, worldApi } from "~/lib/api.server";
import {
  createChapter,
  createDraft,
  createNote,
  createStory,
  deleteChapter,
  deleteDraft,
  deleteNote,
  deleteStory,
  exportPayload,
  getChapter,
  getDraft,
  getStory,
  getStoryNote,
  listStories,
  loadStory,
  moveChapter,
  publishAll,
  publishChapter,
  renameDraft,
  reorderChapters,
  storyQuota,
  styleAllChapters,
  switchDraft,
  unpublishAll,
  unpublishChapter,
  updateChapter,
  updateNote,
  updateStory,
} from "~/features/manuscript/manuscript.server";
import { cardSnaps, publishFlow, unpublishFlow } from "~/features/story/flow.server";
import { convertToInteractive, ensurePublicSlug } from "~/features/manuscript/manuscript.server";
import type { Route } from "./+types/manuscript";

/**
 * Manuscript API.
 *  GET  ?storyId=…   → { story }            (full story: chapters, drafts, notes)
 *  GET  ?export=…    → { export }           (current drafts, secrets stripped)
 *  GET               → { stories, quota }
 *  POST { intent, … } → mutations; story-scoped intents answer with the refreshed { story }.
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const url = new URL(request.url);
  const storyId = url.searchParams.get("storyId");
  if (storyId) {
    const story = await loadStory(world.id, storyId);
    return story ? json({ story }) : fail("Story not found", 404);
  }
  // Interactive stories: every card with the data the story engine uses (hidden ones flagged).
  if (url.searchParams.get("flowCards")) return json({ cards: await cardSnaps(world.id, { forAuthor: true }) });
  const exp = url.searchParams.get("export");
  if (exp) {
    const payload = await exportPayload(world.id, exp);
    return payload ? json({ export: payload }) : fail("Story not found", 404);
  }
  return json({ stories: await listStories(world.id), quota: await storyQuota(world) });
}

export async function action({ request, params }: Route.ActionArgs) {
  const { world, user } = await worldApi(request, params.worldId, "editor");
  const body = await readBody<Record<string, any>>(request);
  const actor = { worldId: world.id, userId: user.id, plan: user.plan };

  return guard(async () => {
    if (body.intent === "createStory") {
      const id = await createStory(actor, world, {
        title: body.title,
        subtitle: body.subtitle,
        author: body.author ?? user.username,
        cover: body.cover,
        format: body.format === "interactive" ? "interactive" : "linear",
      });
      return json({ id });
    }

    const story = body.storyId ? await getStory(world.id, String(body.storyId)) : null;
    if (!story) return fail("Story not found", 404);
    const done = async (extra: Record<string, unknown> = {}) => json({ ...extra, story: await loadStory(world.id, story.id) });
    const chapter = body.chapterId ? await getChapter(story.id, String(body.chapterId)) : null;
    const noChapter = () => fail("Chapter not found", 404);

    switch (body.intent) {
      // ─── Story ──────────────────────────────────────────────────────
      case "updateStory":
        await updateStory(story, { title: body.title, subtitle: body.subtitle, author: body.author, cover: body.cover, styling: body.styling, i18n: body.i18n });
        return done();
      case "deleteStory":
        await deleteStory(world.id, story.id);
        return json({ ok: true });

      // ─── Chapters ───────────────────────────────────────────────────
      case "createChapter": {
        const id = await createChapter(actor, story.id, { title: body.title, afterId: body.afterId ?? null, noDraft: story.format === "interactive" });
        return done({ chapterId: id });
      }
      case "updateChapter":
        if (!chapter) return noChapter();
        await updateChapter(chapter, { title: body.title, style: body.style, imageUrl: body.imageUrl, audioUrl: body.audioUrl, i18n: body.i18n });
        return done();
      case "styleAllChapters":
        await styleAllChapters(story.id, body.style ?? {});
        return done();
      case "moveChapter":
        if (!chapter) return noChapter();
        await moveChapter(story.id, chapter.id, Number(body.dir) || 1);
        return done();
      case "reorderChapters":
        if (!Array.isArray(body.ids)) return fail("ids required");
        await reorderChapters(story.id, body.ids);
        return done();
      case "deleteChapter":
        if (!chapter) return noChapter();
        await deleteChapter(world.id, chapter);
        return done();

      // ─── Drafts ─────────────────────────────────────────────────────
      case "createDraft": {
        if (!chapter) return noChapter();
        const id = await createDraft(actor, chapter, { name: body.name, fromDraftId: body.fromDraftId ?? null, content: body.content });
        return done({ draftId: id });
      }
      case "renameDraft":
      case "switchDraft":
      case "deleteDraft": {
        if (!chapter) return noChapter();
        const draft = await getDraft(world.id, String(body.draftId));
        if (!draft || (draft.meta as any)?.chapterId !== chapter.id) return fail("Draft not found", 404);
        if (body.intent === "renameDraft") await renameDraft(world.id, draft.id, String(body.name ?? ""));
        else if (body.intent === "switchDraft") await switchDraft(chapter, draft.id);
        else if (!(await deleteDraft(world.id, chapter, draft.id))) return fail("A chapter needs at least one draft.");
        return done();
      }

      // ─── Notes ──────────────────────────────────────────────────────
      case "createNote": {
        if (body.chapterId && !chapter) return noChapter();
        const id = await createNote(actor, story.id, { chapterId: chapter?.id ?? null, anchorText: body.anchorText, title: body.title });
        return done({ noteId: id });
      }
      case "updateNote": {
        const note = await getStoryNote(world.id, story.id, String(body.noteId));
        if (!note) return fail("Note not found", 404);
        if (body.moveTo && !(await getChapter(story.id, String(body.moveTo)))) return noChapter();
        await updateNote(note.id, note, { title: body.title, chapterId: "moveTo" in body ? body.moveTo || null : undefined });
        return done();
      }
      case "deleteNote": {
        const note = await getStoryNote(world.id, story.id, String(body.noteId));
        if (!note) return fail("Note not found", 404);
        await deleteNote(world.id, note.id);
        return done();
      }

      // ─── Publishing ─────────────────────────────────────────────────
      case "publishChapter":
        if (!chapter) return noChapter();
        await publishChapter(world.id, story, chapter, body.override);
        return done();
      case "unpublishChapter":
        if (!chapter) return noChapter();
        await unpublishChapter(story, chapter.id);
        return done();
      case "publishAll":
        await publishAll(world.id, story, body.overrides ?? {});
        return done();
      case "unpublishAll":
        await unpublishAll(story.id);
        return done();

      // ─── Interactive stories ────────────────────────────────────────
      case "convertToInteractive": {
        const flowDocId = await convertToInteractive(actor, story);
        return done({ flowDocId });
      }
      case "publishFlow": {
        if (story.format !== "interactive") return fail("Only interactive stories have a story flow.");
        const result = await publishFlow(world.id, story, body.graph, ensurePublicSlug);
        return done({ published: result });
      }
      case "unpublishFlow":
        await unpublishFlow(story.id);
        return done();
    }
    return fail("Unknown intent");
  });
}
