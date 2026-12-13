// Relation tree editor (React Flow): card-linked or free-named nodes, typed relationships with
// persisted world-level types, line styles, movable attachment points, variants, ink + text notes,
// auto-layout picked per group (layered / radial / organic, ./layout.ts).
// Live data: Yjs collections nodes/edges/variants/strokes/texts (./model.ts).
import {
  Background,
  BackgroundVariant,
  ConnectionMode,
  MarkerType,
  MiniMap,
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
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useYCollection, useYMapValue, useYUndo } from "~/collab/client";
import { Button } from "~/components/ui/Button";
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
  Dialog,
  DialogContent,
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownMenu,
  DropdownSeparator,
  DropdownTrigger,
  Tooltip,
} from "~/components/ui/Overlay";
import { Slider } from "~/components/ui/Slider";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { InkLayer, RemoteCursors, ToolButton, ToolDivider, ZoomControls, isMod, isTyping, useCursorBroadcast, useInk, useStoredViewport } from "~/features/canvas/shared/board";
import { DocSearchList } from "~/features/canvas/shared/DocSearch";
import type { Stroke } from "~/features/canvas/shared/freehand";
import { OPPOSITE, autoSides, type Side } from "~/features/canvas/shared/geometry";
import { INK_COLORS, PEN_WIDTHS, Swatches } from "~/features/canvas/shared/palette";
import { EpochDot } from "~/features/epochs/EpochPicker";
import { useTemporal } from "~/features/epochs/useTemporal";
import { TimeSlider } from "~/features/graph/TimeSlider";
import { useT } from "~/i18n/react";
import { activeAt, edgeStateAt, rangeOf, timeBounds } from "~/lib/epochs";
import { lookAt, lookRules, looksOf, primaryLook } from "~/lib/looks";
import type { CardAppearance, DocSummary } from "~/lib/types";
import { toast } from "sonner";
import { useElementText } from "~/features/card/translation";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";
import type { DocEditorProps } from "~/workspace/editor-types";
import { usePanels } from "~/workspace/panels";
import { useTabs } from "~/workspace/tabs";
import { arrangeTree, classifyRelation, DEFAULT_SPACING, SPACING_MAX, SPACING_MIN, type LayoutMode, type LayoutSpacing } from "./layout";
import { createLabelLayout, spreadEnds } from "./overlap";
import {
  DEFAULT_REL_COLOR,
  DOC_MIME,
  NODE_H,
  NODE_W,
  TreeCtx,
  type EdgeShape,
  type NoteRFNode,
  type PersonRFNode,
  type TreeCtxValue,
  type TreeEdgeItem,
  type TreeNodeItem,
  type TreeRFEdge,
  type TreeRFNode,
  type TreeTextItem,
  type TreeTool,
  type VariantItem,
} from "./model";
import { treeNodeTypes } from "./nodes";
import { treeEdgeTypes } from "./RelationEdge";
import { useRelationshipTypes, type LineStyle, type RelationshipType } from "./relationships";
import { VariantTabs } from "./VariantTabs";

export default function TreeEditor(props: DocEditorProps) {
  return (
    <ReactFlowProvider>
      <TreeBoard {...props} />
    </ReactFlowProvider>
  );
}

type XY = { x: number; y: number };
type MenuTarget = { kind: "pane" | "node" | "edge" | "selection"; id?: string; at: XY };

const r1 = (n: number) => Math.round(n * 10) / 10;
const SIDE_LABEL = { t: "views.tree.above", r: "views.tree.toTheRight", b: "views.tree.below", l: "views.tree.toTheLeft" } as const satisfies Record<Side, string>;
const LINE_STYLE_KEY = { solid: "views.canvas.solid", dashed: "views.canvas.dashed", dotted: "views.canvas.dotted" } as const satisfies Record<LineStyle, string>;
const OFFSETS: Record<Side, XY> = { t: { x: 0, y: -170 }, b: { x: 0, y: 170 }, l: { x: -260, y: 0 }, r: { x: 260, y: 0 } };

/** Classify tree relationships for layout and visualization. */
function classifyTreeEdge(e: TreeEdgeItem, t?: RelationshipType) {
  return classifyRelation(t?.name ?? e.label ?? "", t?.inverseName);
}

/** Same-generation relationships (spouse, ally…) sit on one rank and get no arrowhead. */
function isPeer(e: TreeEdgeItem, t?: RelationshipType) {
  return classifyTreeEdge(e, t).peer;
}

/** Auto-arrange spacing slider (percent of the default gaps); commits on release — one drag, one re-arrange. */
function SpacingSlider({ label, value, onCommit }: { label: string; value: number; onCommit: (v: number) => void }) {
  const pct = Math.round(value * 100);
  const [draft, setDraft] = useState(pct);
  useEffect(() => setDraft(pct), [pct]);
  return (
    // keep the arrow keys for the slider, not the menu's focus navigation
    <div className="px-2 pb-1.5 text-xs" onKeyDown={(e) => e.stopPropagation()}>
      <span className="flex justify-between text-fg/85">
        {label}
        <span className="text-[11px] text-muted tabular-nums">{draft}%</span>
      </span>
      <Slider
        min={SPACING_MIN * 100}
        max={SPACING_MAX * 100}
        step={10}
        value={draft}
        onChange={setDraft}
        onCommit={(v) => v !== pct && onCommit(v / 100)}
        aria-label={label}
        className="mt-1"
      />
    </div>
  );
}

