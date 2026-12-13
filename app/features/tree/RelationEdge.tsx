// Relation edge: line styled by its relationship type (colour) and line style, with a label chip
// that opens the relationship picker. Ends are shifted along the card side (lines sharing a side don't
// stack) and the chip sits where ./overlap.ts finds room on the line.
import { memo, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { BaseEdge, EdgeLabelRenderer, getBezierPath, getSmoothStepPath, getStraightPath, Position, type EdgeProps } from "@xyflow/react";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useElementText } from "~/features/card/translation";
import { DASH } from "~/features/canvas/shared/palette";
import { EpochDot } from "~/features/epochs/EpochPicker";
import { useTemporal } from "~/features/epochs/useTemporal";
import { useT } from "~/i18n/react";
import { formatTemporalRef } from "~/lib/epochs";
import { DEFAULT_REL_COLOR, useTree, type TreeRFEdge } from "./model";
import { RelationshipPicker } from "./RelationshipPicker";

const alongX = (p: Position) => p === Position.Top || p === Position.Bottom;

export function RelationEdge({
  id,
  source,
  target,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
  markerEnd,
}: EdgeProps<TreeRFEdge>) {
  const ctx = useTree();
  const t = useT();
  const et = useElementText();
  const sShift = data?.sourceShift ?? 0;
  const tShift = data?.targetShift ?? 0;
  const sx = sourceX + (alongX(sourcePosition) ? sShift : 0);
  const sy = sourceY + (alongX(sourcePosition) ? 0 : sShift);
  const tx = targetX + (alongX(targetPosition) ? tShift : 0);
  const ty = targetY + (alongX(targetPosition) ? 0 : tShift);
  const params = { sourceX: sx, sourceY: sy, sourcePosition, targetX: tx, targetY: ty, targetPosition };
  const [path, lx, ly] =
    ctx.edgeShape === "step"
      ? getSmoothStepPath({ ...params, borderRadius: 14 })
      : ctx.edgeShape === "straight"
        ? getStraightPath({ sourceX: sx, sourceY: sy, targetX: tx, targetY: ty })
        : getBezierPath(params);
  const item = data?.item;
  const pickerOpen = ctx.pickerEdgeId === id;
  // temporal worlds: the chip carries the periods' colours (since ● label →● until)
  const temporal = useTemporal();
  const since = temporal.active && item?.sinceEpochId ? temporal.index.byId.get(item.sinceEpochId) : undefined;
  const until = temporal.active && item?.untilEpochId ? temporal.index.byId.get(item.untilEpochId) : undefined;
  const sinceText = temporal.active ? formatTemporalRef(item?.sinceEpochId, temporal.index, t.locale) : null;
  const untilText = temporal.active ? formatTemporalRef(item?.untilEpochId, temporal.index, t.locale) : null;
  const dimmed = !!data?.dimmed;
  const showChip = !!item && (!!item.label || pickerOpen || (!!selected && !ctx.readOnly) || !!sinceText || !!untilText);

  // report the line and the chip's size; draw the chip where the board's label layout puts it
  const { labels } = ctx;
  const chipRef = useRef<HTMLDivElement>(null);
  const placed = useSyncExternalStore(labels.subscribe, () => labels.get(id), () => undefined);
  useLayoutEffect(() => {
    const el = chipRef.current;
    if (showChip && el) labels.report(id, path, el.offsetWidth, el.offsetHeight, selected || pickerOpen ? 1 : 0);
    else labels.remove(id);
  });
  useEffect(() => () => labels.remove(id), [labels, id]);

  if (!item) return null;
  const type = ctx.typeOf(item);
  const color = type?.color ?? DEFAULT_REL_COLOR;
  const lineStyle = item.lineStyle ?? type?.lineStyle ?? "solid";
  const from = ctx.nameOf(source);
  const to = ctx.nameOf(target);
  const label = et.text(item, "label");
  const periods = [sinceText && t("views.tree.periodSince", { name: sinceText }), untilText && t("views.tree.periodUntil", { name: untilText })].filter(Boolean).join(" · ");
  const tip =
    (label ? `${from} — ${label} → ${to}${type?.inverseName ? `\n${to} — ${type.inverseName} → ${from}` : ""}` : t("views.tree.setTheRelationship")) +
    (periods ? `\n${periods}` : "") +
    (data?.hasHistory ? "\n(Has timeline phases)" : "");
  const at = placed ?? { x: lx, y: ly };

  return (
    <>
      <BaseEdge
        id={id}
        path={path}
        markerEnd={markerEnd}
        interactionWidth={18}
        style={{
          stroke: color,
          strokeWidth: selected ? 2.7 : 2,
          strokeDasharray: DASH[lineStyle],
          strokeLinecap: "round",
          filter: selected ? "drop-shadow(0 0 4px rgba(196,181,253,.45))" : undefined,
          opacity: dimmed && !selected ? 0.14 : undefined,
          transition: "opacity 200ms",
        }}
      />
      <EdgeLabelRenderer>
        {showChip && (
          <div
            ref={chipRef}
            title={periods || undefined}
            className="nodrag nopan absolute transition-opacity"
            style={{ transform: `translate(-50%, -50%) translate(${at.x}px, ${at.y}px)`, pointerEvents: "all", opacity: dimmed && !selected && !pickerOpen ? 0.3 : undefined }}
          >
            <Popover open={pickerOpen} onOpenChange={(o) => !o && ctx.closePicker()}>
              <PopoverTrigger asChild>
                <button
                  aria-label={tip}
                  onClick={() => {
                    ctx.selectEdge(id);
                    if (!ctx.readOnly) ctx.openPicker(id);
                  }}
                  className={cn(
                    "flex max-w-52 items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium shadow-md light:bg-white",
                    selected || pickerOpen ? "bg-neutral-900" : "bg-neutral-900/95",
                    !item.label && "border-dashed text-muted",
                  )}
                  style={{
                    color: item.label ? (type?.color ?? "var(--tl-text)") : undefined,
                    borderColor: selected || pickerOpen ? "var(--tl-accent, #c4b5fd)" : type ? `color-mix(in oklab, ${type.color} 45%, transparent)` : "rgba(255,255,255,.12)",
                  }}
                >
                  {data?.hasHistory && <Icon name="history" size={10} className="text-accent shrink-0" />}
                  {since ? <EpochDot color={since.color} className="h-1.5 w-1.5" /> : sinceText ? <Icon name="calendar" size={10} className="text-accent shrink-0" /> : null}
                  <Icon name={item.label ? (type?.icon ?? "link") : "plus"} size={11} />
                  <span className="truncate">{label || t("views.tree.relationship")}</span>
                  {(until || untilText) && (
                    <span className="flex shrink-0 items-center gap-0.5 text-muted">
                      <Icon name="arrow-right-to-line" size={10} />
                      {until ? <EpochDot color={until.color} className="h-1.5 w-1.5" /> : <Icon name="calendar" size={10} className="text-accent shrink-0" />}
                    </span>
                  )}
                </button>
              </PopoverTrigger>
              {pickerOpen && !ctx.readOnly && (
                <PopoverContent side="bottom" align="center" className="w-80 p-0" onCloseAutoFocus={(e) => e.preventDefault()}>
                  <RelationshipPicker edge={item} from={from} to={to} onDone={ctx.closePicker} />
                </PopoverContent>
              )}
            </Popover>
          </div>
        )}
      </EdgeLabelRenderer>
    </>
  );
}

export const treeEdgeTypes = { relation: memo(RelationEdge) };
