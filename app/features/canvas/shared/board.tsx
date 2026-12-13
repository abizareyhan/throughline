// Shared building blocks for the React Flow boards (canvas + relation trees):
// per-user viewport, presence cursors, ink layer + pen/eraser input, toolbar buttons, zoom controls.
import { ViewportPortal, useReactFlow, useViewport, type Viewport } from "@xyflow/react";
import { forwardRef, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { nanoid } from "nanoid";
import { usePresence, type CollabHandle } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { Kbd } from "~/components/ui/Input";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { distanceToStroke, strokeBounds, strokePath, type Stroke, type StrokePoint } from "./freehand";

// ─── Per-user viewport (localStorage, never shared data) ────────────────────

export function readStoredViewport(key: string): Viewport | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(key);
    const v = raw ? JSON.parse(raw) : null;
    return v && Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.zoom) ? v : null;
  } catch {
    return null;
  }
}

export function useStoredViewport(key: string, enabled = true) {
  const [initial] = useState(() => (enabled ? readStoredViewport(key) : null));
  const save = useCallback(
    (v: Viewport) => {
      if (!enabled) return;
      try {
        localStorage.setItem(key, JSON.stringify({ x: Math.round(v.x), y: Math.round(v.y), zoom: Math.round(v.zoom * 1000) / 1000 }));
      } catch {
        /* ignore */
      }
    },
    [key, enabled],
  );
  return { initial, save };
}

// ─── Presence cursors ───────────────────────────────────────────────────────

/** Broadcast the local pointer (flow coords) through awareness, throttled. */
export function useCursorBroadcast(collab: CollabHandle | null) {
  const rf = useReactFlow();
  const { setLocal } = usePresence(collab);
  const last = useRef(0);
  const onPointerMove = useCallback(
    (e: React.PointerEvent) => {
      const now = performance.now();
      if (now - last.current < 45) return;
      last.current = now;
      const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
      setLocal("cursor", { x: Math.round(p.x), y: Math.round(p.y) });
    },
    [rf, setLocal],
  );
  const onPointerLeave = useCallback(() => setLocal("cursor", null), [setLocal]);
  useEffect(() => () => setLocal("cursor", null), [setLocal]);
  return { onPointerMove, onPointerLeave };
}

/** Remote users' cursors, rendered in flow space but kept at constant screen size. */
export function RemoteCursors({ collab }: { collab: CollabHandle | null }) {
  const { others } = usePresence(collab);
  const { zoom } = useViewport();
  const visible = others.filter((s) => s.cursor && Number.isFinite(s.cursor.x));
  if (!visible.length) return null;
  return (
    <ViewportPortal>
      {visible.map((s) => (
        <div
          key={s.clientId}
          className="pointer-events-none absolute top-0 left-0 z-[1000] transition-transform duration-75 ease-linear"
          style={{ transform: `translate(${s.cursor.x}px, ${s.cursor.y}px) scale(${1 / zoom})`, transformOrigin: "0 0" }}
        >
          <svg width="18" height="18" viewBox="0 0 18 18" className="drop-shadow">
            <path d="M2 2 L16 8 L9.5 9.5 L7 16 Z" fill={s.user?.color ?? "#fff"} stroke="rgba(0,0,0,.55)" strokeWidth="1.2" />
          </svg>
          <span
            className="ml-3 -mt-1 block rounded px-1.5 py-px text-[11px] font-semibold whitespace-nowrap text-neutral-900"
            style={{ background: s.user?.color ?? "#fff" }}
          >
            {s.user?.name}
          </span>
        </div>
      ))}
    </ViewportPortal>
  );
}

// ─── Ink ────────────────────────────────────────────────────────────────────

/** Renders strokes above the nodes in flow coordinates (pointer-transparent). */
export function InkLayer({ strokes, draft }: { strokes: Stroke[]; draft?: Stroke | null }) {
  const paths = useMemo(() => strokes.map((s) => ({ id: s.id, color: s.color, d: strokePath(s.points, s.width) })), [strokes]);
  return (
    <ViewportPortal>
      <svg className="pointer-events-none absolute top-0 left-0 overflow-visible" width={1} height={1} style={{ zIndex: 900 }}>
        {paths.map((p) => (
          <path key={p.id} d={p.d} fill={p.color} />
        ))}
        {draft && <path d={strokePath(draft.points, draft.width)} fill={draft.color} opacity={0.9} />}
      </svg>
    </ViewportPortal>
  );
}

/**
 * Pointer handlers for the pen and eraser. Attach to the element wrapping <ReactFlow>
 * (wheel/pinch still reach React Flow, so you can zoom while drawing).
 */
