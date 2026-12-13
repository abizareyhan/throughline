// Dialogue — branching conversations: Graph mode (React Flow), Script mode (fast linear writing,
// used by the Conversation tool) and Walk mode (play the scene with number keys).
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
import { createContext, memo, useCallback, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { useYCollection, useYMapValue, useYUndo } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { SourceHint, useElementText } from "~/features/card/translation";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { localizeStructured } from "~/i18n/content";
import { edgeKey, findBackEdges, layeredLayout } from "~/lib/graph-layout";
import { newId } from "~/lib/ids";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";
import type { DocEditorProps } from "~/workspace/editor-types";
import { looksOf } from "~/lib/looks";
import type { CardAppearance } from "~/lib/types";
import { CardPicker, SpeakerAvatar } from "./cards";
import { slugFromBuiltinId } from "./catalog";
import { WalkPlayer, playLine, type DialogueChoice, type DialogueNode, type SpeakerInfo } from "./dialogue/shared";
import { Segmented } from "./ui";

type LineRF = Node<{ nodeId: string }, "line">;
const NEW_HANDLE = "__new";
const MAX_CHOICES = 9;

interface DialogueApi {
  byId: Record<string, DialogueNode>;
  items: DialogueNode[];
  startId: string;
  readOnly: boolean;
  speakersListId: string;
  resolveSpeaker: (n: DialogueNode) => SpeakerInfo;
  /** `byId` with text in the current content language (Walk mode). */
  localById: Record<string, DialogueNode>;
  addNode: (pos: { x: number; y: number }, patch?: Partial<DialogueNode>) => string;
  update: (id: string, patch: Partial<DialogueNode>) => void;
  removeNode: (id: string) => void;
  addChoice: (id: string, targetId?: string | null) => void;
  updateChoice: (nodeId: string, choiceId: string, patch: Partial<DialogueChoice>) => void;
  removeChoice: (nodeId: string, choiceId: string) => void;
  setStart: (id: string) => void;
  duplicate: (id: string) => void;
  walkFrom: (id: string) => void;
  transact: (fn: () => void) => void;
}

const Ctx = createContext<DialogueApi | null>(null);
const useDialogue = () => useContext(Ctx)!;

export default function DialogueEditor({ doc, collab, embedded, readOnly = false }: DocEditorProps) {
  const ws = useWorkspace();
  const nodes = useYCollection<DialogueNode>(collab, "nodes");
  const [startIdRaw, setStartId] = useYMapValue<string>(collab.data, "startId", "start");
  const isConversation = slugFromBuiltinId(doc.toolId) === "conversation";
  const [mode, setMode] = useLocalState<"graph" | "script">(`lf:dialogue-mode:${doc.id}`, isConversation ? "script" : "graph");
  const [walk, setWalk] = useState<string | null>(null);
  const undo = useYUndo(collab, ["nodes"]);
  const speakersListId = useId();

  const byId = nodes.byId;
  const startId = byId[startIdRaw] ? startIdRaw : (nodes.items[0]?.id ?? startIdRaw);

  const et = useElementText();
  const docTitle = useDocTitle();
  const resolveSpeaker = useCallback(
    (n: DialogueNode): SpeakerInfo => {
      const c = n.speakerCardId ? ws.docById.get(n.speakerCardId) : undefined;
      const app = n.speakerAppearanceId && c ? looksOf(c).find((a) => a.id === n.speakerAppearanceId) : null;
      return { name: c ? docTitle(c) : n.speaker, coverUrl: app?.url ?? c?.coverUrl ?? null };
    },
    [ws.docById, docTitle],
  );
  /** Nodes with their text in the current content language (Walk mode). */
  const localById = useMemo(() => (et.translating ? localizeStructured(byId, et.lang) : byId), [byId, et.translating, et.lang]);

  const api = useMemo<DialogueApi>(() => {
    const blank = (pos: { x: number; y: number }): DialogueNode => ({ id: newId(), x: Math.round(pos.x), y: Math.round(pos.y), speaker: "", speakerCardId: null, line: "", choices: [] });
    return {
      byId,
      items: nodes.items,
      startId,
      readOnly,
      speakersListId,
      resolveSpeaker,
      localById,
      transact: nodes.transact,
      addNode: (pos, patch) => {
        const n = { ...blank(pos), ...patch };
        nodes.set(n);
        if (!nodes.items.length) setStartId(n.id);
        return n.id;
      },
      update: (id, patch) => nodes.update(id, patch),
      removeNode: (id) =>
        nodes.transact(() => {
          nodes.remove(id);
          for (const n of nodes.items) {
            if (n.id !== id && n.choices.some((c) => c.targetId === id)) nodes.update(n.id, { choices: n.choices.map((c) => (c.targetId === id ? { ...c, targetId: null } : c)) });
          }
          if (startId === id) {
            const next = nodes.items.find((n) => n.id !== id);
            if (next) setStartId(next.id);
          }
        }),
      addChoice: (id, targetId = null) =>
        nodes.update(id, (prev) => ({ choices: prev.choices.length >= MAX_CHOICES ? prev.choices : [...prev.choices, { id: newId(), text: "", targetId }] })),
      updateChoice: (nodeId, choiceId, patch) =>
        nodes.update(nodeId, (prev) => ({ choices: prev.choices.map((c) => (c.id === choiceId ? { ...c, ...patch } : c)) })),
      removeChoice: (nodeId, choiceId) => nodes.update(nodeId, (prev) => ({ choices: prev.choices.filter((c) => c.id !== choiceId) })),
      setStart: (id) => setStartId(id),
      duplicate: (id) => {
        const src = byId[id];
        if (!src) return;
        nodes.set({ ...src, id: newId(), x: src.x + 40, y: src.y + 40, choices: src.choices.map((c) => ({ ...c, id: newId() })) });
      },
      walkFrom: (id) => setWalk(id),
    };
  }, [byId, nodes, startId, readOnly, speakersListId, resolveSpeaker, localById, setStartId]);

  const speakerNames = useMemo(() => [...new Set(nodes.items.filter((n) => !n.speakerCardId && n.speaker.trim()).map((n) => n.speaker.trim()))], [nodes.items]);

  if (embedded) return <EmbeddedDialogue api={api} />;

  return (
    <Ctx.Provider value={api}>
      <datalist id={speakersListId}>
        {speakerNames.map((s) => (
          <option key={s} value={s} />
        ))}
      </datalist>
      <div className="relative flex h-full flex-col">
        <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line/60 px-2">
          <Segmented
            value={mode}
            onChange={setMode}
            options={[
              { value: "graph", label: "Graph", icon: "workflow" },
              { value: "script", label: "Script", icon: "align-left" },
            ]}
            className="scale-90"
          />
          <button
            onClick={() => setWalk(startId)}
            disabled={!nodes.items.length}
            className="flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-neutral-900 hover:bg-white/90 disabled:opacity-40"
          >
            <Icon name="play" size={13} /> Walk
          </button>
          {!readOnly && (
            <>
              <span className="mx-1 h-5 w-px bg-line" />
              <Tooltip content="Undo">
                <button aria-label="Undo" onClick={undo.undo} disabled={!undo.canUndo} className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10 disabled:opacity-30">
                  <Icon name="undo-2" size={15} />
                </button>
              </Tooltip>
              <Tooltip content="Redo">
                <button aria-label="Redo" onClick={undo.redo} disabled={!undo.canRedo} className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10 disabled:opacity-30">
                  <Icon name="redo-2" size={15} />
                </button>
              </Tooltip>
            </>
          )}
          <div className="flex-1" />
          <span className="hidden text-[11px] text-muted md:inline">
            {nodes.items.length} line{nodes.items.length === 1 ? "" : "s"}
            {mode === "graph" && !readOnly ? " · drag a numbered choice onto a line to link it · double-click to add" : ""}
          </span>
        </div>
        <div className="relative min-h-0 flex-1">
          {mode === "graph" ? (
            <ReactFlowProvider>
              <GraphView />
            </ReactFlowProvider>
          ) : (
            <ScriptView onOpenGraph={() => setMode("graph")} />
          )}
          {walk && (
            <div className="panel-raised absolute inset-0 z-20 animate-fade-in">
              <WalkPlayer nodes={localById} startId={walk} resolveSpeaker={resolveSpeaker} onExit={() => setWalk(null)} />
            </div>
          )}
        </div>
      </div>
    </Ctx.Provider>
  );
}

// ─── Graph mode ─────────────────────────────────────────────────────────────

const nodeTypes = { line: memo(LineNode) };

function GraphView({ compact }: { compact?: boolean }) {
  const d = useDialogue();
  const rf = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<Record<string, { x: number; y: number }>>({});
  const [selected, setSelected] = useState<Set<string>>(new Set());

  const rfNodes: LineRF[] = d.items.map((n) => ({
    id: n.id,
    type: "line",
    position: drag[n.id] ?? { x: n.x, y: n.y },
    data: { nodeId: n.id },
    selected: selected.has(n.id),
    deletable: !d.readOnly,
  }));

  const links = useMemo(() => d.items.flatMap((n) => n.choices.filter((c) => c.targetId && d.byId[c.targetId]).map((c) => ({ source: n.id, target: c.targetId! }))), [d.items, d.byId]);
  // Lines that loop back to an earlier line are drawn dashed and routed around the nodes.
  const backEdges = useMemo(() => findBackEdges(d.items.map((n) => n.id), links, d.startId), [d.items, links, d.startId]);
  const [dir, setDir] = useLocalState<"LR" | "TB">("tl:dialogue-layout-dir", "LR");

  const edges: Edge[] = d.items.flatMap((n) =>
    n.choices.flatMap((c, i): Edge[] => {
      if (!c.targetId || !d.byId[c.targetId]) return [];
      const back = backEdges.has(edgeKey(n.id, c.targetId));
      return [
        {
          id: `${n.id}__${c.id}`,
          source: n.id,
          sourceHandle: c.id,
          target: c.targetId,
          type: "smoothstep",
          pathOptions: back ? { offset: 36, borderRadius: 18 } : { borderRadius: 10 },
          label: String(i + 1),
          deletable: !d.readOnly,
          style: back
            ? { stroke: "color-mix(in oklab, var(--tl-accent) 45%, transparent)", strokeWidth: 1.4, strokeDasharray: "6 4" }
            : { stroke: "color-mix(in oklab, var(--tl-accent) 65%, transparent)", strokeWidth: 1.6 },
          labelStyle: { fill: "#0b0b10", fontSize: 10, fontWeight: 700 },
          labelBgStyle: { fill: "var(--tl-accent)" },
          labelBgPadding: [5, 2] as [number, number],
          labelBgBorderRadius: 8,
        } as Edge,
      ];
    }),
  );

  /** Layered auto-arrange (dagre): start first, choices grouped in order, few crossings. One undo step. */
  const arrange = (direction: "LR" | "TB") => {
    setDir(direction);
    const nodes = d.items.map((n) => {
      const m = rf.getNode(n.id)?.measured;
      return { id: n.id, width: m?.width ?? 288, height: m?.height ?? 110 + n.choices.length * 28 };
    });
    const { positions } = layeredLayout(nodes, links, { direction, startId: d.startId, nodeSep: direction === "LR" ? 40 : 64, rankSep: direction === "LR" ? 120 : 90 });
    d.transact(() =>
      d.items.forEach((n) => {
        const p = positions[n.id];
        if (p && (p.x !== n.x || p.y !== n.y)) d.update(n.id, p);
      }),
    );
    setTimeout(() => rf.fitView({ padding: 0.2, duration: 450, maxZoom: 1 }), 60);
  };

  const onNodesChange = (changes: NodeChange<LineRF>[]) => {
    for (const c of changes) {
      if (c.type === "position" && c.position) {
        const p = c.position;
        setDrag((prev) => ({ ...prev, [c.id]: p }));
      } else if (c.type === "select") {
        setSelected((s) => {
          const next = new Set(s);
          if (c.selected) next.add(c.id);
          else next.delete(c.id);
          return next;
        });
      } else if (c.type === "remove" && !d.readOnly) d.removeNode(c.id);
    }
  };

  const onEdgesChange = (changes: EdgeChange[]) => {
    if (d.readOnly) return;
    for (const c of changes) {
      if (c.type !== "remove") continue;
      const [nodeId, choiceId] = c.id.split("__");
      d.updateChoice(nodeId, choiceId, { targetId: null });
    }
  };

  const link = (source: string, handle: string | null | undefined, target: string) => {
    if (source === target && handle === NEW_HANDLE) return;
    if (!handle || handle === NEW_HANDLE) d.addChoice(source, target);
    else d.updateChoice(source, handle, { targetId: target });
  };

  const onConnectEnd = (event: MouseEvent | TouchEvent, state: FinalConnectionState) => {
    if (d.readOnly || state.isValid || !state.fromNode || state.fromHandle?.type !== "source") return;
    const point = "changedTouches" in event ? event.changedTouches[0] : event;
    const pos = rf.screenToFlowPosition({ x: point.clientX, y: point.clientY });
    const from = d.byId[state.fromNode.id];
    const id = d.addNode({ x: pos.x, y: pos.y - 40 }, { speaker: "", speakerCardId: null });
    link(state.fromNode.id, state.fromHandle.id, id);
    if (from && !from.speakerCardId && !from.speaker) return;
  };

  const addAtCenter = () => {
    const r = wrapper.current?.getBoundingClientRect();
    const pos = r ? rf.screenToFlowPosition({ x: r.left + r.width / 2, y: r.top + r.height / 2 }) : { x: 0, y: 0 };
    d.addNode({ x: pos.x - 144, y: pos.y - 60 });
  };

  return (
    <div
      ref={wrapper}
      className="h-full w-full"
      onDoubleClick={(e) => {
        if (d.readOnly || !(e.target as HTMLElement).classList.contains("react-flow__pane")) return;
        const pos = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
        d.addNode({ x: pos.x - 144, y: pos.y - 30 });
      }}
    >
      <ReactFlow<LineRF, Edge>
        nodes={rfNodes}
        edges={edges}
        nodeTypes={nodeTypes}
        onNodesChange={onNodesChange}
        onEdgesChange={onEdgesChange}
        onNodeDragStop={(_, __, dragged) => {
          d.transact(() => dragged.forEach((n) => d.update(n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) })));
          setDrag({});
        }}
        onConnect={(c) => c.target && link(c.source, c.sourceHandle, c.target)}
        onConnectEnd={onConnectEnd}
        nodesDraggable={!d.readOnly}
        nodesConnectable={!d.readOnly}
        elementsSelectable={!d.readOnly}
        deleteKeyCode={d.readOnly ? null : ["Delete", "Backspace"]}
        zoomOnDoubleClick={false}
        fitView
        fitViewOptions={{ padding: 0.25, maxZoom: 1 }}
        minZoom={0.15}
        proOptions={{ hideAttribution: true }}
      >
        <Background variant={BackgroundVariant.Dots} gap={18} size={1} color="rgba(255,255,255,0.12)" />
        {!compact && <Controls showInteractive={false} position="bottom-right" />}
        {!compact && <MiniMap pannable zoomable position="bottom-left" nodeColor="rgba(196,181,253,.5)" maskColor="rgba(0,0,0,.45)" style={{ width: 150, height: 100 }} />}
      </ReactFlow>
      {!d.readOnly && !compact && (
        <div className="absolute top-3 left-3 z-10 flex items-center gap-1.5">
          <button onClick={addAtCenter} className="panel flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium hover:bg-white/10">
            <Icon name="plus" size={14} /> Line
          </button>
          {d.items.length > 1 && (
            <div className="panel flex h-8 items-center rounded-lg">
              <Tooltip content="Tidy the conversation into a clear flow (undo with ⌘Z)">
                <button onClick={() => arrange(dir)} className="flex h-8 items-center gap-1.5 rounded-l-lg px-3 text-xs hover:bg-white/10">
                  <Icon name="layout-dashboard" size={14} /> Auto-arrange
                </button>
              </Tooltip>
              <Tooltip content={dir === "LR" ? "Left to right — click to arrange top to bottom" : "Top to bottom — click to arrange left to right"}>
                <button aria-label="Switch layout direction" onClick={() => arrange(dir === "LR" ? "TB" : "LR")} className="grid h-8 w-8 place-items-center rounded-r-lg border-l border-white/10 hover:bg-white/10">
                  <Icon name={dir === "LR" ? "arrow-right" : "arrow-down"} size={14} />
                </button>
              </Tooltip>
            </div>
          )}
        </div>
      )}
      {d.items.length === 0 && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-muted">
          {d.readOnly ? "This conversation is empty." : "Double-click anywhere to write the first line."}
        </div>
      )}
    </div>
  );
}

