// Variant tabs (alternate versions of a relation tree). The active variant is per-user local state.
import { useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { VariantItem } from "./model";

export function VariantTabs({
  variants,
  active,
  readOnly,
  compact,
  onSelect,
  onAdd,
  onRename,
  onDuplicate,
  onDelete,
  children,
}: {
  variants: VariantItem[];
  active: string;
  readOnly: boolean;
  compact?: boolean;
  onSelect: (id: string) => void;
  onAdd: () => void;
  onRename: (id: string, name: string) => void;
  onDuplicate: (id: string) => void;
  onDelete: (id: string) => void;
  /** Extra controls after the tabs (the period filter). */
  children?: React.ReactNode;
}) {
  const t = useT();
  const [renaming, setRenaming] = useState<string | null>(null);
  if (compact && variants.length < 2 && !children) return null;
  return (
    <div
      data-board-ui
      className="panel absolute top-2 left-2 z-20 flex max-w-[calc(100%-1rem)] items-center gap-0.5 overflow-x-auto rounded-xl p-1 shadow-lg scrollbar-thin"
    >
      <Tooltip content={t("views.tree.variantsTooltip")}>
        <span className="mx-1 shrink-0 text-muted">
          <Icon name="layers" size={13} />
        </span>
      </Tooltip>
      {variants.map((v) =>
        renaming === v.id ? (
          <input
            key={v.id}
            autoFocus
            defaultValue={v.name}
            onFocus={(e) => e.currentTarget.select()}
            onBlur={(e) => {
              setRenaming(null);
              const name = e.currentTarget.value.trim();
              if (name && name !== v.name) onRename(v.id, name);
            }}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setRenaming(null);
            }}
            className="h-7 w-32 shrink-0 rounded-lg bg-white/10 px-2 text-xs outline-none"
          />
        ) : (
          <div key={v.id} className={cn("flex h-7 shrink-0 items-center rounded-lg", v.id === active ? "bg-white/12 text-fg" : "text-muted hover:bg-white/5 hover:text-fg")}>
            <button
              onClick={() => onSelect(v.id)}
              onDoubleClick={() => !readOnly && setRenaming(v.id)}
              className={cn("h-full max-w-40 truncate px-2.5 text-xs font-medium", v.id === active && !readOnly && "pr-1")}
            >
              {v.name || t("common.untitled")}
            </button>
            {!readOnly && v.id === active && (
              <DropdownMenu>
                <DropdownTrigger asChild>
                  <button aria-label={t("views.tree.variantOptions")} className="mr-1 grid h-5 w-5 place-items-center rounded text-muted hover:bg-white/10 hover:text-fg">
                    <Icon name="chevron-down" size={12} />
                  </button>
                </DropdownTrigger>
                <DropdownContent align="start" onCloseAutoFocus={(e) => e.preventDefault()}>
                  <DropdownItem icon="pencil" onSelect={() => setRenaming(v.id)}>
                    {t("common.rename")}
                  </DropdownItem>
                  <DropdownItem icon="copy" onSelect={() => onDuplicate(v.id)}>
                    {t("common.duplicate")}
                  </DropdownItem>
                  <DropdownSeparator />
                  <DropdownItem icon="trash" danger disabled={variants.length < 2} onSelect={() => onDelete(v.id)}>
                    {t("views.tree.deleteVariant")}
                  </DropdownItem>
                </DropdownContent>
              </DropdownMenu>
            )}
          </div>
        ),
      )}
      {!readOnly && (
        <Tooltip content={t("views.tree.newVariant")}>
          <button aria-label={t("views.tree.newVariant")} onClick={onAdd} className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-fg">
            <Icon name="plus" size={14} />
          </button>
        </Tooltip>
      )}
      {children && (
        <>
          <span aria-hidden className="mx-0.5 h-4 w-px shrink-0 bg-line" />
          {children}
        </>
      )}
    </div>
  );
}
