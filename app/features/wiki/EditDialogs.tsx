// Small editors used by the in-app wiki: featured cards, text fields (title/footer), section view.
import { useEffect, useMemo, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Label, Textarea } from "~/components/ui/Input";
import { Dialog, DialogContent, DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { KIND_LABELS, safeSrc, typeLabel, type WikiModel } from "./model";

const MAX_FEATURED = 8;

export function FeaturedDialog({ open, onOpenChange, model, value, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; model: WikiModel; value: string[]; onSave: (ids: string[]) => void }) {
  const [sel, setSel] = useState<string[]>(value);
  const [q, setQ] = useState("");
  const t = useT();
  useEffect(() => {
    if (open) {
      setSel(value.filter((id) => model.docs.some((d) => d.id === id)));
      setQ("");
    }
  }, [open, value, model.docs]);
  const byId = useMemo(() => new Map(model.docs.map((d) => [d.id, d])), [model.docs]);
  const list = model.docs.filter((d) => !q || d.title.toLowerCase().includes(q.toLowerCase()));
  const toggle = (id: string) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : s.length >= MAX_FEATURED ? s : [...s, id]));
  const move = (i: number, dir: -1 | 1) =>
    setSel((s) => {
      const j = i + dir;
      if (j < 0 || j >= s.length) return s;
      const n = [...s];
      [n[i], n[j]] = [n[j], n[i]];
      return n;
    });
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("wikiAdmin.featured.title")} description={t("wikiAdmin.featured.description", { max: MAX_FEATURED })} className="w-[min(92vw,640px)]">
        <div className="grid gap-4 sm:grid-cols-[1fr_14rem]">
          <div>
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("wikiAdmin.featured.search")} className="mb-2 h-8" autoFocus />
            <div className="scrollbar-thin grid max-h-80 grid-cols-3 gap-2 overflow-y-auto pr-1">
              {list.map((d) => {
                const on = sel.includes(d.id);
                const src = safeSrc(d.coverUrl);
                return (
                  <button key={d.id} onClick={() => toggle(d.id)} aria-pressed={on} className={cn("relative aspect-[3/4] overflow-hidden rounded-lg border text-left", on ? "border-accent ring-2 ring-accent" : "border-line hover:border-white/30")}>
                    {src ? <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" /> : <span className="absolute inset-0 grid place-items-center bg-white/5"><Icon name={KIND_LABELS[d.kind]?.icon ?? "file"} size={20} className="text-muted" /></span>}
                    <span className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent p-1.5 pt-5 text-[11px] leading-tight text-white">
                      <span className="block opacity-70">{typeLabel(d, model.types)}</span>
                      {d.title}
                    </span>
                    {on && <span className="absolute top-1 right-1 grid h-5 w-5 place-items-center rounded-full bg-accent text-[10px] font-bold text-neutral-900">{sel.indexOf(d.id) + 1}</span>}
                  </button>
                );
              })}
              {!list.length && <p className="col-span-3 py-6 text-center text-xs text-muted">{t("wikiAdmin.featured.noMatch")}</p>}
            </div>
          </div>
          <div>
            <Label>{t("wikiAdmin.featured.selected", { n: sel.length, max: MAX_FEATURED })}</Label>
            <div className="space-y-1">
              {sel.map((id, i) => (
                <div key={id} className="flex items-center gap-1 rounded-lg bg-white/5 px-2 py-1 text-xs">
                  <span className="min-w-0 flex-1 truncate">{byId.get(id)?.title}</span>
                  <button onClick={() => move(i, -1)} className="text-muted hover:text-fg" aria-label={t("common.moveUp")}>
                    <Icon name="chevron-up" size={13} />
                  </button>
                  <button onClick={() => move(i, 1)} className="text-muted hover:text-fg" aria-label={t("common.moveDown")}>
                    <Icon name="chevron-down" size={13} />
                  </button>
                  <button onClick={() => toggle(id)} className="text-muted hover:text-fg" aria-label={t("common.remove")}>
                    <Icon name="x" size={13} />
                  </button>
                </div>
              ))}
              {!sel.length && <p className="text-xs text-muted">{t("wikiAdmin.featured.empty")}</p>}
            </div>
          </div>
        </div>
        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" onClick={() => onOpenChange(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              onSave(sel);
              onOpenChange(false);
            }}
          >
            {t("common.save")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

export interface TextField {
  key: string;
  label: string;
  value: string;
  placeholder?: string;
  multiline?: boolean;
  maxLength?: number;
}

export function TextDialog({ open, onOpenChange, title, description, fields, onSave }: { open: boolean; onOpenChange: (o: boolean) => void; title: string; description?: string; fields: TextField[]; onSave: (v: Record<string, string>) => void }) {
  const [vals, setVals] = useState<Record<string, string>>({});
  const t = useT();
  useEffect(() => {
    if (open) setVals(Object.fromEntries(fields.map((f) => [f.key, f.value])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={title} description={description}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            onSave(vals);
            onOpenChange(false);
          }}
          className="space-y-3"
        >
          {fields.map((f, i) => (
            <div key={f.key}>
              <Label htmlFor={`wk-${f.key}`}>{f.label}</Label>
              {f.multiline ? (
                <Textarea id={`wk-${f.key}`} value={vals[f.key] ?? ""} maxLength={f.maxLength ?? 500} placeholder={f.placeholder} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} autoFocus={i === 0} />
              ) : (
                <Input id={`wk-${f.key}`} value={vals[f.key] ?? ""} maxLength={f.maxLength ?? 120} placeholder={f.placeholder} onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))} autoFocus={i === 0} />
              )}
            </div>
          ))}
          <div className="flex justify-end gap-2 pt-1">
            <Button size="sm" onClick={() => onOpenChange(false)}>
              {t("common.cancel")}
            </Button>
            <Button size="sm" variant="primary" type="submit">
              {t("common.save")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function SectionViewMenu({ value, onChange }: { value: "grid" | "list" | "gallery"; onChange: (v: "grid" | "list" | "gallery") => void }) {
  const t = useT();
  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <button className="wk-btn !py-0.5 text-xs">
          <Icon name="settings-2" size={12} /> {t("wikiAdmin.sectionView.edit")}
        </button>
      </DropdownTrigger>
      <DropdownContent align="end">
        {(
          [
            ["grid", t("wikiAdmin.sectionView.grid"), "layout-grid"],
            ["list", t("wikiAdmin.sectionView.list"), "list"],
            ["gallery", t("wikiAdmin.sectionView.gallery"), "gallery-horizontal"],
          ] as const
        ).map(([id, label, icon]) => (
          <DropdownItem key={id} icon={icon} onSelect={() => onChange(id)} shortcut={value === id ? "✓" : undefined}>
            {label}
          </DropdownItem>
        ))}
      </DropdownContent>
    </DropdownMenu>
  );
}

/** A small pill button styled for use on top of the themed wiki surface. */
export function EditPill({ icon, children, onClick, className }: { icon: string; children: React.ReactNode; onClick?: () => void; className?: string }) {
  return (
    <button type="button" onClick={onClick} className={cn("inline-flex items-center gap-1.5 rounded-full bg-neutral-950/75 px-3 py-1.5 text-xs font-medium text-white shadow-lg ring-1 ring-white/15 backdrop-blur hover:bg-neutral-900", className)}>
      <Icon name={icon} size={12} />
      {children}
    </button>
  );
}
