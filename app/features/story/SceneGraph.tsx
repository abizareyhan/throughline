// The scene map: React Flow graph of scenes (nodes) and choices (edges), with chapter lanes.
import {
  Background,
  BackgroundVariant,
  Controls,
  Handle,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
  type Edge,
  type EdgeChange,
  type FinalConnectionState,
  type Node,
  type NodeChange,
  type NodeProps,
} from "@xyflow/react";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { layeredLayout } from "~/lib/graph-layout";
import { CHOICE_KIND_META } from "./editor";
import { startSceneOf } from "./engine";
import { ENDING_META, plainText, sceneText } from "./model";
import type { StoryChoice, StoryGraph } from "./types";
import { useFlowUI } from "./ui";
import { useFlowText } from "./useFlowText";

type SceneRF = Node<{ sceneId: string }, "scene">;
type LaneRF = Node<{ title: string; color: string; w: number; h: number; n: number }, "lane">;
type RF = SceneRF | LaneRF;

const NODE_W = 250;
const NEW_HANDLE = "__new";

export function SceneGraph() {
  return (
    <ReactFlowProvider>
      <GraphInner />
    </ReactFlowProvider>
  );
}

/**
 * Layered layout (dagre) per chapter lane: inside each chapter scenes flow left-to-right from its entry
 * scene with few crossings (choices kept together, loops as back edges); chapters are then placed side by
 * side in chapter order, so every lane stays contiguous and the story reads left to right.
 */
export function autoLayout(graph: StoryGraph, chapterIds: string[], sizeOf?: (id: string) => { width: number; height: number } | null) {
  const known = new Set(chapterIds);
  const choices = Object.values(graph.choices).sort((a, b) => a.sceneId.localeCompare(b.sceneId) || (a.sort ?? 0) - (b.sort ?? 0));
  const nodes = Object.values(graph.scenes)
    .sort((a, b) => a.x - b.x || a.y - b.y)
    .map((s) => {
      const m = sizeOf?.(s.id);
      const n = choices.filter((c) => c.sceneId === s.id).length;
      return { id: s.id, width: m?.width ?? NODE_W, height: m?.height ?? 100 + n * 22, lane: s.chapterId && known.has(s.chapterId) ? s.chapterId : null };
    });
  const edges = choices.flatMap((c) =>
    [c.target, c.kind === "check" ? c.check?.failTarget : null].filter((t): t is string => !!t && !!graph.scenes[t]).map((t) => ({ source: c.sceneId, target: t })),
  );
  const start = startSceneOf(graph);
  const pos: Record<string, { x: number; y: number }> = {};
  let offsetX = 0;
  for (const lane of [...chapterIds, null]) {
    const ns = nodes.filter((n) => n.lane === lane);
    if (!ns.length) continue;
    const ids = new Set(ns.map((n) => n.id));
    const inner = edges.filter((e) => ids.has(e.source) && ids.has(e.target));
    // The lane's entry: the story start, else the first scene reached from outside the lane.
    const entry = (start && ids.has(start) ? start : edges.find((e) => ids.has(e.target) && !ids.has(e.source))?.target) ?? ns[0].id;
    const { positions } = layeredLayout(
      ns.map(({ lane: _l, ...n }) => n),
      inner,
      { direction: "LR", startId: entry, nodeSep: 44, rankSep: 110 },
    );
    const minX = Math.min(...ns.map((n) => positions[n.id].x));
    const maxX = Math.max(...ns.map((n) => positions[n.id].x + n.width));
    const minY = Math.min(...ns.map((n) => positions[n.id].y));
    const maxY = Math.max(...ns.map((n) => positions[n.id].y + n.height));
    for (const n of ns) pos[n.id] = { x: Math.round(positions[n.id].x - minX + offsetX), y: Math.round(positions[n.id].y - minY - (maxY - minY) / 2) };
    offsetX += maxX - minX + 150;
  }
  return pos;
}

