// Small shared controls for the map editor toolbars.
import { forwardRef, useState } from "react";
import { Checkbox } from "~/components/ui/Checkbox";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { IconPanel } from "~/components/ui/IconPicker";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { Slider } from "~/components/ui/Slider";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { DocSummary } from "~/lib/types";
import { KIND_META, useWorkspace } from "~/workspace/context";
import { SWATCHES, type MapLayer } from "./types";

type BarButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & {
  icon: string;
  label: string;
  shortcut?: string;
  active?: boolean;
  danger?: boolean;
  iconColor?: string;
  tipSide?: "top" | "bottom" | "left" | "right";
};

export const BarButton = forwardRef<HTMLButtonElement, BarButtonProps>(function BarButton(
  { icon, label, shortcut, active, danger, iconColor, tipSide = "top", className, children, ...rest },
  ref,
) {
  return (
    <Tooltip
      side={tipSide}
      content={
        shortcut ? (
          <span>
            {label} <span className="ml-1 opacity-60">{shortcut}</span>
          </span>
        ) : (
          label
        )
      }
    >
      <button
        ref={ref}
        type="button"
        aria-label={label}
        aria-pressed={active}
        className={cn(
          "grid h-8 min-w-8 shrink-0 place-items-center rounded-lg px-1.5 text-fg/75 transition-colors hover:bg-white/10 hover:text-fg disabled:pointer-events-none disabled:opacity-40",
          active && "bg-white/15 text-fg",
          danger && "text-rose-300 hover:bg-rose-500/15 hover:text-rose-200",
          className,
        )}
        {...rest}
      >
        {children ?? <Icon name={icon} size={16} style={iconColor ? { color: iconColor } : undefined} />}
      </button>
    </Tooltip>
  );
});

export const BarDivider = () => <div className="mx-0.5 h-5 w-px shrink-0 bg-line" />;

export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("px-1 pb-1.5 text-[10.5px] font-medium tracking-wide text-muted uppercase", className)}>{children}</div>;
}

export function ColorGrid({ value, onChange, custom = true }: { value?: string; onChange: (c: string) => void; custom?: boolean }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      {SWATCHES.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={t("map.colorSwatch", { color: c })}
          onClick={() => onChange(c)}
          className={cn(
            "h-5 w-5 rounded-full border border-white/20 transition hover:scale-110",
            value?.toLowerCase() === c && "ring-2 ring-accent ring-offset-1 ring-offset-black/50",
          )}
          style={{ background: c }}
        />
      ))}
      {custom && <ColorPicker value={value} onChange={onChange} swatches={false} label={t("map.customColor")} />}
    </div>
  );
}

export function ColorPopover({ value, onChange, label }: { value: string; onChange: (c: string) => void; label?: string }) {
  const t = useT();
  const text = label ?? t("map.color");
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton icon="palette" label={text}>
          <span className="h-4 w-4 rounded-full border border-white/40 shadow-inner" style={{ background: value }} />
        </BarButton>
      </PopoverTrigger>
      <PopoverContent side="top" className="w-[228px] p-2.5">
        <SectionLabel>{text}</SectionLabel>
        <ColorGrid value={value} onChange={onChange} />
      </PopoverContent>
    </Popover>
  );
}

export function SliderRow({
  label,
  value,
  min,
  max,
  step = 1,
  suffix = "",
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  suffix?: string;
  onChange: (v: number) => void;
}) {
  return (
    <div className="px-1">
      <div className="mb-1 flex justify-between text-[10.5px] font-medium tracking-wide text-muted uppercase">
        <span>{label}</span>
        <span className="text-fg/80 normal-case tabular-nums">
          {Math.round(value * 100) / 100}
          {suffix}
        </span>
      </div>
      <Slider min={min} max={max} step={step} value={value} onChange={onChange} aria-label={label} />
    </div>
  );
}

