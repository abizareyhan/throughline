// App-styled select. Short lists use Radix Select (listbox semantics, typeahead, arrow keys, scroll
// buttons); long lists — or `searchable` — use a Popover + cmdk list with a search box. Both share the
// panel menu look of DropdownContent/DropdownItem.
//
// Drop-in for <select>: pass <option>/<optgroup> children (or `options`), `value`/`defaultValue`, and
// `onChange` (receives `{ target: { value, name } }`) and/or `onValueChange(value)`. With `name`, a
// hidden input carries the value in forms, so it also works uncontrolled inside <Form>.
import { Command } from "cmdk";
import { Popover as P, Select as S } from "radix-ui";
import { Children, Fragment, forwardRef, isValidElement, useState } from "react";
import { useT } from "~/i18n/react";
import { cn } from "./cn";
import { Icon } from "./Icon";

export interface SelectOption {
  value: string;
  label: React.ReactNode;
  /** Plain text for search / typeahead (defaults to the label when it is text). */
  text?: string;
  icon?: string;
  /** Tints the option icon. */
  color?: string;
  hint?: React.ReactNode;
  disabled?: boolean;
  group?: string;
  style?: React.CSSProperties;
}

export interface SelectChangeEvent {
  target: { value: string; name?: string };
  currentTarget: { value: string; name?: string };
}

export interface SelectProps {
  value?: string | number | null;
  defaultValue?: string | number | null;
  onChange?: (e: SelectChangeEvent) => void;
  onValueChange?: (value: string) => void;
  options?: SelectOption[];
  children?: React.ReactNode;
  name?: string;
  id?: string;
  disabled?: boolean;
  placeholder?: React.ReactNode;
  /** Trigger classes (merged, so h-7 / w-32 / text-xs override the defaults). */
  className?: string;
  contentClassName?: string;
  style?: React.CSSProperties;
  title?: string;
  variant?: "default" | "ghost";
  /** Search box above the list. Defaults to on for more than 20 options. */
  searchable?: boolean;
  searchPlaceholder?: string;
  /** false renders the list in place (inherits surrounding CSS variables, e.g. the public wiki theme). */
  portal?: boolean;
  /** Inline style for the list panel — overrides the panel look on themed surfaces, e.g.
   *  `{ background: "var(--wk-bg)", color: "var(--wk-text)", borderColor: "var(--wk-border)" }`. */
  menuStyle?: React.CSSProperties;
  /** Force light/dark item highlights inside the list (surfaces outside the workspace theme). */
  mode?: "light" | "dark";
  align?: "start" | "center" | "end";
  side?: "top" | "bottom";
  "aria-label"?: string;
  "aria-labelledby"?: string;
}

const EMPTY = "__tl-empty__";
const enc = (v: string) => (v === "" ? EMPTY : v);
const dec = (v: string) => (v === EMPTY ? "" : v);

function textOf(node: React.ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(textOf).join("");
  if (isValidElement(node)) return textOf((node.props as { children?: React.ReactNode }).children);
  return "";
}

function fromChildren(children: React.ReactNode, group?: string, out: SelectOption[] = []) {
  Children.forEach(children, (child) => {
    if (!isValidElement(child)) return;
    const p = child.props as { children?: React.ReactNode; value?: unknown; label?: string; disabled?: boolean; hidden?: boolean; style?: React.CSSProperties };
    if (child.type === Fragment) fromChildren(p.children, group, out);
    else if (child.type === "optgroup") fromChildren(p.children, p.label, out);
    else if (child.type === "option" && !p.hidden) {
      const text = textOf(p.children);
      out.push({ value: p.value == null ? text : String(p.value), label: text, text, disabled: p.disabled, group, style: p.style });
    }
  });
  return out;
}

function grouped(options: SelectOption[]) {
  const groups: Array<[string | undefined, SelectOption[]]> = [];
  for (const o of options) {
    const last = groups[groups.length - 1];
    if (last && last[0] === o.group) last[1].push(o);
    else groups.push([o.group, [o]]);
  }
  return groups;
}

const triggerBase =
  "flex h-9 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-lg border border-line bg-white/[0.04] pr-2 pl-3 text-left text-sm text-fg outline-none transition " +
  "hover:bg-white/[0.07] focus-visible:border-accent/60 focus-visible:ring-2 focus-visible:ring-accent/25 disabled:cursor-default disabled:opacity-50 " +
  "data-[state=open]:border-accent/60 data-[placeholder]:text-muted light:bg-black/[0.03] light:hover:bg-black/[0.06]";
