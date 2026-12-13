// Relationship picker: choose / create / edit world-level relationship types (persisted), set the
// edge's line style, or skip. Opened after adding a connected node and from edge label chips.
import { useMemo, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { IconPicker } from "~/components/ui/IconPicker";
import { Input, Label } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import { SourceHint, useElementText } from "~/features/card/translation";
import { DASH, FRAME_COLORS, INK_COLORS, Swatches } from "~/features/canvas/shared/palette";
import { TemporalRefSelect } from "~/features/epochs/TemporalRefSelect";
import { useTemporal } from "~/features/epochs/useTemporal";
import { formatTemporalRef } from "~/lib/epochs";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { useTree, type TreeEdgeItem, type TreeEdgePhase } from "./model";
import { useRelationshipTypes, type LineStyle, type RelationshipType } from "./relationships";

const STYLES: LineStyle[] = ["solid", "dashed", "dotted"];
const TYPE_COLORS = [...FRAME_COLORS, ...INK_COLORS.slice(1, 7)];
const LINE_KEY = { solid: "views.canvas.solidLine", dashed: "views.canvas.dashedLine", dotted: "views.canvas.dottedLine" } as const satisfies Record<LineStyle, string>;

function LinePreview({ style, color = "currentColor" }: { style: LineStyle; color?: string }) {
  return (
    <svg width="22" height="8" aria-hidden className="shrink-0">
      <line x1="2" y1="4" x2="20" y2="4" stroke={color} strokeWidth="2" strokeDasharray={DASH[style]} strokeLinecap="round" />
    </svg>
  );
}

function StylePicker({ value, onChange }: { value: LineStyle; onChange: (s: LineStyle) => void }) {
  const t = useT();
  return (
    <div className="flex items-center gap-0.5 rounded-lg bg-white/5 p-0.5">
      {STYLES.map((s) => (
        <button
          key={s}
          type="button"
          aria-label={t(LINE_KEY[s])}
          onClick={() => onChange(s)}
          className={cn("grid h-6 w-8 place-items-center rounded-md text-fg/70 hover:text-fg", value === s && "bg-white/12 text-fg")}
        >
          <LinePreview style={s} />
        </button>
      ))}
    </div>
  );
}

type Draft = { id?: string; name: string; inverseName: string; icon: string; color: string; lineStyle: LineStyle };

export function RelationshipPicker({ edge, from, to, onDone }: { edge: TreeEdgeItem; from: string; to: string; onDone: () => void }) {
  const ws = useWorkspace();
  const ctx = useTree();
  const t = useT();
  const et = useElementText();
  const rel = useRelationshipTypes();
  const temporal = useTemporal();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);
  const ql = q.trim().toLowerCase();

  const list = useMemo(
    () => rel.list.filter((r) => !ql || r.name.toLowerCase().includes(ql) || (r.inverseName ?? "").toLowerCase().includes(ql)),
    [rel.list, ql],
  );
  const exact = rel.list.find((r) => r.name.toLowerCase() === ql);
  const extra = ql && !exact ? 2 : 0; // "create" + "one-off label" rows
  const total = list.length + extra;

  const pick = (t: RelationshipType | null, label?: string) => {
    ctx.pickRelationship(edge.id, t, label);
    onDone();
  };

  const newDraft = (name: string): Draft => ({
    name,
    inverseName: "",
    icon: "link",
    color: TYPE_COLORS[rel.list.length % TYPE_COLORS.length],
    lineStyle: edge.lineStyle ?? "solid",
  });

  const createQuick = async () => {
    setBusy(true);
    try {
      const d = newDraft(q.trim());
      pick(await rel.create({ name: d.name, inverseName: null, icon: d.icon, color: d.color, lineStyle: d.lineStyle }));
    } finally {
      setBusy(false);
    }
  };

  const choose = (i: number) => {
    if (i < list.length) return pick(list[i]);
    if (i === list.length) return createQuick();
    return pick(null, q.trim());
  };

  const save = async () => {
    if (!draft || !draft.name.trim()) return;
    setBusy(true);
    try {
      const body = { name: draft.name.trim(), inverseName: draft.inverseName.trim() || null, icon: draft.icon, color: draft.color, lineStyle: draft.lineStyle };
      if (draft.id) {
        await rel.update(draft.id, body);
        setDraft(null);
      } else pick(await rel.create(body));
    } finally {
      setBusy(false);
    }
  };

  const header = (
    <div className="flex items-center gap-1.5 border-b border-line px-3 py-2 text-[11px] text-muted">
      <span className="max-w-[38%] truncate text-fg/85">{from}</span>
      <Icon name="arrow-right" size={11} />
      <span className="max-w-[38%] truncate text-fg/85">{to}</span>
      <button
        aria-label={t("views.tree.swapDirection")}
        onClick={() => ctx.reverseEdge(edge.id)}
        className="ml-auto grid h-6 w-6 place-items-center rounded-md hover:bg-white/10 hover:text-fg"
      >
        <Icon name="arrow-left-right" size={12} />
      </button>
    </div>
  );

  if (draft)
    return (
      <div onKeyDown={(e) => e.stopPropagation()}>
        {header}
        <div className="space-y-3 p-3">
          <div className="grid grid-cols-2 gap-2">
            <div>
              <Label>{t("common.name")}</Label>
              <Input autoFocus value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder={t("views.tree.parentOfExample")} className="h-8" />
            </div>
            <div>
              <Label>{t("views.tree.inverseOptional")}</Label>
              <Input value={draft.inverseName} onChange={(e) => setDraft({ ...draft, inverseName: e.target.value })} placeholder={t("views.tree.childOfExample")} className="h-8" />
            </div>
          </div>
          <div>
            <Label>{t("views.tree.icon")}</Label>
            <IconPicker
              value={draft.icon}
              color={draft.color}
              onChange={(ic) => setDraft({ ...draft, icon: ic })}
              trigger={
                <button type="button" aria-label={t("views.timeline.chooseIcon")} className="flex h-8 w-full items-center gap-2 rounded-lg border border-line bg-white/[0.03] px-2 text-xs text-muted transition hover:text-fg">
                  <Icon name={draft.icon} size={14} style={{ color: draft.color }} />
                  <span className="min-w-0 flex-1 truncate text-left font-mono">{draft.icon}</span>
                  <Icon name="chevron-down" size={12} />
                </button>
              }
            />
          </div>
          <div className="flex items-end justify-between gap-2">
            <div>
              <Label>{t("views.canvas.colourMenu")}</Label>
              <Swatches colors={TYPE_COLORS} value={draft.color} onChange={(c) => setDraft({ ...draft, color: c })} size={15} />
            </div>
            <div>
              <Label>{t("views.tree.line")}</Label>
              <StylePicker value={draft.lineStyle} onChange={(s) => setDraft({ ...draft, lineStyle: s })} />
            </div>
          </div>
          <div className="flex items-center gap-2 pt-1">
            {draft.id && (
              <Button
                variant="danger"
                size="sm"
                onClick={async () => {
                  await rel.remove(draft.id!);
                  setDraft(null);
                }}
              >
                <Icon name="trash" size={13} /> {t("views.tree.deleteType")}
              </Button>
            )}
            <div className="flex-1" />
            <Button size="sm" onClick={() => setDraft(null)}>
              {t("common.cancel")}
            </Button>
            <Button size="sm" variant="primary" disabled={busy || !draft.name.trim()} onClick={save}>
              {draft.id ? t("common.save") : t("views.tree.createAndUse")}
            </Button>
          </div>
          {draft.id && <p className="text-[10.5px] leading-snug text-muted">{t("views.tree.changesApplyEverywhere")}</p>}
        </div>
      </div>
    );

  return (
    <div onKeyDown={(e) => e.stopPropagation()}>
      {header}
      <div className="p-2">
        <Input
          autoFocus
          value={q}
          onChange={(e) => {
            setQ(e.target.value);
            setActive(0);
          }}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              setActive((a) => Math.min(total - 1, a + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setActive((a) => Math.max(0, a - 1));
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (total) choose(Math.min(active, total - 1));
            } else if (e.key === "Escape") onDone();
          }}
          placeholder={t("views.tree.relationshipTypePlaceholder")}
          className="h-8"
        />
        <div className="mt-1.5 max-h-60 overflow-y-auto scrollbar-thin">
          {list.map((r, i) => (
            <button
              key={r.id}
              type="button"
              onMouseEnter={() => setActive(i)}
              onPointerDown={(e) => e.stopPropagation()}
              className={cn(
                "group flex h-8 w-full cursor-pointer items-center gap-2 rounded-lg px-1.5 text-left text-[12.5px]",
                i === active ? "bg-white/10" : "hover:bg-white/5",
                edge.relationshipTypeId === r.id && "ring-1 ring-accent/40",
              )}
              onClick={() => pick(r)}
            >
              <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md" style={{ background: `color-mix(in oklab, ${r.color} 22%, transparent)`, color: r.color }}>
                <Icon name={r.icon} size={12} />
              </span>
              <span className="min-w-0 truncate">{r.name}</span>
              {r.inverseName && <span className="min-w-0 truncate text-[11px] text-muted">↔ {r.inverseName}</span>}
              <span className="flex-1" />
              <LinePreview style={r.lineStyle} color={r.color} />
              {rel.canEdit && (
                <span
                  role="button"
                  tabIndex={0}
                  aria-label={t("views.tree.editTypeNamed", { name: r.name })}
                  onClick={(e) => {
                    e.stopPropagation();
                    e.preventDefault();
                    setDraft({ id: r.id, name: r.name, inverseName: r.inverseName ?? "", icon: r.icon, color: r.color, lineStyle: r.lineStyle });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.stopPropagation();
                      e.preventDefault();
                      setDraft({ id: r.id, name: r.name, inverseName: r.inverseName ?? "", icon: r.icon, color: r.color, lineStyle: r.lineStyle });
                    }
                  }}
                  className="grid h-6 w-6 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-fg"
                >
                  <Icon name="pencil" size={12} />
                </span>
              )}
            </button>
          ))}
          {ql && !exact && (
            <>
              <button
                type="button"
                disabled={busy}
                onMouseEnter={() => setActive(list.length)}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={createQuick}
                className={cn("flex h-8 w-full items-center gap-2 rounded-lg px-1.5 text-left text-[12.5px] text-accent", active === list.length ? "bg-white/10" : "hover:bg-white/5")}
              >
                <Icon name="plus" size={13} />
                <span className="flex-1 truncate">{t("views.tree.createType", { name: q.trim() })}</span>
                <span
                  role="button"
                  tabIndex={0}
                  onClick={(e) => {
                    e.stopPropagation();
                    setDraft(newDraft(q.trim()));
                  }}
                  className="rounded-md px-1.5 text-[11px] text-muted hover:bg-white/10 hover:text-fg"
                >
                  {t("views.tree.customise")}
                </span>
              </button>
              <button
                type="button"
                onMouseEnter={() => setActive(list.length + 1)}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={() => pick(null, q.trim())}
                className={cn("flex h-8 w-full items-center gap-2 rounded-lg px-1.5 text-left text-[12.5px] text-fg/80", active === list.length + 1 ? "bg-white/10" : "hover:bg-white/5")}
              >
                <Icon name="tag" size={13} />
                <span className="truncate">{t("views.tree.useAsLabel", { name: q.trim() })}</span>
              </button>
            </>
          )}
          {!total && <div className="py-4 text-center text-xs text-muted">{t("views.tree.noTypesYet")}</div>}
        </div>
      </div>
      {et.translating && edge.label && (
        <div className="border-t border-line px-2 py-2">
          <Label>{t("views.tree.labelIn", { language: et.name(et.lang) })}</Label>
          <Input
            value={et.value(edge, "label")}
            placeholder={et.placeholder(edge, "label")}
            lang={et.lang}
            onChange={(e) => ctx.updateEdge(edge.id, et.patch(edge, "label", e.target.value))}
            className="h-8"
          />
          <SourceHint text={edge.label} />
        </div>
      )}
      {temporal.active && (
        <div className="border-t border-line">
          {edge.temporal && edge.temporal.length > 0 && (
            <div className="p-2.5 space-y-2 bg-white/[0.02] border-b border-line/60">
              <div className="flex items-center justify-between text-[11px]">
                <span className="flex items-center gap-1.5 font-medium text-fg/90">
                  <Icon name="history" size={12} className="text-accent" />
                  Riwayat Evolusi Relasi
                </span>
                <span className="text-[10px] text-muted">{edge.temporal.length} fase</span>
              </div>
              <div className="space-y-1.5 max-h-36 overflow-y-auto scrollbar-thin pr-1">
                {edge.temporal.map((ph, idx) => {
                  const phType = ph.relationshipTypeId ? rel.byId[ph.relationshipTypeId] : undefined;
                  const sinceStr = formatTemporalRef(ph.sinceEpochId, temporal.index, t.locale);
                  const untilStr = formatTemporalRef(ph.untilEpochId, temporal.index, t.locale);
                  return (
                    <div key={ph.id || idx} className="group flex items-center justify-between gap-1.5 rounded-lg border border-line/60 bg-neutral-900/60 px-2 py-1.5 text-[11px]">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span className="h-2 w-2 rounded-full shrink-0" style={{ backgroundColor: phType?.color ?? "#a3e635" }} />
                        <span className="truncate font-medium text-fg/90">{ph.label}</span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-[10px] text-muted font-mono">
                          {sinceStr}{untilStr ? ` → ${untilStr}` : " → …"}
                        </span>
                        <button
                          type="button"
                          aria-label="Remove phase"
                          onClick={() => {
                            const next = (edge.temporal || []).filter((_, i) => i !== idx);
                            ctx.updateEdge(edge.id, { temporal: next.length ? next : null });
                          }}
                          className="text-muted hover:text-red-400 opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          <Icon name="trash" size={11} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex items-center gap-1.5 px-2 py-2">
            <Icon name="history" size={13} className="shrink-0 text-muted" />
            <TemporalRefSelect
              aria-label={t("views.tree.epochSince")}
              value={edge.sinceEpochId}
              epochs={temporal.epochs}
              emptyLabel={t("views.tree.fromTheBeginning")}
              onChange={(id) => ctx.setEdgeEpochs(edge.id, { sinceEpochId: id })}
              granularity={ws.world.preferences?.temporal?.granularity ?? "day"}
              worldId={ws.world.id}
              className="min-w-0 flex-1"
            />
            <Icon name="arrow-right" size={11} className="shrink-0 text-muted" />
            <TemporalRefSelect
              aria-label={t("views.tree.epochUntil")}
              value={edge.untilEpochId}
              epochs={temporal.epochs}
              emptyLabel={t("views.tree.neverEnds")}
              onChange={(id) => ctx.setEdgeEpochs(edge.id, { untilEpochId: id })}
              granularity={ws.world.preferences?.temporal?.granularity ?? "day"}
              worldId={ws.world.id}
              className="min-w-0 flex-1"
            />
          </div>
        </div>
      )}
      <div className="flex items-center gap-2 border-t border-line px-2 py-2">
        <StylePicker value={edge.lineStyle ?? "solid"} onChange={(s) => ctx.updateEdge(edge.id, { lineStyle: s })} />
        <div className="flex-1" />
        {edge.label && (
          <Button size="xs" onClick={() => pick(null, "")}>
            {t("common.clear")}
          </Button>
        )}
        {!ql && rel.canEdit && (
          <Button size="xs" onClick={() => setDraft(newDraft(""))}>
            <Icon name="plus" size={12} /> {t("views.tree.newType")}
          </Button>
        )}
        <Button size="xs" variant="outline" onClick={onDone}>
          {t("views.tree.skip")}
        </Button>
      </div>
    </div>
  );
}
