// Types → "Add from a starter kit": pick a kit, tick the types you want, optionally its relationships and vocabulary.
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Checkbox } from "~/components/ui/Checkbox";
import { Icon } from "~/components/ui/Icon";
import { Dialog, DialogContent } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { KITS } from "~/lib/kits";
import { useWorkspace } from "~/workspace/context";
import { canAdminRole } from "./shared";

export function KitImportDialog({
  open,
  onOpenChange,
  existingNames,
  onDone,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  /** Lower-cased names of the world's top-level types. */
  existingNames: Set<string>;
  onDone: () => void | Promise<void>;
}) {
  const ws = useWorkspace();
  const tr = useT();
  const [kitId, setKitId] = useState(() => KITS.find((k) => k.id !== ws.world.preferences.kit && k.id !== "blank")?.id ?? KITS[0].id);
  const kit = KITS.find((k) => k.id === kitId) ?? KITS[0];
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [withRels, setWithRels] = useState(true);
  const [withTerms, setWithTerms] = useState(false);
  const [busy, setBusy] = useState(false);
  const taken = (name: string) => existingNames.has(name.toLowerCase());

  useEffect(() => {
    setPicked(new Set(kit.types.filter((t) => !taken(t.name)).map((t) => t.key)));
    setWithTerms(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kitId, open]);

  async function submit() {
    setBusy(true);
    try {
      const r = await ws.api<{ types: number; relationships: number }>("types", {
        body: { intent: "import-kit", kit: kit.id, keys: [...picked], relationships: withRels, terms: withTerms },
      });
      const types = tr("worldSettings.kit.typeCount", { count: r.types });
      toast.success(
        r.relationships
          ? tr("worldSettings.kit.addedBoth", { types, rels: tr("worldSettings.kit.relCount", { count: r.relationships }), kit: kit.name })
          : tr("worldSettings.kit.added", { items: types, kit: kit.name }),
      );
      onOpenChange(false);
      await onDone();
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        title={tr("worldSettings.kit.title")}
        description={tr("worldSettings.kit.description")}
        className="w-[min(94vw,780px)]"
      >
        <div className="grid gap-4 sm:grid-cols-[190px_1fr]">
          <div className="flex flex-col gap-0.5">
            {KITS.map((k) => (
              <button
                key={k.id}
                onClick={() => setKitId(k.id)}
                className={cn("flex h-8 items-center gap-2 rounded-lg px-2 text-left text-[13px]", k.id === kitId ? "bg-white/10 text-fg" : "text-fg/75 hover:bg-white/5")}
              >
                <Icon name={k.icon} size={14} style={{ color: k.color }} />
                <span className="flex-1 truncate">{k.name}</span>
              </button>
            ))}
          </div>
          <div className="min-w-0">
            <p className="mb-2 text-xs text-muted">{kit.tagline}</p>
            <div className="max-h-[46vh] divide-y divide-line overflow-y-auto rounded-xl border border-line scrollbar-thin">
              {kit.types.map((t) => {
                const dup = taken(t.name);
                return (
                  <label key={t.key} className={cn("flex cursor-pointer items-start gap-3 p-2.5", dup && "cursor-default opacity-50")}>
                    <Checkbox
                      className="mt-0.5"
                      checked={picked.has(t.key)}
                      disabled={dup}
                      onChange={(on) =>
                        setPicked((s) => {
                          const n = new Set(s);
                          if (on) n.add(t.key);
                          else n.delete(t.key);
                          return n;
                        })
                      }
                    />
                    <Icon name={t.icon} size={15} className="mt-0.5 shrink-0" style={{ color: t.color }} />
                    <div className="min-w-0">
                      <div className="text-sm">
                        {t.name} <span className="text-xs text-muted">· {t.pluralName}</span>
                        {dup && <span className="text-xs text-muted"> {tr("worldSettings.kit.alreadyIn")}</span>}
                      </div>
                      <div className="truncate text-xs text-muted">
                        {t.properties.length ? t.properties.map((p) => p.name).join(" · ") : tr("worldSettings.kit.noProperties")}
                        {t.subtypes.length > 0 && ` · ${tr("worldSettings.kit.subtypes", { list: t.subtypes.join(", ") })}`}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>
            {kit.relationships.length > 0 && (
              <label className="mt-3 flex items-start gap-2 text-sm">
                <Checkbox className="mt-0.5" checked={withRels} onChange={setWithRels} />
                <span>
                  {tr("worldSettings.kit.withRels")}
                  <span className="block text-xs text-muted">
                    {kit.relationships
                      .slice(0, 6)
                      .map((r) => r.name)
                      .join(", ")}
                    {kit.relationships.length > 6 ? "…" : ""}
                  </span>
                </span>
              </label>
            )}
            {kit.terms && canAdminRole(ws.role) && (
              <label className="mt-2 flex items-start gap-2 text-sm">
                <Checkbox className="mt-0.5" checked={withTerms} onChange={setWithTerms} />
                <span>
                  {tr("worldSettings.kit.withTerms")}
                  <span className="block text-xs text-muted">
                    {Object.entries(kit.terms)
                      .map(([, v]) => `“${v!.one}”`)
                      .join(", ")}
                  </span>
                </span>
              </label>
            )}
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {tr("common.cancel")}
          </Button>
          <Button variant="primary" disabled={busy || (!picked.size && !withRels && !withTerms)} onClick={submit}>
            {picked.size ? tr("worldSettings.kit.addTypes", { count: picked.size }) : tr("common.add")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
