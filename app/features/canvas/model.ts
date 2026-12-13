import type { Edge, Node } from "@xyflow/react";
import { createContext, useContext } from "react";

/**
 * Canvas data (Yjs collections `nodes`, `edges`, `strokes`).
 * Positions are absolute flow coordinates, EXCEPT for nodes with `parentId` (inside a section):
 * those are relative to the section's top-left, so a section moves its children for free.
 */
export type CanvasNodeKind = "card" | "image" | "text" | "section";

// Type aliases (not interfaces) so items fit `useElementText()`. `i18n` = other content languages
// (`{ id: { text, title } }` / edges `{ id: { label } }`, see app/i18n/content.ts).
export type CanvasItem = {
  id: string;
  type: CanvasNodeKind;
  x: number;
  y: number;
  w?: number;
  h?: number;
  /** card: linked document (any kind; cards show cover + type chip). */
  cardId?: string | null;
  /** image: media URL. */
  src?: string | null;
  /** text: content. */
  text?: string;
  /** sticky paper colour, plain-text colour, or section accent. */
  color?: string | null;
  /** section: title. */
  title?: string;
  parentId?: string | null;
  /** z-order (higher = in front). Sections always render behind other nodes. */
  z?: number;
  /** text: sticky note (paper) vs plain text. Legacy items: sticky when a colour is set. */
  sticky?: boolean;
  fontSize?: number;
  /** image: object-fit. */
  fit?: "cover" | "contain";
  i18n?: Record<string, { text?: string; title?: string }> | null;
};

export type EdgeStyle = "solid" | "dashed" | "dotted";

export type CanvasEdgeItem = {
  id: string;
  source: string;
  target: string;
  label?: string;
  color?: string | null;
  style?: EdgeStyle;
  /** Arrowheads; default "end". */
  arrow?: "none" | "end" | "both";
  sourceHandle?: string | null;
  targetHandle?: string | null;
  i18n?: Record<string, { label?: string }> | null;
};

export type CanvasTool = "select" | "hand" | "text" | "sticky" | "section" | "pen" | "eraser";

export type CanvasRFNode = Node<{ item: CanvasItem }, CanvasNodeKind>;
export type CanvasRFEdge = Edge<{ item: CanvasEdgeItem }, "canvas">;

export const DOC_MIME = "application/x-throughline-doc";
export const MEDIA_MIME = "application/x-throughline-media";
export const CLIP_MARK = "throughline/canvas";
export const DEFAULT_EDGE_COLOR = "rgba(232,230,240,0.6)";

export const isSticky = (n: CanvasItem) => n.type === "text" && (n.sticky ?? !!n.color);

/** Width/height handed to React Flow (plain text keeps an automatic height). */
export function sizeOf(n: CanvasItem): { w: number; h?: number } {
  switch (n.type) {
    case "card":
      return { w: n.w ?? 220, h: n.h ?? 260 };
    case "image":
      return { w: n.w ?? 320, h: n.h ?? 220 };
    case "section":
      return { w: n.w ?? 480, h: n.h ?? 340 };
    case "text":
      return isSticky(n) ? { w: n.w ?? 220, h: n.h ?? 160 } : { w: n.w ?? 260 };
  }
}

export interface CanvasCtxValue {
  readOnly: boolean;
  editingId: string | null;
  setEditingId: (id: string | null) => void;
  update: (id: string, patch: Partial<CanvasItem>) => void;
  updateEdge: (id: string, patch: Partial<CanvasEdgeItem>) => void;
  removeNodes: (ids: string[]) => void;
  removeEdges: (ids: string[]) => void;
  openDoc: (id: string) => void;
  /** Number of selected edges (edge toolbar only shows for a single edge). */
  selectedEdges: number;
  /** Select exactly this edge (label chips live outside the edge SVG). */
  selectEdge: (id: string) => void;
}

export const CanvasCtx = createContext<CanvasCtxValue | null>(null);

export function useCanvas() {
  const v = useContext(CanvasCtx);
  if (!v) throw new Error("useCanvas outside CanvasCtx");
  return v;
}
