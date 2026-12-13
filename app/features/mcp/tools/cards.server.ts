// Cards (typed, titled blocks) and notes.
import { z } from "zod";
import type { CardBlockWithDoc } from "~/collab/kinds";
import type { DocPatch } from "~/collab/ydoc.server";
import { newId } from "~/lib/ids";
import { invalidateNameIndex } from "~/lib/links.server";
import { createDocument } from "~/lib/world.server";
import { syncProps } from "~/routes/api/types";
import { actorOf, docFor, fail, worldFor } from "../context.server";
import { defineTool } from "../registry.server";
import { loadTypes, serializeBlocks, serializeDoc, sortedBlocks } from "../read.server";
import { appUrl, appendDocs, EMPTY_DOC, loadNames, mdToDoc, mdToSections, type Json } from "../util.server";
import { listEpochs } from "~/lib/epochs.server";
import { cardContextIds, withoutContext } from "~/lib/contexts";
import { ensureContext, listContexts } from "~/lib/contexts.server";
import { applyContextProperties, applyProperties, applyTemporalProperties, blockOpsPatch, freshDoc, patchDoc, sectionsIntoBlocks, setColumns, type BlockOp, type PropInput } from "../write.server";
import { resolveFolder } from "./documents.server";
import { coverAsLooks } from "./images.server";

const PROPERTY_KINDS = ["text", "number", "card", "cards", "tags", "date", "select", "url", "boolean"] as const;
const propValue = z.union([z.string(), z.number(), z.boolean(), z.array(z.string()), z.null()]);
const properties = z
  .union([
    z.record(z.string(), propValue),
    z.array(z.object({ name: z.string(), value: propValue, kind: z.enum(PROPERTY_KINDS).optional().describe("Only used when the property doesn't exist yet."), options: z.array(z.string()).optional() })),
  ])
  .describe(
    'Property values by name, e.g. {"Age": 16, "Club": "[[Photography Club]]", "Friends": ["Mina", "Theo"]}. Card references take titles, aliases or ids. Unknown names become card-only properties (kind inferred, or pass the array form with `kind`). null clears a value.',
  );
const markdownDoc =
  "Markdown. `## Heading` starts a new titled block; [[Card Title]], [[Title|shown text]] or [[docId]] become mentions (links + backlinks); ==highlight==, tables, lists, quotes supported.";

const normProps = (p: z.infer<typeof properties> | undefined): PropInput[] =>
  !p ? [] : Array.isArray(p) ? p : Object.entries(p).map(([name, value]) => ({ name, value }));

const position = z.union([z.enum(["start", "end"]), z.object({ after: z.string() }), z.object({ before: z.string() })]).describe('"start", "end" (default), {"after": block} or {"before": block} — block = id or title.');
const blockRef = z.string().describe("Block id or title.");
const blockOp = z.discriminatedUnion("op", [
  z.object({
    op: z.literal("add"),
    kind: z.enum(["text", "media", "embed"]).optional().describe("text (default), media (image/audio/video by src) or embed (a map, canvas, timeline, tree or note by docId)."),
    title: z.string().optional(),
    markdown: z.string().optional().describe(markdownDoc),
    docId: z.string().optional().describe("embed: the document to embed (id or title)."),
    src: z.string().optional().describe("media: /media/<id> from list_media / import_media_from_url, or an https URL."),
    caption: z.string().optional(),
    position: position.optional(),
    hidden: z.boolean().optional().describe("Hide the block from the published wiki."),
    hideTitle: z.boolean().optional(),
  }),
  z.object({
    op: z.literal("update"),
    block: blockRef,
    title: z.string().optional(),
    markdown: z.string().optional().describe("Replace the block's text. " + markdownDoc),
    appendMarkdown: z.string().optional().describe("Append to the block's text."),
    hidden: z.boolean().optional(),
    hideTitle: z.boolean().optional(),
    src: z.string().optional(),
    caption: z.string().optional(),
  }),
  z.object({ op: z.literal("remove"), block: blockRef }),
  z.object({ op: z.literal("move"), block: blockRef, position }),
]);

async function cardResult(ctx: Parameters<typeof appUrl>[0], docId: string, warnings: string[]) {
  const doc = await freshDoc(docId);
  const [names, types] = await Promise.all([loadNames(doc.worldId), loadTypes(doc.worldId)]);
  return { id: doc.id, url: appUrl(ctx, doc.worldId, doc.id), warnings, card: await serializeDoc(ctx, doc, names, types, { format: "markdown", links: false }) };
}

