// Story variables: stats, flags, text, lists — plus card-bound values and relationship meters.
import { useMemo, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { Dialog, DialogContent, Switch, Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { CardSelect, PropSelect, ValueInput, fieldCls } from "./builders";
import { initialVar, makeContext, norm } from "./engine";
import { Block, Field } from "./Inspector";
import type { CardSnap, StoryVariable, VarKind } from "./types";
import { useFlowUI } from "./ui";
import { useFlowText } from "./useFlowText";

const KIND_LABEL: Record<VarKind, string> = { number: "Number", boolean: "On / off", text: "Text", enum: "List" };
const KIND_ICON: Record<VarKind, string> = { number: "hash", boolean: "toggle-left", text: "type", enum: "list" };

function usageCount(ui: ReturnType<typeof useFlowUI>, varId: string) {
  const needle = `"${varId}"`;
  let n = 0;
  for (const x of [...ui.flow.choices.items, ...ui.flow.scenes.items]) if (JSON.stringify(x).includes(needle)) n++;
  const name = ui.flow.variables.byId[varId]?.name;
  if (name) for (const t of Object.values(ui.flow.graph.texts)) if (JSON.stringify(t).toLowerCase().includes(`{{${name.toLowerCase()}`)) n++;
  return n;
}

function propKindToVar(kind: string): VarKind {
  return kind === "number" ? "number" : kind === "boolean" ? "boolean" : kind === "select" ? "enum" : "text";
}

export function VariablesPanel() {
  const ui = useFlowUI();
  const t = useT();
  const ro = ui.flow.readOnly;
  const [open, setOpen] = useState<string | null>(null);
  const [dialog, setDialog] = useState<null | "meter" | "bind">(null);
  const vars = [...ui.flow.variables.items].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const groups = new Map<string, StoryVariable[]>();
  for (const v of vars) groups.set(v.group || "Stats", [...(groups.get(v.group || "Stats") ?? []), v]);
  const unique = (base: string) => {
    let name = base;
    for (let i = 2; vars.some((v) => norm(v.name) === norm(name)); i++) name = `${base} ${i}`;
    return name;
  };
  const add = (init: Partial<StoryVariable>) => setOpen(ui.flow.addVariable({ ...init, name: unique(init.name ?? t("story.insert.variable")) }));
  // New variables get names in the UI language; rename (or translate them) any time.
  const listOptions = t("story.vars.default.options")
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean);

  return (
    <div>
      {!ro && (
        <Block title={t("story.vars.add")} icon="plus">
          <div className="grid grid-cols-2 gap-1.5">
            <Preset
              icon="gauge"
              title={t("story.vars.preset.stat")}
              hint={t("story.vars.preset.statHint")}
              onClick={() => add({ name: t("story.vars.default.courage"), kind: "number", initial: 1, min: 0, max: 10, visible: true, group: t("story.vars.group.stats"), display: "bar" })}
            />
            <Preset
              icon="flag"
              title={t("story.vars.preset.flag")}
              hint={t("story.vars.preset.flagHint")}
              onClick={() => add({ name: t("story.vars.default.flag"), kind: "boolean", initial: false, visible: false, group: t("story.vars.group.flags") })}
            />
            <Preset icon="heart-handshake" title={t("story.vars.preset.meter")} hint={t("story.vars.preset.meterHint")} onClick={() => setDialog("meter")} />
            <Preset icon="link" title={t("story.vars.preset.bind")} hint={t("story.vars.preset.bindHint")} onClick={() => setDialog("bind")} />
            <Preset
              icon="type"
              title={t("story.vars.preset.text")}
              hint={t("story.vars.preset.textHint")}
              onClick={() => add({ name: t("story.vars.default.name"), kind: "text", initial: "", visible: false, group: t("story.var.groupYou") })}
            />
            <Preset
              icon="list"
              title={t("story.vars.preset.list")}
              hint={t("story.vars.preset.listHint")}
              onClick={() => add({ name: t("story.vars.default.path"), kind: "enum", options: listOptions, initial: listOptions[0] ?? "", visible: true, group: t("story.vars.group.stats") })}
            />
          </div>
        </Block>
      )}
      {!vars.length && <p className="p-4 text-center text-xs text-muted">{t("story.vars.empty")}</p>}
      {[...groups.entries()].map(([g, list]) => (
        <Block key={g} title={g} icon="folder">
          {list.map((v) => (
            <VariableCard key={v.id} v={v} open={open === v.id} onToggle={() => setOpen(open === v.id ? null : v.id)} groups={[...groups.keys()]} />
          ))}
        </Block>
      ))}
      <MeterDialog open={dialog === "meter"} onClose={() => setDialog(null)} onCreate={(init) => (add(init), setDialog(null))} />
      <BindDialog open={dialog === "bind"} onClose={() => setDialog(null)} onCreate={(init) => (add(init), setDialog(null))} />
    </div>
  );
}

function Preset({ icon, title, hint, onClick }: { icon: string; title: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex items-start gap-2 rounded-lg border border-line/70 p-2 text-left transition hover:border-accent/40 hover:bg-white/5">
      <Icon name={icon} size={14} className="mt-0.5 shrink-0 text-accent" />
      <span className="min-w-0">
        <span className="block text-xs font-medium">{title}</span>
        <span className="block text-[10px] leading-tight text-muted">{hint}</span>
      </span>
    </button>
  );
}

function VariableCard({ v, open, onToggle, groups }: { v: StoryVariable; open: boolean; onToggle: () => void; groups: string[] }) {
  const ui = useFlowUI();
  const t = useT();
  // Name / description / sheet section per content language (variable.i18n[lang]); kind, range and options are shared.
  const et = useFlowText();
  const ro = ui.flow.readOnly;
  const upd = (p: Partial<StoryVariable>) => ui.flow.variables.update(v.id, p);
  const ctx = useMemo(() => makeContext(ui.flow.graph, ui.cards), [ui.flow.graph, ui.cards]);
  const start = initialVar(ctx, v);
  const card = v.bind?.cardId ? ui.cards[v.bind.cardId] : v.cardId ? ui.cards[v.cardId] : null;
  const uses = open ? usageCount(ui, v.id) : 0;
  const [confirm, setConfirm] = useState(false);
  return (
    <div className={cn("rounded-xl border bg-white/[0.02]", open ? "border-accent/40" : "border-line/70")}>
      <button type="button" onClick={onToggle} className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left">
        {card?.coverUrl ? <img src={card.coverUrl} alt="" className="h-5 w-5 rounded-full object-cover" /> : <Icon name={KIND_ICON[v.kind]} size={13} className="text-muted" />}
        <span className={cn("min-w-0 flex-1 truncate text-[13px]", et.missing(v, "name") && "italic opacity-70")}>{et.text(v, "name") || t("story.vars.unnamed")}</span>
        {v.bind && (
          <Tooltip content={t("story.vars.boundHint", { card: card?.title ?? t("story.vars.aCard") })}>
            <Icon name="link" size={11} className="text-cyan-300" />
          </Tooltip>
        )}
        {!v.visible && (
          <Tooltip content={t("play.debug.hidden")}>
            <Icon name="eye-off" size={11} className="text-muted" />
          </Tooltip>
        )}
        <span className="text-[11px] text-muted tabular-nums">{String(start ?? "—")}</span>
        <Icon name={open ? "chevron-down" : "chevron-right"} size={12} className="text-muted" />
      </button>
      {open && (
        <div className="space-y-2.5 border-t border-line/50 px-2.5 py-2.5">
          <div className="grid grid-cols-[1fr_auto] gap-2">
            <Field label={t("story.vars.name")} hint={t("story.vars.nameHint", { token: `{{${et.text(v, "name") || "Name"}}}` })}>
              <input
                className={cn(fieldCls, "w-full")}
                value={et.value(v, "name")}
                placeholder={et.placeholder(v, "name")}
                readOnly={ro}
                onChange={(e) => upd(et.patch(v, "name", e.target.value))}
                aria-label={t("story.vars.name")}
              />
            </Field>
            <Field label={t("story.vars.type")}>
              <Select className={cn(fieldCls, "w-auto")} value={v.kind} disabled={ro || !!v.bind} onChange={(e) => upd({ kind: e.target.value as VarKind, initial: e.target.value === "number" ? 0 : e.target.value === "boolean" ? false : "" })} aria-label={t("story.vars.type")}>
                {(Object.keys(KIND_LABEL) as VarKind[]).map((k) => (
                  <option key={k} value={k}>
                    {t.dyn(`story.varKind.${k}`, undefined, KIND_LABEL[k])}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {v.kind === "enum" && (
            <Field label={t("story.vars.options")} hint={et.translating ? t("story.vars.optionsShared") : undefined}>
              <input
                key={(v.options ?? []).join(",")}
                className={cn(fieldCls, "w-full")}
                defaultValue={(v.options ?? []).join(", ")}
                readOnly={ro}
                onBlur={(e) => upd({ options: e.target.value.split(",").map((x) => x.trim()).filter(Boolean) })}
              />
            </Field>
          )}
          <div className="flex flex-wrap items-end gap-2">
            <Field label={v.bind ? t("story.vars.fallbackStart") : t("story.vars.startsAt")} hint={v.bind ? t("story.vars.fallbackHint") : undefined}>
              <ValueInput type={v.kind} options={v.options} value={v.initial} onChange={(x) => upd({ initial: x })} disabled={ro} />
            </Field>
            {v.kind === "number" && (
              <>
                <Field label={t("story.vars.min")}>
                  <NumberInput className={cn(fieldCls, "w-14")} value={v.min ?? ""} readOnly={ro} onChange={(e) => upd({ min: e.target.value === "" ? null : Number(e.target.value) })} aria-label={t("story.vars.minimum")} />
                </Field>
                <Field label={t("story.vars.max")}>
                  <NumberInput className={cn(fieldCls, "w-14")} value={v.max ?? ""} readOnly={ro} onChange={(e) => upd({ max: e.target.value === "" ? null : Number(e.target.value) })} aria-label={t("story.vars.maximum")} />
                </Field>
                <Field label={t("story.vars.showAs")}>
                  <Select className={cn(fieldCls, "w-auto")} value={v.display ?? "value"} disabled={ro} onChange={(e) => upd({ display: e.target.value as StoryVariable["display"] })} aria-label={t("story.vars.display")}>
                    <option value="value">{t("story.vars.display.value")}</option>
                    <option value="bar">{t("story.vars.display.bar")}</option>
                    <option value="hearts">{t("story.vars.display.hearts")}</option>
                  </Select>
                </Field>
              </>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <Field label={t("story.vars.section")}>
              <input
                list={et.translating ? undefined : `groups-${v.id}`}
                className={cn(fieldCls, "w-full")}
                value={et.value(v, "group")}
                readOnly={ro}
                onChange={(e) => upd(et.patch(v, "group", e.target.value))}
                placeholder={et.translating ? v.group || t("story.vars.group.stats") : t("story.vars.group.stats")}
              />
              <datalist id={`groups-${v.id}`}>
                {groups.map((g) => (
                  <option key={g} value={g} />
                ))}
              </datalist>
            </Field>
            <Field label={t("story.vars.visible")}>
              <label className="flex h-7 items-center gap-2 text-xs">
                <Switch checked={!!v.visible} disabled={ro} onCheckedChange={(x) => upd({ visible: x })} /> {v.visible ? t("story.vars.inSheet") : t("story.vars.hidden")}
              </label>
            </Field>
          </div>
          <Field label={t("story.vars.aboutCard")} hint={t("story.vars.aboutCardHint")}>
            <CardSelect value={v.cardId ?? v.bind?.cardId} onChange={(id) => upd({ cardId: id })} className="w-full" disabled={ro} placeholder={t("story.vars.optional")} />
          </Field>
          <div className="rounded-lg bg-cyan-400/[0.04] p-2 ring-1 ring-cyan-400/15">
            <label className="flex items-center gap-2 text-xs">
              <Switch checked={!!v.bind} disabled={ro} onCheckedChange={(x) => upd({ bind: x ? { cardId: v.cardId ?? "", propId: "" } : null })} /> {t("story.vars.bind")}
            </label>
            {v.bind && (
              <div className="mt-2 space-y-1.5">
                <div className="flex gap-1">
                  <CardSelect value={v.bind.cardId} onChange={(id) => upd({ bind: { cardId: id, propId: "" }, cardId: id })} className="min-w-0 flex-1" disabled={ro} />
                  <PropSelect
                    cardId={v.bind.cardId}
                    value={v.bind.propId}
                    onChange={(propId) => {
                      const p = ui.cards[v.bind!.cardId]?.properties.find((x) => x.id === propId);
                      upd({ bind: { ...v.bind!, propId }, ...(p ? { kind: propKindToVar(p.kind), ...(p.options ? { options: p.options } : {}) } : {}) });
                    }}
                    className="w-28"
                    disabled={ro}
                  />
                </div>
                <p className="text-[11px] leading-snug text-muted">
                  {t("story.vars.bindText", { start: String(start ?? "—") })}
                  {card?.hidden && <span className="text-amber-300"> {t("story.vars.bindHidden")}</span>}
                </p>
              </div>
            )}
          </div>
          <Field label={t("story.vars.description")}>
            <textarea
              className={cn(fieldCls, "h-auto w-full resize-y py-1")}
              rows={2}
              value={et.value(v, "description")}
              readOnly={ro}
              onChange={(e) => upd(et.patch(v, "description", e.target.value))}
              placeholder={et.placeholder(v, "description", t("story.vars.descriptionPh")) || t("story.vars.descriptionPh")}
            />
          </Field>
          {!ro && (
            <div className="flex items-center justify-between text-[11px] text-muted">
              <span>{t("story.vars.used", { count: uses })}</span>
              {confirm ? (
                <span className="flex gap-1">
                  <button type="button" onClick={() => setConfirm(false)} className="rounded px-1.5 py-0.5 hover:bg-white/10">
                    {t("story.vars.keep")}
                  </button>
                  <button type="button" onClick={() => ui.flow.variables.remove(v.id)} className="rounded bg-rose-500/20 px-1.5 py-0.5 text-rose-200">
                    {t("story.vars.delete")}
                  </button>
                </span>
              ) : (
                <button type="button" onClick={() => (uses ? setConfirm(true) : ui.flow.variables.remove(v.id))} className="flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-white/10 hover:text-rose-300">
                  <Icon name="trash-2" size={11} /> {t("story.vars.delete")}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

const METERS = ["Trust", "Affection", "Respect", "Rivalry", "Fear", "Loyalty"];

function MeterDialog({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (v: Partial<StoryVariable>) => void }) {
  const ui = useFlowUI();
  const t = useT();
  const [cardId, setCardId] = useState<string | null>(null);
  const [meter, setMeter] = useState("Trust");
  const [min, setMin] = useState(0);
  const [max, setMax] = useState(10);
  const [start, setStart] = useState(5);
  const [display, setDisplay] = useState<"bar" | "hearts">("bar");
  const card: CardSnap | null = cardId ? ui.cards[cardId] : null;
  // Presets are canonical ids shown in the UI language; either name matches a card property.
  const labelOf = (m: string) => (METERS.includes(m) ? t.dyn(`story.meter.${m.toLowerCase()}`, undefined, m) : m);
  const meterLabel = labelOf(meter);
  const prop = card?.properties.find((p) => (norm(p.name) === norm(meter) || norm(p.name) === norm(meterLabel)) && p.kind === "number");
  const first = card?.title.split(/\s+/)[0] ?? "";
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={t("story.meter.title")} description={t("story.meter.description")}>
        <div className="space-y-3">
          <Field label={t("story.meter.character")}>
            <CardSelect value={cardId} onChange={setCardId} className="h-8 w-full" placeholder={t("story.meter.characterPh")} />
          </Field>
          <Field label={t("story.meter.meter")}>
            <div className="flex flex-wrap gap-1">
              {METERS.map((m) => (
                <button key={m} type="button" onClick={() => setMeter(m)} className={cn("h-7 rounded-md px-2 text-xs", meter === m ? "bg-accent/25 text-fg" : "bg-white/5 text-muted hover:text-fg")}>
                  {labelOf(m)}
                </button>
              ))}
              <input value={METERS.includes(meter) ? "" : meter} onChange={(e) => setMeter(e.target.value || "Trust")} placeholder={t("story.meter.custom")} className={cn(fieldCls, "w-24")} />
            </div>
          </Field>
          <div className="flex flex-wrap items-end gap-3">
            <Field label={t("story.meter.from")}>
              <NumberInput className={cn(fieldCls, "w-16")} value={min} onChange={(e) => setMin(Number(e.target.value))} />
            </Field>
            <Field label={t("story.meter.to")}>
              <NumberInput className={cn(fieldCls, "w-16")} value={max} onChange={(e) => setMax(Number(e.target.value))} />
            </Field>
            <Field label={prop ? t("story.vars.fallbackStart") : t("story.vars.startsAt")}>
              <NumberInput className={cn(fieldCls, "w-16")} value={start} onChange={(e) => setStart(Number(e.target.value))} />
            </Field>
            <Field label={t("story.vars.showAs")}>
              <Select className={cn(fieldCls, "w-auto")} value={display} onChange={(e) => setDisplay(e.target.value as "bar" | "hearts")}>
                <option value="bar">{t("story.vars.display.bar")}</option>
                <option value="hearts">{t("story.vars.display.hearts")}</option>
              </Select>
            </Field>
          </div>
          {card && (
            <p className="rounded-lg bg-white/5 p-2 text-xs text-muted">
              {prop ? (
                <>
                  <Icon name="link" size={11} className="mr-1 inline text-cyan-300" />
                  {t("story.meter.linked", { card: card.title, prop: prop.name, value: String(prop.value ?? t("story.meter.emptyValue")) })}
                </>
              ) : (
                t("story.meter.tip", { card: card.title, meter: meterLabel })
              )}
            </p>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!card}
            onClick={() =>
              card &&
              onCreate({
                name: t("story.meter.varName", { name: first, meter: meterLabel.toLowerCase() }),
                kind: "number",
                initial: start,
                min,
                max,
                visible: true,
                group: t("story.vars.group.relationships"),
                display,
                cardId: card.id,
                bind: prop ? { cardId: card.id, propId: prop.id } : null,
                description: t("story.meter.varDescription", { meter: meterLabel, card: card.title }),
              })
            }
          >
            {t("story.meter.add")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function BindDialog({ open, onClose, onCreate }: { open: boolean; onClose: () => void; onCreate: (v: Partial<StoryVariable>) => void }) {
  const ui = useFlowUI();
  const t = useT();
  const [cardId, setCardId] = useState<string | null>(null);
  const [propId, setPropId] = useState<string | null>(null);
  const card = cardId ? ui.cards[cardId] : null;
  const prop = card?.properties.find((p) => p.id === propId);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent title={t("story.bind.title")} description={t("story.bind.description")}>
        <div className="space-y-3">
          <Field label={t("story.bind.card")}>
            <CardSelect value={cardId} onChange={(id) => (setCardId(id), setPropId(null))} className="h-8 w-full" />
          </Field>
          <Field label={t("story.bind.property")}>
            <PropSelect cardId={cardId} value={propId} onChange={setPropId} className="h-8 w-full" />
          </Field>
          {prop && (
            <p className="rounded-lg bg-white/5 p-2 text-xs text-muted">
              {t("story.bind.current")}{" "}
              <b className="text-fg">{String(Array.isArray(prop.value) ? prop.value.map((x) => card?.refs?.[String(x)] ?? x).join(", ") : (prop.value ?? t("story.meter.emptyValue")))}</b>
            </p>
          )}
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="ghost" onClick={onClose}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="primary"
            disabled={!card || !prop}
            onClick={() =>
              card &&
              prop &&
              onCreate({
                name: `${card.title.split(/\s+/)[0]} ${prop.name.toLowerCase()}`,
                kind: propKindToVar(prop.kind),
                ...(prop.options ? { options: prop.options } : {}),
                initial: prop.kind === "number" ? 0 : prop.kind === "boolean" ? false : "",
                visible: true,
                group: t("story.vars.group.world"),
                display: prop.kind === "number" ? "value" : undefined,
                cardId: card.id,
                bind: { cardId: card.id, propId: prop.id },
              })
            }
          >
            {t("story.bind.add")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
