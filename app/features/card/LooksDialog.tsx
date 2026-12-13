// Manage a card's looks: add several at once, drag to reorder, name each one, pick the
// primary (the cover everywhere else), and — in temporal worlds — which look shows by period.
import { useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Dialog, DialogContent } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { useT } from "~/i18n/react";
import type { CardAppearance, CoverShape, TemporalValue } from "~/lib/types";
import { LookPeriods } from "./LookPeriods";

const TILE_ASPECT: Record<CoverShape, string> = { portrait: "aspect-[3/4]", square: "aspect-square", wide: "aspect-[4/3]", landscape: "aspect-video" };

export function LooksDialog({
  open,
  onOpenChange,
  looks,
  rules,
  shape,
  title,
  lookName,
  onLooks,
  onRules,
  onAdd,
  onRemove,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  looks: CardAppearance[];
  rules: TemporalValue[];
  shape: CoverShape;
  title: string;
  lookName: (look: CardAppearance, index?: number) => string;
  onLooks: (looks: CardAppearance[]) => void;
  onRules: (rules: TemporalValue[]) => void;
  onAdd: (urls: string[]) => void;
  onRemove: (id: string) => void;
}) {
  const t = useT();
  const [dragId, setDragId] = useState<string | null>(null);
  const [overId, setOverId] = useState<string | null>(null);

  const patch = (id: string, p: Partial<CardAppearance>) => onLooks(looks.map((a) => (a.id === id ? { ...a, ...p } : a)));
  const setPrimary = (id: string) => onLooks(looks.map((a) => ({ ...a, isDefault: a.id === id })));
  const move = (id: string, beforeId: string) => {
    if (id === beforeId) return;
    const moving = looks.find((a) => a.id === id);
    const rest = looks.filter((a) => a.id !== id);
    const at = rest.findIndex((a) => a.id === beforeId);
    if (!moving || at < 0) return;
    onLooks([...rest.slice(0, at), moving, ...rest.slice(at)]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("card.looks.title")} description={t("card.looks.desc")} className="w-[min(95vw,720px)]"
        onOpenAutoFocus={(e) => e.preventDefault()}
        onEscapeKeyDown={(e) => {
          // Esc leaves a name field first instead of closing the whole dialog.
          const el = document.activeElement as HTMLElement | null;
          if (!el?.matches("[data-look-name]")) return;
          e.preventDefault();
          el.blur();
        }}
      >
        <div className="max-h-[70vh] space-y-5 overflow-y-auto pt-1 pr-1 scrollbar-thin">
          <div className="grid grid-cols-2 items-stretch gap-3 sm:grid-cols-3 md:grid-cols-4">
            {looks.map((look, i) => (
              <div
                key={look.id}
                draggable
                onDragStart={(e) => {
                  setDragId(look.id);
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("application/x-tl-look", look.id);
                }}
                onDragEnd={() => {
                  setDragId(null);
                  setOverId(null);
                }}
                onDragOver={(e) => {
                  if (!dragId || dragId === look.id) return;
                  e.preventDefault();
                  setOverId(look.id);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (dragId) move(dragId, look.id);
                  setDragId(null);
                  setOverId(null);
                }}
                className={cn(
                  "group/look relative flex cursor-grab flex-col gap-1 rounded-xl border p-1.5 transition active:cursor-grabbing",
                  look.isDefault ? "border-accent/60 bg-accent/[0.05] ring-1 ring-accent/20" : "border-line bg-white/[0.02] hover:border-white/20",
                  dragId === look.id && "opacity-40",
                  overId === look.id && "ring-2 ring-accent",
                )}
              >
                <div className={cn("relative w-full overflow-hidden rounded-lg border border-white/10 bg-black/40", TILE_ASPECT[shape])}>
                  <img src={look.url} alt={lookName(look, i)} draggable={false} className="h-full w-full object-cover" style={{ objectPosition: `${look.focus?.x ?? 50}% ${look.focus?.y ?? 35}%` }} />
                  {look.isDefault && (
                    <span className="absolute top-1.5 left-1.5 flex items-center gap-1 rounded-md bg-black/70 px-1.5 py-0.5 text-[10px] font-medium text-amber-300">
                      <Icon name="star" size={10} /> {t("card.looks.primary")}
                    </span>
                  )}
                  <div className="absolute inset-x-0 bottom-0 flex items-center justify-end gap-1 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-1.5 opacity-0 transition-opacity group-hover/look:opacity-100 focus-within:opacity-100">
                    {!look.isDefault && (
                      <button
                        type="button"
                        aria-label={t("card.looks.makePrimary")}
                        title={t("card.looks.makePrimary")}
                        onClick={() => setPrimary(look.id)}
                        className="grid h-6 w-6 place-items-center rounded-md bg-black/60 text-white/80 backdrop-blur-sm transition hover:bg-black/90 hover:text-amber-300"
                      >
                        <Icon name="star" size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      aria-label={t("card.looks.remove")}
                      title={t("card.looks.remove")}
                      onClick={() => onRemove(look.id)}
                      className="grid h-6 w-6 place-items-center rounded-md bg-black/60 text-white/80 backdrop-blur-sm transition hover:bg-rose-500/80 hover:text-white"
                    >
                      <Icon name="trash-2" size={12} />
                    </button>
                  </div>
                </div>
                {/* The name reads as a caption; hover or focus shows it's editable. */}
                <label className="group/name flex h-7 min-w-0 cursor-text items-center gap-1 rounded-md px-1.5 transition hover:bg-white/5 focus-within:bg-white/[0.06] focus-within:ring-1 focus-within:ring-accent/50">
                  <input
                    value={look.label}
                    placeholder={t("card.looks.namePlaceholder")}
                    aria-label={t("card.looks.name")}
                    draggable={false}
                    onDragStart={(e) => e.preventDefault()}
                    onChange={(e) => patch(look.id, { label: e.target.value })}
                    data-look-name
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    className="min-w-0 flex-1 truncate bg-transparent text-[13px] font-medium text-fg outline-none placeholder:font-normal placeholder:text-muted/60"
                  />
                  <Icon name="pencil" size={11} className="shrink-0 text-muted opacity-0 transition group-hover/name:opacity-100 group-focus-within/name:opacity-0" />
                </label>
              </div>
            ))}

            <MediaPicker
              accept="image"
              seed={title}
              onSelectMany={(list) => onAdd(list.map((m) => m.url))}
              trigger={
                <button
                  type="button"
                  className="flex h-full min-h-[120px] w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line p-4 text-xs font-medium text-muted transition hover:border-accent hover:bg-white/[0.04] hover:text-fg"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full border border-white/10 bg-white/5">
                    <Icon name="plus" size={16} />
                  </span>
                  {t("card.looks.add")}
                </button>
              }
            />
          </div>

          {looks.length > 1 && <p className="text-[11px] text-muted">{t("card.looks.reorderHint")}</p>}

          {looks.length > 0 && (
            <div className="border-t border-line/60 pt-4">
              <LookPeriods looks={looks} rules={rules} lookName={(a) => lookName(a, looks.indexOf(a))} onChange={onRules} />
            </div>
          )}
        </div>
        <div className="mt-4 flex items-center justify-between border-t border-line/60 pt-4">
          <span className="text-xs text-muted">{t("card.looks.count", { count: looks.length })}</span>
          <Button variant="primary" size="sm" onClick={() => onOpenChange(false)}>
            {t("common.done")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
