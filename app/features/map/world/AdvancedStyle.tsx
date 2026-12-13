// Advanced map style: every MapLibre paint / layout property of every base-map layer, plus the
// whole-map light, sky, projection and terrain. Property lists, types, ranges and docs come from
// MapLibre's own style-spec reference, and every change is validated against it before it is saved.
import { useEffect, useMemo, useState } from "react";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { Switch, Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { SectionLabel, SliderRow } from "../controls";
import { buildStyle, type LayerOverride, type StyleOverrides, type StyleRecipe } from "./style";

type Spec = typeof import("@maplibre/maplibre-gl-style-spec");
interface PropSpec {
  type: string;
  default?: unknown;
  minimum?: number;
  maximum?: number;
  values?: Record<string, unknown>;
  doc?: string;
  units?: string;
}
type Kind = "paint" | "layout";

let specLoad: Promise<Spec> | null = null;
const loadSpec = () => (specLoad ??= import("@maplibre/maplibre-gl-style-spec"));

const TYPE_ICON: Record<string, string> = {
  background: "image",
  fill: "square",
  line: "minus",
  symbol: "type",
  circle: "circle",
  "fill-extrusion": "box",
  hillshade: "mountain",
  raster: "image",
};
const field = "h-7 w-full min-w-0 rounded-md border bg-white/[0.04] px-2 text-xs outline-none focus:border-accent/60";
const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);
const show = (v: unknown) => (v === undefined ? "" : typeof v === "string" ? v : JSON.stringify(v));

/** Drops undefined values and empty objects, so stored overrides stay minimal (and Yjs-safe). */
function prune<T extends Record<string, any>>(o: T | undefined): T | undefined {
  if (!o) return undefined;
  const out: Record<string, any> = {};
  for (const [k, v] of Object.entries(o)) {
    if (v === undefined) continue;
    if (v && typeof v === "object" && !Array.isArray(v)) {
      const p = prune(v);
      if (p) out[k] = p;
    } else out[k] = v;
  }
  return Object.keys(out).length ? (out as T) : undefined;
}
function withKey<K extends keyof StyleRecipe>(r: StyleRecipe, k: K, v: StyleRecipe[K] | undefined): StyleRecipe {
  const next = { ...r };
  if (v === undefined) delete next[k];
  else next[k] = v;
  return next;
}

/** Text field that commits on Enter / blur; `onCommit` returns false to keep the draft (invalid). */
function DraftInput({ value, onCommit, multiline, mono }: { value: string; onCommit: (s: string) => boolean; multiline?: boolean; mono?: boolean }) {
  const [draft, setDraft] = useState(value);
  const [bad, setBad] = useState(false);
  useEffect(() => {
    setDraft(value);
    setBad(false);
  }, [value]);
  const commit = () => {
    if (draft === value) return;
    setBad(!onCommit(draft));
  };
  const common = {
    value: draft,
    spellCheck: false,
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setDraft(e.target.value),
    onBlur: commit,
    className: cn(field, mono && "font-mono", bad ? "border-rose-400/70" : "border-line"),
  };
  return multiline ? (
    <textarea
      {...common}
      rows={Math.min(8, Math.max(2, draft.split("\n").length))}
      onKeyDown={(e) => e.key === "Enter" && (e.metaKey || e.ctrlKey) && commit()}
      className={cn(common.className, "h-auto resize-y py-1.5 leading-snug")}
    />
  ) : (
    <input {...common} onKeyDown={(e) => e.key === "Enter" && commit()} />
  );
}

function IconBtn({ icon, label, onClick, active }: { icon: string; label: string; onClick: () => void; active?: boolean }) {
  return (
    <Tooltip content={label}>
      <button type="button" aria-label={label} onClick={onClick} className={cn("grid h-6 w-6 shrink-0 place-items-center rounded-md hover:bg-white/10", active ? "text-accent" : "text-fg/60 hover:text-fg")}>
        <Icon name={icon} size={12} />
      </button>
    </Tooltip>
  );
}