/** Link picker over the live document list (never stale — reads ws.docs). */
export function DocPicker({
  children,
  title,
  kinds,
  excludeId,
  value,
  onPick,
  createLabel,
  onCreate,
}: {
  children: React.ReactElement;
  title: string;
  kinds?: string[];
  excludeId?: string;
  value?: string | null;
  onPick: (id: string | null, doc?: DocSummary) => void;
  createLabel?: string;
  onCreate?: () => void;
}) {
  const ws = useWorkspace();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const all = ws.docs.filter((d) => d.id !== excludeId && (!kinds || kinds.includes(d.kind)));
  const needle = q.trim().toLowerCase();
  const list = needle ? all.filter((d) => d.title.toLowerCase().includes(needle) || d.aliases?.some((a) => a.toLowerCase().includes(needle))) : all;
  const current = value ? ws.docById.get(value) : null;
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQ("");
      }}
    >
      <PopoverTrigger asChild>{children}</PopoverTrigger>
      <PopoverContent side="top" className="w-72 p-1.5">
        <SectionLabel className="px-1.5 pt-0.5">{title}</SectionLabel>
        <label className="mb-1 flex h-8 items-center gap-2 rounded-lg bg-white/5 px-2 text-muted">
          <Icon name="search" size={13} />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && list[0]) {
                onPick(list[0].id, list[0]);
                setOpen(false);
              }
            }}
            placeholder={t("map.docPicker.search")}
            className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted"
          />
        </label>
        {current && (
          <div className="mb-1 flex items-center gap-2 rounded-lg border border-accent/30 bg-accent/10 px-2 py-1.5 text-xs">
            <Icon name="link" size={12} className="text-accent" />
            <span className="flex-1 truncate">{current.title || t("common.untitled")}</span>
            <button
              type="button"
              onClick={() => {
                onPick(null);
                setOpen(false);
              }}
              className="rounded px-1.5 py-0.5 text-rose-300 hover:bg-rose-500/15"
            >
              {t("map.docPicker.unlink")}
            </button>
          </div>
        )}
        <div className="max-h-64 overflow-y-auto scrollbar-thin">
          {list.slice(0, 200).map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => {
                onPick(d.id, d);
                setOpen(false);
              }}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-white/10"
            >
              {d.coverUrl ? (
                <img src={d.coverUrl} alt="" className="h-5 w-5 shrink-0 rounded object-cover" />
              ) : (
                <Icon name={ws.docIcon(d)} size={14} style={{ color: ws.docColor(d) }} className="shrink-0" />
              )}
              <span className="flex-1 truncate">{d.title || t("common.untitled")}</span>
              <span className="text-[10px] text-muted">{d.kind === "card" ? (d.typeId && ws.typeById.get(d.typeId)?.name) || t("kind.card") : t.dyn(`kind.${d.kind}`, undefined, KIND_META[d.kind]?.label)}</span>
              {d.id === value && <Icon name="check" size={13} className="text-accent" />}
            </button>
          ))}
          {!list.length && <div className="px-2 py-6 text-center text-xs text-muted">{all.length ? t("map.docPicker.noMatches") : t("map.docPicker.empty")}</div>}
        </div>
        {onCreate && (
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              onCreate();
            }}
            className="mt-1 flex h-8 w-full items-center gap-2 rounded-lg px-2 text-sm text-accent hover:bg-white/10"
          >
            <Icon name="plus" size={14} />
            {createLabel ?? t("map.docPicker.createNew")}
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}

export type OrderOp = "forward" | "front" | "backward" | "back";

export function LayersOrderPopover({
  layers,
  assigned,
  onToggle,
  onOrder,
}: {
  layers: MapLayer[];
  assigned: string[];
  onToggle: (layerId: string, on: boolean) => void;
  onOrder: (op: OrderOp) => void;
}) {
  const t = useT();
  const ops: Array<[OrderOp, string, string]> = [
    ["forward", t("map.order.forward"), "arrow-up"],
    ["front", t("map.order.front"), "chevrons-up"],
    ["backward", t("map.order.backward"), "arrow-down"],
    ["back", t("map.order.back"), "chevrons-down"],
  ];
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton icon="layers" label={t("map.layersOrder.button")} />
      </PopoverTrigger>
      <PopoverContent side="top" className="w-60 p-2">
        <SectionLabel>{t("map.layersOrder.assign")}</SectionLabel>
        <p className="px-1 pb-1.5 text-[11px] leading-snug text-muted">{t("map.layersOrder.assignHint")}</p>
        {layers.map((l) => (
          <label key={l.id} className="flex h-8 cursor-pointer items-center gap-2 rounded-lg px-1.5 text-sm hover:bg-white/5">
            <Checkbox checked={assigned.includes(l.id)} onChange={(on) => onToggle(l.id, on)} aria-label={t("map.layersOrder.showOn", { name: l.name })} />
            <span className="flex-1 truncate">{l.name}</span>
            {!l.visible && <Icon name="eye-off" size={12} className="text-muted" />}
          </label>
        ))}
        {!layers.length && <div className="px-1.5 py-2 text-xs text-muted">{t("map.layersOrder.noLayers")}</div>}
        <div className="my-2 h-px bg-line" />
        <SectionLabel>{t("map.layersOrder.order")}</SectionLabel>
        <div className="grid grid-cols-2 gap-1">
          {ops.map(([op, label, icon]) => (
            <button key={op} type="button" onClick={() => onOrder(op)} className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-left text-xs text-fg/85 hover:bg-white/10">
              <Icon name={icon} size={13} className="opacity-70" />
              {label}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Pin icon + colour: the shared full-lucide IconPanel (search, groups, recents) with the map swatches. */
export function IconPicker({ icon, color, onIcon, onColor }: { icon: string; color: string; onIcon: (n: string) => void; onColor: (c: string) => void }) {
  const t = useT();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton icon={icon} label={t("map.icon")} iconColor={color} />
      </PopoverTrigger>
      <PopoverContent side="top" collisionPadding={8} className="w-[322px] p-2">
        <IconPanel value={icon} onChange={onIcon} color={color} colors={SWATCHES} onColorChange={onColor} />
      </PopoverContent>
    </Popover>
  );
}
