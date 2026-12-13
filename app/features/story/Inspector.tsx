// Right-hand inspector: the selected scene (settings, choices with conditions/effects), variables, issues.
import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger, Switch, Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { ConditionBuilder, EffectList, SceneSelect, VarSelect, fieldCls } from "./builders";
import { FORMULA_LABEL, describeGroup, pct } from "./describe";
import { CHOICE_KIND_META } from "./editor";
import { checkOdds, initialVar, makeContext, startSceneOf } from "./engine";
import { ENDING_META } from "./model";
import type { CheckFormula, ChoiceKind, EndingKind, StoryChoice } from "./types";
import { useFlowUI, type InspectorTab } from "./ui";
import { useFlowText } from "./useFlowText";
import { VariablesPanel } from "./VariablesPanel";

export function Inspector({ onClose }: { onClose: () => void }) {
  const ui = useFlowUI();
  const tr = useT();
  const errors = ui.issues.filter((i) => i.level === "error").length;
  const warnings = ui.issues.filter((i) => i.level === "warning").length;
  const tabs: Array<{ id: InspectorTab; icon: string; label: string; badge?: React.ReactNode }> = [
    { id: "scene", icon: "square-pen", label: tr("story.insp.scene") },
    { id: "variables", icon: "variable", label: tr("story.insp.variables"), badge: ui.flow.variables.items.length || null },
    {
      id: "issues",
      icon: "stethoscope",
      label: tr("story.insp.issues"),
      badge: errors ? <span className="text-rose-300">{errors}</span> : warnings ? <span className="text-amber-300">{warnings}</span> : null,
    },
  ];
  return (
    <aside className="panel flex w-[370px] shrink-0 flex-col overflow-hidden rounded-2xl max-lg:w-[320px]">
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-line/60 px-1.5">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => ui.setTab(t.id)}
            className={cn("flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs transition", ui.tab === t.id ? "bg-white/10 text-fg" : "text-muted hover:bg-white/5 hover:text-fg")}
          >
            <Icon name={t.icon} size={14} /> {t.label}
            {t.badge != null && <span className="rounded bg-white/10 px-1 text-[10px] tabular-nums">{t.badge}</span>}
          </button>
        ))}
        <div className="flex-1" />
        <Tooltip content={tr("manuscript.publish.hidePanel")}>
          <button type="button" aria-label={tr("manuscript.publish.hidePanel")} onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg">
            <Icon name="panel-right-close" size={15} />
          </button>
        </Tooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {ui.tab === "scene" && <SceneTab />}
        {ui.tab === "variables" && <VariablesPanel />}
        {ui.tab === "issues" && <IssuesTab />}
      </div>
    </aside>
  );
}

export function Block({ title, icon, aside, children, className }: { title: string; icon?: string; aside?: React.ReactNode; children: React.ReactNode; className?: string }) {
  return (
    <section className={cn("border-b border-line/60 p-3 last:border-0", className)}>
      <div className="mb-2 flex items-center gap-1.5">
        {icon && <Icon name={icon} size={12} className="text-muted" />}
        <h3 className="flex-1 truncate text-[11px] font-medium tracking-wide text-muted uppercase">{title}</h3>
        {aside}
      </div>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 flex items-center gap-1 text-[11px] text-muted">
        {label}
        {hint && (
          <Tooltip content={hint}>
            <Icon name="info" size={11} className="opacity-70" />
          </Tooltip>
        )}
      </div>
      {children}
    </div>
  );
}

const ENDING_OPTIONS: Array<{ id: EndingKind | "none"; label: string }> = [
  { id: "none", label: "No" },
  { id: "good", label: "Good" },
  { id: "bad", label: "Bad" },
  { id: "neutral", label: "Neutral" },
  { id: "continue", label: "Milestone" },
];

