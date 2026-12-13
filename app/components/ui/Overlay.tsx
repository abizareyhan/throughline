// Glass-styled wrappers around Radix primitives: Dialog, DropdownMenu, ContextMenu, Popover, Tooltip.
import { ContextMenu as CM, Dialog as D, DropdownMenu as DM, Popover as P, Switch as S, Tabs as T, Tooltip as TT } from "radix-ui";
import { forwardRef } from "react";
import { X } from "lucide-react";
import { cn } from "./cn";
import { Icon } from "./Icon";

// ─── Dialog ─────────────────────────────────────────────────────────────────

export const Dialog = D.Root;
export const DialogTrigger = D.Trigger;
export const DialogClose = D.Close;

export function DialogContent({
  children,
  className,
  title,
  description,
  hideClose,
  ...rest
}: D.DialogContentProps & { title?: React.ReactNode; description?: React.ReactNode; hideClose?: boolean }) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/50 backdrop-blur-[2px] animate-fade-in" />
      <D.Content
        className={cn(
          "panel-raised fixed top-1/2 left-1/2 z-50 w-[min(92vw,520px)] -translate-x-1/2 -translate-y-1/2 rounded-2xl p-5 text-fg shadow-2xl outline-none animate-pop",
          className,
        )}
        aria-describedby={description ? undefined : undefined}
        {...rest}
      >
        {title ? <D.Title className="mb-1 text-base font-semibold">{title}</D.Title> : <D.Title className="sr-only">Dialog</D.Title>}
        {description ? <D.Description className="mb-4 text-sm text-muted">{description}</D.Description> : null}
        {children}
        {!hideClose && (
          <D.Close className="absolute top-3.5 right-3.5 rounded-md p-1 text-muted hover:bg-white/10 hover:text-fg" aria-label="Close">
            <X size={16} />
          </D.Close>
        )}
      </D.Content>
    </D.Portal>
  );
}

// ─── Menus ──────────────────────────────────────────────────────────────────

const menuPanel =
  "panel-raised z-50 min-w-44 rounded-xl p-1 text-sm text-fg shadow-2xl animate-pop data-[side=top]:origin-bottom";
const menuItem =
  "relative flex h-8 cursor-default items-center gap-2 rounded-lg px-2 outline-none select-none data-[highlighted]:bg-white/10 data-[disabled]:opacity-40 light:data-[highlighted]:bg-black/5";

export const DropdownMenu = DM.Root;
export const DropdownTrigger = DM.Trigger;
export const DropdownSub = DM.Sub;

export const DropdownContent = forwardRef<HTMLDivElement, DM.DropdownMenuContentProps>(function DropdownContent(
  { className, sideOffset = 6, ...rest },
  ref,
) {
  return (
    <DM.Portal>
      <DM.Content ref={ref} sideOffset={sideOffset} className={cn(menuPanel, className)} {...rest} />
    </DM.Portal>
  );
});

export function DropdownItem({
  icon,
  children,
  shortcut,
  danger,
  className,
  ...rest
}: DM.DropdownMenuItemProps & { icon?: string; shortcut?: string; danger?: boolean }) {
  return (
    <DM.Item className={cn(menuItem, danger && "text-rose-300", className)} {...rest}>
      {icon && <Icon name={icon} size={15} className="opacity-70" />}
      <span className="flex-1 truncate">{children}</span>
      {shortcut && <span className="text-[11px] text-muted">{shortcut}</span>}
    </DM.Item>
  );
}

export function DropdownSubTrigger({ icon, children }: { icon?: string; children: React.ReactNode }) {
  return (
    <DM.SubTrigger className={cn(menuItem, "data-[state=open]:bg-white/10")}>
      {icon && <Icon name={icon} size={15} className="opacity-70" />}
      <span className="flex-1">{children}</span>
      <Icon name="chevron-right" size={14} className="opacity-50" />
    </DM.SubTrigger>
  );
}

export function DropdownSubContent({ className, ...rest }: DM.DropdownMenuSubContentProps) {
  return (
    <DM.Portal>
      <DM.SubContent sideOffset={6} className={cn(menuPanel, "max-h-80 overflow-y-auto scrollbar-thin", className)} {...rest} />
    </DM.Portal>
  );
}

export const DropdownSeparator = () => <DM.Separator className="my-1 h-px bg-line" />;
export const DropdownLabel = ({ children }: { children: React.ReactNode }) => (
  <DM.Label className="px-2 pt-1.5 pb-1 text-[11px] font-medium tracking-wide text-muted uppercase">{children}</DM.Label>
);

