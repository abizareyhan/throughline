// Element views shared by the image / indoor editor (Leaflet) and the real-world editor (MapLibre).
// Every view is positioned from a `MapView` (screen = coords * s + (ox, oy)); the MapLibre editor
// passes projected screen coordinates with an identity view.
import { useEffect, useMemo, useRef } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useElementText } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { polygonCenter } from "./geometry";
import { DEFAULT_PIN_ICON, fontStack, pinSize, textPx, zoneLabelStyle, type MapPin, type MapText, type MapZone } from "./types";
import type { MapView } from "./useLeafletMap";

export const IDENTITY_VIEW: MapView = { s: 1, ox: 0, oy: 0, anim: false, w: 0, h: 0 };

type TextItem = Parameters<ReturnType<typeof useElementText>["text"]>[0];
const asItem = (el: object | null | undefined) => el as TextItem;

/**
 * `useElementText()` for the typed map elements (pins, zones / rooms, text labels, routes, fixtures, floors):
 * `text()` = what to render in the current content language (fallback: default language); `value`, `placeholder`,
 * `patch` drive inputs (`patch` writes the field, or `i18n[lang][field]` while translating). Structural fields
 * (points, colours, icons…) stay shared by every language. Outside the workspace (published wiki) it is a no-op.
 */
export function useMapText() {
  const et = useElementText();
  return useMemo(
    () => ({
      ...et,
      text: (el: object | null | undefined, field: string) => et.text(asItem(el), field),
      value: (el: object | null | undefined, field: string) => et.value(asItem(el), field),
      placeholder: (el: object | null | undefined, field: string, fallback?: string) => et.placeholder(asItem(el), field, fallback),
      missing: (el: object | null | undefined, field: string) => et.missing(asItem(el), field),
      patch: <T extends object>(el: T, field: string, value: string) => et.patch(asItem(el)!, field, value) as unknown as Partial<T>,
    }),
    [et],
  );
}

export function inkFor(hex: string) {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  return 0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255) > 168 ? "#16161c" : "#ffffff";
}

/** Pointer drag on window; `dx/dy` are client deltas since the previous move. */
export function beginDrag(
  e: { clientX: number; clientY: number },
  onMove: (ev: PointerEvent, dx: number, dy: number) => void,
  onEnd?: (moved: boolean, ev: PointerEvent) => void,
) {
  const sx = e.clientX,
    sy = e.clientY;
  let lx = sx,
    ly = sy,
    moved = false;
  const move = (ev: PointerEvent) => {
    if (!moved && Math.hypot(ev.clientX - sx, ev.clientY - sy) < 3) return;
    moved = true;
    const dx = ev.clientX - lx,
      dy = ev.clientY - ly;
    lx = ev.clientX;
    ly = ev.clientY;
    onMove(ev, dx, dy);
  };
  const up = (ev: PointerEvent) => {
    window.removeEventListener("pointermove", move);
    window.removeEventListener("pointerup", up);
    window.removeEventListener("pointercancel", up);
    onEnd?.(moved, ev);
  };
  window.addEventListener("pointermove", move);
  window.addEventListener("pointerup", up);
  window.addEventListener("pointercancel", up);
}

export function PinMarker({
  pin,
  view,
  selected,
  interactive,
  showLabel,
  cover,
  title,
  onPointerDown,
  onDoubleClick,
  onContextMenu,
  onOpenMap,
}: {
  pin: MapPin;
  view: MapView;
  selected: boolean;
  interactive: boolean;
  showLabel: boolean;
  cover: string | null;
  title: string;
  onPointerDown?: (e: React.PointerEvent) => void;
  onDoubleClick?: (e: React.MouseEvent) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onOpenMap?: (e: React.MouseEvent) => void;
}) {
  const tr = useT();
  const et = useMapText();
  const label = et.text(pin, "label");
  const size = pinSize(pin);
  return (
    <div
      className={cn("tl-za absolute top-0 left-0", pin.hidden && "opacity-60")}
      style={{ transform: `translate(${pin.x * view.s + view.ox}px, ${pin.y * view.s + view.oy}px)`, zIndex: selected ? 6 : 3 }}
    >
      {/* Counter-scaled during Leaflet zoom animations so pins keep their size (no-op elsewhere). */}
      <div className="tl-counter" style={{ transformOrigin: "0 0" }}>
      <div
        onPointerDown={onPointerDown}
        onDoubleClick={onDoubleClick}
        onContextMenu={onContextMenu}
        className={cn(
          "relative -translate-x-1/2 -translate-y-1/2 rounded-full transition-shadow",
          interactive ? "pointer-events-auto cursor-pointer" : "pointer-events-none",
          selected && "ring-2 ring-accent ring-offset-2 ring-offset-black/70",
        )}
        style={{ width: size, height: size }}
      >
        <div
          className="grid h-full w-full place-items-center overflow-hidden rounded-full border-2 shadow-[0_3px_12px_rgba(0,0,0,.55)]"
          style={{ borderColor: pin.color, background: cover ? "#15131b" : pin.color }}
        >
          {cover ? (
            <img src={cover} alt="" draggable={false} className="h-full w-full object-cover" />
          ) : (
            <Icon name={pin.icon || DEFAULT_PIN_ICON} size={Math.round(size * 0.52)} color={inkFor(pin.color)} strokeWidth={2} />
          )}
        </div>
        {pin.childMapId && (
          <button
            type="button"
            aria-label={tr("map.openMap")}
            onPointerDown={(e) => e.stopPropagation()}
            onClick={onOpenMap}
            className="pointer-events-auto absolute -top-1.5 -right-1.5 grid h-[18px] w-[18px] place-items-center rounded-full border border-black/60 bg-neutral-900 text-accent shadow hover:bg-neutral-800"
          >
            <Icon name="map" size={10} />
          </button>
        )}
      </div>
      {showLabel && label && (
        <div
          className="pointer-events-none absolute left-0 max-w-44 truncate text-center text-[12px] leading-tight font-semibold whitespace-nowrap text-white"
          style={{ top: size / 2 + 4, transform: "translateX(-50%)", textShadow: "0 1px 2px #000, 0 0 8px rgba(0,0,0,.85)" }}
        >
          {label}
        </div>
      )}
      </div>
    </div>
  );
}

