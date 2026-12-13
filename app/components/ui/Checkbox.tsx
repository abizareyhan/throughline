// App-styled checkbox (Radix Checkbox): themed border, accent fill, readable check mark in every theme.
import { Checkbox as C } from "radix-ui";
import { forwardRef } from "react";
import { cn } from "./cn";
import { Icon } from "./Icon";

export interface CheckboxProps extends Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, "onChange" | "value" | "defaultValue"> {
  checked?: boolean | "indeterminate";
  defaultChecked?: boolean;
  /** Called with the new checked state (same shape as the old native wrapper). */
  onChange?: (checked: boolean) => void;
  onCheckedChange?: (checked: boolean) => void;
  name?: string;
  value?: string;
  required?: boolean;
}

export const Checkbox = forwardRef<HTMLButtonElement, CheckboxProps>(function Checkbox(
  { checked, defaultChecked, onChange, onCheckedChange, className, ...rest },
  ref,
) {
  return (
    <C.Root
      ref={ref}
      checked={checked}
      defaultChecked={defaultChecked}
      onCheckedChange={(v) => {
        onCheckedChange?.(v === true);
        onChange?.(v === true);
      }}
      className={cn(
        "grid h-4 w-4 shrink-0 cursor-pointer place-items-center rounded-[5px] border border-fg/35 bg-fg/5 text-[var(--tl-on-accent,#0b0b10)] transition-colors",
        "hover:border-fg/60 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-default disabled:opacity-40",
        "data-[state=checked]:border-accent data-[state=checked]:bg-accent data-[state=indeterminate]:border-accent data-[state=indeterminate]:bg-accent",
        className,
      )}
      {...rest}
    >
      <C.Indicator className="grid place-items-center">
        <Icon name={checked === "indeterminate" ? "minus" : "check"} size={11} strokeWidth={3.25} />
      </C.Indicator>
    </C.Root>
  );
});
