// A card's images: Looks (cover images, `meta.appearances` + "By period" rules — always through ~/lib/looks) and
// gallery blocks (`kind: "gallery"`, settings via ~/lib/gallery). Every write is one live collab patch.
import { z } from "zod";
import type { CardBlock, CardBlockWithDoc } from "~/collab/kinds";
import type { Doc } from "~/db/schema";
import { epochIndex, formatTemporalRef, type EpochIndex } from "~/lib/epochs";
import { listEpochs } from "~/lib/epochs.server";
import { gallerySettings } from "~/lib/gallery";
import { newId } from "~/lib/ids";
import { lookRules, looksOf, normalizeLooks, primaryLook, type LooksSource } from "~/lib/looks";
import type { CardAppearance, GalleryBlockData, GalleryBlockItem, TemporalValue } from "~/lib/types";
import { docFor, fail, type McpContext } from "../context.server";
import { defineTool } from "../registry.server";
import { sortedBlocks } from "../read.server";
import { absUrl, appUrl, between, type Json } from "../util.server";
import { freshDoc, patchDoc, periodRef } from "../write.server";
import { imageUrlFor } from "./media.server";

type DocRow = Omit<Doc, "yState">;

const cardId = z.string().describe("Card id.");
const imageUrl = z.string().describe("A /media/<id> URL (list_media) or an http(s) image link — links are downloaded into the world's media library first (unless keepExternal).");
const keepExternal = z.boolean().optional().describe("Store http(s) links as they are instead of importing them into the media library (default false).");
const focus = z.object({ x: z.number().min(0).max(100), y: z.number().min(0).max(100) }).describe("Focal point kept in view when the image is cropped, in percent from the left / top (50, 50 = centre).");
const itemRef = z.union([z.string(), z.number().int().min(1)]);

// ─── Looks ──────────────────────────────────────────────────────────────────

const lookRef = itemRef.describe("Look id, label, or 1-based position (list_card_looks).");

function looksState(doc: DocRow) {
  const m = (doc.meta ?? {}) as Json;
  const src: LooksSource = { coverUrl: doc.coverUrl, coverFocus: m.coverFocus ?? null, appearances: Array.isArray(m.appearances) ? m.appearances : [], coverTemporal: Array.isArray(m.coverTemporal) ? m.coverTemporal : [] };
  // lookRules also carries the legacy per-look `epochId`s over as rules (looksOf drops that field).
  return { looks: looksOf(src), rules: lookRules(src) };
}

/** A 1-based position given as a number, or as a numeric string that matched nothing else. */
const position = (ref: string | number) => (typeof ref === "number" ? ref : /^\d+$/.test(ref.trim()) ? Number(ref.trim()) : null);

function findLook(looks: CardAppearance[], ref: string | number) {
  const key = String(ref).trim();
  const byName = typeof ref === "string" ? (looks.find((a) => a.id === key) ?? looks.find((a) => (a.label ?? "").trim().toLowerCase() === key.toLowerCase())) : undefined;
  const pos = position(ref);
  const hit = byName ?? (pos ? looks[pos - 1] : undefined);
  if (!hit) fail(`No look “${ref}” on this card. Looks: ${looks.map((a, i) => `${i + 1}. ${a.label || "(no label)"} [${a.id}]`).join(", ") || "(none — add one with add_card_look)"}.`);
  return hit;
}

/** Writes all four look fields together, normalised (one primary, cover mirrored, rules of removed looks dropped). */
async function writeLooks(doc: DocRow, appearances: CardAppearance[], coverTemporal: TemporalValue[]) {
  const next = normalizeLooks({ appearances, coverTemporal, coverUrl: null, coverFocus: null });
  await patchDoc(doc.worldId, doc.id, { meta: { appearances: next.appearances, coverTemporal: next.coverTemporal, coverUrl: next.coverUrl, coverFocus: next.coverFocus } });
}

/**
 * update_card `coverUrl` in terms of looks: null clears every look (like removing the cover in the editor); a URL
 * replaces the primary look's image (or becomes the first look). Returns the four meta fields to write.
 */
export function coverAsLooks(doc: DocRow, url: string | null) {
  if (url === null) return normalizeLooks({ appearances: [], coverTemporal: [], coverUrl: null, coverFocus: null });
  const { looks, rules } = looksState(doc);
  const primary = primaryLook(looks);
  const next: CardAppearance[] = primary ? looks.map((a) => (a.id === primary.id ? { ...a, url } : a)) : [{ id: newId(), url, label: "", focus: null, isDefault: true }];
  return normalizeLooks({ appearances: next, coverTemporal: rules, coverUrl: null, coverFocus: null });
}

