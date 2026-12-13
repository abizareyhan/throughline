// No-code builders: scene / variable / card pickers, conditions and effects.
import { useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { newId } from "~/lib/ids";
import { isGroup } from "./engine";
import type { CardSnap, Condition, ConditionGroup, Effect, EffectType, Op, Ref, StoryVariable, Value } from "./types";
import { useFlowUI, type FlowUI } from "./ui";
import { useFlowText } from "./useFlowText";

export const fieldCls = "h-7 min-w-0 rounded-md border border-line bg-black/20 px-1.5 text-xs text-fg outline-none transition focus:border-accent/60 disabled:opacity-50";
const smallBtn = "flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted transition hover:bg-white/10 hover:text-fg disabled:opacity-40";

// ─── Pickers ────────────────────────────────────────────────────────────────

export function SceneSelect({
  value,
  onChange,
  onNew,
  placeholder,
  className,
  disabled,
}: {
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  onNew?: () => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  const { flow, story } = useFlowUI();
  const t = useT();
  // Scene and chapter names in the editor's content language (fallback: the default language).
  const et = useFlowText();
  const chapterTitle = (ch: (typeof story.chapters)[number]) => (et.translating && ch.i18n?.[et.lang]?.title) || ch.title;
  const scenes = [...flow.scenes.items].sort((a, b) => a.x - b.x || a.y - b.y);
  const known = new Set(story.chapters.map((c) => c.id));
  const loose = scenes.filter((s) => !s.chapterId || !known.has(s.chapterId));
  return (
    <Select
      className={cn(fieldCls, "w-auto", className)}
      value={value ?? ""}
      disabled={disabled}
      onChange={(e) => (e.target.value === "__new" ? onNew?.() : onChange(e.target.value || null))}
      aria-label={t("story.pick.sceneLabel")}
    >
      <option value="">{placeholder ?? t("story.pick.scene")}</option>
      {story.chapters.map((ch) => {
        const list = scenes.filter((s) => s.chapterId === ch.id);
        return list.length ? (
          <optgroup key={ch.id} label={chapterTitle(ch)}>
            {list.map((s) => (
              <option key={s.id} value={s.id}>
                {et.text(s, "title") || t("story.scene.untitled")}
              </option>
            ))}
          </optgroup>
        ) : null;
      })}
      {loose.length > 0 && (
        <optgroup label={t("story.noChapter")}>
          {loose.map((s) => (
            <option key={s.id} value={s.id}>
              {et.text(s, "title") || t("story.scene.untitled")}
            </option>
          ))}
        </optgroup>
      )}
      {onNew && <option value="__new">{t("story.pick.newScene")}</option>}
    </Select>
  );
}

export function VarSelect({
  value,
  onChange,
  kinds,
  placeholder,
  className,
  disabled,
}: {
  value: string | null | undefined;
  onChange: (id: string | null) => void;
  kinds?: StoryVariable["kind"][];
  placeholder?: string;
  className?: string;
  disabled?: boolean;
}) {
  const { flow } = useFlowUI();
  const t = useT();
  const et = useFlowText();
  const vars = flow.variables.items.filter((v) => !kinds || kinds.includes(v.kind)).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  return (
    <Select className={cn(fieldCls, "w-auto", className)} value={value ?? ""} disabled={disabled} onChange={(e) => onChange(e.target.value || null)} aria-label={t("story.pick.variableLabel")}>
      <option value="">{vars.length ? (placeholder ?? t("story.pick.variable")) : t("story.pick.noVars")}</option>
      {vars.map((v) => (
        <option key={v.id} value={v.id}>
          {et.text(v, "name")}
        </option>
      ))}
    </Select>
  );
}

export function CardThumb({ card, size = 18 }: { card: CardSnap | null | undefined; size?: number }) {
  if (!card) return <Icon name="file-question" size={size - 4} className="text-muted" />;
  return card.coverUrl ? (
    <img src={card.coverUrl} alt="" className="shrink-0 rounded object-cover" style={{ width: size, height: size }} />
  ) : (
    <Icon name={card.icon} size={size - 4} style={{ color: card.color }} className="shrink-0" />
  );
}

export function CardSelect({
  value,
  onChange,
  placeholder = "Choose a card…",
  className,
  disabled,
  filter,
}: {
  value: string | null | undefined;
  onChange: (id: string) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  filter?: (c: CardSnap) => boolean;
}) {
  const { cards } = useFlowUI();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const card = value ? cards[value] : null;
  const s = q.trim().toLowerCase();
  const list = Object.values(cards)
    .filter((c) => (!filter || filter(c)) && (!s || c.title.toLowerCase().includes(s) || c.aliases.some((a) => a.toLowerCase().includes(s)) || (c.typeName ?? "").toLowerCase().includes(s)))
    .sort((a, b) => a.title.localeCompare(b.title))
    .slice(0, 80);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        <button type="button" className={cn(fieldCls, "flex items-center gap-1.5 text-left", className)}>
          {value ? <CardThumb card={card} size={16} /> : <Icon name="square-user-round" size={12} className="text-muted" />}
          <span className={cn("min-w-0 flex-1 truncate", !card && "text-muted")}>{card?.title ?? (value ? "Missing card" : placeholder)}</span>
          {card?.hidden && <Icon name="eye-off" size={11} className="text-amber-300" />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-2">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search cards…" className="mb-1.5 h-8 w-full rounded-lg bg-white/[0.06] px-2 text-sm outline-none placeholder:text-muted" />
        <div className="max-h-72 overflow-y-auto scrollbar-thin">
          {list.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => {
                onChange(c.id);
                setOpen(false);
                setQ("");
              }}
              className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/10", c.id === value && "bg-white/10")}
            >
              <CardThumb card={c} size={22} />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{c.title}</span>
                <span className="block text-[10px] text-muted">{c.typeName ?? "Card"}</span>
              </span>
              {c.hidden && (
                <span className="rounded bg-amber-400/15 px-1 text-[9px] text-amber-300">
                  hidden
                </span>
              )}
            </button>
          ))}
          {!list.length && <div className="px-2 py-4 text-center text-xs text-muted">No cards match.</div>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function PropSelect({ cardId, value, onChange, className, disabled }: { cardId: string | null | undefined; value: string | null | undefined; onChange: (id: string) => void; className?: string; disabled?: boolean }) {
  const { cards } = useFlowUI();
  const props = (cardId && cards[cardId]?.properties) || [];
  return (
    <Select className={cn(fieldCls, "w-auto", className)} value={value ?? ""} disabled={disabled || !cardId} onChange={(e) => onChange(e.target.value)} aria-label="Property">
      <option value="">{!cardId ? "Pick a card first" : props.length ? "Property…" : "This card has no properties"}</option>
      {props.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </Select>
  );
}

// ─── Values ─────────────────────────────────────────────────────────────────

export type ValueType = "number" | "boolean" | "text" | "enum" | "card";

export function ValueInput({ type, options, value, onChange, className, disabled }: { type: ValueType; options?: string[]; value: Value | undefined; onChange: (v: Value) => void; className?: string; disabled?: boolean }) {
  if (type === "boolean")
    return (
      <Select className={cn(fieldCls, "w-auto", className)} value={value ? "true" : "false"} disabled={disabled} onChange={(e) => onChange(e.target.value === "true")} aria-label="Value">
        <option value="true">true</option>
        <option value="false">false</option>
      </Select>
    );
  if (type === "enum")
    return (
      <Select className={cn(fieldCls, "w-auto", className)} value={value == null ? "" : String(value)} disabled={disabled} onChange={(e) => onChange(e.target.value)} aria-label="Value">
        <option value="">—</option>
        {(options ?? []).map((o) => (
          <option key={o}>{o}</option>
        ))}
        {value != null && value !== "" && !(options ?? []).includes(String(value)) && <option>{String(value)}</option>}
      </Select>
    );
  if (type === "card") return <CardSelect value={typeof value === "string" ? value : null} onChange={onChange} className={className} disabled={disabled} />;
  const field: React.InputHTMLAttributes<HTMLInputElement> = {
    className: cn(fieldCls, type === "number" ? "w-16" : "w-28", className),
    defaultValue: value == null ? "" : String(value),
    disabled,
    onBlur: (e) => {
      const raw = e.target.value;
      const next = type === "number" ? (raw === "" ? 0 : Number(raw)) : raw;
      if (next !== value) onChange(next);
    },
    onKeyDown: (e) => e.key === "Enter" && (e.target as HTMLInputElement).blur(),
    "aria-label": "Value",
  };
  return type === "number" ? <NumberInput key={String(value ?? "")} placeholder="0" {...field} /> : <input key={String(value ?? "")} type="text" placeholder="text" {...field} />;
}

function propType(ui: FlowUI, cardId: string, propId: string): { type: ValueType; options?: string[] } {
  const p = ui.cards[cardId]?.properties.find((x) => x.id === propId);
  if (!p) return { type: "text" };
  if (p.kind === "number") return { type: "number" };
  if (p.kind === "boolean") return { type: "boolean" };
  if (p.kind === "select") return { type: "enum", options: p.options };
  if (p.kind === "card" || p.kind === "cards") return { type: "card" };
  return { type: "text" };
}

function varType(v: StoryVariable | undefined): { type: ValueType; options?: string[] } {
  if (!v) return { type: "text" };
  return v.kind === "enum" ? { type: "enum", options: v.options } : { type: v.kind };
}

// ─── Conditions ─────────────────────────────────────────────────────────────

const REF_KINDS: Array<[Ref["kind"], string]> = [
  ["var", "Variable"],
  ["prop", "Card property"],
  ["visited", "Has visited"],
  ["chose", "Has picked"],
  ["item", "Carries item"],
  ["revealed", "Knows card"],
  ["ending", "Found ending (earlier run)"],
];

const BOOL_OP_LABEL: Record<string, string> = { is: "yes", not: "no" };
const OP_TEXT: Record<Op, string> = { eq: "=", ne: "≠", gt: ">", gte: "≥", lt: "<", lte: "≤", contains: "contains", is: "is on", not: "is off" };

function refValueType(ui: FlowUI, ref: Ref): ValueType | "flag" {
  if (ref.kind === "var") {
    const v = ui.flow.variables.byId[ref.varId];
    return v?.kind === "boolean" ? "flag" : varType(v).type;
  }
  if (ref.kind === "prop") {
    const t = propType(ui, ref.cardId, ref.propId).type;
    return t === "boolean" ? "flag" : t === "card" ? "text" : t;
  }
  return "flag";
}

function opsFor(t: ValueType | "flag"): Op[] {
  if (t === "flag") return ["is", "not"];
  if (t === "number") return ["gte", "gt", "eq", "ne", "lt", "lte"];
  if (t === "enum") return ["eq", "ne"];
  return ["eq", "ne", "contains"];
}

function defaultRef(ui: FlowUI, kind: Ref["kind"]): Ref {
  const g = ui.flow;
  switch (kind) {
    case "var":
      return { kind, varId: g.variables.items[0]?.id ?? "" };
    case "prop":
      return { kind, cardId: "", propId: "" };
    case "visited":
    case "ending":
      return { kind, sceneId: (kind === "ending" ? g.scenes.items.find((s) => s.ending && s.ending.kind !== "continue")?.id : ui.selected) ?? g.scenes.items[0]?.id ?? "" };
    case "chose":
      return { kind, choiceId: g.choices.items[0]?.id ?? "" };
    default:
      return { kind, cardId: "" };
  }
}

function withDefaults(ui: FlowUI, ref: Ref, prev?: Condition): Condition {
  const t = refValueType(ui, ref);
  const ops = opsFor(t);
  const op = prev && ops.includes(prev.op) ? prev.op : ops[0];
  const value: Value = t === "flag" ? null : t === "number" ? (typeof prev?.value === "number" ? prev.value : 1) : t === "enum" ? (prev?.value ?? "") : (prev?.value ?? "");
  return { id: prev?.id ?? newId(), ref, op, value };
}

export function newCondition(ui: FlowUI): Condition {
  return withDefaults(ui, defaultRef(ui, ui.flow.variables.items.length ? "var" : "visited"));
}

function ConditionRow({ c, onChange, onRemove, disabled }: { c: Condition; onChange: (c: Condition) => void; onRemove: () => void; disabled?: boolean }) {
  const ui = useFlowUI();
  const t = refValueType(ui, c.ref);
  const ref = c.ref;
  const setRef = (r: Ref) => onChange(withDefaults(ui, r, c));
  const choices = [...ui.flow.choices.items].filter((x) => x.kind !== "auto").sort((a, b) => a.sceneId.localeCompare(b.sceneId) || (a.sort ?? 0) - (b.sort ?? 0));
  const endings = ui.flow.scenes.items.filter((s) => s.ending && s.ending.kind !== "continue");
  const propT = ref.kind === "prop" ? propType(ui, ref.cardId, ref.propId) : null;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Select className={cn(fieldCls, "w-[7.5rem]")} value={ref.kind} disabled={disabled} onChange={(e) => setRef(defaultRef(ui, e.target.value as Ref["kind"]))} aria-label="Condition type">
        {REF_KINDS.map(([k, label]) => (
          <option key={k} value={k}>
            {label}
          </option>
        ))}
      </Select>
      {ref.kind === "var" && <VarSelect value={ref.varId} onChange={(id) => setRef({ kind: "var", varId: id ?? "" })} className="w-32" disabled={disabled} />}
      {ref.kind === "prop" && (
        <>
          <CardSelect value={ref.cardId} onChange={(id) => setRef({ kind: "prop", cardId: id, propId: "" })} className="w-32" disabled={disabled} />
          <PropSelect cardId={ref.cardId} value={ref.propId} onChange={(id) => setRef({ ...ref, propId: id })} className="w-28" disabled={disabled} />
        </>
      )}
      {ref.kind === "visited" && <SceneSelect value={ref.sceneId} onChange={(id) => setRef({ kind: "visited", sceneId: id ?? "" })} className="w-40" disabled={disabled} />}
      {ref.kind === "ending" && (
        <Select className={cn(fieldCls, "w-40")} value={ref.sceneId} disabled={disabled} onChange={(e) => setRef({ kind: "ending", sceneId: e.target.value })} aria-label="Ending">
          <option value="">{endings.length ? "Choose an ending…" : "No endings yet"}</option>
          {endings.map((s) => (
            <option key={s.id} value={s.id}>
              {s.ending?.title || s.title}
            </option>
          ))}
        </Select>
      )}
      {ref.kind === "chose" && (
        <Select className={cn(fieldCls, "w-44")} value={ref.choiceId} disabled={disabled} onChange={(e) => setRef({ kind: "chose", choiceId: e.target.value })} aria-label="Choice">
          <option value="">Choose a choice…</option>
          {choices.map((x) => (
            <option key={x.id} value={x.id}>
              {(ui.flow.scenes.byId[x.sceneId]?.title ?? "?").slice(0, 18)} › {x.label || "Untitled"}
            </option>
          ))}
        </Select>
      )}
      {(ref.kind === "item" || ref.kind === "revealed") && <CardSelect value={ref.cardId} onChange={(id) => setRef({ kind: ref.kind, cardId: id })} className="w-36" disabled={disabled} />}
      <Select className={cn(fieldCls, "w-[4.5rem]")} value={c.op} disabled={disabled} onChange={(e) => onChange({ ...c, op: e.target.value as Op })} aria-label="Comparison">
        {opsFor(t).map((op) => (
          <option key={op} value={op}>
            {t === "flag" && (ref.kind !== "var" && ref.kind !== "prop") ? BOOL_OP_LABEL[op] : OP_TEXT[op]}
          </option>
        ))}
      </Select>
      {t !== "flag" && (
        <ValueInput
          type={t}
          options={ref.kind === "var" ? ui.flow.variables.byId[ref.varId]?.options : propT?.options}
          value={c.value}
          onChange={(v) => onChange({ ...c, value: v })}
          disabled={disabled}
        />
      )}
      {!disabled && (
        <button type="button" aria-label="Remove condition" onClick={onRemove} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-rose-300">
          <Icon name="x" size={12} />
        </button>
      )}
    </div>
  );
}

export function ConditionBuilder({ value, onChange, depth = 0, disabled }: { value: ConditionGroup | null | undefined; onChange: (g: ConditionGroup | null) => void; depth?: number; disabled?: boolean }) {
  const ui = useFlowUI();
  const g: ConditionGroup = value ?? { mode: "all", items: [] };
  const set = (items: ConditionGroup["items"]) => onChange(items.length ? { ...g, items } : depth > 0 ? { ...g, items } : null);
  return (
    <div className={cn("space-y-1.5", depth > 0 && "rounded-lg border border-dashed border-line p-2")}>
      {g.items.length > 1 && (
        <div className="flex items-center gap-1 text-[11px] text-muted">
          Match
          {(["all", "any"] as const).map((m) => (
            <button
              key={m}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ ...g, mode: m })}
              className={cn("rounded-md px-1.5 py-0.5", g.mode === m ? "bg-accent/20 text-fg" : "hover:bg-white/10")}
            >
              {m === "all" ? "all of these" : "any of these"}
            </button>
          ))}
        </div>
      )}
      {g.items.map((it, i) =>
        isGroup(it) ? (
          <ConditionBuilder
            key={it.id ?? i}
            value={it}
            depth={depth + 1}
            disabled={disabled}
            onChange={(ng) => set(ng && ng.items.length ? g.items.map((x, j) => (j === i ? ng : x)) : g.items.filter((_, j) => j !== i))}
          />
        ) : (
          <ConditionRow key={it.id} c={it} disabled={disabled} onChange={(c) => set(g.items.map((x, j) => (j === i ? c : x)))} onRemove={() => set(g.items.filter((_, j) => j !== i))} />
        ),
      )}
      {!disabled && (
        <div className="flex gap-1">
          <button type="button" className={smallBtn} onClick={() => set([...g.items, newCondition(ui)])}>
            <Icon name="plus" size={11} /> {g.items.length ? "And…" : "Add condition"}
          </button>
          {depth === 0 && g.items.length > 0 && (
            <button type="button" className={smallBtn} onClick={() => set([...g.items, { id: newId(), mode: "any", items: [newCondition(ui)] }])}>
              <Icon name="brackets" size={11} /> Group
            </button>
          )}
        </div>
      )}
    </div>
  );
}