function LineNode({ id, selected }: NodeProps<LineRF>) {
  const d = useDialogue();
  const et = useElementText();
  const n = d.byId[id];
  const [stopper, setStopper] = useState<null | (() => void)>(null);
  if (!n) return null;
  const sp = d.resolveSpeaker(n);
  const isStart = d.startId === id;
  const ro = d.readOnly;

  const play = () => {
    stopper?.();
    const stop = playLine({ ...n, line: et.text(n, "line") }, sp.name);
    setStopper(() => stop);
  };

  return (
    <div
      className={cn(
        "w-72 rounded-2xl border bg-[rgba(18,15,28,0.94)] text-fg shadow-xl transition-colors",
        selected ? "border-accent/70 shadow-accent/10" : "border-white/12",
        isStart && "ring-1 ring-emerald-400/40",
      )}
    >
      <Handle type="target" position={Position.Left} className="!h-3 !w-3 !border-2 !border-neutral-900 !bg-white/70" />
      <div className="flex items-center gap-2 border-b border-white/8 px-2.5 py-2">
        <SpeakerAvatar name={sp.name || "?"} coverUrl={sp.coverUrl} size={26} />
        <SpeakerField node={n} />
        {isStart && <span className="rounded-full bg-emerald-400/15 px-1.5 py-px text-[9px] font-semibold tracking-wide text-emerald-300 uppercase">start</span>}
        <Tooltip content={n.audioUrl ? "Play audio" : "Play line (speech)"}>
          <button aria-label="Play line" onClick={play} className="nodrag grid h-6 w-6 place-items-center rounded-md text-fg/60 hover:bg-white/10 hover:text-fg">
            <Icon name="volume-2" size={13} />
          </button>
        </Tooltip>
        <DropdownMenu>
          <DropdownTrigger asChild>
            <button aria-label="Line options" className="nodrag grid h-6 w-6 place-items-center rounded-md text-fg/60 hover:bg-white/10 hover:text-fg">
              <Icon name="ellipsis-vertical" size={13} />
            </button>
          </DropdownTrigger>
          <DropdownContent align="end" className="w-48">
            <DropdownItem icon="play" onSelect={() => d.walkFrom(id)}>
              Walk from here
            </DropdownItem>
            {!ro && (
              <>
                {!isStart && (
                  <DropdownItem icon="flag" onSelect={() => d.setStart(id)}>
                    Set as start
                  </DropdownItem>
                )}
                <DropdownItem icon="copy" onSelect={() => d.duplicate(id)}>
                  Duplicate
                </DropdownItem>
                {n.audioUrl && (
                  <DropdownItem icon="volume-x" onSelect={() => d.update(id, { audioUrl: null, audioName: null })}>
                    Remove audio
                  </DropdownItem>
                )}
                <DropdownSeparator />
                <DropdownItem icon="trash-2" danger onSelect={() => d.removeNode(id)}>
                  Delete line
                </DropdownItem>
              </>
            )}
          </DropdownContent>
        </DropdownMenu>
      </div>
      {ro ? (
        <p className="px-3 py-2 font-display text-[14px] leading-snug whitespace-pre-wrap">{et.text(n, "line") || <span className="text-muted">…</span>}</p>
      ) : (
        <>
          <textarea
            value={et.value(n, "line")}
            onChange={(e) => d.update(id, et.patch(n, "line", e.target.value))}
            placeholder={et.placeholder(n, "line", "What do they say?")}
            lang={et.lang}
            rows={2}
            className="nodrag nowheel block max-h-48 min-h-12 w-full resize-none bg-transparent px-3 py-2 font-display text-[14px] leading-snug outline-none placeholder:text-muted/60 [field-sizing:content]"
          />
          <SourceHint text={n.line} className="-mt-1 px-3 pb-1.5" />
        </>
      )}
      <div className="space-y-1 px-2.5 pb-2.5">
        {n.choices.map((c, i) => (
          <div key={c.id} className="relative flex items-center gap-1.5 rounded-lg bg-white/[0.04] py-1 pr-2 pl-1.5">
            <span className="w-4 text-center font-mono text-[10px] text-accent">{i + 1}</span>
            {ro ? (
              <span className="min-w-0 flex-1 truncate text-xs">{et.text(c, "text") || (n.choices.length === 1 ? "Continue" : "…")}</span>
            ) : (
              <input
                value={et.value(c, "text")}
                onChange={(e) => d.updateChoice(id, c.id, et.patch(c, "text", e.target.value))}
                placeholder={et.placeholder(c, "text", n.choices.length === 1 ? "Continue" : "Reply…")}
                lang={et.lang}
                className="nodrag h-5 min-w-0 flex-1 bg-transparent text-xs outline-none placeholder:text-muted/60"
              />
            )}
            {!c.targetId && <span className="text-[9px] text-muted">ends</span>}
            {!ro && (
              <button aria-label="Remove choice" onClick={() => d.removeChoice(id, c.id)} className="nodrag text-muted/60 hover:text-rose-300">
                <Icon name="x" size={11} />
              </button>
            )}
            <Handle
              type="source"
              id={c.id}
              position={Position.Right}
              style={{ right: -17 }}
              className="!h-3 !w-3 !border-2 !border-neutral-900 !bg-accent"
            />
          </div>
        ))}
        {!ro && n.choices.length < MAX_CHOICES && (
          <div className="relative flex items-center gap-2">
            <button onClick={() => d.addChoice(id)} className="nodrag flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted hover:bg-white/10 hover:text-fg">
              <Icon name="plus" size={11} /> Choice
            </button>
            <MediaPicker
              accept="audio"
              align="start"
              onSelect={(m) => d.update(id, { audioUrl: m.url, audioName: m.filename })}
              trigger={
                <button className="nodrag flex h-6 min-w-0 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted hover:bg-white/10 hover:text-fg">
                  <Icon name="music" size={11} /> <span className="max-w-28 truncate">{n.audioName ?? (n.audioUrl ? "Audio" : "Audio")}</span>
                </button>
              }
            />
            <Handle
              type="source"
              id={NEW_HANDLE}
              position={Position.Right}
              style={{ right: -17 }}
              className="!h-3 !w-3 !border-2 !border-dashed !border-white/40 !bg-transparent"
              aria-label="Drag to a new line"
            />
          </div>
        )}
        {ro && n.audioUrl && (
          <div className="flex items-center gap-1 px-1 text-[11px] text-muted">
            <Icon name="music" size={11} /> {n.audioName ?? "Voiced line"}
          </div>
        )}
      </div>
    </div>
  );
}