async function looksResult(ctx: McpContext, docId: string, warnings: string[] = []) {
  const doc = await freshDoc(docId);
  const { looks, rules } = looksState(doc);
  const idx: EpochIndex = epochIndex(await listEpochs(doc.worldId));
  const since = (r: TemporalValue) => ({ since: r.sinceEpochId, sinceLabel: formatTemporalRef(r.sinceEpochId, idx) });
  const primary = primaryLook(looks);
  return {
    cardId: doc.id,
    title: doc.title,
    url: appUrl(ctx, doc.worldId, doc.id),
    primaryLookId: primary?.id ?? null,
    looks: looks.map((a, i) => ({
      position: i + 1,
      id: a.id,
      label: a.label ?? "",
      url: a.url,
      absoluteUrl: absUrl(ctx, a.url),
      focus: a.focus ?? null,
      isPrimary: a.id === primary?.id,
      shownFrom: rules.filter((r) => r.value === a.id).map(since),
    })),
    periodRules: rules.map((r) => ({ ...since(r), lookId: String(r.value), lookLabel: looks.find((a) => a.id === r.value)?.label ?? null })),
    warnings,
  };
}

const looksOutput = { cardId: z.string(), primaryLookId: z.string().nullable(), looks: z.array(z.any()), periodRules: z.array(z.any()) };

// ─── Galleries ──────────────────────────────────────────────────────────────

const galleryRef = z.string().optional().describe("Gallery block id or title — needed only when the card has more than one gallery (list_card_galleries).");
const imageRef = itemRef.describe("Image id or 1-based position in the gallery (list_card_galleries).");

const galleriesOf = (doc: DocRow) => sortedBlocks(doc).filter((b) => b.kind === "gallery");
const galleryList = (list: CardBlockWithDoc[]) => list.map((b) => `${b.title || "(untitled)"} [${b.id}]`).join(", ");

function findGallery(doc: DocRow, ref: string | undefined, required = true) {
  const list = galleriesOf(doc);
  if (ref) {
    const key = ref.trim().toLowerCase();
    const hit = list.find((b) => b.id === ref.trim()) ?? list.find((b) => b.title.trim().toLowerCase() === key);
    if (!hit) fail(`No gallery “${ref}” in this card. Galleries: ${galleryList(list) || "(none)"}.`);
    return hit;
  }
  if (list.length === 1) return list[0];
  if (list.length > 1) fail(`This card has ${list.length} galleries — pass \`gallery\` (id or title): ${galleryList(list)}.`);
  if (required) fail("This card has no gallery block yet — add_gallery_images creates one.");
  return null;
}

function findImage(items: GalleryBlockItem[], ref: string | number) {
  let i = typeof ref === "number" ? -1 : items.findIndex((it) => it.id === ref.trim());
  if (i < 0) i = (position(ref) ?? 0) - 1;
  if (i < 0 || i >= items.length) fail(`No image “${ref}” in this gallery (${items.length} image${items.length === 1 ? "" : "s"}; use an image id or a position 1–${items.length}).`);
  return i;
}

/** Replace a gallery's data (settings and items) in one live patch of the card body. */
async function writeGallery(doc: DocRow, block: CardBlockWithDoc, data: Json) {
  const blocks = sortedBlocks(doc).map((b) => (b.id === block.id ? { ...b, data } : b));
  await patchDoc(doc.worldId, doc.id, { blocks });
}

function serializeGallery(ctx: McpContext, b: CardBlockWithDoc) {
  const s = gallerySettings(b.data as Partial<GalleryBlockData>);
  return {
    blockId: b.id,
    title: b.title,
    ...(b.hidden ? { hidden: true } : {}),
    layout: s.layout,
    columns: s.columns,
    gap: s.gap,
    aspect: s.aspect,
    fit: s.fit,
    captions: s.captions,
    images: s.items.map((it, i) => ({ position: i + 1, id: it.id, url: it.url, absoluteUrl: absUrl(ctx, it.url), caption: it.caption ?? "", ...(it.alt ? { alt: it.alt } : {}), focus: it.focus ?? null })),
  };
}

async function galleryResult(ctx: McpContext, docId: string, blockId: string, warnings: string[] = []) {
  const doc = await freshDoc(docId);
  const b = galleriesOf(doc).find((x) => x.id === blockId);
  if (!b) fail(`Gallery ${blockId} disappeared from the card.`);
  return { cardId: doc.id, url: appUrl(ctx, doc.worldId, doc.id), gallery: serializeGallery(ctx, b), warnings };
}