export const ContextMenu = CM.Root;
export const ContextTrigger = CM.Trigger;
export const ContextSub = CM.Sub;

export function ContextContent({ className, ...rest }: CM.ContextMenuContentProps) {
  return (
    <CM.Portal>
      <CM.Content className={cn(menuPanel, className)} {...rest} />
    </CM.Portal>
  );
}

export function ContextItem({
  icon,
  children,
  danger,
  shortcut,
  className,
  ...rest
}: CM.ContextMenuItemProps & { icon?: string; danger?: boolean; shortcut?: string }) {
  return (
    <CM.Item className={cn(menuItem, danger && "text-rose-300", className)} {...rest}>
      {icon && <Icon name={icon} size={15} className="opacity-70" />}
      <span className="flex-1 truncate">{children}</span>
      {shortcut && <span className="text-[11px] text-muted">{shortcut}</span>}
    </CM.Item>
  );
}

export function ContextSubTrigger({ icon, children }: { icon?: string; children: React.ReactNode }) {
  return (
    <CM.SubTrigger className={cn(menuItem, "data-[state=open]:bg-white/10")}>
      {icon && <Icon name={icon} size={15} className="opacity-70" />}
      <span className="flex-1">{children}</span>
      <Icon name="chevron-right" size={14} className="opacity-50" />
    </CM.SubTrigger>
  );
}

export function ContextSubContent({ className, ...rest }: CM.ContextMenuSubContentProps) {
  return (
    <CM.Portal>
      <CM.SubContent className={cn(menuPanel, "max-h-80 overflow-y-auto scrollbar-thin", className)} {...rest} />
    </CM.Portal>
  );
}

export const ContextSeparator = () => <CM.Separator className="my-1 h-px bg-line" />;

// ─── Popover & Tooltip ──────────────────────────────────────────────────────

export const Popover = P.Root;
export const PopoverTrigger = P.Trigger;
export const PopoverAnchor = P.Anchor;
export const PopoverClose = P.Close;

export function PopoverContent({ className, sideOffset = 6, ...rest }: P.PopoverContentProps) {
  return (
    <P.Portal>
      <P.Content sideOffset={sideOffset} className={cn("panel-raised z-50 rounded-xl p-3 text-sm text-fg shadow-2xl outline-none animate-pop", className)} {...rest} />
    </P.Portal>
  );
}

export function Tooltip({
  content,
  children,
  side = "top",
  open,
  onOpenChange,
}: {
  content: React.ReactNode;
  children: React.ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  if (!content) return <>{children}</>;
  return (
    <TT.Root delayDuration={300} open={open} onOpenChange={onOpenChange}>
      <TT.Trigger asChild>{children}</TT.Trigger>
      <TT.Portal>
        <TT.Content side={side} sideOffset={6} className="z-[60] rounded-md bg-neutral-900/95 px-2 py-1 text-xs text-white shadow-lg animate-fade-in">
          {content}
        </TT.Content>
      </TT.Portal>
    </TT.Root>
  );
}

export const TooltipProvider = TT.Provider;

// ─── Switch & Tabs ──────────────────────────────────────────────────────────

export function Switch({ className, ...rest }: S.SwitchProps) {
  return (
    <S.Root
      className={cn(
        "relative h-5 w-9 shrink-0 rounded-full border border-line bg-white/10 transition data-[state=checked]:bg-accent/80",
        className,
      )}
      {...rest}
    >
      <S.Thumb className="block h-4 w-4 translate-x-0.5 rounded-full bg-white shadow transition data-[state=checked]:translate-x-[18px]" />
    </S.Root>
  );
}

export const Tabs = T.Root;
export const TabsContent = T.Content;

export function TabsList({ className, ...rest }: T.TabsListProps) {
  return <T.List className={cn("inline-flex items-center gap-1 rounded-lg bg-white/5 p-0.5", className)} {...rest} />;
}

export function TabsTrigger({ className, ...rest }: T.TabsTriggerProps) {
  return (
    <T.Trigger
      className={cn(
        "h-7 rounded-md px-2.5 text-xs font-medium text-muted transition data-[state=active]:bg-white/12 data-[state=active]:text-fg hover:text-fg",
        className,
      )}
      {...rest}
    />
  );
}