function SpeakerField({ node, large }: { node: DialogueNode; large?: boolean }) {
  const d = useDialogue();
  const ws = useWorkspace();
  const docTitle = useDocTitle();
  const card = node.speakerCardId ? ws.docById.get(node.speakerCardId) : undefined;
  const appearances = card ? looksOf(card) : [];
  const curAppearance = appearances.find((a) => a.id === node.speakerAppearanceId);
  const lookName = (a: CardAppearance) => a.label || (a.isDefault ? "Primary" : `Look ${appearances.indexOf(a) + 1}`);
  const text = large ? "text-sm" : "text-xs";
  if (d.readOnly) {
    return (
      <span className={cn("min-w-0 flex-1 truncate font-medium", text)}>
        {card ? docTitle(card) : node.speaker || "Narrator"}
        {curAppearance && <span className="ml-1 opacity-70 text-[10px]">({lookName(curAppearance)})</span>}
      </span>
    );
  }
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      {card ? (
        <span className={cn("min-w-0 truncate rounded-md bg-accent/15 px-1.5 py-0.5 font-medium", text)}>
          {docTitle(card)}
        </span>
      ) : (
        <input
          list={d.speakersListId}
          value={node.speaker}
          onChange={(e) => d.update(node.id, { speaker: e.target.value })}
          placeholder="Speaker"
          className={cn("nodrag h-6 min-w-0 flex-1 bg-transparent font-medium outline-none placeholder:text-muted/60", text)}
        />
      )}
      {appearances.length > 1 && (
        <DropdownMenu>
          <DropdownTrigger asChild>
            <button
              type="button"
              className="nodrag flex h-5 items-center gap-1 rounded bg-white/10 px-1.5 text-[10px] text-muted hover:text-fg hover:bg-white/15"
              title="Speaker look"
            >
              <span className="truncate max-w-[70px]">{curAppearance ? lookName(curAppearance) : "Default"}</span>
              <Icon name="chevron-down" size={10} />
            </button>
          </DropdownTrigger>
          <DropdownContent align="start" className="w-40">
            <DropdownItem onSelect={() => d.update(node.id, { speakerAppearanceId: null })}>
              Default
            </DropdownItem>
            {appearances.map((app) => (
              <DropdownItem
                key={app.id}
                className={cn(app.id === node.speakerAppearanceId && "text-accent font-medium")}
                onSelect={() => d.update(node.id, { speakerAppearanceId: app.id })}
              >
                <div className="flex items-center gap-1.5">
                  <img src={app.url} alt="" className="h-4 w-4 rounded-sm object-cover" />
                  <span className="truncate">{lookName(app)}</span>
                </div>
              </DropdownItem>
            ))}
          </DropdownContent>
        </DropdownMenu>
      )}
      <CardPicker
        title="Speaker card"
        onSelect={(c) => d.update(node.id, { speakerCardId: c.id, speaker: c.title, speakerAppearanceId: null })}
        onClear={card ? () => d.update(node.id, { speakerCardId: null, speakerAppearanceId: null }) : undefined}
        trigger={
          <button aria-label="Link speaker to a card" className={cn("nodrag grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-white/10", card ? "text-accent" : "text-fg/50")}>
            <Icon name="link" size={12} />
          </button>
        }
      />
    </div>
  );
}

