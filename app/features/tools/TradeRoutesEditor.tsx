// Trade Routes — markets, routes and goods on a board, with a seasonal supply/demand simulation.
import {
  Background,
  BackgroundVariant,
  BaseEdge,
  ConnectionMode,
  Controls,
  EdgeLabelRenderer,
  Handle,
  Position,
  ReactFlow,
  ReactFlowProvider,
  getStraightPath,
  useReactFlow,
  type Edge,
  type EdgeProps,
  type Node,
  type NodeChange,
  type NodeProps,
} from "@xyflow/react";
import { createContext, memo, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useYCollection, useYMapValue } from "~/collab/client";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { newId } from "~/lib/ids";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { CardPicker } from "./cards";
import { DAYS_PER_MONTH, clock, exampleNetwork, initSim, priceOf, step, type Good, type Market, type Route, type SimState } from "./trade/sim";

type MarketRF = Node<{ id: string }, "market">;
type BgRF = Node<{ url: string }, "bg">;
type RouteRF = Edge<{ id: string }, "route">;

interface TradeCtx {
  markets: Record<string, Market>;
  goods: Good[];
  sim: SimState;
  focusGood: string | null;
  readOnly: boolean;
  selected: { kind: "market" | "route"; id: string } | null;
}
const Ctx = createContext<TradeCtx | null>(null);
const useTrade = () => useContext(Ctx)!;

const SPEEDS = [
  { label: "1×", ms: 350 },
  { label: "2×", ms: 160 },
  { label: "4×", ms: 60 },
];

export default function TradeRoutesEditor(props: DocEditorProps) {
  return (
    <ReactFlowProvider>
      <TradeRoutesInner {...props} />
    </ReactFlowProvider>
  );
}

