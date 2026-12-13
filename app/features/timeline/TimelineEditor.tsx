import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { usePresence, useYCollection, useYMapValue, useYUndo } from "~/collab/client";
import { Checkbox } from "~/components/ui/Checkbox";
import { Icon } from "~/components/ui/Icon";
import { iconExists } from "~/components/ui/icon-catalog";
import { Popover, PopoverAnchor, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useElementText } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { chronological, findEpochForPos, type Epoch } from "~/lib/epochs";
import type { CalendarPreset } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { usePanels } from "~/workspace/panels";
import { Cal, GENERIC, type TLDate, type Unit, UNITS, axisTicks, axisUnit, coarser, parseLooseDate, precisionOf, pxPerUnit } from "./calendar";
import { CardPicker } from "./CardPicker";
import { ItemEditor } from "./ItemEditor";
import { EVENT_PILL_H, EVENT_ROW, PHASE_BAR_H, PHASE_ROW, stackEvents, stackPhases } from "./layout";
import { type TimelineItem, type TimelineLane, blankItem, isPhase } from "./model";
import { TimelineSettings } from "./TimelineSettings";

const MAJOR_H = 24;
const AXIS_H = 30;
const LANE_HEAD = 24;
const PAD = 10;
export const MAIN_LANE_ID = "__main__";
const UNIT_LABEL = { year: "views.timeline.zoomYears", month: "views.timeline.zoomMonths", day: "views.timeline.zoomDays", hour: "views.timeline.zoomHours" } as const satisfies Record<Unit, string>;

interface Track {
  laneId: string | null;
  name: string | null;
  lane: TimelineLane | null;
  top: number;
  lineY: number;
  phasesTop: number;
  height: number;
  events: TimelineItem[];
  phases: TimelineItem[];
  eRows: Map<string, number>;
  pRows: Map<string, number>;
}

interface Drag {
  id: string;
  mode: "move" | "start" | "end";
  x0: number;
  item0: TimelineItem;
  unit: Unit;
  lastN: number;
  moved: boolean;
}

interface View {
  center: number;
  ppy: number;
}