function GraphInner() {
  const ui = useFlowUI();
  const t = useT();
  const et = useFlowText();
  const { flow } = ui;
  const rf = useReactFlow();
  const chapterTitle = (ch: (typeof ui.story.chapters)[number]) => (et.translating && ch.i18n?.[et.lang]?.title) || ch.title;
  const wrapper = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Record<string, { x: number; y: number }>>({});
  const [lanes, setLanes] = useState(true);
  const ro = flow.readOnly;
  const chapterIndex = useMemo(() => new Map(ui.story.chapters.map((c, i) => [c.id, i])), [ui.story.chapters]);

  const sceneNodes: SceneRF[] = flow.scenes.items.map((s) => ({
    id: s.id,
    type: "scene",
    position: drag[s.id] ?? { x: s.x, y: s.y },
    data: { sceneId: s.id },
    selected: ui.selected === s.id,
    deletable: !ro,
  }));

  // Chapter lanes: a soft region behind each chapter's scenes.
  const laneNodes: LaneRF[] = !lanes
    ? []
    : ui.story.chapters.flatMap((ch, i) => {
        const ns = sceneNodes.filter((n) => flow.scenes.byId[n.id]?.chapterId === ch.id);
        if (!ns.length) return [];
        const minX = Math.min(...ns.map((n) => n.position.x)) - 30;
        const minY = Math.min(...ns.map((n) => n.position.y)) - 48;
        const maxX = Math.max(...ns.map((n) => n.position.x)) + NODE_W + 30;
        const maxY = Math.max(...ns.map((n) => n.position.y)) + 170;
        return [
          {
            id: `lane:${ch.id}`,
            type: "lane",
            position: { x: minX, y: minY },
            data: { title: chapterTitle(ch), color: ui.chapterColor(ch.id), w: maxX - minX, h: maxY - minY, n: i + 1 },
            selectable: false,
            draggable: false,
            focusable: false,
            deletable: false,
            zIndex: -1,
            style: { pointerEvents: "none" },
          } satisfies LaneRF,
        ];
      });

  const edgeStyle = (c: StoryChoice, fail = false) => {
    const conditional = !!c.conditions?.items?.length;
    const stroke = fail ? "#f87171" : c.kind === "check" ? "#34d399" : c.kind === "auto" ? "#94a3b8" : c.kind === "input" ? "#22d3ee" : "color-mix(in oklab, var(--tl-accent) 75%, transparent)";
    return { stroke, strokeWidth: 1.7, strokeDasharray: conditional || c.kind === "auto" ? "6 4" : undefined };
  };
  const edges: Edge[] = flow.choices.items.flatMap((c) => {
    const out: Edge[] = [];
    if (!flow.scenes.byId[c.sceneId]) return out;
    const faded = ui.chapterFilter && flow.scenes.byId[c.sceneId]?.chapterId !== ui.chapterFilter;
    if (c.target && flow.scenes.byId[c.target]) out.push({ id: `c:${c.id}`, source: c.sceneId, sourceHandle: c.id, target: c.target, deletable: !ro, style: { ...edgeStyle(c), opacity: faded ? 0.2 : 1 } });
    if (c.kind === "check" && c.check?.failTarget && flow.scenes.byId[c.check.failTarget])
      out.push({ id: `f:${c.id}`, source: c.sceneId, sourceHandle: `${c.id}:fail`, target: c.check.failTarget, deletable: !ro, style: { ...edgeStyle(c, true), opacity: faded ? 0.2 : 1 } });
    return out;
  });

  const onNodesChange = (changes: NodeChange<RF>[]) => {
    for (const c of changes) {
      if (c.type === "add" || c.type === "replace" || c.id.startsWith("lane:")) continue;
      if (c.type === "position" && c.position) {
        const p = c.position;
        setDrag((prev) => ({ ...prev, [c.id]: p }));
      } else if (c.type === "select" && c.selected) ui.select(c.id);
      else if (c.type === "remove" && !ro) {
        flow.removeScene(c.id);
        if (ui.selected === c.id) ui.select(null);
      }
    }
  };

  const onEdgesChange = (changes: EdgeChange[]) => {
    if (ro) return;
    for (const c of changes) {
      if (c.type !== "remove") continue;
      const [kind, choiceId] = c.id.split(/:(.+)/);
      const ch = flow.choices.byId[choiceId];
      if (!ch) continue;
      if (kind === "f" && ch.check) flow.choices.update(choiceId, { check: { ...ch.check, failTarget: null } });
      else flow.choices.update(choiceId, { target: null });
    }
  };

  const link = (source: string, handle: string | null | undefined, target: string) => {
    if (!handle || handle === NEW_HANDLE) {
      const id = flow.addChoice(source, { label: "", target });
      ui.select(source, { choiceId: id, tab: "scene" });
    } else if (handle.endsWith(":fail")) {
      const ch = flow.choices.byId[handle.slice(0, -5)];
      if (ch?.check) flow.choices.update(ch.id, { check: { ...ch.check, failTarget: target } });
    } else flow.choices.update(handle, { target });
  };

  const onConnectEnd = (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
    if (ro || state.isValid || !state.fromNode || state.fromHandle?.type !== "source") return;
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    const pos = rf.screenToFlowPosition({ x: point.clientX, y: point.clientY });
    const from = flow.scenes.byId[state.fromNode.id];
    const id = flow.addScene({ x: pos.x, y: pos.y - 40, chapterId: from?.chapterId ?? null, title: t("story.scene.new") });
    link(state.fromNode.id, state.fromHandle.id, id);
    ui.select(id);
  };

  const addAt = (clientX?: number, clientY?: number) => {
    const r = wrapper.current?.getBoundingClientRect();
    const p = rf.screenToFlowPosition({ x: clientX ?? (r ? r.left + r.width / 2 : 0), y: clientY ?? (r ? r.top + r.height / 2 : 0) });
    const id = flow.addScene({
      x: p.x - NODE_W / 2,
      y: p.y - 40,
      chapterId: ui.chapterFilter ?? (ui.selected ? flow.scenes.byId[ui.selected]?.chapterId : null) ?? ui.story.chapters[0]?.id ?? null,
      title: t("story.scene.new"),
    });
    ui.select(id);
  };

  const layout = () => {
    const pos = autoLayout(
      flow.graph,
      ui.story.chapters.map((c) => c.id),
      (id) => {
        const m = rf.getNode(id)?.measured;
        return m?.width && m.height ? { width: m.width, height: m.height } : null;
      },
    );
    flow.transact(() => Object.entries(pos).forEach(([id, p]) => flow.scenes.update(id, p)));
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 400 }), 60);
  };

  // Centre the selected scene when it was picked outside the map (list, issues…).
  const lastSel = useRef<string | null>(null);
  useEffect(() => {
    if (!ui.selected || ui.selected === lastSel.current) return;
    lastSel.current = ui.selected;
    const s = flow.scenes.byId[ui.selected];
    if (!s) return;
    const vp = rf.getViewport();
    const r = wrapper.current?.getBoundingClientRect();
    if (!r) return;
    const sx = s.x * vp.zoom + vp.x;
    const sy = s.y * vp.zoom + vp.y;
    if (sx < 0 || sy < 0 || sx > r.width - 100 || sy > r.height - 80) rf.setCenter(s.x + NODE_W / 2, s.y + 60, { zoom: Math.max(vp.zoom, 0.7), duration: 350 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ui.selected]);

  return (
    <div
      ref={wrapper}
      className="sf-graph relative h-full w-full"
      onDoubleClick={(e) => {
        if (ro || !(e.target as HTMLElement).classList.contains("react-flow__pane")) return;
        addAt(e.clientX, e.clientY);
      }}
    >
      <ReactFlow<RF, Edge>
        nodes={[...laneNodes, ...sceneNodes]}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={(_, __, dragged) => {
          flow.transact(() => dragged.forEach((n) => !n.id.startsWith("lane:") && flow.scenes.update(n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) })));
          setDrag({});
        }}
        onConnect={(c) => c.target && link(c.source, c.sourceHandle, c.target)}
        onConnectEnd={onConnectEnd}
        onPaneClick={() => ui.select(null)}
        nodesDraggable={!ro}
        nodesConnectable={!ro}
        deleteKeyCode={ro ? null : ["Delete", "Backspace"]}
        zoomOnDoubleClick={false}
        fitView
        fitViewOptions={{ padding: 0.2, maxZoom: 1 }}
        minZoom={0.1}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="rgba(255,255,255,0.1)" />
        <Controls showInteractive={false} position="bottom-right" />
        <MiniMap
          pannable
          zoomable
          position="bottom-left"
          nodeColor={(n) => (n.type === "lane" ? "transparent" : ui.chapterColor(flow.scenes.byId[n.id]?.chapterId ?? null))}
          maskColor="rgba(0,0,0,.5)"
          style={{ width: 160, height: 104 }}
        />
      </ReactFlow>
      <div className="absolute top-3 left-3 z-10 flex flex-wrap items-center gap-1.5">
        {!ro && (
          <button type="button" onClick={() => addAt()} className="panel flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium hover:bg-white/10">
            <Icon name="plus" size={14} /> {t("story.graph.addScene")}
          </button>
        )}
        {!ro && (
          <Tooltip content={t("story.graph.layoutHint")}>
            <button type="button" onClick={layout} className="panel flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs hover:bg-white/10">
              <Icon name="layout-dashboard" size={14} /> {t("story.graph.layout")}
            </button>
          </Tooltip>
        )}
        <button type="button" onClick={() => setLanes((v) => !v)} className={cn("panel flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs hover:bg-white/10", lanes && "text-accent")}>
          <Icon name="rows-3" size={14} /> {t("story.graph.lanes")}
        </button>
        <Select value={ui.chapterFilter ?? ""} onChange={(e) => ui.setChapterFilter(e.target.value || null)} className="panel h-8 w-auto rounded-lg px-2 text-xs text-fg outline-none" aria-label={t("story.graph.focusChapter")}>
          <option value="">{t("story.graph.allChapters")}</option>
          {ui.story.chapters.map((c) => (
            <option key={c.id} value={c.id}>
              {chapterTitle(c)}
            </option>
          ))}
        </Select>
      </div>
      <div className="pointer-events-none absolute top-3 right-3 z-10 hidden max-w-[260px] rounded-lg bg-black/40 px-2.5 py-1.5 text-[11px] leading-snug text-muted backdrop-blur lg:block light:bg-white/75">
        {t("story.graph.help")}
      </div>
      {!flow.scenes.items.length && <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted">{ro ? t("story.graph.empty") : t("story.graph.emptyEdit")}</div>}
    </div>
  );
}

