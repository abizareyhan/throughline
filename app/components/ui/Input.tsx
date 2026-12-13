import { forwardRef } from "react";
import { cn } from "./cn";

const base =
  "w-full rounded-lg border border-line bg-white/[0.04] px-3 text-sm text-fg placeholder:text-muted/70 outline-none transition focus:border-accent/60 focus:bg-white/[0.06] light:bg-black/[0.03]";

export const Input = forwardRef<HTMLInputElement, React.InputHTMLAttributes<HTMLInputElement>>(function Input(
  { className, ...rest },
  ref,
) {
  return <input ref={ref} className={cn(base, "h-9", className)} {...rest} />;
});

export const Textarea = forwardRef<HTMLTextAreaElement, React.TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea(
  { className, ...rest },
  ref,
) {
  return <textarea ref={ref} className={cn(base, "min-h-20 py-2 leading-relaxed", className)} {...rest} />;
});

export function Label({ className, ...rest }: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return <label className={cn("mb-1.5 block text-xs font-medium text-muted", className)} {...rest} />;
}

/** App-styled select (Radix / searchable list) — drop-in for <select>; see ./Select. */
export { Select, type SelectOption, type SelectProps } from "./Select";

export function Kbd({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <kbd className={cn("rounded border border-line bg-white/5 px-1.5 py-px font-mono text-[10px] text-muted", className)}>
      {children}
    </kbd>
  );
}
