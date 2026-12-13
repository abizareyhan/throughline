// Floating toolbars shown above the selected zone / pin / text label.
import { Icon } from "~/components/ui/Icon";
import { Select } from "~/components/ui/Input";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { SourceHint } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { BarButton, BarDivider, ColorGrid, ColorPopover, DocPicker, IconPicker, SectionLabel, SliderRow } from "./controls";
import { useMapText } from "./elements";
import {
  DEFAULT_PIN_COLOR,
  DEFAULT_PIN_ICON,
  MAP_FONTS,
  SIZE_LABEL,
  fontStack,
  zoneLabelStyle,
  type MapPin,
  type MapText,
  type MapZone,
  type Pattern,
  type SizeKey,
} from "./types";

const nameInput =
  "h-8 min-w-0 rounded-lg border border-transparent bg-white/[0.06] px-2.5 text-[13px] text-fg outline-none placeholder:text-muted/80 focus:border-accent/50";

function HideToggle({ hidden, onToggle }: { hidden?: boolean; onToggle: () => void }) {
  const t = useT();
  return <BarButton icon={hidden ? "eye-off" : "eye"} label={hidden ? t("map.hiddenFromWiki") : t("map.hideFromWiki")} active={!!hidden} onClick={onToggle} />;
}

export function PatternSwatch({ pattern, color }: { pattern: Pattern; color: string }) {
  const bg: Record<Pattern, string> = {
    none: color,
    hatch: `repeating-linear-gradient(45deg, ${color} 0 2px, transparent 2px 7px)`,
    dots: `radial-gradient(${color} 1.6px, transparent 1.8px) 0 0 / 7px 7px`,
    cross: `repeating-linear-gradient(45deg, ${color} 0 1.5px, transparent 1.5px 7px), repeating-linear-gradient(-45deg, ${color} 0 1.5px, transparent 1.5px 7px)`,
  };
  return <span className="block h-6 w-full rounded-md border border-white/15" style={{ background: bg[pattern], opacity: pattern === "none" ? 0.6 : 1 }} />;
}

// ─── Zone ───────────────────────────────────────────────────────────────────