function TradeRoutesInner({ collab, embedded, readOnly = false }: DocEditorProps) {
  const markets = useYCollection<Market>(collab, "markets");
  const routes = useYCollection<Route>(collab, "routes");
  const goodsCol = useYCollection<Good>(collab, "goods");
  const [background, setBackground] = useYMapValue<string | null>(collab.data, "background", null);
  const goods = useMemo(() => [...goodsCol.items].sort((a, b) => a.name.localeCompare(b.name)), [goodsCol.items]);
  const rf = useReactFlow();
  const wrapper = useRef<HTMLDivElement>(null);

  // ─── Simulation (local; deterministic so everyone sees the same result for the same day) ───
  const [sim, setSim] = useState<SimState>(() => initSim(markets.items, goods));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(0);
  const cfg = useRef({ markets: markets.items, routes: routes.items, goods });
  cfg.current = { markets: markets.items, routes: routes.items, goods };
  const configSig = JSON.stringify([markets.items.map((m) => [m.id, m.stock]), goods.map((g) => g.id)]);
  const lastSig = useRef(configSig);
  useEffect(() => {
    // Starting stock or goods changed while at day 0 → re-seed.
    if (lastSig.current !== configSig) {
      lastSig.current = configSig;
      setSim((s) => (s.t === 0 ? initSim(cfg.current.markets, cfg.current.goods) : s));
    }
  }, [configSig]);
  const tick = useCallback((n = 1) => {
    setSim((s) => {
      let next = s;
      for (let i = 0; i < n; i++) next = step(next, cfg.current.markets, cfg.current.routes, cfg.current.goods);
      return next;
    });
  }, []);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => tick(1), SPEEDS[speed].ms);
    return () => clearInterval(id);
  }, [playing, speed, tick]);
  const rewind = () => {
    setPlaying(false);
    setSim(initSim(markets.items, goods));
  };

  // ─── Selection & board ───
  const [selected, setSelected] = useState<TradeCtx["selected"]>(null);
  const [focusGood, setFocusGood] = useState<string | null>(null);
  const [drag, setDrag] = useState<Record<string, { x: number; y: number }>>({});
  const [panel, setPanel] = useState(true);

  const nodes: Array<MarketRF | BgRF> = [
    ...(background
      ? [{ id: "__bg", type: "bg" as const, position: { x: -60, y: -60 }, data: { url: background }, draggable: false, selectable: false, zIndex: -1, deletable: false } satisfies BgRF]
      : []),
    ...markets.items.map(
      (m) =>
        ({
          id: m.id,
          type: "market",
          position: drag[m.id] ?? { x: m.x, y: m.y },
          data: { id: m.id },
          selected: selected?.kind === "market" && selected.id === m.id,
          deletable: !readOnly,
        }) satisfies MarketRF,
    ),
  ];
  const edges: RouteRF[] = routes.items
    .filter((r) => markets.byId[r.source] && markets.byId[r.target])
    .map((r) => ({ id: r.id, type: "route", source: r.source, target: r.target, data: { id: r.id }, selected: selected?.kind === "route" && selected.id === r.id, deletable: !readOnly }));

  const addMarket = (pos?: { x: number; y: number }) => {
    let p = pos;
    if (!p) {
      const rect = wrapper.current?.getBoundingClientRect();
      p = rect ? rf.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }) : { x: 0, y: 0 };
    }
    const m: Market = {
      id: newId(),
      name: `Market ${markets.items.length + 1}`,
      x: Math.round(p.x - 80),
      y: Math.round(p.y - 40),
      cardId: null,
      stock: Object.fromEntries(goods.map((g) => [g.id, 20])),
      supply: {},
      demand: {},
    };
    markets.set(m);
    setSelected({ kind: "market", id: m.id });
    setPanel(true);
  };

  const removeMarket = (id: string) =>
    markets.transact(() => {
      markets.remove(id);
      routes.items.filter((r) => r.source === id || r.target === id).forEach((r) => routes.remove(r.id));
    });

  const loadExample = () => {
    const ex = exampleNetwork(newId);
    goodsCol.transact(() => {
      ex.goods.forEach((g) => goodsCol.set(g));
      ex.markets.forEach((m) => markets.set(m));
      ex.routes.forEach((r) => routes.set(r));
    });
    setTimeout(() => {
      setSim(initSim(ex.markets, ex.goods));
      rf.fitView({ padding: 0.2 });
    }, 50);
  };

  const onNodesChange = (changes: NodeChange<MarketRF | BgRF>[]) => {
    for (const c of changes) {
      if (c.type === "position" && c.position && c.id !== "__bg") {
        const p = c.position;
        setDrag((d) => ({ ...d, [c.id]: p }));
      } else if (c.type === "remove" && !readOnly && c.id !== "__bg") removeMarket(c.id);
    }
  };

  const c = clock(sim.t);
  const ctx: TradeCtx = { markets: markets.byId, goods, sim, focusGood, readOnly, selected };

  return (
    <Ctx.Provider value={ctx}>
      <RouteCtx.Provider value={routes.byId}>
      <div className="flex h-full min-h-0">
        <div ref={wrapper} className="relative min-w-0 flex-1">
          <ReactFlow<MarketRF | BgRF, RouteRF>
            nodes={nodes}
            edges={edges}
            nodeTypes={nodeTypes}
            edgeTypes={edgeTypes}
            onNodesChange={onNodesChange}
            onEdgesChange={(changes) => !readOnly && changes.forEach((ch) => ch.type === "remove" && routes.remove(ch.id))}
            onNodeDragStop={(_, __, dragged) => {
              markets.transact(() => dragged.forEach((n) => n.id !== "__bg" && markets.update(n.id, { x: Math.round(n.position.x), y: Math.round(n.position.y) })));
              setDrag({});
            }}
            onNodeClick={(_, n) => n.id !== "__bg" && (setSelected({ kind: "market", id: n.id }), setPanel(true))}
            onEdgeClick={(_, e) => (setSelected({ kind: "route", id: e.id }), setPanel(true))}
            onPaneClick={() => setSelected(null)}
            onConnect={(conn) => {
              if (readOnly || !conn.target || conn.source === conn.target) return;
              if (routes.items.some((r) => (r.source === conn.source && r.target === conn.target) || (r.source === conn.target && r.target === conn.source))) return;
              const r: Route = { id: newId(), source: conn.source, target: conn.target, days: 8, risk: 0.05, capacity: 5 };
              routes.set(r);
              setSelected({ kind: "route", id: r.id });
            }}
            onDoubleClick={(e) => {
              if (readOnly || !(e.target as HTMLElement).classList.contains("react-flow__pane")) return;
              addMarket(rf.screenToFlowPosition({ x: e.clientX, y: e.clientY }));
            }}
            connectionMode={ConnectionMode.Loose}
            nodesDraggable={!readOnly}
            nodesConnectable={!readOnly}
            deleteKeyCode={readOnly ? null : ["Delete", "Backspace"]}
            zoomOnDoubleClick={false}
            fitView
            fitViewOptions={{ padding: 0.2 }}
            minZoom={0.1}
            proOptions={{ hideAttribution: true }}
          >
            <Background variant={BackgroundVariant.Dots} gap={20} size={1} color="rgba(255,255,255,0.1)" />
            {!embedded && <Controls showInteractive={false} position="bottom-left" />}
          </ReactFlow>

          {/* Time controls */}
          <div className="panel absolute top-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-xl px-1.5 py-1 text-xs">
            <Tooltip content="Rewind to day 0">
              <button aria-label="Rewind" onClick={rewind} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10">
                <Icon name="rewind" size={14} />
              </button>
            </Tooltip>
            <button aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)} className="grid h-7 w-7 place-items-center rounded-lg bg-white text-neutral-900 hover:bg-white/90">
              <Icon name={playing ? "pause" : "play"} size={14} />
            </button>
            <Tooltip content="Step one day">
              <button aria-label="Step" onClick={() => tick(1)} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10">
                <Icon name="step-forward" size={14} />
              </button>
            </Tooltip>
            <Tooltip content="Skip a month">
              <button aria-label="Skip a month" onClick={() => tick(DAYS_PER_MONTH)} className="grid h-7 w-7 place-items-center rounded-lg hover:bg-white/10">
                <Icon name="fast-forward" size={14} />
              </button>
            </Tooltip>
            <button onClick={() => setSpeed((s) => (s + 1) % SPEEDS.length)} className="h-7 rounded-lg px-1.5 font-mono text-[11px] hover:bg-white/10">
              {SPEEDS[speed].label}
            </button>
            <span className="mx-1 h-4 w-px bg-line" />
            <span className="px-1 whitespace-nowrap tabular-nums">
              <span className="font-medium">
                {c.season}, Month {c.month}
              </span>
              <span className="text-muted">
                {" "}
                · {playing ? "running" : "paused"} · {c.day}/{DAYS_PER_MONTH}
              </span>
              {c.year > 1 && <span className="text-muted"> · Y{c.year}</span>}
            </span>
          </div>

          {/* Board tools */}
          {!embedded && (
            <div className="absolute top-3 left-3 z-10 flex flex-col gap-1.5">
              {!readOnly && (
                <button onClick={() => addMarket()} className="panel flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium hover:bg-white/10">
                  <Icon name="store" size={14} /> Market
                </button>
              )}
              {!readOnly && (
                <MediaPicker
                  align="start"
                  onSelect={(m) => setBackground(m.url)}
                  trigger={
                    <button className="panel flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs hover:bg-white/10">
                      <Icon name="image" size={14} /> {background ? "Background" : "Add map"}
                    </button>
                  }
                />
              )}
              {background && !readOnly && (
                <button onClick={() => setBackground(null)} className="panel flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs text-muted hover:bg-white/10 hover:text-fg">
                  <Icon name="image-off" size={14} /> Clear
                </button>
              )}
            </div>
          )}
          {!embedded && (
            <button
              aria-label={panel ? "Hide panel" : "Show panel"}
              onClick={() => setPanel(!panel)}
              className="panel absolute top-3 right-3 z-10 grid h-8 w-8 place-items-center rounded-lg hover:bg-white/10"
            >
              <Icon name={panel ? "panel-right-close" : "panel-right-open"} size={15} />
            </button>
          )}

          {goods.length > 0 && (
            <div className="panel absolute bottom-3 left-1/2 z-10 flex max-w-[90%] -translate-x-1/2 items-center gap-1 overflow-x-auto rounded-xl p-1 scrollbar-thin">
              <button onClick={() => setFocusGood(null)} className={cn("h-7 shrink-0 rounded-lg px-2 text-[11px]", !focusGood ? "bg-white/12" : "text-muted hover:text-fg")}>
                All goods
              </button>
              {goods.map((g) => (
                <button
                  key={g.id}
                  onClick={() => setFocusGood(g.id)}
                  className={cn("flex h-7 shrink-0 items-center gap-1 rounded-lg px-2 text-[11px]", focusGood === g.id ? "bg-white/12" : "text-muted hover:text-fg")}
                >
                  <Icon name={g.icon} size={12} style={{ color: g.color }} /> {g.name}
                </button>
              ))}
            </div>
          )}

          {markets.items.length === 0 && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center">
              <div className="pointer-events-auto max-w-sm text-center">
                <Icon name="ship" size={26} className="mx-auto text-accent" />
                <p className="mt-3 text-sm">Place markets, connect them with routes and watch goods flow through the seasons.</p>
                {!readOnly && (
                  <div className="mt-4 flex justify-center gap-2">
                    <button onClick={loadExample} className="h-8 rounded-lg bg-white px-3 text-xs font-medium text-neutral-900 hover:bg-white/90">
                      Start with an example
                    </button>
                    <button onClick={() => addMarket()} className="h-8 rounded-lg border border-line px-3 text-xs hover:bg-white/10">
                      Add a market
                    </button>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {panel && !embedded && (
          <aside className="w-[300px] shrink-0 overflow-y-auto border-l border-line/60 scrollbar-thin">
            {selected?.kind === "market" && markets.byId[selected.id] ? (
              <MarketPanel
                market={markets.byId[selected.id]}
                goods={goods}
                sim={sim}
                readOnly={readOnly}
                onChange={(patch) => markets.update(selected.id, patch)}
                onDelete={() => (removeMarket(selected.id), setSelected(null))}
              />
            ) : selected?.kind === "route" && routes.byId[selected.id] ? (
              <RoutePanel
                route={routes.byId[selected.id]}
                markets={markets.byId}
                sim={sim}
                goods={goods}
                readOnly={readOnly}
                onChange={(patch) => routes.update(selected.id, patch)}
                onDelete={() => (routes.remove(selected.id), setSelected(null))}
              />
            ) : (
              <GoodsPanel
                goods={goods}
                sim={sim}
                readOnly={readOnly}
                onAdd={() =>
                  goodsCol.set({ id: newId(), name: `Good ${goods.length + 1}`, icon: "package", basePrice: 10, color: ["#facc15", "#60a5fa", "#f472b6", "#4ade80", "#fb923c"][goods.length % 5] })
                }
                onChange={(id, patch) => goodsCol.update(id, patch)}
                onRemove={(id) => goodsCol.remove(id)}
              />
            )}
          </aside>
        )}
      </div>
      </RouteCtx.Provider>
    </Ctx.Provider>
  );
}

// ─── Board pieces ───────────────────────────────────────────────────────────

export function Sparkline({ values, color = "var(--tl-accent)", width = 110, height = 26 }: { values: number[]; color?: string; width?: number; height?: number }) {
  if (values.length < 2) return <svg width={width} height={height} aria-hidden />;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const pts = values.map((v, i) => `${((i / (values.length - 1)) * width).toFixed(1)},${(height - 2 - ((v - min) / span) * (height - 4)).toFixed(1)}`).join(" ");
  return (
    <svg width={width} height={height} aria-hidden className="overflow-visible">
      <polyline points={pts} fill="none" stroke={color} strokeWidth={1.5} strokeLinejoin="round" />
    </svg>
  );
}

const fmt = (n: number) => (n >= 100 ? Math.round(n).toString() : n.toFixed(1));

function MarketNode({ id, selected }: NodeProps<MarketRF>) {
  const t = useTrade();
  const ws = useWorkspace();
  const m = t.markets[id];
  if (!m) return null;
  const card = m.cardId ? ws.docById.get(m.cardId) : undefined;
  const shown = t.focusGood ? t.goods.filter((g) => g.id === t.focusGood) : t.goods;
  return (
    <div className={cn("min-w-40 rounded-2xl border bg-[rgba(18,15,28,0.93)] p-2.5 text-fg shadow-xl", selected ? "border-accent/70" : "border-white/12")}>
      <Handle type="source" position={Position.Top} className="!h-2.5 !w-2.5 !border-2 !border-neutral-900 !bg-accent" />
      <Handle type="source" position={Position.Bottom} id="b" className="!h-2.5 !w-2.5 !border-2 !border-neutral-900 !bg-accent" />
      <div className="flex items-center gap-2">
        {card?.coverUrl ? <img src={card.coverUrl} alt="" className="h-6 w-6 rounded-full object-cover" /> : <Icon name="store" size={15} className="text-accent" />}
        <span className="truncate text-[13px] font-semibold">{m.name}</span>
      </div>
      <div className="mt-1.5 space-y-0.5">
        {shown.map((g) => {
          const hist = t.sim.history[m.id]?.[g.id] ?? [];
          const stock = t.sim.stock[m.id]?.[g.id] ?? m.stock?.[g.id] ?? 0;
          const price = hist[hist.length - 1] ?? priceOf(g, stock, m.demand?.[g.id] ?? 0);
          const before = hist[hist.length - 8] ?? price;
          const trend = price > before * 1.03 ? "up" : price < before * 0.97 ? "down" : "flat";
          return (
            <div key={g.id} className="flex items-center gap-1.5 text-[11px]">
              <Icon name={g.icon} size={11} style={{ color: g.color }} />
              <span className="w-12 truncate text-muted">{g.name}</span>
              <span className="w-10 text-right font-mono tabular-nums">{fmt(price)}</span>
              <Icon
                name={trend === "up" ? "trending-up" : trend === "down" ? "trending-down" : "minus"}
                size={11}
                className={trend === "up" ? "text-rose-300" : trend === "down" ? "text-emerald-300" : "text-muted/50"}
              />
              <span className="w-7 text-right font-mono text-[10px] text-muted tabular-nums">{Math.round(stock)}</span>
            </div>
          );
        })}
        {t.focusGood && <Sparkline values={t.sim.history[m.id]?.[t.focusGood] ?? []} color={t.goods.find((g) => g.id === t.focusGood)?.color} width={130} />}
      </div>
    </div>
  );
}

function BgNode({ data }: NodeProps<BgRF>) {
  return <img src={data.url} alt="" draggable={false} className="pointer-events-none max-w-none opacity-80 select-none" style={{ width: 1600 }} />;
}

function RouteEdge({ id, sourceX, sourceY, targetX, targetY, selected }: EdgeProps<RouteRF>) {
  const t = useTrade();
  const [path, labelX, labelY] = getStraightPath({ sourceX, sourceY, targetX, targetY });
  const route = useRouteById(id);
  const moving = t.sim.shipments.filter((s) => s.routeId === id);
  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        style={{
          stroke: selected ? "var(--tl-accent)" : "rgba(255,255,255,0.35)",
          strokeWidth: selected ? 2.5 : 1.8,
          strokeDasharray: route && route.risk >= 0.15 ? "6 5" : undefined,
        }}
      />
      {moving.map((s) => {
        const fwd = route?.source === s.from;
        const p = Math.min(1, Math.max(0, (t.sim.t - s.departed) / Math.max(1, s.arrives - s.departed)));
        const k = fwd ? p : 1 - p;
        const g = t.goods.find((x) => x.id === s.goodId);
        if (t.focusGood && s.goodId !== t.focusGood) return null;
        return <circle key={s.id} cx={sourceX + (targetX - sourceX) * k} cy={sourceY + (targetY - sourceY) * k} r={s.lost ? 3 : 4} fill={s.lost ? "#f87171" : (g?.color ?? "#fff")} opacity={0.95} />;
      })}
      {route && (
        <EdgeLabelRenderer>
          <div
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
            className="nodrag nopan pointer-events-auto absolute rounded-md border border-line bg-neutral-900/85 px-1.5 py-px font-mono text-[10px] text-muted light:bg-white/90"
          >
            {route.days}d · {Math.round(route.risk * 100)}%{moving.length ? ` · ${moving.length}🐫` : ""}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

// Routes are looked up through a tiny context so the edge component stays pure.
const RouteCtx = createContext<Record<string, Route>>({});
const useRouteById = (id: string) => useContext(RouteCtx)[id];

const nodeTypes = { market: memo(MarketNode), bg: memo(BgNode) };
const edgeTypes = { route: memo(RouteEdge) };

// ─── Side panels ────────────────────────────────────────────────────────────

function NumberField({ label, value, onChange, step = 1, min = 0, max, suffix, disabled }: { label: string; value: number; onChange: (v: number) => void; step?: number; min?: number; max?: number; suffix?: string; disabled?: boolean }) {
  return (
    <label className="flex items-center justify-between gap-2 text-xs">
      <span className="text-muted">{label}</span>
      <span className="flex items-center gap-1">
        <NumberInput
          value={Number.isFinite(value) ? value : 0}
          step={step}
          min={min}
          max={max}
          disabled={disabled}
          onChange={(e) => onChange(Math.max(min, Math.min(max ?? Infinity, Number(e.target.value) || 0)))}
          className="h-7 w-16 rounded-md border border-line bg-white/5 px-1.5 text-right font-mono text-xs outline-none focus:border-accent/60 disabled:opacity-60"
        />
        {suffix && <span className="w-4 text-muted">{suffix}</span>}
      </span>
    </label>
  );
}

function PanelHeader({ icon, title, onDelete, readOnly }: { icon: string; title: React.ReactNode; onDelete?: () => void; readOnly: boolean }) {
  return (
    <div className="flex h-11 items-center gap-2 border-b border-line/50 px-3">
      <Icon name={icon} size={15} className="text-accent" />
      <div className="min-w-0 flex-1 truncate text-sm font-medium">{title}</div>
      {!readOnly && onDelete && (
        <button aria-label="Delete" onClick={onDelete} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-rose-500/10 hover:text-rose-300">
          <Icon name="trash-2" size={14} />
        </button>
      )}
    </div>
  );
}

function MarketPanel({ market, goods, sim, readOnly, onChange, onDelete }: { market: Market; goods: Good[]; sim: SimState; readOnly: boolean; onChange: (p: Partial<Market>) => void; onDelete: () => void }) {
  const ws = useWorkspace();
  const card = market.cardId ? ws.docById.get(market.cardId) : undefined;
  const setMap = (key: "stock" | "supply" | "demand", goodId: string, v: number) => onChange({ [key]: { ...(market[key] ?? {}), [goodId]: v } } as Partial<Market>);
  return (
    <div>
      <PanelHeader icon="store" title="Market" onDelete={onDelete} readOnly={readOnly} />
      <div className="space-y-3 p-3">
        <input
          value={market.name}
          disabled={readOnly}
          onChange={(e) => onChange({ name: e.target.value })}
          className="h-8 w-full rounded-lg border border-line bg-white/5 px-2.5 text-sm font-medium outline-none focus:border-accent/60"
        />
        {!readOnly ? (
          <CardPicker
            title="Link to a card"
            onSelect={(c) => onChange({ cardId: c.id, name: market.name.startsWith("Market ") ? c.title : market.name })}
            onClear={card ? () => onChange({ cardId: null }) : undefined}
            trigger={
              <button className="flex h-7 w-full items-center gap-1.5 rounded-lg border border-dashed border-line px-2 text-xs text-muted hover:text-fg">
                <Icon name="link" size={12} /> {card ? card.title : "Link a location card"}
              </button>
            }
          />
        ) : (
          card && <div className="text-xs text-muted">Linked to {card.title}</div>
        )}
        {goods.length === 0 && <p className="text-xs text-muted">Add goods (click the board background) to trade them here.</p>}
        {goods.map((g) => {
          const hist = sim.history[market.id]?.[g.id] ?? [];
          return (
            <div key={g.id} className="rounded-xl border border-line bg-white/[0.03] p-2.5">
              <div className="mb-2 flex items-center gap-1.5">
                <Icon name={g.icon} size={13} style={{ color: g.color }} />
                <span className="flex-1 text-xs font-medium">{g.name}</span>
                <span className="font-mono text-[11px]">{fmt(hist[hist.length - 1] ?? g.basePrice)}</span>
              </div>
              <Sparkline values={hist} color={g.color} width={250} height={30} />
              <div className="mt-2 space-y-1">
                <NumberField label="Starting stock" value={market.stock?.[g.id] ?? 20} onChange={(v) => setMap("stock", g.id, v)} disabled={readOnly} />
                <NumberField label="Supplies / day" value={market.supply?.[g.id] ?? 0} onChange={(v) => setMap("supply", g.id, v)} step={0.5} disabled={readOnly} />
                <NumberField label="Demands / day" value={market.demand?.[g.id] ?? 0} onChange={(v) => setMap("demand", g.id, v)} step={0.5} disabled={readOnly} />
                <div className="flex justify-between text-[11px] text-muted">
                  <span>Stock now</span>
                  <span className="font-mono">{Math.round(sim.stock[market.id]?.[g.id] ?? market.stock?.[g.id] ?? 0)}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function RoutePanel({
  route,
  markets,
  sim,
  goods,
  readOnly,
  onChange,
  onDelete,
}: {
  route: Route;
  markets: Record<string, Market>;
  sim: SimState;
  goods: Good[];
  readOnly: boolean;
  onChange: (p: Partial<Route>) => void;
  onDelete: () => void;
}) {
  const moving = sim.shipments.filter((s) => s.routeId === route.id);
  return (
    <div>
      <PanelHeader icon="route" title={`${markets[route.source]?.name ?? "?"} ↔ ${markets[route.target]?.name ?? "?"}`} onDelete={onDelete} readOnly={readOnly} />
      <div className="space-y-2 p-3">
        <NumberField label="Travel time" value={route.days} onChange={(v) => onChange({ days: Math.max(1, Math.round(v)) })} min={1} max={365} suffix="d" disabled={readOnly} />
        <NumberField label="Risk" value={Math.round(route.risk * 100)} onChange={(v) => onChange({ risk: Math.min(100, v) / 100 })} max={100} suffix="%" disabled={readOnly} />
        <NumberField label="Capacity / good / day" value={route.capacity} onChange={(v) => onChange({ capacity: Math.max(1, Math.round(v)) })} min={1} max={999} disabled={readOnly} />
        <h4 className="pt-2 text-[11px] font-medium tracking-wide text-muted uppercase">In transit ({moving.length})</h4>
        {moving.length === 0 && <p className="text-xs text-muted">No caravans on the road.</p>}
        {moving.slice(0, 30).map((s) => {
          const g = goods.find((x) => x.id === s.goodId);
          return (
            <div key={s.id} className="flex items-center gap-1.5 text-[11px]">
              <Icon name={g?.icon ?? "package"} size={11} style={{ color: g?.color }} />
              <span className="flex-1 truncate">
                {s.qty} {g?.name} → {markets[s.to]?.name}
              </span>
              <span className="font-mono text-muted">{Math.max(0, s.arrives - sim.t)}d</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function GoodsPanel({ goods, sim, readOnly, onAdd, onChange, onRemove }: { goods: Good[]; sim: SimState; readOnly: boolean; onAdd: () => void; onChange: (id: string, p: Partial<Good>) => void; onRemove: (id: string) => void }) {
  return (
    <div>
      <PanelHeader icon="package" title="Goods" readOnly={readOnly} />
      <div className="space-y-2 p-3">
        {goods.map((g) => (
          <div key={g.id} className="rounded-xl border border-line bg-white/[0.03] p-2.5">
            <div className="flex items-center gap-2">
              <ColorPicker
                value={g.color}
                disabled={readOnly}
                onChange={(c) => onChange(g.id, { color: c })}
                trigger={<button type="button" aria-label="Colour" className="h-6 w-6 shrink-0 cursor-pointer rounded border border-line disabled:cursor-default" style={{ background: g.color }} />}
              />
              <input
                value={g.name}
                disabled={readOnly}
                onChange={(e) => onChange(g.id, { name: e.target.value })}
                className="h-7 min-w-0 flex-1 rounded-md bg-transparent px-1 text-sm outline-none hover:bg-white/5 focus:bg-white/5"
              />
              {!readOnly && (
                <button aria-label="Remove good" onClick={() => onRemove(g.id)} className="text-muted hover:text-rose-300">
                  <Icon name="x" size={13} />
                </button>
              )}
            </div>
            <div className="mt-1.5">
              <NumberField label="Base price" value={g.basePrice} onChange={(v) => onChange(g.id, { basePrice: Math.max(0.1, v) })} step={0.5} min={0.1} disabled={readOnly} />
            </div>
          </div>
        ))}
        {!readOnly && (
          <button onClick={onAdd} className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg border border-dashed border-line text-xs text-muted hover:text-fg">
            <Icon name="plus" size={13} /> Add good
          </button>
        )}
        <div className="mt-4 rounded-xl border border-line p-3 text-xs">
          <div className="flex justify-between">
            <span className="text-muted">Delivered</span>
            <span className="font-mono">{Math.round(sim.delivered)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Lost on the road</span>
            <span className="font-mono text-rose-300">{Math.round(sim.lost)}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted">Caravans travelling</span>
            <span className="font-mono">{sim.shipments.length}</span>
          </div>
        </div>
        <p className="text-[11px] leading-relaxed text-muted">
          Markets produce and consume goods every day; prices rise when stock runs short. Traders move goods along a route whenever the price gap beats the
          distance and the risk. Select a market or route to edit it; drag between markets to open a new route.
        </p>
      </div>
    </div>
  );
}
