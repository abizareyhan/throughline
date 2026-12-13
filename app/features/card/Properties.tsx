import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { Select } from "~/components/ui/Select";
import {
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownMenu,
  DropdownSeparator,
  DropdownSub,
  DropdownSubContent,
  DropdownSubTrigger,
  DropdownTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Switch,
  Tooltip,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { EpochDot } from "~/features/epochs/EpochPicker";
import { useTemporal } from "~/features/epochs/useTemporal";
import { newId } from "~/lib/ids";
import {
  atGranularity,
  datePos,
  dateToToken,
  epochRangeText,
  formatEpochDate,
  isKnownEpochOrDate,
  latestOverride,
  latestValue,
  parseAtParam,
  rangeOf,
  valueAt,
  type EpochDate,
} from "~/lib/epochs";
import { baselineIn, contextOf, countInContext, hasContextValues, latestValueIn, mapAllValues, valueIn, withContext, withoutContext, type PropContext } from "~/lib/contexts";
import type { PropertyEntry, PropertyKind, PropertyValue, TemporalValue } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { useCreateCard } from "~/workspace/TypePicker";
import type { PropTranslation } from "~/i18n/content";
import { useT } from "~/i18n/react";
import { useDocTitle } from "~/workspace/contentLang";
import { BUILTIN_CALENDARS, Cal, parseLooseDate, precisionOf, truncate, type TLDate, type Unit } from "~/features/timeline/calendar";
import { DateCalendar, toEpochDate, useGregorianCal } from "~/features/timeline/DateInput";
import { GRANULARITIES } from "~/features/timeline/model";
import { CardPicker } from "./CardPicker";
import { AddContext, ContextStrip, useContextLookup } from "./ContextStrip";

/** Translation mode: text/date/tags values, select labels and names are edited per language. */
export interface PropsTranslation {
  lang: string;
  langName: string;
  values: Record<string, PropTranslation>;
  onChange: (propId: string, patch: PropTranslation) => void;
}

const KIND_ICONS: Record<PropertyKind, string> = {
  text: "type",
  number: "hash",
  select: "chevrons-up-down",
  date: "calendar",
  tags: "tags",
  url: "link",
  boolean: "square-check",
  card: "file-text",
  cards: "files",
};

/** Label column + value column, shared with the aliases row so the header lines up. */
export const PROP_GRID = "grid grid-cols-[1fr_auto] items-start gap-x-2 gap-y-0.5 @md:grid-cols-[minmax(104px,148px)_1fr] @md:gap-y-0";
export const PROP_LABEL = "flex min-h-7 min-w-0 items-center gap-2 rounded-md px-1.5 text-left text-[13px] text-muted";

const cell = "min-h-7 w-full rounded-md bg-transparent px-2 text-[13px] outline-none transition hover:bg-white/[0.05] focus:bg-white/[0.08] placeholder:text-muted/60";

function ValueEditor({
  prop,
  readOnly,
  onChange,
  tr,
  onTr,
  lang,
}: {
  prop: PropertyEntry;
  readOnly?: boolean;
  onChange: (v: PropertyValue) => void;
  tr?: PropTranslation;
  onTr?: (patch: PropTranslation) => void;
  lang?: string;
}) {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const createCard = useCreateCard();
  const [draft, setDraft] = useState("");
  const t = useT();
  const titleOf = useDocTitle();

  // Translating: text/date values are per language (the default-language value shows as placeholder).
  if (onTr && (prop.kind === "text" || prop.kind === "date"))
    return (
      <input
        key={`tr-${lang}`}
        lang={lang}
        defaultValue={typeof tr?.value === "string" ? tr.value : ""}
        readOnly={readOnly}
        onBlur={(e) => onTr({ value: e.target.value.trim() ? e.target.value : undefined })}
        className={cell}
        placeholder={prop.value ? String(prop.value) : t("card.props.empty")}
      />
    );

  switch (prop.kind) {
    case "number":
      return (
        <NumberInput
          defaultValue={prop.value == null ? "" : String(prop.value)}
          readOnly={readOnly}
          onBlur={(e) => onChange(e.target.value === "" ? null : Number(e.target.value))}
          className={cell}
          placeholder={t("card.props.empty")}
        />
      );
    case "boolean":
      return (
        <div className="flex h-7 items-center px-2">
          <Switch checked={!!prop.value} disabled={readOnly} onCheckedChange={(v) => onChange(v)} />
        </div>
      );
    case "select":
      return (
        <DropdownMenu>
          <DropdownTrigger asChild disabled={readOnly}>
            <button className={cn(cell, "flex items-center text-left")}>
              {prop.value ? (
                <span className="rounded-md bg-accent/15 px-1.5 py-0.5 text-xs">{(typeof prop.value === "string" && tr?.options?.[prop.value]) || String(prop.value)}</span>
              ) : (
                <span className="text-muted/60">{t("card.props.empty")}</span>
              )}
            </button>
          </DropdownTrigger>
          <DropdownContent align="start">
            {(prop.options ?? []).map((o) => (
              <DropdownItem key={o} onSelect={() => onChange(o)}>
                {tr?.options?.[o] || o}
              </DropdownItem>
            ))}
            {prop.value != null && (
              <DropdownItem icon="x" onSelect={() => onChange(null)}>
                {t("card.props.clear")}
              </DropdownItem>
            )}
          </DropdownContent>
        </DropdownMenu>
      );
    case "tags":
    case "cards":
    case "card": {
      const isCards = prop.kind !== "tags";
      const baseList = (Array.isArray(prop.value) ? prop.value : prop.value ? [String(prop.value)] : []) as string[];
      // Tags are translatable: until translated, the default-language tags show greyed.
      const trList = !isCards && onTr && Array.isArray(tr?.value) ? (tr!.value as string[]) : null;
      const sourceTags = !isCards && !!onTr && !trList?.length;
      const list = trList?.length ? trList : baseList;
      const set = (next: string[]) => (!isCards && onTr ? onTr({ value: next }) : onChange(prop.kind === "card" ? (next[next.length - 1] ?? null) : next));
      return (
        <div className="flex min-h-7 flex-wrap items-center gap-1 px-1.5 py-0.5">
          {list.map((v) => {
            const d = isCards ? ws.docById.get(v) : null;
            if (isCards && !d) return null;
            return (
              <span key={v} className={cn("group flex h-6 items-center gap-1 rounded-md border border-line bg-white/[0.04] pr-1 pl-1 text-xs", sourceTags && "border-dashed opacity-50")}>
                {d?.coverUrl ? (
                  <img src={d.coverUrl} alt="" className="h-4 w-4 rounded-sm object-cover" />
                ) : isCards ? (
                  <Icon name={ws.docIcon(d!)} size={12} style={{ color: ws.docColor(d!) }} />
                ) : null}
                <button onClick={() => d && navigate(ws.docHref(d.id))} data-card-id={d?.id} className="max-w-40 truncate hover:underline" disabled={!d}>
                  {d ? titleOf(d) : v}
                </button>
                {!readOnly && (
                  <button aria-label={t("common.remove")} onClick={() => set(list.filter((x) => x !== v))} className="opacity-40 hover:opacity-100">
                    <Icon name="x" size={11} />
                  </button>
                )}
              </span>
            );
          })}
          {!readOnly &&
            (isCards ? (
              <Popover>
                <PopoverTrigger asChild>
                  <button aria-label={t("card.props.addCard")} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                    <Icon name="plus" size={13} />
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="p-2">
                  <CardPicker
                    targetTypeIds={prop.targetTypeIds}
                    excludeIds={list}
                    onPick={(id) => set([...list, id])}
                    onCreate={async (title) => {
                      const id = await createCard({ title, open: false });
                      if (id) set([...list, id]);
                    }}
                  />
                </PopoverContent>
              </Popover>
            ) : prop.options && prop.options.length > 0 ? (
              <Popover>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    className={cn(
                      "grid h-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg px-1.5 gap-1 flex items-center",
                      !list.length && "border border-dashed border-line text-muted/80 hover:border-muted"
                    )}
                    aria-label={t("card.props.options")}
                  >
                    <Icon name="plus" size={13} />
                    {!list.length && <span className="text-[11px]">{t("card.props.empty")}</span>}
                  </button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-72 p-2">
                  <MultiSelectOptionsPicker
                    options={prop.options}
                    selected={list}
                    onChange={set}
                    tr={tr}
                  />
                </PopoverContent>
              </Popover>
            ) : (
              <input
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && draft.trim()) {
                    set([...list, draft.trim()]);
                    setDraft("");
                  }
                }}
                placeholder={list.length ? "" : t("card.props.addTag")}
                lang={lang}
                className="h-6 min-w-16 flex-1 bg-transparent text-xs outline-none placeholder:text-muted/60"
              />
            ))}
          {readOnly && !list.length && <span className="px-0.5 text-[13px] text-muted/60">{t("card.props.empty")}</span>}
        </div>
      );
    }
    case "url":
      return (
        <div className="flex items-center">
          <input defaultValue={(prop.value as string) ?? ""} readOnly={readOnly} onBlur={(e) => onChange(e.target.value || null)} className={cell} placeholder="https://" />
          {prop.value ? (
            <a href={String(prop.value)} target="_blank" rel="noreferrer" className="px-1 text-muted hover:text-fg" aria-label={t("card.props.openLink")}>
              <Icon name="external-link" size={13} />
            </a>
          ) : null}
        </div>
      );
    case "date":
      return <DatePropEditor prop={prop} value={(prop.value as string) ?? null} readOnly={readOnly} onChange={onChange} />;
    default:
      return <input defaultValue={(prop.value as string) ?? ""} readOnly={readOnly} onBlur={(e) => onChange(e.target.value || null)} className={cell} placeholder={t("card.props.empty")} />;
  }
}