const galleryOutput = { cardId: z.string(), gallery: z.any() };
const itemsOf = (b: CardBlockWithDoc) => gallerySettings(b.data as Partial<GalleryBlockData>).items.map((it) => ({ ...it }));

// ─── Tools ──────────────────────────────────────────────────────────────────

export const imageTools = [
  defineTool({
    name: "list_card_looks",
    title: "List card looks",
    kind: "read",
    description:
      "A card's Looks — its cover images (a character's outfits, ages, a place by season…): id, label, note, URL, focal point, which one is primary (the cover shown in lists, links and search), and in temporal worlds the “By period” rules that switch the look from a period or date on.",
    input: { cardId },
    output: looksOutput,
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "viewer", false, ["card"]);
      return looksResult(ctx, doc.id);
    },
  }),

  defineTool({
    name: "add_card_look",
    title: "Add card look",
    kind: "write",
    openWorld: true,
    description: "Add a Look (cover image) to a card. The card's first look becomes its primary cover; `primary: true` makes the new one primary. Applied live.",
    input: {
      cardId,
      url: imageUrl,
      label: z.string().optional().describe("Short name shown on the look, e.g. “Winter coat”, “Age 40”."),
      focus: focus.optional(),
      primary: z.boolean().optional().describe("Make it the primary look (the card's cover)."),
      keepExternal,
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const url = await imageUrlFor(ctx, doc.worldId, args.url, { keepExternal: args.keepExternal });
      const { looks, rules } = looksState(doc);
      const look: CardAppearance = { id: newId(), url, label: args.label?.trim() ?? "", focus: args.focus ?? null, isDefault: !looks.length || !!args.primary };
      const next = [...(args.primary ? looks.map((a) => ({ ...a, isDefault: false })) : looks), look];
      await writeLooks(doc, next, rules);
      return { lookId: look.id, ...(await looksResult(ctx, doc.id)) };
    },
  }),

  defineTool({
    name: "update_card_look",
    title: "Update card look",
    kind: "write",
    idempotent: true,
    openWorld: true,
    description: "Change a card Look's label, image or focal point (null clears the focal point). Changing the primary look's image changes the card's cover. Applied live.",
    input: {
      cardId,
      look: lookRef,
      label: z.string().optional(),
      url: imageUrl.optional(),
      focus: focus.nullable().optional(),
      keepExternal,
    },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const { looks, rules } = looksState(doc);
      const target = findLook(looks, args.look);
      const url = args.url !== undefined ? await imageUrlFor(ctx, doc.worldId, args.url, { keepExternal: args.keepExternal }) : undefined;
      const next = looks.map((a) => {
        if (a.id !== target.id) return a;
        const b: CardAppearance = { ...a };
        if (args.label !== undefined) b.label = args.label.trim();
        if (url !== undefined) b.url = url;
        if (args.focus !== undefined) b.focus = args.focus;
        return b;
      });
      await writeLooks(doc, next, rules);
      return looksResult(ctx, doc.id);
    },
  }),

  defineTool({
    name: "set_primary_card_look",
    title: "Set primary card look",
    kind: "write",
    idempotent: true,
    description: "Make one of a card's Looks its primary look — the cover used in lists, links, search and whenever no period rule applies. Applied live.",
    input: { cardId, look: lookRef },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const { looks, rules } = looksState(doc);
      const target = findLook(looks, args.look);
      await writeLooks(doc, looks.map((a) => ({ ...a, isDefault: a.id === target.id })), rules);
      return looksResult(ctx, doc.id);
    },
  }),

  defineTool({
    name: "remove_card_look",
    title: "Remove card look",
    kind: "write",
    description: "Remove a Look from a card, together with its “By period” rules. Removing the primary look makes the next one primary; removing the last look clears the cover. The image stays in the media library. Applied live.",
    input: { cardId, look: lookRef },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const { looks, rules } = looksState(doc);
      const target = findLook(looks, args.look);
      const rest = looks.filter((a) => a.id !== target.id);
      // Keep exactly one primary: if the removed one was it, the first remaining look takes over.
      const next = target.isDefault ? rest.map((a, i) => ({ ...a, isDefault: i === 0 })) : rest;
      await writeLooks(doc, next, rules);
      return { removed: { id: target.id, label: target.label ?? "" }, ...(await looksResult(ctx, doc.id)) };
    },
  }),

  defineTool({
    name: "set_card_look_period",
    title: "Set card look by period",
    kind: "write",
    idempotent: true,
    description:
      "Temporal worlds: choose which Look a card shows from a period (or a date) on — inherited by later periods until another rule applies; before the first rule the primary look shows. `clear: true` removes the rule for that period/date. See list_epochs for periods.",
    input: {
      cardId,
      period: z.string().describe("Period name or id (list_epochs), or a date: YYYY, YYYY-MM or YYYY-MM-DD (an @ prefix is fine)."),
      look: lookRef.optional().describe("The look to show from then on (id, label or 1-based position). Omit with clear."),
      clear: z.boolean().optional().describe("Remove the rule for this period/date instead."),
    },
    run: async (args, ctx) => {
      const { doc, world } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      if (!args.clear && args.look === undefined) fail("Pass `look` (the look to show from this period on) or `clear: true`.");
      const periods = await listEpochs(doc.worldId);
      const since = periodRef(args.period, periods) ?? fail(`No period or valid date “${args.period}” — use a period name/id (list_epochs) or YYYY[-MM[-DD]].`);
      const { looks, rules } = looksState(doc);
      const warnings: string[] = [];
      let next = rules.filter((r) => r.sinceEpochId !== since);
      if (args.clear) {
        if (next.length === rules.length) warnings.push(`There was no rule for “${args.period}”.`);
      } else {
        const target = findLook(looks, args.look!);
        next = [...next, { sinceEpochId: since, value: target.id }];
      }
      if (!world.preferences?.temporal?.enabled) warnings.push("Temporal mode is off in this world, so period rules are stored but not shown until it is turned on.");
      await writeLooks(doc, looks, next);
      return looksResult(ctx, doc.id, warnings);
    },
  }),

  defineTool({
    name: "list_card_galleries",
    title: "List card galleries",
    kind: "read",
    description: "A card's gallery blocks: block id, title, display options (layout, columns, gap, aspect, fit, captions) and images (id, position, URL, caption, alt text, focal point).",
    input: { cardId },
    output: { cardId: z.string(), galleries: z.array(z.any()) },
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "viewer", false, ["card"]);
      return { cardId: doc.id, title: doc.title, url: appUrl(ctx, doc.worldId, doc.id), galleries: galleriesOf(doc).map((b) => serializeGallery(ctx, b)) };
    },
  }),

  defineTool({
    name: "add_gallery_images",
    title: "Add gallery images",
    kind: "write",
    openWorld: true,
    description:
      "Add images to a card's gallery block. With no gallery on the card (or `newGallery: true`) a gallery block is created at the end of the card. Images go after the last one unless `at` is given. Applied live.",
    input: {
      cardId,
      gallery: galleryRef,
      newGallery: z.boolean().optional().describe("Create a new gallery block at the end of the card even if it already has one."),
      title: z.string().optional().describe("Title of a newly created gallery block (default “Gallery”)."),
      images: z
        .array(z.object({ url: imageUrl, caption: z.string().optional(), alt: z.string().optional().describe("Alt text for screen readers (falls back to the caption)."), focus: focus.optional() }))
        .min(1)
        .max(50),
      at: z.number().int().min(1).optional().describe("Insert at this 1-based position (default: after the last image)."),
      keepExternal,
    },
    output: galleryOutput,
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const existing = args.newGallery ? null : findGallery(doc, args.gallery, false);
      const cache = new Map<string, string>();
      const added: GalleryBlockItem[] = [];
      for (const img of args.images) {
        const url = await imageUrlFor(ctx, doc.worldId, img.url, { keepExternal: args.keepExternal, cache });
        added.push({ id: newId(), url, caption: img.caption ?? "", ...(img.alt ? { alt: img.alt } : {}), ...(img.focus ? { focus: img.focus } : {}) });
      }
      if (existing) {
        const items = itemsOf(existing);
        const at = Math.min(args.at ? args.at - 1 : items.length, items.length);
        items.splice(at, 0, ...added);
        await writeGallery(doc, existing, { ...(existing.data ?? {}), items });
        return galleryResult(ctx, doc.id, existing.id);
      }
      const id = newId();
      const blocks = sortedBlocks(doc);
      const block: CardBlockWithDoc = { id, kind: "gallery", title: args.title?.trim() || "Gallery", sort: between(blocks.at(-1)?.sort, undefined), data: { layout: "grid", items: added } };
      await patchDoc(doc.worldId, doc.id, { blocks: [...blocks, block] });
      return galleryResult(ctx, doc.id, id);
    },
  }),

  defineTool({
    name: "update_gallery_image",
    title: "Update gallery image",
    kind: "write",
    idempotent: true,
    openWorld: true,
    description: "Change one gallery image's caption, alt text, focal point or image (null clears alt / focal point). Applied live.",
    input: { cardId, gallery: galleryRef, image: imageRef, caption: z.string().optional(), alt: z.string().nullable().optional(), focus: focus.nullable().optional(), url: imageUrl.optional(), keepExternal },
    output: galleryOutput,
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const g = findGallery(doc, args.gallery)!;
      const items = itemsOf(g);
      const it = items[findImage(items, args.image)];
      if (args.caption !== undefined) it.caption = args.caption;
      if (args.alt !== undefined) {
        if (args.alt?.trim()) it.alt = args.alt.trim();
        else delete it.alt;
      }
      if (args.focus !== undefined) it.focus = args.focus;
      if (args.url !== undefined) it.url = await imageUrlFor(ctx, doc.worldId, args.url, { keepExternal: args.keepExternal });
      await writeGallery(doc, g, { ...(g.data ?? {}), items });
      return galleryResult(ctx, doc.id, g.id);
    },
  }),

  defineTool({
    name: "remove_gallery_images",
    title: "Remove gallery images",
    kind: "write",
    description: "Remove images from a card's gallery (the files stay in the media library). An emptied gallery block stays on the card — remove it with edit_card_blocks. Applied live.",
    input: { cardId, gallery: galleryRef, images: z.array(imageRef).min(1).max(200) },
    output: galleryOutput,
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const g = findGallery(doc, args.gallery)!;
      const items = itemsOf(g);
      const drop = new Set(args.images.map((ref) => items[findImage(items, ref)].id));
      await writeGallery(doc, g, { ...(g.data ?? {}), items: items.filter((it) => !drop.has(it.id)) });
      return { removed: [...drop], ...(await galleryResult(ctx, doc.id, g.id)) };
    },
  }),

  defineTool({
    name: "reorder_gallery_images",
    title: "Reorder gallery images",
    kind: "write",
    idempotent: true,
    description: "Reorder a gallery's images: the images listed come first, in that order; any left out keep their relative order after them. Applied live.",
    input: { cardId, gallery: galleryRef, order: z.array(imageRef).min(1).max(200).describe("Image ids or current 1-based positions, in the new order.") },
    output: galleryOutput,
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const g = findGallery(doc, args.gallery)!;
      const items = itemsOf(g);
      const first = [...new Set(args.order.map((ref) => findImage(items, ref)))].map((i) => items[i]);
      const ids = new Set(first.map((it) => it.id));
      await writeGallery(doc, g, { ...(g.data ?? {}), items: [...first, ...items.filter((it) => !ids.has(it.id))] });
      return galleryResult(ctx, doc.id, g.id);
    },
  }),

  defineTool({
    name: "set_gallery_options",
    title: "Set gallery options",
    kind: "write",
    idempotent: true,
    description: "Change how a gallery block shows its images: layout, columns, gap, tile shape, crop/fit and captions. Applied live.",
    input: {
      cardId,
      gallery: galleryRef,
      layout: z.enum(["grid", "masonry", "filmstrip"]).optional().describe("grid (even tiles), masonry (natural heights) or filmstrip (one large image + thumbnails)."),
      columns: z.number().int().min(0).max(6).optional().describe("Columns for grid / masonry, 1–6; 0 = fit to the width."),
      gap: z.enum(["sm", "md", "lg"]).optional(),
      aspect: z.enum(["square", "landscape", "portrait", "wide", "original"]).optional().describe("Tile shape for grid and filmstrip thumbnails."),
      fit: z.enum(["cover", "contain"]).optional().describe("cover = crop to the shape, contain = show the whole image."),
      captions: z.enum(["below", "overlay", "hidden"]).optional(),
    },
    output: galleryOutput,
    run: async (args, ctx) => {
      const { doc } = await docFor(ctx, args.cardId, "editor", true, ["card"]);
      const g = findGallery(doc, args.gallery)!;
      const set: Partial<GalleryBlockData> = {};
      for (const k of ["layout", "columns", "gap", "aspect", "fit", "captions"] as const) if (args[k] !== undefined) (set as Json)[k] = args[k];
      if (!Object.keys(set).length) fail("Pass at least one option: layout, columns, gap, aspect, fit or captions.");
      await writeGallery(doc, g, { ...(g.data ?? {}), ...set });
      return galleryResult(ctx, doc.id, g.id);
    },
  }),
];
