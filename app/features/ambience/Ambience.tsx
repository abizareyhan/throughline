// Ambience: procedurally generated ambient "stations" (owned by the marketing/ambience agent).
// Contract: <AmbienceButton /> renders the top-bar button + popover; <AmbienceChips /> renders pinned
// stations as quick-play chips; useAmbience() exposes play/stop and the rest of the ambience state.
import { Slider } from "radix-ui";
import { useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import type { AmbienceMode } from "./engine";
import "./ambience.css";
import { STATION_BY_ID, STATION_DEFS, STATION_GROUPS, type StationDef } from "./stations";
import { ambience, useAmbienceState } from "./store";

export type Station = StationDef;
export const STATIONS: Station[] = STATION_DEFS;

export function useAmbience() {
  const st = useAmbienceState();
  const current = (st.stationId && STATION_BY_ID.get(st.stationId)) || null;
  return {
    current,
    playing: !!current,
    play: ambience.play,
    stop: ambience.stop,
    toggle: ambience.toggle,
    volume: st.volume,
    setVolume: ambience.setVolume,
    mode: st.mode,
    setMode: ambience.setMode,
    pins: st.pins,
    isPinned: (id: string) => st.pins.includes(id),
    togglePin: ambience.togglePin,
    stations: STATIONS,
  };
}

// ─── Bits ───────────────────────────────────────────────────────────────────

export function Equalizer({ className, bars = 4 }: { className?: string; bars?: number }) {
  return (
    <span className={cn("tl-eq", className)} aria-hidden>
      {Array.from({ length: bars }, (_, i) => (
        <i key={i} />
      ))}
    </span>
  );
}

export function StationTile({ station, live, size = 32, className }: { station: Station; live?: boolean; size?: number; className?: string }) {
  return (
    <span
      className={cn("tl-ambience-tile grid shrink-0 place-items-center rounded-lg", className)}
      data-live={live ? "" : undefined}
      style={{ "--hue": station.hue, width: size, height: size } as React.CSSProperties}
    >
      {live ? <Equalizer /> : <Icon name={station.icon} size={Math.round(size * 0.47)} />}
    </span>
  );
}

function ModeSwitch({ mode, onChange }: { mode: AmbienceMode; onChange: (m: AmbienceMode) => void }) {
  return (
    <div role="radiogroup" aria-label="Band" className="inline-flex rounded-lg bg-white/5 p-0.5 font-mono text-[10px] font-bold tracking-wider">
      {(["fm", "am"] as const).map((m) => (
        <Tooltip key={m} content={m === "fm" ? "FM — clean and wide" : "AM — lo-fi, band-limited, a little dusty"}>
          <button
            role="radio"
            aria-checked={mode === m}
            onClick={() => onChange(m)}
            className={cn("h-6 rounded-md px-2 uppercase transition", mode === m ? "bg-white/15 text-fg" : "text-muted hover:text-fg")}
          >
            {m}
          </button>
        </Tooltip>
      ))}
    </div>
  );
}

function Volume({ value, onChange }: { value: number; onChange: (v: number) => void }) {
  const last = useRef(value || 0.7);
  return (
    <div className="flex items-center gap-2.5">
      <button
        aria-label={value === 0 ? "Unmute" : "Mute"}
        onClick={() => {
          if (value > 0) {
            last.current = value;
            onChange(0);
          } else onChange(last.current || 0.7);
        }}
        className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-fg"
      >
        <Icon name={value === 0 ? "volume-x" : value < 0.45 ? "volume-1" : "volume-2"} size={15} />
      </button>
      <Slider.Root
        aria-label="Volume"
        className="relative flex h-5 flex-1 touch-none items-center select-none"
        value={[Math.round(value * 100)]}
        max={100}
        step={1}
        onValueChange={([v]) => onChange(v / 100)}
      >
        <Slider.Track className="relative h-1 grow overflow-hidden rounded-full bg-white/12">
          <Slider.Range className="absolute h-full rounded-full bg-white/80" />
        </Slider.Track>
        <Slider.Thumb className="block h-3.5 w-3.5 rounded-full bg-white shadow-md outline-none focus-visible:ring-2 focus-visible:ring-accent" />
      </Slider.Root>
      <span className="w-7 text-right font-mono text-[10px] text-muted tabular-nums">{Math.round(value * 100)}</span>
    </div>
  );
}

function StationRow({ station, live, pinned, onPlay, onPin }: { station: Station; live: boolean; pinned: boolean; onPlay: () => void; onPin: () => void }) {
  return (
    <div className={cn("group relative flex items-center rounded-xl transition", live ? "bg-white/[0.08]" : "hover:bg-white/[0.05]")}>
      <button onClick={onPlay} aria-pressed={live} className="flex min-w-0 flex-1 items-center gap-2.5 rounded-xl px-2 py-1.5 text-left outline-none focus-visible:ring-2 focus-visible:ring-accent/60">
        <StationTile station={station} live={live} size={30} />
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[13px] font-medium">{station.name}</span>
          <span className="block truncate text-[11px] text-muted">{station.tagline}</span>
        </span>
      </button>
      <Tooltip content={pinned ? "Unpin from Home" : "Pin to Home"}>
        <button
          aria-label={pinned ? `Unpin ${station.name} from Home` : `Pin ${station.name} to Home`}
          aria-pressed={pinned}
          onClick={onPin}
          className={cn(
            "mr-1 grid h-7 w-7 shrink-0 place-items-center rounded-lg transition hover:bg-white/10 focus-visible:opacity-100",
            pinned ? "text-accent" : "text-muted opacity-0 group-hover:opacity-100",
          )}
        >
          <Icon name={pinned ? "pin" : "pin"} size={13} fill={pinned ? "currentColor" : "none"} />
        </button>
      </Tooltip>
    </div>
  );
}

/** The full ambience panel (used inside the top-bar popover). */
export function AmbiencePanel() {
  const r = useAmbience();
  const [supported] = useState(() => typeof window === "undefined" || "AudioContext" in window || "webkitAudioContext" in window);
  const hue = r.current?.hue ?? "#8b7fd4";
  return (
    <div className="flex max-h-[min(78vh,620px)] flex-col">
      <div
        className="relative space-y-3 border-b border-line p-3 transition-[background] duration-700"
        style={{ background: `radial-gradient(120% 140% at 0% 0%, color-mix(in oklab, ${hue} 26%, transparent), transparent 65%)` }}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Icon name="ambience" size={14} className="text-muted" />
            <span className="font-mono text-[11px] font-bold tracking-[0.18em] text-muted uppercase">Ambience</span>
          </div>
          <ModeSwitch mode={r.mode} onChange={r.setMode} />
        </div>

        <div className="flex items-center gap-3">
          {r.current ? (
            <StationTile station={r.current} live size={44} className="rounded-xl" />
          ) : (
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl border border-dashed border-white/15 text-muted">
              <Icon name="ambience" size={18} />
            </span>
          )}
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-semibold">{r.current ? r.current.name : "No station"}</div>
            <div className="line-clamp-2 text-[11px] leading-snug text-muted">
              {r.current ? r.current.tagline : "Pick a room to write in. Everything is synthesized live — no recordings."}
            </div>
          </div>
          {r.current && (
            <Tooltip content="Turn off">
              <button aria-label="Stop the ambience" onClick={r.stop} className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-white/10 hover:bg-white/20">
                <Icon name="square" size={12} fill="currentColor" />
              </button>
            </Tooltip>
          )}
        </div>
        <Volume value={r.volume} onChange={r.setVolume} />
        {!supported && <p className="text-[11px] text-rose-300">This browser can't synthesize audio (Web Audio API unavailable).</p>}
      </div>

      <div className="scrollbar-thin min-h-0 flex-1 overflow-y-auto p-1.5">
        {STATION_GROUPS.map((g) => (
          <section key={g.id} className="mb-1">
            <h3 className="px-2 pt-2 pb-1 font-mono text-[10px] tracking-[0.16em] text-muted uppercase">{g.label}</h3>
            {STATIONS.filter((s) => s.group === g.id).map((s) => (
              <StationRow
                key={s.id}
                station={s}
                live={r.current?.id === s.id}
                pinned={r.isPinned(s.id)}
                onPlay={() => r.toggle(s.id)}
                onPin={() => r.togglePin(s.id)}
              />
            ))}
          </section>
        ))}
      </div>

      <div className="flex items-center justify-between gap-2 border-t border-line px-3 py-2">
        <button
          onClick={r.stop}
          disabled={!r.current}
          className="inline-flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs text-muted hover:bg-white/10 hover:text-fg disabled:opacity-40"
        >
          <Icon name="volume-x" size={13} /> No station
        </button>
        <span className="text-[10px] text-muted">
          <Icon name="pin" size={10} className="mr-1 inline" />
          Pinned stations show on Home
        </span>
      </div>
    </div>
  );
}

// ─── Public components ────────────────────────────────────────────────────────

/** Top-bar button. Shows a live equalizer while a station is playing. */
export function AmbienceButton() {
  const r = useAmbience();
  return (
    <Popover>
      <Tooltip content={r.current ? `Ambience · ${r.current.name}` : "Ambience"}>
        <PopoverTrigger asChild>
          <button
            aria-label={r.current ? `Ambience: ${r.current.name}` : "Ambience"}
            className={cn(
              "grid h-7 w-7 place-items-center rounded-lg transition hover:bg-white/10 data-[state=open]:bg-white/10",
              r.current ? "text-fg" : "text-fg/70 hover:text-fg",
            )}
            style={r.current ? { color: `color-mix(in oklab, ${r.current.hue} 70%, white)` } : undefined}
          >
            {r.current ? <Equalizer /> : <Icon name="ambience" size={15} />}
          </button>
        </PopoverTrigger>
      </Tooltip>
      <PopoverContent align="end" sideOffset={8} className="w-[min(92vw,352px)] overflow-hidden p-0">
        <AmbiencePanel />
      </PopoverContent>
    </Popover>
  );
}

/** Pinned stations as "Play <station>" chips (Home screen). */
export function AmbienceChips({ className }: { className?: string }) {
  const r = useAmbience();
  const pinned = r.pins.map((id) => STATION_BY_ID.get(id)).filter((s): s is Station => !!s);
  if (!pinned.length) return null;
  return (
    <div className={cn("flex flex-wrap gap-1.5", className)}>
      {pinned.map((s) => {
        const live = r.current?.id === s.id;
        return (
          <button
            key={s.id}
            onClick={() => r.toggle(s.id)}
            aria-pressed={live}
            className={cn("panel inline-flex h-8 max-w-full items-center gap-2 rounded-full py-1 pr-3 pl-1 text-xs transition hover:bg-white/10", live && "bg-white/10")}
          >
            <StationTile station={s} live={live} size={24} className="rounded-full" />
            <span className="truncate">
              {live ? "Playing" : "Play"} <span className="font-medium">{s.name}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
