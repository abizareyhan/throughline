// App-styled number field — drop-in for <input type="number">. It stays a real number input (min /
// max / step, ↑/↓ keys, form value, onChange / onBlur exactly as before) but the browser's spinner is
// replaced by steppers that match the app: hover or focus to reveal them, hold to repeat, ⇧ for ×10.
import { forwardRef, useImperativeHandle, useRef } from "react";
import { cn } from "./cn";
import { Icon } from "./Icon";

/** Classes that size or place the field go on the wrapper; the rest style the input itself. */
const LAYOUT = /^(?:[a-z]+:)*(?:w-|min-w-|max-w-|flex-|shrink|grow|basis-|self-|justify-self-|col-|row-|order-|m[trblxy]?-|-m[trblxy]?-)/;

export type NumberInputProps = Omit<React.InputHTMLAttributes<HTMLInputElement>, "type">;

export const NumberInput = forwardRef<HTMLInputElement, NumberInputProps>(function NumberInput({ className, disabled, readOnly, ...rest }, ref) {
  const input = useRef<HTMLInputElement>(null);
  useImperativeHandle(ref, () => input.current!);
  const classes = (className ?? "").split(/\s+/).filter(Boolean);
  const outer = classes.filter((c) => LAYOUT.test(c)).join(" ");
  const inner = classes.filter((c) => !LAYOUT.test(c)).join(" ");
  const locked = disabled || readOnly;

  const step = (dir: 1 | -1, times: number) => {
    const el = input.current;
    if (!el || locked) return;
    // Keep focus in the field, so fields that commit on blur still commit when you leave them.
    if (document.activeElement !== el) el.focus();
    try {
      for (let i = 0; i < times; i++) (dir > 0 ? el.stepUp() : el.stepDown());
    } catch {
      return;
    }
    // stepUp/stepDown don't fire events; React's onChange listens for "input".
    el.dispatchEvent(new Event("input", { bubbles: true }));
  };

  const hold = (dir: 1 | -1) => (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    const times = e.shiftKey ? 10 : 1;
    step(dir, times);
    let timer = setTimeout(function repeat() {
      step(dir, times);
      timer = setTimeout(repeat, 60);
    }, 380);
    const stop = () => {
      clearTimeout(timer);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  const btn =
    "grid h-1/2 w-3.5 place-items-center text-muted transition-colors hover:bg-fg/10 hover:text-fg active:bg-fg/15 disabled:pointer-events-none";

  return (
    <span className={cn("group/num relative inline-flex min-w-0", outer)}>
      <input
        ref={input}
        type="number"
        disabled={disabled}
        readOnly={readOnly}
        className={cn(
          "w-full min-w-0 tabular-nums [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none",
          inner,
          !locked && "pr-4",
        )}
        {...rest}
      />
      {!locked && (
        <span
          aria-hidden
          className="absolute inset-y-px right-px flex w-3.5 flex-col overflow-hidden rounded-r-[inherit] opacity-0 transition-opacity group-focus-within/num:opacity-100 group-hover/num:opacity-100"
        >
          <button type="button" tabIndex={-1} onPointerDown={hold(1)} className={btn}>
            <Icon name="chevron-up" size={10} strokeWidth={2.5} />
          </button>
          <button type="button" tabIndex={-1} onPointerDown={hold(-1)} className={btn}>
            <Icon name="chevron-down" size={10} strokeWidth={2.5} />
          </button>
        </span>
      )}
    </span>
  );
});