// ─── Effects ────────────────────────────────────────────────────────────────

export const EFFECT_TYPES: Array<[EffectType, string, string]> = [
  ["add", "Change a number (+/−)", "plus-minus"],
  ["set", "Set a variable", "equal"],
  ["setProp", "Change a card property", "map-pin"],
  ["reveal", "Unlock a card in the codex", "book-open"],
  ["give", "Give an item", "backpack"],
  ["take", "Take an item away", "package-minus"],
];

export function newEffect(ui: FlowUI, type: EffectType): Effect {
  const id = newId();
  const num = ui.flow.variables.items.find((v) => v.kind === "number");
  const any = ui.flow.variables.items[0];
  switch (type) {
    case "add":
      return { id, type, varId: num?.id ?? "", amount: 1 };
    case "set":
      return { id, type, varId: any?.id ?? "", value: any?.initial ?? null };
    case "setProp":
      return { id, type, cardId: "", propId: "", value: null };
    default:
      return { id, type, cardId: "" };
  }
}

function EffectRow({ e, onChange, onRemove, disabled }: { e: Effect; onChange: (e: Effect) => void; onRemove: () => void; disabled?: boolean }) {
  const ui = useFlowUI();
  const meta = EFFECT_TYPES.find((t) => t[0] === e.type)!;
  return (
    <div className="flex flex-wrap items-center gap-1">
      <Icon name={meta[2]} size={12} className="shrink-0 text-muted" />
      {e.type === "add" && (
        <>
          <VarSelect value={e.varId} kinds={["number", "boolean"]} onChange={(id) => onChange({ ...e, varId: id ?? "" })} className="w-36" disabled={disabled} />
          {ui.flow.variables.byId[e.varId]?.kind === "boolean" ? (
            <span className="text-[11px] text-muted">flip on/off</span>
          ) : (
            <>
              <button type="button" disabled={disabled} className={cn(fieldCls, "w-7 px-0 text-center")} onClick={() => onChange({ ...e, amount: -(Number(e.amount) || 0) })} aria-label="Flip sign">
                {Number(e.amount) < 0 ? "−" : "+"}
              </button>
              <ValueInput type="number" value={Math.abs(Number(e.amount) || 0)} onChange={(v) => onChange({ ...e, amount: (Number(e.amount) < 0 ? -1 : 1) * Math.abs(Number(v) || 0) })} disabled={disabled} />
            </>
          )}
        </>
      )}
      {e.type === "set" && (
        <>
          <VarSelect value={e.varId} onChange={(id) => onChange({ ...e, varId: id ?? "", value: ui.flow.variables.byId[id ?? ""]?.initial ?? null })} className="w-36" disabled={disabled} />
          <span className="text-[11px] text-muted">=</span>
          <ValueInput {...varType(ui.flow.variables.byId[e.varId])} value={e.value} onChange={(v) => onChange({ ...e, value: v })} disabled={disabled} />
        </>
      )}
      {e.type === "setProp" && (
        <>
          <CardSelect value={e.cardId} onChange={(id) => onChange({ ...e, cardId: id, propId: "", value: null })} className="w-32" disabled={disabled} />
          <PropSelect cardId={e.cardId} value={e.propId} onChange={(id) => onChange({ ...e, propId: id, value: null })} className="w-28" disabled={disabled} />
          <span className="text-[11px] text-muted">→</span>
          <ValueInput {...propType(ui, e.cardId, e.propId)} value={e.value} onChange={(v) => onChange({ ...e, value: v })} className="w-28" disabled={disabled || !e.propId} />
        </>
      )}
      {(e.type === "reveal" || e.type === "give" || e.type === "take") && (
        <>
          <span className="text-[11px] text-muted">{e.type === "reveal" ? "Unlock" : e.type === "give" ? "Give" : "Take"}</span>
          <CardSelect value={e.cardId} onChange={(id) => onChange({ ...e, cardId: id })} className="w-40" disabled={disabled} />
        </>
      )}
      {!disabled && (
        <button type="button" aria-label="Remove effect" onClick={onRemove} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-rose-300">
          <Icon name="x" size={12} />
        </button>
      )}
    </div>
  );
}

export function EffectList({ value, onChange, disabled, addLabel = "Add effect" }: { value: Effect[] | undefined; onChange: (list: Effect[]) => void; disabled?: boolean; addLabel?: string }) {
  const ui = useFlowUI();
  const list = value ?? [];
  return (
    <div className="space-y-1.5">
      {list.map((e, i) => (
        <EffectRow key={e.id ?? i} e={e} disabled={disabled} onChange={(n) => onChange(list.map((x, j) => (j === i ? n : x)))} onRemove={() => onChange(list.filter((_, j) => j !== i))} />
      ))}
      {!disabled && (
        <Select className={cn(fieldCls, "h-6 w-auto border-dashed bg-transparent text-muted")} value="" onChange={(ev) => ev.target.value && onChange([...list, newEffect(ui, ev.target.value as EffectType)])} aria-label={addLabel}>
          <option value="">+ {addLabel}…</option>
          {EFFECT_TYPES.map(([t, label]) => (
            <option key={t} value={t}>
              {label}
            </option>
          ))}
        </Select>
      )}
    </div>
  );
}
