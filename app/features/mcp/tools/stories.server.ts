// Interactive stories: the story-flow graph (scenes, choices, variables, settings) and publishing.
import { z } from "zod";
import { convertToInteractive, ensurePublicSlug, getStory } from "~/features/manuscript/manuscript.server";
import { flowChapters, getFlowRow, graphFromRow, publishFlow, unpublishFlow } from "~/features/story/flow.server";
import { newId } from "~/lib/ids";
import { actorOf, fail, worldFor, type McpContext } from "../context.server";
import { defineTool } from "../registry.server";
import { absUrl, appendDocs, docToMd, loadNames, mdToDoc, type Json, type Names } from "../util.server";
import { patchDoc } from "../write.server";

const worldId = z.string();
const storyId = z.string().describe("Interactive story id (list_stories).");
const json = z.record(z.string(), z.any());

async function flowFor(ctx: McpContext, wId: string, sId: string, write: boolean) {
  await worldFor(ctx, wId, write ? "editor" : "viewer", write);
  const story = (await getStory(wId, sId)) ?? fail(`Story ${sId} not found (list_stories).`);
  if (story.format !== "interactive") fail("This is a linear story. Convert it with edit_story_flow { convert: true } or use the chapter tools.");
  const row = (await getFlowRow(wId, story)) ?? fail("This story has no story flow document.");
  return { story, row, graph: graphFromRow(row) };
}

async function flowResult(ctx: McpContext, wId: string, sId: string, names?: Names) {
  const { story, row, graph } = await flowFor(ctx, wId, sId, false);
  const n = names ?? (await loadNames(wId));
  const chapters = await flowChapters(story.id);
  const choices = Object.values(graph.choices);
  return {
    storyId: story.id,
    title: story.title,
    flowDocId: row.id,
    publishedAt: story.flowPublishedAt?.toISOString() ?? null,
    publicUrl: story.published && story.publishSlug && story.flowPublishedAt ? absUrl(ctx, `/play/${story.publishSlug}`) : null,
    settings: graph.settings,
    chapters,
    variables: Object.values(graph.variables).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)),
    scenes: Object.values(graph.scenes).map((s) => ({
      ...s,
      isStart: graph.settings.startSceneId === s.id,
      markdown: docToMd(graph.texts[s.id] as Json, n),
      choices: choices.filter((c) => c.sceneId === s.id).sort((a, b) => a.sort - b.sort),
    })),
  };
}

