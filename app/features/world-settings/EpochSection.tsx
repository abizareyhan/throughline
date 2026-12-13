// World settings → Periods: temporal mode on/off, date precision, and the world's periods (epochs).
import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger, Switch, Tooltip } from "~/components/ui/Overlay";
import { Swatches } from "~/features/canvas/shared/palette";
import { EpochBands } from "~/features/epochs/EpochPicker";
import type { TLDate } from "~/features/timeline/calendar";
import { DatePicker, fromEpochDate, toEpochDate, useGregorianCal } from "~/features/timeline/DateInput";
import { useT } from "~/i18n/react";
import { EPOCH_COLORS, atGranularity, epochEnd, epochIndex, epochRangeText, epochStart, timeBounds, type Epoch, type EpochDate } from "~/lib/epochs";
import type { TemporalGranularity, TemporalSettings } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { ConfirmDialog, EmptyState, Segmented, SectionHeader, SubHeading, canAdminRole } from "./shared";

/** A period boundary at the world's precision (blank month/day allowed); commits when the picker closes. */
function EpochDateInput({ value, granularity, disabled, onCommit }: { value: EpochDate; granularity: TemporalGranularity; disabled?: boolean; onCommit: (d: EpochDate) => void }) {
  const cal = useGregorianCal();
  const [draft, setDraft] = useState<TLDate | null>(null);
  // The picker closes right after a pick, before the draft state lands — read the latest from a ref.
  const latest = useRef<TLDate | null>(null);
  const shown = draft ?? fromEpochDate(atGranularity(value, granularity));
  return (
    <DatePicker
      cal={cal}
      value={shown}
      precision={granularity}
      disabled={disabled}
      className="h-7 w-auto min-w-40 text-xs"
      onChange={(d) => {
        latest.current = d;
        setDraft(d);
      }}
      onOpenChange={(open) => {
        if (open || !latest.current) return;
        onCommit(toEpochDate(latest.current));
        latest.current = null;
        setDraft(null);
      }}
    />
  );
}

function EpochRow({
  epoch,
  granularity,
  canEdit,
  first,
  last,
  onPatch,
  onMove,
  onDelete,
}: {
  epoch: Epoch;
  granularity: TemporalGranularity;
  canEdit: boolean;
  first: boolean;
  last: boolean;
  onPatch: (patch: Partial<Epoch>) => void;
  onMove: (dir: -1 | 1) => void;
  onDelete: () => void;
}) {
  const t = useT();
  const start = epochStart(epoch) ?? { year: new Date().getFullYear() };
  const end = epochEnd(epoch);
  const setStart = (d: EpochDate) => onPatch({ startYear: d.year, startMonth: d.month ?? null, startDay: d.day ?? null });
  const setEnd = (d: EpochDate | null) => onPatch({ endYear: d?.year ?? null, endMonth: d?.month ?? null, endDay: d?.day ?? null });
  return (
    <div className="group rounded-xl border border-line bg-white/[0.02] p-2.5">
      <div className="flex items-center gap-2">
        <Popover>
          <PopoverTrigger asChild disabled={!canEdit}>
            <button aria-label={t("worldSettings.epochs.color")} className="h-5 w-5 shrink-0 rounded-md ring-1 ring-white/15" style={{ background: epoch.color }} />
          </PopoverTrigger>
          <PopoverContent align="start" className="w-auto p-2">
            <Swatches colors={EPOCH_COLORS} value={epoch.color} onChange={(c) => onPatch({ color: c })} size={16} />
          </PopoverContent>
        </Popover>
        <input
          key={epoch.name}
          defaultValue={epoch.name}
          disabled={!canEdit}
          aria-label={t("worldSettings.epochs.nameLabel")}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          onBlur={(e) => {
            const name = e.target.value.trim();
            if (name && name !== epoch.name) onPatch({ name });
            else e.target.value = epoch.name;
          }}
          className="h-7 min-w-0 flex-1 rounded-md bg-transparent px-1.5 text-sm font-medium outline-none hover:bg-white/[0.04] focus:bg-white/[0.06]"
        />
        <span className="hidden shrink-0 text-[11px] text-muted tabular-nums sm:inline">{epochRangeText(epoch, t.locale)}</span>
        {canEdit && (
          <div className="flex shrink-0 items-center opacity-60 transition group-hover:opacity-100">
            <button aria-label={t("common.moveUp")} disabled={first} onClick={() => onMove(-1)} className="grid h-6 w-6 place-items-center rounded-md hover:bg-white/10 disabled:opacity-30">
              <Icon name="arrow-up" size={12} />
            </button>
            <button aria-label={t("common.moveDown")} disabled={last} onClick={() => onMove(1)} className="grid h-6 w-6 place-items-center rounded-md hover:bg-white/10 disabled:opacity-30">
              <Icon name="arrow-down" size={12} />
            </button>
            <button aria-label={t("worldSettings.epochs.delete")} onClick={onDelete} className="grid h-6 w-6 place-items-center rounded-md text-rose-300/80 hover:bg-rose-500/15">
              <Icon name="trash-2" size={12} />
            </button>
          </div>
        )}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5 pl-7 text-xs">
        <span className="flex items-center gap-1.5">
          <span className="w-10 text-muted">{t("worldSettings.epochs.start")}</span>
          <EpochDateInput value={start} granularity={granularity} disabled={!canEdit} onCommit={setStart} />
        </span>
        <Icon name="arrow-right" size={12} className="text-muted" />
        <span className="flex items-center gap-1.5">
          <span className="text-muted">{t("worldSettings.epochs.end")}</span>
          {end ? (
            <>
              <EpochDateInput value={end} granularity={granularity} disabled={!canEdit} onCommit={setEnd} />
              {canEdit && (
                <Tooltip content={t("worldSettings.epochs.clearEnd")}>
                  <button aria-label={t("worldSettings.epochs.clearEnd")} onClick={() => setEnd(null)} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                    <Icon name="x" size={12} />
                  </button>
                </Tooltip>
              )}
            </>
          ) : (
            <button
              disabled={!canEdit}
              onClick={() => setEnd(start)}
              className="flex h-7 items-center gap-1 rounded-md border border-dashed border-line px-2 text-muted hover:text-fg disabled:hover:text-muted"
              title={t("worldSettings.epochs.setEnd")}
            >
              <Icon name="infinity" size={12} /> {t("worldSettings.epochs.untilNext")}
            </button>
          )}
        </span>
      </div>
    </div>
  );
}

