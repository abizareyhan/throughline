// Indoor floor-plan UI: floor tabs, furniture palette, wall / fixture toolbars, plan settings.
import { useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Select } from "~/components/ui/Input";
import { NumberInput } from "~/components/ui/NumberInput";
import { Popover, PopoverContent, PopoverTrigger, Switch, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { SourceHint } from "~/features/card/translation";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import type { Translator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { BarButton, BarDivider, ColorPopover, DocPicker, SectionLabel, SliderRow } from "../controls";
import { useMapText } from "../elements";
import { measureImage } from "../TemplatePicker";
import { PLAN_THEMES, type MapFixture, type MapFloor, type MapWall, type PlanPalette, type PlanSettings, type PlanTheme } from "../types";
import { FIXTURES, FIXTURE_GROUPS, FixtureIcon, fixtureDef, type FixtureGroup } from "./fixtures";

const nameInput =
  "h-8 min-w-0 rounded-lg border border-transparent bg-white/[0.06] px-2.5 text-[13px] text-fg outline-none placeholder:text-muted/80 focus:border-accent/50";

/** Translated furniture / fixture name (key map.fixture.<kind>, English name as fallback). */
export function fixtureLabel(t: Translator, kind: string) {
  const def = fixtureDef(kind);
  return t.dyn(`map.fixture.${def.kind}`, undefined, def.name);
}

const GROUP_KEY: Record<FixtureGroup, string> = {
  "Doors & windows": "doors",
  Structure: "structure",
  Furniture: "furniture",
  "School & office": "school",
  "Kitchen & bath": "kitchen",
  Outdoor: "outdoor",
  Fantasy: "fantasy",
  "Sci-fi": "scifi",
};

function HideToggle({ hidden, onToggle }: { hidden?: boolean; onToggle: () => void }) {
  const t = useT();
  return <BarButton icon={hidden ? "eye-off" : "eye"} label={hidden ? t("map.hiddenFromWiki") : t("map.hideFromWiki")} active={!!hidden} onClick={onToggle} />;
}

// ─── Floors ─────────────────────────────────────────────────────────────────

export function FloorTabs({
  floors,
  activeId,
  plan,
  canEdit,
  onSelect,
  onAdd,
  onPatch,
  onMove,
  onDelete,
  className,
}: {
  floors: MapFloor[];
  activeId: string | null;
  plan: PlanSettings;
  canEdit: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onPatch: (id: string, patch: Partial<MapFloor>) => void;
  onMove: (id: string, dir: -1 | 1) => void;
  onDelete: (id: string) => void;
  className?: string;
}) {
  const t = useT();
  const et = useMapText();
  const [editing, setEditing] = useState<string | null>(null);
  const active = floors.find((f) => f.id === activeId) ?? null;
  if (!canEdit && floors.length <= 1) return null;
  const bg = active?.background ?? null;
  return (
    <div className={cn("panel-raised flex max-w-[calc(100%-24px)] items-center gap-0.5 overflow-x-auto rounded-xl p-1 text-xs shadow-xl scrollbar-thin", className)}>
      <Icon name="layers-2" size={13} className="mx-1 shrink-0 text-accent" />
      {floors.map((f) =>
        editing === f.id && canEdit ? (
          <input
            key={f.id}
            autoFocus
            defaultValue={et.value(f, "name")}
            placeholder={et.placeholder(f, "name")}
            lang={et.lang}
            onBlur={(e) => {
              const v = e.currentTarget.value.trim();
              // While translating this writes `i18n[lang].name` (empty clears the translation).
              if (et.translating) {
                if (v !== et.value(f, "name")) onPatch(f.id, et.patch(f, "name", v));
              } else if (v && v !== f.name) onPatch(f.id, { name: v });
              setEditing(null);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setEditing(null);
            }}
            className="h-7 w-28 rounded-md bg-white/10 px-2 text-xs outline-none"
          />
        ) : (
          <button
            key={f.id}
            type="button"
            onClick={() => onSelect(f.id)}
            onDoubleClick={() => canEdit && setEditing(f.id)}
            aria-label={canEdit ? t("map.floor.renameHint") : et.text(f, "name")}
            className={cn("h-7 shrink-0 rounded-md px-2.5 font-medium whitespace-nowrap transition", f.id === activeId ? "bg-white/15 text-fg" : "text-fg/65 hover:bg-white/8 hover:text-fg")}
          >
            {et.text(f, "name")}
          </button>
        ),
      )}
      {canEdit && active && (
        <Popover>
          <PopoverTrigger asChild>
            <button type="button" aria-label={t("map.floor.options")} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-fg/70 hover:bg-white/10 hover:text-fg">
              <Icon name="ellipsis" size={14} />
            </button>
          </PopoverTrigger>
          <PopoverContent side="bottom" align="start" className="w-64 space-y-2 p-2">
            <SectionLabel>{et.text(active, "name")}</SectionLabel>
            <div className="grid grid-cols-2 gap-1">
              <button type="button" onClick={() => setEditing(active.id)} className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs hover:bg-white/10">
                <Icon name="pencil" size={13} /> {t("common.rename")}
              </button>
              <button
                type="button"
                disabled={floors.length <= 1}
                onClick={() => {
                  if (window.confirm(t("map.floor.deleteConfirm", { name: et.text(active, "name") }))) onDelete(active.id);
                }}
                className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs text-rose-300 hover:bg-rose-500/15 disabled:opacity-40"
              >
                <Icon name="trash" size={13} /> {t("map.floor.delete")}
              </button>
              <button type="button" onClick={() => onMove(active.id, -1)} disabled={floors[0]?.id === active.id} className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs hover:bg-white/10 disabled:opacity-40">
                <Icon name="arrow-left" size={13} /> {t("map.floor.moveLeft")}
              </button>
              <button type="button" onClick={() => onMove(active.id, 1)} disabled={floors.at(-1)?.id === active.id} className="flex h-8 items-center gap-1.5 rounded-lg px-2 text-xs hover:bg-white/10 disabled:opacity-40">
                <Icon name="arrow-right" size={13} /> {t("map.floor.moveRight")}
              </button>
            </div>
            <div className="h-px bg-line" />
            <SectionLabel>{t("map.floor.trace")}</SectionLabel>
            <MediaPicker
              align="start"
              onSelect={async (m) => {
                const size = await measureImage(m.url);
                const scale = Math.round((plan.width / size.width) * 1000) / 1000;
                onPatch(active.id, { background: { url: m.url, width: size.width, height: size.height, x: 0, y: 0, scale, opacity: 0.5 } });
              }}
              trigger={
                <button type="button" className="flex h-8 w-full items-center gap-1.5 rounded-lg border border-dashed border-white/20 px-2 text-xs text-fg/85 hover:border-accent/50">
                  <Icon name="image" size={13} className="text-accent" /> {bg ? t("map.floor.replaceImage") : t("map.floor.chooseImage")}
                </button>
              }
            />
            {bg && (
              <>
                <SliderRow label={t("map.opacity")} value={Math.round((bg.opacity ?? 0.5) * 100)} min={5} max={100} suffix="%" onChange={(v) => onPatch(active.id, { background: { ...bg, opacity: v / 100 } })} />
                <SliderRow label={t("map.scale")} value={bg.scale} min={0.05} max={6} step={0.01} suffix="×" onChange={(v) => onPatch(active.id, { background: { ...bg, scale: v } })} />
                <div className="grid grid-cols-2 gap-2">
                  <SliderRow label={t("map.offsetX")} value={bg.x} min={-plan.width} max={plan.width} step={10} onChange={(v) => onPatch(active.id, { background: { ...bg, x: v } })} />
                  <SliderRow label={t("map.offsetY")} value={bg.y} min={-plan.height} max={plan.height} step={10} onChange={(v) => onPatch(active.id, { background: { ...bg, y: v } })} />
                </div>
                <button type="button" onClick={() => onPatch(active.id, { background: null })} className="flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs text-rose-300 hover:bg-rose-500/15">
                  <Icon name="x" size={12} /> {t("map.floor.removeImage")}
                </button>
              </>
            )}
          </PopoverContent>
        </Popover>
      )}
      {canEdit && (
        <Tooltip content={t("map.floor.add")}>
          <button type="button" aria-label={t("map.floor.add")} onClick={onAdd} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-fg/70 hover:bg-white/10 hover:text-fg">
            <Icon name="plus" size={14} />
          </button>
        </Tooltip>
      )}
    </div>
  );
}

// ─── Furniture palette ──────────────────────────────────────────────────────

export function StampPalette({ active, current, onPick }: { active: boolean; current: string | null; onPick: (kind: string) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [group, setGroup] = useState<FixtureGroup>("Furniture");
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase();
  const list = needle
    ? FIXTURES.filter((f) => fixtureLabel(t, f.kind).toLowerCase().includes(needle) || f.name.toLowerCase().includes(needle) || f.kind.includes(needle))
    : FIXTURES.filter((f) => f.group === group);
  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQ("");
      }}
    >
      <PopoverTrigger asChild>
        <BarButton icon="armchair" label={t("map.stamps.button")} shortcut="S" active={active} />
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={10} className="w-[360px] p-2">
        <label className="mb-2 flex h-8 items-center gap-2 rounded-lg bg-white/5 px-2 text-muted">
          <Icon name="search" size={13} />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} onKeyDown={(e) => e.stopPropagation()} placeholder={t("map.stamps.search")} className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted" />
        </label>
        {!needle && (
          <div className="mb-2 flex flex-wrap gap-1">
            {FIXTURE_GROUPS.map((g) => (
              <button key={g} type="button" onClick={() => setGroup(g)} className={cn("h-6 rounded-md px-2 text-[11px]", group === g ? "bg-white/15 text-fg" : "text-muted hover:text-fg")}>
                {t.dyn(`map.fixtureGroup.${GROUP_KEY[g]}`, undefined, g)}
              </button>
            ))}
          </div>
        )}
        <div className="grid max-h-64 grid-cols-5 gap-1 overflow-y-auto scrollbar-thin">
          {list.map((f) => (
            <button
              key={f.kind}
              type="button"
              onClick={() => {
                onPick(f.kind);
                setOpen(false);
              }}
              className={cn("flex flex-col items-center gap-0.5 rounded-lg bg-[#f4f0e6] p-1 text-[10px] leading-tight text-neutral-700 hover:ring-2 hover:ring-accent", current === f.kind && active && "ring-2 ring-accent")}
              aria-label={fixtureLabel(t, f.kind)}
            >
              <FixtureIcon kind={f.kind} size={38} />
              <span className="w-full truncate text-center">{fixtureLabel(t, f.kind)}</span>
            </button>
          ))}
          {!list.length && <div className="col-span-5 py-6 text-center text-xs text-muted">{t("map.stamps.none")}</div>}
        </div>
        <p className="px-1 pt-2 text-[11px] leading-snug text-muted">{t("map.stamps.hint")}</p>
      </PopoverContent>
    </Popover>
  );
}

