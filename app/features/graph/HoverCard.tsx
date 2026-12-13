// The world graph's hover card: an opaque panel beside the pointer with the card's cover, type, title and the
// properties its type picked for it (World settings → Types → Properties, the speech-bubble toggle).
//
// Which properties: the nearest type in the card's type chain that ticked some (`settings.graphTooltip`), in the
// card's own property order; with none ticked anywhere, the first few filled-in properties. Which value: at the
// time slider's date when one is set; otherwise, in temporal worlds, the latest or baseline value (the type's
// "temporal display" setting, as on the card itself). Values that differ per context (Public, Private… —
// app/lib/contexts.ts) follow as muted sub-rows, resolved the same way.
import { useLayoutEffect, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useTemporal } from "~/features/epochs/useTemporal";
import { useT } from "~/i18n/react";
import { baselineIn, hasContextValues, latestValueIn, valueIn } from "~/lib/contexts";
import { formatEpochDate, latestValue, posToDate, refIds, valueAt } from "~/lib/epochs";
import type { PropertyEntry, PropertyValue } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { useTerms } from "~/workspace/terms";

/** Context sub-rows per property, at most. */
const MAX_CONTEXTS = 3;
/** Shown when a type ticked nothing (and none of its parents did). */
const FALLBACK_COUNT = 4;
const MAX_ROWS = 8;
const WIDTH = 256;
const GAP = 14;

export interface HoverCardNode {
  id: string;
  title: string;
  kind: string;
  typeId: string | null;
  color: string;
  icon: string;
  /** The look for the slider's date (the graph resolves it), and its focus point. */
  coverUrl: string | null;
  coverFocus?: { x: number; y: number } | null;
  properties?: PropertyEntry[];
}