function mostCommon(values: (string | undefined)[]) {
  const counts = new Map<string, number>();
  for (const v of values) if (v) counts.set(v, (counts.get(v) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0]?.[0];
}

function TreeBoard({ doc, collab, embedded = false, readOnly = false }: DocEditorProps) {
  const ws = useWorkspace();
  const panels = usePanels();
  const tabs = useTabs();
  const t = useT();
  const et = useElementText();
  const docTitle = useDocTitle();
  const rf = useReactFlow<TreeRFNode, TreeRFEdge>();
  const nodesCol = useYCollection<TreeNodeItem>(collab, "nodes");
  const edgesCol = useYCollection<TreeEdgeItem>(collab, "edges");
  const variantsCol = useYCollection<VariantItem>(collab, "variants");
  const strokesCol = useYCollection<Stroke>(collab, "strokes");
  const textsCol = useYCollection<TreeTextItem>(collab, "texts");
  const history = useYUndo(collab, ["nodes", "edges", "variants", "strokes", "texts"]);
  const rel = useRelationshipTypes();
  const relByName = useMemo(() => new Map(rel.list.map((r) => [r.name.trim().toLowerCase(), r])), [rel.list]);
  /** Stored type, or (display only) a world type whose name matches the free label. */
  const typeOf = (e: TreeEdgeItem) =>
    (e.relationshipTypeId ? rel.byId[e.relationshipTypeId] : undefined) ?? (e.label ? relByName.get(e.label.trim().toLowerCase()) : undefined);
  const [edgeShape, setEdgeShape] = useYMapValue<EdgeShape>(collab.data, "edgeShape", "curved");
  const cursor = useCursorBroadcast(collab);
  const vp = useStoredViewport(`lf:tree-viewport:${doc.id}`, !embedded);
  const [layoutDirection, setLayoutDirection] = useLocalState<"TB" | "LR">(`lf:tree-layout-direction:${doc.id}`, "TB");
  const [layoutMode, setLayoutMode] = useLocalState<LayoutMode>(`lf:tree-layout-mode:${doc.id}`, "auto");
  // shared (doc data): every editor and the MCP tool arrange this tree with the same spacing
  const [layoutSpacing, setLayoutSpacing] = useYMapValue<LayoutSpacing>(collab.data, "layoutSpacing", DEFAULT_SPACING);

  // ─── time (temporal worlds): per-user view slider dims relationships that don't hold at that moment ──
  // The slider moves `livePos` every frame (drag / playback); local state gets the position once it settles.
  const temporal = useTemporal();
  const [storedPos, setStoredPos] = useLocalState<number | null>(`lf:tree-time:${doc.id}`, null);
  const [timeSpeed, setTimeSpeed] = useLocalState<number>("tl:tree-time-speed", 0);
  const [livePos, setLivePos] = useState<number | null>(storedPos);
  const [scrubbing, setScrubbing] = useState(false);
  useEffect(() => {
    if (!scrubbing) setLivePos(storedPos);
  }, [storedPos]); // eslint-disable-line react-hooks/exhaustive-deps
  const commitTime = (p: number | null) => {
    setLivePos(p);
    setStoredPos(p);
  };

  // ─── variants (active one is per-user local state) ──────────────────────
  const variants = useMemo(() => [...variantsCol.items].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)), [variantsCol.items]);
  const variantIds = useMemo(() => new Set(variants.map((v) => v.id)), [variants]);
  const [storedVariant, setStoredVariant] = useLocalState<string | null>(`lf:tree-variant:${doc.id}`, null);
  const firstVariant = variants[0]?.id ?? mostCommon(nodesCol.items.map((n) => n.variantId)) ?? "main";
  const activeVariant = storedVariant && variantIds.has(storedVariant) ? storedVariant : firstVariant;
  const inVariantOf = (vid: string) => (v?: string) => v === vid || ((!v || !variantIds.has(v)) && vid === firstVariant);
  const inVariant = inVariantOf(activeVariant);

  // a tree always has at least one variant (not an undoable edit)
  useEffect(() => {
    if (readOnly || !variantsCol.ymap || variantsCol.items.length) return;
    const map = variantsCol.ymap;
    collab.ydoc.transact(() => map.set(firstVariant, { id: firstVariant, name: "Main", sort: 0 }), "tl-init");
  }, [readOnly, variantsCol.ymap, variantsCol.items.length, firstVariant, collab.ydoc]);

  // keep edge labels in sync with renamed relationship types (label feeds the world graph)
  useEffect(() => {
    if (readOnly || !edgesCol.ymap) return;
    const stale = edgesCol.items.filter((e) => e.relationshipTypeId && rel.byId[e.relationshipTypeId] && rel.byId[e.relationshipTypeId].name !== e.label);
    if (!stale.length) return;
    const map = edgesCol.ymap;
    collab.ydoc.transact(() => stale.forEach((e) => map.set(e.id, { ...e, label: rel.byId[e.relationshipTypeId!].name })), "tl-sync");
  }, [readOnly, rel.byId, edgesCol.items, edgesCol.ymap, collab.ydoc]);

  // ─── local UI state ─────────────────────────────────────────────────────
  const [tool, setTool] = useState<TreeTool>("select");
  const [penColor, setPenColor] = useLocalState("tl:pen-color", INK_COLORS[0]);
  const [penWidth, setPenWidth] = useLocalState<number>("tl:pen-width", 4);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [renameId, setRenameId] = useState<string | null>(null);
  const [pickerEdgeId, setPickerEdgeId] = useState<string | null>(null);
  const [menu, setMenu] = useState<MenuTarget>({ kind: "pane", at: { x: 0, y: 0 } });
  const [linkFor, setLinkFor] = useState<string | null>(null);
  const [confirmDeleteVariant, setConfirmDeleteVariant] = useState<string | null>(null);
  const pendingRename = useRef<string | null>(null);
  const pendingSelect = useRef<Set<string> | null>(null);
  const outerRef = useRef<HTMLDivElement>(null);
  const pointer = useRef<{ at: XY; inside: boolean }>({ at: { x: 0, y: 0 }, inside: false });

  const visibleNodes = useMemo(() => nodesCol.items.filter((n) => inVariant(n.variantId)), [nodesCol.items, activeVariant, firstVariant, variantIds]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibleTexts = useMemo(() => textsCol.items.filter((t) => inVariant(t.variantId)), [textsCol.items, activeVariant, firstVariant, variantIds]); // eslint-disable-line react-hooks/exhaustive-deps
  const visibleStrokes = useMemo(() => strokesCol.items.filter((s) => inVariant(s.variantId)), [strokesCol.items, activeVariant, firstVariant, variantIds]); // eslint-disable-line react-hooks/exhaustive-deps
  const nodeById = useMemo(() => Object.fromEntries(visibleNodes.map((n) => [n.id, n])) as Record<string, TreeNodeItem>, [visibleNodes]);
  const visibleEdges = useMemo(() => edgesCol.items.filter((e) => nodeById[e.source] && nodeById[e.target]), [edgesCol.items, nodeById]);

  const timeRange = useMemo(() => {
    const extra: number[] = [];
    for (const e of visibleEdges) {
      if (e.temporal?.length) {
        for (const ph of e.temporal) {
          const r = rangeOf(ph.sinceEpochId, ph.untilEpochId, temporal.index);
          if (Number.isFinite(r.from)) extra.push(r.from);
          if (Number.isFinite(r.to)) extra.push(r.to);
        }
      } else {
        const r = rangeOf(e.sinceEpochId, e.untilEpochId, temporal.index);
        if (Number.isFinite(r.from)) extra.push(r.from);
        if (Number.isFinite(r.to)) extra.push(r.to);
      }
    }
    return timeBounds(temporal.index, extra);
  }, [temporal.index, visibleEdges]);
  const timePos = temporal.active && timeRange ? livePos : null;

  // Cards on the tree with "By period" looks wear the look for the slider's date. The lookup is rebuilt only
  // when one of them actually switches look, so playback doesn't re-render every card each frame.
  const timedCards = useMemo(() => {
    if (!temporal.active) return [];
    const ids = new Set(visibleNodes.map((n) => n.cardId).filter((id): id is string => !!id));
    return [...ids].map((id) => ws.docById.get(id)).filter((d): d is DocSummary => !!d && (d.appearances?.length ?? 0) > 1 && lookRules(d).length > 0);
  }, [visibleNodes, ws.docById, temporal.active]);
  const lookSig = useMemo(() => (timePos == null ? "" : timedCards.map((d) => lookAt(d, timePos, temporal.index)?.id ?? "").join("|")), [timedCards, timePos, temporal.index]);
  const timedLooks = useMemo(() => {
    const m = new Map<string, CardAppearance>();
    if (lookSig)
      for (const d of timedCards) {
        const l = lookAt(d, timePos, temporal.index);
        if (l) m.set(d.id, l);
      }
    return m;
  }, [timedCards, lookSig]); // eslint-disable-line react-hooks/exhaustive-deps

  const buildNodes = (): TreeRFNode[] => [
    ...visibleNodes.map(
      (n): PersonRFNode => ({ id: n.id, type: "person", position: { x: n.x, y: n.y }, data: { item: n }, draggable: !readOnly, connectable: !readOnly, zIndex: 1 }),
    ),
    ...visibleTexts.map(
      (t): NoteRFNode => ({ id: t.id, type: "note", position: { x: t.x, y: t.y }, data: { item: t }, width: t.w ?? 220, draggable: !readOnly, connectable: false, zIndex: 2 }),
    ),
  ];

  const buildEdges = (): TreeRFEdge[] => {
    const box = (id: string) => (nodeById[id] ? { x: nodeById[id].x, y: nodeById[id].y, w: NODE_W, h: NODE_H } : undefined);
    const ends = visibleEdges.map((e) => {
      let sh = e.sourceHandle ?? null;
      let th = e.targetHandle ?? null;
      if (!sh || !th) {
        const [s1, s2] = autoSides(box(e.source)!, box(e.target)!);
        sh = sh ?? s1;
        th = th ?? s2;
      }
      return { id: e.id, source: e.source, target: e.target, sh, th };
    });
    // lines sharing a card side get their own attachment point
    const shifts = spreadEnds(ends, box);
    return visibleEdges.map((e, i) => {
      const state = edgeStateAt(e, timePos, temporal.index);
      const effectiveItem: TreeEdgeItem = {
        ...e,
        label: state.label,
        relationshipTypeId: state.relationshipTypeId,
        lineStyle: state.lineStyle,
        sinceEpochId: state.sinceEpochId,
        untilEpochId: state.untilEpochId,
        temporal: e.temporal,
      };
      const t = typeOf(effectiveItem);
      const color = t?.color ?? DEFAULT_REL_COLOR;
      const directed = !!effectiveItem.label && !isPeer(effectiveItem, t);
      const shift = shifts.get(e.id);
      return {
        id: e.id,
        type: "relation",
        source: e.source,
        target: e.target,
        sourceHandle: ends[i].sh,
        targetHandle: ends[i].th,
        data: {
          item: effectiveItem,
          sourceShift: shift?.source ?? 0,
          targetShift: shift?.target ?? 0,
          dimmed: !state.active,
          hasHistory: state.hasHistory,
        },
        markerEnd: directed ? { type: MarkerType.ArrowClosed, color, width: 14, height: 14 } : undefined,
      };
    });
  };

  const [rfNodes, setRfNodes] = useState<TreeRFNode[]>(buildNodes);
  const [rfEdges, setRfEdges] = useState<TreeRFEdge[]>(buildEdges);

  // relationship label chips stay clear of cards (the live React Flow positions) and of each other
  const nodesRef = useRef(rfNodes);
  const labels = useMemo(
    () =>
      createLabelLayout(() =>
        nodesRef.current.map((n) => ({ x: n.position.x, y: n.position.y, w: n.measured?.width ?? n.width ?? NODE_W, h: n.measured?.height ?? n.height ?? NODE_H })),
      ),
    [],
  );
  // layout effect: runs after the edges report their paths, before the placement microtask
  useLayoutEffect(() => {
    nodesRef.current = rfNodes;
    labels.invalidate();
  }, [rfNodes, labels]);

  useEffect(() => {
    const sel = pendingSelect.current;
    pendingSelect.current = null;
    setRfNodes((prev) => {
      const prevById = new Map(prev.map((n) => [n.id, n]));
      return buildNodes().map((n) => {
        const p = prevById.get(n.id);
        const selected = sel ? sel.has(n.id) : !!p?.selected;
        return (p ? { ...n, selected, measured: p.measured, dragging: p.dragging } : { ...n, selected }) as TreeRFNode;
      });
    });
    if (sel) setRfEdges((prev) => prev.map((e) => (e.selected ? { ...e, selected: false } : e)));
  }, [visibleNodes, visibleTexts, readOnly]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    setRfEdges((prev) => {
      const sel = new Set(prev.filter((e) => e.selected).map((e) => e.id));
      return buildEdges().map((e) => (sel.has(e.id) ? { ...e, selected: true } : e));
    });
  }, [visibleEdges, nodeById, rel.byId, temporal.index]); // eslint-disable-line react-hooks/exhaustive-deps

  // scrubbing/changing timePos updates edge states dynamically (label, type, style, dimmed)
  useEffect(() => {
    setRfEdges((prev) => {
      const rawById = new Map(visibleEdges.map((e) => [e.id, e]));
      let anyChanged = false;
      const next = prev.map((rfEdge) => {
        const raw = rawById.get(rfEdge.id);
        if (!raw) return rfEdge;
        const state = edgeStateAt(raw, timePos, temporal.index);
        const prevItem = rfEdge.data?.item;
        const dimmed = !state.active;
        if (
          prevItem?.label === state.label &&
          prevItem?.relationshipTypeId === state.relationshipTypeId &&
          prevItem?.lineStyle === state.lineStyle &&
          rfEdge.data?.dimmed === dimmed &&
          rfEdge.data?.hasHistory === state.hasHistory
        ) {
          return rfEdge;
        }
        anyChanged = true;
        const effectiveItem: TreeEdgeItem = {
          ...raw,
          label: state.label,
          relationshipTypeId: state.relationshipTypeId,
          lineStyle: state.lineStyle,
          sinceEpochId: state.sinceEpochId,
          untilEpochId: state.untilEpochId,
          temporal: raw.temporal,
        };
        const t = typeOf(effectiveItem);
        const color = t?.color ?? DEFAULT_REL_COLOR;
        const directed = !!effectiveItem.label && !isPeer(effectiveItem, t);
        return {
          ...rfEdge,
          data: {
            ...rfEdge.data,
            item: effectiveItem,
            dimmed,
            hasHistory: state.hasHistory,
          },
          markerEnd: directed ? { type: MarkerType.ArrowClosed, color, width: 14, height: 14 } : undefined,
        };
      });
      return anyChanged ? next : prev;
    });
  }, [timePos]); // eslint-disable-line react-hooks/exhaustive-deps

  const selectedNodes = rfNodes.filter((n) => n.selected);
  const selectedEdges = rfEdges.filter((e) => e.selected);
  const selIds = selectedNodes.map((n) => n.id);
  const selPersons = selIds.filter((id) => nodeById[id]);

  // ─── helpers ────────────────────────────────────────────────────────────
  const flowAt = (e: { clientX: number; clientY: number }) => rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
  const center = (): XY => {
    const r = outerRef.current?.getBoundingClientRect();
    return r ? rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 };
  };
  const nameOf = (id: string) => {
    const n = nodesCol.byId[id];
    if (!n) return "?";
    const d = n.cardId ? ws.docById.get(n.cardId) : undefined;
    return docTitle(d) || et.text(n, "name") || t("views.tree.unnamed");
  };
  const occupied = (x: number, y: number, except?: string) =>
    visibleNodes.some((n) => n.id !== except && Math.abs(n.x - x) < NODE_W + 16 && Math.abs(n.y - y) < NODE_H + 24);

  const freeSpot = (x: number, y: number, axis: "x" | "y", step: number) => {
    let k = 0;
    let px = x;
    let py = y;
    while (occupied(px, py) && k < 16) {
      k++;
      const d = (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step;
      if (axis === "x") px = x + d;
      else py = y + d;
    }
    return { x: r1(px), y: r1(py) };
  };

  const addNodeAt = (p: XY, opts: { cardId?: string; name?: string; rename?: boolean } = {}) => {
    const spot = freeSpot(p.x - NODE_W / 2, p.y - NODE_H / 2, "y", NODE_H + 40);
    const id = nanoid(10);
    const d = opts.cardId ? ws.docById.get(opts.cardId) : undefined;
    pendingSelect.current = new Set([id]);
    nodesCol.set({ id, x: spot.x, y: spot.y, name: opts.name ?? d?.title ?? "", cardId: opts.cardId ?? null, variantId: activeVariant, deceased: false });
    if (opts.rename) setRenameId(id);
    return id;
  };

  const addConnected = (nodeId: string, side: Side) => {
    const src = nodesCol.byId[nodeId];
    if (!src || readOnly) return;
    const off = OFFSETS[side];
    const spot = freeSpot(src.x + off.x, src.y + off.y, side === "t" || side === "b" ? "x" : "y", side === "t" || side === "b" ? NODE_W + 40 : NODE_H + 50);
    const nid = nanoid(10);
    const eid = nanoid(10);
    pendingSelect.current = new Set([nid]);
    collab.ydoc.transact(() => {
      nodesCol.set({ id: nid, x: spot.x, y: spot.y, name: "", cardId: null, variantId: activeVariant, deceased: false });
      edgesCol.set({ id: eid, source: nodeId, target: nid, sourceHandle: side, targetHandle: OPPOSITE[side], label: "", lineStyle: "solid", variantId: activeVariant });
    });
    pendingRename.current = nid;
    setPickerEdgeId(eid);
    // keep the pair in view (the picker opens at their connection)
    const r = outerRef.current?.getBoundingClientRect();
    if (r) {
      const tl = rf.screenToFlowPosition({ x: r.left + 24, y: r.top + 56 });
      const br = rf.screenToFlowPosition({ x: r.right - 24, y: r.bottom - 72 });
      if (spot.x < tl.x || spot.y < tl.y || spot.x + NODE_W > br.x || spot.y + NODE_H > br.y)
        void rf.setCenter((src.x + spot.x) / 2 + NODE_W / 2, (src.y + spot.y) / 2 + NODE_H / 2, { zoom: rf.getZoom(), duration: 250 });
    }
  };

  const addText = (p: XY) => {
    const id = nanoid(10);
    pendingSelect.current = new Set([id]);
    textsCol.set({ id, x: r1(p.x - 8), y: r1(p.y - 14), text: "", w: 220, variantId: activeVariant });
    setEditingId(id);
  };

  const removeItems = (ids: string[], edgeIds: string[] = []) => {
    if (!ids.length && !edgeIds.length) return;
    const del = new Set(ids);
    collab.ydoc.transact(() => {
      for (const id of ids) {
        nodesCol.remove(id);
        textsCol.remove(id);
      }
      for (const e of edgesCol.items) if (del.has(e.source) || del.has(e.target) || edgeIds.includes(e.id)) edgesCol.remove(e.id);
    });
  };
  const deleteSelection = () => removeItems(selIds, selectedEdges.map((e) => e.id));

  /** A different relationship makes the edge's label translations stale — drop them. */
  const withoutLabelTr = (edgeId: string, label: string): Partial<TreeEdgeItem> => {
    const e = edgesCol.byId[edgeId];
    if (!e?.i18n || e.label === label) return {};
    return {
      i18n: Object.fromEntries(
        Object.entries(e.i18n).map(([l, tr]) => {
          const { label: _stale, ...rest } = tr ?? {};
          return [l, rest];
        }),
      ),
    };
  };

  const pickRelationship = (edgeId: string, t: RelationshipType | null, label?: string) => {
    if (t) edgesCol.update(edgeId, { relationshipTypeId: t.id, label: t.name, lineStyle: t.lineStyle, ...withoutLabelTr(edgeId, t.name) });
    else edgesCol.update(edgeId, { relationshipTypeId: null, label: label ?? "", ...withoutLabelTr(edgeId, label ?? "") });
  };

  const reverseEdge = (id: string) => {
    const e = edgesCol.byId[id];
    if (!e) return;
    edgesCol.update(id, { source: e.target, target: e.source, sourceHandle: e.targetHandle ?? null, targetHandle: e.sourceHandle ?? null });
  };

  /** Tie a relationship to periods; if `since` would start after `until` ends, the other end is cleared. */
  const setEdgeEpochs = (id: string, patch: { sinceEpochId?: string | null; untilEpochId?: string | null }) => {
    const e = edgesCol.byId[id];
    if (!e) return;
    const next = { sinceEpochId: e.sinceEpochId ?? null, untilEpochId: e.untilEpochId ?? null, ...patch };
    const r = rangeOf(next.sinceEpochId, next.untilEpochId, temporal.index);
    if (r.to <= r.from) {
      if ("sinceEpochId" in patch) next.untilEpochId = null;
      else next.sinceEpochId = null;
    }
    edgesCol.update(id, next);
  };

  /** "Changes in period…": the relationship ends with the period before, a copy starts in `epochId` (then pick its type). */
  const changeRelationshipAt = (edgeId: string, epochId: string) => {
    const e = edgesCol.byId[edgeId];
    const prev = temporal.epochs[temporal.epochs.findIndex((x) => x.id === epochId) - 1];
    if (!e || !prev) return;
    const id = nanoid(10);
    collab.ydoc.transact(() => {
      edgesCol.update(edgeId, { untilEpochId: prev.id });
      edgesCol.set({ ...e, id, sinceEpochId: epochId, untilEpochId: e.untilEpochId ?? null, i18n: null });
    });
    if (timePos != null) commitTime(temporal.index.spans.get(epochId)!.start);
    setPickerEdgeId(id);
  };
  /** Periods a relationship can change in: later than its first period, still within its range. */
  const changeEpochsFor = (e: TreeEdgeItem) => {
    const r = rangeOf(e.sinceEpochId, e.untilEpochId, temporal.index);
    return temporal.epochs.filter((ep, i) => {
      const s = temporal.index.spans.get(ep.id)!.start;
      return i > 0 && r.from < s && s < r.to;
    });
  };

  const setDeceased = (ids: string[], deceased: boolean) => collab.ydoc.transact(() => ids.forEach((id) => nodesCol.update(id, { deceased })));

  const selectAll = () => {
    setRfNodes((nds) => nds.map((n) => ({ ...n, selected: true })));
    setRfEdges((eds) => eds.map((e) => ({ ...e, selected: true })));
  };
  const deselectAll = () => {
    setRfNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
    setRfEdges((eds) => eds.map((e) => (e.selected ? { ...e, selected: false } : e)));
  };

  const autoLayout = (opts: { direction?: "TB" | "LR"; mode?: LayoutMode; spacing?: LayoutSpacing } = {}) => {
    if (readOnly || !visibleNodes.length) return;
    const direction = opts.direction ?? layoutDirection;
    const mode = opts.mode ?? layoutMode;
    if (direction !== layoutDirection) setLayoutDirection(direction);
    if (mode !== layoutMode) setLayoutMode(mode);
    const sizes = visibleNodes.map((n) => {
      const internal = rf.getInternalNode(n.id);
      return { id: n.id, w: internal?.measured.width ?? NODE_W, h: internal?.measured.height ?? NODE_H };
    });
    const pos = arrangeTree(
      sizes,
      visibleEdges.map((e) => {
        const t = typeOf(e);
        const { peer, isPartner, isUpward } = classifyTreeEdge(e, t);
        return { source: e.source, target: e.target, peer, isPartner, isUpward, label: e.label };
      }),
      { mode, direction, spacing: opts.spacing ?? layoutSpacing },
    );
    const oldX = Math.min(...visibleNodes.map((n) => n.x));
    const oldY = Math.min(...visibleNodes.map((n) => n.y));
    const newX = Math.min(...[...pos.values()].map((p) => p.x));
    const newY = Math.min(...[...pos.values()].map((p) => p.y));
    collab.ydoc.transact(() => {
      for (const n of visibleNodes) {
        const p = pos.get(n.id);
        if (p) nodesCol.update(n.id, { x: r1(p.x - newX + oldX), y: r1(p.y - newY + oldY) });
      }
      // let every line pick its facing sides again
      for (const e of visibleEdges) if (e.sourceHandle || e.targetHandle) edgesCol.update(e.id, { sourceHandle: null, targetHandle: null });
    });
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 400 }), 60);
  };
  const applySpacing = (s: LayoutSpacing) => {
    setLayoutSpacing(s);
    autoLayout({ spacing: s });
  };

  // ─── variants ───────────────────────────────────────────────────────────
  const addVariant = () => {
    const id = nanoid(8);
    variantsCol.set({ id, name: `Variant ${variants.length + 1}`, sort: Math.max(0, ...variants.map((v) => v.sort)) + 1 });
    setStoredVariant(id);
  };
  const duplicateVariant = (vid: string) => {
    const src = variants.find((v) => v.id === vid);
    if (!src) return;
    const inV = inVariantOf(vid);
    const nid = nanoid(8);
    const idMap = new Map<string, string>();
    collab.ydoc.transact(() => {
      const after = variants.find((v) => v.sort > src.sort);
      variantsCol.set({ id: nid, name: `${src.name} (copy)`, sort: after ? (src.sort + after.sort) / 2 : src.sort + 1 });
      for (const n of nodesCol.items.filter((n) => inV(n.variantId))) {
        const id = nanoid(10);
        idMap.set(n.id, id);
        nodesCol.set({ ...n, id, variantId: nid });
      }
      for (const e of edgesCol.items)
        if (idMap.has(e.source) && idMap.has(e.target)) edgesCol.set({ ...e, id: nanoid(10), source: idMap.get(e.source)!, target: idMap.get(e.target)!, variantId: nid });
      for (const s of strokesCol.items.filter((s) => inV(s.variantId))) strokesCol.set({ ...s, id: nanoid(10), variantId: nid });
      for (const t of textsCol.items.filter((t) => inV(t.variantId))) textsCol.set({ ...t, id: nanoid(10), variantId: nid });
    });
    setStoredVariant(nid);
  };
  const deleteVariant = (vid: string) => {
    if (variants.length < 2) return;
    const inV = inVariantOf(vid);
    const doomed = new Set(nodesCol.items.filter((n) => inV(n.variantId)).map((n) => n.id));
    collab.ydoc.transact(() => {
      for (const id of doomed) nodesCol.remove(id);
      for (const e of edgesCol.items) if (doomed.has(e.source) || doomed.has(e.target)) edgesCol.remove(e.id);
      for (const s of strokesCol.items) if (inV(s.variantId)) strokesCol.remove(s.id);
      for (const t of textsCol.items) if (inV(t.variantId)) textsCol.remove(t.id);
      variantsCol.remove(vid);
    });
    setStoredVariant(null);
  };

  // ─── React Flow wiring ──────────────────────────────────────────────────
  const onNodesChange = (changes: NodeChange<TreeRFNode>[]) => {
    setRfNodes((nds) => applyNodeChanges(changes, nds));
    if (readOnly) return;
    const writes = changes.filter(
      (c) =>
        (c.type === "position" && c.position && !c.dragging) ||
        (c.type === "dimensions" && c.dimensions && (c.resizing || c.setAttributes)),
    );
    if (!writes.length) return;
    collab.ydoc.transact(() => {
      for (const c of writes) {
        if (c.type === "position" && c.position) {
          const p = { x: r1(c.position.x), y: r1(c.position.y) };
          nodesCol.update(c.id, p);
          textsCol.update(c.id, p);
        } else if (c.type === "dimensions" && c.dimensions) textsCol.update(c.id, { w: Math.round(c.dimensions.width) });
      }
    });
  };

  const onNodeDragStop = (_e: unknown, _node: TreeRFNode, nodes: TreeRFNode[]) => {
    if (readOnly || !nodes.length) return;
    collab.ydoc.transact(() => {
      for (const n of nodes) {
        const p = { x: r1(n.position.x), y: r1(n.position.y) };
        if (n.type === "person") nodesCol.update(n.id, p);
        else if (n.type === "note") textsCol.update(n.id, p);
      }
    });
  };

  const onEdgesChange = (changes: EdgeChange<TreeRFEdge>[]) => setRfEdges((eds) => applyEdgeChanges(changes.filter((c) => c.type === "select"), eds));

  const onConnect = (c: Connection) => {
    if (readOnly || c.source === c.target || !nodesCol.byId[c.source] || !nodesCol.byId[c.target]) return;
    const id = nanoid(10);
    edgesCol.set({ id, source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? null, targetHandle: c.targetHandle ?? null, label: "", lineStyle: "solid", variantId: activeVariant });
    setPickerEdgeId(id);
  };

  const onReconnect = (old: TreeRFEdge, c: Connection) => {
    if (readOnly || c.source === c.target || !nodesCol.byId[c.source] || !nodesCol.byId[c.target]) return;
    edgesCol.update(old.id, { source: c.source, target: c.target, sourceHandle: c.sourceHandle ?? null, targetHandle: c.targetHandle ?? null });
  };

  const drawing = tool === "pen" || tool === "eraser";
  const ink = useInk({
    active: drawing && !readOnly,
    mode: tool === "eraser" ? "eraser" : "pen",
    color: penColor,
    width: penWidth,
    strokes: visibleStrokes,
    extra: { variantId: activeVariant },
    onAdd: (s) => strokesCol.set(s),
    onErase: (ids) => strokesCol.transact(() => ids.forEach((id) => strokesCol.remove(id))),
  });

  const onPaneClick = (e: React.MouseEvent) => {
    if (readOnly || tool !== "text") return;
    addText(flowAt(e));
    setTool("select");
  };

  const onDragOver = (e: React.DragEvent) => {
    if (!readOnly && e.dataTransfer.types.includes(DOC_MIME)) {
      e.preventDefault();
      e.dataTransfer.dropEffect = "copy";
    }
  };
  const onDrop = (e: React.DragEvent) => {
    if (readOnly) return;
    const raw = e.dataTransfer.getData(DOC_MIME);
    if (!raw) return;
    e.preventDefault();
    try {
      const d = JSON.parse(raw) as { id: string; kind: string };
      if (d.kind !== "card") return void toast.error(t("views.tree.onlyCards"));
      addNodeAt(flowAt(e), { cardId: d.id });
    } catch {
      /* ignore */
    }
  };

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
      }
      return;
    }
    if (e.altKey) return;
    if (e.shiftKey && e.code === "Digit1") return void rf.fitView({ padding: 0.2, duration: 250 });
    if (e.shiftKey && k === "a") {
      e.preventDefault();
      autoLayout();
      return;
    }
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
    } else if (k === "n") addNodeAt(center(), { rename: true });
    else if (k === "t") setTool("text");
    else if (k === "p") setTool("pen");
    else if (k === "e") setTool("eraser");
    else if (k === "enter" && selPersons.length === 1 && !nodeById[selPersons[0]].cardId) {
      e.preventDefault();
      setRenameId(selPersons[0]);
    }
  };

  // ─── context ────────────────────────────────────────────────────────────
  const ctx: TreeCtxValue = useMemo(
    () => ({
      readOnly,
      editingId,
      setEditingId,
      renameId,
      setRenameId,
      pickerEdgeId,
      openPicker: (id) => setPickerEdgeId(id),
      closePicker: () => {
        setPickerEdgeId(null);
        if (pendingRename.current) {
          const id = pendingRename.current;
          pendingRename.current = null;
          setTimeout(() => setRenameId(id), 0);
        }
      },
      edgeShape,
      labels,
      relTypes: rel.byId,
      typeOf,
      nameOf,
      updateNode: (id, patch) => {
        if (!readOnly) nodesCol.update(id, patch);
      },
      updateText: (id, patch) => {
        if (!readOnly) textsCol.update(id, patch);
      },
      removeTexts: (ids) => {
        if (!readOnly) collab.ydoc.transact(() => ids.forEach((id) => textsCol.remove(id)));
      },
      updateEdge: (id, patch) => {
        if (!readOnly) edgesCol.update(id, patch);
      },
      pickRelationship: (id, t, label) => {
        if (!readOnly) pickRelationship(id, t, label);
      },
      reverseEdge: (id) => {
        if (!readOnly) reverseEdge(id);
      },
      setEdgeEpochs: (id, patch) => {
        if (!readOnly) setEdgeEpochs(id, patch);
      },
      addConnected,
      coverLook: (d) => timedLooks.get(d.id) ?? (d.coverUrl || d.appearances?.length ? primaryLook(looksOf(d)) : null),
      openDoc: (id) => panels.open(id),
      selectEdge: (id) => {
        setRfNodes((nds) => nds.map((n) => (n.selected ? { ...n, selected: false } : n)));
        setRfEdges((eds) => eds.map((e) => ({ ...e, selected: e.id === id })));
      },
    }),
    [
      readOnly,
      editingId,
      renameId,
      pickerEdgeId,
      edgeShape,
      labels,
      rel.byId,
      typeOf,
      nameOf,
      addConnected,
      timedLooks,
      panels,
      nodesCol,
      textsCol,
      collab.ydoc,
      edgesCol,
      pickRelationship,
      reverseEdge,
      setEdgeEpochs,
    ],
  );

  const menuNode = menu.id ? nodesCol.byId[menu.id] : undefined;
  const menuText = menu.id ? textsCol.byId[menu.id] : undefined;
  const menuEdge = menu.kind === "edge" && menu.id ? edgesCol.byId[menu.id] : undefined;
  const menuDoc = menuNode?.cardId ? ws.docById.get(menuNode.cardId) : undefined;
  const selDeceased = selPersons.length > 0 && selPersons.every((id) => nodeById[id]?.deceased);
  const empty = !visibleNodes.length && !visibleTexts.length && !visibleStrokes.length;
  const linkNode = linkFor ? nodesCol.byId[linkFor] : undefined;

  return (
    <TreeCtx.Provider value={ctx}>
      <div
        ref={outerRef}
        tabIndex={-1}
        onKeyDown={onKeyDown}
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
                tool === "text" && "[&_.react-flow__pane]:cursor-text!",
              )}
              onContextMenu={(e) => {
                if ((e.target as HTMLElement).closest("[data-board-ui]")) e.preventDefault();
              }}
              onDoubleClick={(e) => {
                if (!readOnly && tool === "select" && (e.target as HTMLElement).classList.contains("react-flow__pane")) addNodeAt(flowAt(e), { rename: true });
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
              <ReactFlow<TreeRFNode, TreeRFEdge>
                nodes={rfNodes}
                edges={rfEdges}
                nodeTypes={treeNodeTypes}
                edgeTypes={treeEdgeTypes}
                onNodesChange={onNodesChange}
                onEdgesChange={onEdgesChange}
                onConnect={onConnect}
                onReconnect={onReconnect}
                edgesReconnectable={!readOnly}
                connectionMode={ConnectionMode.Loose}
                connectionRadius={30}
                connectionLineStyle={{ stroke: "var(--tl-accent, #c4b5fd)", strokeWidth: 2 }}
                onPaneClick={onPaneClick}
                onNodeClick={(e, n) => {
                  if (n.type !== "person") return;
                  const cid = (n.data.item as TreeNodeItem).cardId;
                  if ((e.metaKey || e.ctrlKey) && cid) panels.open(cid);
                }}
                onEdgeDoubleClick={(_e, edge) => {
                  if (!readOnly) setPickerEdgeId(edge.id);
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
                fitViewOptions={{ padding: 0.25, maxZoom: 1.1 }}
                minZoom={0.1}
                maxZoom={3}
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
                onNodeDragStop={onNodeDragStop}
                onlyRenderVisibleElements
                colorMode="dark"
                proOptions={{ hideAttribution: true }}
              >
                <Background variant={BackgroundVariant.Dots} gap={22} size={1.3} color="rgba(255,255,255,0.13)" />
                <InkLayer strokes={visibleStrokes} draft={ink.draft} />
                <RemoteCursors collab={collab} />
                {!embedded && (
                  <MiniMap<TreeRFNode>
                    pannable
                    zoomable
                    nodeColor={(n) => {
                      if (n.type !== "person") return "rgba(255,255,255,.2)";
                      const it = n.data.item as TreeNodeItem;
                      const d = it.cardId ? ws.docById.get(it.cardId) : undefined;
                      return d ? ws.docColor(d) : "#71717a";
                    }}
                    nodeBorderRadius={10}
                    maskColor="rgba(5,5,10,0.6)"
                    className="overflow-hidden rounded-xl border border-line @max-[760px]:hidden!"
                    style={{ width: 168, height: 110, bottom: 52, right: 4 }}
                  />
                )}
              </ReactFlow>
            </div>
          </ContextTrigger>
          <ContextContent className="w-56">
            {menu.kind === "pane" && (
              <>
                {!readOnly && (
                  <>
                    <ContextItem icon="user-round-plus" onSelect={() => addNodeAt(menu.at, { rename: true })}>
                      {t("views.tree.addNodeHere")}
                    </ContextItem>
                    <ContextItem icon="type" onSelect={() => addText(menu.at)}>
                      {t("views.tree.addTextHere")}
                    </ContextItem>
                    <ContextSeparator />
                    <ContextItem icon="wand-sparkles" shortcut="⇧A" onSelect={() => autoLayout()} disabled={!visibleNodes.length}>
                      {t("views.tree.autoArrange")}
                    </ContextItem>
                  </>
                )}
                <ContextItem icon="scan" shortcut="⇧1" onSelect={() => rf.fitView({ padding: 0.25, duration: 250 })}>
                  {t("views.canvas.zoomToFit")}
                </ContextItem>
                <ContextItem icon="square-dashed" shortcut="⌘A" onSelect={selectAll}>
                  {t("views.canvas.selectAll")}
                </ContextItem>
                {!readOnly && visibleStrokes.length > 0 && (
                  <>
                    <ContextSeparator />
                    <ContextItem icon="eraser" danger onSelect={() => strokesCol.transact(() => visibleStrokes.forEach((s) => strokesCol.remove(s.id)))}>
                      {t("views.tree.clearVariantDrawings")}
                    </ContextItem>
                  </>
                )}
              </>
            )}
            {menu.kind === "node" && menuNode && (
              <>
                {menuDoc && (
                  <>
                    <ContextItem icon="square-arrow-out-up-right" onSelect={() => panels.open(menuDoc.id)}>
                      {t("views.tree.openCard")}
                    </ContextItem>
                    <ContextItem icon="columns-2" shortcut="⌘click" onSelect={() => panels.open(menuDoc.id)}>
                      {t("views.canvas.openBeside")}
                    </ContextItem>
                    <ContextItem icon="panel-top-open" onSelect={() => tabs.openInNewTab(menuDoc.id)}>
                      {t("workspace.openInNewTab")}
                    </ContextItem>
                    {!readOnly && <ContextSeparator />}
                  </>
                )}
                {!readOnly && (
                  <>
                    {!menuNode.cardId && (
                      <ContextItem icon="pencil" shortcut="↵" onSelect={() => setTimeout(() => setRenameId(menuNode.id), 0)}>
                        {t("common.rename")}
                      </ContextItem>
                    )}
                    <ContextItem icon="link-2" onSelect={() => setTimeout(() => setLinkFor(menuNode.id), 0)}>
                      {menuNode.cardId ? t("views.tree.linkDifferentCard") : t("views.tree.linkCardMenu")}
                    </ContextItem>
                    {menuNode.cardId && (
                      <ContextItem icon="unlink" onSelect={() => nodesCol.update(menuNode.id, { cardId: null, name: menuDoc?.title ?? menuNode.name })}>
                        {t("views.tree.unlinkCard")}
                      </ContextItem>
                    )}
                    <ContextItem icon={menuNode.deceased ? "heart-pulse" : "skull"} onSelect={() => setDeceased(selPersons.length ? selPersons : [menuNode.id], !menuNode.deceased)}>
                      {menuNode.deceased ? t("views.tree.markAlive") : t("views.tree.markDeceased")}
                    </ContextItem>
                    <ContextSub>
                      <ContextSubTrigger icon="git-branch-plus">{t("views.tree.addConnectedNode")}</ContextSubTrigger>
                      <ContextSubContent>
                        {(["t", "r", "b", "l"] as Side[]).map((s) => (
                          <ContextItem key={s} icon={{ t: "arrow-up", r: "arrow-right", b: "arrow-down", l: "arrow-left" }[s]} onSelect={() => setTimeout(() => addConnected(menuNode.id, s), 0)}>
                            {t(SIDE_LABEL[s])}
                          </ContextItem>
                        ))}
                      </ContextSubContent>
                    </ContextSub>
                    <ContextSeparator />
                    <ContextItem icon="trash" danger shortcut="⌫" onSelect={() => removeItems(selIds.includes(menuNode.id) ? selIds : [menuNode.id])}>
                      {t("common.delete")}
                    </ContextItem>
                  </>
                )}
                {readOnly && !menuDoc && (
                  <ContextItem icon="scan" onSelect={() => rf.fitView({ padding: 0.25, duration: 250 })}>
                    {t("views.canvas.zoomToFit")}
                  </ContextItem>
                )}
              </>
            )}
            {menu.kind === "node" && menuText && (
              <>
                {!readOnly ? (
                  <>
                    <ContextItem icon="pencil" onSelect={() => setTimeout(() => setEditingId(menuText.id), 0)}>
                      {t("views.tree.editText")}
                    </ContextItem>
                    <ContextSub>
                      <ContextSubTrigger icon="palette">{t("views.canvas.colourMenu")}</ContextSubTrigger>
                      <ContextSubContent className="p-2">
                        <Swatches colors={INK_COLORS} value={menuText.color} onChange={(c) => textsCol.update(menuText.id, { color: c })} />
                      </ContextSubContent>
                    </ContextSub>
                    <ContextSeparator />
                    <ContextItem icon="trash" danger onSelect={() => removeItems([menuText.id])}>
                      {t("common.delete")}
                    </ContextItem>
                  </>
                ) : (
                  <ContextItem icon="scan" onSelect={() => rf.fitView({ padding: 0.25, duration: 250 })}>
                    {t("views.canvas.zoomToFit")}
                  </ContextItem>
                )}
              </>
            )}
            {menu.kind === "selection" && (
              <>
                {!readOnly && selPersons.length > 0 && (
                  <ContextItem icon={selDeceased ? "heart-pulse" : "skull"} onSelect={() => setDeceased(selPersons, !selDeceased)}>
                    {selDeceased ? t("views.tree.markAlive") : t("views.tree.markDeceased")}
                  </ContextItem>
                )}
                {!readOnly && (
                  <ContextItem icon="trash" danger shortcut="⌫" onSelect={deleteSelection}>
                    {t("views.tree.deleteItems", { count: selIds.length })}
                  </ContextItem>
                )}
                <ContextItem icon="scan" onSelect={() => rf.fitView({ padding: 0.25, duration: 250, nodes: selIds.map((id) => ({ id })) })}>
                  {t("views.tree.zoomToSelection")}
                </ContextItem>
              </>
            )}
            {menu.kind === "edge" && menuEdge && (
              <>
                {!readOnly ? (
                  <>
                    <ContextItem icon="tag" onSelect={() => setTimeout(() => setPickerEdgeId(menuEdge.id), 0)}>
                      {menuEdge.label ? t("views.tree.changeRelationship") : t("views.tree.setRelationship")}
                    </ContextItem>
                    <ContextSub>
                      <ContextSubTrigger icon="spline">{t("views.canvas.lineStyle")}</ContextSubTrigger>
                      <ContextSubContent>
                        {(["solid", "dashed", "dotted"] as LineStyle[]).map((s) => (
                          <ContextItem key={s} icon={(menuEdge.lineStyle ?? "solid") === s ? "check" : "dot"} onSelect={() => edgesCol.update(menuEdge.id, { lineStyle: s })}>
                            {t(LINE_STYLE_KEY[s])}
                          </ContextItem>
                        ))}
                      </ContextSubContent>
                    </ContextSub>
                    {temporal.active && (
                      <>
                        <ContextSub>
                          <ContextSubTrigger icon="history">{t("views.tree.epochSince")}</ContextSubTrigger>
                          <ContextSubContent className="max-h-80 overflow-y-auto scrollbar-thin">
                            <ContextItem icon={menuEdge.sinceEpochId && temporal.index.byId.has(menuEdge.sinceEpochId) ? "infinity" : "check"} onSelect={() => setEdgeEpochs(menuEdge.id, { sinceEpochId: null })}>
                              {t("views.tree.fromTheBeginning")}
                            </ContextItem>
                            <ContextSeparator />
                            {temporal.epochs.map((ep) => (
                              <ContextItem key={ep.id} icon={menuEdge.sinceEpochId === ep.id ? "check" : "dot"} onSelect={() => setEdgeEpochs(menuEdge.id, { sinceEpochId: ep.id })}>
                                <span className="flex min-w-0 items-center gap-2">
                                  <EpochDot color={ep.color} />
                                  <span className="truncate">{ep.name}</span>
                                </span>
                              </ContextItem>
                            ))}
                          </ContextSubContent>
                        </ContextSub>
                        <ContextSub>
                          <ContextSubTrigger icon="history">{t("views.tree.epochUntil")}</ContextSubTrigger>
                          <ContextSubContent className="max-h-80 overflow-y-auto scrollbar-thin">
                            <ContextItem icon={menuEdge.untilEpochId && temporal.index.byId.has(menuEdge.untilEpochId) ? "infinity" : "check"} onSelect={() => setEdgeEpochs(menuEdge.id, { untilEpochId: null })}>
                              {t("views.tree.neverEnds")}
                            </ContextItem>
                            <ContextSeparator />
                            {temporal.epochs.map((ep) => (
                              <ContextItem key={ep.id} icon={menuEdge.untilEpochId === ep.id ? "check" : "dot"} onSelect={() => setEdgeEpochs(menuEdge.id, { untilEpochId: ep.id })}>
                                <span className="flex min-w-0 items-center gap-2">
                                  <EpochDot color={ep.color} />
                                  <span className="truncate">{ep.name}</span>
                                </span>
                              </ContextItem>
                            ))}
                          </ContextSubContent>
                        </ContextSub>
                        {changeEpochsFor(menuEdge).length > 0 && (
                          <ContextSub>
                            <ContextSubTrigger icon="git-compare-arrows">{t("views.tree.changesIn")}</ContextSubTrigger>
                            <ContextSubContent className="max-h-80 overflow-y-auto scrollbar-thin">
                              {changeEpochsFor(menuEdge).map((ep) => (
                                <ContextItem key={ep.id} icon="dot" onSelect={() => setTimeout(() => changeRelationshipAt(menuEdge.id, ep.id), 0)}>
                                  <span className="flex min-w-0 items-center gap-2">
                                    <EpochDot color={ep.color} />
                                    <span className="truncate">{ep.name}</span>
                                  </span>
                                </ContextItem>
                              ))}
                            </ContextSubContent>
                          </ContextSub>
                        )}
                      </>
                    )}
                    <ContextItem icon="arrow-left-right" onSelect={() => reverseEdge(menuEdge.id)}>
                      {t("views.canvas.reverseDirection")}
                    </ContextItem>
                    {(menuEdge.sourceHandle || menuEdge.targetHandle) && (
                      <ContextItem icon="locate-fixed" onSelect={() => edgesCol.update(menuEdge.id, { sourceHandle: null, targetHandle: null })}>
                        {t("views.canvas.resetAttachment")}
                      </ContextItem>
                    )}
                    <ContextSeparator />
                    <ContextItem icon="trash" danger onSelect={() => removeItems([], [menuEdge.id])}>
                      {t("views.canvas.deleteConnection")}
                    </ContextItem>
                  </>
                ) : (
                  <ContextItem icon="scan" onSelect={() => rf.fitView({ padding: 0.25, duration: 250 })}>
                    {t("views.canvas.zoomToFit")}
                  </ContextItem>
                )}
              </>
            )}
          </ContextContent>
        </ContextMenu>

        <VariantTabs
          variants={variants.length ? variants : [{ id: firstVariant, name: t("views.tree.mainVariant"), sort: 0 }]}
          active={activeVariant}
          readOnly={readOnly}
          compact={embedded}
          onSelect={(id) => setStoredVariant(id)}
          onAdd={addVariant}
          onRename={(id, name) => variantsCol.update(id, { name })}
          onDuplicate={duplicateVariant}
          onDelete={(id) => setConfirmDeleteVariant(id)}
        />

        {empty && !embedded && (
          <div className="pointer-events-none absolute inset-0 grid place-items-center">
            <div className="max-w-xs text-center text-sm text-muted">
              <Icon name="network" size={26} className="mx-auto mb-2 opacity-60" />
              <p className="font-heading text-fg/80">{t("views.tree.emptyTitle")}</p>
              <p className="mt-1 text-xs leading-relaxed">{readOnly ? t("views.tree.emptyVariant") : t("views.tree.emptyHint")}</p>
            </div>
          </div>
        )}

        {!embedded && (
          <div data-board-ui className="absolute bottom-3 left-1/2 z-20 flex -translate-x-1/2 flex-col items-center gap-2">
            {timeRange && temporal.active && !empty && (
              // narrow boards: clear the zoom controls, which move up beside the toolbar
              <div className="w-[min(640px,calc(100cqw-1rem))] @max-[760px]:mb-13">
                <TimeSlider
                  index={temporal.index}
                  granularity={temporal.granularity}
                  bounds={timeRange}
                  value={timePos}
                  speed={timeSpeed}
                  onSpeedChange={setTimeSpeed}
                  onScrub={setLivePos}
                  onCommit={commitTime}
                  onBusyChange={setScrubbing}
                />
              </div>
            )}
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
            <div className="panel flex items-center gap-0.5 rounded-2xl p-1 shadow-xl">
              <ToolButton icon="mouse-pointer-2" label={t("views.canvas.select")} shortcut="V" active={tool === "select"} onClick={() => setTool("select")} />
              <ToolButton icon="hand" label={t("views.canvas.hand")} shortcut="H" active={tool === "hand"} onClick={() => setTool("hand")} />
              {!readOnly && (
                <>
                  <ToolDivider />
                  <Tooltip content={t("views.tree.addNodeTooltip")}>
                    <button
                      onClick={() => addNodeAt(center(), { rename: true })}
                      className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium whitespace-nowrap text-fg/85 hover:bg-white/10 hover:text-fg"
                    >
                      <Icon name="user-round-plus" size={15} />
                      {t("views.tree.addNode")}
                    </button>
                  </Tooltip>
                  <ToolButton icon="type" label={t("views.canvas.text")} shortcut="T" active={tool === "text"} onClick={() => setTool("text")} />
                  <ToolButton icon="pen-line" label={t("views.canvas.pen")} shortcut="P" active={tool === "pen"} onClick={() => setTool("pen")} />
                  <ToolButton icon="eraser" label={t("views.canvas.eraser")} shortcut="E" active={tool === "eraser"} onClick={() => setTool("eraser")} />
                  <ToolDivider />
                  <div className="flex items-center rounded-lg hover:bg-white/10">
                    <Tooltip content={t("views.tree.autoArrangeTooltip")}>
                      <button
                        type="button"
                        onClick={() => autoLayout()}
                        disabled={!visibleNodes.length}
                        className="flex h-8 items-center gap-1.5 rounded-l-lg px-2.5 text-xs font-medium whitespace-nowrap text-fg/85 transition hover:bg-white/10 hover:text-fg disabled:pointer-events-none disabled:opacity-35"
                      >
                        <Icon name="wand-sparkles" size={14} className="text-amber-400" />
                        <span>{t("views.tree.autoArrange")}</span>
                      </button>
                    </Tooltip>
                    <DropdownMenu>
                      <DropdownTrigger asChild>
                        <button
                          type="button"
                          disabled={!visibleNodes.length}
                          className="grid h-8 w-6 place-items-center rounded-r-lg text-fg/60 transition hover:bg-white/10 hover:text-fg disabled:pointer-events-none disabled:opacity-35"
                          aria-label={t("views.tree.autoArrangeOptions")}
                        >
                          <Icon name="chevron-down" size={12} />
                        </button>
                      </DropdownTrigger>
                      <DropdownContent side="top" align="center" className="w-64">
                        <DropdownLabel>{t("views.tree.autoArrange")}</DropdownLabel>
                        {(
                          [
                            ["auto", "views.tree.layoutAuto", "wand-sparkles"],
                            ["layered", "views.tree.layoutLayered", "network"],
                            ["radial", "views.tree.layoutRadial", "orbit"],
                            ["organic", "views.tree.layoutOrganic", "waypoints"],
                          ] as const
                        ).map(([m, key, icon]) => (
                          <DropdownItem key={m} icon={icon} shortcut={layoutMode === m ? "✓" : undefined} onSelect={() => autoLayout({ mode: m })}>
                            {t(key)}
                          </DropdownItem>
                        ))}
                        <DropdownSeparator />
                        <DropdownLabel>{t("views.tree.layoutDirection")}</DropdownLabel>
                        <DropdownItem
                          icon="arrow-down"
                          shortcut={layoutDirection === "TB" ? "✓" : undefined}
                          onSelect={() => autoLayout({ direction: "TB" })}
                        >
                          {t("views.tree.layoutTB")}
                        </DropdownItem>
                        <DropdownItem
                          icon="arrow-right"
                          shortcut={layoutDirection === "LR" ? "✓" : undefined}
                          onSelect={() => autoLayout({ direction: "LR" })}
                        >
                          {t("views.tree.layoutLR")}
                        </DropdownItem>
                        <DropdownSeparator />
                        <div className="flex items-center justify-between pr-1">
                          <DropdownLabel>{t("views.tree.spacing")}</DropdownLabel>
                          {(layoutSpacing.x !== 1 || layoutSpacing.y !== 1) && (
                            <button
                              type="button"
                              onClick={() => applySpacing(DEFAULT_SPACING)}
                              className="rounded px-1.5 py-0.5 text-[11px] text-muted transition hover:bg-white/10 hover:text-fg"
                            >
                              {t("views.tree.spacingReset")}
                            </button>
                          )}
                        </div>
                        <SpacingSlider label={t("views.tree.spacingHorizontal")} value={layoutSpacing.x} onCommit={(x) => applySpacing({ ...layoutSpacing, x })} />
                        <SpacingSlider label={t("views.tree.spacingVertical")} value={layoutSpacing.y} onCommit={(y) => applySpacing({ ...layoutSpacing, y })} />
                      </DropdownContent>
                    </DropdownMenu>
                  </div>
                  <DropdownMenu>
                    <DropdownTrigger asChild>
                      <ToolButton icon="spline" label={t("views.tree.lineShape")} />
                    </DropdownTrigger>
                    <DropdownContent side="top" align="center" className="w-44">
                      <DropdownLabel>{t("views.tree.lineShape")}</DropdownLabel>
                      {(
                        [
                          ["curved", "views.tree.curved", "spline"],
                          ["step", "views.tree.rightAngles", "corner-down-right"],
                          ["straight", "views.tree.straight", "minus"],
                        ] as const
                      ).map(([v, l, ic]) => (
                        <DropdownItem key={v} icon={ic} shortcut={edgeShape === v ? "✓" : undefined} onSelect={() => setEdgeShape(v)}>
                          {t(l)}
                        </DropdownItem>
                      ))}
                    </DropdownContent>
                  </DropdownMenu>
                  <ToolDivider />
                  <ToolButton icon="undo-2" label={t("common.undo")} shortcut="⌘Z" disabled={!history.canUndo} onClick={history.undo} />
                  <ToolButton icon="redo-2" label={t("common.redo")} shortcut="⇧⌘Z" disabled={!history.canRedo} onClick={history.redo} />
                </>
              )}
            </div>
          </div>
        )}

        <ZoomControls className={cn("absolute right-2 bottom-3 z-20", !embedded && "@max-[760px]:bottom-16", embedded && "bottom-2 origin-bottom-right scale-90")} />

        <Dialog open={!!linkFor} onOpenChange={(o) => !o && setLinkFor(null)}>
          <DialogContent title={t("views.tree.linkCardTitle")} description={linkNode ? t("views.tree.linkCardDescription") : undefined} className="w-[min(92vw,360px)]">
            <DocSearchList
              className="w-full"
              exclude={linkNode?.cardId ? [linkNode.cardId] : undefined}
              onPick={(d) => {
                if (linkFor) nodesCol.update(linkFor, { cardId: d.id, name: d.title });
                setLinkFor(null);
              }}
              onCreate={async (title) => {
                const target = linkFor;
                setLinkFor(null);
                const id = await ws.createDoc("card", { title, open: false });
                if (target) nodesCol.update(target, { cardId: id, name: title });
              }}
            />
          </DialogContent>
        </Dialog>

        <Dialog open={!!confirmDeleteVariant} onOpenChange={(o) => !o && setConfirmDeleteVariant(null)}>
          <DialogContent
            title={t("views.tree.deleteVariantTitle", { name: variants.find((v) => v.id === confirmDeleteVariant)?.name ?? t("views.tree.variantFallback") })}
            description={t("views.tree.deleteVariantDescription")}
          >
            <div className="flex justify-end gap-2">
              <Button onClick={() => setConfirmDeleteVariant(null)}>{t("common.cancel")}</Button>
              <Button
                variant="danger"
                onClick={() => {
                  if (confirmDeleteVariant) deleteVariant(confirmDeleteVariant);
                  setConfirmDeleteVariant(null);
                }}
              >
                {t("views.tree.deleteVariant")}
              </Button>
            </div>
          </DialogContent>
        </Dialog>
      </div>
    </TreeCtx.Provider>
  );
}

