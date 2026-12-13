// "By period": which look a card shows from each period (or specific date) onwards, in temporal
// worlds. A period without its own rule keeps the look of the one before it.
import { useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { EpochDot } from "~/features/epochs/EpochPicker";
import { useTemporal } from "~/features/epochs/useTemporal";
import { DateCalendar, toEpochDate, useGregorianCal } from "~/features/timeline/DateInput";
import { truncate, type TLDate } from "~/features/timeline/calendar";
import { useT } from "~/i18n/react";
import { atGranularity, datePos, dateToToken, epochRangeText, formatEpochDate, parseAtParam, rangeOf, valueAt, type EpochDate } from "~/lib/epochs";
import type { CardAppearance, TemporalValue } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";

export function LookPeriods({
  looks,
  rules,
  lookName,
  onChange,
}: {
  looks: CardAppearance[];
  rules: TemporalValue[];
  lookName: (look: CardAppearance) => string;
  onChange: (rules: TemporalValue[]) => void;
}) {
  const ws = useWorkspace();
  const t = useT();
  const temporal = useTemporal();
  const primary = looks.find((a) => a.isDefault) ?? looks[0];
  const granularity = ws.world.preferences?.temporal?.granularity ?? "day";

  const setRule = (since: string, lookId: string) => onChange([...rules.filter((o) => o.sinceEpochId !== since), { sinceEpochId: since, value: lookId }]);
  const clearRule = (since: string) => onChange(rules.filter((o) => o.sinceEpochId !== since));

  const periodRows = temporal.index.list.map((e) => ({
    id: e.id,
    name: e.name,
    color: e.color as string | undefined,
    isDate: false,
    hint: epochRangeText(e, t.locale),
    pos: temporal.index.spans.get(e.id)?.start ?? -Infinity,
    own: rules.find((o) => o.sinceEpochId === e.id),
  }));
  const dateRows = rules
    .filter((o) => !temporal.index.byId.has(o.sinceEpochId))
    .map((o) => {
      const parsed = parseAtParam(o.sinceEpochId.startsWith("@") ? o.sinceEpochId.slice(1) : o.sinceEpochId);
      const pos = parsed ? datePos(parsed) : rangeOf(o.sinceEpochId, null, temporal.index).from;
      return { id: o.sinceEpochId, name: parsed ? formatEpochDate(parsed, t.locale) : o.sinceEpochId, color: undefined, isDate: true, hint: o.sinceEpochId, pos: Number.isFinite(pos) ? pos : 0, own: o };
    });
  const rows = [...periodRows, ...dateRows].sort((a, b) => a.pos - b.pos);

  if (!temporal.active) return null;

  return (
    <div className="space-y-2.5">
      <div>
        <div className="flex items-center gap-1.5 text-xs font-semibold text-fg">
          <Icon name="history" size={13} className="text-accent" />
          <span>{t("card.looks.byPeriod")}</span>
        </div>
        <p className="mt-0.5 text-[11px] text-muted">{t("card.looks.byPeriodDesc")}</p>
      </div>

      <div className="divide-y divide-line/60 overflow-hidden rounded-xl border border-line bg-white/[0.02]">
        {rows.map((row) => {
          const shownId = row.own ? String(row.own.value) : String(valueAt({ value: primary?.id ?? null, temporal: rules }, row.pos, temporal.index));
          const shown = looks.find((a) => a.id === shownId) ?? primary;
          return (
            <div key={row.id} className="flex items-center justify-between gap-3 px-3 py-2 text-xs">
              <div className="flex min-w-0 flex-1 items-center gap-2">
                {row.isDate ? <Icon name="calendar" size={13} className="shrink-0 text-accent/80" /> : <EpochDot color={row.color ?? "#6366f1"} />}
                <span className="truncate font-medium text-fg/90">{row.name}</span>
                {!row.isDate && <span className="truncate text-[10px] text-muted">{row.hint}</span>}
              </div>
              <div className="flex shrink-0 items-center gap-2">
                {shown && <img src={shown.url} alt="" className="h-7 w-7 rounded-md object-cover" style={shown.focus ? { objectPosition: `${shown.focus.x}% ${shown.focus.y}%` } : undefined} />}
                <Select
                  value={row.own ? String(row.own.value) : "__inherited"}
                  onValueChange={(v) => (v === "__inherited" ? clearRule(row.id) : setRule(row.id, v))}
                  className="h-7 min-w-[160px] text-xs"
                  options={[
                    ...(!row.isDate ? [{ value: "__inherited", label: t("card.looks.keepPrevious", { name: shown ? lookName(shown) : "" }), icon: "corner-down-right" }] : []),
                    ...looks.map((a) => ({ value: a.id, label: lookName(a) + (a.isDefault ? ` · ${t("card.looks.primary")}` : ""), icon: a.isDefault ? "star" : "image" })),
                  ]}
                />
                {row.own && (
                  <button
                    type="button"
                    aria-label={row.isDate ? t("card.props.deleteDate") : t("card.looks.revert")}
                    title={row.isDate ? t("card.props.deleteDate") : t("card.looks.revert")}
                    onClick={() => clearRule(row.id)}
                    className="grid h-7 w-7 place-items-center rounded-lg text-muted transition hover:bg-white/10 hover:text-fg"
                  >
                    <Icon name={row.isDate ? "trash-2" : "undo-2"} size={13} />
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      <AddSpecificDatePopover granularity={granularity} onAdd={(token) => setRule(token, primary?.id ?? "")} />
    </div>
  );
}

function AddSpecificDatePopover({ granularity = "day", onAdd }: { granularity?: "year" | "month" | "day"; onAdd: (token: string, date: EpochDate) => void }) {
  const t = useT();
  const cal = useGregorianCal();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<TLDate>(() => {
    const now = new Date();
    return truncate({ year: now.getFullYear(), month: now.getMonth() + 1, day: now.getDate() }, granularity);
  });

  const apply = (d: TLDate = draft) => {
    const date: EpochDate = atGranularity(toEpochDate(d), granularity);
    onAdd(dateToToken(date), date);
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button type="button" className="flex h-6 items-center gap-1 rounded border border-line/60 px-2 text-[11px] text-muted transition hover:bg-white/5 hover:text-fg">
          <Icon name="calendar" size={12} className="opacity-70" />
          <span>{t("card.props.addSpecificDate")}</span>
        </button>
      </PopoverTrigger>
      <PopoverContent side="bottom" align="start" className="w-[300px] p-3 shadow-xl" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="space-y-2.5">
          <div className="border-b border-line pb-1.5 text-xs font-semibold text-fg">
            <span>{t("card.props.specificDate")}</span>
          </div>
          <DateCalendar cal={cal} value={draft} precision={granularity} onChange={setDraft} onPick={apply} autoFocus />
          <div className="flex items-center justify-end gap-1.5 pt-1">
            <Button size="xs" variant="ghost" onClick={() => setOpen(false)}>
              {t("common.cancel")}
            </Button>
            <Button size="xs" variant="primary" onClick={() => apply()}>
              {t("common.apply")}
            </Button>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  );
}
