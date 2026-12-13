// Soundscape library: original built-in scenes, default soundboard pads and scene covers.
import { useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { hueOf } from "../ui";
import { SCENE_PHOTOS, type ScenePhoto } from "./scene-photos";
import type { LayerSource, PadSource } from "./synth";

export const SCENE_CATEGORIES = ["Nature", "Settlements", "Dark places", "Community"] as const;
export type SceneCategory = (typeof SCENE_CATEGORIES)[number];

export interface SceneLayer {
  id: string;
  source: LayerSource;
  volume: number;
  muted?: boolean;
}

export interface Scene {
  id: string;
  name: string;
  category: SceneCategory;
  layers: SceneLayer[];
  sort?: number;
  builtin?: boolean;
  /** Picked or uploaded cover (/media/<id>). */
  coverUrl?: string | null;
  /** Built-in scene this one was copied from — its photo is the default cover. */
  basedOn?: string;
}

export interface Pad {
  id: string;
  label: string;
  source: PadSource;
  color: string;
  volume?: number;
  sort: number;
}

const scene = (id: string, name: string, category: SceneCategory, layers: Array<[LayerSource, number]>): Scene => ({
  id: `lib-${id}`,
  name,
  category,
  builtin: true,
  layers: layers.map(([source, volume], i) => ({ id: `l${i}`, source, volume })),
});

export const LIBRARY: Scene[] = [
  scene("spring-meadow", "Spring Meadow", "Nature", [["birds", 0.65], ["wind", 0.25], ["stream", 0.25]]),
  scene("whispering-pines", "Whispering Pines", "Nature", [["wind", 0.75], ["birds", 0.2]]),
  scene("riverbank-dawn", "Riverbank at Dawn", "Nature", [["stream", 0.7], ["birds", 0.45], ["frogs", 0.2]]),
  scene("summer-night", "Summer Night", "Nature", [["crickets", 0.7], ["frogs", 0.3], ["wind", 0.15]]),
  scene("gathering-storm", "Gathering Storm", "Nature", [["heavy-rain", 0.6], ["wind", 0.55], ["thunder", 0.7]]),
  scene("tidepools", "Tidepools", "Nature", [["surf", 0.75], ["wind", 0.3], ["birds", 0.12]]),
  scene("soft-rain", "Soft Rain", "Nature", [["rain", 0.7], ["wind", 0.15]]),
  scene("harbor-dusk", "Harbor at Dusk", "Settlements", [["surf", 0.45], ["crowd", 0.25], ["bells", 0.25], ["wind", 0.2]]),
  scene("market-square", "Market Square", "Settlements", [["crowd", 0.7], ["birds", 0.2], ["bells", 0.15]]),
  scene("slate-roofs", "Rain on Slate Roofs", "Settlements", [["rain", 0.75], ["hum", 0.12], ["wind", 0.2]]),
  scene("sleeping-village", "Sleeping Village", "Settlements", [["crickets", 0.4], ["wind", 0.25], ["bells", 0.1], ["fire", 0.2]]),
  scene("crypt-below", "Crypt Below", "Dark places", [["dark-drone", 0.6], ["cave-drips", 0.5], ["wind", 0.15]]),
  scene("deep-cave", "Deep Cave", "Dark places", [["cave-drips", 0.7], ["drone", 0.3], ["stream", 0.15]]),
  scene("haunted-moor", "Haunted Moor", "Dark places", [["wind", 0.6], ["dark-drone", 0.4], ["crickets", 0.15], ["thunder", 0.25]]),
  scene("void-between", "The Void Between", "Dark places", [["dark-drone", 0.7], ["chimes", 0.15], ["hum", 0.3]]),
  scene("tavern-night", "Tavern Night", "Community", [["crowd", 0.65], ["fire", 0.5]]),
  scene("hearthside", "Hearthside", "Community", [["fire", 0.8], ["wind", 0.2], ["rain", 0.2]]),
  scene("temple-vigil", "Temple Vigil", "Community", [["bells", 0.5], ["drone", 0.35], ["fire", 0.2]]),
  scene("festival-eve", "Festival Eve", "Community", [["crowd", 0.6], ["chimes", 0.4], ["fire", 0.25]]),
  scene("campfire-circle", "Campfire Circle", "Community", [["fire", 0.7], ["crickets", 0.45], ["wind", 0.2]]),
];

export const PAD_COLORS = ["#a78bfa", "#f472b6", "#fb923c", "#facc15", "#4ade80", "#22d3ee", "#60a5fa", "#e879f9", "#f87171", "#94a3b8"];

const PAD_ORDER: PadSource[] = ["thunder", "bell", "gong", "horn", "knock", "drum", "whoosh", "sting", "sparkle", "heartbeat", "crow", "coins"];
const PAD_LABELS: Partial<Record<PadSource, string>> = { horn: "War horn", drum: "War drum", crow: "Crow call", thunder: "Thunderclap" };

export const DEFAULT_PADS: Pad[] = PAD_ORDER.map((source, i) => ({
  id: `pad-${source}`,
  label: PAD_LABELS[source] ?? source[0].toUpperCase() + source.slice(1),
  source,
  color: PAD_COLORS[i % PAD_COLORS.length],
  sort: i,
}));

export const PAD_KEYS = "1234567890QWERTYUIOP";

// ─── Covers ─────────────────────────────────────────────────────────────────

type CoverScene = Pick<Scene, "id" | "name" | "category"> & Partial<Pick<Scene, "layers" | "coverUrl" | "basedOn">>;

/** Default photo for a scene without its own cover: its built-in photo, the one it was copied from, else the closest built-in scene's. */
export function scenePhoto(s: CoverScene): ScenePhoto | null {
  const own = SCENE_PHOTOS[s.id] ?? (s.basedOn ? SCENE_PHOTOS[s.basedOn] : undefined);
  if (own) return own;
  const mine = new Set(s.layers?.map((l) => l.source));
  let best: ScenePhoto | null = null;
  let score = -1;
  for (const b of LIBRARY) {
    const photo = SCENE_PHOTOS[b.id];
    if (!photo) continue;
    const sc = b.layers.reduce((n, l) => n + (mine.has(l.source) ? l.volume : 0), 0) + (b.category === s.category ? 0.5 : 0);
    if (sc > score) [best, score] = [photo, sc];
  }
  return best;
}

/** Scene cover: the picked image, else a default photo, else procedural art (also when an image fails to load). */
export function SceneCover({ scene: s, className }: { scene: CoverScene; className?: string }) {
  const photo = s.coverUrl ? null : scenePhoto(s);
  const url = s.coverUrl || photo?.url;
  const [broken, setBroken] = useState<string | null>(null);
  if (url && broken !== url)
    return <img src={url} alt="" title={photo?.credit} loading="lazy" draggable={false} onError={() => setBroken(url)} className={cn("object-cover", className)} />;
  return <ProceduralCover scene={s} className={className} />;
}

/** Licence credits for the built-in scene photos (several are CC BY / BY-SA and must be credited where shown). */
export function ScenePhotoCredits({ className }: { className?: string }) {
  const photos = Object.values(SCENE_PHOTOS);
  if (!photos.length) return null;
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button className={cn("flex items-center gap-1 text-[11px]", className)}>
          <Icon name="camera" size={11} /> Scene photos are openly licensed — credits
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-80 w-96 overflow-y-auto scrollbar-thin">
        <ul className="space-y-1.5 text-[11px] leading-snug text-muted">
          {photos.map((p) => (
            <li key={p.url}>
              {p.source ? (
                <a href={p.source} target="_blank" rel="noreferrer" className="hover:text-fg">
                  {p.credit}
                </a>
              ) : (
                p.credit
              )}
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

function rng(seed: number) {
  let a = seed + 0x6d2b79f5;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function ProceduralCover({ scene: s, className }: { scene: CoverScene; className?: string }) {
  const h = hueOf(s.id + s.name);
  const r = rng(h * 7919);
  const gid = `g-${s.id.replace(/[^a-z0-9]/gi, "")}`;
  const W = 160;
  const H = 110;
  let motif: React.ReactNode;
  if (s.category === "Nature") {
    const hills = [0, 1, 2].map((i) => {
      const base = 62 + i * 14;
      const amp = 8 + r() * 10;
      const phase = r() * 6;
      let d = `M0 ${H} L0 ${base}`;
      for (let x = 0; x <= W; x += 8) d += ` L${x} ${(base + Math.sin(x / 22 + phase) * amp).toFixed(1)}`;
      d += ` L${W} ${H} Z`;
      return <path key={i} d={d} fill={`hsl(${(h + 20 + i * 12) % 360} 35% ${26 - i * 6}%)`} />;
    });
    motif = (
      <>
        <circle cx={30 + r() * 100} cy={30 + r() * 10} r={10 + r() * 6} fill={`hsl(${(h + 40) % 360} 80% 80%)`} opacity=".8" />
        {hills}
      </>
    );
  } else if (s.category === "Settlements") {
    const houses: React.ReactNode[] = [];
    let x = -4;
    let i = 0;
    while (x < W) {
      const w = 12 + r() * 16;
      const hh = 20 + r() * 34;
      houses.push(
        <g key={i++}>
          <rect x={x} y={H - hh} width={w} height={hh} fill={`hsl(${(h + 200) % 360} 25% ${10 + r() * 8}%)`} />
          <path d={`M${x - 2} ${H - hh} L${x + w / 2} ${H - hh - 8 - r() * 8} L${x + w + 2} ${H - hh} Z`} fill={`hsl(${(h + 200) % 360} 25% 9%)`} />
          {r() > 0.4 && <rect x={x + w / 2 - 2} y={H - hh + 8} width={4} height={5} fill="#fcd34d" opacity=".85" />}
        </g>,
      );
      x += w + 1;
    }
    motif = <>{houses}</>;
  } else if (s.category === "Dark places") {
    let d = `M0 0`;
    for (let x = 0; x <= W; x += 10) d += ` L${x} ${(4 + r() * 26).toFixed(1)} L${x + 5} 2`;
    d += ` L${W} 0 Z`;
    motif = (
      <>
        <path d={d} fill="rgba(0,0,0,.55)" />
        <path d={`M0 ${H} L0 ${H - 14} Q ${W / 2} ${H - 30 - r() * 10} ${W} ${H - 12} L${W} ${H} Z`} fill="rgba(0,0,0,.6)" />
        <circle cx={W / 2 + (r() - 0.5) * 60} cy={H / 2} r={3} fill={`hsl(${h} 90% 75%)`} opacity=".9" />
        <circle cx={W / 2 + (r() - 0.5) * 60} cy={H / 2 + 6} r={18} fill={`hsl(${h} 90% 60%)`} opacity=".12" />
      </>
    );
  } else {
    const y0 = 26 + r() * 10;
    const lights = Array.from({ length: 9 }, (_, i) => {
      const x = 8 + i * 18;
      const y = y0 + Math.sin((i / 8) * Math.PI) * 18;
      return <circle key={i} cx={x} cy={y} r={3.2} fill={`hsl(${(h + i * 25) % 360} 90% 72%)`} />;
    });
    motif = (
      <>
        <path d={`M0 ${y0} Q ${W / 2} ${y0 + 36} ${W} ${y0}`} stroke="rgba(255,255,255,.35)" fill="none" />
        {lights}
        <ellipse cx={W / 2} cy={H - 6} rx={40} ry={10} fill="#fb923c" opacity=".35" />
        <path d={`M${W / 2 - 6} ${H - 8} Q ${W / 2} ${H - 30} ${W / 2 + 6} ${H - 8} Z`} fill="#fdba74" opacity=".9" />
      </>
    );
  }
  return (
    <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMidYMid slice" className={className} aria-hidden>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={`hsl(${h} 45% 34%)`} />
          <stop offset="1" stopColor={`hsl(${(h + 35) % 360} 45% 12%)`} />
        </linearGradient>
      </defs>
      <rect width={W} height={H} fill={`url(#${gid})`} />
      {Array.from({ length: 14 }, (_, i) => (
        <circle key={i} cx={r() * W} cy={r() * H * 0.5} r={r() * 0.9 + 0.2} fill="#fff" opacity={r() * 0.6} />
      ))}
      {motif}
    </svg>
  );
}