/** One property: a typed control for plain values, JSON for arrays / expressions (or on request). */
function PropRow({ name, spec, value, changed, onSet, onReset }: { name: string; spec: PropSpec; value: unknown; changed: boolean; onSet: (v: unknown) => boolean; onReset: () => void }) {
  const t = useT();
  const shown = value ?? spec.default;
  const plain = shown === undefined || ["string", "number", "boolean"].includes(typeof shown);
  const typed = plain && ["color", "number", "boolean", "enum", "string"].includes(spec.type);
  const [raw, setRaw] = useState(!typed);
  const json = (s: string) => {
    try {
      return onSet(s.trim() === "" ? undefined : JSON.parse(s));
    } catch {
      return false;
    }
  };
  let control: React.ReactNode;
  if (raw || !typed) control = <DraftInput value={show(shown)} onCommit={json} multiline={typeof shown === "object"} mono />;
  else if (spec.type === "boolean") control = <Switch checked={!!shown} onCheckedChange={(v) => onSet(v)} />;
  else if (spec.type === "enum")
    control = <Select value={String(shown ?? "")} options={Object.keys(spec.values ?? {}).map((v) => ({ value: v, label: v }))} onValueChange={(v) => onSet(v)} className="h-7 w-full text-xs" />;
  else if (spec.type === "number")
    control = (
      <DraftInput
        value={show(shown)}
        onCommit={(s) => {
          const n = Number(s);
          return s.trim() !== "" && Number.isFinite(n) && onSet(n);
        }}
      />
    );
  else
    control = (
      <>
        {spec.type === "color" && isHex(shown) && (
          <ColorPicker
            value={shown}
            onChange={(c) => onSet(c)}
            trigger={<button type="button" aria-label={t("map.customColor")} className="h-7 w-7 shrink-0 cursor-pointer rounded border border-line" style={{ background: shown }} />}
          />
        )}
        <DraftInput value={show(shown)} onCommit={(s) => onSet(s)} />
      </>
    );
  const range = spec.minimum != null || spec.maximum != null ? `${spec.minimum ?? "…"}–${spec.maximum ?? "…"}` : "";
  return (
    <div className="space-y-1 rounded-lg px-1 py-1 hover:bg-white/[0.03]">
      <div className="flex items-center gap-1">
        <Tooltip content={spec.doc}>
          <span className={cn("min-w-0 flex-1 truncate font-mono text-[11px]", changed ? "text-accent" : "text-fg/80")}>{name}</span>
        </Tooltip>
        {(spec.units || range) && <span className="shrink-0 text-[10px] text-muted">{[range, spec.units].filter(Boolean).join(" ")}</span>}
        {typed && <IconBtn icon="braces" label={t("map.adv.raw")} active={raw} onClick={() => setRaw(!raw)} />}
        {changed && <IconBtn icon="rotate-ccw" label={t("map.adv.reset")} onClick={onReset} />}
      </div>
      <div className="flex items-center gap-1.5">{control}</div>
    </div>
  );
}