const SceneNode = memo(function SceneNode({ id }: NodeProps<SceneRF>) {
  const ui = useFlowUI();
  const t = useT();
  const et = useFlowText();
  const s = ui.flow.scenes.byId[id];
  if (!s) return null;
  const choices = ui.flow.choicesOf(id);
  const isStart = (ui.flow.settings.startSceneId ?? startSceneOf(ui.flow.graph)) === id;
  const color = ui.chapterColor(s.chapterId);
  // Labels in the content language; the excerpt comes from the translation when there is one.
  const base = plainText(ui.flow.graph.texts[id]).trim();
  const translated = et.translating && ui.flow.collab ? plainText(sceneText(ui.flow.collab.ydoc, id, et.lang)).trim() : "";
  const textMissing = et.translating && !!base && !translated;
  const excerpt = (translated || base).slice(0, 120);
  const issues = ui.issues.filter((i) => i.sceneId === id && i.level !== "info");
  const level = issues.some((i) => i.level === "error") ? "error" : issues.length ? "warning" : null;
  const dim = !!ui.chapterFilter && s.chapterId !== ui.chapterFilter;
  const here = ui.others.filter((o) => o.scene === id);
  const ending = s.ending ? ENDING_META[s.ending.kind] : null;
  const playing = ui.playScene === id && ui.view === "play";
  return (
    <div
      className={cn("w-[250px] rounded-xl border bg-[#1b1824]/95 text-fg shadow-xl backdrop-blur transition-opacity", dim && "opacity-25", playing && "ring-2 ring-emerald-400")}
      style={{ borderColor: `${color}70` }}
      onDoubleClick={(e) => {
        e.stopPropagation();
        ui.select(id, { view: "write" });
      }}
    >
      <Handle type="target" position={Position.Left} style={{ top: 26 }} />
      <div className="h-1 rounded-t-xl" style={{ background: color }} />
      <div className="px-3 pt-2 pb-2">
        <div className="flex h-4 items-center gap-1.5 text-[10px] text-muted">
          {isStart && (
            <span className="flex items-center gap-0.5 text-emerald-300">
              <Icon name="flag" size={10} /> {t("story.graph.start")}
            </span>
          )}
          {ending && (
            <span className="flex items-center gap-0.5" style={{ color: ending.color }}>
              <Icon name={ending.icon} size={10} /> {t.dyn(`play.ending.${s.ending!.kind}`, undefined, ending.label)}
            </span>
          )}
          {(s.onEnter?.length ?? 0) > 0 && (
            <span className="flex items-center gap-0.5">
              <Icon name="zap" size={10} /> {s.onEnter!.length}
            </span>
          )}
          {!!s.timer?.seconds && <Icon name="timer" size={10} />}
          {textMissing && (
            <span className="flex items-center text-amber-300">
              <Icon name="languages" size={10} />
            </span>
          )}
          <span className="flex-1" />
          {here.slice(0, 3).map((o) => (
            <span key={o.clientId} className="grid h-4 w-4 place-items-center rounded-full text-[8px] font-bold text-neutral-900" style={{ background: o.user?.color }}>
              {o.user?.name.slice(0, 1).toUpperCase()}
            </span>
          ))}
          {level && <span aria-label={issues[0].message} className={cn("h-2 w-2 rounded-full", level === "error" ? "bg-rose-400" : "bg-amber-400")} />}
        </div>
        <div className={cn("truncate text-[13px] font-medium", et.missing(s, "title") && "italic opacity-70")}>{et.text(s, "title") || t("story.scene.untitled")}</div>
        <p className={cn("mt-0.5 line-clamp-2 text-[11px] leading-snug", excerpt ? "text-muted" : "text-muted/50 italic", textMissing && "opacity-60")}>{excerpt || t("story.graph.noText")}</p>
      </div>
      {choices.length > 0 && (
        <ul className="border-t border-line/60 py-1">
          {choices.map((c) => {
            const m = CHOICE_KIND_META[c.kind];
            return (
              <li key={c.id}>
                <div className="relative flex items-center gap-1.5 px-3 py-[3px] text-[11px]">
                  <Icon name={m.icon} size={11} className={cn("shrink-0", m.color)} />
                  {c.conditions?.items?.length ? <Icon name="lock" size={9} className="shrink-0 text-muted" /> : null}
                  <span className={cn("min-w-0 flex-1 truncate", !c.label && "text-muted italic", et.missing(c, "label") && "opacity-70")}>
                    {et.text(c, "label") || (c.kind === "auto" ? t("story.kind.auto") : t("story.choice.untitled"))}
                  </span>
                  {c.kind === "check" && <span className="text-[9px] text-emerald-300">{t("story.graph.success")}</span>}
                  {!c.target && <Icon name="circle-dashed" size={10} className="text-rose-300" />}
                  <Handle type="source" id={c.id} position={Position.Right} style={{ right: -5 }} />
                </div>
                {c.kind === "check" && (
                  <div className="relative flex items-center gap-1.5 py-[2px] pr-3 pl-7 text-[10px] text-rose-300/90">
                    <span className="flex-1">{t("story.graph.onFailure")}</span>
                    {!c.check?.failTarget && <Icon name="circle-dashed" size={10} />}
                    <Handle type="source" id={`${c.id}:fail`} position={Position.Right} style={{ right: -5, background: "#7f1d1d" }} />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!ui.flow.readOnly && (
        <div className="relative border-t border-line/40 px-3 py-1 text-center text-[10px] text-muted/70">
          {t("story.graph.dragDot")}
          <Handle type="source" id={NEW_HANDLE} position={Position.Bottom} style={{ bottom: -5 }} />
        </div>
      )}
    </div>
  );
});

function LaneNode({ data }: NodeProps<LaneRF>) {
  const t = useT();
  return (
    <div className="sf-lane rounded-3xl" style={{ width: data.w, height: data.h, border: `1px dashed ${data.color}55`, background: `${data.color}0d` }}>
      <div className="px-4 pt-2 text-[11px] font-medium tracking-wide uppercase" style={{ color: `${data.color}cc` }}>
        {t("story.graph.lane", { n: data.n, title: data.title })}
      </div>
    </div>
  );
}

const nodeTypes = { scene: SceneNode, lane: memo(LaneNode) };

/** Scene label for lists: plain text excerpt. */
export const sceneExcerpt = (g: StoryGraph, id: string) => plainText(g.texts[id]).trim();
