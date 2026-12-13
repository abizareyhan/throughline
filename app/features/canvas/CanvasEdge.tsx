// Canvas edge: bezier line with colour, dash style, arrowheads, an editable label chip and a
// constant-size toolbar when it is the only selected edge.
import { BaseEdge, EdgeLabelRenderer, getBezierPath, useStore, type EdgeProps } from "@xyflow/react";
import { useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useElementText } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { DEFAULT_EDGE_COLOR, useCanvas, type CanvasEdgeItem, type CanvasRFEdge, type EdgeStyle } from "./model";
import { DASH, INK_COLORS, Swatches } from "./shared/palette";

export function CanvasEdge({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  markerEnd,
  markerStart,
}: EdgeProps<CanvasRFEdge>) {
  const ctx = useCanvas();
  const et = useElementText();
  const [path, lx, ly] = getBezierPath({ sourceX, sourceY, sourcePosition, targetX, targetY, targetPosition });
  const item = data?.item;
  if (!item) return null;
  const color = item.color ?? DEFAULT_EDGE_COLOR;
  const editing = ctx.editingId === id;
  const showBar = !!selected && !ctx.readOnly && ctx.selectedEdges === 1 && !editing;

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        markerStart={markerStart}
        interactionWidth={18}
        style={{
          stroke: color,
          strokeWidth: selected ? 2.4 : 1.7,
          strokeDasharray: DASH[item.style ?? "solid"],
          strokeLinecap: "round",
          filter: selected ? "drop-shadow(0 0 4px rgba(196,181,253,.45))" : undefined,
        }}
      />
      <EdgeLabelRenderer>
        {(editing || et.text(item, "label")) && (
          <div
            className="nodrag nopan absolute"
            style={{ transform: `translate(-50%, -50%) translate(${lx}px, ${ly}px)`, pointerEvents: "all" }}
          >
            {editing ? (
              <LabelInput item={item} />
            ) : (
              <button
                onClick={() => ctx.selectEdge(id)}
                onDoubleClick={() => !ctx.readOnly && ctx.setEditingId(id)}
                className={cn(
                  "max-w-56 truncate rounded-full border px-2.5 py-0.5 text-[11px] font-medium shadow-lg backdrop-blur light:bg-white/90",
                  selected ? "border-accent/60 bg-neutral-900/95" : "border-white/10 bg-neutral-900/85",
                )}
                style={{ color: item.color ?? "var(--tl-text)" }}
              >
                {et.text(item, "label")}
              </button>
            )}
          </div>
        )}
        {showBar && <EdgeBar x={lx} y={ly} item={item} />}
      </EdgeLabelRenderer>
    </>
  );
}

function LabelInput({ item }: { item: CanvasEdgeItem }) {
  const ctx = useCanvas();
  const t = useT();
  const et = useElementText();
  const current = et.value(item, "label");
  const [v, setV] = useState(current);
  const commit = () => {
    ctx.setEditingId(null);
    if (v.trim() === current) return;
    ctx.updateEdge(item.id, et.translating ? et.patch(item, "label", v.trim()) : { label: v.trim() || undefined });
  };
  return (
    <input
      autoFocus
      value={v}
      lang={et.lang}
      placeholder={et.placeholder(item, "label", t("views.canvas.labelPlaceholder"))}
      onChange={(e) => setV(e.target.value)}
      onBlur={commit}
      onFocus={(e) => e.currentTarget.select()}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
      }}
      className="h-6 w-40 rounded-full border border-accent/60 bg-neutral-900/95 px-2.5 text-center text-[11px] text-fg outline-none light:bg-white/95"
    />
  );
}

const barBtn = "grid h-7 min-w-7 place-items-center rounded-lg px-1 text-fg/75 hover:bg-white/10 hover:text-fg";
const LINE_KEY = { solid: "views.canvas.solidLine", dashed: "views.canvas.dashedLine", dotted: "views.canvas.dottedLine" } as const satisfies Record<EdgeStyle, string>;

function EdgeBar({ x, y, item }: { x: number; y: number; item: CanvasEdgeItem }) {
  const ctx = useCanvas();
  const t = useT();
  const zoom = useStore((s) => s.transform[2]);
  const style = item.style ?? "solid";
  const arrow = item.arrow ?? "end";
  return (
    <div
      data-board-ui
      className="nodrag nopan panel-raised absolute top-0 left-0 flex items-center gap-1 rounded-xl p-1 whitespace-nowrap shadow-2xl"
      style={{ transform: `translate(${x}px, ${y}px) scale(${1 / zoom}) translate(-50%, 20px)`, transformOrigin: "0 0", pointerEvents: "all" }}
    >
      <Swatches colors={INK_COLORS} value={item.color} onChange={(c) => ctx.updateEdge(item.id, { color: c })} size={15} />
      <span className="mx-0.5 h-5 w-px bg-line" />
      {(["solid", "dashed", "dotted"] as EdgeStyle[]).map((s) => (
        <button key={s} aria-label={t(LINE_KEY[s])} onClick={() => ctx.updateEdge(item.id, { style: s })} className={cn(barBtn, style === s && "bg-accent/20 text-accent")}>
          <svg width="20" height="8" aria-hidden>
            <line x1="2" y1="4" x2="18" y2="4" stroke="currentColor" strokeWidth="2" strokeDasharray={DASH[s]} strokeLinecap="round" />
          </svg>
        </button>
      ))}
      <span className="mx-0.5 h-5 w-px bg-line" />
      {(
        [
          ["none", "minus", "views.canvas.noArrows"],
          ["end", "move-right", "views.canvas.arrowAtEnd"],
          ["both", "move-horizontal", "views.canvas.arrowsBothEnds"],
        ] as const
      ).map(([a, icon, label]) => (
        <button key={a} aria-label={t(label)} onClick={() => ctx.updateEdge(item.id, { arrow: a })} className={cn(barBtn, arrow === a && "bg-accent/20 text-accent")}>
          <Icon name={icon} size={15} />
        </button>
      ))}
      <span className="mx-0.5 h-5 w-px bg-line" />
      <button aria-label={t("views.canvas.editLabel")} onClick={() => ctx.setEditingId(item.id)} className={barBtn}>
        <Icon name="type" size={15} />
      </button>
      <button aria-label={t("views.canvas.deleteConnection")} onClick={() => ctx.removeEdges([item.id])} className={cn(barBtn, "hover:text-rose-300")}>
        <Icon name="trash" size={15} />
      </button>
    </div>
  );
}

export const canvasEdgeTypes = { canvas: CanvasEdge };