export function HoverCard({ node, at, x, y, boxW, boxH }: { node: HoverCardNode; at: number | null; x: number; y: number; boxW: number; boxH: number }) {
  const ws = useWorkspace();
  const t = useT();
  const term = useTerms();
  const temporal = useTemporal();
  const ref = useRef<HTMLDivElement>(null);
  const [h, setH] = useState(0);
  const [coverBroken, setCoverBroken] = useState<string | null>(null);
  useLayoutEffect(() => setH(ref.current?.offsetHeight ?? 0));

  const type = node.typeId ? ws.typeById.get(node.typeId) : undefined;
  let chooser = type;
  while (chooser && !chooser.settings?.graphTooltip?.length) chooser = chooser.parentId ? ws.typeById.get(chooser.parentId) : undefined;
  const picked = chooser ? new Set(chooser.settings!.graphTooltip) : null;
  const display = type?.settings?.temporalDisplay ?? "latest";

  const valueOf = (p: PropertyEntry): PropertyValue =>
    at != null ? valueAt(p, at, temporal.index) : temporal.active && display === "latest" ? latestValue(p, temporal.index) : p.value;
  const valueInCtx = (p: PropertyEntry, ctx: string): PropertyValue =>
    at != null ? valueIn(p, ctx, at, temporal.index) : temporal.active && display === "latest" ? latestValueIn(p, ctx, temporal.index) : baselineIn(p, ctx);
  const ctxById = new Map((ws.contexts ?? []).map((c) => [c.id, c]));
  const text = (p: PropertyEntry, v: PropertyValue, explicit: boolean): string | null => {
    if (v == null || v === "" || (Array.isArray(v) && !v.length)) return null;
    if (p.kind === "card" || p.kind === "cards") return refIds(v).map((id) => ws.docById.get(id)?.title).filter(Boolean).join(", ") || null;
    // a yes/no only earns a row when it was picked on purpose (or is a yes)
    if (p.kind === "boolean") return v ? t("common.yes") : explicit ? t("common.no") : null;
    if (p.kind === "number" && typeof v === "number") return v.toLocaleString(t.locale);
    if (p.kind === "url" && typeof v === "string") {
      try {
        return new URL(v).host;
      } catch {
        return v;
      }
    }
    return Array.isArray(v) ? v.join(", ") : String(v);
  };
  const props = node.properties ?? [];
  const rows = (picked ? props.filter((p) => picked.has(p.id)) : props)
    .map((p) => {
      const v = text(p, valueOf(p), !!picked);
      // contexts whose value differs from the default's shown one
      const ctx = (p.contexts ?? [])
        .filter((c) => hasContextValues(c) && ctxById.has(c.contextId))
        .map((c) => ({ c: ctxById.get(c.contextId)!, v: text(p, valueInCtx(p, c.contextId), true) }))
        .filter((r) => r.v && r.v !== v)
        .slice(0, MAX_CONTEXTS) as Array<{ c: { id: string; name: string; color: string }; v: string }>;
      return { p, v, ctx };
    })
    .filter((r) => !!r.v || r.ctx.length > 0)
    .slice(0, picked ? MAX_ROWS : FALLBACK_COUNT);

  const kindLabel = node.kind === "card" ? (type?.name ?? t("views.graph.untyped")) : term.kindLabel(node.kind);
  const cover = node.coverUrl && node.coverUrl !== coverBroken ? node.coverUrl : null;

  // beside the pointer, flipped to stay inside the graph
  const left = x + GAP + WIDTH > boxW - 8 ? Math.max(8, x - GAP - WIDTH) : x + GAP;
  const top = y + GAP + h > boxH - 8 ? Math.max(8, y - GAP - h) : y + GAP;

  return (
    <div
      ref={ref}
      role="tooltip"
      className="panel-raised pointer-events-none absolute z-30 overflow-hidden rounded-[var(--radius-panel)] text-xs animate-fade-in"
      style={{ left, top, width: WIDTH, visibility: h ? "visible" : "hidden" }}
    >
      {cover && (
        <div className="h-28 w-full bg-fg/5">
          <img
            src={cover}
            alt=""
            className="h-full w-full object-cover"
            style={node.coverFocus ? { objectPosition: `${node.coverFocus.x}% ${node.coverFocus.y}%` } : undefined}
            onError={() => setCoverBroken(cover)}
          />
        </div>
      )}
      <div className="space-y-2 p-3">
        <div>
          <div className="mb-0.5 flex items-center gap-1.5 text-[10.5px] font-medium tracking-wide text-muted uppercase">
            <span className="grid h-4 w-4 shrink-0 place-items-center rounded" style={{ background: node.color, color: "#fff" }}>
              <Icon name={node.icon} size={10} />
            </span>
            <span className="truncate">{kindLabel}</span>
          </div>
          <div className="text-[13px] leading-snug font-medium text-fg">{node.title}</div>
        </div>
        {rows.length > 0 && (
          <dl className="grid grid-cols-[minmax(0,auto)_minmax(0,1fr)] gap-x-3 gap-y-1 border-t border-line pt-2">
            {rows.map(({ p, v, ctx }) => (
              <div key={p.id} className="contents">
                <dt className="max-w-24 truncate text-muted">{p.name}</dt>
                <dd className={cn("line-clamp-2 break-words text-fg", temporal.active && p.temporal?.length && "text-accent")}>{v ?? "—"}</dd>
                {ctx.map(({ c, v: cv }) => (
                  <div key={c.id} className="contents">
                    <dt className="flex max-w-24 items-center gap-1 truncate pl-2 text-[10.5px] text-muted/80">
                      <span className="h-1.5 w-1.5 shrink-0 rounded-full" style={{ background: c.color }} />
                      <span className="truncate">{c.name}</span>
                    </dt>
                    <dd className="line-clamp-2 text-[11px] break-words text-fg/75">{cv}</dd>
                  </div>
                ))}
              </div>
            ))}
          </dl>
        )}
        {at != null && (
          <div className="border-t border-line pt-1.5 text-[10.5px] text-muted">
            {t("views.graph.tooltipAt", { date: formatEpochDate(posToDate(at, temporal.granularity), t.locale) })}
          </div>
        )}
      </div>
    </div>
  );
}
