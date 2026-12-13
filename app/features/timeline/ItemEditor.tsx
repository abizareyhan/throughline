import { useMemo } from "react";
import { Button } from "~/components/ui/Button";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { IconPicker } from "~/components/ui/IconPicker";
import { Input, Textarea } from "~/components/ui/Input";
import { Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { SourceHint, useElementText } from "~/features/card/translation";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";
import { useTemporal } from "~/features/epochs/useTemporal";
import { findEpochForDate, valueAt } from "~/lib/epochs";
import { lookAt } from "~/lib/looks";
import type { CardAppearance } from "~/lib/types";
import { type Cal, type TLDate, type Unit, precisionOf, truncate } from "./calendar";
import { CardPicker } from "./CardPicker";
import { DatePicker } from "./DateInput";
import { GRANULARITIES, ITEM_COLORS, type TimelineItem, type TimelineLane, isPhase } from "./model";

const sectionLabel = "mb-1 text-[11px] font-medium tracking-wide text-muted uppercase";
const PRECISION_KEY = {
  year: "views.timeline.precisionYear",
  month: "views.timeline.precisionMonth",
  day: "views.timeline.precisionDay",
  hour: "views.timeline.precisionHour",
} as const satisfies Record<Unit, string>;

export function ItemEditor({
  item,
  cal,
  lanes,
  readOnly,
  onChange,
  onDelete,
  onOpenCard,
}: {
  item: TimelineItem;
  cal: Cal;
  lanes: TimelineLane[];
  readOnly?: boolean;
  onChange: (patch: Partial<TimelineItem>) => void;
  onDelete: () => void;
  onOpenCard: (id: string) => void;
}) {
  const t = useT();
  const et = useElementText();
  const precision = precisionOf(item.start);

  const setStart = (start: TLDate) => {
    if (isPhase(item) && item.end && cal.pos(start) > cal.pos(item.end)) onChange({ start: item.end, end: start });
    else onChange({ start });
  };
  const setEnd = (end: TLDate) => {
    if (cal.pos(end) < cal.pos(item.start)) onChange({ start: end, end: item.start });
    else onChange({ end });
  };
  const setPrecision = (u: Unit) => onChange({ start: truncate(item.start, u), end: item.end ? truncate(item.end, u) : item.end });
  const setType = (type: "event" | "phase") => {
    if (type === item.type) return;
    onChange(type === "phase" ? { type: "phase", end: item.end ?? cal.add(item.start, precision, precision === "year" ? 10 : 3) } : { type: "event", end: null });
  };

  if (readOnly) {
    return (
      <div className="w-72 space-y-2">
        {item.imageUrl && <img src={item.imageUrl} alt="" className="h-32 w-full rounded-lg object-cover" />}
        <div className="flex items-center gap-2">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full" style={{ background: `${item.color}33`, color: item.color }}>
            <Icon name={item.icon} size={14} />
          </span>
          <div className="min-w-0">
            <div className="truncate font-semibold">{et.text(item, "title") || t("common.untitled")}</div>
            <div className="text-xs text-muted">
              {isPhase(item) && item.end == null
                ? `${cal.format(item.start)} — ${t("views.timeline.present")}`
                : cal.formatRange(item.start, isPhase(item) ? item.end : null)}
            </div>
          </div>
        </div>
        {et.text(item, "description") && <p className="text-[13px] leading-relaxed whitespace-pre-wrap text-fg/85">{et.text(item, "description")}</p>}
        <LinkedCards ids={item.cardIds} onOpen={onOpenCard} />
      </div>
    );
  }

  return (
    <div className="w-[330px] space-y-3">
      <div className="flex items-center gap-1">
        <div className="inline-flex rounded-lg bg-white/5 p-0.5">
          {(["event", "phase"] as const).map((ty) => (
            <button
              key={ty}
              onClick={() => setType(ty)}
              className={cn("h-6 rounded-md px-2.5 text-xs font-medium", (ty === "phase" ? isPhase(item) : item.type === ty) ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
            >
              {ty === "event" ? t("views.timeline.event") : t("views.timeline.phase")}
            </button>
          ))}
        </div>
        <div className="flex-1" />
        <Tooltip content={item.hidden ? t("views.timeline.hiddenFromWiki") : t("views.timeline.hideFromWiki")}>
          <Button size="icon-sm" aria-label={t("views.timeline.toggleHidden")} onClick={() => onChange({ hidden: !item.hidden })} className={item.hidden ? "text-rose-300" : ""}>
            <Icon name={item.hidden ? "eye-off" : "eye"} size={14} />
          </Button>
        </Tooltip>
        <Tooltip content={t("common.delete")}>
          <Button size="icon-sm" aria-label={t("views.timeline.deleteItem")} onClick={onDelete} className="hover:text-rose-300">
            <Icon name="trash" size={14} />
          </Button>
        </Tooltip>
      </div>

      <div className="flex items-center gap-2">
        <IconPicker value={item.icon} color={item.color} onChange={(icon) => onChange({ icon })} className="rounded-full" iconSize={15} />
        <div className="min-w-0 flex-1">
          <Input
            autoFocus
            value={et.value(item, "title")}
            onChange={(e) => onChange(et.patch(item, "title", e.target.value))}
            placeholder={et.placeholder(item, "title", t("views.timeline.title"))}
            lang={et.lang}
            className="h-8 font-medium"
          />
          <SourceHint text={item.title} />
        </div>
      </div>

      <div>
        <div className="mb-1 flex items-center justify-between">
          <span className={sectionLabel}>{isPhase(item) ? t("views.timeline.starts") : t("views.timeline.date")}</span>
          <Select aria-label={t("views.timeline.precision")} variant="ghost" align="end" value={precision} onChange={(e) => setPrecision(e.target.value as Unit)} className="h-6 text-[11px]">
            {GRANULARITIES.map((g) => (
              <option key={g.id} value={g.id}>
                {t(PRECISION_KEY[g.id])}
              </option>
            ))}
          </Select>
        </div>
        <DatePicker cal={cal} value={item.start} onChange={setStart} />
        {isPhase(item) && (
          <div className="mt-2.5 space-y-1.5">
            <div className="flex items-center justify-between">
              <span className={sectionLabel}>{t("views.timeline.ends")}</span>
              <button
                type="button"
                onClick={() => {
                  if (item.end == null) {
                    onChange({ end: cal.add(item.start, precision, precision === "year" ? 3 : 1) });
                  } else {
                    onChange({ end: null });
                  }
                }}
                className="text-[11px] text-accent hover:underline"
              >
                {item.end == null ? t("views.timeline.setEndDate") : t("views.timeline.noEndDate")}
              </button>
            </div>
            {item.end != null ? (
              <DatePicker cal={cal} value={item.end} onChange={setEnd} />
            ) : (
              <div className="flex h-8 items-center gap-2 rounded-lg border border-dashed border-accent/40 bg-accent/5 px-2.5 text-xs text-accent">
                <Icon name="infinity" size={13} />
                <span>{t("views.timeline.ongoing")}</span>
              </div>
            )}
          </div>
        )}
      </div>

      <div>
        <div className={sectionLabel}>{t("views.timeline.colour")}</div>
        <div className="flex flex-wrap items-center gap-1.5">
          {ITEM_COLORS.map((c) => (
            <button
              key={c}
              aria-label={t("views.canvas.colour", { color: c })}
              onClick={() => onChange({ color: c })}
              className={cn("h-5 w-5 rounded-full ring-offset-2 ring-offset-neutral-900", item.color === c && "ring-2 ring-white/80")}
              style={{ background: c }}
            />
          ))}
          <ColorPicker value={item.color} onChange={(color) => onChange({ color })} label={t("views.timeline.customColour")} />
        </div>
      </div>

      <div>
        <div className={sectionLabel}>{t("views.timeline.image")}</div>
        {item.imageUrl ? (
          <div className="group relative">
            <img src={item.imageUrl} alt="" className="h-28 w-full rounded-lg object-cover" />
            <div className="absolute top-1.5 right-1.5 flex gap-1 opacity-0 transition group-hover:opacity-100">
              <MediaPicker
                onSelect={(m) => onChange({ imageUrl: m.url })}
                trigger={
                  <Button size="icon-sm" variant="panel" aria-label={t("views.timeline.changeImage")}>
                    <Icon name="image" size={13} />
                  </Button>
                }
              />
              <Button size="icon-sm" variant="panel" aria-label={t("views.timeline.removeImage")} onClick={() => onChange({ imageUrl: null })}>
                <Icon name="x" size={13} />
              </Button>
            </div>
          </div>
        ) : (
          <MediaPicker
            onSelect={(m) => onChange({ imageUrl: m.url })}
            align="start"
            trigger={
              <Button size="sm" variant="outline">
                <Icon name="image-plus" size={13} /> {t("views.timeline.addImage")}
              </Button>
            }
          />
        )}
      </div>

      <div>
        <div className={sectionLabel}>{t("common.description")}</div>
        <Textarea
          value={et.value(item, "description")}
          onChange={(e) => onChange(et.patch(item, "description", e.target.value))}
          placeholder={et.placeholder(item, "description", t("views.timeline.descriptionPlaceholder"))}
          lang={et.lang}
          className="min-h-16 text-[13px]"
        />
        <SourceHint text={item.description} />
      </div>

      <div>
        <div className={sectionLabel}>{t("views.timeline.linkedCards")}</div>
        <LinkedCards ids={item.cardIds} start={item.start} onOpen={onOpenCard} onRemove={(id) => onChange({ cardIds: item.cardIds.filter((c) => c !== id) })}>
          <CardPicker
            exclude={item.cardIds}
            onPick={(id) => onChange({ cardIds: [...item.cardIds, id] })}
            trigger={
              <button className="flex h-6 items-center gap-1 rounded-md border border-dashed border-line px-2 text-[11px] text-muted hover:text-fg">
                <Icon name="plus" size={12} /> {t("views.timeline.linkCard")}
              </button>
            }
          />
        </LinkedCards>
      </div>

      {lanes.length > 0 && (
        <div>
          <div className={sectionLabel}>{t("views.timeline.lane")}</div>
          <Select aria-label={t("views.timeline.lane")} value={item.laneId ?? ""} onChange={(e) => onChange({ laneId: e.target.value || null })} className="h-8 text-[13px]">
            <option value="">{t("views.timeline.mainLine")}</option>
            {lanes.map((l) => (
              <option key={l.id} value={l.id}>
                {et.text(l, "name")}
              </option>
            ))}
          </Select>
        </div>
      )}
    </div>
  );
}

function LinkedCards({ ids, start, onOpen, onRemove, children }: { ids: string[]; start?: TLDate; onOpen: (id: string) => void; onRemove?: (id: string) => void; children?: React.ReactNode }) {
  const ws = useWorkspace();
  const t = useT();
  const temporal = useTemporal();
  const docTitle = useDocTitle();
  const ep = start ? findEpochForDate(start, ws.epochs) : null;
  if (!ids.length && !children) return null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {ids.map((id) => {
        const d = ws.docById.get(id);
        // The linked card's look at this event's period ("By period" rules), labelled when it isn't the primary.
        const look = d && ep ? lookAt(d, temporal.index.spans.get(ep.id)?.start, temporal.index) : null;
        const resolvedApp = look && !look.isDefault ? look : null;
        const thumb = look?.url ?? d?.coverUrl ?? null;
        return (
          <span key={id} className="flex h-6 max-w-full items-center gap-1 rounded-md bg-white/8 pr-1 pl-1.5 text-[12px]">
            <button onClick={() => onOpen(id)} className="flex min-w-0 items-center gap-1 hover:underline" aria-label={t("views.timeline.openCard")}>
              {thumb ? (
                <img src={thumb} alt="" className="h-4 w-4 rounded-sm object-cover" style={look?.focus ? { objectPosition: `${look.focus.x}% ${look.focus.y}%` } : undefined} />
              ) : (
                <Icon name={d ? ws.docIcon(d) : "file-question-mark"} size={12} style={{ color: d ? ws.docColor(d) : undefined }} />
              )}
              <span className="truncate">{d ? docTitle(d) : t("views.timeline.missingCard")}</span>
              {resolvedApp && <span className="opacity-60 text-[10px]">({resolvedApp.label})</span>}
            </button>
            {onRemove && (
              <button aria-label={t("views.timeline.unlink")} onClick={() => onRemove(id)} className="rounded text-muted hover:text-fg">
                <Icon name="x" size={11} />
              </button>
            )}
          </span>
        );
      })}
      {children}
    </div>
  );
}
