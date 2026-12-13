// App colour picker (replaces <input type="color">): swatches, saturation/brightness pad, hue slider,
// hex field and — where the browser supports it — an eyedropper. Keyboard: arrows move the pad.
import { useEffect, useRef, useState } from "react";
import { clamp, hsvToRgb, normalizeHex, parseColor, rgbToHsv, toHex } from "~/lib/color";
import { Popover, PopoverContent, PopoverTrigger } from "./Overlay";
import { useT } from "~/i18n/react";
import { cn } from "./cn";
import { Icon } from "./Icon";

export const DEFAULT_SWATCHES = [
  "#f87171", "#fb923c", "#fbbf24", "#facc15", "#a3e635", "#4ade80", "#34d399", "#2dd4bf", "#22d3ee", "#38bdf8",
  "#60a5fa", "#818cf8", "#a78bfa", "#c084fc", "#e879f9", "#f472b6", "#fb7185", "#e5e5e5", "#a3a3a3", "#525252",
];

export const RAINBOW = "conic-gradient(#f87171, #fbbf24, #a3e635, #2dd4bf, #60a5fa, #c084fc, #f472b6, #f87171)";
const HUE_TRACK = "linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)";

export const rangeCls =
  "h-2.5 w-full cursor-pointer appearance-none rounded-full outline-none focus-visible:ring-2 focus-visible:ring-accent/50 " +
  "[&::-moz-range-thumb]:h-3.5 [&::-moz-range-thumb]:w-3.5 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-2 [&::-moz-range-thumb]:border-white [&::-moz-range-thumb]:bg-transparent " +
  "[&::-webkit-slider-thumb]:h-3.5 [&::-webkit-slider-thumb]:w-3.5 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border-2 [&::-webkit-slider-thumb]:border-white [&::-webkit-slider-thumb]:shadow-[0_0_0_1px_rgba(0,0,0,.35)]";

export interface ColorPickerProps {
  value: string | null | undefined;
  onChange: (hex: string) => void;
  /** Preset swatches shown above the pad; `false` hides them. */
  swatches?: string[] | false;
  /** Trigger element (rendered asChild). Defaults to a rainbow "custom colour" dot. */
  trigger?: React.ReactElement;
  label?: string;
  /** Size of the default trigger in px. */
  size?: number;
  disabled?: boolean;
  className?: string;
  align?: "start" | "center" | "end";
  side?: "top" | "bottom" | "left" | "right";
}

export function ColorPicker({ value, onChange, swatches, trigger, label: labelProp, size = 20, disabled, className, align = "start", side = "bottom" }: ColorPickerProps) {
  const t = useT();
  const label = labelProp ?? t("polish.color.custom");
  return (
    <Popover>
      <PopoverTrigger asChild disabled={disabled}>
        {trigger ?? (
          <button
            type="button"
            aria-label={label}
            className={cn("shrink-0 rounded-full border border-fg/25 transition hover:scale-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-40", className)}
            style={{ width: size, height: size, background: RAINBOW }}
          />
        )}
      </PopoverTrigger>
      <PopoverContent align={align} side={side} collisionPadding={8} className="w-[236px] p-2.5" onOpenAutoFocus={(e) => e.preventDefault()}>
        <ColorPanel value={value} onChange={onChange} swatches={swatches} />
      </PopoverContent>
    </Popover>
  );
}

type EyeDropperCtor = new () => { open: () => Promise<{ sRGBHex: string }> };

