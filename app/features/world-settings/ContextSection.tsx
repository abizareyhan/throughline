// World settings → Contexts: the world's property contexts (Public, Private, With family…) — rename, recolour,
// reorder, merge and delete. Cards pick their own contexts; values per context live on their properties
// (app/lib/contexts.ts).
import { useEffect, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownTrigger, Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { Swatches } from "~/features/canvas/shared/palette";
import { useT } from "~/i18n/react";
import { CONTEXT_COLORS, type PropContext } from "~/lib/contexts";
import { useWorkspace } from "~/workspace/context";
import { ConfirmDialog, EmptyState, SectionHeader, SubHeading } from "./shared";

function ContextRow({
  context,
  usage,
  others,
  canEdit,
  first,
  last,
  onPatch,
  onMove,
  onMerge,
  onDelete,
}: {
  context: PropContext;
  usage: number | null;
  others: PropContext[];
  canEdit: boolean;
  first: boolean;
  last: boolean;
  onPatch: (patch: Partial<PropContext>) => void;
  onMove: (dir: -1 | 1) => void;
  onMerge: (into: PropContext) => void;
  onDelete: () => void;
}) {
  const t = useT();
  return (
    <div className="group flex items-center gap-2 rounded-xl border border-line bg-white/[0.02] p-2.5">
      <Popover>
        <PopoverTrigger asChild disabled={!canEdit}>
          <button aria-label={t("worldSettings.contexts.color")} className="h-5 w-5 shrink-0 rounded-md ring-1 ring-white/15" style={{ background: context.color }} />
        </PopoverTrigger>
        <PopoverContent align="start" className="w-auto p-2">
          <Swatches colors={CONTEXT_COLORS} value={context.color} onChange={(c) => onPatch({ color: c })} size={16} />
        </PopoverContent>
      </Popover>
      <input
        key={context.name}
        defaultValue={context.name}
        disabled={!canEdit}
        aria-label={t("worldSettings.contexts.nameLabel")}
        onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
        onBlur={(e) => {
          const name = e.target.value.trim();
          if (name && name !== context.name) onPatch({ name });
          else e.target.value = context.name;
        }}
        className="h-7 min-w-0 flex-1 rounded-md bg-transparent px-1.5 text-sm font-medium outline-none hover:bg-white/[0.04] focus:bg-white/[0.06]"
      />
      {usage != null && <span className="shrink-0 text-[11px] text-muted tabular-nums">{t("worldSettings.contexts.usage", { count: usage })}</span>}
      {canEdit && (
        <div className="flex shrink-0 items-center opacity-60 transition group-hover:opacity-100">
          <button aria-label={t("common.moveUp")} disabled={first} onClick={() => onMove(-1)} className="grid h-6 w-6 place-items-center rounded-md hover:bg-white/10 disabled:opacity-30">
            <Icon name="arrow-up" size={12} />
          </button>
          <button aria-label={t("common.moveDown")} disabled={last} onClick={() => onMove(1)} className="grid h-6 w-6 place-items-center rounded-md hover:bg-white/10 disabled:opacity-30">
            <Icon name="arrow-down" size={12} />
          </button>
          {others.length > 0 && (
            <DropdownMenu>
              <DropdownTrigger asChild>
                <button aria-label={t("worldSettings.contexts.merge")} className="grid h-6 w-6 place-items-center rounded-md hover:bg-white/10">
                  <Icon name="merge" size={12} />
                </button>
              </DropdownTrigger>
              <DropdownContent align="end" className="w-52">
                <DropdownLabel>{t("worldSettings.contexts.mergeInto")}</DropdownLabel>
                {others.map((o) => (
                  <DropdownItem key={o.id} onSelect={() => onMerge(o)}>
                    <span className="mr-2 inline-block h-2 w-2 rounded-full" style={{ background: o.color }} />
                    {o.name}
                  </DropdownItem>
                ))}
              </DropdownContent>
            </DropdownMenu>
          )}
          <button aria-label={t("worldSettings.contexts.delete")} onClick={onDelete} className="grid h-6 w-6 place-items-center rounded-md text-rose-300/80 hover:bg-rose-500/15">
            <Icon name="trash-2" size={12} />
          </button>
        </div>
      )}
    </div>
  );
}

export function ContextSection() {
  const ws = useWorkspace();
  const t = useT();
  const canEdit = ws.canEdit;
  const [list, setList] = useState<PropContext[]>(ws.contexts ?? []);
  useEffect(() => setList(ws.contexts ?? []), [ws.contexts]);
  const [usage, setUsage] = useState<Record<string, number> | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [deleting, setDeleting] = useState<PropContext | null>(null);
  const [merging, setMerging] = useState<{ from: PropContext; into: PropContext } | null>(null);

  const loadUsage = () =>
    ws
      .api<{ usage: Record<string, number> }>("contexts?usage=1")
      .then((r) => setUsage(r.usage))
      .catch(() => setUsage(null));
  useEffect(() => {
    void loadUsage();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.contexts]);

  async function add() {
    const n = name.trim();
    if (!n) return;
    setBusy(true);
    try {
      const { context } = await ws.api<{ context: PropContext }>("contexts", { body: { name: n } });
      setList((l) => (l.some((c) => c.id === context.id) ? l : [...l, context]));
      setName("");
      ws.revalidate();
    } finally {
      setBusy(false);
    }
  }

  async function patch(id: string, p: Partial<PropContext>) {
    const prev = list;
    setList(list.map((c) => (c.id === id ? { ...c, ...p } : c)));
    try {
      await ws.api("contexts", { method: "PATCH", body: { id, ...p } });
      ws.revalidate();
    } catch {
      // ws.api already shows the error (e.g. a name clash → merge instead)
      setList(prev);
    }
  }

  async function move(i: number, dir: -1 | 1) {
    const next = [...list];
    [next[i], next[i + dir]] = [next[i + dir], next[i]];
    const prev = list;
    setList(next.map((c, j) => ({ ...c, sort: j })));
    try {
      await ws.api("contexts", { method: "PATCH", body: { order: next.map((c) => c.id) } });
      ws.revalidate();
    } catch {
      setList(prev);
    }
  }

  return (
    <div>
      <SectionHeader title={t("worldSettings.contexts.title")} description={t("worldSettings.contexts.description")} />

      <div className="mt-2 mb-2 flex items-center justify-between gap-2">
        <SubHeading className="mb-0">{t("worldSettings.contexts.title")}</SubHeading>
        {canEdit && (
          <form
            className="flex items-center gap-1"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t("worldSettings.contexts.newPlaceholder")}
              aria-label={t("worldSettings.contexts.nameLabel")}
              className="h-7 w-44 rounded-md bg-white/[0.06] px-2 text-xs outline-none placeholder:text-muted"
            />
            <Button size="xs" variant="outline" type="submit" disabled={busy || !name.trim()}>
              <Icon name="plus" size={12} /> {t("worldSettings.contexts.add")}
            </Button>
          </form>
        )}
      </div>

      {list.length === 0 ? (
        <EmptyState icon="layers" title={t("worldSettings.contexts.empty")}>
          {t("worldSettings.contexts.emptyHint")}
        </EmptyState>
      ) : (
        <div className="space-y-2">
          {list.map((c, i) => (
            <ContextRow
              key={c.id}
              context={c}
              usage={usage ? (usage[c.id] ?? 0) : null}
              others={list.filter((o) => o.id !== c.id)}
              canEdit={canEdit}
              first={i === 0}
              last={i === list.length - 1}
              onPatch={(p) => patch(c.id, p)}
              onMove={(dir) => move(i, dir)}
              onMerge={(into) => setMerging({ from: c, into })}
              onDelete={() => setDeleting(c)}
            />
          ))}
        </div>
      )}

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={t("worldSettings.contexts.deleteTitle", { name: deleting?.name ?? "" })}
        description={t("worldSettings.contexts.deleteBody")}
        confirmLabel={t("worldSettings.contexts.delete")}
        danger
        onConfirm={async () => {
          if (!deleting) return;
          await ws.api("contexts", { method: "DELETE", body: { id: deleting.id } });
          setList((l) => l.filter((x) => x.id !== deleting.id));
          ws.revalidate();
        }}
      />
      <ConfirmDialog
        open={!!merging}
        onOpenChange={(o) => !o && setMerging(null)}
        title={t("worldSettings.contexts.mergeTitle", { from: merging?.from.name ?? "", into: merging?.into.name ?? "" })}
        description={t("worldSettings.contexts.mergeBody", { from: merging?.from.name ?? "", into: merging?.into.name ?? "" })}
        confirmLabel={t("worldSettings.contexts.merge")}
        onConfirm={async () => {
          if (!merging) return;
          await ws.api("contexts", { method: "PATCH", body: { id: merging.from.id, into: merging.into.id } });
          setList((l) => l.filter((x) => x.id !== merging.from.id));
          ws.revalidate();
        }}
      />
    </div>
  );
}
