/**
 * Yjs document conventions (shared by client editors and the collab server).
 *
 * Every document is a Y.Doc named `doc:<documentId>` with:
 *  - Y.Map "meta"   → title, aliases, properties, contexts, coverUrl, coverOrientation, typeId, icon, hidden
 *  - Y.Map "data"   → keys listed in COLLECTIONS are nested Y.Map<id, plainObject>
 *                     (one entry per block / pin / node / event…); other keys are plain JSON values.
 *  - Rich text      → Y.XmlFragment "body" for cards, notes and drafts (translations: `body@<lang>`).
 *                       A card body is one document: section headings, text, and media / gallery /
 *                       tool / embedded-document nodes (app/collab/cardDoc.ts).
 *
 * The server derives `documents.content` on store:
 *   card / note / draft → TipTap JSON of "body"
 *   other → data.toJSON()
 *
 * Legacy cards (`data.blocks` + `block:<id>` fragments, content `{ blocks }`) are converted on load.
 */

/** Kinds whose content is one rich-text fragment "body" (cards too: see app/collab/cardDoc.ts). */
export const TEXT_KINDS = new Set(["note", "draft", "card"]);
/** Kinds that USED to store an ordered block list (`data.blocks` + `block:<id>` fragments); migrated on load. */
export const BLOCK_KINDS = new Set(["card"]);

export const COLLECTIONS: Record<string, string[]> = {
  card: [],
  // paths: routes/lines · floors/walls/fixtures: indoor floor plans (see app/features/map/types.ts)
  map: ["layers", "pins", "zones", "labels", "paths", "floors", "walls", "fixtures"],
  canvas: ["nodes", "edges", "strokes"],
  tree: ["nodes", "edges", "variants", "strokes", "texts"],
  timeline: ["items", "lanes"],
  dialogue: ["nodes"],
  chat: ["members", "channels", "messages"],
  soundscape: ["scenes", "pads"],
  tradeRoutes: ["markets", "routes", "goods"],
  graph: [],
  tool: [],
  /** Interactive Manuscript story (meta.storyId). Scene text lives in XmlFragments `scene:<sceneId>`. */
  storyflow: ["scenes", "choices", "variables"],
};

export const META_KEYS = [
  "title",
  "aliases",
  "properties",
  "coverUrl",
  "coverOrientation",
  "coverSize",
  "coverFocus",
  "appearances",
  "coverTemporal",
  "coverLooks",
  /** Card: the property contexts it uses, ordered ids (app/lib/contexts.ts). */
  "contexts",
  "typeId",
  "icon",
  "hidden",
] as const;

export type MetaKey = (typeof META_KEYS)[number];

/** "doc" embeds any other document by `docId` (tool documents too: dialogue, soundscape, table…). */
export type CardBlockKind = "text" | "media" | "gallery" | "map" | "canvas" | "timeline" | "tree" | "note" | "tool" | "doc";

export interface CardBlock {
  id: string;
  kind: CardBlockKind;
  title: string;
  /** Fractional ordering key. */
  sort: number;
  hideTitle?: boolean;
  /** Hidden from the published wiki. */
  hidden?: boolean;
  collapsed?: boolean;
  /** map/canvas/timeline/tree/note blocks embed another document. */
  docId?: string | null;
  /** media block: { src, mime, caption }; tool block: { tool, ...toolData } */
  data?: Record<string, unknown>;
  /** Translated block title / media caption per content language (text lives in `block:<id>@<lang>`). */
  i18n?: Record<string, { title?: string; caption?: string }>;
}

export interface CardBlockWithDoc extends CardBlock {
  /** TipTap JSON for text blocks. */
  doc?: Record<string, unknown> | null;
}

export const blockField = (blockId: string) => `block:${blockId}`;
export const docRoomName = (documentId: string) => `doc:${documentId}`;
export const docIdFromRoom = (room: string) => (room.startsWith("doc:") ? room.slice(4) : null);