// ─── Plan settings ──────────────────────────────────────────────────────────

export function PlanSettingsPopover({
  plan,
  onChange,
  autoWalls,
  onAutoWalls,
  wallThickness,
  onWallThickness,
  onTemplates,
}: {
  plan: PlanSettings;
  onChange: (patch: Partial<PlanSettings>) => void;
  autoWalls: boolean;
  onAutoWalls: (v: boolean) => void;
  wallThickness: number;
  onWallThickness: (v: number) => void;
  onTemplates: () => void;
}) {
  const tr = useT();
  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton icon="settings-2" label={tr("map.plan.settings")} />
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={10} className="w-72 space-y-3 p-2.5">
        <div>
          <SectionLabel>{tr("map.plan.look")}</SectionLabel>
          <div className="grid grid-cols-4 gap-1.5">
            {(Object.keys(PLAN_THEMES) as PlanTheme[]).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => onChange({ theme: t })}
                className={cn("rounded-lg border p-1 text-[10px] text-fg/80", plan.theme === t ? "border-accent/60 bg-accent/10" : "border-line hover:bg-white/5")}
              >
                <span className="block h-7 rounded-md border border-white/10" style={{ background: `linear-gradient(135deg, ${PLAN_THEMES[t].paper} 55%, ${PLAN_THEMES[t].rooms[1]} 55% 75%, ${PLAN_THEMES[t].wall} 75%)` }} />
                <span className="mt-0.5 block">{tr.dyn(`map.planTheme.${t}`, undefined, PLAN_THEMES[t].name)}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="grid grid-cols-3 items-end gap-2">
          <label className="block">
            <SectionLabel>{tr("map.plan.grid")}</SectionLabel>
            <Select value={String(plan.grid)} onChange={(e) => onChange({ grid: Number(e.target.value) })} className="h-8 text-[13px]">
              {[10, 20, 40].map((g) => (
                <option key={g} value={g}>
                  {g}
                </option>
              ))}
            </Select>
          </label>
          <label className="block">
            <SectionLabel>{tr("map.width")}</SectionLabel>
            <NumberInput
              min={400}
              max={8000}
              step={100}
              defaultValue={plan.width}
              onBlur={(e) => onChange({ width: Math.max(400, Math.min(8000, Number(e.target.value) || plan.width)) })}
              onKeyDown={(e) => (e.stopPropagation(), e.key === "Enter" && e.currentTarget.blur())}
              className="h-8 w-full rounded-lg border border-line bg-white/[0.04] px-2 text-[13px] outline-none focus:border-accent/60"
            />
          </label>
          <label className="block">
            <SectionLabel>{tr("map.height")}</SectionLabel>
            <NumberInput
              min={400}
              max={8000}
              step={100}
              defaultValue={plan.height}
              onBlur={(e) => onChange({ height: Math.max(400, Math.min(8000, Number(e.target.value) || plan.height)) })}
              onKeyDown={(e) => (e.stopPropagation(), e.key === "Enter" && e.currentTarget.blur())}
              className="h-8 w-full rounded-lg border border-line bg-white/[0.04] px-2 text-[13px] outline-none focus:border-accent/60"
            />
          </label>
        </div>
        <label className="flex items-center justify-between gap-2 px-1 text-[13px]">
          {tr("map.plan.autoWalls")}
          <Switch checked={autoWalls} onCheckedChange={onAutoWalls} />
        </label>
        <SliderRow label={tr("map.plan.wallThickness")} value={wallThickness} min={2} max={30} onChange={onWallThickness} />
        <button type="button" onClick={onTemplates} className="flex h-8 w-full items-center gap-1.5 rounded-lg bg-white/8 px-2 text-xs hover:bg-white/12">
          <Icon name="layout-template" size={13} className="text-accent" /> {tr("map.plan.addFromTemplate")}
        </button>
      </PopoverContent>
    </Popover>
  );
}