export function ZoneToolbar({
  zone,
  onChange,
  onDelete,
  layersOrder,
  addPoint,
  onAddPoint,
  selfId,
  onOpen,
  autoFocusName,
  noun = "zone",
}: {
  zone: MapZone;
  autoFocusName?: boolean;
  /** "zone" on image maps, "room" on floor plans. */
  noun?: "zone" | "room";
  onChange: (patch: Partial<MapZone>) => void;
  onDelete: () => void;
  layersOrder: React.ReactNode;
  addPoint: boolean;
  onAddPoint: () => void;
  selfId: string;
  onOpen: (id: string, split: boolean) => void;
}) {
  const ls = zoneLabelStyle(zone);
  const setLs = (p: Partial<typeof ls>) => onChange({ labelStyle: { ...ls, ...p } });
  const t = useT();
  const et = useMapText();
  return (
    <>
      <div className="flex min-w-0 flex-col">
        <input
          autoFocus={autoFocusName}
          value={et.value(zone, "label")}
          lang={et.lang}
          onChange={(e) => onChange(et.patch(zone, "label", e.target.value))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          placeholder={et.placeholder(zone, "label", t(noun === "room" ? "map.room.namePlaceholder" : "map.zone.namePlaceholder"))}
          className={cn(nameInput, "w-36")}
        />
        <SourceHint text={zone.label} className="w-36 px-1" />
      </div>
      <BarDivider />
      <Popover>
        <PopoverTrigger asChild>
          <BarButton icon="type" label={t("map.labelStyle")} />
        </PopoverTrigger>
        <PopoverContent side="top" className="w-64 space-y-3 p-2.5">
          <div>
            <SectionLabel>{t("map.font")}</SectionLabel>
            <Select value={ls.font} onChange={(e) => setLs({ font: e.target.value })} className="h-8 text-[13px]" style={{ fontFamily: fontStack(ls.font) }}>
              {MAP_FONTS.map((f) => (
                <option key={f.name} value={f.name}>
                  {f.name}
                </option>
              ))}
            </Select>
          </div>
          <SliderRow label={t("map.size")} value={ls.size} min={8} max={72} onChange={(size) => setLs({ size })} />
          <div>
            <SectionLabel>{t("map.textColor")}</SectionLabel>
            <ColorGrid value={ls.color} onChange={(color) => setLs({ color })} />
          </div>
          <div>
            <SectionLabel>{t("map.outline")}</SectionLabel>
            <ColorGrid value={ls.outline} onChange={(outline) => setLs({ outline })} />
          </div>
          <SliderRow label={t("map.outlineWidth")} value={ls.outlineWidth} min={0} max={8} step={0.5} onChange={(outlineWidth) => setLs({ outlineWidth })} />
          <SliderRow label={t("map.rotation")} value={ls.rotation} min={-180} max={180} suffix="°" onChange={(rotation) => setLs({ rotation })} />
        </PopoverContent>
      </Popover>
      <DocPicker title={t("map.link.document")} excludeId={selfId} value={zone.cardId} onPick={(id) => onChange({ cardId: id })}>
        <BarButton icon="link" label={zone.cardId ? t("map.link.linkedDocument") : t("map.link.document")} active={!!zone.cardId} />
      </DocPicker>
      {zone.cardId && <BarButton icon="arrow-up-right" label={t("map.link.openDocument")} onClick={(e) => onOpen(zone.cardId!, e.metaKey || e.ctrlKey)} />}
      <BarButton icon="circle-plus" label={t("map.zone.addPoint")} active={addPoint} onClick={onAddPoint} />
      <Popover>
        <PopoverTrigger asChild>
          <BarButton icon="paint-bucket" label={t("map.style")} />
        </PopoverTrigger>
        <PopoverContent side="top" className="w-64 space-y-3 p-2.5">
          <div>
            <SectionLabel>{t("map.fillColor")}</SectionLabel>
            <ColorGrid value={zone.color} onChange={(color) => onChange({ color })} />
          </div>
          <SliderRow label={t("map.opacity")} value={Math.round((zone.opacity ?? 0.25) * 100)} min={0} max={100} suffix="%" onChange={(v) => onChange({ opacity: v / 100 })} />
          <div>
            <SectionLabel>{t("map.pattern")}</SectionLabel>
            <div className="grid grid-cols-4 gap-1.5">
              {(["none", "hatch", "dots", "cross"] as Pattern[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => onChange({ pattern: p })}
                  className={cn("rounded-lg border p-1 text-[10px] capitalize text-fg/80", (zone.pattern ?? "none") === p ? "border-accent/60 bg-accent/10" : "border-line hover:bg-white/5")}
                >
                  <PatternSwatch pattern={p} color={zone.color} />
                  <span className="mt-0.5 block">{t.dyn(`map.pattern.${p}`, undefined, p)}</span>
                </button>
              ))}
            </div>
          </div>
        </PopoverContent>
      </Popover>
      {layersOrder}
      <HideToggle hidden={zone.hidden} onToggle={() => onChange({ hidden: !zone.hidden })} />
      <BarDivider />
      <BarButton icon="trash" label={t(noun === "room" ? "map.room.delete" : "map.zone.delete")} shortcut="Del" danger onClick={onDelete} />
    </>
  );
}

// ─── Pin ────────────────────────────────────────────────────────────────────

export function SizeMenu({ value, onChange }: { value: SizeKey; onChange: (s: SizeKey) => void }) {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <BarButton icon="ruler" label={t("map.size")}>
          <span className="text-[11px] font-semibold tracking-wide">{value === "sm" ? t("map.size.smShort") : value === "lg" ? t("map.size.lgShort") : t("map.size.mdShort")}</span>
        </BarButton>
      </DropdownTrigger>
      <DropdownContent side="top" className="min-w-36">
        {(["sm", "md", "lg"] as SizeKey[]).map((s) => (
          <DropdownItem key={s} onSelect={() => onChange(s)} icon={value === s ? "check" : "dot"}>
            {t.dyn(`map.size.${s}`, undefined, SIZE_LABEL[s])}
          </DropdownItem>
        ))}
      </DropdownContent>
    </DropdownMenu>
  );
}

