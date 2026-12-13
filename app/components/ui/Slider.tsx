// App-styled slider (Radix Slider) — replaces <input type="range">: accent track, a thumb that's easy to
// grab, arrow / Page / Home / End keys, and the same look in every browser and theme.
import { Slider as S } from "radix-ui";
import { cn } from "./cn";

export interface SliderProps {
  value: number;
  onChange: (value: number) => void;
  /** Fires once when a drag or key press ends (e.g. to write history / save). */
  onCommit?: (value: number) => void;
  min?: number;
  max?: number;
  step?: number;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
  title?: string;
  /** Custom track background (e.g. a hue gradient); the filled part is hidden so the gradient shows. */
  track?: string;
}

export function Slider({ value, onChange, onCommit, min = 0, max = 100, step = 1, disabled, className, title, track, ...aria }: SliderProps) {
  return (
    <S.Root
      value={[value]}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      onValueChange={([v]) => onChange(v)}
      onValueCommit={onCommit ? ([v]) => onCommit(v) : undefined}
      title={title}
      className={cn("relative flex h-5 w-full min-w-16 touch-none select-none items-center data-[disabled]:opacity-50", className)}
    >
      <S.Track className={cn("relative h-1.5 grow overflow-hidden rounded-full", !track && "bg-fg/15")} style={track ? { background: track } : undefined}>
        <S.Range className={cn("absolute h-full rounded-full", track ? "bg-transparent" : "bg-accent")} />
      </S.Track>
      <S.Thumb
        aria-label={aria["aria-label"]}
        className={cn(
          "block h-3.5 w-3.5 cursor-grab rounded-full border border-black/25 bg-white shadow-[0_1px_3px_rgba(0,0,0,.35)] transition-transform",
          "hover:scale-110 active:cursor-grabbing focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent data-[disabled]:cursor-default",
        )}
      />
    </S.Root>
  );
}