export function AdvancedStyle({ recipe, onChange }: { recipe: StyleRecipe; onChange: (r: StyleRecipe) => void }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  const [spec, setSpec] = useState<Spec | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [layerId, setLayerId] = useState("");
  const [pending, setPending] = useState<string[]>([]);
  const [json, setJson] = useState<string | null>(null);

  useEffect(() => {
    if (open && !spec) loadSpec().then(setSpec, (e) => setError(String(e?.message ?? e)));
  }, [open, spec]);
  useEffect(() => setPending([]), [layerId]);

  // What the recipe compiles to without any advanced changes, in 2D and 3D (3D swaps flat buildings
  // for extrusions and adds terrain / sky).
  const compiled = useMemo(() => {
    const plain = withKey(withKey(recipe, "layerOverrides", undefined), "styleOverrides", undefined);
    const flat = buildStyle(plain);
    const deep = buildStyle(plain, { mode3d: true });
    const byId = new Map<string, any>();
    for (const l of [...flat.layers, ...deep.layers]) if (!byId.has(l.id)) byId.set(l.id, l);
    return { layers: [...byId.values()], sky: (deep.sky ?? {}) as Record<string, unknown>, exaggeration: (deep.terrain?.exaggeration as number | undefined) ?? 1 };
  }, [recipe]);

  const ref = spec?.latest as Record<string, Record<string, PropSpec>> | undefined;
  const layer = compiled.layers.find((l) => l.id === layerId) ?? compiled.layers[0];
  const ov: LayerOverride = (layer && recipe.layerOverrides?.[layer.id]) || {};
  const so: StyleOverrides = recipe.styleOverrides ?? {};

  const commit = (next: StyleRecipe) => {
    if (!spec) return false;
    const errors = [buildStyle(next), buildStyle(next, { mode3d: true })].flatMap((s) => spec.validateStyleMin(s));
    if (errors.length) {
      setError(errors[0].message);
      return false;
    }
    setError(null);
    onChange(next);
    return true;
  };
  const setLayer = (patch: (o: LayerOverride) => LayerOverride) => {
    if (!layer) return false;
    const all = { ...(recipe.layerOverrides ?? {}) };
    const next = prune(patch({ ...(all[layer.id] ?? {}) }));
    if (next) all[layer.id] = next;
    else delete all[layer.id];
    return commit(withKey(recipe, "layerOverrides", prune(all)));
  };
  const setProp = (kind: Kind, key: string, v: unknown) => setLayer((o) => ({ ...o, [kind]: { ...(o[kind] ?? {}), [key]: v } }));
  const setRoot = (patch: Partial<StyleOverrides>) => commit(withKey(recipe, "styleOverrides", prune({ ...so, ...patch })));
  const setRootProp = (group: "light" | "sky", key: string, v: unknown) => setRoot({ [group]: prune({ ...(so[group] ?? {}), [key]: v }) });

  const props = (kind: Kind) => (layer && ref ? Object.entries(ref[`${kind}_${layer.type}`] ?? {}) : []);
  const isShown = (kind: Kind, key: string) => ov[kind]?.[key] !== undefined || layer?.[kind]?.[key] !== undefined || pending.includes(`${kind}:${key}`);
  const addable = (["layout", "paint"] as Kind[]).flatMap((kind) => props(kind).filter(([key]) => !isShown(kind, key)).map(([key]) => ({ value: `${kind}:${key}`, label: key, hint: kind === "paint" ? t("map.adv.paint") : t("map.adv.layout") })));
  const changedCount = Object.keys(recipe.layerOverrides ?? {}).length + (recipe.styleOverrides ? 1 : 0);

  const rows = (kind: Kind) =>
    props(kind)
      .filter(([key]) => isShown(kind, key))
      .map(([key, ps]) => (
        <PropRow
          key={`${layer.id}:${kind}:${key}`}
          name={key}
          spec={ps}
          value={ov[kind]?.[key] ?? layer[kind]?.[key]}
          changed={ov[kind]?.[key] !== undefined}
          onSet={(v) => setProp(kind, key, v)}
          onReset={() => {
            setPending((p) => p.filter((x) => x !== `${kind}:${key}`));
            setProp(kind, key, undefined);
          }}
        />
      ));

  return (
    <section className="space-y-2">
      <button type="button" onClick={() => setOpen(!open)} className="flex w-full items-center gap-1.5 px-1 text-left">
        <SectionLabel className="flex-1 p-0">{t("map.adv.title")}</SectionLabel>
        {changedCount > 0 && <span className="rounded bg-accent/20 px-1.5 text-[10px] text-accent tabular-nums">{changedCount}</span>}
        <Icon name={open ? "chevron-up" : "chevron-down"} size={13} className="text-muted" />
      </button>
      {open && !spec && !error && <p className="px-1 text-[11px] text-muted">{t("map.adv.loading")}</p>}
      {open && error && <p className="rounded-lg bg-rose-500/10 px-2 py-1.5 text-[11px] leading-snug text-rose-200">{t("map.adv.invalid", { error })}</p>}
      {open && spec && layer && (
        <div className="space-y-3">
          <p className="px-1 text-[11px] leading-snug text-muted">{t("map.adv.hint")}</p>

          <div className="space-y-1.5">
            <SectionLabel>{t("map.adv.layer")}</SectionLabel>
            <Select
              value={layer.id}
              onValueChange={setLayerId}
              className="h-8 w-full text-xs"
              options={compiled.layers.map((l) => ({ value: l.id, label: l.id, icon: TYPE_ICON[l.type] ?? "layers", hint: `${recipe.layerOverrides?.[l.id] ? "● " : ""}${l.type}` }))}
            />
            <div className="grid grid-cols-2 gap-1.5 px-1">
              {(["minzoom", "maxzoom"] as const).map((k) => (
                <label key={k} className="space-y-0.5 text-[10.5px] text-muted">
                  <span>{k === "minzoom" ? t("map.adv.minzoom") : t("map.adv.maxzoom")}</span>
                  <DraftInput
                    value={show(ov[k] ?? layer[k] ?? (k === "minzoom" ? 0 : 24))}
                    onCommit={(s) => {
                      const n = s.trim() === "" ? undefined : Number(s);
                      return (n === undefined || (Number.isFinite(n) && n >= 0 && n <= 24)) && setLayer((o) => ({ ...o, [k]: n }));
                    }}
                  />
                </label>
              ))}
            </div>
          </div>

          {(["layout", "paint"] as Kind[]).map((kind) => {
            const list = rows(kind);
            return list.length ? (
              <div key={kind}>
                <SectionLabel>{kind === "paint" ? t("map.adv.paint") : t("map.adv.layout")}</SectionLabel>
                <div className="space-y-0.5">{list}</div>
              </div>
            ) : null;
          })}
          {addable.length > 0 && (
            <Select value="" placeholder={t("map.adv.addProperty")} options={addable} onValueChange={(v) => setPending((p) => [...p, v])} className="h-8 w-full text-xs" searchable />
          )}

          <div className="space-y-2 border-t border-line pt-3">
            <SectionLabel>{t("map.adv.global")}</SectionLabel>
            <div className="flex items-center gap-2 px-1">
              <span className="flex-1 text-[12.5px]">{t("map.adv.projection")}</span>
              <div className="flex rounded-lg bg-white/5 p-0.5">
                {(["mercator", "globe"] as const).map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setRoot({ projection: p === "mercator" ? undefined : p })}
                    className={cn("h-6 rounded-md px-2 text-[11px] font-medium", (so.projection ?? "mercator") === p ? "bg-white/15 text-fg" : "text-muted hover:text-fg")}
                  >
                    {p === "mercator" ? t("map.adv.mercator") : t("map.adv.globe")}
                  </button>
                ))}
              </div>
            </div>
            <SliderRow label={t("map.adv.terrain")} value={so.terrainExaggeration ?? compiled.exaggeration} min={0} max={4} step={0.05} suffix="×" onChange={(v) => setRoot({ terrainExaggeration: v })} />
            {(["light", "sky"] as const).map((group) => (
              <div key={group}>
                <SectionLabel>{group === "light" ? t("map.adv.light") : t("map.adv.sky")}</SectionLabel>
                <div className="space-y-0.5">
                  {Object.entries(ref?.[group] ?? {}).map(([key, ps]) => (
                    <PropRow
                      key={`${group}:${key}`}
                      name={key}
                      spec={ps}
                      value={so[group]?.[key] ?? (group === "sky" ? compiled.sky[key] : undefined)}
                      changed={so[group]?.[key] !== undefined}
                      onSet={(v) => setRootProp(group, key, v)}
                      onReset={() => setRootProp(group, key, undefined)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-line pt-3">
            {json === null ? (
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={() => setJson(JSON.stringify({ layers: recipe.layerOverrides ?? {}, style: recipe.styleOverrides ?? {} }, null, 2))}
                  className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white/8 px-2 text-xs hover:bg-white/12"
                >
                  <Icon name="braces" size={13} /> {t("map.adv.json")}
                </button>
                <button
                  type="button"
                  disabled={!changedCount}
                  onClick={() => commit(withKey(withKey(recipe, "layerOverrides", undefined), "styleOverrides", undefined))}
                  className="flex h-8 items-center justify-center gap-1.5 rounded-lg bg-white/8 px-2 text-xs hover:bg-white/12 disabled:opacity-40"
                >
                  <Icon name="rotate-ccw" size={13} /> {t("map.adv.clearAll")}
                </button>
              </div>
            ) : (
              <>
                <textarea
                  value={json}
                  onChange={(e) => setJson(e.target.value)}
                  spellCheck={false}
                  rows={12}
                  className="w-full resize-y rounded-lg border border-line bg-white/[0.04] p-2 font-mono text-[11px] leading-snug outline-none focus:border-accent/60"
                />
                <div className="flex justify-end gap-1.5">
                  <button type="button" onClick={() => setJson(null)} className="h-7 rounded-lg px-2.5 text-xs text-muted hover:bg-white/8 hover:text-fg">
                    {t("common.cancel")}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      let parsed: { layers?: Record<string, LayerOverride>; style?: StyleOverrides };
                      try {
                        parsed = JSON.parse(json);
                      } catch {
                        setError(t("map.adv.badJson"));
                        return;
                      }
                      const next = withKey(withKey(recipe, "layerOverrides", prune(parsed.layers)), "styleOverrides", prune(parsed.style));
                      if (commit(next)) setJson(null);
                    }}
                    className="h-7 rounded-lg bg-accent/80 px-2.5 text-xs font-medium text-white hover:bg-accent"
                  >
                    {t("map.adv.apply")}
                  </button>
                </div>
              </>
            )}
            <p className="px-1 text-[10.5px] text-muted">{t("map.adv.presetNote")}</p>
          </div>
        </div>
      )}
    </section>
  );
}
