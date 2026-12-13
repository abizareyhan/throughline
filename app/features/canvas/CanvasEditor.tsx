// Canvas editor — an infinite board built on React Flow (MIT): cards, images, text & sticky notes,
// sections (frames whose children move with them), labelled edges and free-draw ink.
// Live data: Yjs collections `nodes`, `edges`, `strokes` (see ./model.ts). Viewport is per user.
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  MiniMap,
  NodeToolbar,
  Position,
  ReactFlow,
  ReactFlowProvider,
  SelectionMode,
  applyEdgeChanges,
  applyNodeChanges,
  useReactFlow,
  type Connection,
  type EdgeChange,
  type NodeChange,
} from "@xyflow/react";
import { nanoid } from "nanoid";
import { useMemo, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { useYCollection, useYUndo } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import {
  ContextContent,
  ContextItem,
  ContextMenu,
  ContextSeparator,
  ContextSub,
  ContextSubContent,
  ContextSubTrigger,
  ContextTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { usePanels } from "~/workspace/panels";
import { useTabs } from "~/workspace/tabs";
import { canvasEdgeTypes } from "./CanvasEdge";
import { MediaRail, measureImage, uploadImages, type InsertableImage } from "./MediaRail";
import {
  CLIP_MARK,
  CanvasCtx,
  DEFAULT_EDGE_COLOR,
  DOC_MIME,
  MEDIA_MIME,
  isSticky,
  sizeOf,
  type CanvasCtxValue,
  type CanvasEdgeItem,
  type CanvasItem,
  type CanvasRFEdge,
  type CanvasRFNode,
  type CanvasTool,
  type EdgeStyle,
} from "./model";
import { canvasNodeTypes } from "./nodes";
import { InkLayer, RemoteCursors, ToolButton, ToolDivider, ZoomControls, isMod, isTyping, useCursorBroadcast, useInk, useStoredViewport } from "./shared/board";
import { DocSearchList } from "./shared/DocSearch";
import type { Stroke } from "./shared/freehand";
import { autoSides, boundsOf, contains, type Rect } from "./shared/geometry";
import { FRAME_COLORS, INK_COLORS, PEN_WIDTHS, STICKY_COLORS, Swatches } from "./shared/palette";

export default function CanvasEditor(props: DocEditorProps) {
  return (
    <ReactFlowProvider>
      <CanvasBoard {...props} />
    </ReactFlowProvider>
  );
}

type XY = { x: number; y: number };
type Payload = { nodes: CanvasItem[]; edges: CanvasEdgeItem[] };
type MenuTarget = { kind: "pane" | "node" | "edge" | "selection"; id?: string; at: XY };

const SECTION_Z = -100000;
const FONT_SIZES = [
  ["S", 14],
  ["M", 20],
  ["L", 28],
  ["XL", 40],
] as const;
const r1 = (n: number) => Math.round(n * 10) / 10;
const byZ = (a: CanvasItem, b: CanvasItem) => (a.z ?? 0) - (b.z ?? 0);
const LINE_STYLE_KEY = { solid: "views.canvas.solid", dashed: "views.canvas.dashed", dotted: "views.canvas.dotted" } as const satisfies Record<EdgeStyle, string>;

function parentOf(item: CanvasItem, byId: Record<string, CanvasItem>) {
  const p = item.parentId ? byId[item.parentId] : undefined;
  return p && p.type === "section" && item.type !== "section" ? p : undefined;
}

/** Absolute rectangle from stored data (plain text height is estimated). */
function itemRect(item: CanvasItem, byId: Record<string, CanvasItem>): Rect {
  const p = parentOf(item, byId);
  const s = sizeOf(item);
  return { x: item.x + (p?.x ?? 0), y: item.y + (p?.y ?? 0), w: s.w, h: s.h ?? 44 };
}

function toRfNodes(items: CanvasItem[], readOnly: boolean): CanvasRFNode[] {
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  // parents must precede their children
  const ordered = [...items.filter((i) => i.type === "section").sort(byZ), ...items.filter((i) => i.type !== "section").sort(byZ)];
  return ordered.map((item) => {
    const p = parentOf(item, byId);
    const s = sizeOf(item);
    return {
      id: item.id,
      type: item.type,
      position: { x: item.x, y: item.y },
      parentId: p?.id,
      width: s.w,
      height: s.h,
      zIndex: item.type === "section" ? SECTION_Z + (item.z ?? 0) : (item.z ?? 0),
      data: { item },
      // section bodies are click-through; their title + border grab them
      style: item.type === "section" ? { pointerEvents: "none" } : undefined,
      draggable: !readOnly,
      connectable: !readOnly,
    } satisfies CanvasRFNode;
  });
}

function toRfEdges(edges: CanvasEdgeItem[], items: CanvasItem[]): CanvasRFEdge[] {
  const byId = Object.fromEntries(items.map((i) => [i.id, i]));
  return edges
    .filter((e) => byId[e.source] && byId[e.target])
    .map((e) => {
      const color = e.color ?? DEFAULT_EDGE_COLOR;
      const arrow = e.arrow ?? "end";
      const marker = { type: MarkerType.ArrowClosed, color, width: 16, height: 16 };
      let sh = e.sourceHandle ?? null;
      let th = e.targetHandle ?? null;
      if (!sh || !th) {
        const [a, b] = autoSides(itemRect(byId[e.source], byId), itemRect(byId[e.target], byId));
        sh = sh ?? a;
        th = th ?? b;
      }
      return {
        id: e.id,
        type: "canvas" as const,
        source: e.source,
        target: e.target,
        sourceHandle: sh,
        targetHandle: th,
        data: { item: e },
        markerEnd: arrow !== "none" ? marker : undefined,
        markerStart: arrow === "both" ? marker : undefined,
      };
    });
}

function CanvasBoard({ doc, collab, embedded = false, readOnly = false }: DocEditorProps) {
  const ws = useWorkspace();
  const panels = usePanels();
  const tabs = useTabs();
  const t = useT();
  const rf = useReactFlow<CanvasRFNode, CanvasRFEdge>();
  const nodesCol = useYCollection<CanvasItem>(collab, "nodes");
  const edgesCol = useYCollection<CanvasEdgeItem>(collab, "edges");
  const strokesCol = useYCollection<Stroke>(collab, "strokes");
  const history = useYUndo(collab, ["nodes", "edges", "strokes"]);
  const cursor = useCursorBroadcast(collab);
  const vp = useStoredViewport(`lf:canvas-viewport:${doc.id}`, !embedded);

  const [tool, setTool] = useState<CanvasTool>("select");
  const [penColor, setPenColor] = useLocalState("tl:pen-color", INK_COLORS[0]);
  const [penWidth, setPenWidth] = useLocalState<number>("tl:pen-width", 4);
  const [stickyColor, setStickyColor] = useLocalState("tl:sticky-color", STICKY_COLORS[0]);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuTarget>({ kind: "pane", at: { x: 0, y: 0 } });
  const [cardOpen, setCardOpen] = useState(false);
  const [dragging, setDragging] = useState(false);
  const cardAt = useRef<XY | null>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ at: XY; inside: boolean }>({ at: { x: 0, y: 0 }, inside: false });
  const pendingSelect = useRef<Set<string> | null>(null);

  const [rfNodes, setRfNodes] = useState<CanvasRFNode[]>(() => toRfNodes(nodesCol.items, readOnly));
  const [rfEdges, setRfEdges] = useState<CanvasRFEdge[]>(() => toRfEdges(edgesCol.items, nodesCol.items));

  // Yjs → React Flow (keep local selection / measurements)
  useEffect(() => {
    const sel = pendingSelect.current;
    pendingSelect.current = null;
    setRfNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      return toRfNodes(nodesCol.items, readOnly).map((n) => {
        const p = prevById.get(n.id);
        const selected = sel ? sel.has(n.id) : !!p?.selected;
        return p ? { ...n, selected, measured: p.measured, dragging: p.dragging } : { ...n, selected };
      });
    });
    if (sel) setRfEdges((prev) => prev.map((e) => (e.selected ? { ...e, selected: false } : e)));
  }, [nodesCol.items, readOnly]);

  useEffect(() => {
    setRfEdges((prev) => {
      const sel = new Set(prev.filter((e) => e.selected).map((e) => e.id));
      return toRfEdges(edgesCol.items, nodesCol.items).map((e) => (sel.has(e.id) ? { ...e, selected: true } : e));
    });
  }, [edgesCol.items, nodesCol.items]);

  const selectedNodes = rfNodes.filter((n) => n.selected);
  const selectedEdges = rfEdges.filter((e) => e.selected);
  const selIds = selectedNodes.map((n) => n.id);

  // ─── helpers ────────────────────────────────────────────────────────────
  const byId = () => nodesCol.byId;
  const maxZ = () => nodesCol.items.filter((i) => i.type !== "section").reduce((m, n) => Math.max(m, n.z ?? 0), 0);
  const minZ = () => nodesCol.items.filter((i) => i.type !== "section").reduce((m, n) => Math.min(m, n.z ?? 0), 0);
  const maxSectionZ = () => nodesCol.items.filter((i) => i.type === "section").reduce((m, n) => Math.max(m, n.z ?? 0), 0);
  const minSectionZ = () => nodesCol.items.filter((i) => i.type === "section").reduce((m, n) => Math.min(m, n.z ?? 0), 0);

  const absRect = (id: string): Rect => {
    const it = byId()[id];
    const n = rf.getInternalNode(id);
    if (n) {
      const s = it ? sizeOf(it) : { w: 0, h: 0 };
      return {
        x: n.internals.positionAbsolute.x,
        y: n.internals.positionAbsolute.y,
        w: n.measured.width ?? s.w,
        h: n.measured.height ?? s.h ?? 44,
      };
    }
    return it ? itemRect(it, byId()) : { x: 0, y: 0, w: 0, h: 0 };
  };

  const center = (): XY => {
    const r = outerRef.current?.getBoundingClientRect();
    return r ? rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 };
  };
  const pointerOrCenter = () => (pointer.current.inside ? pointer.current.at : center());

  const sectionsTopFirst = () => nodesCol.items.filter((i) => i.type === "section").sort((a, b) => (b.z ?? 0) - (a.z ?? 0));

  /** New items dropped inside a section become its children. */
  const intoSection = (item: CanvasItem): CanvasItem => {
    if (item.type === "section" || item.parentId) return item;
    const s = sizeOf(item);
    const cx = item.x + s.w / 2;
    const cy = item.y + (s.h ?? 44) / 2;
    const sec = sectionsTopFirst().find((sx) => contains(itemRect(sx, byId()), cx, cy));
    return sec ? { ...item, parentId: sec.id, x: r1(item.x - sec.x), y: r1(item.y - sec.y) } : item;
  };

  const addNode = (partial: Omit<CanvasItem, "id">, opts: { select?: boolean } = {}) => {
    const id = nanoid(10);
    const z = partial.type === "section" ? maxSectionZ() + 1 : maxZ() + 1;
    const item = intoSection({ z, ...partial, id, x: r1(partial.x), y: r1(partial.y) });
    if (opts.select !== false) pendingSelect.current = new Set([id]);
    nodesCol.set(item);
    return id;
  };

  const addText = (p: XY, sticky: boolean) => {
    const id = sticky
      ? addNode({ type: "text", sticky: true, color: stickyColor, text: "", x: p.x - 110, y: p.y - 80, w: 220, h: 160 })
      : addNode({ type: "text", sticky: false, text: "", x: p.x - 8, y: p.y - 18, w: 260 });
    setEditingId(id);
  };

  const addSection = (p: XY, size = { w: 480, h: 340 }) => {
    const id = nanoid(10);
    const sec: CanvasItem = { id, type: "section", title: "Section", color: FRAME_COLORS[0], x: r1(p.x), y: r1(p.y), w: size.w, h: size.h, z: maxSectionZ() + 1 };
    pendingSelect.current = new Set([id]);
    nodesCol.transact(() => {
      nodesCol.set(sec);
      // adopt free nodes that sit entirely inside the new frame
      for (const it of nodesCol.items) {
        if (it.type === "section" || parentOf(it, byId())) continue;
        const r = itemRect(it, byId());
        if (r.x >= sec.x && r.y >= sec.y && r.x + r.w <= sec.x + size.w && r.y + r.h <= sec.y + size.h)
          nodesCol.update(it.id, { parentId: id, x: r1(r.x - sec.x), y: r1(r.y - sec.y) });
      }
    });
    setEditingId(id);
  };

  const addCard = (docId: string, p: XY) => {
    const d = ws.docById.get(docId);
    const w = 220;
    const h = d?.coverUrl ? 280 : 110;
    addNode({ type: "card", cardId: docId, x: p.x - w / 2, y: p.y - 40, w, h });
  };

  const addImage = (src: string, p: XY, dims?: { w: number; h: number } | null) => {
    const w = Math.min(360, dims?.w ?? 320);
    const h = dims ? Math.round((w * dims.h) / dims.w) : 220;
    addNode({ type: "image", src, x: p.x - w / 2, y: p.y - h / 2, w, h });
  };

  const insertImage = async (m: InsertableImage, p: XY) => {
    const dims = m.width && m.height ? { w: m.width, h: m.height } : await measureImage(m.url);
    addImage(m.url, p, dims);
  };

  const removeNodes = (ids: string[], withContents = false) => {
    if (!ids.length) return;
    const all = byId();
    const del = new Set(ids);
    nodesCol.transact(() => {
      for (const it of nodesCol.items) {
        if (!it.parentId || !del.has(it.parentId) || del.has(it.id)) continue;
        if (withContents) del.add(it.id);
        else {
          const r = itemRect(it, all);
          nodesCol.update(it.id, { parentId: null, x: r1(r.x), y: r1(r.y) });
        }
      }
      for (const id of del) nodesCol.remove(id);
      for (const e of edgesCol.items) if (del.has(e.source) || del.has(e.target)) edgesCol.remove(e.id);
    });
    if (editingId && del.has(editingId)) setEditingId(null);
  };

  const removeEdges = (ids: string[]) => {
    if (ids.length) edgesCol.transact(() => ids.forEach((id) => edgesCol.remove(id)));
  };

  const deleteSelection = () => {
    const nodeIds = selIds;
    const edgeIds = selectedEdges.map((e) => e.id);
    nodesCol.transact(() => {
      removeNodes(nodeIds);
      removeEdges(edgeIds);
    });
  };

  const selectionPayload = (ids: string[]): Payload => {
    const all = byId();
    const set = new Set(ids);
    for (const it of nodesCol.items) if (it.parentId && set.has(it.parentId)) set.add(it.id);
    const nodes = [...set]
      .map((id) => all[id])
      .filter(Boolean)
      .map((it) => {
        if (it.parentId && !set.has(it.parentId)) {
          const r = itemRect(it, all);
          return { ...it, parentId: null, x: r.x, y: r.y };
        }
        return it;
      });
    return { nodes, edges: edgesCol.items.filter((e) => set.has(e.source) && set.has(e.target)) };
  };

  const pastePayload = (p: Payload, at?: XY) => {
    if (!p.nodes?.length) return;
    const inSet = new Set(p.nodes.map((n) => n.id));
    const isChild = (n: CanvasItem) => !!n.parentId && inSet.has(n.parentId);
    const top = p.nodes.filter((n) => !isChild(n));
    const dx = at ? at.x - Math.min(...top.map((n) => n.x)) : 32;
    const dy = at ? at.y - Math.min(...top.map((n) => n.y)) : 32;
    const ids = new Map(p.nodes.map((n) => [n.id, nanoid(10)]));
    let z = maxZ();
    let sz = maxSectionZ();
    pendingSelect.current = new Set(top.map((n) => ids.get(n.id)!));
    nodesCol.transact(() => {
      for (const n of [...p.nodes].sort((a, b) => (a.type === "section" ? 0 : 1) - (b.type === "section" ? 0 : 1))) {
        const child = isChild(n);
        const base: CanvasItem = {
          ...n,
          id: ids.get(n.id)!,
          parentId: child ? ids.get(n.parentId!)! : null,
          x: child ? n.x : r1(n.x + dx),
          y: child ? n.y : r1(n.y + dy),
          z: n.type === "section" ? ++sz : ++z,
        };
        nodesCol.set(child ? base : intoSection(base));
      }
      for (const e of p.edges ?? [])
        if (ids.has(e.source) && ids.has(e.target)) edgesCol.set({ ...e, id: nanoid(10), source: ids.get(e.source)!, target: ids.get(e.target)! });
    });
  };

  const duplicate = (ids: string[]) => {
    if (ids.length) pastePayload(selectionPayload(ids));
  };

  const pasteText = async (text: string, at?: XY) => {
    if (readOnly) return;
    const pos = at ?? pointerOrCenter();
    if (text.startsWith(CLIP_MARK)) {
      try {
        pastePayload(JSON.parse(text.slice(CLIP_MARK.length)) as Payload, pos);
      } catch {
        toast.error(t("views.canvas.pasteFailed"));
      }
      return;
    }
    const str = text.trim();
    if (!str) return;
    if (/^(https?:\/\/\S+\.(png|jpe?g|gif|webp|avif|svg)(\?\S*)?|\/media\/[\w-]+)$/i.test(str)) return insertImage({ url: str }, pos);
    addNode({ type: "text", sticky: true, color: stickyColor, text: str.slice(0, 4000), x: pos.x - 110, y: pos.y - 80, w: 220, h: 160 });
  };

  const bringToFront = (ids: string[]) => {
    let z = maxZ();
    let sz = maxSectionZ();
    nodesCol.transact(() => ids.forEach((id) => byId()[id] && nodesCol.update(id, { z: byId()[id].type === "section" ? ++sz : ++z })));
  };
  const sendToBack = (ids: string[]) => {
    let z = minZ();
    let sz = minSectionZ();
    nodesCol.transact(() => ids.forEach((id) => byId()[id] && nodesCol.update(id, { z: byId()[id].type === "section" ? --sz : --z })));
  };

  const groupIntoSection = (ids: string[]) => {
    const items = ids.map((id) => byId()[id]).filter((i): i is CanvasItem => !!i && i.type !== "section");
    if (!items.length) return;
    const b = boundsOf(items.map((i) => absRect(i.id)));
    const pad = 32;
    const sid = nanoid(10);
    const sx = r1(b.x - pad);
    const sy = r1(b.y - pad);
    const rects = new Map(items.map((i) => [i.id, absRect(i.id)]));
    pendingSelect.current = new Set([sid]);
    nodesCol.transact(() => {
      nodesCol.set({ id: sid, type: "section", title: "Section", color: FRAME_COLORS[0], x: sx, y: sy, w: Math.round(b.w + pad * 2), h: Math.round(b.h + pad * 2), z: maxSectionZ() + 1 });
      for (const i of items) {
        const r = rects.get(i.id)!;
        nodesCol.update(i.id, { parentId: sid, x: r1(r.x - sx), y: r1(r.y - sy) });
      }
    });
    setEditingId(sid);
  };

  const ungroup = (sectionIds: string[]) => {
    const secs = sectionIds.filter((id) => byId()[id]?.type === "section");
    if (!secs.length) return;
    pendingSelect.current = new Set(nodesCol.items.filter((i) => i.parentId && secs.includes(i.parentId)).map((i) => i.id));
    removeNodes(secs);
  };

  /** After a drag: move nodes into / out of sections by where their centre landed. */
  const reparent = (ids: string[]) => {
    const all = byId();
    const sections = sectionsTopFirst();
    nodesCol.transact(() => {
      for (const id of ids) {
        const it = all[id];
        if (!it || it.type === "section") continue;
        const r = absRect(id);
        const target = sections.find((s) => contains(absRect(s.id), r.x + r.w / 2, r.y + r.h / 2));
        const cur = parentOf(it, all)?.id ?? null;
        if ((target?.id ?? null) === cur) continue;
        if (target) {
          const sr = absRect(target.id);
          nodesCol.update(id, { parentId: target.id, x: r1(r.x - sr.x), y: r1(r.y - sr.y) });
        } else nodesCol.update(id, { parentId: null, x: r1(r.x), y: r1(r.y) });
      }
    });
  };

  const selectAll = () => {
    setRfNodes((nds) => nds.map((n) => ({ ...n, selected: true })));
    setRfEdges((eds) => eds.map((e) => ({ ...e, selected: true })));
  };
  const deselectAll = () => {
    setRfNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setRfEdges((eds) => eds.map((e) => (e.selected ? { ...e, selected: false } : e)));
  };

  const openDoc = (id: string) => panels.open(id);

  // ─── React Flow wiring ──────────────────────────────────────────────────
  const onNodesChange = (changes: NodeChange<CanvasRFNode>[]) => {
    setRfNodes((nds) => applyNodeChanges(changes, nds));
    if (readOnly) return;
    const writes = changes.filter((c) => (c.type === "position" && c.position) || (c.type === "dimensions" && c.dimensions && (c.resizing || c.setAttributes)));
    if (!writes.length) return;
    nodesCol.transact(() => {
      for (const c of writes) {
        if (c.type === "position" && c.position) nodesCol.update(c.id, { x: r1(c.position.x), y: r1(c.position.y) });
        else if (c.type === "dimensions" && c.dimensions) {
          const it = byId()[c.id];
          if (!it) continue;
          if (it.type === "text" && !isSticky(it)) nodesCol.update(c.id, { w: Math.round(c.dimensions.width) });
          else nodesCol.update(c.id, { w: Math.round(c.dimensions.width), h: Math.round(c.dimensions.height) });
        }
      }
    });
  };

  const onEdgesChange = (changes: EdgeChange<CanvasRFEdge>[]) => setRfEdges((eds) => applyEdgeChanges(changes.filter((c) => c.type === "select"), eds));

  const onConnect = (c: Connection) => {
    if (readOnly || c.source === c.target) return;
    edgesCol.set({ id: nanoid(10), source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? null, targetHandle: c.targetHandle ?? null, arrow: "end" });
  };

  const onReconnect = (old: CanvasRFEdge, c: Connection) => {
    if (readOnly || c.source === c.target) return;
    edgesCol.update(old.id, { source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? null, targetHandle: c.targetHandle ?? null });
  };

  const drawing = tool === "pen" || tool === "eraser";
  const placing = tool === "text" || tool === "sticky" || tool === "section";
  const ink = useInk({
    active: drawing && !readOnly,
    mode: tool === "eraser" ? "eraser" : "pen",
    color: penColor,
    width: penWidth,
    strokes: strokesCol.items,
    onAdd: (s) => strokesCol.set(s),
    onErase: (ids) => strokesCol.transact(() => ids.forEach((id) => strokesCol.remove(id))),
  });

  const flowAt = (e: { clientX: number; clientY: number }) => rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });

  const onPaneClick = (e: React.MouseEvent) => {
    if (readOnly || !placing) return;
    const p = flowAt(e);
    if (tool === "text") addText(p, false);
    else if (tool === "sticky") addText(p, true);
    else if (tool === "section") addSection({ x: p.x - 24, y: p.y - 24 });
    setTool("select");
  };

  const onDragOver = (e: React.DragEvent) => {
    if (readOnly) return;
    const t = e.dataTransfer.types;
    if (t.includes(DOC_MIME) || t.includes(MEDIA_MIME) || t.includes("Files")) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  };

  const onDrop = async (e: React.DragEvent) => {
    if (readOnly) return;
    const p = flowAt(e);
    const docRaw = e.dataTransfer.getData(DOC_MIME);
    const mediaRaw = e.dataTransfer.getData(MEDIA_MIME);
    const files = [...e.dataTransfer.files];
    if (docRaw || mediaRaw || files.length) e.preventDefault();
    if (docRaw) {
      try {
        const d = JSON.parse(docRaw) as { id: string; kind: string };
        if (d.id === doc.id) return void toast.error(t("views.canvas.cantContainItself"));
        addCard(d.id, p);
      } catch {
        /* ignore */
      }
    } else if (mediaRaw) {
      try {
        await insertImage(JSON.parse(mediaRaw) as InsertableImage, p);
      } catch {
        /* ignore */
      }
    } else if (files.length) {
      const saved = await uploadImages(ws.world.id, files, t);
      for (const [i, m] of saved.entries()) await insertImage(m, { x: p.x + i * 28, y: p.y + i * 28 });
    }
  };

  // ─── keyboard & clipboard ───────────────────────────────────────────────
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (isTyping(e)) return;
    const k = e.key.toLowerCase();
    if (isMod(e)) {
      if (k === "z") {
        e.preventDefault();
        if (!readOnly) (e.shiftKey ? history.redo : history.undo)();
      } else if (k === "y") {
        e.preventDefault();
        if (!readOnly) history.redo();
      } else if (k === "a") {
        e.preventDefault();
        selectAll();
      } else if (!readOnly && k === "d") {
        e.preventDefault();
        duplicate(selIds);
      } else if (!readOnly && k === "g") {
        e.preventDefault();
        if (e.shiftKey) ungroup(selIds);
        else groupIntoSection(selIds);
      }
      return;
    }
    if (e.altKey) return;
    if (e.shiftKey && e.code === "Digit1") return void rf.fitView({ padding: 0.2, duration: 250 });
    if (k === "escape") {
      setTool("select");
      deselectAll();
      return;
    }
    if (k === "=" || k === "+") return void rf.zoomIn({ duration: 150 });
    if (k === "-") return void rf.zoomOut({ duration: 150 });
    if (k === "v") return setTool("select");
    if (k === "h") return setTool("hand");
    if (readOnly || embedded) return;
    if (k === "backspace" || k === "delete") {
      e.preventDefault();
      deleteSelection();
    } else if (k === "t") setTool("text");
    else if (k === "n") setTool("sticky");
    else if (k === "f") setTool("section");
    else if (k === "p") setTool("pen");
    else if (k === "e") setTool("eraser");
    else if (k === "c") {
      e.preventDefault();
      cardAt.current = null;
      setCardOpen(true);
    } else if (e.key === "]") bringToFront(selIds);
    else if (e.key === "[") sendToBack(selIds);
  };

  const onCopy = (e: React.ClipboardEvent) => {
    if (isTyping(e) || !selIds.length) return;
    e.preventDefault();
    e.clipboardData.setData("text/plain", CLIP_MARK + JSON.stringify(selectionPayload(selIds)));
  };
  const onCut = (e: React.ClipboardEvent) => {
    if (isTyping(e) || !selIds.length || readOnly) return;
    onCopy(e);
    deleteSelection();
  };
  const onPaste = async (e: React.ClipboardEvent) => {
    if (isTyping(e) || readOnly) return;
    const files = [...e.clipboardData.files];
    const text = e.clipboardData.getData("text/plain");
    e.preventDefault();
    if (files.length) {
      const p = pointerOrCenter();
      const saved = await uploadImages(ws.world.id, files, t);
      for (const [i, m] of saved.entries()) await insertImage(m, { x: p.x + i * 28, y: p.y + i * 28 });
    } else if (text) pasteText(text);
  };

  const pasteFromMenu = async (at: XY) => {
    try {
      pasteText(await navigator.clipboard.readText(), at);
    } catch {
      toast.error(t("views.canvas.clipboardBlocked"));
    }
  };

  // ─── context ────────────────────────────────────────────────────────────
  const ctx: CanvasCtxValue = {
    readOnly,
    editingId,
    setEditingId,
    update: (id, patch) => {
      if (!readOnly) nodesCol.update(id, patch);
    },
    updateEdge: (id, patch) => {
      if (!readOnly) edgesCol.update(id, patch);
    },
    removeNodes: (ids) => {
      if (!readOnly) removeNodes(ids);
    },
    removeEdges: (ids) => {
      if (!readOnly) removeEdges(ids);
    },
    openDoc,
    selectedEdges: selectedEdges.length,
    selectEdge: (id) => {
      setRfNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
      setRfEdges((eds) => eds.map((e) => ({ ...e, selected: e.id === id })));
    },
  };

  const empty = !nodesCol.items.length && !strokesCol.items.length;
  const selItems = selectedNodes.map((n) => n.data.item);
  const menuItem = menu.id ? nodesCol.byId[menu.id] : undefined;
  const menuEdge = menu.kind === "edge" && menu.id ? edgesCol.byId[menu.id] : undefined;
  const menuIds = menu.kind === "selection" ? selIds : menu.id ? (selIds.includes(menu.id) ? selIds : [menu.id]) : [];
  const menuHasSection = menuIds.some((id) => nodesCol.byId[id]?.type === "section");

  const minimapColor = useMemo(
    () => (n: CanvasRFNode) => {
      const it = n.data.item;
      if (it.type === "section") return "rgba(167,139,250,.12)";
      if (it.type === "text") return isSticky(it) ? (it.color ?? STICKY_COLORS[0]) : "rgba(255,255,255,.35)";
      if (it.type === "image") return "rgba(125,211,252,.55)";
      const d = it.cardId ? ws.docById.get(it.cardId) : undefined;
      return d ? ws.docColor(d) : "#71717a";
    },
    [ws],
  );

  return (
    <CanvasCtx.Provider value={ctx}>
      <div
        ref={outerRef}
        tabIndex={-1}
        onKeyDown={onKeyDown}
        onCopy={onCopy}
        onCut={onCut}
        onPaste={onPaste}
        onPointerDownCapture={(e) => {
          if (!isTyping(e)) outerRef.current?.focus({ preventScroll: true });
        }}
        className="@container relative h-full w-full overflow-hidden outline-none"
      >
        <ContextMenu>
          <ContextTrigger asChild disabled={drawing}>
            <div
              className={cn(
                "absolute inset-0",
                drawing && "cursor-crosshair [&_.react-flow__edge]:pointer-events-none! [&_.react-flow__node]:pointer-events-none! [&_.react-flow__pane]:cursor-crosshair!",
                placing && "[&_.react-flow__pane]:cursor-crosshair!",
              )}
              onContextMenu={(e) => {
                if ((e.target as HTMLElement).closest("[data-board-ui]")) e.preventDefault();
              }}
              onDragOver={onDragOver}
              onDrop={onDrop}
              onPointerDown={ink.handlers.onPointerDown}
              onPointerMove={(e) => {
                ink.handlers.onPointerMove(e);
                cursor.onPointerMove(e);
                pointer.current = { at: flowAt(e), inside: true };
              }}
              onPointerUp={ink.handlers.onPointerUp}
              onPointerCancel={ink.handlers.onPointerCancel}
              onPointerLeave={() => {
                cursor.onPointerLeave();
                pointer.current.inside = false;
              }}
            >
              <ReactFlow<CanvasRFNode, CanvasRFEdge>
                nodes={rfNodes}
                edges={rfEdges}
                nodeTypes={canvasNodeTypes}
                edgeTypes={canvasEdgeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onReconnect={onReconnect}
                edgesReconnectable={!readOnly}
                connectionMode={ConnectionMode.Loose}
                connectionRadius={28}
                connectionLineStyle={{ stroke: "var(--tl-accent, #c4b5fd)", strokeWidth: 1.75 }}
                onPaneClick={onPaneClick}
                onNodeClick={(e, n) => {
                  const cid = n.data.item.cardId;
                  if ((e.metaKey || e.ctrlKey) && n.type === "card" && cid) openDoc(cid);
                }}
                onEdgeDoubleClick={(_e, edge) => {
                  if (!readOnly) setEditingId(edge.id);
                }}
                onNodeDragStart={() => setDragging(true)}
                onNodeDragStop={(_e, _n, nodes) => {
                  setDragging(false);
                  if (!readOnly) reparent(nodes.map((n) => n.id));
                }}
                onSelectionDragStart={() => setDragging(true)}
                onSelectionDragStop={(_e, nodes) => {
                  setDragging(false);
                  if (!readOnly) reparent(nodes.map((n) => n.id));
                }}
                onPaneContextMenu={(e) => setMenu({ kind: "pane", at: flowAt(e) })}
                onNodeContextMenu={(e, n) => {
                  if (!n.selected) {
                    setRfNodes((nds) => nds.map((x) => ({ ...x, selected: x.id === n.id })));
                    setRfEdges((eds) => eds.map((x) => (x.selected ? { ...x, selected: false } : x)));
                  }
                  setMenu({ kind: "node", id: n.id, at: flowAt(e) });
                }}
                onSelectionContextMenu={(e) => setMenu({ kind: "selection", at: flowAt(e) })}
                onEdgeContextMenu={(e, edge) => {
                  setRfEdges((eds) => eds.map((x) => ({ ...x, selected: x.id === edge.id })));
                  setMenu({ kind: "edge", id: edge.id, at: flowAt(e) });
                }}
                onMoveEnd={(_e, v) => vp.save(v)}
                defaultViewport={vp.initial ?? undefined}
                fitView={!vp.initial}
                fitViewOptions={{ padding: 0.2, maxZoom: 1.1 }}
                minZoom={0.08}
                maxZoom={4}
                deleteKeyCode={null}
                multiSelectionKeyCode="Shift"
                selectionMode={SelectionMode.Partial}
                selectionOnDrag={!embedded && tool === "select"}
                panOnDrag={embedded || tool === "hand" ? true : [1]}
                panOnScroll={!embedded}
                zoomOnScroll={false}
                zoomOnPinch
                zoomOnDoubleClick={false}
                preventScrolling={!embedded}
                nodesDraggable={!readOnly && tool === "select"}
                nodesConnectable={!readOnly && tool === "select"}
                elementsSelectable={tool === "select"}
                nodeDragThreshold={2}
                colorMode="dark"
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color="rgba(255,255,255,0.13)" />
                <InkLayer strokes={strokesCol.items} draft={ink.draft} />
                <RemoteCursors collab={collab} />
                {!embedded && (
                  <MiniMap<CanvasRFNode>
                    pannable
                    zoomable
                    nodeColor={minimapColor}
                    nodeBorderRadius={6}
                    maskColor="rgba(5,5,10,0.6)"
                    className="overflow-hidden rounded-xl border border-line @max-[760px]:hidden!"
                    style={{ width: 168, height: 110, bottom: 52, right: 4 }}
                  />
                )}
                {!readOnly && selectedNodes.length > 0 && !dragging && !editingId && (
                  <NodeToolbar nodeId={selIds} isVisible position={Position.Top} offset={selItems.some((i) => i.type === "section") ? 44 : 12}>
                    <SelectionBar
                      items={selItems}
                      onUpdate={(patch) => nodesCol.transact(() => selIds.forEach((id) => nodesCol.update(id, patch)))}
                      onFront={() => bringToFront(selIds)}
                      onBack={() => sendToBack(selIds)}
                      onDuplicate={() => duplicate(selIds)}
                      onGroup={() => groupIntoSection(selIds)}
                      onUngroup={() => ungroup(selIds)}
                      onDelete={deleteSelection}
                      onOpen={() => {
                        const cid = selItems[0]?.cardId;
                        if (cid) openDoc(cid);
                      }}
                    />
                  </NodeToolbar>
                )}
              </ReactFlow>
            </div>
          </ContextTrigger>
          <ContextContent className="w-56">
            {menu.kind === "pane" && (
              <>
                <ContextItem icon="square-dashed" shortcut="⌘A" onSelect={selectAll}>
                  {t("views.canvas.selectAll")}
                </ContextItem>
                <ContextItem icon="scan" shortcut="⇧1" onSelect={() => rf.fitView({ padding: 0.2, duration: 250 })}>
                  {t("views.canvas.zoomToFit")}
                </ContextItem>
                {!readOnly && (
                  <>
                    <ContextSeparator />
                    <ContextItem icon="clipboard-paste" shortcut="⌘V" onSelect={() => pasteFromMenu(menu.at)}>
                      {t("views.canvas.paste")}
                    </ContextItem>
                    <ContextItem icon="type" onSelect={() => addText(menu.at, false)}>
                      {t("views.canvas.addText")}
                    </ContextItem>
                    <ContextItem icon="sticky-note" onSelect={() => addText(menu.at, true)}>
                      {t("views.canvas.addSticky")}
                    </ContextItem>
                    <ContextItem icon="frame" onSelect={() => addSection(menu.at)}>
                      {t("views.canvas.addSection")}
                    </ContextItem>
                    <ContextItem
                      icon="file-plus"
                      onSelect={() => {
                        cardAt.current = menu.at;
                        setTimeout(() => setCardOpen(true), 0);
                      }}
                    >
                      {t("views.canvas.addCardHere")}
                    </ContextItem>
                    {strokesCol.items.length > 0 && (
                      <>
                        <ContextSeparator />
                        <ContextItem icon="eraser" danger onSelect={() => strokesCol.transact(() => strokesCol.items.forEach((s) => strokesCol.remove(s.id)))}>
                          {t("views.canvas.clearDrawings")}
                        </ContextItem>
                      </>
                    )}
                  </>
                )}
              </>
            )}
            {(menu.kind === "node" || menu.kind === "selection") && (
              <>
                {menuIds.length === 1 && menuItem?.type === "card" && menuItem.cardId && (
                  <>
                    <ContextItem icon="square-arrow-out-up-right" onSelect={() => openDoc(menuItem.cardId!)}>
                      {t("common.open")}
                    </ContextItem>
                    <ContextItem icon="columns-2" shortcut="⌘click" onSelect={() => openDoc(menuItem.cardId!)}>
                      {t("views.canvas.openBeside")}
                    </ContextItem>
                    <ContextItem icon="panel-top-open" onSelect={() => tabs.openInNewTab(menuItem.cardId!)}>
                      {t("workspace.openInNewTab")}
                    </ContextItem>
                    {!readOnly && <ContextSeparator />}
                  </>
                )}
                {!readOnly && (
                  <>
                    {menuIds.length === 1 && menuItem && (menuItem.type === "text" || menuItem.type === "section") && (
                      <ContextItem icon="pencil" onSelect={() => setEditingId(menuItem.id)}>
                        {menuItem.type === "section" ? t("common.rename") : t("views.canvas.editText")}
                      </ContextItem>
                    )}
                    <ContextItem icon="copy" shortcut="⌘D" onSelect={() => duplicate(menuIds)}>
                      {t("common.duplicate")}
                    </ContextItem>
                    <ContextItem icon="bring-to-front" shortcut="]" onSelect={() => bringToFront(menuIds)}>
                      {t("views.canvas.bringToFront")}
                    </ContextItem>
                    <ContextItem icon="send-to-back" shortcut="[" onSelect={() => sendToBack(menuIds)}>
                      {t("views.canvas.sendToBack")}
                    </ContextItem>
                    {menuIds.some((id) => nodesCol.byId[id] && nodesCol.byId[id].type !== "section") && (
                      <ContextItem icon="group" shortcut="⌘G" onSelect={() => groupIntoSection(menuIds)}>
                        {t("views.canvas.groupIntoSection")}
                      </ContextItem>
                    )}
                    {menuHasSection && (
                      <ContextItem icon="ungroup" shortcut="⇧⌘G" onSelect={() => ungroup(menuIds)}>
                        {t("views.canvas.ungroup")}
                      </ContextItem>
                    )}
                    <ContextSeparator />
                    <ContextItem icon="trash" danger shortcut="⌫" onSelect={() => removeNodes(menuIds)}>
                      {t("common.delete")}
                    </ContextItem>
                    {menuHasSection && (
                      <ContextItem icon="trash" danger onSelect={() => removeNodes(menuIds, true)}>
                        {t("views.canvas.deleteWithContents")}
                      </ContextItem>
                    )}
                  </>
                )}
                {readOnly && !(menuIds.length === 1 && menuItem?.type === "card") && (
                  <ContextItem icon="scan" onSelect={() => rf.fitView({ padding: 0.2, duration: 250 })}>
                    {t("views.canvas.zoomToFit")}
                  </ContextItem>
                )}
              </>
            )}
            {menu.kind === "edge" &&
              menuEdge &&
              (readOnly ? (
                <ContextItem icon="scan" onSelect={() => rf.fitView({ padding: 0.2, duration: 250 })}>
                  {t("views.canvas.zoomToFit")}
                </ContextItem>
              ) : (
                <>
                  <ContextItem icon="type" onSelect={() => setEditingId(menuEdge.id)}>
                    {menuEdge.label ? t("views.canvas.editLabel") : t("views.canvas.addLabel")}
                  </ContextItem>
                  <ContextSub>
                    <ContextSubTrigger icon="spline">{t("views.canvas.lineStyle")}</ContextSubTrigger>
                    <ContextSubContent>
                      {(["solid", "dashed", "dotted"] as EdgeStyle[]).map((s) => (
                        <ContextItem key={s} icon={(menuEdge.style ?? "solid") === s ? "check" : "dot"} onSelect={() => edgesCol.update(menuEdge.id, { style: s })}>
                          {t(LINE_STYLE_KEY[s])}
                        </ContextItem>
                      ))}
                    </ContextSubContent>
                  </ContextSub>
                  <ContextSub>
                    <ContextSubTrigger icon="move-right">{t("views.canvas.arrows")}</ContextSubTrigger>
                    <ContextSubContent>
                      {(
                        [
                          ["none", "views.canvas.arrowNone"],
                          ["end", "views.canvas.arrowEnd"],
                          ["both", "views.canvas.arrowBoth"],
                        ] as const
                      ).map(([a, l]) => (
                        <ContextItem key={a} icon={(menuEdge.arrow ?? "end") === a ? "check" : "dot"} onSelect={() => edgesCol.update(menuEdge.id, { arrow: a })}>
                          {t(l)}
                        </ContextItem>
                      ))}
                    </ContextSubContent>
                  </ContextSub>
                  <ContextItem
                    icon="arrow-left-right"
                    onSelect={() =>
                      edgesCol.update(menuEdge.id, {
                        source: menuEdge.target,
                        target: menuEdge.source,
                        sourceHandle: menuEdge.targetHandle ?? null,
                        targetHandle: menuEdge.sourceHandle ?? null,
                      })
                    }
                  >
                    {t("views.canvas.reverseDirection")}
                  </ContextItem>
                  <ContextSeparator />
                  <ContextItem icon="trash" danger onSelect={() => removeEdges([menuEdge.id])}>
                    {t("views.canvas.deleteConnection")}
                  </ContextItem>
                </>
              ))}
          </ContextContent>
        </ContextMenu>

        {empty && !embedded && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="max-w-xs text-center text-sm text-muted">
              <Icon name="layout-grid" size={26} className="mx-auto mb-2 opacity-60" />
              <p className="font-heading text-fg/80">{t("views.canvas.emptyTitle")}</p>
              <p className="mt-1 text-xs leading-relaxed">{readOnly ? t("views.canvas.emptyReadOnly") : t("views.canvas.emptyHint")}</p>
            </div>
          </div>
        )}

        {!embedded && !readOnly && <MediaRail onInsert={(m) => insertImage(m, center())} />}

        {!embedded && (
          <div data-board-ui className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
            {tool === "pen" && !readOnly && (
              <div className="panel flex items-center gap-2 rounded-xl px-2 py-1.5 shadow-lg animate-pop">
                <Swatches colors={INK_COLORS} value={penColor} onChange={setPenColor} size={16} />
                <ToolDivider />
                {PEN_WIDTHS.map((w) => (
                  <button
                    key={w}
                    aria-label={t("views.canvas.penWidth", { width: w })}
                    onClick={() => setPenWidth(w)}
                    className={cn("grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10", penWidth === w && "bg-accent/20")}
                  >
                    <span className="rounded-full bg-fg" style={{ width: w + 2, height: w + 2 }} />
                  </button>
                ))}
              </div>
            )}
            {tool === "sticky" && !readOnly && (
              <div className="panel flex items-center gap-2 rounded-xl px-2 py-1.5 shadow-lg animate-pop">
                <Swatches colors={STICKY_COLORS} value={stickyColor} onChange={setStickyColor} size={16} />
              </div>
            )}
            <div className="panel flex items-center gap-0.5 rounded-2xl p-1 shadow-xl">
              <ToolButton icon="mouse-pointer-2" label={t("views.canvas.select")} shortcut="V" active={tool === "select"} onClick={() => setTool("select")} />
              <ToolButton icon="hand" label={t("views.canvas.hand")} shortcut="H" active={tool === "hand"} onClick={() => setTool("hand")} />
              {!readOnly && (
                <>
                  <ToolDivider />
                  <ToolButton icon="type" label={t("views.canvas.text")} shortcut="T" active={tool === "text"} onClick={() => setTool("text")} />
                  <ToolButton icon="sticky-note" label={t("views.canvas.stickyNote")} shortcut="N" active={tool === "sticky"} onClick={() => setTool("sticky")} />
                  <ToolButton icon="frame" label={t("views.canvas.section")} shortcut="F" active={tool === "section"} onClick={() => setTool("section")} />
                  <ToolButton icon="pen-line" label={t("views.canvas.pen")} shortcut="P" active={tool === "pen"} onClick={() => setTool("pen")} />
                  <ToolButton icon="eraser" label={t("views.canvas.eraser")} shortcut="E" active={tool === "eraser"} onClick={() => setTool("eraser")} />
                  <MediaPicker align="center" onSelect={(m) => insertImage({ url: m.url }, center())} trigger={<ToolButton icon="image-plus" label={t("views.canvas.image")} />} />
                  <Popover
                    open={cardOpen}
                    onOpenChange={(o) => {
                      setCardOpen(o);
                      if (!o) cardAt.current = null;
                    }}
                  >
                    <PopoverTrigger asChild>
                      <ToolButton icon="file-plus" label={t("views.canvas.addCard")} shortcut="C" active={cardOpen} />
                    </PopoverTrigger>
                    <PopoverContent side="top" align="center" className="p-2" onCloseAutoFocus={(e) => e.preventDefault()}>
                      <DocSearchList
                        onPick={(d) => {
                          addCard(d.id, cardAt.current ?? center());
                          setCardOpen(false);
                        }}
                        onCreate={async (title) => {
                          setCardOpen(false);
                          const at = cardAt.current ?? center();
                          const id = await ws.createDoc("card", { title, open: false });
                          addNode({ type: "card", cardId: id, x: at.x - 110, y: at.y - 40, w: 220, h: 110 });
                        }}
                      />
                    </PopoverContent>
                  </Popover>
                  <ToolDivider />
                  <ToolButton icon="undo-2" label={t("common.undo")} shortcut="⌘Z" disabled={!history.canUndo} onClick={history.undo} />
                  <ToolButton icon="redo-2" label={t("common.redo")} shortcut="⇧⌘Z" disabled={!history.canRedo} onClick={history.redo} />
                </>
              )}
            </div>
          </div>
        )}

        <ZoomControls className={cn("absolute right-2 bottom-3 z-20", !embedded && "@max-[760px]:bottom-16", embedded && "bottom-2 origin-bottom-right scale-90")} />
      </div>
    </CanvasCtx.Provider>
  );
}