export function useInk({
  active,
  mode,
  color,
  width,
  strokes,
  onAdd,
  onErase,
  extra,
}: {
  active: boolean;
  mode: "pen" | "eraser";
  color: string;
  width: number;
  strokes: Stroke[];
  onAdd: (s: Stroke) => void;
  onErase: (ids: string[]) => void;
  extra?: Partial<Stroke>;
}) {
  const rf = useReactFlow();
  const [draft, setDraft] = useState<Stroke | null>(null);
  const drawing = useRef<{ points: StrokePoint[]; erased: Set<string> } | null>(null);

  const toFlow = (e: React.PointerEvent): StrokePoint => {
    const p = rf.screenToFlowPosition({ x: e.clientX, y: e.clientY });
    const pressure = e.pointerType === "pen" ? e.pressure || 0.5 : 0.5;
    return [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(pressure * 100) / 100];
  };

  const eraseAt = (pt: StrokePoint) => {
    const tol = 6 / rf.getZoom();
    const hits: string[] = [];
    for (const s of strokes) {
      if (drawing.current?.erased.has(s.id)) continue;
      const b = strokeBounds(s);
      if (pt[0] < b.minX - tol || pt[0] > b.maxX + tol || pt[1] < b.minY - tol || pt[1] > b.maxY + tol) continue;
      if (distanceToStroke(pt[0], pt[1], s) <= s.width / 2 + tol) hits.push(s.id);
    }
    if (hits.length) {
      hits.forEach((h) => drawing.current?.erased.add(h));
      onErase(hits);
    }
  };

  const onPointerDown = (e: React.PointerEvent<HTMLElement>) => {
    if (!active || e.button !== 0) return;
    // let toolbar / panel clicks through
    if ((e.target as HTMLElement).closest("[data-board-ui]")) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const pt = toFlow(e);
    drawing.current = { points: [pt], erased: new Set() };
    if (mode === "pen") setDraft({ id: "draft", points: [pt], color, width, ...extra });
    else eraseAt(pt);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    if (!active || !drawing.current) return;
    const pt = toFlow(e);
    if (mode === "eraser") return eraseAt(pt);
    const pts = drawing.current.points;
    const prev = pts[pts.length - 1];
    if (Math.hypot(pt[0] - prev[0], pt[1] - prev[1]) < 1.2 / rf.getZoom()) return;
    pts.push(pt);
    setDraft({ id: "draft", points: [...pts], color, width, ...extra });
  };

  const onPointerUp = (e: React.PointerEvent<HTMLElement>) => {
    if (!active || !drawing.current) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* ignore */
    }
    const pts = drawing.current.points;
    drawing.current = null;
    setDraft(null);
    if (mode === "pen" && pts.length) onAdd({ id: nanoid(10), points: pts.length === 1 ? [pts[0], pts[0]] : pts, color, width, ...extra });
  };

  return { draft, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp } };
}

// ─── Chrome ────────────────────────────────────────────────────────────────

export const ToolButton = forwardRef<
  HTMLButtonElement,
  React.ButtonHTMLAttributes<HTMLButtonElement> & { icon: string; label: string; shortcut?: string; active?: boolean; side?: "top" | "bottom" | "left" | "right" }
>(function ToolButton({ icon, label, shortcut, active, children, className, side, ...rest }, ref) {
  return (
    <Tooltip
      side={side}
      content={
        <span className="flex items-center gap-1.5">
          {label}
          {shortcut && <Kbd className="border-white/20 text-white/70">{shortcut}</Kbd>}
        </span>
      }
    >
      <button
        ref={ref}
        type="button"
        aria-label={label}
        aria-pressed={active}
        {...rest}
        className={cn(
          "grid h-8 w-8 shrink-0 place-items-center rounded-lg text-fg/75 transition hover:bg-white/10 hover:text-fg disabled:pointer-events-none disabled:opacity-35",
          active && "bg-accent/20 text-accent hover:bg-accent/25 hover:text-accent",
          className,
        )}
      >
        <Icon name={icon} size={16} />
        {children}
      </button>
    </Tooltip>
  );
});

export const ToolDivider = () => <span className="mx-0.5 h-5 w-px shrink-0 bg-line" />;

/** Zoom out · percentage (click = 100%) · zoom in · fit. */
export function ZoomControls({ className }: { className?: string }) {
  const rf = useReactFlow();
  const { zoom } = useViewport();
  const t = useT();
  return (
    <div data-board-ui className={cn("panel flex items-center gap-0.5 rounded-xl p-1 shadow-lg", className)}>
      <ToolButton icon="minus" label={t("views.canvas.zoomOut")} shortcut="-" onClick={() => rf.zoomOut({ duration: 150 })} />
      <Tooltip content={t("views.canvas.resetZoom")}>
        <button onClick={() => rf.zoomTo(1, { duration: 150 })} className="h-8 w-11 rounded-lg text-[11px] font-medium text-fg/75 tabular-nums hover:bg-white/10">
          {Math.round(zoom * 100)}%
        </button>
      </Tooltip>
      <ToolButton icon="plus" label={t("views.canvas.zoomIn")} shortcut="+" onClick={() => rf.zoomIn({ duration: 150 })} />
      <ToolButton icon="scan" label={t("views.canvas.zoomToFit")} shortcut="⇧1" onClick={() => rf.fitView({ duration: 250, padding: 0.2 })} />
    </div>
  );
}

/** True when a keyboard event comes from a text field (shortcuts must not fire). */
export function isTyping(e: { target: EventTarget | null }) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable);
}

export const isMod = (e: { metaKey: boolean; ctrlKey: boolean }) => e.metaKey || e.ctrlKey;