export const cardTools = [
  defineTool({
    name: "create_card",
    title: "Create card",
    kind: "write",
    description:
      "Create a card (character, place, item… — any type of the world). The card starts with its type's properties and template blocks; `markdown` sections fill template blocks with the same heading and add the rest as new blocks. Returns the new card.",
    input: {
      worldId: z.string(),
      title: z.string().min(1),
      type: z.string().optional().describe("Type name, path (Character/Student) or id — see get_world / list_types."),
      aliases: z.array(z.string()).optional(),
      properties: properties.optional(),
      markdown: z.string().optional().describe(markdownDoc + " Text before the first heading goes into the first empty template block (or an “Overview” block)."),
      blocks: z.array(z.object({ title: z.string(), markdown: z.string().optional() })).optional().describe("Alternative to `markdown`: explicit titled blocks."),
      useTemplate: z.boolean().optional().describe("Start from the type's template blocks (default true)."),
      coverUrl: z.string().optional().describe("Cover image URL (/media/<id> or https)."),
      folder: z.string().optional().describe("Folder id or name."),
      parent: z.string().optional().describe("Nest under another card (id or title)."),
      hidden: z.boolean().optional().describe("Keep this card off the published wiki."),
    },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const [names, types] = await Promise.all([loadNames(args.worldId), loadTypes(args.worldId)]);
      const type = args.type ? types.get(args.type) : null;
      const folderId = await resolveFolder(args.worldId, args.folder);
      const parent = args.parent ? names.get(args.parent) : null;
      const aliases = (args.aliases ?? []).map((a) => a.trim()).filter(Boolean);
      const id = await createDocument({
        ...actorOf(ctx, args.worldId),
        kind: "card",
        title: args.title,
        typeId: type?.id ?? null,
        folderId: folderId ?? null,
        parentId: parent?.id ?? null,
        aliases,
        ...(args.useTemplate === false ? { content: { blocks: [{ id: newId(), kind: "text", title: "Overview", sort: 1, doc: null }] } } : {}),
      });
      invalidateNameIndex(args.worldId);
      names.add({ id, title: args.title.trim(), aliases, kind: "card", typeId: type?.id ?? null, folderId: folderId ?? null });
      const row = await freshDoc(id);
      const warnings: string[] = [];
      const patch: DocPatch = {};
      const meta: Record<string, unknown> = {};
      if (args.coverUrl) meta.coverUrl = args.coverUrl;
      if (args.hidden) meta.hidden = true;
      const props = normProps(args.properties);
      if (props.length) meta.properties = applyProperties(row.properties ?? [], props, [], names, warnings);
      if (Object.keys(meta).length) patch.meta = meta;

      const existing = sortedBlocks(row);
      const sections = args.markdown ? mdToSections(args.markdown, names, warnings) : [];
      if (args.markdown && sections.length && !/^\s*#{1,2}\s/.test(args.markdown)) {
        const firstEmpty = existing.find((b) => b.kind === "text" && !b.doc);
        if (firstEmpty) sections[0].title = firstEmpty.title;
      }
      for (const b of args.blocks ?? []) sections.push({ title: b.title, doc: b.markdown ? mdToDoc(b.markdown, names, warnings) : null });
      if (sections.length) patch.blocks = sectionsIntoBlocks(existing, sections);
      if (patch.meta || patch.blocks) await patchDoc(args.worldId, id, patch);
      return cardResult(ctx, id, warnings);
    },
  }),

  defineTool({
    name: "update_card",
    title: "Update card",
    kind: "write",
    description:
      "Change a card: title, type (properties re-sync to the new type, matching values kept), aliases, properties by name (in temporal worlds also per period via temporalProperties; per context — Public, Private… — via contexts/contextProperties), cover, icon, wiki visibility, folder/parent, and text. `markdown` with mode append (default) adds new blocks; mode replace makes the card's blocks exactly the Markdown sections (embeds/media blocks are dropped). For block-level edits use edit_card_blocks. Applied live to open editors.",
    input: {
      cardId: z.string(),
      title: z.string().optional(),
      type: z.string().nullable().optional().describe("Type name/path/id, or null for no type."),
      aliases: z.array(z.string()).optional().describe("Replaces the alias list."),
      addAliases: z.array(z.string()).optional(),
      properties: properties.optional(),
      removeProperties: z.array(z.string()).optional().describe("Card-only properties are removed; type properties are cleared."),
      temporalProperties: z
        .array(
          z.object({
            name: z.string().describe("Property name or id."),
            period: z.string().describe("Period name or id (list_epochs), or specific date (@YYYY-MM-DD or YYYY-MM-DD)."),
            value: propValue.optional(),
            clear: z.boolean().optional().describe("Remove the value set for this period — it inherits the one before again."),
          }),
        )
        .optional()
        .describe("Temporal worlds: the value a property has from a period on, inherited by later periods until one sets its own. `properties` sets the default (before the first period)."),
      contexts: z
        .array(z.string())
        .optional()
        .describe("Replaces the card's ordered list of property contexts (names or ids, e.g. [\"Public\", \"Private\"]); unknown names are created. Values in contexts left out are removed."),
      contextProperties: z
        .array(
          z.object({
            name: z.string().describe("Property name or id."),
            context: z.string().describe("Context name or id (list_contexts); an unknown name is created and added to the card."),
            period: z.string().optional().describe("Temporal worlds: period name/id or date — the value holds from then on in this context. Omit to set the context's baseline."),
            value: propValue.optional(),
            clear: z.boolean().optional().describe("With `period`: remove that period's value in this context. Without: remove all of this property's values in the context (it shows the default again)."),
          }),
        )
        .optional()
        .describe(
          "Property values that differ per context (Public, Private, With family…). In a context a value resolves as: its own value for the period in effect → its own baseline → the default value. A context keeps its value through later periods until changed.",
        ),
      coverUrl: z.string().nullable().optional().describe("Replaces the primary look's image (the cover); null removes every look. Several looks: add_card_look & co."),
      icon: z.string().nullable().optional(),
      hidden: z.boolean().optional(),
      folder: z.string().nullable().optional(),
      parent: z.string().nullable().optional().describe("Parent card id/title, or null for top level."),
      markdown: z.string().optional().describe(markdownDoc),
      markdownMode: z.enum(["append", "replace"]).optional(),
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const [names, types] = await Promise.all([loadNames(doc.worldId), loadTypes(doc.worldId)]);
      const warnings: string[] = [];
      const meta: Record<string, unknown> = {};
      if (args.title !== undefined) meta.title = args.title.trim() || doc.title;
      let props = doc.properties ?? [];
      if (args.type !== undefined) {
        const t = args.type ? types.get(args.type) : null;
        meta.typeId = t?.id ?? null;
        props = syncProps(props, types.defs(t?.id ?? null));
      }
      if (args.properties || args.removeProperties?.length) props = applyProperties(props, normProps(args.properties), args.removeProperties ?? [], names, warnings);
      if (args.temporalProperties?.length) props = applyTemporalProperties(props, args.temporalProperties, await listEpochs(doc.worldId), names, warnings);
      if (args.contexts || args.contextProperties?.length) {
        // resolve (and create) contexts by name, keep the card's list in step with the values
        const known = await listContexts(doc.worldId);
        const resolve = async (ref: string): Promise<string> => {
          const byId = known.find((c) => c.id === ref);
          if (byId) return byId.id;
          const { context, created } = await ensureContext(doc.worldId, ref, known);
          if (created) warnings.push(`Created context “${context.name}”.`);
          return context.id;
        };
        const before = cardContextIds(doc.meta);
        let ids = before;
        if (args.contexts) {
          ids = [];
          for (const ref of args.contexts) if (ref.trim()) ids.push(await resolve(ref));
          ids = [...new Set(ids)];
          for (const gone of before.filter((id) => !ids.includes(id))) props = props.map((p) => withoutContext(p, gone));
        }
        if (args.contextProperties?.length) {
          const map = new Map<string, string>();
          for (const u of args.contextProperties) if (!map.has(u.context) && u.context.trim()) map.set(u.context, await resolve(u.context));
          props = applyContextProperties(props, args.contextProperties, map, await listEpochs(doc.worldId), names, warnings);
          for (const id of map.values()) if (!ids.includes(id)) ids = [...ids, id];
        }
        if (ids.join() !== before.join()) meta.contexts = ids;
      }
      if (props !== doc.properties) meta.properties = props;
      if (args.aliases || args.addAliases) {
        const list = [...(args.aliases ?? doc.aliases ?? []), ...(args.addAliases ?? [])].map((a) => a.trim()).filter(Boolean);
        meta.aliases = [...new Set(list)];
      }
      if (args.coverUrl !== undefined) Object.assign(meta, coverAsLooks(doc, args.coverUrl));
      if (args.icon !== undefined) meta.icon = args.icon;
      if (args.hidden !== undefined) meta.hidden = args.hidden;
      const patch: DocPatch = Object.keys(meta).length ? { meta } : {};

      if (args.markdown) {
        const sections = mdToSections(args.markdown, names, warnings, "Notes");
        if (args.markdownMode === "replace") {
          patch.blocks = sections.map((s, i) => ({ id: newId(), kind: "text", title: s.title, sort: i + 1, doc: s.doc }) as CardBlockWithDoc);
        } else {
          const existing = sortedBlocks(doc);
          let sort = existing.at(-1)?.sort ?? 0;
          patch.blocks = [...existing, ...sections.map((s) => ({ id: newId(), kind: "text", title: s.title, sort: ++sort, doc: s.doc ?? EMPTY_DOC }) as CardBlockWithDoc)];
        }
      }
      if (Object.keys(patch).length) await patchDoc(doc.worldId, doc.id, patch);
      const folderId = await resolveFolder(doc.worldId, args.folder);
      const parentId = args.parent === undefined ? undefined : args.parent ? names.get(args.parent).id : null;
      if (folderId !== undefined || parentId !== undefined) await setColumns(doc.worldId, doc.id, { folderId, parentId });
      return cardResult(ctx, doc.id, warnings);
    },
  }),

  defineTool({
    name: "edit_card_blocks",
    title: "Edit card blocks",
    kind: "write",
    description:
      "Section-level edits on a card, applied in order as ONE live change. A card body is one document; its blocks are the `##` sections (heading + text) and the media / gallery / tool / embedded-document blocks in it. Ops: add (text from Markdown, media, or an embedded map/canvas/timeline/tree/note), update (title, replace or append Markdown, hide from the wiki), remove, move. The card body is rewritten, so prefer one call with several ops over many calls.",
    input: { cardId: z.string(), operations: z.array(blockOp).min(1).max(50) },
    output: { results: z.array(z.any()), blocks: z.array(z.any()), warnings: z.array(z.string()) },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const names = await loadNames(doc.worldId);
      const warnings: string[] = [];
      const { patch, results } = await blockOpsPatch(doc, args.operations as BlockOp[], names, warnings);
      await patchDoc(doc.worldId, doc.id, patch);
      const fresh = await freshDoc(doc.id);
      return { results, blocks: serializeBlocks(fresh, names, "markdown"), warnings };
    },
  }),

  defineTool({
    name: "create_note",
    title: "Create note",
    kind: "write",
    description: "Create a loose note page (untyped rich text) from Markdown. [[Card Title]] mentions become links.",
    input: {
      worldId: z.string(),
      title: z.string().min(1),
      markdown: z.string().optional().describe(markdownDoc),
      folder: z.string().optional(),
      parent: z.string().optional().describe("Nest under this document (id or title)."),
    },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId, "editor", true);
      const names = await loadNames(args.worldId);
      const folderId = await resolveFolder(args.worldId, args.folder);
      const parent = args.parent ? names.get(args.parent) : null;
      const id = await createDocument({ ...actorOf(ctx, args.worldId), kind: "note", title: args.title, folderId: folderId ?? null, parentId: parent?.id ?? null });
      const warnings: string[] = [];
      if (args.markdown) await patchDoc(args.worldId, id, { body: mdToDoc(args.markdown, names, warnings) });
      const doc = await freshDoc(id);
      return { id, title: doc.title, url: appUrl(ctx, args.worldId, id), warnings };
    },
  }),

  defineTool({
    name: "update_note",
    title: "Update note",
    kind: "write",
    description: "Rename a note and/or replace or append its Markdown body (live).",
    input: {
      noteId: z.string(),
      title: z.string().optional(),
      markdown: z.string().optional().describe("Replace the body. " + markdownDoc),
      appendMarkdown: z.string().optional(),
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.noteId, "editor", true, ["note"]);
      if ((doc.meta as Json)?.storyId) fail("This note belongs to a Manuscript story; it is edited in Manuscript.");
      const names = await loadNames(doc.worldId);
      const warnings: string[] = [];
      const patch: DocPatch = {};
      if (args.title !== undefined) patch.meta = { title: args.title.trim() || doc.title };
      if (args.markdown !== undefined || args.appendMarkdown) {
        const base = args.markdown !== undefined ? mdToDoc(args.markdown, names, warnings) : (doc.content as Json);
        patch.body = args.appendMarkdown ? appendDocs(base, mdToDoc(args.appendMarkdown, names, warnings)) : base;
      }
      if (Object.keys(patch).length) await patchDoc(doc.worldId, doc.id, patch);
      const fresh = await freshDoc(doc.id);
      const [n2, types] = await Promise.all([loadNames(doc.worldId), loadTypes(doc.worldId)]);
      return { ...(await serializeDoc(ctx, fresh, n2, types, { format: "markdown", links: false })), warnings };
    },
  }),
];
