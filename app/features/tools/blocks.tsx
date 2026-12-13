// Registry of card blocks provided by Tools (owned by the tools agent).
// A card "tool" block stores { tool: slug, ...data } in CardBlock.data.
import { useRef, useState } from "react";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { newId } from "~/lib/ids";

export interface ToolBlockProps {
  data: Record<string, any>;
  onChange: (next: Record<string, any>) => void;
  readOnly?: boolean;
}

export interface ToolBlockDef {
  slug: string;
  name: string;
  icon: string;
  defaultTitle: string;
  initialData: () => Record<string, any>;
  Component: React.ComponentType<ToolBlockProps>;
}

// ─── Radar chart ────────────────────────────────────────────────────────────

interface Axis {
  id: string;
  label: string;
  value: number;
}

function RadarChart({ data, onChange, readOnly }: ToolBlockProps) {
  let rawAxes: Axis[] = data.axes ?? [];
  if (!rawAxes.length && (data.stats || (data as any).config?.stats)) {
    const s = data.stats || (data as any).config?.stats;
    rawAxes = [
      { id: "ax-sed", label: "Seduction", value: s.seduction ?? 6 },
      { id: "ax-wld", label: "Wildness", value: s.wildness ?? 6 },
      { id: "ax-skl", label: "Skill", value: s.skill ?? 6 },
      { id: "ax-dom", label: "Dominance", value: s.dominance ?? 6 },
      { id: "ax-mnt", label: "Maintenance", value: s.maintenance ?? 6 },
      { id: "ax-dng", label: "Danger", value: s.danger ?? 4 },
    ];
  }
  const axes: Axis[] = rawAxes;
  const max: number = data.max ?? 10;
  const color: string = data.color ?? (data as any).config?.color ?? "#c4b5fd";
  const svgRef = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const [editing, setEditing] = useState(false);
  const ref = useRef(data);
  ref.current = data;
  const set = (patch: Record<string, unknown>) => onChange({ ...ref.current, ...patch });

  const S = 300;
  const C = S / 2;
  const R = 108;
  const n = Math.max(3, axes.length);
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i: number, v: number) => [C + Math.cos(angle(i)) * (R * v) / max, C + Math.sin(angle(i)) * (R * v) / max] as const;
  const poly = axes.map((a, i) => pt(i, a.value).join(",")).join(" ");

  const onMove = (e: React.PointerEvent) => {
    if (dragging === null || !svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * S - C;
    const y = ((e.clientY - rect.top) / rect.height) * S - C;
    const a = angle(dragging);
    const proj = x * Math.cos(a) + y * Math.sin(a);
    const v = Math.round(Math.max(0, Math.min(max, (proj / R) * max)) * 2) / 2;
    if (axes[dragging].value !== v) set({ axes: axes.map((ax, j) => (j === dragging ? { ...ax, value: v } : ax)) });
  };

  return (
    <div className="flex flex-col items-center gap-3 p-2 sm:flex-row sm:items-start">
      <svg
        ref={svgRef}
        viewBox={`0 0 ${S} ${S}`}
        className="w-full max-w-[300px] touch-none select-none"
        onPointerMove={onMove}
        onPointerUp={() => setDragging(null)}
        onPointerLeave={() => setDragging(null)}
      >
        {[0.25, 0.5, 0.75, 1].map((f) => (
          <polygon key={f} points={axes.map((_, i) => pt(i, max * f).join(",")).join(" ")} fill="none" stroke="rgba(255,255,255,0.1)" />
        ))}
        {axes.map((a, i) => {
          const [x, y] = pt(i, max);
          const [lx, ly] = pt(i, max * 1.2);
          return (
            <g key={a.id}>
              <line x1={C} y1={C} x2={x} y2={y} stroke="rgba(255,255,255,0.12)" />
              <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize="11" fill="rgba(232,230,240,.8)">
                {a.label}
              </text>
            </g>
          );
        })}
        {axes.length >= 3 && <polygon points={poly} fill={color} fillOpacity={0.25} stroke={color} strokeWidth={2} strokeLinejoin="round" />}
        {axes.map((a, i) => {
          const [x, y] = pt(i, a.value);
          return (
            <circle
              key={a.id}
              cx={x}
              cy={y}
              r={dragging === i ? 7 : 5}
              fill={color}
              stroke="#0b0b10"
              strokeWidth={2}
              className={readOnly ? undefined : "cursor-grab"}
              onPointerDown={(e) => {
                if (readOnly) return;
                (e.target as Element).setPointerCapture?.(e.pointerId);
                setDragging(i);
              }}
            />
          );
        })}
      </svg>
      <div className="w-full min-w-0 flex-1 space-y-1">
        {axes.map((a, i) => (
          <div key={a.id} className="flex items-center gap-2 text-xs">
            {editing && !readOnly ? (
              <input
                value={a.label}
                onChange={(e) => set({ axes: axes.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })}
                className="h-7 min-w-0 flex-1 rounded border border-line bg-white/5 px-2 outline-none"
              />
            ) : (
              <span className="min-w-0 flex-1 truncate">{a.label}</span>
            )}
            <div className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10">
              <div className="h-full rounded-full" style={{ width: `${(a.value / max) * 100}%`, background: color }} />
            </div>
            <span className="w-8 text-right font-mono tabular-nums">{a.value}</span>
            {editing && !readOnly && axes.length > 3 && (
              <button aria-label="Remove axis" onClick={() => set({ axes: axes.filter((_, j) => j !== i) })} className="text-muted hover:text-rose-300">
                <Icon name="x" size={12} />
              </button>
            )}
          </div>
        ))}
        {!readOnly && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <button onClick={() => setEditing(!editing)} className="flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted hover:bg-white/10 hover:text-fg">
              <Icon name={editing ? "check" : "settings-2"} size={11} /> {editing ? "Done" : "Configure"}
            </button>
            {editing && (
              <>
                {axes.length < 12 && (
                  <button
                    onClick={() => set({ axes: [...axes, { id: newId(), label: `Trait ${axes.length + 1}`, value: Math.round(max / 2) }] })}
                    className="flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted hover:bg-white/10 hover:text-fg"
                  >
                    <Icon name="plus" size={11} /> Axis
                  </button>
                )}
                <label className="flex items-center gap-1 text-[11px] text-muted">
                  Max
                  <NumberInput
                    value={max}
                    min={1}
                    max={100}
                    onChange={(e) => {
                      const m = Math.max(1, Number(e.target.value) || 1);
                      set({ max: m, axes: axes.map((a) => ({ ...a, value: Math.min(a.value, m) })) });
                    }}
                    className="h-6 w-12 rounded border border-line bg-white/5 text-center outline-none"
                  />
                </label>
                <ColorPicker
                  value={color}
                  onChange={(c) => set({ color: c })}
                  trigger={<button type="button" aria-label="Colour" className="h-6 w-6 shrink-0 cursor-pointer rounded border border-line" style={{ background: color }} />}
                />
              </>
            )}
            {!editing && <span className="text-[10px] text-muted">Drag the points to change values.</span>}
          </div>
        )}
      </div>
    </div>
  );
}

const radarChartDef: ToolBlockDef = {
  slug: "radar-chart",
  name: "Radar Chart",
  icon: "radar",
  defaultTitle: "Traits",
  initialData: () => ({
    max: 10,
    color: "#c4b5fd",
    axes: [
      ["Might", 6],
      ["Cunning", 8],
      ["Grace", 5],
      ["Lore", 7],
      ["Resolve", 4],
      ["Charm", 6],
    ].map(([label, value]) => ({ id: newId(), label, value })),
  }),
  Component: RadarChart,
};

export const TOOL_BLOCKS: Record<string, ToolBlockDef> = {
  "radar-chart": radarChartDef,
  "char_radar": radarChartDef,
};
