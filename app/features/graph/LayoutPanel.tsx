// The world graph's Layout panel: pick a layout, tune its settings, and use / save the world's shared presets.
import { useEffect, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, Switch, Tooltip } from "~/components/ui/Overlay";
import { Select, type SelectOption } from "~/components/ui/Select";
import { Slider } from "~/components/ui/Slider";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { GraphPreset } from "~/lib/types";
import { LAYOUTS, layoutDef, type GraphLayout, type LayoutParams, type ParamDef, type ParamValue } from "./layouts";

export interface LayoutPanelProps {
  layout: GraphLayout;
  params: LayoutParams;
  /** The world has periods or timeline documents (the timeline layout needs one of them). */
  hasDates: boolean;
  onLayout: (id: GraphLayout) => void;
  onParam: (key: string, value: ParamValue) => void;
  onReset: () => void;
  /** Cards on the graph, for the focus picker. */
  cards: Array<{ id: string; title: string; color: string }>;
  relationships: Array<{ id: string; name: string; inverseName: string | null; color: string }>;
  presets: GraphPreset[];
  activePresetId: string | null;
  /** The active preset has been changed since it was applied. */
  modified: boolean;
  canEdit: boolean;
  onApplyPreset: (p: GraphPreset) => void;
  onSavePreset: (name: string) => Promise<void>;
  onUpdatePreset: (p: GraphPreset) => Promise<void>;
  onRenamePreset: (p: GraphPreset, name: string) => Promise<void>;
  onDeletePreset: (p: GraphPreset) => Promise<void>;
}

const heading = "mb-1.5 px-1 text-[11px] font-medium tracking-wide text-muted uppercase";

export function LayoutPanel(props: LayoutPanelProps) {
  const t = useT();
  const def = layoutDef(props.layout);
  return (
    <div className="grid max-h-[min(72vh,560px)] gap-4 text-[13px] sm:grid-cols-[208px_minmax(0,1fr)]">
      <div className="min-h-0 space-y-4 overflow-y-auto scrollbar-thin sm:border-r sm:border-line sm:pr-3">
        <section>
          <div className={heading}>{t("graphLayout.layouts")}</div>
          <div className="space-y-0.5">
            {LAYOUTS.map((l) => {
              const off = l.needsDates && !props.hasDates;
              const on = l.id === props.layout;
              const row = (
                <button
                  key={l.id}
                  disabled={off}
                  aria-pressed={on}
                  onClick={() => props.onLayout(l.id)}
                  className={cn(
                    "flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left transition disabled:opacity-40",
                    on ? "bg-fg/8 font-medium text-fg" : "text-fg/80 enabled:hover:bg-fg/5 enabled:hover:text-fg",
                  )}
                >
                  <Icon name={l.icon} size={15} className={on ? "text-accent" : "text-muted"} />
                  <span className="flex-1 truncate">{t(l.label)}</span>
                </button>
              );
              return off ? (
                <Tooltip key={l.id} content={t("graphLayout.needsDates")} side="right">
                  <span className="block">{row}</span>
                </Tooltip>
              ) : (
                row
              );
            })}
          </div>
        </section>
        <Presets {...props} />
      </div>

      <div className="min-h-0 overflow-y-auto scrollbar-thin sm:pr-1">
        <div className="mb-3 px-1">
          <div className="flex items-baseline justify-between gap-3">
            <div className="font-medium">{t("graphLayout.settingsOf", { layout: t(def.label) })}</div>
            {def.params.length > 0 && (
              <button onClick={props.onReset} className="shrink-0 text-[11px] text-muted hover:text-fg">
                {t("graphLayout.reset")}
              </button>
            )}
          </div>
          <p className="mt-0.5 text-xs leading-snug text-muted">{t(def.desc)}</p>
        </div>
        <div className="space-y-3 px-1">
          {def.params.map((p) => (
            <Param key={`${def.id}:${p.key}`} def={p} value={props.params[p.key]} onChange={(v) => props.onParam(p.key, v)} cards={props.cards} relationships={props.relationships} />
          ))}
          {!def.params.length && <p className="text-xs text-muted">{t("graphLayout.noSettings")}</p>}
        </div>
      </div>
    </div>
  );
}

// ─── Presets ────────────────────────────────────────────────────────────