export default function TimelineEditor({ collab, embedded, readOnly, embedConfig, onUpdateEmbedConfig }: DocEditorProps) {
  const ws = useWorkspace();
  const panels = usePanels();
  const t = useT();
  const et = useElementText();
  const items = useYCollection<TimelineItem>(collab, "items");
  const lanesCol = useYCollection<TimelineLane>(collab, "lanes");
  const [calRaw, setCalendar] = useYMapValue<CalendarPreset | null>(collab.data, "calendar", null);
  const [granRaw, setGranularity] = useYMapValue<Unit>(collab.data, "granularity", "year");
  const undo = useYUndo(collab, ["items", "lanes"]);
  const presence = usePresence(collab);
  const cal = useMemo(() => new Cal(calRaw ?? GENERIC), [calRaw]);
  const granularity: Unit = UNITS.includes(granRaw) ? granRaw : "year";

  const rootRef = useRef<HTMLDivElement>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [view, setView] = useState<View | null>(null);
  const viewRef = useRef<View | null>(null);
  viewRef.current = view;
  const [selected, setSelected] = useState<string | null>(null);
  const selectedRef = useRef<string | null>(null);
  selectedRef.current = selected;
  const [hoverX, setHoverX] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const drag = useRef<Drag | null>(null);
  const pan = useRef<{ x0: number; y0: number; center0: number; scroll0: number } | null>(null);
  const lastPresence = useRef(0);

  const minPpy = 1e-5;
  const maxPpy = 160 * cal.hpd * cal.dpy;
  const clampPpy = useCallback((p: number) => Math.min(maxPpy, Math.max(minPpy, p)), [maxPpy]);

  // ─── Size & viewport ──────────────────────────────────────────────────
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const ro = new ResizeObserver(() => setWidth(el.clientWidth));
    ro.observe(el);
    setWidth(el.clientWidth);
    return () => ro.disconnect();
  }, []);

  // ─── Epochs (World Periods) ──────────────────────────────────────────
  const epochSegments = useMemo(() => {
    if (!ws.epochs || !ws.epochs.length) return [];
    const list = chronological(ws.epochs);
    const segments: Array<{ epoch: Epoch; startPos: number; endPos: number; row: number }> = [];

    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.startYear == null) continue;
      const startPos = cal.pos({ year: e.startYear, month: e.startMonth ?? 1, day: e.startDay ?? 1 });
      let endPos: number;
      if (e.endYear != null) {
        endPos = cal.pos({ year: e.endYear, month: e.endMonth ?? 12, day: e.endDay ?? 31 }) + 1 / cal.dpy;
      } else {
        let nextPos = Infinity;
        for (let j = i + 1; j < list.length; j++) {
          if (list[j].startYear != null) {
            const s = cal.pos({ year: list[j].startYear!, month: list[j].startMonth ?? 1, day: list[j].startDay ?? 1 });
            if (s > startPos) {
              nextPos = s;
              break;
            }
          }
        }
        endPos = nextPos === Infinity ? startPos + 10 : nextPos;
      }

      segments.push({
        epoch: e,
        startPos,
        endPos: Math.max(endPos, startPos + 0.05),
        row: 0,
      });
    }

    const rowEnds: number[] = [];
    for (const seg of segments) {
      let placed = false;
      for (let r = 0; r < rowEnds.length; r++) {
        if (rowEnds[r] <= seg.startPos) {
          seg.row = r;
          rowEnds[r] = seg.endPos;
          placed = true;
          break;
        }
      }
      if (!placed) {
        seg.row = rowEnds.length;
        rowEnds.push(seg.endPos);
      }
    }

    return segments;
  }, [ws.epochs, cal]);

  const epochRowCount = useMemo(() => (epochSegments.length ? Math.max(...epochSegments.map((s) => s.row + 1)) : 0), [epochSegments]);
  const EPOCH_ROW_H = 26;
  const epochRibbonH = epochSegments.length > 0 ? epochRowCount * EPOCH_ROW_H + 6 : 0;

  const fit = useCallback(() => {
    const w = rootRef.current?.clientWidth || 800;
    const list = items.items;
    let lo = Infinity;
    let hi = -Infinity;
    for (const it of list) {
      const a = cal.pos(it.start);
      lo = Math.min(lo, a);
      hi = Math.max(hi, a);
      if (isPhase(it) && it.end) hi = Math.max(hi, cal.pos(it.end));
    }
    for (const seg of epochSegments) {
      lo = Math.min(lo, seg.startPos);
      hi = Math.max(hi, seg.endPos);
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return setView({ center: 0, ppy: clampPpy(w / 40) });
    const span = hi - lo || 20;
    setView({ center: (lo + hi) / 2 + span * 0.04, ppy: clampPpy(Math.max(120, w - 220) / (span * 1.12)) });
  }, [items.items, epochSegments, cal, clampPpy]);

  useEffect(() => {
    if (!view && width > 0) fit();
  }, [view, width, fit]);

  const zoomAt = useCallback(
    (mx: number, factor: number) => {
      const v = viewRef.current;
      const w = rootRef.current?.clientWidth || 800;
      if (!v) return;
      const ppy = clampPpy(v.ppy * factor);
      const pos = v.center + (mx - w / 2) / v.ppy;
      const next = { ppy, center: pos - (mx - w / 2) / ppy };
      viewRef.current = next; // several wheel ticks can land before React re-renders
      setView(next);
    },
    [clampPpy],
  );

  // Wheel: pan horizontally; Ctrl/Cmd+wheel zooms at the cursor; Shift+wheel scrolls lanes.
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      const v = viewRef.current;
      if (!v) return;
      if (e.ctrlKey || e.metaKey) {
        e.preventDefault();
        const rect = el.getBoundingClientRect();
        const pinch = e.ctrlKey && Math.abs(e.deltaY) < 40;
        zoomAt(e.clientX - rect.left, Math.exp(-e.deltaY * (pinch ? 0.012 : 0.0018)));
        return;
      }
      if (e.shiftKey) {
        e.preventDefault();
        el.scrollTop += e.deltaY || e.deltaX;
        return;
      }
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (embedded && !horizontal) return; // let the card page scroll
      e.preventDefault();
      const next = { ...v, center: v.center + (horizontal ? e.deltaX : e.deltaY) / v.ppy };
      viewRef.current = next;
      setView(next);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [zoomAt, embedded]);

  // ─── Geometry ─────────────────────────────────────────────────────────
  const w = width || 800;
  const v = view ?? { center: 0, ppy: 20 };
  const xOfPos = (pos: number) => (pos - v.center) * v.ppy + w / 2;
  const xOf = (d: TLDate) => xOfPos(cal.pos(d));
  const posAt = (x: number) => v.center + (x - w / 2) / v.ppy;
  const unitNow = axisUnit(cal, v.ppy);
  const ticks = useMemo(() => axisTicks(cal, posAt(-60), posAt(w + 60), v.ppy), [cal, v.center, v.ppy, w]); // eslint-disable-line react-hooks/exhaustive-deps

  const lanes = useMemo(() => [...lanesCol.items].sort((a, b) => a.sort - b.sort), [lanesCol.items]);
  const visibleLanes = embedConfig?.visibleLanes as string[] | undefined;
  const isFiltered = embedded && Array.isArray(visibleLanes) && visibleLanes.length > 0;

  const tracks = useMemo(() => {
    const laneIds = new Set(lanes.map((l) => l.id));
    const allGroups: Array<{ lane: TimelineLane | null; list: TimelineItem[] }> = [{ lane: null, list: [] }, ...lanes.map((lane) => ({ lane, list: [] as TimelineItem[] }))];
    for (const it of items.items) {
      const g = it.laneId && laneIds.has(it.laneId) ? allGroups.find((x) => x.lane?.id === it.laneId)! : allGroups[0];
      g.list.push(it);
    }

    let groups = allGroups;
    if (isFiltered) {
      const showMain = visibleLanes.includes(MAIN_LANE_ID) || visibleLanes.includes("");
      groups = allGroups.filter((g) => {
        if (g.lane === null) return showMain;
        return visibleLanes.includes(g.lane.id);
      });
      if (groups.length === 0) groups = allGroups;
    }

    const hasMain = groups.some((g) => g.lane === null);

    let top = (embedded ? 0 : 46) + epochRibbonH;
    const out: Track[] = [];
    for (let idx = 0; idx < groups.length; idx++) {
      const { lane, list } = groups[idx];
      const isMain = lane === null;
      const showAxis = isMain || (!hasMain && idx === 0);
      const events = list.filter((i) => !isPhase(i));
      const phases = list.filter((i) => isPhase(i));
      const es = stackEvents(events, (it) => xOf(it.start));
      const ps = stackPhases(phases, (it) => [
        xOf(it.start),
        it.end ? xOf(it.end) : Infinity,
        34 + (et.text(it, "title") || "Untitled").length * 6.6 + (it.end ? cal.formatRange(it.start, it.end).length * 5.4 : 60) + (it.hidden ? 16 : 0),
      ]);
      const head = lane ? LANE_HEAD : MAJOR_H;
      const lineY = top + head + Math.max(1, es.count) * EVENT_ROW + PAD;
      const phasesTop = lineY + (showAxis ? AXIS_H : 8);
      const height = phasesTop + Math.max(1, ps.count) * PHASE_ROW + PAD - top;
      out.push({ laneId: lane?.id ?? null, name: lane?.name ?? null, lane, top, lineY, phasesTop, height, events, phases, eRows: es.rows, pRows: ps.rows });
      top += height;
    }
    return out;
  }, [items.items, lanes, cal, v.center, v.ppy, w, embedded, et, epochRibbonH, isFiltered, visibleLanes]);
  const totalH = tracks.reduce((s, t) => s + t.height, 0) + (embedded ? 0 : 46) + epochRibbonH + 40;

  // ─── Mutations ────────────────────────────────────────────────────────
  const create = (type: TimelineItem["type"], pos: number, laneId: string | null) => {
    if (readOnly) return;
    const start = cal.dateAt(pos, granularity);
    const unit = coarser(unitNow, granularity);
    const end = cal.add(start, unit, Math.max(1, Math.round(140 / pxPerUnit(cal, v.ppy, unit))));
    const it = blankItem(type, start, end, { laneId });
    items.set(it);
    setSelected(it.id);
  };

  const addFromCard = async (cardId: string) => {
    const card = ws.docById.get(cardId);
    let start: TLDate | null = null;
    let from = "";
    try {
      const res = await fetch(`/api/worlds/${ws.world.id}/docs?id=${cardId}`);
      const row = (await res.json())?.doc;
      const prop = ((row?.properties ?? []) as Array<{ kind: string; name: string; value: unknown }>).find((p) => p.kind === "date" && p.value);
      if (prop) {
        start = parseLooseDate(cal, prop.value);
        from = prop.name;
      }
    } catch {
      /* fall back to the view centre */
    }
    const icon = card ? ws.docIcon(card) : "sparkles";
    const trTitle = et.translating ? card?.titles?.[et.lang]?.trim() : undefined;
    const it = blankItem("event", start ?? cal.dateAt(v.center, granularity), null, {
      title: card?.title ?? "New event",
      ...(trTitle ? { i18n: { [et.lang]: { title: trTitle } } } : {}),
      cardIds: [cardId],
      imageUrl: card?.coverUrl ?? null,
      color: card ? ws.docColor(card) : "#a78bfa",
      icon: iconExists(icon) ? icon : "sparkles",
    });
    items.set(it);
    if (start) {
      setView({ ...v, center: cal.pos(start) });
      toast.success(t("views.timeline.placedAt", { date: cal.format(start), prop: from }));
    }
    setSelected(it.id);
  };

  const removeLane = (id: string) =>
    items.transact(() => {
      for (const it of items.items) if (it.laneId === id) items.update(it.id, { laneId: null });
      lanesCol.remove(id);
    });

  // ─── Pointer interaction ──────────────────────────────────────────────
  const localX = (clientX: number) => clientX - (scrollRef.current?.getBoundingClientRect().left ?? 0);

  const onItemPointerDown = (e: React.PointerEvent, it: TimelineItem, mode: Drag["mode"]) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const date = mode === "end" ? (it.end ?? it.start) : it.start;
    drag.current = { id: it.id, mode, x0: e.clientX, item0: it, unit: coarser(unitNow, precisionOf(date)), lastN: 0, moved: false };
  };

  const onPointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    pan.current = { x0: e.clientX, y0: e.clientY, center0: v.center, scroll0: scrollRef.current?.scrollTop ?? 0 };
  };

  const onPointerMove = (e: React.PointerEvent) => {
    const x = localX(e.clientX);
    const now = performance.now();
    if (now - lastPresence.current > 60) {
      lastPresence.current = now;
      presence.setLocal("timelineCursor", { pos: posAt(x) });
    }
    const d = drag.current;
    if (d) {
      const dx = e.clientX - d.x0;
      if (!d.moved && Math.abs(dx) < 3) return;
      d.moved = true;
      if (readOnly) return;
      const n = Math.round(dx / pxPerUnit(cal, v.ppy, d.unit));
      if (n === d.lastN) return;
      d.lastN = n;
      const it = d.item0;
      if (d.mode === "move") items.update(it.id, { start: cal.add(it.start, d.unit, n), ...(it.end ? { end: cal.add(it.end, d.unit, n) } : {}) });
      else if (d.mode === "start") {
        let s = cal.add(it.start, d.unit, n);
        if (it.end && cal.pos(s) > cal.pos(it.end)) s = it.end;
        items.update(it.id, { start: s });
      } else {
        let end = cal.add(it.end ?? it.start, d.unit, n);
        if (cal.pos(end) < cal.pos(it.start)) end = it.start;
        items.update(it.id, { end });
      }
      return;
    }
    const p = pan.current;
    if (p) {
      setView({ ...v, center: p.center0 - (e.clientX - p.x0) / v.ppy });
      if (scrollRef.current) scrollRef.current.scrollTop = p.scroll0 - (e.clientY - p.y0);
      setHoverX(null);
      return;
    }
    setHoverX(x);
  };

  const onPointerUp = () => {
    const d = drag.current;
    if (d && !d.moved) setSelected(d.id);
    drag.current = null;
    pan.current = null;
  };

  const onDoubleClick = (e: React.MouseEvent) => {
    if (readOnly || (e.target as HTMLElement).closest("[data-tl-item]")) return;
    const rect = scrollRef.current!.getBoundingClientRect();
    const y = e.clientY - rect.top + scrollRef.current!.scrollTop;
    const track = tracks.find((t) => y >= t.top && y < t.top + t.height) ?? tracks[0];
    create(y < track.lineY ? "event" : "phase", posAt(e.clientX - rect.left), track.laneId);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT" || (e.target as HTMLElement).isContentEditable) return;
    const mod = e.metaKey || e.ctrlKey;
    if (mod && e.key.toLowerCase() === "z" && !readOnly) {
      e.preventDefault();
      if (e.shiftKey) undo.redo();
      else undo.undo();
    } else if (mod && e.key.toLowerCase() === "y" && !readOnly) {
      e.preventDefault();
      undo.redo();
    } else if ((e.key === "Delete" || e.key === "Backspace") && selected && !readOnly) {
      items.remove(selected);
      setSelected(null);
    } else if (e.key === "Escape") setSelected(null);
    else if (e.key === "=" || e.key === "+") zoomAt(w / 2, 1.5);
    else if (e.key === "-") zoomAt(w / 2, 1 / 1.5);
  };

  const anchorRef = useRef({
    getBoundingClientRect: () =>
      rootRef.current?.querySelector(`[data-tl-item="${selectedRef.current}"]`)?.getBoundingClientRect() ?? new DOMRect(-9999, -9999, 0, 0),
  });
  const selItem = selected ? items.byId[selected] : null;

  const remote = presence.others.filter((s) => typeof s.timelineCursor?.pos === "number");
  const activeHoverEpoch = useMemo(() => (hoverX != null ? findEpochForPos(posAt(hoverX), ws.epochs) : null), [hoverX, ws.epochs, v.center, v.ppy, w]);

  return (
    <div
      ref={rootRef}
      tabIndex={-1}
      onKeyDown={onKeyDown}
      className="relative h-full overflow-hidden outline-none select-none"
      onPointerLeave={() => {
        setHoverX(null);
        presence.setLocal("timelineCursor", null);
      }}
    >
      <div
        ref={scrollRef}
        className="absolute inset-0 overflow-x-hidden overflow-y-auto scrollbar-thin"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onDoubleClick={onDoubleClick}
        style={{ cursor: pan.current ? "grabbing" : "default", touchAction: "none" }}
      >
        <div className="relative" style={{ height: totalH, minHeight: "100%" }}>
          {/* Period background zones */}
          {epochSegments.map((seg) => {
            const x1 = xOfPos(seg.startPos);
            const x2 = xOfPos(seg.endPos);
            if (x2 < -100 || x1 > w + 100) return null;
            return (
              <div
                key={`zone-${seg.epoch.id}`}
                className="pointer-events-none absolute top-0 bottom-0"
                style={{
                  left: x1,
                  width: Math.max(0, x2 - x1),
                  backgroundColor: `${seg.epoch.color}08`,
                  borderLeft: `1px dashed ${seg.epoch.color}35`,
                  borderRight: `1px dashed ${seg.epoch.color}35`,
                }}
              />
            );
          })}

          {/* grid */}
          {ticks.minor.map((t, i) => (
            <div key={`g${i}`} className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/[0.035]" style={{ left: xOfPos(t.pos) }} />
          ))}
          {ticks.major.map((t, i) => (
            <div key={`G${i}`} className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/[0.09]" style={{ left: xOfPos(t.pos) }} />
          ))}

          {/* Period Ribbon Header */}
          {epochSegments.length > 0 && (
            <div
              className="pointer-events-auto absolute inset-x-0 z-[5]"
              style={{
                top: embedded ? 0 : 46,
                height: epochRibbonH,
              }}
            >
              {epochSegments.map((seg) => {
                const x1 = xOfPos(seg.startPos);
                const x2 = xOfPos(seg.endPos);
                if (x2 < -100 || x1 > w + 100) return null;
                const width = Math.max(26, x2 - x1);
                const segTop = seg.row * EPOCH_ROW_H + 2;

                return (
                  <Tooltip
                    key={seg.epoch.id}
                    content={
                      <div className="space-y-0.5 text-xs">
                        <div className="font-semibold" style={{ color: seg.epoch.color }}>
                          {seg.epoch.name}
                        </div>
                        <div className="text-[11px] text-muted">
                          {cal.format({ year: seg.epoch.startYear!, month: seg.epoch.startMonth ?? 1, day: seg.epoch.startDay ?? 1 })}
                          {" — "}
                          {seg.epoch.endYear != null
                            ? cal.format({ year: seg.epoch.endYear, month: seg.epoch.endMonth ?? 12, day: seg.epoch.endDay ?? 31 })
                            : t("worldSettings.epochs.untilNext")}
                        </div>
                        <div className="text-[10px] text-muted/80">Klik untuk zoom ke periode ini</div>
                      </div>
                    }
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const span = Math.max(1, seg.endPos - seg.startPos);
                        const ppy = clampPpy(Math.max(100, w - 180) / (span * 1.15));
                        const center = (seg.startPos + seg.endPos) / 2;
                        viewRef.current = { center, ppy };
                        setView({ center, ppy });
                      }}
                      className="group absolute flex items-center gap-1.5 overflow-hidden rounded-md border px-2 text-left transition-[filter] hover:brightness-125 select-none shadow-sm"
                      style={{
                        left: x1 + 1,
                        width: width - 2,
                        top: segTop,
                        height: 22,
                        backgroundColor: `${seg.epoch.color}20`,
                        borderColor: `${seg.epoch.color}55`,
                        borderLeft: `3px solid ${seg.epoch.color}`,
                        color: seg.epoch.color,
                      }}
                    >
                      <Icon name="history" size={12} className="shrink-0 opacity-80" />
                      <span className="truncate text-[11px] font-semibold tracking-tight text-fg/90 group-hover:text-fg">
                        {seg.epoch.name}
                      </span>
                    </button>
                  </Tooltip>
                );
              })}
            </div>
          )}

          {tracks.map((tr, idx) => {
            const hasMain = tracks.some((t) => !t.laneId);
            const showTicks = !tr.laneId || (!hasMain && idx === 0);
            return (
              <TrackView
                key={tr.laneId ?? "main"}
                tr={tr}
                cal={cal}
                w={w}
                xOf={xOf}
                ticks={showTicks ? ticks : null}
                xOfPos={xOfPos}
                selected={selected}
                readOnly={readOnly}
                onItemPointerDown={onItemPointerDown}
                onRenameLane={(patch) => lanesCol.update(tr.laneId!, patch)}
              />
            );
          })}

          {hoverX != null && !drag.current && (
            <div className="pointer-events-none absolute top-0 bottom-0 w-px bg-accent/30" style={{ left: hoverX }}>
              <span className="absolute flex items-center gap-1 rounded bg-neutral-900/90 px-1.5 py-0.5 text-[10px] whitespace-nowrap text-accent light:bg-white/90" style={{ top: (tracks[0]?.lineY ?? 0) + AXIS_H - 2, left: 4 }}>
                <span>{cal.format(cal.dateAt(posAt(hoverX), unitNow))}</span>
                {activeHoverEpoch && (
                  <span className="font-semibold" style={{ color: activeHoverEpoch.color }}>
                    • {activeHoverEpoch.name}
                  </span>
                )}
              </span>
            </div>
          )}
          {remote.map((s) => (
            <div key={s.clientId} className="pointer-events-none absolute top-0 bottom-0 w-px" style={{ left: xOfPos(s.timelineCursor.pos), background: s.user?.color }}>
              <span className="absolute top-1 left-1 rounded px-1 text-[10px] font-semibold whitespace-nowrap text-neutral-900" style={{ background: s.user?.color }}>
                {s.user?.name}
              </span>
            </div>
          ))}
        </div>
      </div>

      {!items.items.length && !readOnly && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-xs text-muted">
          {t("views.timeline.emptyHint")}
        </div>
      )}

      {/* toolbar */}
      {!embedded && (
        <div className="panel absolute top-2 left-2 z-10 flex h-9 items-center gap-0.5 rounded-xl px-1">
          {!readOnly && (
            <>
              <ToolButton icon="diamond-plus" label={t("views.timeline.addEvent")} onClick={() => create("event", v.center, null)} text={t("views.timeline.event")} />
              <ToolButton icon="between-horizontal-start" label={t("views.timeline.addPhase")} onClick={() => create("phase", v.center, null)} text={t("views.timeline.phase")} />
              <CardPicker
                onPick={addFromCard}
                trigger={
                  <button className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs text-fg/80 hover:bg-white/10 hover:text-fg" aria-label={t("views.timeline.addFromCard")}>
                    <Icon name="file-plus" size={14} /> {t("views.timeline.fromCard")}
                  </button>
                }
              />
              <span className="mx-1 h-4 w-px bg-line" />
              <ToolButton icon="undo-2" label={`${t("common.undo")} (⌘Z)`} onClick={undo.undo} disabled={!undo.canUndo} />
              <ToolButton icon="redo-2" label={`${t("common.redo")} (⌘⇧Z)`} onClick={undo.redo} disabled={!undo.canRedo} />
              <span className="mx-1 h-4 w-px bg-line" />
            </>
          )}
          <button onClick={() => setSettingsOpen(true)} className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs text-fg/80 hover:bg-white/10 hover:text-fg" aria-label={t("views.timeline.settings")}>
            <Icon name="calendar-cog" size={14} />
            <span className="max-w-40 truncate">
              {cal.c.id === "earth" ? t("views.timeline.calendarEarth") : cal.c.id === "generic" ? t("views.timeline.calendarGeneric") : cal.c.name}
            </span>
          </button>
        </div>
      )}

      {/* zoom & embed controls */}
      <div className={cn("panel absolute bottom-2 z-10 flex h-8 items-center gap-0.5 rounded-xl px-1", embedded ? "right-2" : "right-14")}>
        <ToolButton icon="minus" label={t("views.canvas.zoomOut")} onClick={() => zoomAt(w / 2, 1 / 1.6)} />
        <span className="w-14 text-center text-[11px] text-muted">{t(UNIT_LABEL[unitNow])}</span>
        <ToolButton icon="plus" label={t("views.canvas.zoomIn")} onClick={() => zoomAt(w / 2, 1.6)} />
        <ToolButton icon="scan" label={t("views.timeline.fitAll")} onClick={fit} />
        {embedded && onUpdateEmbedConfig && lanes.length > 0 && (
          <LaneFilterMenu
            lanes={lanes}
            visibleLanes={visibleLanes}
            onChange={(next) => onUpdateEmbedConfig({ visibleLanes: next })}
          />
        )}
        {embedded && <ToolButton icon="calendar-cog" label={t("views.timeline.settings")} onClick={() => setSettingsOpen(true)} />}
      </div>

      <Popover open={!!selItem} onOpenChange={(o) => !o && setSelected(null)}>
        <PopoverAnchor virtualRef={anchorRef} />
        {selItem && (
          <PopoverContent
            side="bottom"
            align="start"
            updatePositionStrategy="always"
            collisionPadding={12}
            className="max-h-[min(640px,var(--radix-popover-content-available-height))] overflow-y-auto scrollbar-thin"
            onOpenAutoFocus={(e) => readOnly && e.preventDefault()}
          >
            <ItemEditor
              item={selItem}
              cal={cal}
              lanes={lanes}
              readOnly={readOnly}
              onChange={(patch) => items.update(selItem.id, patch)}
              onDelete={() => {
                items.remove(selItem.id);
                setSelected(null);
              }}
              onOpenCard={(id) => panels.open(id)}
            />
          </PopoverContent>
        )}
      </Popover>

      <TimelineSettings
        open={settingsOpen}
        onOpenChange={setSettingsOpen}
        calendar={cal.c}
        setCalendar={setCalendar}
        granularity={granularity}
        setGranularity={setGranularity}
        lanes={lanes}
        addLane={lanesCol.set}
        updateLane={lanesCol.update}
        removeLane={removeLane}
        readOnly={readOnly}
      />
    </div>
  );
}