function SceneTab() {
  const ui = useFlowUI();
  const t = useT();
  const et = useFlowText();
  const { flow } = ui;
  const s = ui.selected ? flow.scenes.byId[ui.selected] : null;
  const ro = flow.readOnly;
  if (!s)
    return (
      <div className="p-6 text-center text-sm text-muted">
        <Icon name="mouse-pointer-click" size={22} className="mx-auto mb-2 text-accent" />
        {t("story.insp.empty")}
        <div className="mt-4 space-y-1 text-left text-xs">
          <p>
            <b className="text-fg">{t("story.insp.scenesTerm")}</b> {t("story.insp.scenesDesc")}
          </p>
          <p>
            <b className="text-fg">{t("story.insp.choicesTerm")}</b> {t("story.insp.choicesDesc")}
          </p>
          <p>
            <b className="text-fg">{t("story.insp.variablesTerm")}</b> {t("story.insp.variablesDesc")}
          </p>
        </div>
      </div>
    );
  const upd = (p: Partial<typeof s>) => flow.scenes.update(s.id, p);
  const choices = flow.choicesOf(s.id);
  const isStart = (flow.settings.startSceneId ?? startSceneOf(flow.graph)) === s.id;
  const endingKind = s.ending?.kind ?? "none";
  const add = (kind: ChoiceKind) => {
    const init: Partial<StoryChoice> =
      kind === "check"
        ? { kind, label: t("story.choice.tryIt"), check: { varId: flow.variables.items.find((v) => v.kind === "number")?.id ?? null, formula: "d20", dc: 12, failTarget: null, failEffects: [] } }
        : kind === "input"
          ? { kind, label: t("story.choice.continue"), input: { varId: flow.variables.items.find((v) => v.kind === "text")?.id ?? null, placeholder: "" } }
          : kind === "auto"
            ? { kind, label: "" }
            : { kind, label: "" };
    ui.select(s.id, { choiceId: flow.addChoice(s.id, init) });
  };

  return (
    <div lang={et.lang}>
      {et.translating && (
        <p className="mx-3 mt-3 flex items-start gap-1.5 rounded-lg bg-accent/[0.08] px-2.5 py-2 text-[11px] leading-snug text-fg/80">
          <Icon name="languages" size={12} className="mt-px shrink-0 text-accent" /> {t("story.insp.translating", { language: et.name(et.lang) })}
        </p>
      )}
      <Block
        title={t("story.insp.scene")}
        icon="square-pen"
        aside={
          <DropdownMenu>
            <DropdownTrigger asChild>
              <button type="button" aria-label={t("story.insp.sceneActions")} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                <Icon name="ellipsis" size={14} />
              </button>
            </DropdownTrigger>
            <DropdownContent align="end">
              <DropdownItem icon="play" onSelect={() => ui.playFrom(s.id)}>
                {t("story.insp.playFrom")}
              </DropdownItem>
              <DropdownItem icon="pen-line" onSelect={() => ui.select(s.id, { view: "write" })}>
                {t("story.insp.writeScene")}
              </DropdownItem>
              {!ro && (
                <>
                  <DropdownItem icon="copy" onSelect={() => ui.select(flow.duplicateScene(s.id))}>
                    {t("story.insp.duplicate")}
                  </DropdownItem>
                  <DropdownSeparator />
                  <DropdownItem
                    icon="trash-2"
                    danger
                    onSelect={() => {
                      flow.removeScene(s.id);
                      ui.select(null);
                    }}
                  >
                    {t("story.insp.deleteScene")}
                  </DropdownItem>
                </>
              )}
            </DropdownContent>
          </DropdownMenu>
        }
      >
        <input
          value={et.value(s, "title")}
          readOnly={ro}
          onChange={(e) => upd(et.patch(s, "title", e.target.value))}
          placeholder={et.placeholder(s, "title", t("story.insp.sceneTitle")) || t("story.insp.sceneTitle")}
          className={cn(fieldCls, "h-8 w-full text-sm")}
          aria-label={t("story.insp.sceneTitle")}
        />
        <div className="grid grid-cols-2 gap-2">
          <Field label={t("story.insp.chapter")}>
            <Select className={cn(fieldCls, "w-full")} value={s.chapterId ?? ""} disabled={ro} onChange={(e) => upd({ chapterId: e.target.value || null })} aria-label={t("story.insp.chapter")}>
              <option value="">{t("story.noChapter")}</option>
              {ui.story.chapters.map((c, i) => (
                <option key={c.id} value={c.id}>
                  {i + 1}. {(et.translating && c.i18n?.[et.lang]?.title) || c.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t("story.insp.start")} hint={t("story.insp.startHint")}>
            <label className="flex h-7 items-center gap-2 text-xs">
              <Switch checked={isStart} disabled={ro || isStart} onCheckedChange={(v) => v && flow.setSettings({ startSceneId: s.id })} />
              {isStart ? t("story.insp.isStart") : t("story.insp.makeStart")}
            </label>
          </Field>
        </div>
        <Field label={t("story.insp.ending")} hint={t("story.insp.endingHint")}>
          <div className="flex gap-0.5 rounded-lg bg-white/5 p-0.5">
            {ENDING_OPTIONS.map((o) => (
              <button
                key={o.id}
                type="button"
                disabled={ro}
                onClick={() => upd({ ending: o.id === "none" ? null : { kind: o.id, title: s.ending?.title || s.title } })}
                className={cn("h-6 flex-1 rounded-md text-[11px] transition", endingKind === o.id ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
                style={endingKind === o.id && o.id !== "none" ? { color: ENDING_META[o.id].color } : undefined}
              >
                {t.dyn(`story.ending.${o.id}`, undefined, o.label)}
              </button>
            ))}
          </div>
          {s.ending && (
            // Default language: scene.ending.title · translation: scene.i18n[lang].endingTitle.
            <input
              value={et.translating ? et.tr(s, "endingTitle") : s.ending.title}
              readOnly={ro}
              onChange={(e) => upd(et.translating ? et.patch(s, "endingTitle", e.target.value) : { ending: { ...s.ending!, title: e.target.value } })}
              placeholder={et.translating ? s.ending.title || et.text(s, "title") : t("story.insp.endingTitlePh")}
              className={cn(fieldCls, "mt-1.5 w-full")}
              aria-label={t("story.insp.endingTitle")}
            />
          )}
        </Field>
      </Block>

      <Block title={t("story.insp.onEnter")} icon="zap">
        <EffectList value={s.onEnter} onChange={(v) => upd({ onEnter: v })} disabled={ro} />
      </Block>

      <Block
        title={t("story.insp.choices", { count: choices.length })}
        icon="signpost"
        aside={
          !ro && (
            <DropdownMenu>
              <DropdownTrigger asChild>
                <button type="button" className="flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-fg/80 hover:bg-white/10">
                  <Icon name="plus" size={12} /> {t("story.insp.add")}
                </button>
              </DropdownTrigger>
              <DropdownContent align="end" className="w-64">
                {(Object.keys(CHOICE_KIND_META) as ChoiceKind[]).map((k) => (
                  <DropdownItem key={k} icon={CHOICE_KIND_META[k].icon} onSelect={() => add(k)}>
                    <span>
                      {t.dyn(`story.kind.${k}`, undefined, CHOICE_KIND_META[k].label)}
                      <span className="block text-[10px] text-muted">{t.dyn(`story.kindHint.${k}`)}</span>
                    </span>
                  </DropdownItem>
                ))}
              </DropdownContent>
            </DropdownMenu>
          )
        }
      >
        {!choices.length && <p className="text-xs text-muted">{s.ending && s.ending.kind !== "continue" ? t("story.insp.endingNoChoices") : t("story.insp.noChoices")}</p>}
        {choices.map((c, i) => (
          <ChoiceCard key={c.id} c={c} index={i} total={choices.length} />
        ))}
      </Block>

      <Block title={t("story.insp.timer")} icon="timer">
        <div className="flex items-center gap-2 text-xs">
          <NumberInput
            min={0}
            max={600}
            className={cn(fieldCls, "w-16")}
            value={s.timer?.seconds ?? 0}
            disabled={ro}
            onChange={(e) => upd({ timer: Number(e.target.value) > 0 ? { seconds: Number(e.target.value), choiceId: s.timer?.choiceId ?? choices[0]?.id ?? null } : null })}
            aria-label={t("story.insp.seconds")}
          />
          <span className="text-muted">{t("story.insp.secondsThen")}</span>
          <Select className={cn(fieldCls, "min-w-0 flex-1")} value={s.timer?.choiceId ?? ""} disabled={ro || !s.timer} onChange={(e) => s.timer && upd({ timer: { ...s.timer, choiceId: e.target.value || null } })} aria-label={t("story.insp.defaultChoice")}>
            <option value="">{t("story.insp.chooseOption")}</option>
            {choices
              .filter((c) => c.kind !== "auto" && c.kind !== "input")
              .map((c) => (
                <option key={c.id} value={c.id}>
                  {et.text(c, "label") || t("story.choice.untitled")}
                </option>
              ))}
          </Select>
        </div>
        <p className="text-[11px] text-muted">{t("story.insp.timerHint")}</p>
      </Block>

      <Block title={t("story.insp.note")} icon="notebook-pen">
        <textarea
          value={s.note ?? ""}
          readOnly={ro}
          onChange={(e) => upd({ note: e.target.value })}
          placeholder={t("story.insp.notePh")}
          rows={3}
          className={cn(fieldCls, "h-auto w-full resize-y py-1.5")}
        />
      </Block>
    </div>
  );
}

function ChoiceCard({ c, index, total }: { c: StoryChoice; index: number; total: number }) {
  const ui = useFlowUI();
  const t = useT();
  const et = useFlowText();
  const { flow } = ui;
  const ro = flow.readOnly;
  const focused = ui.focusChoice === c.id;
  const [open, setOpen] = useState(focused || !c.label);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focused) {
      setOpen(true);
      setTimeout(() => ref.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 50);
    }
  }, [focused]);
  const upd = (p: Partial<StoryChoice>) => flow.choices.update(c.id, p);
  const m = CHOICE_KIND_META[c.kind];
  const scene = flow.scenes.byId[c.sceneId];
  const newTarget = (fail = false) => {
    const siblings = flow.choicesOf(c.sceneId).length;
    const id = flow.addScene({
      chapterId: scene?.chapterId ?? null,
      x: (scene?.x ?? 0) + 330,
      y: (scene?.y ?? 0) + (index - (siblings - 1) / 2) * 190 + (fail ? 110 : 0),
      title: fail ? t("story.insp.failure") : c.label || t("story.scene.new"),
    });
    if (fail && c.check) upd({ check: { ...c.check, failTarget: id } });
    else upd({ target: id });
  };
  const ctx = useMemo(() => makeContext(flow.graph, ui.cards), [flow.graph, ui.cards]);
  const statVar = c.check?.varId ? flow.variables.byId[c.check.varId] : null;
  const startStat = statVar ? Number(initialVar(ctx, statVar)) || 0 : 0;
  const conditional = !!c.conditions?.items?.length;
  const labelPh = c.kind === "auto" ? t("story.choice.redirectPh") : t("story.choice.labelPh");
  const sceneTitle = (id: string) => (flow.scenes.byId[id] ? et.text(flow.scenes.byId[id], "title") || t("story.scene.untitled") : null);

  return (
    <div ref={ref} className={cn("rounded-xl border bg-white/[0.02] transition", focused ? "border-accent/50" : "border-line/70")}>
      <div className="flex items-center gap-1.5 px-2 py-1.5">
        <button type="button" onClick={() => setOpen((o) => !o)} aria-label={open ? t("story.insp.collapse") : t("story.insp.expand")} className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-white/10">
          <Icon name={open ? "chevron-down" : "chevron-right"} size={13} />
        </button>
        <Icon name={m.icon} size={13} className={cn("shrink-0", m.color)} />
        <input
          value={et.value(c, "label")}
          readOnly={ro}
          onChange={(e) => upd(et.patch(c, "label", e.target.value))}
          placeholder={et.placeholder(c, "label", labelPh) || labelPh}
          className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted/60"
          aria-label={t("story.choice.label")}
        />
        {conditional && (
          <Tooltip content={describeGroup(ui.describe, c.conditions)}>
            <Icon name="lock" size={11} className="shrink-0 text-muted" />
          </Tooltip>
        )}
        {!ro && (
          <DropdownMenu>
            <DropdownTrigger asChild>
              <button type="button" aria-label={t("story.insp.choiceActions")} className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                <Icon name="ellipsis" size={13} />
              </button>
            </DropdownTrigger>
            <DropdownContent align="end">
              <DropdownItem icon="arrow-up" disabled={index === 0} onSelect={() => flow.moveChoice(c.id, -1)}>
                {t("common.moveUp")}
              </DropdownItem>
              <DropdownItem icon="arrow-down" disabled={index === total - 1} onSelect={() => flow.moveChoice(c.id, 1)}>
                {t("common.moveDown")}
              </DropdownItem>
              {c.target && (
                <DropdownItem icon="arrow-right" onSelect={() => ui.select(c.target)}>
                  {t("story.insp.goTarget")}
                </DropdownItem>
              )}
              <DropdownSeparator />
              <DropdownItem icon="trash-2" danger onSelect={() => flow.removeChoice(c.id)}>
                {t("story.insp.deleteChoice")}
              </DropdownItem>
            </DropdownContent>
          </DropdownMenu>
        )}
      </div>
      {!open && (
        <div className="px-9 pb-1.5 text-[11px] text-muted">
          → {c.target ? (sceneTitle(c.target) ?? t("story.insp.missingScene")) : <span className="text-rose-300">{t("story.insp.noTarget")}</span>}
          {c.kind === "check" && (
            <>
              {" "}
              · {t("story.insp.failTo")} {c.check?.failTarget ? (sceneTitle(c.check.failTarget) ?? t("story.insp.missing")) : <span className="text-rose-300">{t("story.insp.none")}</span>}
            </>
          )}
        </div>
      )}
      {open && (
        <div className="space-y-2.5 border-t border-line/50 px-2.5 py-2.5">
          <div className="flex gap-0.5 rounded-lg bg-white/5 p-0.5">
            {(Object.keys(CHOICE_KIND_META) as ChoiceKind[]).map((k) => (
              <button
                key={k}
                type="button"
                disabled={ro}
                onClick={() =>
                  upd({
                    kind: k,
                    ...(k === "check" && !c.check ? { check: { varId: flow.variables.items.find((v) => v.kind === "number")?.id ?? null, formula: "d20" as CheckFormula, dc: 12, failTarget: null, failEffects: [] } } : {}),
                    ...(k === "input" && !c.input ? { input: { varId: flow.variables.items.find((v) => v.kind === "text")?.id ?? null } } : {}),
                  })
                }
                className={cn("flex h-6 flex-1 items-center justify-center gap-1 rounded-md text-[10.5px] transition", c.kind === k ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
              >
                <Icon name={CHOICE_KIND_META[k].icon} size={11} /> {t.dyn(`story.kindShort.${k}`, undefined, CHOICE_KIND_META[k].label)}
              </button>
            ))}
          </div>

          <Field label={c.kind === "check" ? t("story.insp.onSuccess") : t("story.insp.leadsTo")}>
            <SceneSelect value={c.target} onChange={(x) => upd({ target: x })} onNew={() => newTarget()} disabled={ro} className="w-full" />
          </Field>

          {c.kind === "check" && c.check && (
            <div className="space-y-2 rounded-lg bg-amber-400/[0.04] p-2 ring-1 ring-amber-400/15">
              <div className="grid grid-cols-[1fr_auto] gap-2">
                <Field label={t("story.insp.stat")}>
                  <VarSelect value={c.check.varId} kinds={["number"]} onChange={(v) => upd({ check: { ...c.check!, varId: v } })} disabled={ro} className="w-full" />
                </Field>
                <Field label={c.check.formula === "threshold" ? t("story.insp.target") : c.check.formula === "chance" ? t("story.insp.difficulty") : t("story.insp.dc")}>
                  <NumberInput className={cn(fieldCls, "w-16")} value={c.check.dc} disabled={ro} onChange={(e) => upd({ check: { ...c.check!, dc: Number(e.target.value) || 0 } })} aria-label={t("story.insp.difficulty")} />
                </Field>
              </div>
              <Field label={t("story.insp.roll")}>
                <Select className={cn(fieldCls, "w-full")} value={c.check.formula} disabled={ro} onChange={(e) => upd({ check: { ...c.check!, formula: e.target.value as CheckFormula } })} aria-label={t("story.insp.formula")}>
                  {(Object.keys(FORMULA_LABEL) as CheckFormula[]).map((f) => (
                    <option key={f} value={f}>
                      {t.dyn(`story.formula.${f}`, undefined, FORMULA_LABEL[f])}
                    </option>
                  ))}
                </Select>
              </Field>
              <p className="text-[11px] text-muted">
                {t.rich("story.insp.odds", { stat: statVar ? et.text(statVar, "name") : t("story.insp.theStat"), start: startStat, pct: <b className="text-amber-200">{pct(checkOdds(c.check.formula, startStat, c.check.dc))}</b> })}
                {[startStat - 2, startStat + 2].map((v) => ` ${t("story.insp.oddsAt", { v, pct: pct(checkOdds(c.check!.formula, v, c.check!.dc)) })}`).join("")}
              </p>
              <Field label={t("story.insp.onFailure")}>
                <SceneSelect value={c.check.failTarget} onChange={(x) => upd({ check: { ...c.check!, failTarget: x } })} onNew={() => newTarget(true)} disabled={ro} className="w-full" />
              </Field>
              <Field label={t("story.insp.onFailureAlso")}>
                <EffectList value={c.check.failEffects} onChange={(v) => upd({ check: { ...c.check!, failEffects: v } })} disabled={ro} />
              </Field>
            </div>
          )}

          {c.kind === "input" && (
            <div className="space-y-2 rounded-lg bg-cyan-400/[0.04] p-2 ring-1 ring-cyan-400/15">
              <Field label={t("story.insp.storeIn")}>
                <div className="flex gap-1">
                  <VarSelect value={c.input?.varId} kinds={["text", "number"]} onChange={(v) => upd({ input: { ...(c.input ?? {}), varId: v } })} disabled={ro} className="min-w-0 flex-1" />
                  {!ro && (
                    <button
                      type="button"
                      className={cn(fieldCls, "hover:bg-white/10")}
                      onClick={() => upd({ input: { ...(c.input ?? {}), varId: flow.addVariable({ name: t("story.var.readersAnswer"), kind: "text", initial: "", visible: false, group: t("story.var.groupYou") }) } })}
                    >
                      {t("story.insp.newVar")}
                    </button>
                  )}
                </div>
              </Field>
              <Field label={t("story.insp.placeholder")}>
                {/* Default language: choice.input.placeholder · translation: choice.i18n[lang].placeholder. */}
                <input
                  className={cn(fieldCls, "w-full")}
                  value={et.translating ? et.tr(c, "placeholder") : (c.input?.placeholder ?? "")}
                  disabled={ro}
                  onChange={(e) => upd(et.translating ? et.patch(c, "placeholder", e.target.value) : { input: { ...(c.input ?? { varId: null }), placeholder: e.target.value } })}
                  placeholder={et.translating ? c.input?.placeholder || t("story.insp.placeholderPh") : t("story.insp.placeholderPh")}
                />
              </Field>
            </div>
          )}

          <Field label={c.kind === "auto" ? t("story.insp.redirectWhen") : t("story.insp.availableWhen")} hint={c.kind === "auto" ? t("story.insp.redirectHint") : undefined}>
            <ConditionBuilder value={c.conditions} onChange={(g) => upd({ conditions: g })} disabled={ro} />
          </Field>
          {conditional && c.kind !== "auto" && (
            <div className="space-y-1.5">
              <label className="flex items-center gap-2 text-xs">
                <Switch checked={!!c.showWhenLocked} disabled={ro} onCheckedChange={(v) => upd({ showWhenLocked: v })} /> {t("story.insp.showLocked")}
              </label>
              {c.showWhenLocked && (
                <input
                  className={cn(fieldCls, "w-full")}
                  value={et.value(c, "lockedHint")}
                  disabled={ro}
                  onChange={(e) => upd(et.patch(c, "lockedHint", e.target.value))}
                  placeholder={et.placeholder(c, "lockedHint", t("story.insp.lockedHintPh")) || t("story.insp.lockedHintPh")}
                />
              )}
            </div>
          )}
          <Field label={c.kind === "check" ? t("story.insp.onSuccessAlso") : t("story.insp.effects")}>
            <EffectList value={c.effects} onChange={(v) => upd({ effects: v })} disabled={ro} />
          </Field>
          {c.kind !== "auto" && (
            <label className="flex items-center gap-2 text-xs">
              <Switch checked={!!c.once} disabled={ro} onCheckedChange={(v) => upd({ once: v })} /> {t("story.insp.once")}
            </label>
          )}
        </div>
      )}
    </div>
  );
}

function IssuesTab() {
  const ui = useFlowUI();
  const t = useT();
  const icon = { error: "circle-x", warning: "triangle-alert", info: "info" } as const;
  const color = { error: "text-rose-300", warning: "text-amber-300", info: "text-sky-300" } as const;
  if (!ui.issues.length)
    return (
      <div className="p-6 text-center text-sm text-muted">
        <Icon name="circle-check" size={22} className="mx-auto mb-2 text-emerald-300" />
        {t("story.issues.none")}
      </div>
    );
  return (
    <div className="p-2">
      <p className="px-2 pb-2 text-[11px] text-muted">{t("story.issues.intro")}</p>
      <ul className="space-y-0.5">
        {ui.issues.map((i) => (
          <li key={i.id}>
            <button
              type="button"
              onClick={() => (i.varId ? ui.select(ui.selected, { tab: "variables" }) : i.sceneId && ui.select(i.sceneId, { tab: "scene", choiceId: i.choiceId ?? null }))}
              className="flex w-full items-start gap-2 rounded-lg px-2 py-1.5 text-left text-xs hover:bg-white/5"
            >
              <Icon name={icon[i.level]} size={13} className={cn("mt-0.5 shrink-0", color[i.level])} />
              <span className="flex-1 leading-snug">{i.message}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