function Presets(props: LayoutPanelProps) {
  const t = useT();
  const [naming, setNaming] = useState<null | { id: string | null; name: string }>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = props.presets.find((p) => p.id === props.activePresetId) ?? null;

  const submit = async () => {
    const name = naming?.name.trim();
    if (!naming || !name || busy) return;
    setBusy(true);
    try {
      if (naming.id) {
        const p = props.presets.find((x) => x.id === naming.id);
        if (p) await props.onRenamePreset(p, name);
      } else await props.onSavePreset(name);
      setNaming(null);
    } catch {
      /* the request already reported it */
    } finally {
      setBusy(false);
    }
  };
  const run = async (fn: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await fn();
    } catch {
      /* reported */
    } finally {
      setBusy(false);
    }
  };

  const nameField = (
    <form
      className="flex items-center gap-1"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <Input
        autoFocus
        value={naming?.name ?? ""}
        onChange={(e) => setNaming((n) => (n ? { ...n, name: e.target.value } : n))}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            e.stopPropagation();
            setNaming(null);
          }
        }}
        maxLength={60}
        placeholder={t("graphLayout.namePlaceholder")}
        className="h-7 min-w-0 flex-1 text-xs"
      />
      <button type="submit" disabled={busy || !naming?.name.trim()} className="h-7 shrink-0 rounded-md bg-accent px-2 text-[11px] font-medium text-[var(--tl-on-accent)] disabled:opacity-50">
        {t("graphLayout.saveConfirm")}
      </button>
    </form>
  );

  return (
    <section>
      <div className={heading}>{t("graphLayout.presets")}</div>
      <div className="space-y-0.5">
        {props.presets.map((p) => {
          const on = p.id === props.activePresetId;
          if (naming?.id === p.id) return <div key={p.id}>{nameField}</div>;
          if (confirmDelete === p.id)
            return (
              <div key={p.id} className="rounded-lg bg-fg/5 p-2 text-xs">
                <p className="mb-1.5">{t("graphLayout.deleteConfirm", { name: p.name })}</p>
                <div className="flex justify-end gap-1">
                  <button onClick={() => setConfirmDelete(null)} className="h-6 rounded-md px-2 text-muted hover:text-fg">
                    {t("graphLayout.cancel")}
                  </button>
                  <button
                    onClick={() => run(async () => (await props.onDeletePreset(p), setConfirmDelete(null)))}
                    className="h-6 rounded-md bg-rose-500/15 px-2 font-medium text-rose-400 hover:bg-rose-500/25"
                  >
                    {t("graphLayout.delete")}
                  </button>
                </div>
              </div>
            );
          return (
            <div key={p.id} className={cn("group flex h-8 items-center rounded-lg transition", on ? "bg-fg/8" : "hover:bg-fg/5")}>
              <button onClick={() => props.onApplyPreset(p)} className={cn("flex min-w-0 flex-1 items-center gap-2 px-2 text-left", on ? "font-medium text-fg" : "text-fg/80")}>
                <Icon name={layoutDef(p.settings.layout as GraphLayout).icon} size={14} className={on ? "text-accent" : "text-muted"} />
                <span className="truncate">{p.name}</span>
                {on && props.modified && <span className="shrink-0 text-[10px] font-normal text-muted italic">{t("graphLayout.edited")}</span>}
              </button>
              {props.canEdit && (
                <DropdownMenu>
                  <DropdownTrigger asChild>
                    <button aria-label={t("graphLayout.presetMenu")} className="mr-1 grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-fg/8 hover:text-fg focus-visible:opacity-100 data-[state=open]:opacity-100">
                      <Icon name="ellipsis" size={14} />
                    </button>
                  </DropdownTrigger>
                  <DropdownContent side="right" align="start" className="w-44">
                    <DropdownItem icon="pencil" onSelect={() => setNaming({ id: p.id, name: p.name })}>
                      {t("graphLayout.rename")}
                    </DropdownItem>
                    <DropdownItem icon="trash" danger onSelect={() => setConfirmDelete(p.id)}>
                      {t("graphLayout.delete")}
                    </DropdownItem>
                  </DropdownContent>
                </DropdownMenu>
              )}
            </div>
          );
        })}
        {!props.presets.length && <p className="px-1 text-xs leading-snug text-muted">{t("graphLayout.noPresets")}</p>}
      </div>

      {props.canEdit ? (
        <div className="mt-2 space-y-1">
          {active && props.modified && (
            <button
              disabled={busy}
              onClick={() => run(() => props.onUpdatePreset(active))}
              className="flex h-7 w-full items-center gap-2 rounded-lg px-2 text-left text-xs text-accent hover:bg-accent/10 disabled:opacity-50"
            >
              <Icon name="save" size={13} />
              <span className="truncate">{t("graphLayout.update", { name: active.name })}</span>
            </button>
          )}
          {naming?.id === null ? (
            nameField
          ) : (
            <button onClick={() => setNaming({ id: null, name: "" })} className="flex h-7 w-full items-center gap-2 rounded-lg px-2 text-left text-xs text-muted hover:bg-fg/5 hover:text-fg">
              <Icon name="plus" size={13} />
              {t("graphLayout.save")}
            </button>
          )}
          <p className="px-2 text-[11px] text-muted">{t("graphLayout.presetsHint")}</p>
        </div>
      ) : (
        <p className="mt-2 px-1 text-[11px] text-muted">{t("graphLayout.viewerHint")}</p>
      )}
    </section>
  );
}