export function EpochSection() {
  const ws = useWorkspace();
  const t = useT();
  const canAdmin = canAdminRole(ws.role);
  const canEdit = ws.canEdit;
  const [settings, setSettings] = useState<TemporalSettings>(ws.world.preferences?.temporal ?? { enabled: false, granularity: "year" });
  const [list, setList] = useState<Epoch[]>(ws.epochs ?? []);
  useEffect(() => setList(ws.epochs ?? []), [ws.epochs]);
  const [deleting, setDeleting] = useState<Epoch | null>(null);
  const [busy, setBusy] = useState(false);
  const index = useMemo(() => epochIndex(list), [list]);
  const bounds = timeBounds(index);
  const g = settings.granularity;

  async function saveSettings(next: TemporalSettings) {
    const prev = settings;
    setSettings(next);
    try {
      await ws.api("settings", { method: "PATCH", body: { preferences: { temporal: next } } });
      ws.revalidate();
    } catch {
      setSettings(prev);
    }
  }

  async function add() {
    const last = index.list[index.list.length - 1];
    const startYear = last?.startYear != null ? (last.endYear ?? last.startYear) + 1 : new Date().getFullYear();
    setBusy(true);
    try {
      const { epoch } = await ws.api<{ epoch: Epoch }>("epochs", {
        body: {
          name: t("worldSettings.epochs.newName", { n: list.length + 1 }),
          startYear,
          startMonth: g === "year" ? null : 1,
          startDay: g === "day" ? 1 : null,
          color: EPOCH_COLORS[list.length % EPOCH_COLORS.length],
        },
      });
      setList((l) => [...l, epoch]);
      ws.revalidate();
    } finally {
      setBusy(false);
    }
  }

  async function patch(id: string, p: Partial<Epoch>) {
    const prev = list;
    setList(list.map((e) => (e.id === id ? { ...e, ...p } : e)));
    try {
      await ws.api("epochs", { method: "PATCH", body: { id, ...p } });
      ws.revalidate();
    } catch {
      setList(prev);
    }
  }

  async function reorder(next: Epoch[]) {
    const prev = list;
    setList(next.map((e, i) => ({ ...e, sort: i })));
    try {
      await ws.api("epochs", { method: "PATCH", body: { order: next.map((e) => e.id) } });
      ws.revalidate();
    } catch {
      setList(prev);
    }
  }

  const move = (i: number, dir: -1 | 1) => {
    const next = [...list];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    reorder(next);
  };
  const inDateOrder = list.every((e, i) => e.id === index.list[i]?.id);

  return (
    <div>
      <SectionHeader title={t("worldSettings.epochs.title")} description={t("worldSettings.epochs.description")} />

      <div className="divide-y divide-line rounded-xl border border-line">
        <label className="flex cursor-pointer items-start gap-3 p-3">
          <Icon name="history" size={16} className="mt-0.5 shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <div className="text-sm">{t("worldSettings.epochs.enable")}</div>
            <div className="mt-0.5 text-xs leading-relaxed text-muted">{t("worldSettings.epochs.enableDesc")}</div>
          </div>
          <Switch checked={settings.enabled} disabled={!canAdmin} onCheckedChange={(v) => saveSettings({ ...settings, enabled: v })} className="mt-0.5" />
        </label>
        <div className="flex items-center gap-3 p-3">
          <Icon name="calendar-range" size={16} className="shrink-0 text-muted" />
          <div className="flex-1 text-sm">{t("worldSettings.epochs.granularity")}</div>
          <Segmented<TemporalGranularity>
            value={g}
            disabled={!canAdmin}
            onChange={(v) => saveSettings({ ...settings, granularity: v })}
            options={[
              { value: "year", label: t("worldSettings.epochs.year") },
              { value: "month", label: t("worldSettings.epochs.month") },
              { value: "day", label: t("worldSettings.epochs.day") },
            ]}
          />
        </div>
      </div>
      {!canAdmin && <p className="mt-2 text-xs text-muted">{t("worldSettings.epochs.adminOnly")}</p>}
      {!settings.enabled && list.length > 0 && <p className="mt-2 rounded-lg border border-line p-2 text-xs text-muted">{t("worldSettings.epochs.off")}</p>}

      <div className="mt-6 mb-2 flex items-center justify-between">
        <SubHeading className="mb-0">{t("worldSettings.epochs.title")}</SubHeading>
        <div className="flex items-center gap-1">
          {canEdit && list.length > 1 && !inDateOrder && (
            <Button size="xs" variant="ghost" onClick={() => reorder(index.list)}>
              <Icon name="arrow-down-wide-narrow" size={12} /> {t("worldSettings.epochs.sortByDate")}
            </Button>
          )}
          {canEdit && (
            <Button size="xs" variant="outline" disabled={busy} onClick={add}>
              <Icon name="plus" size={12} /> {t("worldSettings.epochs.add")}
            </Button>
          )}
        </div>
      </div>

      {bounds && list.length > 0 && (
        <div className="mb-3 rounded-xl border border-line bg-white/[0.02] px-3 pt-2.5 pb-2">
          <EpochBands index={index} min={bounds.min} max={bounds.max} />
          <div className="mt-1 flex justify-between text-[10px] text-muted tabular-nums">
            <span>{Math.floor(bounds.min)}</span>
            <span>{Number.isFinite(bounds.max) ? Math.ceil(bounds.max) : ""}</span>
          </div>
        </div>
      )}

      {list.length === 0 ? (
        <EmptyState icon="history" title={t("worldSettings.epochs.empty")}>
          {t("worldSettings.epochs.emptyHint")}
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {list.map((e, i) => (
            <EpochRow
              key={e.id}
              epoch={e}
              granularity={g}
              canEdit={canEdit}
              first={i === 0}
              last={i === list.length - 1}
              onPatch={(p) => patch(e.id, p)}
              onMove={(dir) => move(i, dir)}
              onDelete={() => setDeleting(e)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("worldSettings.epochs.deleteTitle", { name: deleting?.name ?? "" })}
        description={t("worldSettings.epochs.deleteBody")}
        confirmLabel={t("worldSettings.epochs.delete")}
        danger
        onConfirm={async () => {
          if (!deleting) return;
          await ws.api("epochs", { method: "DELETE", body: { id: deleting.id } });
          setList((l) => l.filter((x) => x.id !== deleting.id));
          ws.revalidate();
        }}
      />
    </div>
  );
}
