// Time slider (temporal worlds) for the world graph and relation trees: scrub or play through the world's
// periods. Positions are fractional years (app/lib/epochs.ts); the graph fades relationships in and out as
// they start and end, a tree dims the ones that don't hold.
// `onScrub` fires continuously (drag, playback); `onCommit` once a position settles (release, pause).
//
// It reads as a ruler: the periods as thin rules with their names above, a tick scale below, and a playhead
// you drag anywhere along it. Drags snap to period starts. The ruler zooms (pinch / Ctrl-⌘ + scroll, or the
// zoom buttons) to a window of the whole range; while zoomed, a scrollbar in the bottom padding shows where
// the window is and drags it along, a sideways scroll pans, and playback follows the playhead in the centre.
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { epochRangeText, epochsAt, formatEpochDate, monthName, posToDate, unitOf, type EpochIndex } from "~/lib/epochs";
import type { TemporalGranularity } from "~/lib/types";

/** Playback speeds are offered by how long they take to cross the ruler (seconds), then rounded to a
 *  readable rate, so a decade and a millennium both get sensible choices, and they follow the zoom. */
const CROSSING_SECONDS = [48, 24, 6, 3];
/** "Auto" crosses the ruler in this many seconds. */
const AUTO_SECONDS = 12;
/** Zoomed playback: how quickly (ms, time constant) the window closes the gap to a centred playhead. */
const FOLLOW_MS = 160;

/** Round a rate (years per second) to one that reads well: 1-2-5 years, or a few months or days. */
function niceRate(y: number) {
  const pick = (opts: number[], v: number) => opts.reduce((a, b) => (Math.abs(Math.log(b / v)) < Math.abs(Math.log(a / v)) ? b : a));
  if (y >= 1) {
    const p = 10 ** Math.floor(Math.log10(y));
    return pick([1, 2, 5, 10], y / p) * p;
  }
  if (y * 12 >= 0.75) return pick([1, 2, 3, 6, 12], y * 12) / 12;
  return pick([1, 2, 3, 7, 14], Math.max(1, y * 372)) / 372;
}
const TICK_STEPS = [1 / 12, 2 / 12, 3 / 12, 6 / 12, 1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2500, 5000, 10000];
/** Pixels within which a drag snaps to a period's start. */
const SNAP_PX = 6;

/** Labelled major ticks (≤ 7) plus unlabelled minor ones between them. */
function ruler(min: number, max: number, locale: string) {
  const step = TICK_STEPS.find((s) => (max - min) / s <= 7) ?? 10000;
  const sub = step < 1 ? Math.round(step * 12) : [2, 20, 200, 2000].includes(step) ? 4 : 5;
  const minor = step / sub;
  const major: Array<{ v: number; text: string }> = [];
  const minors: number[] = [];
  for (let k = Math.ceil(min / minor - 1e-9); k * minor <= max + 1e-9 && minors.length < 120; k++) {
    const v = k * minor;
    if (Math.abs(v / step - Math.round(v / step)) < 1e-6) {
      const d = posToDate(v, step < 1 ? "month" : "year");
      major.push({ v, text: step < 1 && d.month !== 1 ? monthName(d.month!, locale) : String(d.year) });
    } else minors.push(v);
  }
  return { major, minors };
}

/** Periods packed into as few rows as possible (a row per overlap). */
function lanes(index: EpochIndex, min: number, max: number) {
  const ends: number[] = [];
  const out = index.list.map((e) => {
    const span = index.spans.get(e.id)!;
    const start = Math.max(min, span.start);
    const end = Math.min(max, span.end);
    let lane = ends.findIndex((x) => x <= start + 1e-9);
    if (lane < 0) lane = ends.push(end) - 1;
    else ends[lane] = end;
    return { e, start, end, lane };
  });
  return { bands: out.filter((b) => b.end > b.start), count: Math.max(1, ends.length) };
}