function ToolButton({ icon, label, onClick, disabled, text }: { icon: string; label: string; onClick: () => void; disabled?: boolean; text?: string }) {
  return (
    <Tooltip content={label}>
      <button
        aria-label={label}
        onClick={onClick}
        disabled={disabled}
        className={cn("flex h-7 items-center gap-1.5 rounded-lg text-xs text-fg/80 hover:bg-white/10 hover:text-fg disabled:opacity-35", text ? "px-2" : "w-7 justify-center")}
      >
        <Icon name={icon} size={14} />
        {text}
      </button>
    </Tooltip>
  );
}

function TrackView({
  tr,
  cal,
  w,
  xOf,
  xOfPos,
  ticks,
  selected,
  readOnly,
  onItemPointerDown,
  onRenameLane,
}: {
  tr: Track;
  cal: Cal;
  w: number;
  xOf: (d: TLDate) => number;
  xOfPos: (p: number) => number;
  ticks: ReturnType<typeof axisTicks> | null;
  selected: string | null;
  readOnly?: boolean;
  onItemPointerDown: (e: React.PointerEvent, it: TimelineItem, mode: Drag["mode"]) => void;
  onRenameLane: (patch: Partial<TimelineLane>) => void;
}) {
  const t = useT();
  const et = useElementText();
  const isMain = !tr.laneId;
  const showAxis = !!ticks;
  // The period containing the left edge stays pinned so zoomed-in views keep their context.
  const context = showAxis ? [...ticks.major].reverse().find((t) => xOfPos(t.pos) <= 4) : undefined;
  return (
    <>
      {!isMain && (
        <div className="absolute inset-x-0 border-t border-line" style={{ top: tr.top }}>
          <input
            value={readOnly ? et.text(tr.lane, "name") : et.value(tr.lane, "name")}
            placeholder={et.placeholder(tr.lane, "name")}
            lang={et.lang}
            readOnly={readOnly}
            onChange={(e) => tr.lane && onRenameLane(et.patch(tr.lane, "name", e.target.value))}
            onPointerDown={(e) => e.stopPropagation()}
            className="sticky left-0 mt-1 ml-2 h-5 w-40 rounded bg-transparent px-1 text-[11px] font-medium tracking-wide text-muted uppercase outline-none focus:bg-white/10 focus:text-fg"
            aria-label={t("views.timeline.laneName")}
          />
        </div>
      )}
      {showAxis && (
        <div className="pointer-events-none absolute inset-x-0" style={{ top: tr.top, height: MAJOR_H }}>
          {context && (
            <span
              className="absolute top-0.5 z-[1] rounded-md bg-neutral-950/75 px-1.5 py-0.5 text-[11px] font-medium whitespace-nowrap text-fg/85 light:bg-white/85"
              style={{ left: isMain ? 8 : 176 }}
            >
              {context.label}
            </span>
          )}
          {ticks.major.map((t, i) => {
            const x = xOfPos(t.pos);
            if (context && x < (isMain ? 130 : 250)) return null;
            if (!isMain && x < 170) return null;
            return (
              <span key={i} className="absolute top-1 pl-1.5 text-[11px] font-medium whitespace-nowrap text-fg/60" style={{ left: x }}>
                {t.label}
              </span>
            );
          })}
        </div>
      )}

      {/* the line */}
      <div className={cn("pointer-events-none absolute inset-x-0", showAxis ? "h-[2px] bg-white/30" : "h-px bg-white/12")} style={{ top: tr.lineY - (showAxis ? 1 : 0) }} />
      {showAxis &&
        ticks.minor.map((t, i) => (
          <div key={i} className="pointer-events-none absolute" style={{ left: xOfPos(t.pos), top: tr.lineY }}>
            <div className="h-1.5 w-px bg-white/40" />
            <span className="absolute top-2 -translate-x-1/2 text-[10px] whitespace-nowrap text-muted">{t.label}</span>
          </div>
        ))}

      {/* events (above the line) */}
      {tr.events.map((it) => {
        const x = xOf(it.start);
        if (x < -300 || x > w + 40) return null;
        const row = tr.eRows.get(it.id) ?? 0;
        const top = tr.lineY - 8 - EVENT_PILL_H - row * EVENT_ROW;
        return (
          <div key={it.id} className={cn(it.hidden && "opacity-55")}>
            <div className="pointer-events-none absolute w-px" style={{ left: x, top: top + EVENT_PILL_H, height: tr.lineY - top - EVENT_PILL_H, background: `${it.color}88` }} />
            <div className="pointer-events-none absolute h-2 w-2 rounded-full ring-2 ring-black/40" style={{ left: x - 4, top: tr.lineY - 4, background: it.color }} />
            <div
              data-tl-item={it.id}
              onPointerDown={(e) => onItemPointerDown(e, it, "move")}
              onDoubleClick={(e) => e.stopPropagation()}
              className={cn(
                "absolute flex max-w-[240px] items-center gap-1.5 rounded-full border bg-neutral-950/70 pr-2.5 text-[12px] shadow-md backdrop-blur-sm light:bg-white/85",
                readOnly ? "cursor-pointer" : "cursor-grab active:cursor-grabbing",
                selected === it.id ? "border-white/60" : "border-white/10 hover:border-white/30",
                it.hidden && "border-dashed",
              )}
              style={{ left: x - 12, top, height: EVENT_PILL_H }}
            >
              <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full" style={{ background: `${it.color}40`, color: it.color }}>
                <Icon name={it.icon} size={13} />
              </span>
              {it.imageUrl && <img src={it.imageUrl} alt="" draggable={false} className="h-4 w-4 rounded-sm object-cover" />}
              <span className="truncate">{et.text(it, "title") || t("common.untitled")}</span>
              {it.hidden && <Icon name="eye-off" size={11} className="shrink-0 text-rose-300" />}
            </div>
          </div>
        );
      })}

      {/* phases (below the line) */}
      {tr.phases.map((it) => {
        const isOngoing = it.end == null;
        const x1 = xOf(it.start);
        const x2 = isOngoing ? w + 40 : xOf(it.end!);
        if (x2 < -20 || x1 > w + 20) return null;
        const left = Math.max(x1, -40);
        const right = isOngoing ? w + 40 : Math.min(Math.max(x2, x1 + 6), w + 40);
        const row = tr.pRows.get(it.id) ?? 0;
        const top = tr.phasesTop + 3 + row * PHASE_ROW;
        return (
          <div
            key={it.id}
            data-tl-item={it.id}
            onPointerDown={(e) => onItemPointerDown(e, it, "move")}
            onDoubleClick={(e) => e.stopPropagation()}
            className={cn(
              "group absolute rounded-md border text-[12px] [text-shadow:0_1px_2px_rgba(0,0,0,0.8)]",
              readOnly ? "cursor-pointer" : "cursor-grab active:cursor-grabbing",
              selected === it.id ? "border-white/60" : "border-white/10 hover:border-white/30",
              it.hidden && "border-dashed opacity-55",
              isOngoing && "rounded-r-none border-r-0",
            )}
            style={{
              left,
              width: right - left,
              top,
              height: PHASE_BAR_H,
              background: isOngoing
                ? `linear-gradient(90deg, ${it.color}55 0%, ${it.color}35 60%, ${it.color}0a 100%)`
                : `linear-gradient(90deg, ${it.color}55, ${it.color}30)`,
              borderLeft: x1 >= left ? `3px solid ${it.color}` : undefined,
            }}
          >
            <span className="absolute inset-y-0 flex items-center gap-1 whitespace-nowrap" style={{ left: Math.max(0, -left) + 6 }}>
              <Icon name={it.icon} size={12} style={{ color: it.color }} />
              <span className="font-medium text-fg/90">{et.text(it, "title") || t("common.untitled")}</span>
              <span className="text-[10px] text-muted">
                {isOngoing ? `${cal.format(it.start)} — ${t("views.timeline.present")}` : cal.formatRange(it.start, it.end)}
              </span>
              {it.hidden && <Icon name="eye-off" size={11} className="text-rose-300" />}
            </span>
            {!readOnly && x1 >= left && (
              <span onPointerDown={(e) => onItemPointerDown(e, it, "start")} className="absolute inset-y-0 left-0 w-1.5 cursor-ew-resize hover:bg-white/30" />
            )}
            {!readOnly && !isOngoing && x2 <= right && (
              <span onPointerDown={(e) => onItemPointerDown(e, it, "end")} className="absolute inset-y-0 right-0 w-1.5 cursor-ew-resize hover:bg-white/30" />
            )}
          </div>
        );
      })}
    </>
  );
}