export const storyTools = [
  defineTool({
    name: "get_story_flow",
    title: "Get interactive story graph",
    kind: "read",
    description:
      "An interactive story's graph: settings (start scene…), chapters, variables (stats, flags, relationship meters), scenes (title, chapter, text as Markdown, ending, on-enter effects) each with its choices (label, target scene, kind choice|check|input|auto, conditions, effects).",
    input: { worldId, storyId },
    run: async (args, ctx) => flowResult(ctx, args.worldId, args.storyId),
  }),

  defineTool({
    name: "edit_story_flow",
    title: "Edit interactive story",
    kind: "write",
    description:
      "Add, update or remove scenes, choices and variables of an interactive story in ONE live change (open story editors update immediately). Scenes/targets are referenced by id or title (also ones created in the same call). Scene text is Markdown with [[Card Title]] mentions and {{Variable}} tokens. Effects: {type:set|add|setProp|reveal|give|take, var (name) or varId, value/amount, card}; conditions: {mode:all|any, items:[{ref:{kind:var,var:'Courage'}, op:gte, value:3}]}. `convert: true` first turns a linear story into an interactive one.",
    input: {
      worldId,
      storyId,
      convert: z.boolean().optional(),
      settings: z.object({ startScene: z.string().optional(), allowRewind: z.boolean().optional(), showOdds: z.boolean().optional(), autoReveal: z.boolean().optional(), choiceStats: z.boolean().optional() }).optional(),
      variables: z
        .array(
          z.object({
            id: z.string().optional(),
            name: z.string().optional().describe("Used in text as {{name}}."),
            kind: z.enum(["number", "boolean", "text", "enum"]).optional(),
            initial: z.union([z.number(), z.boolean(), z.string(), z.null()]).optional(),
            min: z.number().nullable().optional(),
            max: z.number().nullable().optional(),
            options: z.array(z.string()).optional(),
            visible: z.boolean().optional(),
            group: z.string().optional(),
            description: z.string().optional(),
            display: z.enum(["value", "bar", "hearts"]).optional(),
            card: z.string().nullable().optional().describe("Card the value is about (portrait in the character sheet)."),
          }),
        )
        .optional(),
      scenes: z
        .array(
          z.object({
            id: z.string().optional(),
            title: z.string().optional(),
            chapter: z.string().nullable().optional().describe("Manuscript chapter id or title."),
            markdown: z.string().optional(),
            appendMarkdown: z.string().optional(),
            x: z.number().optional(),
            y: z.number().optional(),
            ending: z.object({ kind: z.enum(["good", "bad", "neutral", "continue"]), title: z.string() }).nullable().optional(),
            onEnter: z.array(json).optional(),
            tags: z.array(z.string()).optional(),
            note: z.string().optional().describe("Author-only note."),
            timer: z.object({ seconds: z.number(), choice: z.string().nullable() }).nullable().optional(),
          }),
        )
        .optional(),
      choices: z
        .array(
          z.object({
            id: z.string().optional(),
            scene: z.string().optional().describe("Scene the choice belongs to (id or title)."),
            label: z.string().optional(),
            target: z.string().nullable().optional().describe("Next scene (id or title)."),
            kind: z.enum(["choice", "check", "input", "auto"]).optional(),
            sort: z.number().optional(),
            conditions: json.nullable().optional(),
            showWhenLocked: z.boolean().optional(),
            lockedHint: z.string().optional(),
            effects: z.array(json).optional(),
            once: z.boolean().optional(),
            check: z.object({ var: z.string().nullable().optional(), formula: z.enum(["d20", "2d6", "chance", "threshold"]), dc: z.number(), failTarget: z.string().nullable().optional(), failEffects: z.array(json).optional() }).nullable().optional(),
            input: z.object({ var: z.string().nullable().optional(), placeholder: z.string().optional(), maxLength: z.number().optional() }).nullable().optional(),
          }),
        )
        .optional(),
      remove: z.array(z.object({ kind: z.enum(["scene", "choice", "variable"]), id: z.string() })).optional(),
    },
    run: async (args, ctx) => {
      const pre = await worldFor(ctx, args.worldId, "editor", true);
      if (args.convert) {
        const story = (await getStory(args.worldId, args.storyId)) ?? fail("Story not found.");
        await convertToInteractive(actorOf(ctx, args.worldId), story);
      }
      void pre;
      const { story, row, graph } = await flowFor(ctx, args.worldId, args.storyId, true);
      const names = await loadNames(args.worldId);
      const chapters = await flowChapters(story.id);
      const warnings: string[] = [];
      const scenes = { ...graph.scenes } as Record<string, Json>;
      const choices = { ...graph.choices } as Record<string, Json>;
      const vars = { ...graph.variables } as Record<string, Json>;
      const out = { scenes: {} as Record<string, Json>, choices: {} as Record<string, Json>, variables: {} as Record<string, Json> };
      const fragments: Record<string, Json> = {};
      const created = { scenes: [] as string[], choices: [] as string[], variables: [] as string[] };

      const varId = (ref: string | null | undefined) => {
        if (!ref) return null;
        const v = vars[ref] ?? Object.values(vars).find((x) => String(x.name).toLowerCase() === ref.toLowerCase());
        return v?.id ?? fail(`No variable “${ref}”. Variables: ${Object.values(vars).map((x) => x.name).join(", ") || "(none)"}.`);
      };
      const sceneId = (ref: string | null | undefined) => {
        if (!ref) return null;
        const s = scenes[ref] ?? Object.values(scenes).find((x) => String(x.title).toLowerCase() === ref.toLowerCase());
        return s?.id ?? fail(`No scene “${ref}”.`);
      };
      const cardId = (ref: string) => names.find(ref, ["card"])?.id ?? fail(`No card matches “${ref}”.`);
      const chapterId = (ref: string | null | undefined) => {
        if (ref === undefined) return undefined;
        if (!ref) return null;
        return (chapters.find((c) => c.id === ref || c.title.toLowerCase() === ref.toLowerCase()) ?? fail(`No chapter “${ref}”. Chapters: ${chapters.map((c) => c.title).join(", ")}.`)).id;
      };
      const effects = (list: Json[] | undefined) =>
        list?.map((e) => {
          const o: Json = { ...e, id: e.id ?? newId() };
          if (o.var !== undefined) (o.varId = varId(o.var)), delete o.var;
          if (o.card !== undefined) (o.cardId = cardId(o.card)), delete o.card;
          return o;
        });
      const conditions = (g: Json | null | undefined): Json | null | undefined => {
        if (!g) return g;
        return {
          ...g,
          mode: g.mode ?? "all",
          items: (g.items ?? []).map((it: Json) => {
            if (Array.isArray(it.items)) return conditions(it);
            const ref: Json = { ...(it.ref ?? {}) };
            if (ref.var !== undefined) (ref.varId = varId(ref.var)), delete ref.var;
            if (ref.card !== undefined) (ref.cardId = cardId(ref.card)), delete ref.card;
            if (ref.scene !== undefined) (ref.sceneId = sceneId(ref.scene)), delete ref.scene;
            if (ref.choice !== undefined) (ref.choiceId = ref.choice), delete ref.choice;
            return { ...it, id: it.id ?? newId(), ref };
          }),
        };
      };
      const clean = (o: Json) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

      for (const v of args.variables ?? []) {
        const exists = v.id && vars[v.id];
        const { card, ...rest } = v;
        const item: Json = clean(rest);
        if (card !== undefined) item.cardId = card ? cardId(card) : null;
        if (!exists) {
          if (!v.name) fail("New variables need a name.");
          const id = v.id || newId();
          Object.assign(item, { id, kind: v.kind ?? "number", initial: v.initial ?? (v.kind === "boolean" ? false : v.kind === "text" || v.kind === "enum" ? "" : 0), visible: v.visible ?? true, sort: Object.keys(vars).length }, clean(rest));
          item.id = id;
          vars[id] = item;
          created.variables.push(id);
        } else Object.assign(vars[v.id!], item);
        out.variables[item.id ?? v.id!] = item;
      }

      const maxX = Math.max(-340, ...Object.values(scenes).map((s) => s.x ?? 0));
      let nx = maxX + 340;
      for (const s of args.scenes ?? []) {
        const exists = !!(s.id && scenes[s.id]);
        const { chapter, markdown, appendMarkdown, timer, onEnter, ...rest } = s;
        const item: Json = clean(rest);
        const ch = chapterId(chapter);
        if (ch !== undefined) item.chapterId = ch;
        if (onEnter) item.onEnter = effects(onEnter);
        if (!exists) {
          const id = s.id || newId();
          Object.assign(item, { id, title: s.title ?? "New scene", chapterId: ch ?? chapters[0]?.id ?? null, x: s.x ?? nx, y: s.y ?? 0, onEnter: item.onEnter ?? [] });
          if (s.x === undefined) nx += 340;
          scenes[id] = item;
          created.scenes.push(id);
          if (!markdown) fragments[`scene:${id}`] = { type: "doc", content: [{ type: "paragraph" }] };
        } else Object.assign(scenes[s.id!], item);
        const id = item.id ?? s.id!;
        out.scenes[id] = { ...(out.scenes[id] ?? {}), ...item };
        if (markdown !== undefined || appendMarkdown) {
          const base = markdown !== undefined ? mdToDoc(markdown, names, warnings) : (graph.texts[id] as Json);
          fragments[`scene:${id}`] = appendMarkdown ? appendDocs(base, mdToDoc(appendMarkdown, names, warnings)) : base;
        }
      }
      // Timers reference choices, so resolve them after the choices below.
      const timers = (args.scenes ?? []).filter((s) => s.timer !== undefined);

      for (const c of args.choices ?? []) {
        const exists = !!(c.id && choices[c.id]);
        const { scene, target, check, input, conditions: cond, effects: eff, ...rest } = c;
        const item: Json = clean(rest);
        if (scene !== undefined) item.sceneId = sceneId(scene);
        if (target !== undefined) item.target = sceneId(target);
        if (eff) item.effects = effects(eff);
        if (cond !== undefined) item.conditions = conditions(cond);
        if (check !== undefined) item.check = check ? { varId: varId(check.var), formula: check.formula, dc: check.dc, failTarget: sceneId(check.failTarget), failEffects: effects(check.failEffects) ?? [] } : null;
        if (input !== undefined) item.input = input ? { varId: varId(input.var), placeholder: input.placeholder, maxLength: input.maxLength } : null;
        if (!exists) {
          if (!item.sceneId) fail("New choices need `scene`.");
          const id = c.id || newId();
          const siblings = Object.values(choices).filter((x) => x.sceneId === item.sceneId).length;
          Object.assign(item, { id, sort: c.sort ?? siblings + 1, kind: c.kind ?? "choice", label: c.label ?? "Continue", target: item.target ?? null, effects: item.effects ?? [] });
          choices[id] = item;
          created.choices.push(id);
        } else Object.assign(choices[c.id!], item);
        out.choices[item.id ?? c.id!] = { ...(out.choices[item.id ?? c.id!] ?? {}), ...item };
      }
      for (const s of timers) {
        const id = s.id && scenes[s.id] ? s.id : Object.values(scenes).find((x) => x.title === s.title)?.id;
        if (!id) continue;
        const t = s.timer ? { seconds: s.timer.seconds, choiceId: s.timer.choice ? (choices[s.timer.choice]?.id ?? Object.values(choices).find((c) => c.sceneId === id && c.label === s.timer!.choice)?.id ?? null) : null } : null;
        out.scenes[id] = { ...(out.scenes[id] ?? {}), timer: t };
      }

      const removeItems: Record<string, string[]> = {};
      for (const r of args.remove ?? []) {
        const col = r.kind === "scene" ? "scenes" : r.kind === "choice" ? "choices" : "variables";
        (removeItems[col] ??= []).push(r.id);
        if (r.kind === "scene") for (const c of Object.values(choices)) if (c.sceneId === r.id) (removeItems.choices ??= []).push(c.id);
      }

      const data: Json = {};
      for (const [k, v] of Object.entries(out)) if (Object.keys(v).length) data[k] = v;
      const settings: Json = { ...graph.settings };
      let settingsChanged = false;
      if (args.settings) {
        const { startScene, ...rest } = args.settings;
        Object.assign(settings, clean(rest));
        if (startScene !== undefined) settings.startSceneId = sceneId(startScene);
        settingsChanged = true;
      }
      if (!settings.startSceneId && created.scenes.length) ((settings.startSceneId = created.scenes[0]), (settingsChanged = true));
      if (settingsChanged) data.settings = settings;
      await patchDoc(args.worldId, row.id, { data, mergeItems: true, fragments, removeItems });
      return { ok: true, created, removed: removeItems, warnings, flow: await flowResult(ctx, args.worldId, story.id, names) };
    },
  }),

  defineTool({
    name: "publish_story_flow",
    title: "Publish interactive story",
    kind: "write",
    description: "Publish (or re-publish) an interactive story to its public player (/play/<slug>): secrets and author notes are stripped, only publishable cards are included.",
    input: { worldId, storyId },
    run: async (args, ctx) => {
      const { story } = await flowFor(ctx, args.worldId, args.storyId, true);
      const stats = await publishFlow(args.worldId, story, null, ensurePublicSlug);
      const fresh = (await getStory(args.worldId, story.id))!;
      return { ok: true, ...stats, publicUrl: absUrl(ctx, `/play/${fresh.publishSlug}`) };
    },
  }),

  defineTool({
    name: "unpublish_story_flow",
    title: "Unpublish interactive story",
    kind: "write",
    description: "Take an interactive story's public player offline.",
    input: { worldId, storyId },
    run: async (args, ctx) => {
      const { story } = await flowFor(ctx, args.worldId, args.storyId, true);
      await unpublishFlow(story.id);
      return { ok: true };
    },
  }),
];
