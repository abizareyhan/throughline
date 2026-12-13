// "Labels & icons" in the map Style panel: plain-language rules that rename, recolour, resize, re-case,
// add an icon to or hide base-map labels — written by hand, or picked straight off the map.
import type * as ML from "maplibre-gl";
import { nanoid } from "nanoid";
import { useEffect, useRef, useState } from "react";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { IconPicker } from "~/components/ui/IconPicker";
import { Switch, Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import type { Translator } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { SectionLabel } from "../controls";
import { CLASSES, LABEL_LAYERS, TARGET_GROUP, targetOfLayer, type LabelRule, type LabelTarget, type RuleCase, type RuleField, type RuleOp } from "./labelRules";
import type { StyleRecipe } from "./style";

const TARGETS: Array<[LabelTarget, string]> = [
  ["place", "map-pin"],
  ["road", "signpost"],
  ["poi", "store"],
  ["water", "droplets"],
  ["any", "type"],
];
const FIELDS: Record<LabelTarget, RuleField[]> = {
  place: ["name", "class", "rank", "id"],
  road: ["name", "class", "id"],
  poi: ["name", "class", "rank", "id"],
  water: ["name", "class", "id"],
  any: ["name", "class", "id"],
};
const OPS: Record<RuleField, RuleOp[]> = { name: ["is", "isNot", "contains", "startsWith"], class: ["is", "isNot"], rank: ["lte", "gte", "is"], id: ["is"] };
const SIZES = [0.6, 0.8, 1, 1.25, 1.5, 2, 3];
const CASES: Array<RuleCase | "keep"> = ["keep", "upper", "lower", "normal"];
const NAME_TOKEN = "{name}";

const field = "h-7 w-full min-w-0 rounded-md border border-line bg-white/[0.04] px-2 text-xs outline-none placeholder:text-muted/70 focus:border-accent/60";
const chip = "flex h-7 min-w-0 items-center gap-1.5 rounded-md border border-line bg-white/[0.04] px-1.5 text-[11.5px] hover:bg-white/[0.07]";
const action = "flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white/8 px-2 text-xs hover:bg-white/12 disabled:opacity-40";

/** Drops empty values so stored rules stay minimal (and Yjs-safe). */
const clean = (r: LabelRule): LabelRule => Object.fromEntries(Object.entries(r).filter(([, v]) => v !== undefined && v !== null && v !== "")) as unknown as LabelRule;

function classOptions(t: Translator, target: LabelTarget) {
  const all = target === "any" ? (["place", "road", "poi", "water"] as const).flatMap((k) => CLASSES[k]) : CLASSES[target];
  const seen = new Set<string>();
  return all.filter(([c]) => !seen.has(c) && seen.add(c)).map(([c, l]) => ({ value: c, label: t.dyn(`map.rules.class.${c}`, undefined, l) }));
}

/** One-line reading of a rule: "Place names · Name is “Matsumoto” → “Maplewood”, icon". */
function summary(t: Translator, r: LabelRule) {
  const who = t.dyn(`map.rules.target.${r.target}`, undefined, r.target);
  let cond = t("map.rules.every");
  if (r.field) {
    const op = r.op ?? OPS[r.field][0];
    const value = r.field === "class" ? (r.value ?? "").split(",").map((c) => t.dyn(`map.rules.class.${c.trim()}`, undefined, c.trim())).join(", ") : r.value;
    cond = `${t.dyn(`map.rules.field.${r.field}`, undefined, r.field)} ${t.dyn(`map.rules.op.${op}`, undefined, op)} ${value ? `“${value}”` : "…"}`;
  }
  const acts = [
    r.text ? `“${r.text}”` : null,
    r.hide ? t("map.rules.hidden") : null,
    r.icon ? t("map.rules.withIcon") : null,
    r.color || r.halo ? t("map.rules.recolored") : null,
    r.size && r.size !== 1 ? `${r.size}×` : null,
    r.case ? t.dyn(`map.rules.case.${r.case}`, undefined, r.case) : null,
  ].filter(Boolean);
  return `${who} · ${cond} → ${acts.join(", ") || t("map.rules.noAction")}`;
}

/** Text input that saves on Enter / blur (not on every keystroke). */
function TextField({ value, onCommit, placeholder, autoFocus }: { value?: string; onCommit: (v: string) => void; placeholder?: string; autoFocus?: boolean }) {
  const [v, setV] = useState(value ?? "");
  useEffect(() => setV(value ?? ""), [value]);
  return (
    <input
      value={v}
      autoFocus={autoFocus}
      onFocus={(e) => autoFocus && e.currentTarget.select()}
      placeholder={placeholder}
      spellCheck={false}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== (value ?? "") && onCommit(v)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className={field}
    />
  );
}

function IconBtn({ icon, label, onClick, disabled, danger }: { icon: string; label: string; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        disabled={disabled}
        onClick={onClick}
        className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-white/10 disabled:opacity-30", danger ? "text-rose-300/90 hover:text-rose-200" : "text-fg/60 hover:text-fg")}
      >
        <Icon name={icon} size={12} />
      </button>
    </Tooltip>
  );
}

function ColorChip({ label, value, onChange }: { label: string; value?: string; onChange: (c: string | undefined) => void }) {
  const t = useT();
  return (
    <div className={cn(chip, "pr-0.5")}>
      <ColorPicker
        value={value}
        onChange={onChange}
        label={label}
        side="left"
        trigger={
          <button type="button" aria-label={label} className="flex min-w-0 flex-1 items-center gap-1.5 text-left">
            <span
              className="h-4 w-4 shrink-0 rounded-full border border-fg/25"
              style={value ? { background: value } : { backgroundImage: "repeating-linear-gradient(45deg, rgba(255,255,255,.28) 0 2px, transparent 2px 5px)" }}
            />
            <span className="truncate">{label}</span>
          </button>
        }
      />
      {value && <IconBtn icon="x" label={t("map.rules.clearColor")} onClick={() => onChange(undefined)} />}
    </div>
  );
}

function RuleCard({
  rule,
  index,
  count,
  open,
  autoFocus,
  fallbackColor,
  onToggle,
  onPatch,
  onMove,
  onRemove,
}: {
  rule: LabelRule;
  index: number;
  count: number;
  open: boolean;
  autoFocus: boolean;
  fallbackColor: string;
  onToggle: () => void;
  onPatch: (p: Partial<LabelRule>) => void;
  onMove: (d: -1 | 1) => void;
  onRemove: () => void;
}) {
  const t = useT();
  const f = rule.field;
  const ops = f ? OPS[f] : [];
  const op = rule.op && ops.includes(rule.op) ? rule.op : ops[0];
  const off = rule.on === false;
  const unfinished = !!f && !(rule.value ?? "").trim();
  return (
    <div className={cn("rounded-xl border bg-white/[0.03]", open ? "border-accent/40" : "border-line", off && "opacity-60")}>
      <div className="flex items-center gap-1 py-1 pr-1.5 pl-1">
        <button type="button" onClick={onToggle} aria-expanded={open} className="flex min-w-0 flex-1 items-center gap-1.5 rounded-md px-1 py-0.5 text-left hover:bg-white/5">
          <Icon name={open ? "chevron-down" : "chevron-right"} size={12} className="shrink-0 text-muted" />
          <span className="min-w-0 flex-1 truncate text-[12px]">{summary(t, rule)}</span>
          {unfinished && <span className="shrink-0 rounded bg-amber-400/15 px-1 text-[10px] text-amber-200">{t("map.rules.unfinished")}</span>}
        </button>
        <Tooltip content={off ? t("map.rules.turnOn") : t("map.rules.turnOff")}>
          <span className="flex">
            <Switch checked={!off} onCheckedChange={(v) => onPatch({ on: v ? undefined : false })} />
          </span>
        </Tooltip>
      </div>
      {open && (
        <div className="space-y-2.5 border-t border-line px-2 pt-2 pb-2.5">
          <div className="space-y-1">
            <SectionLabel className="p-0">{t("map.rules.labels")}</SectionLabel>
            <Select
              value={rule.target}
              options={TARGETS.map(([v, icon]) => ({ value: v, label: t.dyn(`map.rules.target.${v}`, undefined, v), icon }))}
              onValueChange={(v) => {
                const target = v as LabelTarget;
                const keep = f && FIELDS[target].includes(f) && f !== "class";
                onPatch({ target, ...(keep ? {} : { field: undefined, op: undefined, value: undefined }) });
              }}
              className="h-7 w-full text-xs"
            />
          </div>
          <div className="space-y-1">
            <SectionLabel className="p-0">{t("map.rules.where")}</SectionLabel>
            <div className={cn("grid gap-1", f ? "grid-cols-2" : "grid-cols-1")}>
              <Select
                value={f ?? "every"}
                options={[{ value: "every", label: t("map.rules.every") }, ...FIELDS[rule.target].map((x) => ({ value: x, label: t.dyn(`map.rules.field.${x}`, undefined, x) }))]}
                onValueChange={(v) => onPatch(v === "every" ? { field: undefined, op: undefined, value: undefined } : { field: v as RuleField, op: OPS[v as RuleField][0], value: undefined })}
                className="h-7 w-full text-xs"
              />
              {f && <Select value={op} options={ops.map((o) => ({ value: o, label: t.dyn(`map.rules.op.${o}`, undefined, o) }))} onValueChange={(v) => onPatch({ op: v as RuleOp })} className="h-7 w-full text-xs" />}
            </div>
            {f === "class" ? (
              <Select value={rule.value ?? ""} placeholder={t("map.rules.pickKind")} options={classOptions(t, rule.target)} onValueChange={(v) => onPatch({ value: v })} className="h-7 w-full text-xs" searchable />
            ) : f ? (
              <TextField value={rule.value} placeholder={f === "rank" ? "1–10" : f === "id" ? "123456" : t("map.rules.namePlaceholder")} onCommit={(v) => onPatch({ value: v })} />
            ) : null}
          </div>
          <div className="space-y-1">
            <SectionLabel className="p-0">{t("map.rules.renameTo")}</SectionLabel>
            <TextField value={rule.text} autoFocus={autoFocus} placeholder={t("map.rules.renamePlaceholder", { token: NAME_TOKEN })} onCommit={(v) => onPatch({ text: v })} />
          </div>
          <div className="space-y-1">
            <SectionLabel className="p-0">{t("map.rules.look")}</SectionLabel>
            <div className="grid grid-cols-2 gap-1">
              <ColorChip label={t("map.rules.textColor")} value={rule.color} onChange={(c) => onPatch({ color: c })} />
              <ColorChip label={t("map.rules.halo")} value={rule.halo} onChange={(c) => onPatch({ halo: c })} />
              <Select
                value={rule.case ?? "keep"}
                options={CASES.map((c) => ({ value: c, label: t.dyn(`map.rules.case.${c}`, undefined, c) }))}
                onValueChange={(v) => onPatch({ case: v === "keep" ? undefined : (v as RuleCase) })}
                className="h-7 w-full text-xs"
              />
              <Select
                value={String(rule.size ?? 1)}
                options={SIZES.map((s) => ({ value: String(s), label: `${t("map.rules.size")} ${s}×` }))}
                onValueChange={(v) => onPatch({ size: Number(v) === 1 ? undefined : Number(v) })}
                className="h-7 w-full text-xs"
              />
            </div>
          </div>
          <div className="flex items-center gap-1">
            <IconPicker
              value={rule.icon}
              onChange={(icon) => onPatch({ icon })}
              color={rule.iconColor ?? fallbackColor}
              onColorChange={(c) => onPatch({ iconColor: c })}
              side="left"
              trigger={
                <button type="button" className={cn(chip, "flex-1")}>
                  {rule.icon ? (
                    <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full text-white" style={{ background: rule.iconColor ?? fallbackColor }}>
                      <Icon name={rule.icon} size={11} />
                    </span>
                  ) : (
                    <Icon name="image-plus" size={13} className="shrink-0 text-muted" />
                  )}
                  <span className="truncate">{rule.icon ?? t("map.rules.addIcon")}</span>
                </button>
              }
            />
            {rule.icon && <IconBtn icon="x" label={t("map.rules.removeIcon")} onClick={() => onPatch({ icon: undefined, iconColor: undefined })} />}
            <button
              type="button"
              aria-pressed={!!rule.hide}
              onClick={() => onPatch({ hide: rule.hide ? undefined : true })}
              className={cn(chip, "shrink-0", rule.hide && "border-rose-400/40 bg-rose-500/15 text-rose-200")}
            >
              <Icon name={rule.hide ? "eye-off" : "eye"} size={12} /> {t("map.rules.hide")}
            </button>
          </div>
          <div className="flex items-center gap-0.5 pt-0.5">
            <IconBtn icon="arrow-up" label={t("common.moveUp")} disabled={index === 0} onClick={() => onMove(-1)} />
            <IconBtn icon="arrow-down" label={t("common.moveDown")} disabled={index === count - 1} onClick={() => onMove(1)} />
            <span className="flex-1" />
            <IconBtn icon="trash" label={t("map.rules.delete")} danger onClick={onRemove} />
          </div>
        </div>
      )}
    </div>
  );
}

export function LabelRules({ recipe, onChange, map, labelsMap }: { recipe: StyleRecipe; onChange: (r: StyleRecipe) => void; map: ML.Map | null; labelsMap: ML.Map | null }) {
  const t = useT();
  const rules = recipe.labelRules ?? [];
  const [open, setOpen] = useState<string | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [picking, setPicking] = useState(false);
  const [miss, setMiss] = useState(false);

  const save = (next: LabelRule[]) => {
    const r = { ...recipe };
    if (next.length) r.labelRules = next;
    else delete r.labelRules;
    onChange(r);
  };
  const patch = (id: string, p: Partial<LabelRule>) => save(rules.map((r) => (r.id === id ? clean({ ...r, ...p }) : r)));
  const add = (rule: Omit<LabelRule, "id">) => {
    const id = nanoid(8);
    save([...rules, clean({ id, ...rule })]);
    setOpen(id);
    setFresh(id);
  };
  const addRef = useRef(add);
  addRef.current = add;
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= rules.length) return;
    const next = [...rules];
    [next[i], next[j]] = [next[j], next[i]];
    save(next);
  };

  // "Pick on map": the next click queries the label under the pointer (on the crisp-label overlay
  // when the style is pixelated) and starts a rule for exactly that label.
  useEffect(() => {
    if (!picking || !map) return;
    const canvas = map.getCanvasContainer();
    const cursor = canvas.style.cursor;
    canvas.style.cursor = "crosshair";
    const onClick = (e: ML.MapMouseEvent) => {
      const box: [ML.PointLike, ML.PointLike] = [
        [e.point.x - 6, e.point.y - 6],
        [e.point.x + 6, e.point.y + 6],
      ];
      let hit: ML.MapGeoJSONFeature | undefined;
      for (const m of [labelsMap, map]) {
        const layers = m ? LABEL_LAYERS.filter((id) => m.getLayer(id)) : [];
        if (m && layers.length) hit = m.queryRenderedFeatures(box, { layers })[0];
        if (hit) break;
      }
      setPicking(false);
      if (!hit) return setMiss(true);
      const p = hit.properties ?? {};
      const name = String(p["name:en"] ?? p["name:latin"] ?? p.name ?? "");
      addRef.current({ target: targetOfLayer(hit.layer.id) ?? "any", field: "name", op: "is", value: name, text: name });
    };
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setPicking(false);
    map.on("click", onClick);
    window.addEventListener("keydown", onKey, true);
    return () => {
      map.off("click", onClick);
      window.removeEventListener("keydown", onKey, true);
      canvas.style.cursor = cursor;
    };
  }, [picking, map, labelsMap]);

  return (
    <section className="space-y-2">
      <SectionLabel>{t("map.rules.title")}</SectionLabel>
      <label className="flex items-start justify-between gap-3 px-1">
        <span className="min-w-0">
          <span className="block text-[13px]">{t("map.rules.poiIcons")}</span>
          <span className="block text-[11px] leading-snug text-muted">{t("map.rules.poiIconsHint")}</span>
        </span>
        <Switch
          checked={!!recipe.poiIcons}
          onCheckedChange={(v) => {
            const r = { ...recipe };
            if (v) r.poiIcons = true;
            else delete r.poiIcons;
            onChange(r);
          }}
        />
      </label>
      {rules.length === 0 && !picking && <p className="px-1 text-[11px] leading-snug text-muted">{t("map.rules.empty")}</p>}
      {rules.length > 0 && (
        <div className="space-y-1.5">
          {rules.map((r, i) => (
            <RuleCard
              key={r.id}
              rule={r}
              index={i}
              count={rules.length}
              open={open === r.id}
              autoFocus={fresh === r.id}
              fallbackColor={recipe.groups[TARGET_GROUP[r.target === "any" ? "place" : r.target]]?.color ?? "#555555"}
              onToggle={() => {
                setFresh(null);
                setOpen(open === r.id ? null : r.id);
              }}
              onPatch={(p) => patch(r.id, p)}
              onMove={(d) => move(i, d)}
              onRemove={() => save(rules.filter((x) => x.id !== r.id))}
            />
          ))}
          {rules.length > 1 && <p className="px-1 text-[10.5px] text-muted">{t("map.rules.order")}</p>}
        </div>
      )}
      {picking ? (
        <div className="flex items-center gap-2 rounded-lg border border-accent/40 bg-accent/10 px-2 py-1.5 text-[11.5px]">
          <Icon name="crosshair" size={13} className="shrink-0 text-accent" />
          <span className="flex-1">{t("map.rules.picking")}</span>
          <button type="button" onClick={() => setPicking(false)} className="text-muted hover:text-fg">
            {t("common.cancel")}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-1.5">
          <button
            type="button"
            disabled={!map}
            onClick={() => {
              setMiss(false);
              setPicking(true);
            }}
            className={action}
          >
            <Icon name="crosshair" size={13} className="text-accent" /> {t("map.rules.pick")}
          </button>
          <button type="button" onClick={() => add({ target: "place", field: "name", op: "is" })} className={action}>
            <Icon name="plus" size={13} /> {t("map.rules.add")}
          </button>
        </div>
      )}
      {miss && !picking && <p className="px-1 text-[11px] text-amber-200/90">{t("map.rules.miss")}</p>}
    </section>
  );
}