export function ColorPanel({ value, onChange, swatches = DEFAULT_SWATCHES }: Pick<ColorPickerProps, "value" | "onChange" | "swatches">) {
  const t = useT();
  const hex = normalizeHex(value, "#a78bfa");
  const [hsv, setHsv] = useState(() => rgbToHsv(parseColor(hex)!));
  const [text, setText] = useState(hex);
  const [canDrop, setCanDrop] = useState(false);
  const last = useRef(hex);
  const lastLocal = useRef(0);
  const cb = useRef(onChange);
  cb.current = onChange;
  const pending = useRef<string | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const pad = useRef<HTMLDivElement>(null);

  useEffect(() => setCanDrop(typeof window !== "undefined" && "EyeDropper" in window), []);
  useEffect(() => {
    // Ignore echoes of older values from debounced callers while the user is still adjusting.
    if (hex === last.current || Date.now() - lastLocal.current < 1000) return;
    last.current = hex;
    setHsv(rgbToHsv(parseColor(hex)!));
    setText(hex);
  }, [hex]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  /** Live updates are throttled (~20/s) so Yjs/API-backed callers aren't flooded while dragging. */
  const push = (out: string, immediate = false) => {
    last.current = out;
    lastLocal.current = Date.now();
    setText(out);
    if (immediate) {
      window.clearTimeout(timer.current);
      timer.current = undefined;
      pending.current = null;
      cb.current(out);
      return;
    }
    pending.current = out;
    if (timer.current === undefined)
      timer.current = window.setTimeout(() => {
        timer.current = undefined;
        if (pending.current) cb.current(pending.current);
        pending.current = null;
      }, 50);
  };
  const setFromHsv = (next: { h: number; s: number; v: number }, immediate = false) => {
    setHsv(next);
    push(toHex(hsvToRgb(next.h, next.s, next.v)), immediate);
  };
  const setFromHex = (h: string) => {
    const p = parseColor(h);
    if (!p) return;
    setHsv(rgbToHsv(p));
    push(toHex(p), true);
  };

  const fromPointer = (e: React.PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    setFromHsv({ h: hsv.h, s: clamp(((e.clientX - r.left) / r.width) * 100, 0, 100), v: clamp(100 - ((e.clientY - r.top) / r.height) * 100, 0, 100) });
  };

  return (
    <div className="space-y-2.5">
      {swatches && swatches.length > 0 && (
        <div className="grid grid-cols-10 gap-1">
          {swatches.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={t("polish.color.swatch", { color: c })}
              onClick={() => setFromHex(c)}
              className={cn("aspect-square w-full rounded-full border border-fg/15 transition hover:scale-110", hex === normalizeHex(c) && "ring-2 ring-accent ring-offset-1 ring-offset-transparent")}
              style={{ background: c }}
            />
          ))}
        </div>
      )}
      <div
        ref={pad}
        role="slider"
        tabIndex={0}
        aria-label={t("polish.color.pad")}
        aria-valuetext={t("polish.color.padValue", { s: Math.round(hsv.s), v: Math.round(hsv.v) })}
        className="relative h-28 w-full cursor-crosshair touch-none rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-accent"
        style={{ background: `linear-gradient(to top, #000, transparent), linear-gradient(to right, #fff, hsl(${hsv.h} 100% 50%))` }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          fromPointer(e);
        }}
        onPointerMove={(e) => e.buttons === 1 && fromPointer(e)}
        onPointerUp={() => pending.current && push(pending.current, true)}
        onKeyDown={(e) => {
          const step = e.shiftKey ? 10 : 2;
          const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
          if (!d) return;
          e.preventDefault();
          setFromHsv({ h: hsv.h, s: clamp(hsv.s + d[0], 0, 100), v: clamp(hsv.v + d[1], 0, 100) }, true);
        }}
      >
        <span
          className="pointer-events-none absolute h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.4)]"
          style={{ left: `${hsv.s}%`, top: `${100 - hsv.v}%`, background: hex }}
        />
      </div>
      <input
        type="range"
        min={0}
        max={359}
        step={1}
        aria-label={t("polish.color.hue")}
        value={Math.round(hsv.h)}
        onChange={(e) => setFromHsv({ ...hsv, h: Number(e.target.value) })}
        onPointerUp={() => pending.current && push(pending.current, true)}
        className={rangeCls}
        style={{ background: HUE_TRACK }}
      />
      <div className="flex items-center gap-1.5">
        <span className="h-7 w-7 shrink-0 rounded-md border border-fg/20" style={{ background: hex }} />
        <label className="flex h-7 min-w-0 flex-1 items-center rounded-md border border-line bg-white/[0.04] px-2 font-mono text-xs light:bg-black/[0.03]">
          <span className="text-muted">#</span>
          <input
            value={text.replace(/^#/, "")}
            aria-label={t("polish.color.hex")}
            spellCheck={false}
            maxLength={7}
            onChange={(e) => {
              const v = e.target.value.trim().replace(/^#/, "");
              setText(`#${v}`);
              if (/^([0-9a-f]{3}|[0-9a-f]{6})$/i.test(v)) setFromHex(`#${v}`);
            }}
            onBlur={() => setText(last.current)}
            onKeyDown={(e) => e.key === "Enter" && (e.currentTarget as HTMLInputElement).blur()}
            className="w-full min-w-0 bg-transparent pl-0.5 text-fg uppercase outline-none"
          />
        </label>
        {canDrop && (
          <button
            type="button"
            aria-label={t("polish.color.eyedropper")}
            onClick={async () => {
              try {
                const res = await new (window as unknown as { EyeDropper: EyeDropperCtor }).EyeDropper().open();
                setFromHex(res.sRGBHex);
              } catch {
                /* cancelled */
              }
            }}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg light:hover:bg-black/5"
          >
            <Icon name="pipette" size={14} />
          </button>
        )}
      </div>
    </div>
  );
}