function MultiSelectOptionsPicker({
  options,
  selected,
  onChange,
  tr,
}: {
  options: string[];
  selected: string[];
  onChange: (next: string[]) => void;
  tr?: { options?: Record<string, string> } | null;
}) {
  const t = useT();
  const [filter, setFilter] = useState("");
  const filtered = options.filter((o) => {
    const label = tr?.options?.[o] || o;
    const query = filter.toLowerCase().trim();
    return label.toLowerCase().includes(query) || o.toLowerCase().includes(query);
  });

  const toggle = (val: string) => {
    if (selected.includes(val)) {
      onChange(selected.filter((x) => x !== val));
    } else {
      onChange([...selected, val]);
    }
  };

  return (
    <div className="flex flex-col gap-1.5 text-xs">
      <div className="flex items-center gap-1.5 rounded-md border border-line bg-white/[0.04] px-2 py-1">
        <Icon name="search" size={13} className="text-muted shrink-0" />
        <input
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
          placeholder={t("card.props.filterOptions")}
          className="w-full bg-transparent text-xs text-fg outline-none placeholder:text-muted/60"
          autoFocus
          onKeyDown={(e) => {
            if (e.key === "Enter" && filter.trim()) {
              e.preventDefault();
              toggle(filter.trim());
              setFilter("");
            }
          }}
        />
        {filter && (
          <button type="button" onClick={() => setFilter("")} className="text-muted hover:text-fg">
            <Icon name="x" size={12} />
          </button>
        )}
      </div>
      <div className="max-h-64 overflow-y-auto space-y-0.5 scrollbar-thin pr-0.5">
        {filtered.map((opt) => {
          const isSelected = selected.includes(opt);
          const label = tr?.options?.[opt] || opt;
          return (
            <button
              key={opt}
              type="button"
              onClick={() => toggle(opt)}
              className={cn(
                "flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-left text-xs transition-colors",
                isSelected ? "bg-accent/20 text-accent font-medium" : "text-fg/80 hover:bg-white/10 hover:text-fg"
              )}
            >
              <span className="truncate">{label}</span>
              {isSelected ? (
                <Icon name="check" size={14} className="shrink-0 text-accent" />
              ) : (
                <span className="h-3.5 w-3.5 rounded border border-white/25 shrink-0" />
              )}
            </button>
          );
        })}
        {filtered.length === 0 && (
          <div className="py-3 text-center text-muted">
            {filter.trim() ? (
              <button
                type="button"
                onClick={() => {
                  toggle(filter.trim());
                  setFilter("");
                }}
                className="text-accent hover:underline text-xs"
              >
                {t("card.props.addOption", { name: filter.trim() })}
              </button>
            ) : (
              t("card.props.noOptions")
            )}
          </div>
        )}
      </div>
      {selected.length > 0 && (
        <div className="pt-1 border-t border-line flex items-center justify-between text-[11px] text-muted">
          <span>{t("card.props.selectedCount", { count: selected.length })}</span>
          <button
            type="button"
            onClick={() => onChange([])}
            className="hover:text-rose-400 transition-colors"
          >
            {t("card.props.clearAll")}
          </button>
        </div>
      )}
    </div>
  );
}

