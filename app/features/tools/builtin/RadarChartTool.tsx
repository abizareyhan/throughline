// Character Radar & Comparison Tool — multi-card head-to-head comparison matching native Throughline tool style.
import { useCallback, useEffect, useMemo, useState } from "react";
import { cardBodyFromContent } from "~/collab/cardDoc";
import { useYMapValue } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { walkTiptap } from "~/lib/derive";
import type { DocSummary } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { CardPicker, useCardHelpers } from "../cards";

export interface AxisDef {
  key: string;
  label: string;
}

const DEFAULT_AXES: AxisDef[] = [
  { key: "might", label: "Might" },
  { key: "cunning", label: "Cunning" },
  { key: "grace", label: "Grace" },
  { key: "lore", label: "Lore" },
  { key: "resolve", label: "Resolve" },
  { key: "charm", label: "Charm" },
];

export const PALETTE = [
  { hex: "#f472b6", name: "Rose" },
  { hex: "#38bdf8", name: "Sky" },
  { hex: "#a78bfa", name: "Violet" },
  { hex: "#fbbf24", name: "Amber" },
  { hex: "#34d399", name: "Emerald" },
  { hex: "#e879f9", name: "Fuchsia" },
];

interface ComparedCardData {
  id: string;
  title: string;
  coverUrl: string | null;
  typeName: string;
  color: string;
  maxScale: number;
  axes: { key: string; label: string; value: number }[];
  statsByKey: Record<string, number>;
  properties: Record<string, unknown>;
}

function formatPropertyValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "-";
  if (Array.isArray(value)) {
    const items = value.map((v) => String(v ?? "").trim()).filter(Boolean);
    return items.length > 0 ? items.join(", ") : "-";
  }
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "object") {
    try {
      return JSON.stringify(value);
    } catch {
      return "-";
    }
  }
  return String(value);
}

