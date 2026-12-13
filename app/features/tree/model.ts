import type { Edge, Node } from "@xyflow/react";
import { createContext, useContext } from "react";
import type { Side } from "~/features/canvas/shared/geometry";
import type { CardAppearance, DocSummary } from "~/lib/types";
import type { LabelLayout } from "./overlap";
import type { LineStyle, RelationshipType } from "./relationships";

/**
 * Relation tree data (Yjs collections `nodes`, `edges`, `variants`, `strokes`, `texts`).
 * Every item belongs to a variant (alternate version of the tree). Items whose variant no longer
 * exists show up in the first variant. `edges[].label` is the relationship name (graph edges use it).
 */
// Element types are type aliases (not interfaces) so they fit `useElementText()`. `i18n` = other content
// languages (`{ id: { name } }`, see app/i18n/content.ts).
export type TreeNodeItem = {
  id: string;
  x: number;
  y: number;
  /** Free name (also kept as a fallback when linked to a card). */
  name: string;
  cardId: string | null;
  variantId: string;
  deceased: boolean;
  i18n?: Record<string, { name?: string }> | null;
};

export interface TreeEdgePhase {
  id: string;
  sinceEpochId: string;
  untilEpochId?: string | null;
  label: string;
  relationshipTypeId?: string | null;
  lineStyle?: LineStyle;
}

export type TreeEdgeItem = {
  id: string;
  source: string;
  target: string;
  label: string;
  lineStyle: LineStyle;
  variantId: string;
  relationshipTypeId?: string | null;
  /** Attachment sides ("t" | "r" | "b" | "l"); unset = picked automatically. */
  sourceHandle?: string | null;
  targetHandle?: string | null;
  i18n?: Record<string, { label?: string }> | null;
  /** Temporal worlds: holds from this period's start (null = from the beginning)… */
  sinceEpochId?: string | null;
  /** …through the end of this period (null = for ever). See app/lib/epochs.ts. */
  untilEpochId?: string | null;
  /** Temporal worlds: multiple evolutionary phases of the relationship over time. */
  temporal?: TreeEdgePhase[] | null;
};

export interface VariantItem {
  id: string;
  name: string;
  sort: number;
}

export type TreeTextItem = {
  id: string;
  x: number;
  y: number;
  text: string;
  color?: string | null;
  fontSize?: number;
  w?: number;
  variantId?: string;
  i18n?: Record<string, { text?: string }> | null;
};

export type TreeTool = "select" | "hand" | "text" | "pen" | "eraser";
export type EdgeShape = "curved" | "step" | "straight";

export type PersonRFNode = Node<{ item: TreeNodeItem }, "person">;
export type NoteRFNode = Node<{ item: TreeTextItem }, "note">;
export type TreeRFNode = PersonRFNode | NoteRFNode;
/** `sourceShift`/`targetShift`: px along the card side, so lines sharing a side don't stack (overlap.ts).
 *  `dimmed`: doesn't hold at the time slider's position (view only). */
export type TreeRFEdge = Edge<{ item: TreeEdgeItem; sourceShift?: number; targetShift?: number; dimmed?: boolean; hasHistory?: boolean }, "relation">;

export const NODE_W = 212;
export const NODE_H = 60;
export const DOC_MIME = "application/x-throughline-doc";
export const DEFAULT_REL_COLOR = "rgba(232,230,240,0.55)";

export interface TreeCtxValue {
  readOnly: boolean;
  editingId: string | null;
  setEditingId: (id: string | null) => void;
  renameId: string | null;
  setRenameId: (id: string | null) => void;
  pickerEdgeId: string | null;
  openPicker: (edgeId: string) => void;
  closePicker: () => void;
  edgeShape: EdgeShape;
  /** Places relationship label chips clear of cards and each other (overlap.ts). */
  labels: LabelLayout;
  relTypes: Record<string, RelationshipType>;
  /** The edge's stored type, or (display only) a world type whose name matches its label. */
  typeOf: (e: TreeEdgeItem) => RelationshipType | undefined;
  nameOf: (nodeId: string) => string;
  updateNode: (id: string, patch: Partial<TreeNodeItem>) => void;
  updateText: (id: string, patch: Partial<TreeTextItem>) => void;
  removeTexts: (ids: string[]) => void;
  updateEdge: (id: string, patch: Partial<TreeEdgeItem>) => void;
  pickRelationship: (edgeId: string, t: RelationshipType | null, label?: string) => void;
  reverseEdge: (id: string) => void;
  /** Temporal worlds: tie a relationship to periods (an impossible range drops the other end). */
  setEdgeEpochs: (id: string, patch: { sinceEpochId?: string | null; untilEpochId?: string | null }) => void;
  addConnected: (nodeId: string, side: Side) => void;
  /** The card's look (cover image + focus point) at the time slider's date, or its primary look. */
  coverLook: (d: DocSummary) => CardAppearance | null;
  openDoc: (id: string) => void;
  selectEdge: (id: string) => void;
}

export const TreeCtx = createContext<TreeCtxValue | null>(null);

export function useTree() {
  const v = useContext(TreeCtx);
  if (!v) throw new Error("useTree outside TreeCtx");
  return v;
}
