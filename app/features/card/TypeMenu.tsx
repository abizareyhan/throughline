import { useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import type { PropertyEntry } from "~/lib/types";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";

interface TypeRow {
  id: string;
  name: string;
  icon: string;
  color: string;
}

/** The type chip above a card's title: change type, freeze from type, clear type. */
export function TypeMenu({
  typeId,
  readOnly,
  onChange,
  onFreeze,
}: {
  typeId: string | null;
  readOnly?: boolean;
  onChange: (typeId: string | null) => void;
  onFreeze: () => void;
}) {
  const ws = useWorkspace();
  const t = useT();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const type = typeId ? ws.typeById.get(typeId) : null;
  const root = ws.rootType(typeId);
  const roots = ws.types.filter((x) => !x.parentId);
  const match = (name: string) => !q || name.toLowerCase().includes(q.toLowerCase());
  const pick = (id: string | null) => {
    if (id !== typeId) onChange(id);
    setOpen(false);
    setQ("");
  };

  const row = (r: TypeRow, depth: number, hasChildren: boolean) => {
    const current = r.id === typeId;
    return (
      <div key={r.id} className={cn("group/row flex h-8 items-center rounded-lg pr-1.5 transition hover:bg-white/[0.07]", current && "bg-accent/10")} style={{ paddingLeft: 2 + depth * 18 }}>
        {hasChildren ? (
          <button
            type="button"
            aria-label={t("card.type.expand")}
            aria-expanded={expanded[r.id] || !!q}
            onClick={() => setExpanded((e) => ({ ...e, [r.id]: !e[r.id] }))}
            className="grid h-6 w-6 shrink-0 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg"
          >
            <Icon name={expanded[r.id] || q ? "chevron-down" : "chevron-right"} size={12} />
          </button>
        ) : (
          <span className="w-6 shrink-0" />
        )}
        <button type="button" onClick={() => pick(r.id)} className="flex h-full min-w-0 flex-1 items-center gap-2 text-left text-[13px]">
          <Icon name={r.icon} size={14} style={{ color: r.color }} className="shrink-0" />
          <span className="truncate">{r.name}</span>
          {current && <Icon name="check" size={14} className="ml-auto shrink-0 text-accent" aria-label={t("card.type.current")} />}
        </button>
      </div>
    );
  };

  return (
    <Popover open={open} onOpenChange={(o) => !readOnly && setOpen(o)}>
      <PopoverTrigger asChild>
        <button
          type="button"
          className={cn(
            "flex h-7 items-center gap-1.5 rounded-lg border border-line px-2 text-xs font-medium text-fg/85",
            !readOnly && "transition hover:border-fg/20 hover:bg-white/5 data-[state=open]:bg-white/5",
            !type && "border-dashed text-muted",
          )}
          aria-label={t("card.type.label")}
        >
          <Icon name={type?.icon ?? "shapes"} size={13} style={{ color: type?.color ?? root?.color }} />
          {type?.name ?? t("card.type.none")}
          {!readOnly && <Icon name="chevron-down" size={12} className="-mr-0.5 opacity-50" />}
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 p-1.5">
        <label className="mb-1 flex h-8 items-center gap-2 rounded-lg bg-white/[0.06] px-2.5">
          <Icon name="search" size={13} className="text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("card.type.search")}
            className="min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </label>
        <div className="max-h-72 overflow-y-auto scrollbar-thin">
          {roots.map((r) => {
            const subs = ws.types.filter((x) => x.parentId === r.id);
            const showSubs = expanded[r.id] || !!q;
            if (!match(r.name) && !subs.some((x) => match(x.name))) return null;
            return (
              <div key={r.id}>
                {match(r.name) && row(r, 0, subs.length > 0)}
                {showSubs && subs.filter((x) => match(x.name)).map((x) => row(x, 1, false))}
              </div>
            );
          })}
        </div>
        {type && (
          <div className="mt-1 border-t border-line pt-1">
            <Tooltip content={t("card.type.freezeHint")} side="right">
              <button
                type="button"
                onClick={() => {
                  onFreeze();
                  setOpen(false);
                }}
                className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-[13px] text-fg/85 hover:bg-white/[0.07]"
              >
                <Icon name="snowflake" size={14} className="text-muted" /> {t("card.type.freeze")}
              </button>
            </Tooltip>
            <button type="button" onClick={() => pick(null)} className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-[13px] text-fg/85 hover:bg-white/[0.07]">
              <Icon name="circle-off" size={14} className="text-muted" /> {t("card.type.clear")}
            </button>
          </div>
        )}
      </PopoverContent>
    </Popover>
  );
}

/** Merge a type chain's property definitions into a card's properties (keeps values and ad-hoc props). */
export function mergeTypeProps(existing: PropertyEntry[], defs: Array<Omit<PropertyEntry, "value" | "fromType">>): PropertyEntry[] {
  const byId = new Map(existing.map((p) => [p.id, p]));
  const fromDefs = defs.map((d) => {
    const prev = byId.get(d.id);
    const keep = !!prev && prev.kind === d.kind;
    return {
      ...d,
      value: keep ? prev.value : d.kind === "cards" || d.kind === "tags" ? [] : null,
      // values over time (temporal worlds) survive a type re-sync like the value does
      ...(keep && prev.temporal?.length ? { temporal: prev.temporal } : {}),
      // …and so do values per context (app/lib/contexts.ts)
      ...(keep && prev.contexts?.length ? { contexts: prev.contexts } : {}),
      fromType: true,
    };
  });
  const defIds = new Set(defs.map((d) => d.id));
  return [...fromDefs, ...existing.filter((p) => !defIds.has(p.id)).map((p) => ({ ...p, fromType: false }))];
}