// ─── Floating toolbar for the node selection ────────────────────────────────

const barBtn = "grid h-7 min-w-7 place-items-center rounded-lg px-1 text-[11px] font-medium text-fg/75 hover:bg-white/10 hover:text-fg";

function SelectionBar({
  items,
  onUpdate,
  onFront,
  onBack,
  onDuplicate,
  onGroup,
  onUngroup,
  onDelete,
  onOpen,
}: {
  items: CanvasItem[];
  onUpdate: (patch: Partial<CanvasItem>) => void;
  onFront: () => void;
  onBack: () => void;
  onDuplicate: () => void;
  onGroup: () => void;
  onUngroup: () => void;
  onDelete: () => void;
  onOpen: () => void;
}) {
  const t = useT();
  const allText = items.every((i) => i.type === "text");
  const allSections = items.every((i) => i.type === "section");
  const allImages = items.every((i) => i.type === "image");
  const sticky = allText && items.every(isSticky);
  const plain = allText && items.every((i) => !isSticky(i));
  const single = items.length === 1 ? items[0] : null;
  const canGroup = items.some((i) => i.type !== "section");
  const first = items[0];

  return (
    <div data-board-ui className="panel-raised flex items-center gap-1 rounded-xl p-1 whitespace-nowrap shadow-2xl">
      {single?.type === "card" && single.cardId && (
        <>
          <button className={barBtn} aria-label={t("common.open")} onClick={() => onOpen()}>
            <Icon name="square-arrow-out-up-right" size={14} />
          </button>
          <button className={barBtn} aria-label={t("views.canvas.openBeside")} onClick={() => onOpen()}>
            <Icon name="columns-2" size={14} />
          </button>
          <span className="mx-0.5 h-5 w-px bg-line" />
        </>
      )}
      {sticky && <Swatches colors={STICKY_COLORS} value={first.color} onChange={(c) => onUpdate({ color: c })} size={15} />}
      {plain && <Swatches colors={INK_COLORS} value={first.color} onChange={(c) => onUpdate({ color: c })} size={15} />}
      {allSections && <Swatches colors={FRAME_COLORS} value={first.color} onChange={(c) => onUpdate({ color: c })} size={15} />}
      {allText && (
        <>
          <span className="mx-0.5 h-5 w-px bg-line" />
          {FONT_SIZES.map(([l, s]) => (
            <button key={l} className={cn(barBtn, (first.fontSize ?? (sticky ? 14 : 20)) === s && "bg-accent/20 text-accent")} aria-label={t("views.canvas.textSize", { size: l })} onClick={() => onUpdate({ fontSize: s })}>
              {l}
            </button>
          ))}
          {(sticky || plain) && (
            <button
              className={barBtn}
              aria-label={sticky ? t("views.canvas.toPlainText") : t("views.canvas.toSticky")}
              onClick={() => onUpdate(sticky ? { sticky: false, color: null, h: undefined } : { sticky: true, color: STICKY_COLORS[0], h: 160 })}
            >
              <Icon name={sticky ? "type" : "sticky-note"} size={14} />
            </button>
          )}
        </>
      )}
      {allImages && (
        <button className={barBtn} aria-label={first.fit === "contain" ? t("views.canvas.fillFrame") : t("views.canvas.showWholeImage")} onClick={() => onUpdate({ fit: first.fit === "contain" ? "cover" : "contain" })}>
          <Icon name={first.fit === "contain" ? "maximize" : "minimize"} size={14} />
        </button>
      )}
      {(allSections || allImages || allText) && <span className="mx-0.5 h-5 w-px bg-line" />}
      <button className={barBtn} aria-label={`${t("views.canvas.bringToFront")} ( ] )`} onClick={onFront}>
        <Icon name="bring-to-front" size={14} />
      </button>
      <button className={barBtn} aria-label={`${t("views.canvas.sendToBack")} ( [ )`} onClick={onBack}>
        <Icon name="send-to-back" size={14} />
      </button>
      {canGroup && (
        <button className={barBtn} aria-label={`${t("views.canvas.groupIntoSection")} (⌘G)`} onClick={onGroup}>
          <Icon name="group" size={14} />
        </button>
      )}
      {allSections && (
        <button className={barBtn} aria-label={`${t("views.canvas.ungroup")} (⇧⌘G)`} onClick={onUngroup}>
          <Icon name="ungroup" size={14} />
        </button>
      )}
      <button className={barBtn} aria-label={`${t("common.duplicate")} (⌘D)`} onClick={onDuplicate}>
        <Icon name="copy" size={14} />
      </button>
      <button className={cn(barBtn, "hover:text-rose-300")} aria-label={`${t("common.delete")} (⌫)`} onClick={onDelete}>
        <Icon name="trash" size={14} />
      </button>
    </div>
  );
}