// ─── Toolbars ───────────────────────────────────────────────────────────────

export function WallToolbar({
  wall,
  palette,
  onChange,
  onDelete,
  layersOrder,
}: {
  wall: MapWall;
  palette: PlanPalette;
  onChange: (patch: Partial<MapWall>) => void;
  onDelete: () => void;
  layersOrder: React.ReactNode;
}) {
  const t = useT();
  return (
    <>
      <span className="px-2 text-[12px] font-medium text-fg/80">{t("map.tool.wall")}</span>
      <Popover>
        <PopoverTrigger asChild>
          <BarButton icon="ruler" label={t("map.thickness")}>
            <span className="text-[11px] font-semibold tabular-nums">{wall.thickness}</span>
          </BarButton>
        </PopoverTrigger>
        <PopoverContent side="top" className="w-56 p-2.5">
          <SliderRow label={t("map.thickness")} value={wall.thickness} min={2} max={40} onChange={(thickness) => onChange({ thickness })} />
        </PopoverContent>
      </Popover>
      <ColorPopover value={wall.color || palette.wall} onChange={(color) => onChange({ color })} />
      {wall.color && <BarButton icon="rotate-ccw" label={t("map.wall.themeColour")} onClick={() => onChange({ color: null })} />}
      <BarButton icon="refresh-ccw-dot" label={wall.closed ? t("map.wall.openLoop") : t("map.wall.closeLoop")} active={!!wall.closed} onClick={() => onChange({ closed: !wall.closed })} />
      {layersOrder}
      <HideToggle hidden={wall.hidden} onToggle={() => onChange({ hidden: !wall.hidden })} />
      <BarDivider />
      <BarButton icon="trash" label={t("map.wall.delete")} shortcut="Del" danger onClick={onDelete} />
    </>
  );
}