export function PinToolbar({
  pin,
  selfId,
  onChange,
  onDelete,
  layersOrder,
  onOpen,
  onCreateCard,
  onCreateMap,
  onOpenMap,
  autoFocusName,
}: {
  pin: MapPin;
  autoFocusName?: boolean;
  selfId: string;
  onChange: (patch: Partial<MapPin>) => void;
  onDelete: () => void;
  layersOrder: React.ReactNode;
  onOpen: (id: string, split: boolean) => void;
  onCreateCard: () => void;
  onCreateMap: () => void;
  onOpenMap: (split: boolean) => void;
}) {
  const t = useT();
  const et = useMapText();
  return (
    <>
      <IconPicker icon={pin.icon || DEFAULT_PIN_ICON} color={pin.color} onIcon={(icon) => onChange({ icon })} onColor={(color) => onChange({ color })} />
      <BarButton icon="rotate-ccw" label={t("map.pin.resetStyle")} onClick={() => onChange({ icon: DEFAULT_PIN_ICON, color: DEFAULT_PIN_COLOR, size: "md" })} />
      <ColorPopover value={pin.color} onChange={(color) => onChange({ color })} />
      <SizeMenu value={pin.size} onChange={(size) => onChange({ size })} />
      <div className="flex min-w-0 flex-col">
        <input
          autoFocus={autoFocusName}
          value={et.value(pin, "label")}
          lang={et.lang}
          onChange={(e) => onChange(et.patch(pin, "label", e.target.value))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          placeholder={et.placeholder(pin, "label", t("map.pin.namePlaceholder"))}
          className={cn(nameInput, "w-32")}
        />
        <SourceHint text={pin.label} className="w-32 px-1" />
      </div>
      <BarDivider />
      <DocPicker
        title={t("map.link.card")}
        kinds={["card"]}
        value={pin.cardId}
        onPick={(id, d) => onChange({ cardId: id, ...(id && d && !pin.label.trim() ? { label: d.title } : {}) })}
        createLabel={t("map.link.newCard")}
        onCreate={onCreateCard}
      >
        <BarButton icon="file-text" label={pin.cardId ? t("map.link.linkedCard") : t("map.link.card")} active={!!pin.cardId} />
      </DocPicker>
      {pin.cardId && <BarButton icon="arrow-up-right" label={t("map.link.openCard")} onClick={(e) => onOpen(pin.cardId!, e.metaKey || e.ctrlKey)} />}
      <DocPicker
        title={t("map.pin.nestedMap")}
        kinds={["map"]}
        excludeId={selfId}
        value={pin.childMapId}
        onPick={(id, d) => onChange({ childMapId: id, ...(id && d && !pin.label.trim() ? { label: d.title } : {}) })}
        createLabel={t("map.pin.newChildMap")}
        onCreate={onCreateMap}
      >
        <BarButton icon="map" label={pin.childMapId ? t("map.pin.linkedChildMap") : t("map.pin.linkChildMap")} active={!!pin.childMapId} />
      </DocPicker>
      {pin.childMapId && <BarButton icon="map-pinned" label={t("map.pin.openMap")} onClick={(e) => onOpenMap(e.metaKey || e.ctrlKey)} />}
      {layersOrder}
      <HideToggle hidden={pin.hidden} onToggle={() => onChange({ hidden: !pin.hidden })} />
      <BarDivider />
      <BarButton icon="trash" label={t("map.pin.delete")} shortcut="Del" danger onClick={onDelete} />
    </>
  );
}

// ─── Text ───────────────────────────────────────────────────────────────────

export function TextToolbar({
  label,
  onChange,
  onDelete,
  layersOrder,
  onEdit,
}: {
  label: MapText;
  onChange: (patch: Partial<MapText>) => void;
  onDelete: () => void;
  layersOrder: React.ReactNode;
  onEdit: () => void;
}) {
  const size = typeof label.size === "number" ? "md" : label.size;
  const t = useT();
  return (
    <>
      <ColorPopover value={label.color} onChange={(color) => onChange({ color })} />
      <DropdownMenu>
        <DropdownTrigger asChild>
          <BarButton icon="type" label={t("map.font")} className="w-auto px-2">
            <span className="flex items-center gap-1 text-[12px]" style={{ fontFamily: fontStack(label.font) }}>
              {label.font || t("map.font")}
              <Icon name="chevron-down" size={12} className="opacity-60" />
            </span>
          </BarButton>
        </DropdownTrigger>
        <DropdownContent side="top" className="max-h-80 min-w-48 overflow-y-auto scrollbar-thin">
          {MAP_FONTS.map((f) => (
            <DropdownItem key={f.name} onSelect={() => onChange({ font: f.name })} icon={label.font === f.name ? "check" : "dot"}>
              <span style={{ fontFamily: f.stack }}>{f.name}</span>
            </DropdownItem>
          ))}
        </DropdownContent>
      </DropdownMenu>
      <SizeMenu value={size} onChange={(s) => onChange({ size: s })} />
      <BarButton icon="bold" label={t("map.bold")} active={label.bold} onClick={() => onChange({ bold: !label.bold })} />
      <BarButton icon="italic" label={t("map.italic")} active={label.italic} onClick={() => onChange({ italic: !label.italic })} />
      <BarButton icon="pencil" label={t("map.text.edit")} onClick={onEdit} />
      <SourceHint text={label.text} className="mt-0 max-w-40 px-1" />
      {layersOrder}
      <HideToggle hidden={label.hidden} onToggle={() => onChange({ hidden: !label.hidden })} />
      <BarDivider />
      <BarButton icon="trash" label={t("map.text.delete")} shortcut="Del" danger onClick={onDelete} />
    </>
  );
}
