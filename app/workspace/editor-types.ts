import type { CollabHandle } from "~/collab/client";
import type { CoverShape } from "~/lib/types";

/** Document payload loaded by routes/workspace/doc.tsx and handed to every editor. */
export interface EditorDoc {
  id: string;
  worldId: string;
  kind: string;
  title: string;
  typeId: string | null;
  toolId: string | null;
  coverUrl: string | null;
  coverOrientation: CoverShape | null;
  aliases: string[];
  hidden: boolean;
  content: Record<string, any>;
  meta: Record<string, any>;
  updatedAt: string;
}

/**
 * Contract for every document editor (map, canvas, tree, timeline, dialogue, …).
 * - Read/write live state ONLY through `collab` (Yjs): `collab.meta` (title etc.) and `collab.data`
 *   (collections listed in app/collab/kinds.ts). Use the hooks in app/collab/client.tsx.
 * - `embedded` = compact, read-mostly rendering inside a card block (DocEmbed); hide heavy chrome.
 * - `readOnly` = viewer role or published view: no mutations.
 */
export interface DocEditorProps {
  doc: EditorDoc;
  collab: CollabHandle;
  embedded?: boolean;
  readOnly?: boolean;
  embedConfig?: Record<string, unknown>;
  onUpdateEmbedConfig?: (patch: Record<string, unknown>) => void;
}