const PRECISION_KEY = {
  year: "views.timeline.precisionYear",
  month: "views.timeline.precisionMonth",
  day: "views.timeline.precisionDay",
  hour: "views.timeline.precisionHour",
} as const satisfies Record<Unit, string>;

function DatePropEditor({
  prop,
  value,
  readOnly,
  onChange,
}: {
  prop: PropertyEntry;
  value: string | null;
  readOnly?: boolean;
  onChange: (val: string | null) => void;
}) {
  const ws = useWorkspace();
  const t = useT();
  const [open, setOpen] = useState(false);
  const rawPresets = (ws.world as { calendarPresets?: any[] }).calendarPresets;
  const calPreset = rawPresets?.[0] ?? BUILTIN_CALENDARS[0];
  const cal = useMemo(() => new Cal(calPreset), [calPreset]);

  const defaultPrec: Unit = (prop.precision as Unit) ?? "day";
  const parsed = useMemo(() => {
    if (value) {
      return parseLooseDate(cal, value) ?? { year: new Date().getFullYear() };
    }
    const now = new Date();
    const base: TLDate = {
      year: now.getFullYear(),
      month: now.getMonth() + 1,
      day: now.getDate(),
    };
    return truncate(base, defaultPrec);
  }, [cal, value, defaultPrec]);

  const [dateVal, setDateVal] = useState<TLDate>(parsed);

  useEffect(() => {
    setDateVal(parsed);
  }, [parsed]);

  const precision = precisionOf(dateVal);

  const updateDate = (next: TLDate) => {
    setDateVal(next);
    onChange(cal.format(next));
  };

  const setPrecision = (u: Unit) => {
    const next = truncate(dateVal, u);
    setDateVal(next);
    if (value) {
      onChange(cal.format(next));
    }
  };

  const commitDate = () => {
    onChange(cal.format(dateVal));
    setOpen(false);
  };

  if (readOnly) {
    return (
      <span className={cn(cell, "flex items-center gap-1.5 text-fg/80")}>
        <span className="truncate">{value || prop.placeholder || t("card.props.empty")}</span>
      </span>
    );
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className={cn(cell, "flex items-center justify-between text-left font-mono text-[12.5px]", !value && "text-muted/60")}>
          <span className="flex items-center truncate min-w-0">
            <Icon name="calendar" size={13} className="mr-1.5 shrink-0 opacity-60" />
            <span className="truncate">{value || prop.placeholder || t("card.props.empty")}</span>
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[330px] space-y-3 p-3" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex items-center justify-between border-b border-line pb-2">
          <span className="text-xs font-semibold text-muted uppercase">{t("views.timeline.date")}</span>
          <Select
            aria-label={t("views.timeline.precision")}
            variant="ghost"
            align="end"
            value={precision}
            onChange={(e) => setPrecision(e.target.value as Unit)}
            className="h-6 text-[11px]"
          >
            {GRANULARITIES.map((g) => (
              <option key={g.id} value={g.id}>
                {t(PRECISION_KEY[g.id])}
              </option>
            ))}
          </Select>
        </div>

        <DateCalendar
          cal={cal}
          value={dateVal}
          autoFocus
          onChange={(next) => {
            setDateVal(next);
            onChange(cal.format(next));
          }}
          onPick={(next) => {
            onChange(cal.format(next));
            setOpen(false);
          }}
        />

        <div className="flex items-center justify-between border-t border-line pt-2.5">
          {value ? (
            <button
              type="button"
              onClick={() => {
                onChange(null);
                setOpen(false);
              }}
              className="text-xs text-rose-300 hover:underline"
            >
              {t("common.clear")}
            </button>
          ) : (
            <span />
          )}
          <Button
            size="sm"
            variant={value ? "outline" : "primary"}
            onClick={value ? () => setOpen(false) : commitDate}
          >
            {value ? t("common.done") : t("card.props.setDate")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

const same = (a: PropertyValue, b: PropertyValue) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);

/** A property with its overrides replaced (the key is dropped when none are left). */
function withTemporal(p: PropertyEntry, temporal: TemporalValue[]): PropertyEntry {
  const { temporal: _old, ...rest } = p;
  return temporal.length ? { ...rest, temporal } : rest;
}

function AddSpecificDatePopover({
  granularity = "day",
  existingTokens,
  onAdd,
}: {
  granularity?: "year" | "month" | "day";
  existingTokens: Set<string>;
  onAdd: (token: string, date: EpochDate) => void;
}) {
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
        <button
          type="button"
          className="flex h-6 items-center gap-1 rounded px-1.5 text-[11px] text-muted transition hover:bg-white/5 hover:text-fg"
        >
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

/**
 * Values over time (temporal worlds): rows per preset period and custom date override, in time order.
 * A period without its own value inherits the one before it (muted, "inherited"); editing it sets a value
 * from that period on. `list` / `resolve` default to the property's own timeline; a context passes its own
 * (app/lib/contexts.ts), whose inherited values fall back to the default timeline.
 */
function TemporalValues({
  prop,
  list: listProp,
  resolve: resolveProp,
  temporalDisplay = "latest",
  readOnly,
  onChange,
}: {
  prop: PropertyEntry;
  list?: TemporalValue[];
  resolve?: (list: TemporalValue[], pos: number) => PropertyValue;
  temporalDisplay?: "latest" | "earliest";
  readOnly?: boolean;
  onChange: (temporal: TemporalValue[]) => void;
}) {
  const ws = useWorkspace();
  const t = useT();
  const { index } = useTemporal();
  const list = listProp ?? prop.temporal ?? [];
  const resolve = resolveProp ?? ((l: TemporalValue[], pos: number) => valueAt({ value: prop.value, temporal: l }, pos, index));
  const ownFor = (id: string) => list.find((o) => o.sinceEpochId === id);
  const granularity = ws.world.preferences?.temporal?.granularity ?? "day";

  const set = (id: string, value: PropertyValue) => {
    const own = ownFor(id);
    const rest = list.filter((o) => o.sinceEpochId !== id);
    let startPos: number;
    if (id.startsWith("@") || !index.spans.has(id)) {
      const raw = id.startsWith("@") ? id.slice(1) : id;
      const parsed = parseAtParam(raw);
      startPos = parsed ? datePos(parsed) : rangeOf(id, null, index).from;
    } else {
      startPos = index.spans.get(id)!.start;
    }
    const inherited = resolve(rest, startPos);
    if (!own && same(value, inherited)) return;
    onChange(own ? list.map((o) => (o.sinceEpochId === id ? { ...o, value } : o)) : [...list, { sinceEpochId: id, value }]);
  };

  // 1. Preset epoch items
  const epochItems = index.list.map((e) => {
    const own = ownFor(e.id);
    const startPos = index.spans.get(e.id)?.start ?? -Infinity;
    const value = own ? own.value : resolve(list, startPos);
    return {
      id: e.id,
      name: e.name,
      color: e.color,
      isCustomDate: false,
      hint: epochRangeText(e, t.locale),
      pos: startPos,
      own,
      value,
    };
  });

  // 2. Custom date items (any override in prop.temporal not matching a preset epoch ID)
  const customDateItems = list
    .filter((o) => !index.byId.has(o.sinceEpochId))
    .map((o) => {
      const raw = o.sinceEpochId;
      const dateStr = raw.startsWith("@") ? raw.slice(1) : raw;
      const parsed = parseAtParam(dateStr);
      const pos = parsed ? datePos(parsed) : rangeOf(raw, null, index).from;
      const formatted = parsed ? formatEpochDate(parsed, t.locale) : raw;
      return {
        id: raw,
        name: formatted,
        color: undefined,
        isCustomDate: true,
        hint: raw,
        pos: Number.isFinite(pos) ? pos : 0,
        own: o,
        value: o.value,
      };
    });

  // 3. Combined chronological rows
  const rows = [...epochItems, ...customDateItems].sort((a, b) => a.pos - b.pos);
  const existingTokens = new Set(list.map((o) => o.sinceEpochId));

  const handleAddCustomDate = (token: string, date: EpochDate) => {
    if (existingTokens.has(token)) return;
    const pos = datePos(date);
    const inherited = resolve(list, pos);
    onChange([...list, { sinceEpochId: token, value: inherited }]);
  };

  return (
    <div className="col-span-full mb-1.5 ml-2.5 space-y-0.5 border-l border-line pl-2.5">
      <p className="px-1 py-0.5 text-[11px] leading-snug text-muted">
        {temporalDisplay === "latest" ? t("card.props.latestHint") : t("card.props.defaultHint")}
      </p>
      {rows.map((row) => {
        return (
          <div key={row.id} className="grid grid-cols-[minmax(100px,148px)_1fr_auto] items-start gap-1">
            <div className="flex h-7 min-w-0 items-center gap-1.5 px-1 text-[12px]" title={row.hint}>
              {row.isCustomDate ? (
                <Icon name="calendar" size={12} className="shrink-0 text-accent/80" />
              ) : (
                <EpochDot color={row.color ?? "#a78bfa"} />
              )}
              <span className={cn("truncate", row.isCustomDate ? "font-medium text-fg/90" : "text-fg/85")}>{row.name}</span>
            </div>
            <div className={cn("min-w-0", !row.own && "opacity-55")}>
              <ValueEditor key={`${row.id}:${row.own ? "own" : "inherited"}:${JSON.stringify(row.value)}`} prop={{ ...prop, value: row.value }} readOnly={readOnly} onChange={(v) => set(row.id, v)} />
            </div>
            {row.own ? (
              !readOnly ? (
                <Tooltip content={row.isCustomDate ? t("card.props.deleteDate") : t("card.props.clearPeriod")}>
                  <button
                    type="button"
                    aria-label={row.isCustomDate ? t("card.props.deleteDate") : t("card.props.clearPeriod")}
                    onClick={() => onChange(list.filter((o) => o.sinceEpochId !== row.id))}
                    className={cn(
                      "grid h-7 w-7 place-items-center rounded-md text-muted hover:text-fg",
                      row.isCustomDate ? "hover:bg-rose-500/15 hover:text-rose-400" : "hover:bg-white/10"
                    )}
                  >
                    <Icon name={row.isCustomDate ? "trash-2" : "undo-2"} size={12} />
                  </button>
                </Tooltip>
              ) : (
                <span className="w-7" />
              )
            ) : (
              <span className="px-1 text-[10px] leading-7 text-muted/80 italic">{t("card.props.inherited")}</span>
            )}
          </div>
        );
      })}
      {!readOnly && (
        <div className="pt-0.5">
          <AddSpecificDatePopover
            granularity={granularity as any}
            existingTokens={existingTokens}
            onAdd={handleAddCustomDate}
          />
        </div>
      )}
    </div>
  );
}

/** "+ Add property" popover: name + kind (Text, Number, Select, Date…) or a reference to a type. */
function AddProperty({ onAdd }: { onAdd: (p: PropertyEntry) => void }) {
  const ws = useWorkspace();
  const tr = useT();
  const [name, setName] = useState("");
  const [open, setOpen] = useState(false);
  const roots = ws.types.filter((t) => !t.parentId);
  const add = (kind: PropertyKind, extra: Partial<PropertyEntry> = {}, fallback = tr("card.props.fallbackName")) => {
    onAdd({ id: newId(), name: name.trim() || fallback, kind, value: kind === "cards" || kind === "tags" ? [] : null, fromType: false, ...extra });
    setName("");
    setOpen(false);
  };
  const simple: Array<[PropertyKind, string]> = (["text", "number", "select", "date", "tags", "url", "boolean"] as const).map((k) => [k, tr.dyn(`card.props.kind.${k}`)]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button className="flex h-7 items-center gap-2 rounded-md px-1.5 text-[13px] text-muted/70 transition hover:bg-white/5 hover:text-fg data-[state=open]:bg-white/5 data-[state=open]:text-fg">
          <Icon name="plus" size={14} /> {tr("card.props.add")}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-80 p-2">
        <label className="mb-2 flex h-8 items-center gap-2 rounded-lg bg-white/[0.06] px-2">
          <Icon name="text-cursor-input" size={14} className="text-muted" />
          <input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder={tr("card.props.namePlaceholder")} className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
        </label>
        <div className="px-1 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">{tr("card.props.type")}</div>
        <div className="grid grid-cols-2 gap-0.5">
          {simple.map(([k, label]) => (
            <button key={k} onClick={() => add(k, k === "select" ? { options: [] } : k === "date" ? { precision: "day" } : {}, label)} className="flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-white/10">
              <Icon name={KIND_ICONS[k]} size={14} className="text-muted" /> {label}
            </button>
          ))}
        </div>
        <div className="px-1 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">{tr("card.props.references")}</div>
        <div className="grid grid-cols-2 gap-0.5">
          {roots.map((r) => {
            const subs = ws.types.filter((t) => t.parentId === r.id);
            return subs.length ? (
              <DropdownMenu key={r.id}>
                <DropdownTrigger asChild>
                  <button className="flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-white/10">
                    <Icon name={r.icon} size={14} style={{ color: r.color }} />
                    <span className="flex-1 text-left">{r.name}</span>
                    <Icon name="chevron-right" size={12} className="text-muted" />
                  </button>
                </DropdownTrigger>
                <DropdownContent side="right" align="start">
                  <DropdownItem icon={r.icon} onSelect={() => add("cards", { targetTypeIds: [r.id], icon: r.icon }, r.name)}>
                    {tr("card.props.any", { name: r.name })}
                  </DropdownItem>
                  <DropdownSeparator />
                  {subs.map((s) => (
                    <DropdownItem key={s.id} icon={s.icon} onSelect={() => add("cards", { targetTypeIds: [s.id], icon: s.icon }, s.name)}>
                      {s.name}
                    </DropdownItem>
                  ))}
                </DropdownContent>
              </DropdownMenu>
            ) : (
              <button key={r.id} onClick={() => add("cards", { targetTypeIds: [r.id], icon: r.icon }, r.name)} className="flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-white/10">
                <Icon name={r.icon} size={14} style={{ color: r.color }} /> {r.name}
              </button>
            );
          })}
          <button onClick={() => add("cards", {}, tr("card.props.related"))} className="flex h-8 items-center gap-2 rounded-lg px-2 text-[13px] hover:bg-white/10">
            <Icon name="files" size={14} className="text-muted" /> {tr("card.props.anyCard")}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Property rows under the card title. */
export function Properties({
  props,
  typeId,
  readOnly,
  onChange,
  translation,
  contexts: cardContexts,
  onContextsChange,
}: {
  props: PropertyEntry[];
  typeId?: string | null;
  readOnly?: boolean;
  onChange: (next: PropertyEntry[]) => void;
  translation?: PropsTranslation;
  /** The card's property contexts (ordered ids, `meta.contexts`) — app/lib/contexts.ts. */
  contexts?: string[];
  /** Without it the card can't add or remove contexts (the strip still shows existing ones). */
  onContextsChange?: (ids: string[]) => void;
}) {
  const t = useT();
  const ws = useWorkspace();
  // Contexts: a "viewing as" switch, local to this editor. Not while translating (values there are the default's).
  const ctxIds = cardContexts ?? [];
  const [ctxPick, setCtxPick] = useState<string | null>(null);
  const [created, setCreated] = useState<PropContext[]>([]);
  const known = useContextLookup(created);
  const ctx = !translation && ctxPick && ctxIds.includes(ctxPick) ? ctxPick : null;
  const counts = useMemo(() => Object.fromEntries(ctxIds.map((id) => [id, countInContext(props, id)])), [ctxIds, props]);
  const addContext = (c: PropContext) => {
    if (!ws.contexts?.some((x) => x.id === c.id)) setCreated((l) => [...l, c]);
    if (!ctxIds.includes(c.id)) onContextsChange?.([...ctxIds, c.id]);
    setCtxPick(c.id);
  };
  const removeContext = (id: string) => {
    if (props.some((p) => contextOf(p, id))) onChange(props.map((p) => withoutContext(p, id)));
    onContextsChange?.(ctxIds.filter((x) => x !== id));
    if (ctxPick === id) setCtxPick(null);
  };
  const moveContext = (id: string, by: -1 | 1) => {
    const i = ctxIds.indexOf(id);
    const j = i + by;
    if (i < 0 || j < 0 || j >= ctxIds.length) return;
    const next = [...ctxIds];
    [next[i], next[j]] = [next[j], next[i]];
    onContextsChange?.(next);
  };
  const replace = (id: string, next: PropertyEntry) => onChange(props.map((p) => (p.id === id ? next : p)));
  const cardType = typeId ? ws.types.find((t) => t.id === typeId) : null;
  const temporalDisplay = cardType?.settings?.temporalDisplay ?? "latest";
  const temporal = useTemporal();
  // values over time: temporal worlds, not while translating
  const timed = temporal.active && !translation;
  const [openTimed, setOpenTimed] = useState<Set<string>>(() => new Set());
  const toggleTimed = (id: string) =>
    setOpenTimed((s) => {
      const n = new Set(s);
      if (!n.delete(id)) n.add(id);
      return n;
    });
  const update = (id: string, patch: Partial<PropertyEntry>) => onChange(props.map((p) => (p.id === id ? { ...p, ...patch } : p)));
  const [dragId, setDragId] = useState<string | null>(null);
  const [drop, setDrop] = useState<{ id: string; after: boolean } | null>(null);
  const endDrag = () => {
    setDragId(null);
    setDrop(null);
  };
  const reorder = () => {
    if (!dragId || !drop || dragId === drop.id) return endDrag();
    const moving = props.find((p) => p.id === dragId)!;
    const rest = props.filter((p) => p.id !== dragId);
    const at = rest.findIndex((p) => p.id === drop.id) + (drop.after ? 1 : 0);
    onChange([...rest.slice(0, at), moving, ...rest.slice(at)]);
    endDrag();
  };

  const handleMainValueChange = (prop: PropertyEntry, newValue: PropertyValue, shown: PropertyValue) => {
    if (ctx) {
      const c = contextOf(prop, ctx) ?? { contextId: ctx };
      const own = (c.temporal ?? []).filter((o) => isKnownEpochOrDate(o.sinceEpochId, temporal.index));
      if (timed && temporalDisplay === "latest" && own.length) {
        const target = latestOverride(c, temporal.index);
        if (target) {
          replace(prop.id, withContext(prop, ctx, { ...c, temporal: (c.temporal ?? []).map((o) => (o === target ? { ...o, value: newValue } : o)) }));
          return;
        }
      }
      // typing the value it already inherits doesn't create a context value
      if (c.value === undefined && same(newValue, shown)) return;
      replace(prop.id, withContext(prop, ctx, { ...c, value: newValue }));
      return;
    }
    const hasOverrides = (prop.temporal ?? []).some((o) => isKnownEpochOrDate(o.sinceEpochId, temporal.index));
    if (timed && temporalDisplay === "latest" && hasOverrides) {
      const target = latestOverride(prop, temporal.index);
      if (target) {
        const nextTemporal = (prop.temporal ?? []).map((o) =>
          o === target || (o.sinceEpochId === target.sinceEpochId && o.untilEpochId === target.untilEpochId)
            ? { ...o, value: newValue }
            : o,
        );
        update(prop.id, { temporal: nextTemporal });
        return;
      }
    }
    update(prop.id, { value: newValue });
  };
  const showStrip = !translation && ctxIds.length > 0;
  return (
    <div className="space-y-px" onDragEnd={endDrag}>
      {showStrip && (
        <ContextStrip
          ids={ctxIds}
          active={ctx}
          counts={counts}
          readOnly={readOnly || !onContextsChange}
          known={known}
          onSelect={setCtxPick}
          onAdd={addContext}
          onRemove={removeContext}
          onMove={moveContext}
        />
      )}
      {props.map((p, i) => {
        const ptr = translation?.values[p.id];
        const cv = ctx ? contextOf(p, ctx) : null;
        const timeline = ctx ? (cv?.temporal ?? []) : (p.temporal ?? []);
        const overrides = timeline.filter((o) => isKnownEpochOrDate(o.sinceEpochId, temporal.index)).length;
        const open = timed && openTimed.has(p.id);
        // in a context, latestValueIn already falls back to the context's baseline, then the default's latest value
        const showLatest = timed && temporalDisplay === "latest" && (!!ctx || overrides > 0);
        const displayProp = ctx
          ? { ...p, value: showLatest ? latestValueIn(p, ctx, temporal.index) : baselineIn(p, ctx) }
          : showLatest
            ? { ...p, value: latestValue(p, temporal.index) }
            : p;
        // in a context, a row without its own value shows the default's (muted)
        const inherits = !!ctx && !hasContextValues(cv);
        return (
        <div
          key={p.id}
          className={cn(
            "group/prop relative",
            PROP_GRID,
            (timed || ctx) && "@md:grid-cols-[minmax(104px,148px)_1fr_auto]",
            dragId === p.id && "opacity-40",
          )}
          onDragOver={(e) => {
            if (!dragId || dragId === p.id) return;
            e.preventDefault();
            const r = e.currentTarget.getBoundingClientRect();
            const after = e.clientY > r.top + r.height / 2;
            if (drop?.id !== p.id || drop.after !== after) setDrop({ id: p.id, after });
          }}
          onDrop={(e) => {
            e.preventDefault();
            reorder();
          }}
        >
          {drop?.id === p.id && dragId !== p.id && (
            <div className={cn("pointer-events-none absolute inset-x-0 z-10 h-0.5 rounded-full bg-accent", drop.after ? "-bottom-px" : "-top-px")} />
          )}
          {!readOnly && (
            <Tooltip content={t("card.props.dragHint")} side="left">
              <button
                type="button"
                draggable
                aria-label={t("card.props.dragHint")}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", p.id);
                  const row = e.currentTarget.parentElement;
                  if (row) e.dataTransfer.setDragImage(row, 16, 14);
                  setDragId(p.id);
                }}
                className="absolute top-0.5 right-full mr-1 hidden h-6 w-5 cursor-grab place-items-center rounded text-muted opacity-0 transition group-hover/prop:opacity-100 hover:bg-white/10 hover:text-fg active:cursor-grabbing @md:grid"
              >
                <Icon name="grip-vertical" size={13} />
              </button>
            </Tooltip>
          )}
          <DropdownMenu>
            <DropdownTrigger asChild disabled={readOnly}>
              <button className={cn(PROP_LABEL, "col-start-1 row-start-1", !readOnly && "transition hover:bg-white/5 hover:text-fg data-[state=open]:bg-white/5 data-[state=open]:text-fg")}>
                <Icon name={p.icon ?? KIND_ICONS[p.kind]} size={14} className="shrink-0 opacity-80" />
                <span className="leading-snug @md:truncate">{ptr?.name || p.name}</span>
              </button>
            </DropdownTrigger>
            <DropdownContent align="start" className="w-60">
              <div className="p-1">
                {translation && <div className="px-1 pb-1 text-[11px] text-muted">{t("content.propName", { language: translation.langName })}</div>}
                <input
                  key={translation?.lang ?? "base"}
                  defaultValue={translation ? (ptr?.name ?? "") : p.name}
                  placeholder={translation ? p.name : undefined}
                  onKeyDown={(e) => e.stopPropagation()}
                  onBlur={(e) =>
                    translation ? translation.onChange(p.id, { name: e.target.value.trim() || undefined }) : e.target.value.trim() && update(p.id, { name: e.target.value.trim() })
                  }
                  className="h-8 w-full rounded-lg bg-white/[0.06] px-2 text-sm outline-none"
                />
              </div>
              <DropdownLabel>{p.fromType ? t("card.props.fromType") : t("card.props.thisCard")}</DropdownLabel>
              {(p.kind === "select" || p.kind === "tags") && translation && (
                <DropdownSub>
                  <DropdownSubTrigger icon="languages">{t("content.optionLabels", { language: translation.langName })}</DropdownSubTrigger>
                  <DropdownSubContent className="w-64 space-y-1 p-2">
                    {(p.options ?? []).map((o) => (
                      <label key={o} className="grid grid-cols-[1fr_1fr] items-center gap-2 text-xs">
                        <span className="truncate text-muted">{o}</span>
                        <input
                          defaultValue={ptr?.options?.[o] ?? ""}
                          onKeyDown={(e) => e.stopPropagation()}
                          onBlur={(e) => {
                            const opts = { ...(ptr?.options ?? {}) };
                            if (e.target.value.trim()) opts[o] = e.target.value.trim();
                            else delete opts[o];
                            translation.onChange(p.id, { options: opts });
                          }}
                          className="h-7 w-full rounded-md bg-white/[0.06] px-2 outline-none"
                        />
                      </label>
                    ))}
                  </DropdownSubContent>
                </DropdownSub>
              )}
              {(p.kind === "select" || p.kind === "tags") && !translation && (
                <DropdownSub>
                  <DropdownSubTrigger icon="list">{t("card.props.options")}</DropdownSubTrigger>
                  <DropdownSubContent className="w-56 p-2">
                    {(p.options ?? []).map((o) => (
                      <div key={o} className="flex items-center justify-between rounded px-1 py-0.5 text-sm">
                        {o}
                        <button onClick={() => update(p.id, { options: (p.options ?? []).filter((x) => x !== o) })} className="opacity-50 hover:opacity-100">
                          <Icon name="x" size={12} />
                        </button>
                      </div>
                    ))}
                    <input
                      placeholder={t("card.props.newOption")}
                      onKeyDown={(e) => {
                        e.stopPropagation();
                        const v = e.currentTarget.value.trim();
                        if (e.key === "Enter" && v) {
                          update(p.id, { options: [...(p.options ?? []), v] });
                          e.currentTarget.value = "";
                        }
                      }}
                      className="mt-1 h-7 w-full rounded-md bg-white/[0.06] px-2 text-xs outline-none"
                    />
                  </DropdownSubContent>
                </DropdownSub>
              )}
              {(p.kind === "card" || p.kind === "cards") && (
                <DropdownItem
                  icon="repeat"
                  onSelect={() => {
                    const convert = (v: PropertyValue): PropertyValue => (p.kind === "card" ? (v ? [String(v)] : []) : Array.isArray(v) ? (v[0] ?? null) : null);
                    // every value: default, over time, and per context
                    replace(p.id, { ...mapAllValues(p, convert), kind: p.kind === "card" ? "cards" : "card" });
                  }}
                >
                  {p.kind === "card" ? t("card.props.allowMultiple") : t("card.props.singleOnly")}
                </DropdownItem>
              )}
              <DropdownItem icon="arrow-up" disabled={i === 0} onSelect={() => onChange(props.map((x, j) => (j === i - 1 ? p : j === i ? props[i - 1] : x)))}>
                {t("common.moveUp")}
              </DropdownItem>
              <DropdownItem icon="arrow-down" disabled={i === props.length - 1} onSelect={() => onChange(props.map((x, j) => (j === i + 1 ? p : j === i ? props[i + 1] : x)))}>
                {t("common.moveDown")}
              </DropdownItem>
              <DropdownSeparator />
              <DropdownItem icon="trash-2" danger onSelect={() => onChange(props.filter((x) => x.id !== p.id))}>
                {t("card.props.delete")}
              </DropdownItem>
            </DropdownContent>
          </DropdownMenu>
          <div className={cn("col-span-2 row-start-2 min-w-0 pl-5 @md:col-span-1 @md:col-start-2 @md:row-start-1 @md:pl-0", inherits && "opacity-55")} title={inherits ? t("card.contexts.inheritsHint") : undefined}>
            <ValueEditor
              key={ctx ?? "default"}
              prop={displayProp}
              readOnly={readOnly}
              onChange={(value) => handleMainValueChange(p, value, displayProp.value)}
              tr={ptr}
              onTr={translation ? (patch) => translation.onChange(p.id, patch) : undefined}
              lang={translation?.lang}
            />
          </div>
          {(timed || ctx) && (
          <div className="col-start-2 row-start-1 flex items-start justify-end @md:col-start-3">
          {ctx && !readOnly && hasContextValues(cv) && (
            <Tooltip content={t("card.contexts.reset")}>
              <button
                aria-label={t("card.contexts.reset")}
                onClick={() => replace(p.id, withoutContext(p, ctx))}
                className="grid h-7 w-7 place-items-center rounded-md text-muted transition hover:bg-white/5 hover:text-fg"
              >
                <Icon name="undo-2" size={13} />
              </button>
            </Tooltip>
          )}
          {timed && (
            <Tooltip content={overrides ? t("card.props.temporalCount", { count: overrides }) : t("card.props.temporal")}>
              <button
                aria-label={t("card.props.temporal")}
                aria-expanded={open}
                disabled={readOnly && !overrides}
                onClick={() => toggleTimed(p.id)}
                className={cn(
                  "flex h-7 min-w-7 items-center justify-center gap-0.5 rounded-md px-1 text-muted transition hover:bg-white/5 hover:text-fg",
                  overrides ? "text-accent" : !open && "opacity-40 group-hover:opacity-100 focus-visible:opacity-100",
                  open && "bg-white/[0.06] text-fg",
                )}
              >
                <Icon name="clock" size={13} />
                {overrides > 0 && <span className="text-[10px] tabular-nums">{overrides}</span>}
              </button>
            </Tooltip>
          )}
          </div>
          )}
          {open &&
            (ctx ? (
              <TemporalValues
                key={ctx}
                prop={p}
                list={cv?.temporal ?? []}
                resolve={(list, pos) => valueIn(withContext(p, ctx, { ...(cv ?? { contextId: ctx }), temporal: list }), ctx, pos, temporal.index)}
                temporalDisplay={temporalDisplay}
                readOnly={readOnly}
                onChange={(next) => replace(p.id, withContext(p, ctx, { ...(cv ?? { contextId: ctx }), temporal: next }))}
              />
            ) : (
              <TemporalValues
                prop={p}
                temporalDisplay={temporalDisplay}
                readOnly={readOnly}
                onChange={(next) => onChange(props.map((x) => (x.id === p.id ? withTemporal(x, next) : x)))}
              />
            ))}
        </div>
        );
      })}
      {!readOnly && (
        <div className="flex items-center gap-1 pt-0.5">
          <AddProperty onAdd={(p) => onChange([...props, p])} />
          {!translation && onContextsChange && !ctxIds.length && <AddContext compact exclude={ctxIds} onAdd={addContext} />}
        </div>
      )}
    </div>
  );
}
