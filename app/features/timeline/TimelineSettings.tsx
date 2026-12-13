import { useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Label } from "~/components/ui/Input";
import { NumberInput } from "~/components/ui/NumberInput";
import { Dialog, DialogContent, Tabs, TabsContent, TabsList, TabsTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { SourceHint, useElementText } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { newId } from "~/lib/ids";
import type { CalendarEra, CalendarPreset } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { BUILTIN_CALENDARS, Cal, type Unit, normalizeCalendar } from "./calendar";
import { GRANULARITIES, type TimelineLane, laneId } from "./model";

const small = "h-8 text-[13px]";
/** <Input>'s look, for the number fields (NumberInput). */
const numberCls =
  "w-full rounded-lg border border-line bg-white/[0.04] px-3 text-sm text-fg placeholder:text-muted/70 outline-none transition focus:border-accent/60 focus:bg-white/[0.06] light:bg-black/[0.03]";
const UNIT_KEY = { year: "views.timeline.unitYear", month: "views.timeline.unitMonth", day: "views.timeline.unitDay", hour: "views.timeline.unitHour" } as const satisfies Record<Unit, string>;

/** World-level calendar presets (needs `world.calendarPresets` on the workspace payload). */
export function useCalendarPresets() {
  const ws = useWorkspace();
  const raw = (ws.world as { calendarPresets?: CalendarPreset[] }).calendarPresets;
  const [local, setLocal] = useState<CalendarPreset[] | null>(null);
  const known = raw !== undefined;
  const presets = local ?? raw ?? [];
  const save = async (next: CalendarPreset[]) => {
    await ws.api("settings", { method: "PATCH", body: { calendarPresets: next } });
    setLocal(next);
    ws.revalidate();
  };
  return { presets, known, save };
}

export function TimelineSettings({
  open,
  onOpenChange,
  calendar,
  setCalendar,
  granularity,
  setGranularity,
  lanes,
  addLane,
  updateLane,
  removeLane,
  readOnly,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  calendar: CalendarPreset;
  setCalendar: (c: CalendarPreset) => void;
  granularity: Unit;
  setGranularity: (g: Unit) => void;
  lanes: TimelineLane[];
  addLane: (l: TimelineLane) => void;
  updateLane: (id: string, patch: Partial<TimelineLane>) => void;
  removeLane: (id: string) => void;
  readOnly?: boolean;
}) {
  const ws = useWorkspace();
  const t = useT();
  const et = useElementText();
  const { presets, known, save } = useCalendarPresets();
  const cal = new Cal(calendar);
  const isBuiltin = BUILTIN_CALENDARS.some((b) => b.id === calendar.id);
  const saved = presets.find((p) => p.id === calendar.id);

  /** Any edit to a built-in calendar forks it into a custom one. */
  const edit = (patch: Partial<CalendarPreset>) => {
    const base = isBuiltin ? { ...calendar, id: `cal${newId()}`, name: `${calendar.name} (custom)` } : calendar;
    setCalendar(normalizeCalendar({ ...base, ...patch }));
  };
  const editMonth = (i: number, patch: Partial<{ name: string; days: number }>) => edit({ months: calendar.months.map((m, j) => (j === i ? { ...m, ...patch } : m)) });
  const editEra = (i: number, patch: Partial<CalendarEra>) => edit({ eras: calendar.eras.map((e, j) => (j === i ? { ...e, ...patch } : e)) });
  const moveEra = (i: number, d: number) => {
    const eras = [...calendar.eras];
    const [e] = eras.splice(i, 1);
    eras.splice(Math.max(0, Math.min(eras.length, i + d)), 0, e);
    edit({ eras });
  };

  const savePreset = async () => {
    const entry = { ...calendar, id: isBuiltin ? `cal${newId()}` : calendar.id };
    await save([...presets.filter((p) => p.id !== entry.id), entry]);
    if (entry.id !== calendar.id) setCalendar(entry);
    toast.success(saved ? t("views.timeline.presetUpdated") : t("views.timeline.presetSaved"));
  };
  const deletePreset = async () => {
    await save(presets.filter((p) => p.id !== calendar.id));
    toast.success(t("views.timeline.presetRemoved"));
  };

  const sortedLanes = [...lanes].sort((a, b) => a.sort - b.sort);
  const moveLane = (id: string, d: number) => {
    const i = sortedLanes.findIndex((l) => l.id === id);
    const j = i + d;
    if (j < 0 || j >= sortedLanes.length) return;
    updateLane(sortedLanes[i].id, { sort: sortedLanes[j].sort });
    updateLane(sortedLanes[j].id, { sort: sortedLanes[i].sort });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("views.timeline.settings")} className="w-[min(94vw,560px)]">
        <fieldset disabled={readOnly} className="contents">
          <Tabs defaultValue="calendar">
            <TabsList className="mb-3">
              <TabsTrigger value="calendar">{t("views.timeline.tabCalendar")}</TabsTrigger>
              <TabsTrigger value="time">{t("views.timeline.tabTime")}</TabsTrigger>
              <TabsTrigger value="lanes">{t("views.timeline.tabLanes")}</TabsTrigger>
            </TabsList>

            <TabsContent value="calendar" className="space-y-3">
              <div>
                <Label>{t("views.timeline.startFrom")}</Label>
                <div className="flex flex-wrap gap-1.5">
                  {[...BUILTIN_CALENDARS, ...presets].map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setCalendar(normalizeCalendar(p))}
                      className={cn(
                        "flex h-7 items-center gap-1.5 rounded-lg border px-2.5 text-xs",
                        calendar.id === p.id ? "border-accent/60 bg-accent/15 text-fg" : "border-line text-muted hover:text-fg",
                      )}
                    >
                      <Icon name={p.id === "earth" ? "globe" : p.id === "generic" ? "calendar" : "bookmark"} size={12} />
                      {p.id === "earth" ? t("views.timeline.calendarEarth") : p.id === "generic" ? t("views.timeline.calendarGeneric") : p.name}
                    </button>
                  ))}
                  <button
                    onClick={() => setCalendar(normalizeCalendar({ ...calendar, id: `cal${newId()}`, name: "Custom calendar" }))}
                    className="flex h-7 items-center gap-1.5 rounded-lg border border-dashed border-line px-2.5 text-xs text-muted hover:text-fg"
                  >
                    <Icon name="plus" size={12} /> {t("views.timeline.custom")}
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-[1fr_120px] gap-2">
                <div>
                  <Label>{t("views.timeline.calendarName")}</Label>
                  <Input className={small} value={calendar.name} onChange={(e) => edit({ name: e.target.value })} />
                </div>
                <div>
                  <Label>{t("views.timeline.hoursPerDay")}</Label>
                  <NumberInput className={cn(numberCls, small)} min={1} value={calendar.hoursPerDay} onChange={(e) => edit({ hoursPerDay: Number(e.target.value) || 1 })} />
                </div>
              </div>
              <div>
                <Label>{t("views.timeline.monthsSummary", { count: calendar.months.length, days: cal.dpy })}</Label>
                <div className="max-h-52 space-y-1 overflow-y-auto pr-1 scrollbar-thin">
                  {calendar.months.map((m, i) => (
                    <div key={i} className="flex items-center gap-1.5">
                      <span className="w-5 text-right text-[11px] text-muted">{i + 1}</span>
                      <Input className={cn(small, "flex-1")} value={m.name} onChange={(e) => editMonth(i, { name: e.target.value })} />
                      <NumberInput className={cn(numberCls, small, "w-20")} min={1} value={m.days} onChange={(e) => editMonth(i, { days: Number(e.target.value) || 1 })} aria-label={t("views.timeline.days")} />
                      <span className="text-[11px] text-muted">{t("views.timeline.daysUnit")}</span>
                      <Button size="icon-sm" aria-label={t("views.timeline.removeMonth")} disabled={calendar.months.length <= 1} onClick={() => edit({ months: calendar.months.filter((_, j) => j !== i) })}>
                        <Icon name="x" size={13} />
                      </Button>
                    </div>
                  ))}
                </div>
                <Button size="xs" variant="outline" className="mt-1.5" onClick={() => edit({ months: [...calendar.months, { name: `Month ${calendar.months.length + 1}`, days: 30 }] })}>
                  <Icon name="plus" size={12} /> {t("views.timeline.addMonth")}
                </Button>
              </div>
              <div className="flex items-center gap-2 border-t border-line pt-3">
                <Tooltip content={known ? null : t("views.timeline.presetsUnavailable")}>
                  <span>
                    <Button size="sm" variant="panel" disabled={!known || readOnly} onClick={savePreset}>
                      <Icon name="bookmark-plus" size={13} /> {saved ? t("views.timeline.updatePreset") : t("views.timeline.savePreset")}
                    </Button>
                  </span>
                </Tooltip>
                {saved && (
                  <Button size="sm" variant="ghost" onClick={deletePreset} className="text-rose-300">
                    {t("views.timeline.removePreset")}
                  </Button>
                )}
                <span className="ml-auto text-[11px] text-muted">{ws.role === "owner" || ws.role === "admin" ? "" : t("views.timeline.presetsNeedAdmin")}</span>
              </div>
            </TabsContent>

            <TabsContent value="time" className="space-y-3">
              <div className="inline-flex rounded-lg bg-white/5 p-0.5">
                {(["linear", "eras"] as const).map((m) => (
                  <button
                    key={m}
                    onClick={() => edit({ mode: m, eras: m === "eras" && !calendar.eras.length ? [{ id: `era${newId()}`, name: "First Era", suffix: "FE", length: null }] : calendar.eras })}
                    className={cn("h-7 rounded-md px-3 text-xs font-medium", calendar.mode === m ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
                  >
                    {m === "linear" ? t("views.timeline.modeLinear") : t("views.timeline.modeEras")}
                  </button>
                ))}
              </div>
              {calendar.mode === "linear" ? (
                <div className="space-y-2">
                  <p className="text-xs text-muted">{t("views.timeline.linearHint")}</p>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <Label>{t("views.timeline.beforeYear0")}</Label>
                      <Input className={small} value={calendar.suffixBefore} placeholder={t("views.timeline.suffixBeforeExample")} onChange={(e) => edit({ suffixBefore: e.target.value })} />
                    </div>
                    <div>
                      <Label>{t("views.timeline.fromYear0")}</Label>
                      <Input className={small} value={calendar.suffixAfter} placeholder={t("views.timeline.suffixAfterExample")} onChange={(e) => edit({ suffixAfter: e.target.value })} />
                    </div>
                  </div>
                  <div className="text-xs text-muted">
                    {t("views.timeline.suffixPreview", { a: cal.yearLabel(-120), b: cal.yearLabel(0), c: cal.yearLabel(245) })}
                  </div>
                </div>
              ) : (
                <div className="space-y-2">
                  <p className="text-xs text-muted">{t("views.timeline.erasHint")}</p>
                  {calendar.eras.map((e, i) => (
                    <div key={e.id} className="flex items-center gap-1.5">
                      <Input className={cn(small, "flex-1")} value={e.name} onChange={(ev) => editEra(i, { name: ev.target.value })} aria-label={t("views.timeline.eraName")} />
                      <Input className={cn(small, "w-20")} value={e.suffix} placeholder={t("views.timeline.suffix")} onChange={(ev) => editEra(i, { suffix: ev.target.value })} aria-label={t("views.timeline.eraSuffix")} />
                      <NumberInput
                        className={cn(numberCls, small, "w-24")}
                        min={1}
                        placeholder={t("views.timeline.eraLengthPlaceholder")}
                        value={e.length ?? ""}
                        onChange={(ev) => editEra(i, { length: ev.target.value ? Number(ev.target.value) : null })}
                        aria-label={t("views.timeline.eraLength")}
                      />
                      <Button size="icon-sm" aria-label={t("common.moveUp")} disabled={i === 0} onClick={() => moveEra(i, -1)}>
                        <Icon name="arrow-up" size={13} />
                      </Button>
                      <Button size="icon-sm" aria-label={t("common.moveDown")} disabled={i === calendar.eras.length - 1} onClick={() => moveEra(i, 1)}>
                        <Icon name="arrow-down" size={13} />
                      </Button>
                      <Button size="icon-sm" aria-label={t("views.timeline.removeEra")} onClick={() => edit({ eras: calendar.eras.filter((_, j) => j !== i) })}>
                        <Icon name="x" size={13} />
                      </Button>
                    </div>
                  ))}
                  <Button
                    size="xs"
                    variant="outline"
                    onClick={() => {
                      const eras = calendar.eras.map((e, j) => (j === calendar.eras.length - 1 && e.length == null ? { ...e, length: 100 } : e));
                      edit({ eras: [...eras, { id: `era${newId()}`, name: `Era ${eras.length + 1}`, suffix: "", length: null }] });
                    }}
                  >
                    <Icon name="plus" size={12} /> {t("views.timeline.addEra")}
                  </Button>
                </div>
              )}
              <div className="border-t border-line pt-3">
                <Label>{t("views.timeline.defaultPrecision")}</Label>
                <div className="inline-flex rounded-lg bg-white/5 p-0.5">
                  {GRANULARITIES.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => setGranularity(g.id)}
                      className={cn("h-7 rounded-md px-3 text-xs font-medium", granularity === g.id ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
                    >
                      {t(UNIT_KEY[g.id])}
                    </button>
                  ))}
                </div>
              </div>
            </TabsContent>

            <TabsContent value="lanes" className="space-y-2">
              <p className="text-xs text-muted">{t("views.timeline.lanesHint")}</p>
              {sortedLanes.map((l, i) => (
                <div key={l.id} className="flex items-center gap-1.5">
                  <div className="min-w-0 flex-1">
                    <Input
                      className={small}
                      value={et.value(l, "name")}
                      placeholder={et.placeholder(l, "name")}
                      lang={et.lang}
                      onChange={(e) => updateLane(l.id, et.patch(l, "name", e.target.value))}
                      aria-label={t("views.timeline.laneName")}
                    />
                    <SourceHint text={l.name} />
                  </div>
                  <Button size="icon-sm" aria-label={t("common.moveUp")} disabled={i === 0} onClick={() => moveLane(l.id, -1)}>
                    <Icon name="arrow-up" size={13} />
                  </Button>
                  <Button size="icon-sm" aria-label={t("common.moveDown")} disabled={i === sortedLanes.length - 1} onClick={() => moveLane(l.id, 1)}>
                    <Icon name="arrow-down" size={13} />
                  </Button>
                  <Button size="icon-sm" aria-label={t("views.timeline.deleteLane")} onClick={() => removeLane(l.id)}>
                    <Icon name="trash" size={13} />
                  </Button>
                </div>
              ))}
              <Button
                size="xs"
                variant="outline"
                onClick={() => addLane({ id: laneId(), name: `Lane ${lanes.length + 1}`, sort: (sortedLanes.at(-1)?.sort ?? 0) + 1 })}
              >
                <Icon name="plus" size={12} /> {t("views.timeline.addLane")}
              </Button>
            </TabsContent>
          </Tabs>
        </fieldset>
      </DialogContent>
    </Dialog>
  );
}