// ─── Script mode (Conversation) ─────────────────────────────────────────────

function ScriptView({ onOpenGraph }: { onOpenGraph: () => void }) {
  const d = useDialogue();
  const et = useElementText();
  const refs = useRef(new Map<string, HTMLTextAreaElement>());
  const [focusId, setFocusId] = useState<string | null>(null);

  const path = useMemo(() => {
    const out: DialogueNode[] = [];
    const seen = new Set<string>();
    let cur: DialogueNode | undefined = d.byId[d.startId];
    while (cur && !seen.has(cur.id)) {
      out.push(cur);
      seen.add(cur.id);
      if (cur.choices.length !== 1) break;
      const next: string | null = cur.choices[0].targetId;
      cur = next ? d.byId[next] : undefined;
    }
    return out;
  }, [d.byId, d.startId]);

  useEffect(() => {
    if (!focusId) return;
    const el = refs.current.get(focusId);
    if (el) {
      el.focus();
      el.setSelectionRange(el.value.length, el.value.length);
      setFocusId(null);
    }
  }, [focusId, path]);

  const insertAfter = (index: number) => {
    const cur = path[index];
    const prevSpeaker = index > 0 ? path[index - 1] : null;
    const nextId = cur.choices.length === 1 ? cur.choices[0].targetId : null;
    const id = newId();
    d.transact(() => {
      // Shift the rest of the chain down to make room.
      for (const n of path.slice(index + 1)) d.update(n.id, { y: n.y + 180 });
      d.addNode(
        { x: cur.x, y: cur.y + 180 },
        {
          id,
          speaker: prevSpeaker && (prevSpeaker.speaker !== cur.speaker || prevSpeaker.speakerCardId !== cur.speakerCardId) ? prevSpeaker.speaker : "",
          speakerCardId: prevSpeaker && prevSpeaker.speakerCardId !== cur.speakerCardId ? prevSpeaker.speakerCardId : null,
          choices: nextId ? [{ id: newId(), text: "", targetId: nextId }] : [],
        },
      );
      if (cur.choices.length === 1) d.updateChoice(cur.id, cur.choices[0].id, { targetId: id });
      else d.update(cur.id, { choices: [{ id: newId(), text: "", targetId: id }] });
    });
    setFocusId(id);
  };

  const removeAt = (index: number) => {
    if (index === 0) return;
    const cur = path[index];
    const prev = path[index - 1];
    const next = cur.choices.length === 1 ? cur.choices[0].targetId : null;
    d.transact(() => {
      if (prev.choices.length === 1) d.updateChoice(prev.id, prev.choices[0].id, { targetId: next });
      d.removeNode(cur.id);
    });
    setFocusId(prev.id);
  };

  if (!path.length)
    return (
      <div className="grid h-full place-items-center">
        {d.readOnly ? (
          <p className="text-sm text-muted">This conversation is empty.</p>
        ) : (
          <button onClick={() => setFocusId(d.addNode({ x: 0, y: 0 }))} className="panel flex h-9 items-center gap-2 rounded-xl px-4 text-sm hover:bg-white/10">
            <Icon name="plus" size={15} /> Write the first line
          </button>
        )}
      </div>
    );

  const last = path[path.length - 1];
  return (
    <div className="h-full overflow-y-auto scrollbar-thin">
      <div className="mx-auto max-w-3xl px-4 py-6 sm:px-8">
        {path.map((n, i) => {
          const sp = d.resolveSpeaker(n);
          return (
            <div key={n.id} className="group grid grid-cols-1 gap-1 border-b border-line/30 py-2 sm:grid-cols-[190px_1fr] sm:gap-3">
              <div className="flex items-center gap-2 sm:items-start sm:pt-1.5">
                <SpeakerAvatar name={sp.name || "?"} coverUrl={sp.coverUrl} size={26} />
                <SpeakerField node={n} large />
              </div>
              <div className="relative">
                {d.readOnly ? (
                  <p className="px-2 py-1.5 font-display text-[15px] leading-relaxed whitespace-pre-wrap">{et.text(n, "line")}</p>
                ) : (
                  <textarea
                    ref={(el) => {
                      if (el) refs.current.set(n.id, el);
                      else refs.current.delete(n.id);
                    }}
                    value={et.value(n, "line")}
                    rows={1}
                    lang={et.lang}
                    placeholder={et.placeholder(n, "line", i === 0 ? "Start the conversation…" : "…")}
                    onChange={(e) => d.update(n.id, et.patch(n, "line", e.target.value))}
                    onKeyDown={(e) => {
                      const el = e.currentTarget;
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        if (i === path.length - 1 && last.choices.length > 1) return;
                        insertAfter(i);
                      } else if (e.key === "Backspace" && !el.value && i > 0 && !et.translating) {
                        // (an empty translation never removes the line)
                        e.preventDefault();
                        removeAt(i);
                      } else if (e.key === "ArrowUp" && el.selectionStart === 0 && i > 0) {
                        e.preventDefault();
                        setFocusId(path[i - 1].id);
                      } else if (e.key === "ArrowDown" && el.selectionStart === el.value.length && i < path.length - 1) {
                        e.preventDefault();
                        setFocusId(path[i + 1].id);
                      }
                    }}
                    className="block w-full resize-none rounded-lg bg-transparent px-2 py-1.5 font-display text-[15px] leading-relaxed outline-none [field-sizing:content] placeholder:text-muted/50 hover:bg-white/[0.03] focus:bg-white/[0.05]"
                  />
                )}
                {!d.readOnly && <SourceHint text={n.line} className="px-2" />}
                <button
                  aria-label="Play line"
                  onClick={() => playLine({ ...n, line: et.text(n, "line") }, sp.name)}
                  className="absolute top-1.5 right-1 hidden h-6 w-6 place-items-center rounded-md text-muted group-hover:grid hover:bg-white/10 hover:text-fg"
                >
                  <Icon name="volume-2" size={12} />
                </button>
              </div>
            </div>
          );
        })}

        {last.choices.length > 1 ? (
          <div className="mt-4 rounded-xl border border-dashed border-line p-3">
            <div className="flex items-center gap-2 text-xs text-muted">
              <Icon name="git-branch" size={14} /> This line branches into {last.choices.length} choices
              <button onClick={onOpenGraph} className="ml-auto text-accent hover:underline">
                Edit branches in Graph
              </button>
            </div>
            <ol className="mt-2 space-y-1 text-sm">
              {last.choices.map((c, i) => (
                <li key={c.id} className="flex gap-2">
                  <span className="font-mono text-xs text-accent">{i + 1}</span> {et.text(c, "text") || "…"}
                </li>
              ))}
            </ol>
          </div>
        ) : (
          !d.readOnly && (
            <button onClick={() => insertAfter(path.length - 1)} className="mt-3 flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-muted hover:bg-white/5 hover:text-fg">
              <Icon name="plus" size={13} /> Add line <span className="ml-1 text-[10px] opacity-60">(or press Enter)</span>
            </button>
          )
        )}
        <p className="mt-8 text-center text-[11px] text-muted">
          Enter → next line · Shift+Enter → new paragraph · Backspace on an empty line removes it · ↑↓ move between lines
        </p>
      </div>
    </div>
  );
}

