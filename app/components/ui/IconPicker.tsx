// Searchable picker over the whole lucide set (~1,800 icons): curated groups, recents, a virtualized
// grid and keyboard navigation (type to search · ↓ into the grid · arrows/PageUp/PageDown/Home/End · Enter).
// Optional colour row (swatches + custom colour) when `onColorChange` is given.
import { useEffect, useId, useMemo, useRef, useState } from "react";
import { clamp } from "~/lib/color";
import { ColorPicker, DEFAULT_SWATCHES } from "./ColorPicker";
import { Icon } from "./Icon";
import { Popover, PopoverContent, PopoverTrigger } from "./Overlay";
import { cn } from "./cn";
import { allIcons, iconGroups, searchIcons } from "./icon-catalog";
import { useT } from "~/i18n/react";

const COLS = 8;
const CELL = 36;
const VIEW_ROWS = 6;
const RECENT_KEY = "tl-icon-recents";

export interface IconPickerProps {
  value: string | null | undefined;
  onChange: (name: string) => void;
  /** Tints the trigger and the selected icon. */
  color?: string;
  /** With `onColorChange`, shows a colour row above the search. */
  colors?: string[];
  onColorChange?: (color: string) => void;
  /** Custom trigger (rendered asChild). */
  trigger?: React.ReactElement;
  disabled?: boolean;
  /** aria-label of the default trigger. */
  label?: string;
  /** Classes for the default trigger. */
  className?: string;
  /** Icon size inside the default trigger. */
  iconSize?: number;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
  /** Keep the popover open after picking an icon (default: open only when a colour row is shown). */
  keepOpen?: boolean;
}

export function IconPicker(props: IconPickerProps) {
  const t = useT();
  const { value, color, trigger, disabled, label = t("polish.icon.choose"), className, iconSize = 16, align = "start", side = "bottom", keepOpen = !!props.onColorChange } = props;
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? (
          <button
            type="button"
            aria-label={label}
            className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg ring-1 ring-line transition hover:ring-fg/40 focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-50", className)}
            style={color ? { background: `color-mix(in srgb, ${color} 18%, transparent)`, color } : undefined}
          >
            <Icon name={value ?? undefined} size={iconSize} />
          </button>
        )}
      </PopoverTrigger>
      <PopoverContent align={align} side={side} collisionPadding={8} className="w-[322px] p-2">
        {open && <IconPanel {...props} onPicked={() => !keepOpen && setOpen(false)} />}
      </PopoverContent>
    </Popover>
  );
}