export function ZoneLabel({ zone, view, center }: { zone: MapZone; view: MapView; center?: { x: number; y: number } }) {
  const et = useMapText();
  const label = et.text(zone, "label");
  if (!label || zone.points.length < 3) return null;
  const c = center ?? polygonCenter(zone.points);
  const ls = zoneLabelStyle(zone);
  return (
    <div
      className="tl-za pointer-events-none absolute top-0 left-0 whitespace-nowrap"
      style={{
        transform: `translate(${c.x * view.s + view.ox}px, ${c.y * view.s + view.oy}px) rotate(${ls.rotation}deg) translate(-50%, -50%)`,
        transformOrigin: "0 0",
        fontFamily: fontStack(ls.font),
        fontSize: ls.size,
        lineHeight: 1.2,
        fontWeight: 600,
        letterSpacing: "0.04em",
        color: ls.color,
        WebkitTextStroke: ls.outlineWidth ? `${ls.outlineWidth}px ${ls.outline}` : undefined,
        paintOrder: "stroke fill",
        opacity: zone.hidden ? 0.6 : 1,
        zIndex: 2,
      }}
    >
      <span className="tl-counter inline-block" style={{ transformOrigin: "50% 50%" }}>
        {label}
      </span>
    </div>
  );
}

export function TextBox({
  t,
  view,
  unit,
  selected,
  editing,
  interactive,
  onPointerDown,
  onDoubleClick,
  onContextMenu,
  onCommit,
  onResize,
  onRotate,
}: {
  t: MapText;
  view: MapView;
  unit: number;
  selected: boolean;
  editing: boolean;
  interactive: boolean;
  onPointerDown?: (e: React.PointerEvent) => void;
  onDoubleClick?: (e: React.MouseEvent) => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onCommit: (text: string) => void;
  onResize?: (e: React.PointerEvent) => void;
  onRotate?: (e: React.PointerEvent) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!editing || !el) return;
    el.focus();
    const r = document.createRange();
    r.selectNodeContents(el);
    const s = window.getSelection();
    s?.removeAllRanges();
    s?.addRange(r);
  }, [editing]);
  const tr = useT();
  const et = useMapText();
  const fs = textPx(t.size, unit);
  const inv = 1 / view.s;
  return (
    <div
      className={cn("tl-za absolute top-0 left-0", interactive || editing ? "pointer-events-auto" : "pointer-events-none", t.hidden && "opacity-60")}
      style={{
        transform: `translate(${t.x * view.s + view.ox}px, ${t.y * view.s + view.oy}px) scale(${view.s}) rotate(${t.rotation || 0}deg) translate(-50%, -50%)`,
        transformOrigin: "0 0",
        zIndex: selected ? 7 : 4,
      }}
      onPointerDown={onPointerDown}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <div
        ref={ref}
        contentEditable={editing}
        suppressContentEditableWarning
        spellCheck={false}
        lang={et.translating ? et.lang : undefined}
        onBlur={editing ? (e) => onCommit(e.currentTarget.innerText) : undefined}
        onKeyDown={
          editing
            ? (e) => {
                e.stopPropagation();
                if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
                  e.preventDefault();
                  e.currentTarget.blur();
                }
              }
            : undefined
        }
        style={{
          fontFamily: fontStack(t.font),
          fontSize: fs,
          lineHeight: 1.15,
          fontWeight: t.bold ? 700 : 500,
          fontStyle: t.italic ? "italic" : "normal",
          color: t.color,
          width: t.w || undefined,
          minHeight: t.h || undefined,
          whiteSpace: t.w ? "pre-wrap" : "pre",
          overflowWrap: "anywhere",
          textAlign: "center",
          padding: `${2 * unit}px ${5 * unit}px`,
          textShadow: `0 0 ${fs * 0.2}px rgba(0,0,0,.6)`,
          outline: selected || editing ? `${1.5 * inv}px ${editing ? "dashed" : "solid"} var(--color-accent)` : undefined,
          outlineOffset: 3 * inv,
          cursor: editing ? "text" : interactive ? "move" : "default",
          userSelect: editing ? "text" : "none",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
        className="rounded-sm"
      >
        {et.text(t, "text")}
      </div>
      {selected && !editing && interactive && (
        <>
          <div
            onPointerDown={onResize}
            aria-label={tr("map.resize")}
            className="absolute right-0 bottom-0 h-3 w-3 cursor-nwse-resize rounded-[3px] border-2 border-accent bg-neutral-950"
            style={{ transform: `translate(50%, 50%) scale(${inv})`, transformOrigin: "50% 50%" }}
          />
          <div className="absolute bottom-full left-1/2 flex flex-col items-center" style={{ transform: `translateX(-50%) scale(${inv})`, transformOrigin: "50% 100%" }}>
            <div onPointerDown={onRotate} aria-label={tr("map.text.rotate")} className="h-3.5 w-3.5 cursor-grab rounded-full border-2 border-accent bg-neutral-950" />
            <div className="h-3 w-px bg-accent" />
          </div>
        </>
      )}
    </div>
  );
}