export default function RadarChartTool({ collab, readOnly }: DocEditorProps) {
  const ws = useWorkspace();
  const { cards } = useCardHelpers();

  // Yjs persisted state: list of card IDs being compared
  const [characterIds, setCharacterIds] = useYMapValue<string[]>(collab.data, "characterIds", []);
  const [viewMode, setViewMode] = useState<"split" | "chart" | "table">("split");
  const [hoveredId, setHoveredId] = useState<string | null>(null);
  const [hiddenIds, setHiddenIds] = useState<Record<string, boolean>>({});

  // Loaded card full documents
  const [loadedChars, setLoadedChars] = useState<Record<string, ComparedCardData>>({});
  const [loading, setLoading] = useState(false);

  // Fetch full details for selected cards
  useEffect(() => {
    let alive = true;
    const toFetch = characterIds.filter((id) => !loadedChars[id]);
    if (toFetch.length === 0) return;

    setLoading(true);
    Promise.all(
      characterIds.map(async (id, idx) => {
        try {
          const res = await fetch(`/api/worlds/${ws.world.id}/docs?id=${encodeURIComponent(id)}`);
          if (!res.ok) return null;
          const { doc } = await res.json();
          const propsMap: Record<string, unknown> = {};
          for (const p of doc.properties ?? []) {
            if (p?.name) propsMap[p.name] = p.value;
          }

          // The card's radar-chart block (a toolBlock node in its body).
          let radarData: { max?: number; axes?: Array<{ label?: string; value?: number }> } | null = null;
          walkTiptap(cardBodyFromContent(doc.content), (n) => {
            if (!radarData && n.type === "toolBlock" && (n.attrs?.tool === "radar-chart" || n.attrs?.tool === "char_radar")) {
              radarData = (n.attrs?.data as typeof radarData) ?? {};
            }
          });

          const rawAxes = Array.isArray((radarData as { axes?: unknown[] } | null)?.axes)
            ? ((radarData as { axes: Array<{ label?: string; value?: number }> }).axes ?? [])
            : [];
          const maxScale = Math.max(1, Number((radarData as { max?: number } | null)?.max) || 10);

          const axes: { key: string; label: string; value: number }[] = [];
          const statsByKey: Record<string, number> = {};

          for (const item of rawAxes) {
            const label = String(item?.label || "").trim();
            if (!label) continue;
            const key = label.toLowerCase();
            const val = Number(item?.value);
            const numeric = Number.isFinite(val) ? val : 0;
            axes.push({ key, label, value: numeric });
            statsByKey[key] = numeric;
          }

          const charData: ComparedCardData = {
            id: doc.id,
            title: doc.title,
            coverUrl: doc.coverUrl ?? null,
            typeName: (doc.typeId && ws.typeById.get(doc.typeId)?.name) || "Card",
            color: PALETTE[idx % PALETTE.length].hex,
            maxScale,
            axes,
            statsByKey,
            properties: propsMap,
          };
          return charData;
        } catch {
          return null;
        }
      }),
    ).then((items) => {
      if (!alive) return;
      const nextMap: Record<string, ComparedCardData> = {};
      items.forEach((it, idx) => {
        if (it) {
          it.color = PALETTE[idx % PALETTE.length].hex;
          nextMap[it.id] = it;
        }
      });
      setLoadedChars((prev) => ({ ...prev, ...nextMap }));
      setLoading(false);
    });

    return () => {
      alive = false;
    };
  }, [characterIds, ws.world.id, ws.typeById, loadedChars]);

  const activeCharacters = useMemo(() => {
    return characterIds
      .map((id, idx) => {
        const item = loadedChars[id];
        if (!item) return null;
        return {
          ...item,
          color: PALETTE[idx % PALETTE.length].hex,
        };
      })
      .filter((x): x is ComparedCardData => !!x);
  }, [characterIds, loadedChars]);

  // Dynamically derive radar axes from selected cards' radar blocks, falling back to generic defaults.
  const radarAxes = useMemo<AxisDef[]>(() => {
    const seen = new Map<string, string>();
    for (const char of activeCharacters) {
      for (const a of char.axes) {
        if (!seen.has(a.key)) {
          seen.set(a.key, a.label);
        }
      }
    }
    if (seen.size >= 3) {
      return Array.from(seen.entries()).map(([key, label]) => ({ key, label }));
    }
    return DEFAULT_AXES;
  }, [activeCharacters]);

  // Dynamically derive property rows from selected cards' properties.
  const propertyNames = useMemo<string[]>(() => {
    const names: string[] = [];
    const seen = new Set<string>();
    for (const char of activeCharacters) {
      for (const key of Object.keys(char.properties)) {
        if (!seen.has(key)) {
          seen.add(key);
          names.push(key);
        }
      }
    }
    return names;
  }, [activeCharacters]);

  const maxScale = useMemo(() => {
    let m = 10;
    for (const char of activeCharacters) {
      if (char.maxScale > m) m = char.maxScale;
    }
    return m;
  }, [activeCharacters]);

  const addCharacter = useCallback(
    (card: DocSummary) => {
      if (characterIds.includes(card.id)) return;
      if (characterIds.length >= 6) return;
      setCharacterIds([...characterIds, card.id]);
    },
    [characterIds, setCharacterIds],
  );

  const removeCharacter = useCallback(
    (id: string) => {
      setCharacterIds(characterIds.filter((x) => x !== id));
    },
    [characterIds, setCharacterIds],
  );

  // SVG Radar constants (aligned with blocks.tsx)
  const S = 300;
  const C = S / 2;
  const R = 105;
  const n = radarAxes.length;
  const angle = (i: number) => -Math.PI / 2 + (i * 2 * Math.PI) / n;
  const pt = (i: number, v: number) =>
    [C + Math.cos(angle(i)) * ((R * v) / maxScale), C + Math.sin(angle(i)) * ((R * v) / maxScale)] as const;

  return (
    <div className="flex h-full flex-col">
      {/* Throughline Standard Tool Toolbar */}
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line/60 px-3">
        <Icon name="radar" size={15} className="text-muted" />
        <span className="font-heading text-sm font-semibold text-fg">Character Compare</span>
        <span className="text-[11px] text-muted">{activeCharacters.length} active</span>

        <div className="flex-1" />

        {/* Add Card via CardPicker */}
        {!readOnly && (
          <CardPicker
            title="Add card to compare"
            trigger={
              <button
                disabled={characterIds.length >= 6 || cards.length === 0}
                className="flex h-7 items-center gap-1.5 rounded-md border border-line bg-white/5 px-2 text-xs text-fg hover:bg-white/10 transition disabled:opacity-40"
              >
                <Icon name="plus" size={12} />
                <span>Add ({characterIds.length}/6)</span>
              </button>
            }
            onSelect={addCharacter}
          />
        )}

        {/* View Mode Segmented Controls */}
        <div className="flex rounded-md border border-line bg-white/[0.03] p-0.5">
          <button
            onClick={() => setViewMode("split")}
            className={cn(
              "flex h-6 items-center gap-1 rounded px-2 text-xs transition",
              viewMode === "split" ? "bg-white/10 font-medium text-fg" : "text-muted hover:text-fg",
            )}
          >
            <Icon name="columns-2" size={11} />
            <span>Split</span>
          </button>
          <button
            onClick={() => setViewMode("chart")}
            className={cn(
              "flex h-6 items-center gap-1 rounded px-2 text-xs transition",
              viewMode === "chart" ? "bg-white/10 font-medium text-fg" : "text-muted hover:text-fg",
            )}
          >
            <Icon name="radar" size={11} />
            <span>Chart</span>
          </button>
          <button
            onClick={() => setViewMode("table")}
            className={cn(
              "flex h-6 items-center gap-1 rounded px-2 text-xs transition",
              viewMode === "table" ? "bg-white/10 font-medium text-fg" : "text-muted hover:text-fg",
            )}
          >
            <Icon name="table" size={11} />
            <span>Table</span>
          </button>
        </div>
      </div>

      {/* Selected Cards Bar */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-line/40 px-3 py-1.5 text-xs">
        <span className="text-[11px] text-muted mr-1">Comparing:</span>
        {activeCharacters.length === 0 && !loading && (
          <span className="text-muted italic">No cards selected. Click Add to select up to 6 cards.</span>
        )}
        {activeCharacters.map((char) => {
          const isHidden = !!hiddenIds[char.id];
          const isHovered = hoveredId === char.id;
          return (
            <div
              key={char.id}
              onMouseEnter={() => setHoveredId(char.id)}
              onMouseLeave={() => setHoveredId(null)}
              className={cn(
                "group flex items-center gap-1.5 rounded-md border border-line bg-white/[0.04] px-2 py-0.5 text-xs transition",
                isHovered ? "border-accent/60 bg-white/10 text-fg" : "text-muted hover:text-fg",
                isHidden && "opacity-40",
              )}
            >
              <span className="h-2 w-2 rounded-full shrink-0" style={{ background: char.color }} />
              <span className="font-medium text-fg">{char.title}</span>
              <button
                type="button"
                aria-label="Toggle visibility"
                onClick={() => setHiddenIds((prev) => ({ ...prev, [char.id]: !prev[char.id] }))}
                className="opacity-50 hover:opacity-100 transition"
              >
                <Icon name={isHidden ? "eye-off" : "eye"} size={11} />
              </button>
              {!readOnly && (
                <button
                  type="button"
                  aria-label="Remove"
                  onClick={() => removeCharacter(char.id)}
                  className="opacity-50 hover:opacity-100 hover:text-rose-300 transition"
                >
                  <Icon name="x" size={11} />
                </button>
              )}
            </div>
          );
        })}
      </div>

      {/* Content Area */}
      <div className="min-h-0 flex-1 overflow-y-auto p-4 space-y-6 scrollbar-thin">
        {(viewMode === "split" || viewMode === "chart") && (
          <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
            {/* SVG Radar Chart Box */}
            <div className="flex flex-col items-center justify-center rounded-xl border border-line bg-white/[0.02] p-4 lg:w-[360px] shrink-0">
              <svg viewBox={`0 0 ${S} ${S}`} className="w-full max-w-[300px] touch-none select-none">
                {/* Concentric rings */}
                {[0.25, 0.5, 0.75, 1.0].map((f) => (
                  <polygon
                    key={f}
                    points={radarAxes.map((_, i) => pt(i, maxScale * f).join(",")).join(" ")}
                    fill="none"
                    stroke="rgba(255,255,255,0.08)"
                    strokeWidth={f === 1.0 ? 1.2 : 0.8}
                  />
                ))}

                {/* Axes radiating lines & text labels */}
                {radarAxes.map((a, i) => {
                  const [x, y] = pt(i, maxScale);
                  const [lx, ly] = pt(i, maxScale * 1.22);
                  return (
                    <g key={a.key}>
                      <line x1={C} y1={C} x2={x} y2={y} stroke="rgba(255,255,255,0.12)" />
                      <text
                        x={lx}
                        y={ly}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fontSize="11"
                        fill="rgba(232,230,240,0.7)"
                      >
                        {a.label}
                      </text>
                    </g>
                  );
                })}

                {/* Overlaid polygons */}
                {activeCharacters.map((char) => {
                  if (hiddenIds[char.id]) return null;
                  const isHovered = hoveredId === char.id;
                  const anyHovered = hoveredId !== null;
                  const opacity = isHovered ? 0.35 : anyHovered ? 0.08 : 0.2;
                  const strokeWidth = isHovered ? 2.5 : 1.5;
                  const poly = radarAxes
                    .map((a, i) => pt(i, Math.min(maxScale, char.statsByKey[a.key] ?? 0)).join(","))
                    .join(" ");

                  return (
                    <g key={char.id}>
                      <polygon
                        points={poly}
                        fill={char.color}
                        fillOpacity={opacity}
                        stroke={char.color}
                        strokeWidth={strokeWidth}
                        strokeLinejoin="round"
                      />
                      {radarAxes.map((a, i) => {
                        const [px, py] = pt(i, Math.min(maxScale, char.statsByKey[a.key] ?? 0));
                        return (
                          <circle
                            key={a.key}
                            cx={px}
                            cy={py}
                            r={isHovered ? 4.5 : 3}
                            fill={char.color}
                            stroke="#0b0b10"
                            strokeWidth={1.5}
                          />
                        );
                      })}
                    </g>
                  );
                })}
              </svg>

              {/* Legend underneath */}
              <div className="mt-3 flex flex-wrap justify-center gap-2">
                {activeCharacters.map((c) => (
                  <button
                    key={c.id}
                    onMouseEnter={() => setHoveredId(c.id)}
                    onMouseLeave={() => setHoveredId(null)}
                    className={cn(
                      "flex items-center gap-1.5 text-xs font-medium transition",
                      hoveredId === c.id ? "text-fg" : "text-muted hover:text-fg",
                    )}
                  >
                    <span className="h-2 w-2 rounded-full" style={{ background: c.color }} />
                    <span>{c.title}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Stat Bars by Axis */}
            <div className="flex-1 space-y-3 min-w-0">
              <div className="text-xs font-medium text-muted uppercase tracking-wider">Trait Breakdown</div>
              <div className="space-y-2">
                {radarAxes.map((axis) => (
                  <div key={axis.key} className="rounded-lg border border-line/60 bg-white/[0.02] p-2.5 space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-fg">{axis.label}</span>
                    </div>

                    <div className="space-y-1 pt-1">
                      {activeCharacters.map((char) => {
                        const val = char.statsByKey[axis.key] ?? 0;
                        const pct = Math.min(100, (val / maxScale) * 100);
                        const isHovered = hoveredId === char.id;
                        return (
                          <div
                            key={char.id}
                            onMouseEnter={() => setHoveredId(char.id)}
                            onMouseLeave={() => setHoveredId(null)}
                            className={cn(
                              "flex items-center gap-2 text-xs rounded px-1.5 py-0.5 transition",
                              isHovered ? "bg-white/10" : "hover:bg-white/5",
                            )}
                          >
                            <span className="w-28 truncate text-muted">{char.title}</span>
                            <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10">
                              <div
                                className="h-full rounded-full transition-all duration-300"
                                style={{ width: `${pct}%`, background: char.color }}
                              />
                            </div>
                            <span className="w-6 text-right font-mono tabular-nums text-fg font-medium">
                              {val}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* Detailed Side-by-Side Attributes Table */}
        {(viewMode === "split" || viewMode === "table") && (
          <div className="space-y-2">
            <div className="text-xs font-medium text-muted uppercase tracking-wider">Side-by-Side Attributes</div>
            <div className="overflow-x-auto rounded-lg border border-line/60 scrollbar-thin">
              <table className="w-full border-collapse text-xs">
                <thead className="bg-[rgba(16,13,24,0.95)]">
                  <tr>
                    <th className="border-b border-line px-3 py-2 text-left font-medium text-muted w-40">Attribute</th>
                    {activeCharacters.map((char) => (
                      <th key={char.id} className="border-b border-line px-3 py-2 text-left min-w-[160px]">
                        <div className="flex items-center gap-1.5">
                          <span className="h-2 w-2 rounded-full shrink-0" style={{ background: char.color }} />
                          <span className="font-semibold text-fg">{char.title}</span>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line/40">
                  <tr>
                    <td className="px-3 py-2 text-muted font-medium">Type</td>
                    {activeCharacters.map((c) => (
                      <td key={c.id} className="px-3 py-2 text-fg">
                        {c.typeName}
                      </td>
                    ))}
                  </tr>
                  {propertyNames.map((propName) => (
                    <tr key={propName}>
                      <td className="px-3 py-2 text-muted font-medium">{propName}</td>
                      {activeCharacters.map((c) => (
                        <td key={c.id} className="px-3 py-2 text-fg">
                          {formatPropertyValue(c.properties[propName])}
                        </td>
                      ))}
                    </tr>
                  ))}
                  {propertyNames.length === 0 && activeCharacters.length > 0 && (
                    <tr>
                      <td colSpan={activeCharacters.length + 1} className="px-3 py-3 text-muted italic">
                        No card properties found on the selected cards.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