export function FixtureToolbar({
  f,
  onChange,
  onDelete,
  onDuplicate,
  onOpen,
  onCreateCard,
  layersOrder,
}: {
  f: MapFixture;
  onChange: (patch: Partial<MapFixture>) => void;
  onDelete: () => void;
  onDuplicate: () => void;
  onOpen: (id: string, split: boolean) => void;
  onCreateCard: () => void;
  layersOrder: React.ReactNode;
}) {
  const def = fixtureDef(f.kind);
  const t = useT();
  const et = useMapText();
  const name = fixtureLabel(t, f.kind);
  const rot = (d: number) => onChange({ rotation: ((((f.rotation || 0) + d) % 360) + 360) % 360 });
  return (
    <>
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-[#f4f0e6]">
        <FixtureIcon kind={f.kind} size={26} />
      </span>
      <div className="flex min-w-0 flex-col">
        <input
          value={et.value(f, "label")}
          lang={et.lang}
          onChange={(e) => onChange(et.patch(f, "label", e.target.value))}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          placeholder={et.placeholder(f, "label", t("map.fixtureBar.labelPlaceholder", { name }))}
          className={cn(nameInput, "w-32")}
        />
        <SourceHint text={f.label} className="w-32 px-1" />
      </div>
      <BarDivider />
      <ColorPopover value={f.color || def.fill} onChange={(color) => onChange({ color })} />
      {f.color && <BarButton icon="rotate-ccw" label={t("map.fixtureBar.defaultColour")} onClick={() => onChange({ color: null })} />}
      <BarButton icon="rotate-ccw-square" label={t("map.fixtureBar.rotateLeft")} onClick={() => rot(-90)} />
      <BarButton icon="rotate-cw-square" label={t("map.fixtureBar.rotateRight")} onClick={() => rot(90)} />
      <Popover>
        <PopoverTrigger asChild>
          <BarButton icon="scaling" label={t("map.size")} />
        </PopoverTrigger>
        <PopoverContent side="top" className="w-56 space-y-2 p-2.5">
          <SliderRow label={t("map.width")} value={f.w} min={4} max={Math.max(400, f.w)} onChange={(w) => onChange({ w })} />
          <SliderRow label={t("map.depth")} value={f.h} min={2} max={Math.max(400, f.h)} onChange={(h) => onChange({ h })} />
          <SliderRow label={t("map.rotation")} value={f.rotation || 0} min={0} max={359} suffix="°" onChange={(rotation) => onChange({ rotation })} />
          <button type="button" onClick={() => onChange({ w: def.w, h: def.h })} className="h-7 rounded-lg px-2 text-xs text-fg/80 hover:bg-white/10">
            {t("map.fixtureBar.resetSize")}
          </button>
        </PopoverContent>
      </Popover>
      <DocPicker
        title={t("map.link.card")}
        kinds={["card"]}
        value={f.cardId}
        onPick={(id, d) => onChange({ cardId: id, ...(id && d && !f.label?.trim() ? { label: d.title } : {}) })}
        createLabel={t("map.link.newCard")}
        onCreate={onCreateCard}
      >
        <BarButton icon="file-text" label={f.cardId ? t("map.link.linkedCard") : t("map.link.card")} active={!!f.cardId} />
      </DocPicker>
      {f.cardId && <BarButton icon="arrow-up-right" label={t("map.link.openCard")} onClick={(e) => onOpen(f.cardId!, e.metaKey || e.ctrlKey)} />}
      <BarButton icon="copy" label={t("common.duplicate")} shortcut="⌘D" onClick={onDuplicate} />
      {layersOrder}
      <HideToggle hidden={f.hidden} onToggle={() => onChange({ hidden: !f.hidden })} />
      <BarDivider />
      <BarButton icon="trash" label={t("common.delete")} shortcut="Del" danger onClick={onDelete} />
    </>
  );
}
