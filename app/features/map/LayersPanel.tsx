import { nanoid } from "nanoid";
import { useState } from "react";
import type { useYCollection } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { BarButton, SectionLabel } from "./controls";
import type { MapLayer } from "./types";

type LayerCollection = ReturnType<typeof useYCollection<MapLayer>>;

/** Layers popover: list · add (`Layer name…`) · rename · visibility · reorder · delete · active layer. */
export function LayersPopover({
  layers,
  counts,
  activeId,
  onActive,
  readOnly,
  overrides,
  onOverride,
  onDelete,
}: {
  layers: LayerCollection;
  counts: Record<string, number>;
  activeId: string | null;
  onActive: (id: string) => void;
  readOnly: boolean;
  overrides: Record<string, boolean>;
  onOverride: (id: string, visible: boolean) => void;
  onDelete: (id: string) => void;
}) {
  const t = useT();
  const [name, setName] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const sorted = [...layers.items].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));

  const add = () => {
    const n = name.trim();
    if (!n) return;
    const id = nanoid(10);
    layers.set({ id, name: n, visible: true, sort: (sorted.at(-1)?.sort ?? 0) + 1 });
    setName("");
    onActive(id);
  };

  const move = (id: string, dir: -1 | 1) => {
    const order = sorted.map((l) => l.id);
    const i = order.indexOf(id);
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    [order[i], order[j]] = [order[j], order[i]];
    layers.transact(() => order.forEach((lid, k) => layers.byId[lid]?.sort !== k && layers.update(lid, { sort: k })));
  };

  const visible = (l: MapLayer) => overrides[l.id] ?? l.visible !== false;

  return (
    <Popover>
      <PopoverTrigger asChild>
        <BarButton icon="layers" label={t("map.layers.title")} />
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={10} className="w-72 p-2">
        <div className="flex items-center justify-between px-1 pb-1.5">
          <SectionLabel className="p-0">{t("map.layers.title")}</SectionLabel>
          <span className="text-[11px] text-muted">{sorted.length}</span>
        </div>
        <div className="max-h-72 overflow-y-auto scrollbar-thin">
          {sorted.map((l, i) => (
            <div
              key={l.id}
              className={cn(
                "group flex h-9 items-center gap-1 rounded-lg px-1 text-sm",
                !readOnly && activeId === l.id ? "bg-accent/12 ring-1 ring-accent/30" : "hover:bg-white/5",
              )}
            >
              <Tooltip content={visible(l) ? t("map.layers.hide") : t("map.layers.show")}>
                <button
                  type="button"
                  onClick={() => (readOnly ? onOverride(l.id, !visible(l)) : layers.update(l.id, { visible: !l.visible }))}
                  className="grid h-7 w-7 place-items-center rounded-md text-fg/70 hover:bg-white/10 hover:text-fg"
                  aria-label={t("map.layers.toggle")}
                >
                  <Icon name={visible(l) ? "eye" : "eye-off"} size={14} className={cn(!visible(l) && "text-muted")} />
                </button>
              </Tooltip>
              {editing === l.id && !readOnly ? (
                <input
                  autoFocus
                  defaultValue={l.name}
                  onBlur={(e) => {
                    const v = e.currentTarget.value.trim();
                    if (v && v !== l.name) layers.update(l.id, { name: v });
                    setEditing(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") e.currentTarget.blur();
                    if (e.key === "Escape") setEditing(null);
                    e.stopPropagation();
                  }}
                  className="h-7 min-w-0 flex-1 rounded-md bg-white/10 px-2 text-sm outline-none"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => !readOnly && onActive(l.id)}
                  onDoubleClick={() => !readOnly && setEditing(l.id)}
                  className={cn("flex h-7 min-w-0 flex-1 items-center gap-1.5 truncate rounded-md px-1.5 text-left", !visible(l) && "text-muted")}
                  aria-label={readOnly ? l.name : t("map.layers.itemHint")}
                >
                  <span className="truncate">{l.name}</span>
                  <span className="shrink-0 text-[10px] text-muted tabular-nums">{counts[l.id] ?? 0}</span>
                </button>
              )}
              {!readOnly && (
                <div className="flex items-center opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
                  <button type="button" aria-label={t("common.rename")} onClick={() => setEditing(l.id)} className="grid h-6 w-6 place-items-center rounded-md text-fg/60 hover:bg-white/10 hover:text-fg">
                    <Icon name="pencil" size={12} />
                  </button>
                  <button type="button" aria-label={t("common.moveUp")} disabled={i === 0} onClick={() => move(l.id, -1)} className="grid h-6 w-6 place-items-center rounded-md text-fg/60 hover:bg-white/10 hover:text-fg disabled:opacity-30">
                    <Icon name="chevron-up" size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label={t("common.moveDown")}
                    disabled={i === sorted.length - 1}
                    onClick={() => move(l.id, 1)}
                    className="grid h-6 w-6 place-items-center rounded-md text-fg/60 hover:bg-white/10 hover:text-fg disabled:opacity-30"
                  >
                    <Icon name="chevron-down" size={13} />
                  </button>
                  <button
                    type="button"
                    aria-label={t("map.layers.delete")}
                    disabled={sorted.length <= 1}
                    onClick={() => onDelete(l.id)}
                    className="grid h-6 w-6 place-items-center rounded-md text-rose-300/80 hover:bg-rose-500/15 hover:text-rose-200 disabled:opacity-30"
                  >
                    <Icon name="trash" size={12} />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
        {!readOnly && (
          <>
            <div className="mt-1.5 flex items-center gap-1.5 border-t border-line pt-2">
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") add();
                  e.stopPropagation();
                }}
                placeholder={t("map.layers.namePlaceholder")}
                className="h-8 min-w-0 flex-1 rounded-lg border border-line bg-white/[0.04] px-2.5 text-sm outline-none placeholder:text-muted/70 focus:border-accent/60"
              />
              <button
                type="button"
                onClick={add}
                disabled={!name.trim()}
                className="grid h-8 w-8 place-items-center rounded-lg bg-white/10 text-fg hover:bg-white/15 disabled:opacity-40"
                aria-label={t("map.layers.add")}
              >
                <Icon name="plus" size={15} />
              </button>
            </div>
            <p className="px-1 pt-1.5 text-[11px] leading-snug text-muted">{t("map.layers.hint")}</p>
          </>
        )}
      </PopoverContent>
    </Popover>
  );
}
