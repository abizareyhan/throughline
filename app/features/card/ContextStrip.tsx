// Property contexts on a card (app/lib/contexts.ts): "Default · Public · Private · +" chips above the properties.
// The selected chip is local "viewing as" state — property rows show and edit that context's values.
import { useMemo, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { PropContext } from "~/lib/contexts";
import { useWorkspace } from "~/workspace/context";

/** World contexts plus ones created here that the workspace hasn't reloaded yet. */
export function useContextLookup(extra: PropContext[] = []) {
  const ws = useWorkspace();
  return useMemo(() => new Map([...extra, ...(ws.contexts ?? [])].map((c) => [c.id, c])), [ws.contexts, extra]);
}

/** Popover listing the world's contexts not on this card yet, with type-to-create. */
export function AddContext({ exclude, onAdd, compact }: { exclude: string[]; onAdd: (c: PropContext) => void; compact?: boolean }) {
  const ws = useWorkspace();
  const t = useT();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const query = q.trim().replace(/\s+/g, " ");
  const options = (ws.contexts ?? []).filter((c) => !exclude.includes(c.id) && c.name.toLowerCase().includes(query.toLowerCase()));
  const exact = (ws.contexts ?? []).find((c) => c.name.toLowerCase() === query.toLowerCase());
  const pick = (c: PropContext) => {
    onAdd(c);
    setQ("");
    setOpen(false);
  };
  const create = async () => {
    if (!query || busy) return;
    if (exact) return exclude.includes(exact.id) ? setOpen(false) : pick(exact);
    setBusy(true);
    try {
      const { context } = await ws.api<{ context: PropContext }>("contexts", { method: "POST", body: { name: query } });
      pick(context);
      ws.revalidate();
    } finally {
      setBusy(false);
    }
  };
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <Tooltip content={t("card.contexts.addHint")}>
        <PopoverTrigger asChild>
          <button
            type="button"
            className={cn(
              "flex h-6 items-center gap-1 rounded-md px-1.5 text-[12px] text-muted/70 transition hover:bg-white/5 hover:text-fg data-[state=open]:bg-white/5 data-[state=open]:text-fg",
              compact && "h-7 text-[13px]",
            )}
          >
            <Icon name={compact ? "layers" : "plus"} size={compact ? 14 : 12} /> {compact ? t("card.contexts.add") : null}
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="start" className="w-64 p-2">
        <label className="mb-1.5 flex h-8 items-center gap-2 rounded-lg bg-white/[0.06] px-2">
          <Icon name="search" size={13} className="text-muted" />
          <input
            autoFocus
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") {
                e.preventDefault();
                if (options.length === 1 && !exact) pick(options[0]);
                else void create();
              }
            }}
            placeholder={t("card.contexts.searchPlaceholder")}
            className="flex-1 bg-transparent text-sm outline-none placeholder:text-muted"
          />
        </label>
        <div className="max-h-56 space-y-px overflow-y-auto">
          {options.map((c) => (
            <button key={c.id} onClick={() => pick(c)} className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] hover:bg-white/10">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c.color }} />
              <span className="truncate">{c.name}</span>
            </button>
          ))}
          {query && !exact && (
            <button onClick={() => void create()} disabled={busy} className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-[13px] text-accent hover:bg-white/10">
              <Icon name="plus" size={13} />
              <span className="truncate">{t("card.contexts.create", { name: query })}</span>
            </button>
          )}
          {!options.length && !query && <p className="px-2 py-1.5 text-[12px] leading-snug text-muted">{t("card.contexts.empty")}</p>}
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function ContextStrip({
  ids,
  active,
  counts,
  readOnly,
  known,
  onSelect,
  onAdd,
  onRemove,
  onMove,
}: {
  ids: string[];
  active: string | null;
  /** Properties with values per context id. */
  counts: Record<string, number>;
  readOnly?: boolean;
  known: Map<string, PropContext>;
  onSelect: (id: string | null) => void;
  onAdd: (c: PropContext) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, by: -1 | 1) => void;
}) {
  const t = useT();
  const chip = "flex h-6 max-w-40 items-center gap-1.5 rounded-md px-2 text-[12px] transition";
  return (
    <div role="tablist" aria-label={t("card.contexts.label")} className="mb-1.5 flex flex-wrap items-center gap-1">
      <Icon name="layers" size={13} className="mr-0.5 text-muted/70" />
      <button role="tab" aria-selected={!active} onClick={() => onSelect(null)} className={cn(chip, !active ? "bg-white/10 text-fg" : "text-muted hover:bg-white/5 hover:text-fg")}>
        {t("card.contexts.default")}
      </button>
      {ids.map((id, i) => {
        const c = known.get(id);
        const name = c?.name ?? t("card.contexts.unknown");
        const on = active === id;
        return (
          <DropdownMenu key={id}>
            <div className={cn("flex items-center rounded-md", on ? "bg-white/10" : "hover:bg-white/5")}>
              <button role="tab" aria-selected={on} onClick={() => onSelect(id)} className={cn(chip, "pr-1", on ? "text-fg" : "text-muted hover:text-fg")}>
                <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: c?.color ?? "#94a3b8" }} />
                <span className="truncate">{name}</span>
                {counts[id] > 0 && <span className="text-[10px] text-accent tabular-nums">{counts[id]}</span>}
              </button>
              {!readOnly && (
                <DropdownTrigger asChild>
                  <button aria-label={t("card.contexts.menu", { name })} className="grid h-6 w-4 place-items-center rounded-r-md text-muted/60 hover:text-fg">
                    <Icon name="chevron-down" size={11} />
                  </button>
                </DropdownTrigger>
              )}
            </div>
            <DropdownContent align="start" className="w-52">
              <DropdownItem icon="arrow-left" disabled={i === 0} onSelect={() => onMove(id, -1)}>
                {t("card.contexts.moveLeft")}
              </DropdownItem>
              <DropdownItem icon="arrow-right" disabled={i === ids.length - 1} onSelect={() => onMove(id, 1)}>
                {t("card.contexts.moveRight")}
              </DropdownItem>
              <DropdownItem
                icon="x"
                danger
                onSelect={() => {
                  if (counts[id] > 0 && !window.confirm(t("card.contexts.removeConfirm", { name, count: counts[id] }))) return;
                  onRemove(id);
                }}
              >
                {t("card.contexts.remove")}
              </DropdownItem>
            </DropdownContent>
          </DropdownMenu>
        );
      })}
      {!readOnly && <AddContext exclude={ids} onAdd={onAdd} />}
    </div>
  );
}