function readRecents(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(RECENT_KEY) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

/** The picker body, usable inline (e.g. inside another popover or panel). */
export function IconPanel({
  value,
  onChange,
  color,
  colors,
  onColorChange,
  onPicked,
}: Pick<IconPickerProps, "value" | "onChange" | "color" | "colors" | "onColorChange"> & { onPicked?: () => void }) {
  const t = useT();
  const id = useId();
  const groups = iconGroups();
  const [q, setQ] = useState("");
  const [recents, setRecents] = useState<string[]>([]);
  const [group, setGroup] = useState<string>("all");
  const [hover, setHover] = useState<string | null>(null);
  const [scrollTop, setScrollTop] = useState(0);
  const scroller = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => setRecents(readRecents()), []);

  const list = useMemo(() => {
    if (q.trim()) return searchIcons(q);
    if (group === "recent") return recents;
    if (group === "all") return allIcons();
    return groups.find((g) => g.id === group)?.icons ?? [];
  }, [q, group, recents, groups]);
  const [active, setActive] = useState(0);

  // New list → highlight the current icon (or the first) and bring it into view.
  useEffect(() => {
    const i = value ? list.indexOf(value) : -1;
    const idx = i >= 0 ? i : 0;
    setActive(idx);
    const el = scroller.current;
    if (el) el.scrollTop = i >= 0 ? Math.max(0, Math.floor(idx / COLS) * CELL - CELL * 2) : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [list]);

  const viewH = CELL * VIEW_ROWS;
  const rows = Math.ceil(list.length / COLS);
  const first = Math.max(0, Math.floor(scrollTop / CELL) - 2);
  const last = Math.min(rows, Math.ceil((scrollTop + viewH) / CELL) + 2);

  const ensureVisible = (i: number) => {
    const el = scroller.current;
    if (!el) return;
    const top = Math.floor(i / COLS) * CELL;
    if (top < el.scrollTop) el.scrollTop = top;
    else if (top + CELL > el.scrollTop + viewH) el.scrollTop = top + CELL - viewH;
  };
  const move = (i: number) => {
    const n = clamp(i, 0, Math.max(0, list.length - 1));
    setActive(n);
    ensureVisible(n);
  };
  const pick = (name: string) => {
    onChange(name);
    const next = [name, ...recents.filter((n) => n !== name)].slice(0, 24);
    setRecents(next);
    try {
      localStorage.setItem(RECENT_KEY, JSON.stringify(next));
    } catch {
      /* storage unavailable */
    }
    onPicked?.();
  };

  const onGridKey = (e: React.KeyboardEvent) => {
    const k = e.key;
    const map: Record<string, number> = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: COLS, ArrowUp: -COLS, PageDown: COLS * VIEW_ROWS, PageUp: -COLS * VIEW_ROWS };
    if (k in map) {
      e.preventDefault();
      if (k === "ArrowUp" && active < COLS) input.current?.focus();
      else move(active + map[k]);
    } else if (k === "Home") {
      e.preventDefault();
      move(0);
    } else if (k === "End") {
      e.preventDefault();
      move(list.length - 1);
    } else if (k === "Enter" || k === " ") {
      e.preventDefault();
      if (list[active]) pick(list[active]);
    } else if (k.length === 1 && !e.metaKey && !e.ctrlKey && !e.altKey) {
      e.preventDefault();
      setQ((s) => s + k);
      input.current?.focus();
    }
  };

  const shown = hover ?? list[active] ?? null;
  const chips: Array<{ id: string; label: string }> = [
    ...(recents.length ? [{ id: "recent", label: t("polish.icon.recent") }] : []),
    { id: "all", label: t("common.all") },
    ...groups.map((g) => ({ id: g.id, label: t.dyn(`polish.icon.group.${g.id}`, undefined, g.label) })),
  ];

  return (
    <div className="flex flex-col gap-2">
      {onColorChange && (
        <div className="flex flex-wrap items-center gap-1.5 px-0.5">
          {(colors ?? DEFAULT_SWATCHES.slice(0, 14)).map((c) => (
            <button
              key={c}
              type="button"
              aria-label={t("polish.color.swatch", { color: c })}
              onClick={() => onColorChange(c)}
              className={cn("h-5 w-5 rounded-full border border-fg/15 transition hover:scale-110", c.toLowerCase() === color?.toLowerCase() && "ring-2 ring-accent ring-offset-1 ring-offset-transparent")}
              style={{ background: c }}
            />
          ))}
          <ColorPicker value={color} onChange={onColorChange} swatches={false} />
        </div>
      )}
      <label className="flex h-8 items-center gap-2 rounded-lg border border-line bg-white/[0.04] px-2 text-muted focus-within:border-accent/60 light:bg-black/[0.03]">
        <Icon name="search" size={13} className="shrink-0" />
        <input
          ref={input}
          autoFocus
          role="combobox"
          aria-expanded
          aria-controls={`${id}-grid`}
          aria-activedescendant={list[active] ? `${id}-${active}` : undefined}
          aria-label={t("polish.icon.searchLabel")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "ArrowDown") {
              e.preventDefault();
              scroller.current?.focus();
            } else if (e.key === "Enter") {
              e.preventDefault();
              if (list[active]) pick(list[active]);
            }
          }}
          placeholder={t("polish.icon.searchPlaceholder", { count: allIcons().length })}
          className="w-full min-w-0 bg-transparent text-[13px] text-fg outline-none placeholder:text-muted"
        />
        {q && (
          <button type="button" aria-label={t("polish.icon.clearSearch")} onClick={() => setQ("")} className="rounded p-0.5 hover:text-fg">
            <Icon name="x" size={12} />
          </button>
        )}
      </label>
      {!q.trim() && (
        <div className="-mx-0.5 flex gap-1 overflow-x-auto px-0.5 pb-0.5 scrollbar-thin" role="tablist" aria-label={t("polish.icon.groups")}>
          {chips.map((c) => (
            <button
              key={c.id}
              type="button"
              role="tab"
              aria-selected={group === c.id}
              onClick={() => setGroup(c.id)}
              className={cn(
                "h-6 shrink-0 rounded-md px-2 text-[11px] font-medium transition",
                group === c.id ? "bg-accent/20 text-fg" : "text-muted hover:bg-white/8 hover:text-fg light:hover:bg-black/5",
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      <div
        ref={scroller}
        id={`${id}-grid`}
        role="listbox"
        tabIndex={0}
        aria-label={t("polish.icon.icons")}
        aria-activedescendant={list[active] ? `${id}-${active}` : undefined}
        onKeyDown={onGridKey}
        onScroll={(e) => setScrollTop(e.currentTarget.scrollTop)}
        onMouseLeave={() => setHover(null)}
        className="relative overflow-y-auto overscroll-contain rounded-lg outline-none scrollbar-thin focus-visible:ring-1 focus-visible:ring-accent/50"
        style={{ height: viewH }}
      >
        <div className="relative mx-auto" style={{ height: rows * CELL, width: COLS * CELL }}>
          {Array.from({ length: Math.max(0, last - first) }, (_, r) => {
            const row = first + r;
            return (
              <div key={row} className="absolute left-0 flex" style={{ top: row * CELL, height: CELL }}>
                {list.slice(row * COLS, row * COLS + COLS).map((name, c) => {
                  const i = row * COLS + c;
                  const selected = name === value;
                  return (
                    <button
                      key={name}
                      id={`${id}-${i}`}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      aria-label={name}
                      tabIndex={-1}
                      onClick={() => pick(name)}
                      onMouseEnter={() => setHover(name)}
                      className={cn(
                        "m-0.5 grid h-8 w-8 place-items-center rounded-lg text-fg/85 transition-colors hover:bg-white/10 hover:text-fg light:hover:bg-black/[0.07]",
                        i === active && "ring-1 ring-accent/70",
                        selected && "bg-accent/20 text-fg",
                      )}
                      style={selected && color ? { color } : undefined}
                    >
                      <Icon name={name} size={17} />
                    </button>
                  );
                })}
              </div>
            );
          })}
        </div>
        {!list.length && (
          <div className="absolute inset-0 grid place-items-center px-4 text-center text-xs text-muted">{group === "recent" && !q ? t("polish.icon.recentEmpty") : t("polish.icon.noMatch", { query: q })}</div>
        )}
      </div>
      <div className="flex h-5 items-center gap-1.5 px-1 text-[11px] text-muted">
        {shown && <Icon name={shown} size={12} />}
        <span className="min-w-0 flex-1 truncate font-mono">{shown ?? ""}</span>
        <span className="shrink-0 tabular-nums">{t.number(list.length)}</span>
      </div>
    </div>
  );
}