function LaneFilterMenu({
  lanes,
  visibleLanes,
  onChange,
}: {
  lanes: TimelineLane[];
  visibleLanes?: string[];
  onChange: (lanes?: string[]) => void;
}) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const isFiltered = Array.isArray(visibleLanes) && visibleLanes.length > 0;
  const totalLanes = 1 + lanes.length;

  const selectedSet = useMemo(() => {
    if (!isFiltered) {
      return new Set([MAIN_LANE_ID, ...lanes.map((l) => l.id)]);
    }
    const s = new Set<string>();
    if (visibleLanes.includes(MAIN_LANE_ID) || visibleLanes.includes("")) s.add(MAIN_LANE_ID);
    for (const l of lanes) {
      if (visibleLanes.includes(l.id)) s.add(l.id);
    }
    return s;
  }, [isFiltered, visibleLanes, lanes]);

  const toggleLane = (id: string) => {
    const next = new Set(selectedSet);
    if (next.has(id)) {
      next.delete(id);
    } else {
      next.add(id);
    }
    if (next.size === totalLanes || next.size === 0) {
      onChange(undefined);
    } else {
      onChange(Array.from(next));
    }
  };

  const selectAll = () => {
    onChange(undefined);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("views.timeline.filterLanes")}
          className={cn(
            "relative grid h-7 w-7 place-items-center rounded-lg text-muted transition hover:bg-white/10 hover:text-fg",
            isFiltered && "text-accent font-semibold bg-accent/10 hover:bg-accent/20"
          )}
        >
          <Icon name="list-filter" size={14} />
          {isFiltered && (
            <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-accent ring-2 ring-neutral-900" />
          )}
        </button>
      </PopoverTrigger>
      <PopoverContent align="end" side="top" className="w-56 p-2 space-y-2">
        <div className="flex items-center justify-between border-b border-line pb-1.5 px-1">
          <span className="text-xs font-semibold">{t("views.timeline.filterLanes")}</span>
          {isFiltered && (
            <button
              type="button"
              onClick={selectAll}
              className="text-[11px] text-accent hover:underline"
            >
              {t("views.timeline.allLanes")}
            </button>
          )}
        </div>
        <div className="max-h-60 overflow-y-auto space-y-1 scrollbar-thin">
          <label className="flex items-center gap-2 rounded px-2 py-1 text-xs hover:bg-white/5 cursor-pointer">
            <Checkbox checked={selectedSet.has(MAIN_LANE_ID)} onChange={() => toggleLane(MAIN_LANE_ID)} />
            <span className="truncate">{t("views.timeline.mainLane")}</span>
          </label>
          {lanes.map((l) => (
            <label key={l.id} className="flex items-center gap-2 rounded px-2 py-1 text-xs hover:bg-white/5 cursor-pointer">
              <Checkbox checked={selectedSet.has(l.id)} onChange={() => toggleLane(l.id)} />
              <span className="truncate">{l.name || "Untitled"}</span>
            </label>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

