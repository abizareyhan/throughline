// World settings → Archive: deleted (archived) documents — restore or delete forever.
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { useTerms } from "~/workspace/terms";
import { Checkbox, ConfirmDialog, EmptyState, SectionHeader, useApiData } from "./shared";

interface ArchivedDoc {
  id: string;
  title: string;
  kind: string;
  typeId: string | null;
  archivedAt: string;
}

export function ArchiveSection() {
  const ws = useWorkspace();
  const term = useTerms();
  const t = useT();
  const { data, setData } = useApiData<{ docs: ArchivedDoc[] }>("docs?archived=1");
  const [q, setQ] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [purging, setPurging] = useState<string[] | null>(null);

  const docs = useMemo(() => [...(data?.docs ?? [])].sort((a, b) => +new Date(b.archivedAt) - +new Date(a.archivedAt)), [data]);
  const ql = q.trim().toLowerCase();
  const shown = docs.filter((d) => !ql || d.title.toLowerCase().includes(ql));
  const selectedIds = shown.filter((d) => selected.has(d.id)).map((d) => d.id);

  const drop = (ids: string[]) => {
    setData((cur) => cur && { docs: cur.docs.filter((d) => !ids.includes(d.id)) });
    setSelected((s) => new Set([...s].filter((id) => !ids.includes(id))));
  };

  async function restore(ids: string[]) {
    for (const id of ids) await ws.api("docs", { body: { intent: "restore", id } });
    drop(ids);
    ws.revalidate();
    toast.success(ids.length === 1 ? t("worldSettings.archive.restoredOne") : t("worldSettings.archive.restoredMany", { count: ids.length }));
  }

  async function purge(ids: string[]) {
    await ws.api("docs", { method: "DELETE", body: { ids } });
    drop(ids);
    toast.success(ids.length === 1 ? t("worldSettings.archive.purgedOne") : t("worldSettings.archive.purgedMany", { count: ids.length }));
  }

  const label = (d: ArchivedDoc) => (d.kind === "card" ? (d.typeId && ws.typeById.get(d.typeId)?.name) || term.kindLabel("card") : term.kindLabel(d.kind));

  return (
    <div>
      <SectionHeader
        title={t("worldSettings.archive.title")}
        description={data ? t("common.items", { count: docs.length }) : t("common.loading")}
        actions={
          docs.length > 0 && (
            <div className="relative w-44">
              <Icon name="search" size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("worldSettings.archive.searchPlaceholder")} className="h-8 pl-8 text-xs" aria-label={t("worldSettings.archive.search")} />
            </div>
          )
        }
      />

      {data && !docs.length ? (
        <EmptyState icon="archive" title={t("worldSettings.archive.emptyTitle")}>
          {t("worldSettings.archive.emptyBody")}
        </EmptyState>
      ) : (
        <>
          {ws.canEdit && shown.length > 0 && (
            <div className="mb-2 flex h-7 items-center gap-2 text-xs">
              <label className="flex items-center gap-2 text-muted">
                <Checkbox
                  checked={shown.length > 0 && selectedIds.length === shown.length}
                  onChange={(on) => setSelected(on ? new Set(shown.map((d) => d.id)) : new Set())}
                  aria-label={t("worldSettings.archive.selectAll")}
                />
                {selectedIds.length ? t("worldSettings.archive.selected", { count: selectedIds.length }) : t("worldSettings.archive.selectAll")}
              </label>
              {selectedIds.length > 0 && (
                <>
                  <div className="flex-1" />
                  <Button size="xs" variant="outline" onClick={() => restore(selectedIds)}>
                    <Icon name="rotate-ccw" size={12} /> {t("worldSettings.archive.restore")}
                  </Button>
                  <Button size="xs" variant="danger" onClick={() => setPurging(selectedIds)}>
                    <Icon name="trash-2" size={12} /> {t("worldSettings.shared.deleteForever")}
                  </Button>
                </>
              )}
            </div>
          )}
          <div className="divide-y divide-line rounded-xl border border-line">
            {shown.map((d) => (
              <div key={d.id} className={cn("group flex items-center gap-3 px-3 py-2", selected.has(d.id) && "bg-white/[0.04]")}>
                {ws.canEdit && (
                  <Checkbox
                    checked={selected.has(d.id)}
                    onChange={(on) =>
                      setSelected((s) => {
                        const n = new Set(s);
                        if (on) n.add(d.id);
                        else n.delete(d.id);
                        return n;
                      })
                    }
                    aria-label={t("worldSettings.archive.selectItem", { title: d.title || t("common.untitled") })}
                  />
                )}
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-white/5" style={{ color: ws.docColor(d) }}>
                  <Icon name={ws.docIcon({ ...d, icon: null })} size={14} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm">{d.title || t("common.untitled")}</div>
                  <div className="text-[11px] text-muted">
                    {t("worldSettings.archive.deletedAgo", { label: label(d), time: t.relative(d.archivedAt) })}
                  </div>
                </div>
                {ws.canEdit && (
                  <div className="flex gap-1 opacity-70 transition group-hover:opacity-100">
                    <Button size="xs" variant="ghost" onClick={() => restore([d.id])}>
                      <Icon name="rotate-ccw" size={12} /> {t("worldSettings.archive.restore")}
                    </Button>
                    <Button size="xs" variant="ghost" className="text-rose-300" onClick={() => setPurging([d.id])}>
                      {t("worldSettings.shared.deleteForever")}
                    </Button>
                  </div>
                )}
              </div>
            ))}
            {data && docs.length > 0 && !shown.length && <div className="p-4 text-center text-xs text-muted">{t("worldSettings.archive.noMatch", { query: q })}</div>}
          </div>
        </>
      )}

      <ConfirmDialog
        open={!!purging}
        onOpenChange={(o) => !o && setPurging(null)}
        title={
          purging?.length === 1
            ? t("worldSettings.archive.purgeOneTitle", { title: docs.find((d) => d.id === purging[0])?.title || t("worldSettings.archive.document") })
            : t("worldSettings.archive.purgeManyTitle", { count: purging?.length ?? 0 })
        }
        description={t("worldSettings.archive.purgeBody")}
        confirmLabel={t("worldSettings.shared.deleteForever")}
        danger
        onConfirm={() => purging && purge(purging)}
      />
    </div>
  );
}