// ─── Embedded (card block) ──────────────────────────────────────────────────

function EmbeddedDialogue({ api }: { api: DialogueApi }) {
  const [view, setView] = useState<"walk" | "graph">("walk");
  const [hover, setHover] = useState(false);
  return (
    <Ctx.Provider value={{ ...api, readOnly: true }}>
      <div className="flex h-full flex-col" onMouseEnter={() => setHover(true)} onMouseLeave={() => setHover(false)}>
        <div className="flex h-9 shrink-0 items-center gap-1 border-b border-line/50 px-2">
          {(["walk", "graph"] as const).map((v) => (
            <button
              key={v}
              onClick={() => setView(v)}
              className={cn("flex h-6 items-center gap-1 rounded-md px-2 text-[11px] font-medium", view === v ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
            >
              <Icon name={v === "walk" ? "play" : "workflow"} size={11} /> {v === "walk" ? "Play" : "Graph"}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1">
          {api.items.length === 0 ? (
            <div className="grid h-full place-items-center text-xs text-muted">Empty conversation</div>
          ) : view === "walk" ? (
            <WalkPlayer nodes={api.localById} startId={api.startId} resolveSpeaker={api.resolveSpeaker} compact captureKeys={hover} />
          ) : (
            <ReactFlowProvider>
              <GraphView compact />
            </ReactFlowProvider>
          )}
        </div>
      </div>
    </Ctx.Provider>
  );
}