export function TimeSlider({
  index,
  granularity,
  bounds,
  value,
  onScrub,
  onCommit,
  onBusyChange,
  speed,
  onSpeedChange,
  compact,
}: {
  index: EpochIndex;
  granularity: TemporalGranularity;
  /** First and last moments of the periods (timeBounds). */
  bounds: { min: number; max: number };
  /** null = all time (no filtering). */
  value: number | null;
  onScrub: (pos: number) => void;
  onCommit: (pos: number | null) => void;
  /** Dragging or playing (the graph keeps redrawing meanwhile). */
  onBusyChange?: (busy: boolean) => void;
  /** Years per second; 0 = auto (the whole range in ~12 s). */
  speed: number;
  onSpeedChange: (yearsPerSecond: number) => void;
  compact?: boolean;
}) {
  const t = useT();
  const unit = unitOf(granularity);
  const pad = Math.max(unit, (bounds.max - bounds.min) * 0.03);
  const min = bounds.min - pad;
  const max = bounds.max + pad;
  const span = max - min;
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  /** Pointer x over the ruler: kept in pixels, so the hover readout stays under the cursor while the ruler zooms or pans. */
  const [hoverX, setHoverX] = useState<number | null>(null);
  /** Zoomed window of the range (null = all of it). */
  const [view, setView] = useState<{ a: number; b: number } | null>(null);
  const posRef = useRef(value);
  posRef.current = value;
  const cbs = useRef({ onScrub, onCommit, onBusyChange });
  cbs.current = { onScrub, onCommit, onBusyChange };
  const trackRef = useRef<HTMLDivElement>(null);
  const [trackW, setTrackW] = useState(0);
  useEffect(() => {
    const el = trackRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setTrackW(el.clientWidth));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => cbs.current.onBusyChange?.(playing || dragging), [playing, dragging]);


  const clampPos = (p: number) => Math.min(max, Math.max(min, p));
  const jump = (p: number) => {
    const v = clampPos(p);
    cbs.current.onScrub(v);
    cbs.current.onCommit(v);
    reveal(v);
  };
  const togglePlay = () => {
    if (!playing) return setPlaying(true);
    setPlaying(false);
    if (posRef.current != null) cbs.current.onCommit(posRef.current);
  };
  const showAll = () => {
    setPlaying(false);
    cbs.current.onCommit(null);
  };

  const starts = useMemo(() => index.list.map((e) => index.spans.get(e.id)!.start).filter(Number.isFinite), [index]);
  const prevStart = value == null ? undefined : [...starts].reverse().find((s) => s < value - 1e-6);
  const nextStart = starts.find((s) => value == null || s > value + 1e-6);
  const here = value == null ? [] : epochsAt(index, value);
  const activeSet = new Set(here.map((e) => e.id));
  const dateText = (v: number) => formatEpochDate(posToDate(v, granularity), t.locale);

  // ─── Zoom window ──────────────────────────────────────────────────────
  // `win` holds where the window is headed (set synchronously, so a burst of wheel events or clicks
  // compounds). Clicks and keys glide there; wheel and drags follow the pointer directly.
  const minWindow = Math.min(span, Math.max(unit * 3, granularity === "year" ? 3 : 0.25));
  const va = view ? Math.max(min, view.a) : min;
  const vb = view ? Math.min(max, view.b) : max;
  const vspan = vb - va || 1;
  const zoomed = vspan < span - 1e-9;
  const win = useRef({ a: va, b: vb });
  const glide = useRef(0);
  if (!glide.current) win.current = { a: va, b: vb };
  useEffect(() => () => cancelAnimationFrame(glide.current), []);
  const setWindow = (a: number, b: number, animate = false) => {
    const w = Math.min(span, Math.max(minWindow, b - a));
    const from = Math.min(max - w, Math.max(min, a));
    const to = { a: from, b: from + w };
    const full = w >= span - 1e-9;
    cancelAnimationFrame(glide.current);
    glide.current = 0;
    const start = { a: va, b: vb };
    win.current = to;
    if (!animate || (Math.abs(start.a - to.a) < 1e-9 && Math.abs(start.b - to.b) < 1e-9)) return setView(full ? null : to);
    const t0 = performance.now();
    const step = (now: number) => {
      const k = Math.min(1, (now - t0) / 220);
      const e = 1 - (1 - k) ** 3;
      if (k >= 1) {
        glide.current = 0;
        return setView(full ? null : to);
      }
      setView({ a: start.a + (to.a - start.a) * e, b: start.b + (to.b - start.b) * e });
      glide.current = requestAnimationFrame(step);
    };
    glide.current = requestAnimationFrame(step);
  };
  const zoomBy = (factor: number, anchor?: number, animate = true) => {
    const { a, b } = win.current;
    const w = b - a;
    const at = anchor ?? (value != null && value >= a && value <= b ? value : (a + b) / 2);
    const k = (at - a) / w;
    setWindow(at - k * w * factor, at - k * w * factor + w * factor, animate);
  };
  const showWhole = () => setWindow(min, max, true);
  const panBy = (dv: number) => setWindow(win.current.a + dv, win.current.b + dv);
  /** Bring a position into view, keeping the zoom (`lead` = where it lands, 0 = left edge). */
  const reveal = (v: number, lead = 0.5) => {
    const { a, b } = win.current;
    if (b - a >= span - 1e-9 || (v >= a && v <= b)) return;
    setWindow(v - (b - a) * lead, v - (b - a) * lead + (b - a), true);
  };
  // Speeds follow the ruler: "auto" crosses what's in view in AUTO_SECONDS, the others in CROSSING_SECONDS.
  const yps = speed > 0 ? speed : vspan / AUTO_SECONDS;
  // (a speed picked at another zoom stays listed, so the current choice always shows its check)
  const speedOptions = useMemo(
    () => [...new Set([...CROSSING_SECONDS.map((sec) => niceRate(vspan / sec)), ...(speed > 0 ? [speed] : [])])].sort((a, b) => a - b),
    [vspan, speed],
  );

  // playback: advance by `yps` per second; stops (and commits) at the end
  useEffect(() => {
    if (!playing) return;
    let raf = 0;
    let last = performance.now();
    let p = posRef.current == null || posRef.current >= max - 1e-9 ? min : posRef.current;
    const tick = (now: number) => {
      const prev = p;
      p = Math.min(max, p + ((now - last) / 1000) * yps);
      followRef.current(prev, p, now - last);
      last = now;
      cbs.current.onScrub(p);
      if (p >= max) {
        setPlaying(false);
        cbs.current.onCommit(p);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [playing, yps, min, max]);

  // Zoomed playback keeps the playhead centred. It runs inside the playback frame (so the window and the playhead
  // land in the same render, never a frame apart), and whatever gap there is between the playhead and the centre
  // decays over time rather than per frame: a playhead that starts off-centre glides in, then the window moves
  // in lockstep with it. Near either end the window can't scroll further and the playhead runs on to the end.
  const followRef = useRef((_prev: number, _next: number, _dt: number) => {});
  followRef.current = (prev, next, dt) => {
    const { a, b } = win.current;
    const w = b - a;
    if (w >= span - 1e-9) return;
    const gap = (prev - (a + b) / 2) * Math.exp(-dt / FOLLOW_MS);
    const centre = next - (Math.abs(gap) < w * 1e-4 ? 0 : gap);
    setWindow(centre - w / 2, centre + w / 2);
  };

  const scale = useMemo(() => ruler(va, vb, t.locale), [va, vb, t.locale]);
  const { bands, count: laneCount } = useMemo(() => lanes(index, min, max), [index, min, max]);
  const pct = (v: number) => ((v - va) / vspan) * 100;
  const fullPct = (v: number) => ((v - min) / span) * 100;
  const inView = (v: number) => v >= va - 1e-9 && v <= vb + 1e-9;

  // Pointer → position (snapping to a nearby period start).
  const posAt = (clientX: number) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (!r || !r.width) return va;
    const v = va + Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * vspan;
    const near = starts.find((s) => Math.abs(s - v) * (r.width / vspan) <= SNAP_PX);
    return near ?? v;
  };

  // Wheel over the slider: pinch or Ctrl/⌘ + scroll zooms around the pointer; a sideways scroll (or Shift +
  // scroll) pans while zoomed. Anything else is left to the page. Native, so it can stop browser zoom.
  const rootRef = useRef<HTMLDivElement>(null);
  const onWheelRef = useRef<(e: WheelEvent) => void>(() => {});
  onWheelRef.current = (e) => {
    const r = trackRef.current?.getBoundingClientRect();
    if (compact || !r?.width) return;
    const { a, b } = win.current;
    if (e.ctrlKey || e.metaKey) {
      e.preventDefault();
      e.stopPropagation();
      const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
      zoomBy(Math.exp(Math.max(-50, Math.min(50, e.deltaY)) * 0.01), a + x * (b - a), false);
    } else if (b - a < span - 1e-9 && (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY))) {
      e.preventDefault();
      e.stopPropagation();
      panBy(((e.deltaX || e.deltaY) / r.width) * (b - a));
    }
  };
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const h = (e: WheelEvent) => onWheelRef.current(e);
    el.addEventListener("wheel", h, { passive: false });
    return () => el.removeEventListener("wheel", h);
  }, []);
  const endDrag = () => {
    if (!dragging) return;
    setDragging(false);
    cbs.current.onCommit(posRef.current);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const step = unit * (e.shiftKey ? 10 : 1);
    const cur = value ?? min;
    const next =
      e.key === "ArrowRight" || e.key === "ArrowUp"
        ? cur + step
        : e.key === "ArrowLeft" || e.key === "ArrowDown"
          ? cur - step
          : e.key === "PageUp"
            ? cur + step * 10
            : e.key === "PageDown"
              ? cur - step * 10
              : e.key === "Home"
                ? min
                : e.key === "End"
                  ? max
                  : null;
    const zoomKey = e.key === "+" || e.key === "=" ? 0.5 : e.key === "-" || e.key === "_" ? 2 : e.key === "0" ? Infinity : null;
    if (zoomKey != null && !compact) {
      e.preventDefault();
      e.stopPropagation();
      return zoomKey === Infinity ? showWhole() : zoomBy(zoomKey);
    }
    if (e.key === "Escape" && value != null) {
      e.preventDefault();
      e.stopPropagation();
      return showAll();
    }
    if (next == null) return;
    e.preventDefault();
    e.stopPropagation();
    setPlaying(false);
    jump(next);
  };

  const hover = hoverX == null || dragging ? null : posAt(hoverX);
  const hoverPct = hover == null ? 0 : pct(hover);

  const speedLabel = (s: number) =>
    s <= 0
      ? t("views.graph.speedAuto")
      : s >= 1
        ? t("views.graph.speedYears", { n: s })
        : s >= 1 / 12 - 1e-9
          ? t("views.graph.speedMonths", { n: Math.round(s * 12) })
          : t("views.graph.speedDays", { n: Math.round(s * 372) });

  const iconBtn = "grid h-7 w-7 shrink-0 place-items-center rounded-full text-muted transition hover:bg-fg/8 hover:text-fg disabled:pointer-events-none disabled:opacity-30";
  const playBtn = (
    <Tooltip content={playing ? t("views.graph.pause") : t("views.graph.play")}>
      <button
        aria-label={playing ? t("views.graph.pause") : t("views.graph.play")}
        onClick={togglePlay}
        className={cn("grid shrink-0 place-items-center rounded-full bg-fg text-surface transition hover:opacity-85", compact ? "h-6 w-6" : "h-7 w-7")}
      >
        <Icon name={playing ? "pause" : "play"} size={compact ? 11 : 12} fill="currentColor" strokeWidth={0} className={playing ? "" : "translate-x-[1px]"} />
      </button>
    </Tooltip>
  );

  // Lane geometry: a name line above a thin rule (names dropped in compact mode).
  const LABEL_H = compact ? 0 : 13;
  const RULE_H = compact ? 2 : 3;
  const LANE_H = LABEL_H + RULE_H + (compact ? 3 : 6);
  const lanesH = laneCount * LANE_H;
  const RULER_H = compact ? 6 : 22;

  const track = (
    <div
      ref={trackRef}
      role="slider"
      tabIndex={0}
      aria-label={t("views.graph.timePosition")}
      aria-valuemin={va}
      aria-valuemax={vb}
      aria-valuenow={value ?? min}
      aria-valuetext={value == null ? t("views.graph.allTime") : dateText(value)}
      onKeyDown={onKeyDown}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        setPlaying(false);
        setDragging(true);
        setHoverX(null);
        cbs.current.onScrub(posAt(e.clientX));
      }}
      onPointerMove={(e) => {
        if (dragging) cbs.current.onScrub(posAt(e.clientX));
        else if (e.pointerType === "mouse") setHoverX(e.clientX);
      }}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onLostPointerCapture={endDrag}
      onPointerLeave={() => setHoverX(null)}
      className={cn(
        "relative cursor-ew-resize touch-none rounded-sm outline-none select-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-4 focus-visible:ring-offset-surface",
        compact ? "min-w-0 flex-1" : "w-full",
      )}
      style={{ height: lanesH + RULER_H }}
    >
      {/* periods */}
      {bands.map(({ e, start: s0, end: e0, lane }) => {
        if (e0 <= va || s0 >= vb) return null;
        const start = Math.max(s0, va);
        const end = Math.min(e0, vb);
        const on = value == null || activeSet.has(e.id);
        return (
          <div
            key={e.id}
            title={`${e.name} · ${epochRangeText(e, t.locale)}`}
            className="absolute transition-opacity duration-200"
            style={{ left: `${pct(start)}%`, width: `${pct(end) - pct(start)}%`, top: lane * LANE_H, height: LABEL_H + RULE_H, opacity: on ? 1 : 0.35 }}
          >
            {/* a name needs room for a few letters; shorter periods keep just their rule (and tooltip) */}
            {!compact && ((pct(end) - pct(start)) / 100) * trackW >= 44 && (
              <div className={cn("truncate pr-1.5 text-[10.5px] leading-[13px]", value != null && on ? "font-medium text-fg" : "text-fg/65")}>{e.name}</div>
            )}
            <div className="absolute inset-x-0 bottom-0 rounded-full" style={{ height: RULE_H, background: e.color }} />
          </div>
        );
      })}

      {/* scale */}
      <div className="absolute inset-x-0" style={{ top: lanesH }}>
        <div className="h-px bg-line" />
        {scale.minors.map((v) => (
          <span key={v} className="absolute top-0 h-1 w-px bg-fg/15" style={{ left: `${pct(v)}%` }} />
        ))}
        {scale.major.map((tk) => (
          <span key={tk.v} className="absolute top-0 flex -translate-x-1/2 flex-col items-center" style={{ left: `${pct(tk.v)}%` }}>
            <span className={cn("w-px bg-fg/35", compact ? "h-1.5" : "h-2")} />
            {!compact && <span className="mt-0.5 text-[10px] leading-none text-muted tabular-nums">{tk.text}</span>}
          </span>
        ))}
      </div>

      {/* hover ghost */}
      {hover != null && (
        <div className="pointer-events-none absolute inset-y-0 w-px bg-fg/25" style={{ left: `${hoverPct}%` }}>
          {!compact && (
            // near an end, the readout hangs inward instead of past the slider's edge
            <span
              className={cn(
                "absolute bottom-0 rounded bg-fg",
                hoverPct < 6 ? "left-0" : hoverPct > 94 ? "right-0" : "left-1/2 -translate-x-1/2",
              )}
            >
              <span className="block px-1 py-px text-[10px] leading-tight font-medium whitespace-nowrap text-surface tabular-nums">{dateText(hover)}</span>
            </span>
          )}
        </div>
      )}

      {/* playhead, or a way back to it when the window has moved away */}
      {value != null && !inView(value) && (
        <button
          onPointerDown={(e) => e.stopPropagation()}
          onClick={() => reveal(value)}
          aria-label={t("views.graph.backToPlayhead", { date: dateText(value) })}
          className={cn(
            "absolute z-10 flex h-[18px] items-center gap-0.5 rounded-full bg-accent pr-1.5 pl-1 text-[10px] font-medium text-[var(--tl-on-accent)] tabular-nums shadow-sm",
            value < va ? "left-0" : "right-0 flex-row-reverse pr-1 pl-1.5",
          )}
          style={{ top: lanesH - 9 }}
        >
          <Icon name={value < va ? "chevron-left" : "chevron-right"} size={11} />
          {dateText(value)}
        </button>
      )}
      {value != null && inView(value) && (
        <div className="pointer-events-none absolute inset-y-0 -ml-px w-0.5 rounded-full bg-accent" style={{ left: `${pct(value)}%`, top: compact ? -3 : -4, bottom: compact ? -1 : 8 }}>
          <span className={cn("absolute left-1/2 -translate-x-1/2 rounded-full bg-accent ring-2 ring-surface", compact ? "-top-0.5 h-2 w-2" : "-top-1 h-2.5 w-2.5")} />
        </div>
      )}
    </div>
  );

  const miniRef = useRef<HTMLDivElement>(null);
  const miniGrab = useRef<number | null>(null);
  const miniPos = (clientX: number) => {
    const r = miniRef.current?.getBoundingClientRect();
    return r?.width ? min + Math.min(1, Math.max(0, (clientX - r.left) / r.width)) * span : min;
  };
  // A scrollbar in the panel's bottom padding: no extra height, and it only shows while zoomed. Drag the thumb,
  // click the rail to centre the window there, double-click to see everything.
  const overview = (
    <div
      ref={miniRef}
      aria-hidden={!zoomed}
      title={zoomed ? t("views.graph.timeOverview") : undefined}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const v = miniPos(e.clientX);
        // grab the thumb where it was pressed, or centre it on the press
        miniGrab.current = v >= va && v <= vb ? v - va : vspan / 2;
        setWindow(v - miniGrab.current, v - miniGrab.current + vspan, !(v >= va && v <= vb));
      }}
      onPointerMove={(e) => {
        if (miniGrab.current == null) return;
        const v = miniPos(e.clientX);
        const w = win.current.b - win.current.a;
        setWindow(v - miniGrab.current, v - miniGrab.current + w);
      }}
      onPointerUp={() => (miniGrab.current = null)}
      onPointerCancel={() => (miniGrab.current = null)}
      onDoubleClick={showWhole}
      className={cn(
        "group absolute inset-x-4 bottom-0.5 h-2.5 touch-none transition-opacity duration-200 select-none",
        zoomed ? "opacity-100" : "pointer-events-none opacity-0",
      )}
    >
      <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-line" />
      {value != null && <span className="absolute top-1/2 h-2 w-px -translate-y-1/2 bg-accent" style={{ left: `${fullPct(value)}%` }} />}
      <span
        className="absolute top-1/2 h-1 min-w-4 -translate-y-1/2 cursor-grab rounded-full bg-fg/30 transition-[height,background-color] group-hover:h-1.5 group-hover:bg-fg/45 active:cursor-grabbing"
        style={{ left: `${fullPct(va)}%`, width: `${fullPct(vb) - fullPct(va)}%` }}
      />
    </div>
  );

  if (compact) {
    return (
      <div ref={rootRef} data-board-ui className="panel-raised flex items-center gap-2 rounded-[var(--radius-panel)] py-1.5 pr-2.5 pl-1.5">
        {playBtn}
        {track}
        <button
          onClick={showAll}
          disabled={value == null && !playing}
          className="shrink-0 text-[11px] font-medium tabular-nums enabled:hover:text-fg disabled:text-muted"
          aria-label={t("views.graph.showAllTime")}
        >
          {value == null ? t("views.graph.allTime") : dateText(value)}
        </button>
      </div>
    );
  }

  return (
    <div ref={rootRef} data-board-ui className="panel-raised relative rounded-[var(--radius-panel)] px-4 pt-3 pb-3">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex h-6 items-baseline gap-2.5">
            {value != null && <span className="font-heading text-[19px] leading-6 text-fg tabular-nums">{dateText(value)}</span>}
            <span className="min-w-0 truncate text-xs leading-6 text-muted">
              {value == null
                ? t("views.graph.scrubHint")
                : here.length
                  ? here.map((e) => e.name).join(" · ")
                  : t("views.graph.noPeriod")}
            </span>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <Tooltip content={t("views.graph.prevPeriod")}>
            <button aria-label={t("views.graph.prevPeriod")} disabled={prevStart == null} onClick={() => prevStart != null && jump(prevStart)} className={iconBtn}>
              <Icon name="skip-back" size={13} />
            </button>
          </Tooltip>
          {playBtn}
          <Tooltip content={t("views.graph.nextPeriod")}>
            <button aria-label={t("views.graph.nextPeriod")} disabled={nextStart == null} onClick={() => nextStart != null && jump(nextStart)} className={iconBtn}>
              <Icon name="skip-forward" size={13} />
            </button>
          </Tooltip>
          <span className="mx-1.5 h-4 w-px bg-line" aria-hidden />
          <Tooltip content={t("views.graph.timeZoomOut")}>
            <button aria-label={t("views.graph.timeZoomOut")} disabled={!zoomed} onClick={() => zoomBy(2)} className={iconBtn}>
              <Icon name="zoom-out" size={14} />
            </button>
          </Tooltip>
          <Tooltip content={t("views.graph.timeZoomIn")}>
            <button aria-label={t("views.graph.timeZoomIn")} disabled={vspan <= minWindow + 1e-9} onClick={() => zoomBy(0.5)} className={iconBtn}>
              <Icon name="zoom-in" size={14} />
            </button>
          </Tooltip>
          <DropdownMenu>
            <DropdownTrigger asChild>
              <button aria-label={t("views.graph.speed")} className="h-7 shrink-0 rounded-full px-2 text-[11px] text-muted tabular-nums transition hover:bg-fg/8 hover:text-fg">
                {speedLabel(speed)}
              </button>
            </DropdownTrigger>
            <DropdownContent side="top" align="end" className="w-48">
              <DropdownLabel>{t("views.graph.speedTitle")}</DropdownLabel>
              <DropdownItem icon={speed <= 0 ? "check" : "dot"} shortcut={`${AUTO_SECONDS}s`} onSelect={() => onSpeedChange(0)}>
                {t("views.graph.speedAuto")}
              </DropdownItem>
              {speedOptions.map((s) => (
                <DropdownItem key={s} icon={Math.abs(speed - s) < 1e-9 ? "check" : "dot"} shortcut={`${Math.max(1, Math.round(vspan / s))}s`} onSelect={() => onSpeedChange(s)}>
                  {speedLabel(s)}
                </DropdownItem>
              ))}
            </DropdownContent>
          </DropdownMenu>
          <button
            onClick={showAll}
            aria-pressed={value == null && !playing}
            className={cn(
              "h-7 shrink-0 rounded-full px-2.5 text-[11px] font-medium transition",
              value == null && !playing ? "bg-fg/8 text-fg" : "text-muted hover:bg-fg/8 hover:text-fg",
            )}
          >
            {t("views.graph.allTime")}
          </button>
        </div>
      </div>
      <div className="mt-3">{track}</div>
      {overview}
    </div>
  );
}