// ─── Settings controls ──────────────────────────────────────────────────

function Param({
  def,
  value,
  onChange,
  cards,
  relationships,
}: {
  def: ParamDef;
  value: ParamValue;
  onChange: (v: ParamValue) => void;
  cards: LayoutPanelProps["cards"];
  relationships: LayoutPanelProps["relationships"];
}) {
  const t = useT();
  const hint = def.hint ? <p className="mt-0.5 text-[11px] leading-snug text-muted">{t(def.hint)}</p> : null;

  if (def.kind === "range") return <RangeParam def={def} value={Number(value)} onChange={onChange} hint={hint} />;

  if (def.kind === "toggle")
    return (
      <div>
        <label className="flex min-h-7 items-center justify-between gap-3">
          <span className="text-fg/85">{t(def.label)}</span>
          <Switch checked={!!value} onCheckedChange={(v) => onChange(v)} />
        </label>
        {hint}
      </div>
    );

  if (def.kind === "choice")
    return (
      <div>
        <div className="mb-1 text-fg/85">{t(def.label)}</div>
        {def.options.length <= 3 ? (
          <div className="grid rounded-lg bg-fg/5 p-0.5" style={{ gridTemplateColumns: `repeat(${def.options.length}, minmax(0, 1fr))` }}>
            {def.options.map((o) => (
              <button
                key={o.value}
                aria-pressed={value === o.value}
                onClick={() => onChange(o.value)}
                className={cn("h-7 truncate rounded-md px-2 text-xs transition", value === o.value ? "bg-surface font-medium text-fg shadow-sm" : "text-muted hover:text-fg")}
              >
                {t(o.label)}
              </button>
            ))}
          </div>
        ) : (
          <Select value={String(value)} onValueChange={onChange} className="h-8 w-full text-xs" options={def.options.map((o) => ({ value: o.value, label: t(o.label) }))} />
        )}
        {hint}
      </div>
    );

  if (def.kind === "card") {
    const options: SelectOption[] = [
      { value: "__auto", label: t("graphLayout.focus.auto"), icon: "sparkles" },
      ...[...cards].sort((a, b) => a.title.localeCompare(b.title)).map((c) => ({ value: c.id, label: c.title, text: c.title, icon: "circle", color: c.color })),
    ];
    return (
      <div>
        <div className="mb-1 text-fg/85">{t(def.label)}</div>
        <Select value={typeof value === "string" ? value : "__auto"} onValueChange={(v) => onChange(v === "__auto" ? null : v)} searchable className="h-8 w-full text-xs" options={options} />
        {hint}
      </div>
    );
  }

  // relationship
  const group = t("graphLayout.rel.group");
  const options: SelectOption[] = [
    { value: "auto", label: t("graphLayout.rel.auto"), icon: "sparkles" },
    { value: "references", label: t("graphLayout.rel.references"), icon: "link-2" },
    { value: "all", label: t("graphLayout.rel.all"), icon: "waypoints" },
    ...relationships.map((r) => ({ value: r.id, label: r.inverseName ? `${r.name} / ${r.inverseName}` : r.name, icon: "circle", color: r.color, group })),
  ];
  return (
    <div>
      <div className="mb-1 text-fg/85">{t(def.label)}</div>
      <Select value={String(value)} onValueChange={onChange} className="h-8 w-full text-xs" options={options} />
      {hint}
    </div>
  );
}

/** A slider that previews while dragging and commits on release (each commit re-runs the layout). */
function RangeParam({ def, value, onChange, hint }: { def: Extract<ParamDef, { kind: "range" }>; value: number; onChange: (v: number) => void; hint: React.ReactNode }) {
  const t = useT();
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <div>
      <span className="flex items-baseline justify-between gap-2 text-fg/85">
        {t(def.label)}
        <span className="text-[11px] text-muted tabular-nums">
          {draft}
          {def.unit === "%" ? "%" : def.unit === "px" ? " px" : ""}
        </span>
      </span>
      <Slider
        min={def.min}
        max={def.max}
        step={def.step ?? 1}
        value={draft}
        onChange={setDraft}
        onCommit={(v) => v !== value && onChange(v)}
        aria-label={t(def.label)}
        className="mt-1"
      />
      {hint}
    </div>
  );
}
