// Colour palettes shared by the canvas and relation-tree editors (original choices).
import { useT } from "~/i18n/react";

/** Ink, edge and text colours (read well on the dark panel board). */
export const INK_COLORS = ["#f4f4f5", "#fcd34d", "#fb7185", "#7dd3fc", "#6ee7b7", "#c4b5fd", "#fb923c", "#a1a1aa"];

/** Sticky-note paper colours. */
export const STICKY_COLORS = ["#fde68a", "#fbcfe8", "#bbf7d0", "#bfdbfe", "#ddd6fe", "#fed7aa", "#e5e7eb"];

/** Section frame accents. */
export const FRAME_COLORS = ["#a78bfa", "#7dd3fc", "#6ee7b7", "#fcd34d", "#fda4af", "#94a3b8"];

export const PEN_WIDTHS = [2, 4, 8] as const;

export const DASH: Record<string, string | undefined> = {
  solid: undefined,
  dashed: "8 6",
  dotted: "1.5 5",
};

export function Swatches({
  colors,
  value,
  onChange,
  size = 18,
}: {
  colors: string[];
  value?: string | null;
  onChange: (c: string) => void;
  size?: number;
}) {
  const t = useT();
  return (
    <div className="flex items-center gap-1">
      {colors.map((c) => (
        <button
          key={c}
          aria-label={t("views.canvas.colour", { color: c })}
          onClick={() => onChange(c)}
          className="rounded-full ring-offset-1 ring-offset-black/60 transition hover:scale-110"
          style={{
            width: size,
            height: size,
            background: c,
            boxShadow: value?.toLowerCase() === c.toLowerCase() ? `0 0 0 2px rgba(0,0,0,.6), 0 0 0 3.5px ${c}` : "inset 0 0 0 1px rgba(0,0,0,.25)",
          }}
        />
      ))}
    </div>
  );
}