const triggerGhost = "h-7 w-auto border-transparent bg-transparent px-1.5 text-muted hover:bg-white/5 hover:text-fg light:bg-transparent light:hover:bg-black/5";

const panel = "panel-raised z-[70] flex flex-col overflow-hidden rounded-xl text-[13px] text-fg shadow-2xl outline-none animate-pop";
const itemBase = "relative flex min-h-8 cursor-default items-center gap-2 rounded-lg py-1.5 pr-7 pl-2 outline-none select-none";
const radixItem = cn(itemBase, "data-[disabled]:opacity-40 data-[highlighted]:bg-white/10 data-[state=checked]:font-medium light:data-[highlighted]:bg-black/[0.07]");
const cmdkItem = cn(itemBase, "data-[disabled=true]:opacity-40 data-[selected=true]:bg-white/10 light:data-[selected=true]:bg-black/[0.07]");
const groupLabel = "px-2 pt-2 pb-1 text-[10.5px] font-semibold tracking-wider text-muted uppercase";

function OptionIcon({ o }: { o: SelectOption }) {
  if (!o.icon) return null;
  return <Icon name={o.icon} size={14} className={cn("shrink-0", !o.color && "opacity-75")} style={o.color ? { color: o.color } : undefined} />;
}

export const Select = forwardRef<HTMLButtonElement, SelectProps>(function Select(props, ref) {
  const t = useT();
  const {
    value,
    defaultValue,
    onChange,
    onValueChange,
    options: optionsProp,
    children,
    name,
    id,
    disabled,
    placeholder,
    className,
    contentClassName,
    style,
    title,
    variant = "default",
    searchable,
    searchPlaceholder = t("common.searchPlaceholder"),
    portal = true,
    menuStyle,
    mode,
    align = "start",
    side = "bottom",
  } = props;

  const seen = new Set<string>();
  const options = (optionsProp ?? fromChildren(children)).filter((o) => !seen.has(o.value) && seen.add(o.value));
  const [inner, setInner] = useState(() => (defaultValue == null ? "" : String(defaultValue)));
  const [open, setOpen] = useState(false);
  const controlled = value !== undefined;
  const current = controlled ? (value == null ? "" : String(value)) : inner;
  const selected = options.find((o) => o.value === current);

  const commit = (v: string) => {
    if (!controlled) setInner(v);
    if (v === current) return;
    const target = { value: v, name };
    onValueChange?.(v);
    onChange?.({ target, currentTarget: target });
  };

  const triggerCls = cn(triggerBase, variant === "ghost" && triggerGhost, className);
  const aria = { "aria-label": props["aria-label"] ?? title, "aria-labelledby": props["aria-labelledby"] };
  const hidden = name ? <input type="hidden" name={name} value={current} /> : null;
  const chevron = <Icon name="chevron-down" size={14} className="ml-auto shrink-0 opacity-60" />;

  if (searchable ?? options.length > 20) {
    const Portal = portal ? P.Portal : Fragment;
    return (
      <P.Root open={open} onOpenChange={setOpen}>
        <P.Trigger asChild disabled={disabled}>
          <button
            ref={ref}
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-haspopup="listbox"
            style={style}
            className={triggerCls}
            data-placeholder={selected ? undefined : ""}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setOpen(true);
              }
            }}
            {...aria}
          >
            <span className="flex min-w-0 flex-1 items-center gap-2 truncate">
              {selected ? (
                <>
                  <OptionIcon o={selected} />
                  <span className="truncate">{selected.label}</span>
                </>
              ) : (
                <span className="truncate">{placeholder ?? t("polish.select.placeholder")}</span>
              )}
            </span>
            {chevron}
          </button>
        </P.Trigger>
        {hidden}
        <Portal>
          <P.Content
            align={align}
            side={side}
            sideOffset={4}
            collisionPadding={8}
            style={menuStyle}
            data-mode={mode}
            className={cn(panel, "w-[var(--radix-popover-trigger-width)] max-w-[min(92vw,26rem)] min-w-56", contentClassName)}
          >
            <Command
              loop
              defaultValue={enc(current)}
              filter={(_v, search, keywords) => ((keywords ?? []).join(" ").toLowerCase().includes(search.trim().toLowerCase()) ? 1 : 0)}
            >
              <div className="flex items-center gap-2 border-b border-line px-2.5">
                <Icon name="search" size={13} className="shrink-0 text-muted" />
                <Command.Input autoFocus placeholder={searchPlaceholder} className="h-9 w-full min-w-0 bg-transparent text-[13px] text-fg outline-none placeholder:text-muted" />
              </div>
              <Command.List className="max-h-[min(20rem,calc(var(--radix-popover-content-available-height)-2.5rem))] overflow-y-auto overscroll-contain p-1 scrollbar-thin">
                <Command.Empty className="px-2 py-6 text-center text-xs text-muted">{t("polish.select.noMatches")}</Command.Empty>
                {grouped(options).map(([g, list], gi) => (
                  <Command.Group
                    key={`${g ?? ""}:${gi}`}
                    heading={g}
                    className="[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-[10.5px] [&_[cmdk-group-heading]]:font-semibold [&_[cmdk-group-heading]]:tracking-wider [&_[cmdk-group-heading]]:text-muted [&_[cmdk-group-heading]]:uppercase"
                  >
                    {list.map((o) => (
                      <Command.Item
                        key={o.value}
                        value={enc(o.value)}
                        keywords={[o.text ?? textOf(o.label)]}
                        disabled={o.disabled}
                        style={o.style}
                        onSelect={() => {
                          commit(o.value);
                          setOpen(false);
                        }}
                        className={cn(cmdkItem, o.value === current && "font-medium")}
                      >
                        <OptionIcon o={o} />
                        <span className="min-w-0 truncate">{o.label}</span>
                        {o.hint && <span className="ml-auto shrink-0 pl-3 text-[11px] text-muted">{o.hint}</span>}
                        {o.value === current && <Icon name="check" size={13} className="absolute right-2 text-accent" />}
                      </Command.Item>
                    ))}
                  </Command.Group>
                ))}
              </Command.List>
            </Command>
          </P.Content>
        </Portal>
      </P.Root>
    );
  }

  const Portal = portal ? S.Portal : Fragment;
  return (
    <>
      <S.Root value={selected ? enc(current) : ""} onValueChange={(v) => commit(dec(v))} disabled={disabled} open={open} onOpenChange={setOpen}>
        <S.Trigger ref={ref} id={id} style={style} className={triggerCls} {...aria}>
          <span className="flex min-w-0 flex-1 items-center truncate">
            <S.Value placeholder={placeholder ?? t("polish.select.placeholder")} />
          </span>
          <S.Icon asChild>{chevron}</S.Icon>
        </S.Trigger>
        <Portal>
          <S.Content
            position="popper"
            align={align}
            side={side}
            sideOffset={4}
            collisionPadding={8}
            style={menuStyle}
            data-mode={mode}
            className={cn(panel, "max-h-[min(22rem,var(--radix-select-content-available-height))] max-w-[min(92vw,26rem)] min-w-[max(var(--radix-select-trigger-width),8rem)]", contentClassName)}
          >
            <S.ScrollUpButton className="grid h-5 shrink-0 cursor-default place-items-center text-muted">
              <Icon name="chevron-up" size={13} />
            </S.ScrollUpButton>
            <S.Viewport className="p-1">
              {grouped(options).map(([g, list], gi) => {
                const items = list.map((o) => (
                  <S.Item key={o.value} value={enc(o.value)} disabled={o.disabled} textValue={o.text ?? textOf(o.label)} style={o.style} className={radixItem}>
                    <S.ItemText>
                      <span className="flex max-w-full min-w-0 items-center gap-2">
                        <OptionIcon o={o} />
                        <span className="truncate">{o.label}</span>
                      </span>
                    </S.ItemText>
                    {o.hint && <span className="ml-auto shrink-0 pl-3 text-[11px] text-muted">{o.hint}</span>}
                    <S.ItemIndicator className="absolute right-2 grid place-items-center">
                      <Icon name="check" size={13} className="text-accent" />
                    </S.ItemIndicator>
                  </S.Item>
                ));
                return g ? (
                  <S.Group key={`${g}:${gi}`}>
                    <S.Label className={groupLabel}>{g}</S.Label>
                    {items}
                  </S.Group>
                ) : (
                  <Fragment key={`:${gi}`}>{items}</Fragment>
                );
              })}
            </S.Viewport>
            <S.ScrollDownButton className="grid h-5 shrink-0 cursor-default place-items-center text-muted">
              <Icon name="chevron-down" size={13} />
            </S.ScrollDownButton>
          </S.Content>
        </Portal>
      </S.Root>
      {hidden}
    </>
  );
});
