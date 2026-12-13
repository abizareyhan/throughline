// Soundscapes — scene library (Explore), soundboard pads and a scene builder. All sound is synthesized.
import { useEffect, useMemo, useState } from "react";
import { useYCollection } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { Slider as UISlider } from "~/components/ui/Slider";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { newId } from "~/lib/ids";
import type { DocEditorProps } from "~/workspace/editor-types";
import { DEFAULT_PADS, LIBRARY, PAD_COLORS, PAD_KEYS, SCENE_CATEGORIES, SceneCover, ScenePhotoCredits, type Pad, type Scene, type SceneCategory, type SceneLayer } from "./audio/library";
import { useAmbience } from "./audio/player";
import { LAYER_SOURCES, PAD_SOURCES, type LayerSource, type PadSource } from "./audio/synth";
import { Segmented } from "./ui";

type Tab = "explore" | "soundboard" | "create";
type Filter = "All" | SceneCategory | "Yours";

export default function SoundscapeEditor({ collab, embedded, readOnly = false }: DocEditorProps) {
  const scenes = useYCollection<Scene>(collab, "scenes");
  const pads = useYCollection<Pad>(collab, "pads");
  const player = useAmbience();
  const [tab, setTab] = useState<Tab>("explore");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [localVol, setLocalVol] = useState<Record<string, number>>({});

  const yours = useMemo(() => [...scenes.items].sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0)), [scenes.items]);
  const allScenes = useMemo(() => [...yours, ...LIBRARY], [yours]);
  const playing = allScenes.find((s) => s.id === player.playingId) ?? null;
  const editing = editingId ? scenes.byId[editingId] : null;
  const padList = useMemo(() => (pads.items.length ? [...pads.items].sort((a, b) => a.sort - b.sort) : DEFAULT_PADS), [pads.items]);

  // Keep the running layers in sync when the playing scene is edited (locally or remotely).
  const playingSig = playing ? JSON.stringify(playing.layers) : "";
  useEffect(() => {
    if (playing) player.apply(playing.layers, playing.builtin ? localVol : undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playingSig, localVol]);

  const toggle = (s: Scene) => (player.playingId === s.id ? player.stop() : (setLocalVol({}), player.play(s)));

  const setLayer = (scene: Scene, layerId: string, patch: Partial<SceneLayer>) => {
    if (scene.builtin || readOnly) {
      if (patch.volume !== undefined) setLocalVol((v) => ({ ...v, [layerId]: patch.volume! }));
      return;
    }
    scenes.update(scene.id, (prev) => ({ layers: prev.layers.map((l) => (l.id === layerId ? { ...l, ...patch } : l)) }));
  };

  const createScene = (from?: Scene) => {
    const s: Scene = {
      id: newId(),
      name: from ? `${from.name} (mine)` : "New soundscape",
      category: from?.category ?? "Nature",
      layers: from ? from.layers.map((l) => ({ ...l, id: newId() })) : [{ id: newId(), source: "wind", volume: 0.5 }],
      sort: Date.now(),
      ...(from?.coverUrl && { coverUrl: from.coverUrl }),
      ...((from?.builtin || from?.basedOn) && { basedOn: from.builtin ? from.id : from.basedOn }),
    };
    scenes.set(s);
    setEditingId(s.id);
    setTab("create");
  };

  // Soundboard persistence: defaults are virtual until the first edit.
  const materializePads = () => {
    if (!pads.items.length) pads.transact(() => DEFAULT_PADS.forEach((p) => pads.set(p)));
  };

  if (embedded)
    return (
      <div className="flex h-full flex-col gap-3 overflow-y-auto p-3 scrollbar-thin">
        <div className="flex flex-wrap gap-1.5">
          {(yours.length ? yours : LIBRARY.slice(0, 6)).map((s) => (
            <button
              key={s.id}
              onClick={() => toggle(s)}
              className={cn(
                "flex h-8 items-center gap-2 rounded-lg border px-2 text-xs",
                player.playingId === s.id ? "border-accent/60 bg-accent/15" : "border-line bg-white/5 hover:bg-white/10",
              )}
            >
              <Icon name={player.playingId === s.id ? "pause" : "play"} size={12} /> {s.name}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
          {padList.slice(0, 12).map((p) => (
            <button
              key={p.id}
              onClick={() => player.pad(p.source, p.volume ?? 0.8)}
              className="h-10 truncate rounded-lg px-1 text-[11px] font-medium text-neutral-900 active:scale-95"
              style={{ background: p.color }}
            >
              {p.label}
            </button>
          ))}
        </div>
      </div>
    );

  return (
    <div className="flex h-full flex-col">
      <div className="flex h-11 shrink-0 items-center gap-2 border-b border-line/60 px-2">
        <Segmented
          value={tab}
          onChange={setTab}
          className="scale-90"
          options={[
            { value: "explore", label: "Explore", icon: "compass" },
            { value: "soundboard", label: "Soundboard", icon: "grid-3x3" },
            ...(readOnly ? [] : [{ value: "create" as const, label: "Create", icon: "sliders-horizontal" }]),
          ]}
        />
        <div className="flex-1" />
        {readOnly && <span className="flex items-center gap-1 text-[11px] text-muted"><Icon name="headphones" size={12} /> Listen mode</span>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {tab === "explore" && <Explore yours={yours} playingId={player.playingId} onToggle={toggle} onCustomize={readOnly ? undefined : createScene} onEdit={readOnly ? undefined : (id) => (setEditingId(id), setTab("create"))} onCreate={readOnly ? undefined : () => createScene()} />}
        {tab === "soundboard" && (
          <Soundboard
            pads={padList}
            readOnly={readOnly}
            active={tab === "soundboard"}
            onPlay={(p) => player.pad(p.source, p.volume ?? 0.8)}
            onAdd={(p) => {
              materializePads();
              pads.set({ ...p, sort: padList.length });
            }}
            onUpdate={(id, patch) => {
              materializePads();
              pads.update(id, patch);
            }}
            onRemove={(id) => {
              materializePads();
              pads.remove(id);
            }}
          />
        )}
        {tab === "create" && !readOnly && (
          <Builder
            scene={editing}
            yours={yours}
            playing={player.playingId === editing?.id}
            onPick={setEditingId}
            onNew={() => createScene()}
            onToggle={() => editing && toggle(editing)}
            onChange={(patch) => editing && scenes.update(editing.id, patch)}
            onLayer={(layerId, patch) => editing && setLayer(editing, layerId, patch)}
            onDelete={() => {
              if (!editing) return;
              if (player.playingId === editing.id) player.stop();
              scenes.remove(editing.id);
              setEditingId(null);
            }}
          />
        )}
      </div>

      {playing && (
        <NowPlaying
          scene={playing}
          localVol={localVol}
          master={player.master}
          onMaster={player.setMaster}
          onStop={player.stop}
          onLayer={(layerId, patch) => setLayer(playing, layerId, patch)}
          editable={!playing.builtin && !readOnly}
        />
      )}
    </div>
  );
}

// ─── Explore ────────────────────────────────────────────────────────────────

function Explore({
  yours,
  playingId,
  onToggle,
  onCustomize,
  onEdit,
  onCreate,
}: {
  yours: Scene[];
  playingId: string | null;
  onToggle: (s: Scene) => void;
  onCustomize?: (s: Scene) => void;
  onEdit?: (id: string) => void;
  onCreate?: () => void;
}) {
  const [q, setQ] = useState("");
  const [filter, setFilter] = useState<Filter>("All");
  const pool = filter === "Yours" ? yours : filter === "All" ? [...yours, ...LIBRARY] : [...yours, ...LIBRARY].filter((s) => s.category === filter);
  const shown = pool.filter((s) => !q || s.name.toLowerCase().includes(q.toLowerCase()) || s.layers.some((l) => LAYER_SOURCES[l.source]?.label.toLowerCase().includes(q.toLowerCase())));

  return (
    <div className="p-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <label className="flex h-9 flex-1 items-center gap-2 rounded-xl border border-line bg-white/[0.04] px-3 sm:max-w-72">
          <Icon name="search" size={14} className="text-muted" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search scenes or sounds" className="h-full flex-1 bg-transparent text-sm outline-none placeholder:text-muted" />
        </label>
        <div className="flex flex-wrap gap-1">
          {(["All", ...SCENE_CATEGORIES, "Yours"] as Filter[]).map((c) => (
            <button
              key={c}
              onClick={() => setFilter(c)}
              className={cn("h-7 rounded-full border px-3 text-xs", filter === c ? "border-accent/60 bg-accent/15 text-fg" : "border-line text-muted hover:text-fg")}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="mt-4 grid grid-cols-[repeat(auto-fill,minmax(160px,1fr))] gap-3">
        {onCreate && (filter === "Yours" || filter === "All") && (
          <button
            onClick={onCreate}
            className="flex aspect-[16/13] flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-line text-sm text-muted hover:bg-white/5 hover:text-fg"
          >
            <Icon name="plus" size={18} /> Create soundscape
          </button>
        )}
        {shown.map((s) => {
          const on = playingId === s.id;
          return (
            <div key={s.id} className={cn("group overflow-hidden rounded-xl border bg-white/[0.03] transition", on ? "border-accent/60" : "border-line hover:border-white/20")}>
              <button onClick={() => onToggle(s)} className="relative block aspect-[16/9] w-full overflow-hidden" aria-label={on ? `Stop ${s.name}` : `Play ${s.name}`}>
                <SceneCover scene={s} className="h-full w-full" />
                <span className={cn("absolute inset-0 grid place-items-center bg-black/30 transition", on ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-white text-neutral-900">
                    <Icon name={on ? "pause" : "play"} size={16} />
                  </span>
                </span>
                {on && (
                  <span className="absolute bottom-1.5 left-2 flex h-3 items-end gap-0.5">
                    {[0, 1, 2, 3].map((i) => (
                      <span key={i} className="w-0.5 animate-pulse rounded bg-white" style={{ height: `${40 + ((i * 37) % 60)}%`, animationDelay: `${i * 0.15}s` }} />
                    ))}
                  </span>
                )}
              </button>
              <div className="flex items-start gap-1 p-2">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[13px] font-medium">{s.name}</div>
                  <div className="mt-0.5 flex items-center gap-1 text-muted">
                    {s.layers.slice(0, 5).map((l) => (
                      <Tooltip key={l.id} content={LAYER_SOURCES[l.source]?.label}>
                        <span>
                          <Icon name={LAYER_SOURCES[l.source]?.icon ?? "circle"} size={11} />
                        </span>
                      </Tooltip>
                    ))}
                    <span className="ml-1 truncate text-[10px]">{s.builtin ? s.category : "Yours"}</span>
                  </div>
                </div>
                {s.builtin
                  ? onCustomize && (
                      <Tooltip content="Customize a copy">
                        <button aria-label="Customize a copy" onClick={() => onCustomize(s)} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                          <Icon name="copy-plus" size={13} />
                        </button>
                      </Tooltip>
                    )
                  : onEdit && (
                      <Tooltip content="Edit">
                        <button aria-label="Edit soundscape" onClick={() => onEdit(s.id)} className="grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                          <Icon name="pencil" size={13} />
                        </button>
                      </Tooltip>
                    )}
              </div>
            </div>
          );
        })}
      </div>
      {shown.length === 0 && <p className="mt-6 text-center text-sm text-muted">{filter === "Yours" ? "You haven't made a soundscape here yet." : "Nothing matches."}</p>}
      <ScenePhotoCredits className="mt-5 text-muted hover:text-fg" />
    </div>
  );
}

// ─── Now playing / mixer ────────────────────────────────────────────────────

function Slider({ value, onChange, label, className }: { value: number; onChange: (v: number) => void; label: string; className?: string }) {
  return <UISlider min={0} max={1} step={0.01} value={value} aria-label={label} onChange={onChange} className={className} />;
}

function NowPlaying({
  scene,
  localVol,
  master,
  onMaster,
  onStop,
  onLayer,
  editable,
}: {
  scene: Scene;
  localVol: Record<string, number>;
  master: number;
  onMaster: (v: number) => void;
  onStop: () => void;
  onLayer: (layerId: string, patch: Partial<SceneLayer>) => void;
  editable: boolean;
}) {
  const [mixer, setMixer] = useState(false);
  return (
    <div className="shrink-0 border-t border-line/60 bg-black/20">
      {mixer && (
        <div className="grid gap-2 border-b border-line/40 px-4 py-3 sm:grid-cols-2">
          {scene.layers.map((l) => (
            <div key={l.id} className="flex items-center gap-2 text-xs">
              <button
                aria-label={l.muted ? "Unmute" : "Mute"}
                onClick={() => onLayer(l.id, { muted: !l.muted })}
                disabled={!editable}
                className={cn("grid h-6 w-6 place-items-center rounded-md hover:bg-white/10", l.muted && "text-rose-300")}
              >
                <Icon name={l.muted ? "volume-x" : (LAYER_SOURCES[l.source]?.icon ?? "circle")} size={13} />
              </button>
              <span className="w-28 truncate">{LAYER_SOURCES[l.source]?.label}</span>
              <Slider label={`${LAYER_SOURCES[l.source]?.label} volume`} value={localVol[l.id] ?? l.volume} onChange={(v) => onLayer(l.id, { volume: v })} className="flex-1" />
            </div>
          ))}
          {!editable && <p className="text-[10px] text-muted sm:col-span-2">Mixer changes here are just for you{scene.builtin ? " — customize a copy to save them" : ""}.</p>}
        </div>
      )}
      <div className="flex h-14 items-center gap-3 px-3">
        <SceneCover scene={scene} className="h-9 w-12 shrink-0 rounded-md" />
        <div className="min-w-0 flex-1">
          <div className="truncate text-[13px] font-medium">{scene.name}</div>
          <div className="text-[10px] text-muted">Playing · {scene.layers.length} layers · generated live</div>
        </div>
        <button onClick={() => setMixer(!mixer)} className={cn("flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs hover:bg-white/10", mixer && "bg-white/10")}>
          <Icon name="sliders-vertical" size={14} /> Mixer
        </button>
        <div className="hidden items-center gap-2 sm:flex">
          <Icon name="volume-2" size={14} className="text-muted" />
          <Slider label="Master volume" value={master} onChange={onMaster} className="w-24" />
        </div>
        <button aria-label="Stop" onClick={onStop} className="grid h-9 w-9 place-items-center rounded-full bg-white text-neutral-900 hover:bg-white/90">
          <Icon name="square" size={13} />
        </button>
      </div>
    </div>
  );
}

// ─── Soundboard ─────────────────────────────────────────────────────────────

function Soundboard({
  pads,
  readOnly,
  active,
  onPlay,
  onAdd,
  onUpdate,
  onRemove,
}: {
  pads: Pad[];
  readOnly: boolean;
  active: boolean;
  onPlay: (p: Pad) => void;
  onAdd: (p: Pad) => void;
  onUpdate: (id: string, patch: Partial<Pad>) => void;
  onRemove: (id: string) => void;
}) {
  const [editing, setEditing] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);

  const hit = (p: Pad) => {
    onPlay(p);
    setFlash(p.id);
    setTimeout(() => setFlash((f) => (f === p.id ? null : f)), 180);
  };

  useEffect(() => {
    if (!active || editing) return;
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      const idx = PAD_KEYS.indexOf(e.key.toUpperCase());
      if (idx >= 0 && pads[idx]) {
        e.preventDefault();
        hit(pads[idx]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, editing, pads]);

  return (
    <div className="p-4">
      <div className="mb-3 flex items-center gap-2">
        <p className="text-xs text-muted">Tap a pad or press its key. One-shots layer on top of whatever scene is playing.</p>
        <div className="flex-1" />
        {!readOnly && (
          <button onClick={() => setEditing(!editing)} className={cn("flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs hover:bg-white/10", editing && "bg-white/10")}>
            <Icon name={editing ? "check" : "pencil"} size={13} /> {editing ? "Done" : "Edit pads"}
          </button>
        )}
      </div>
      <div className="grid grid-cols-[repeat(auto-fill,minmax(118px,1fr))] gap-2.5">
        {pads.map((p, i) => (
          <div key={p.id} className="relative">
            <button
              onClick={() => hit(p)}
              className={cn(
                "flex aspect-square w-full flex-col justify-between rounded-2xl p-2.5 text-left text-neutral-900 shadow-lg transition active:scale-95",
                flash === p.id && "scale-95 brightness-125",
              )}
              style={{ background: `linear-gradient(145deg, ${p.color}, color-mix(in oklab, ${p.color} 55%, black))` }}
            >
              <span className="flex items-center justify-between">
                <Icon name={PAD_SOURCES[p.source]?.icon ?? "circle"} size={18} />
                {PAD_KEYS[i] && <span className="rounded bg-black/20 px-1 font-mono text-[10px] text-white/90">{PAD_KEYS[i]}</span>}
              </span>
              <span className="truncate text-[13px] font-semibold">{p.label}</span>
            </button>
            {editing && (
              <div className="absolute -top-1.5 -right-1.5 flex gap-1">
                <PadEditor
                  pad={p}
                  onSave={(patch) => onUpdate(p.id, patch)}
                  trigger={
                    <button aria-label="Edit pad" className="grid h-6 w-6 place-items-center rounded-full border border-line bg-neutral-900 text-fg hover:bg-neutral-800 light:bg-white light:hover:bg-neutral-100">
                      <Icon name="pencil" size={11} />
                    </button>
                  }
                />
                <button aria-label="Remove pad" onClick={() => onRemove(p.id)} className="grid h-6 w-6 place-items-center rounded-full border border-line bg-neutral-900 text-rose-300 hover:bg-neutral-800 light:bg-white light:hover:bg-neutral-100">
                  <Icon name="x" size={11} />
                </button>
              </div>
            )}
          </div>
        ))}
        {!readOnly && (
          <PadEditor
            onSave={(patch) => onAdd({ id: newId(), label: patch.label ?? "Pad", source: patch.source ?? "bell", color: patch.color ?? PAD_COLORS[0], sort: 0 })}
            trigger={
              <button className="flex aspect-square w-full flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-line text-xs text-muted hover:bg-white/5 hover:text-fg">
                <Icon name="plus" size={18} /> Add pad
              </button>
            }
          />
        )}
      </div>
    </div>
  );
}

function PadEditor({ pad, onSave, trigger }: { pad?: Pad; onSave: (patch: Partial<Pad>) => void; trigger: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [label, setLabel] = useState(pad?.label ?? "");
  const [source, setSource] = useState<PadSource>(pad?.source ?? "bell");
  const [color, setColor] = useState(pad?.color ?? PAD_COLORS[0]);
  useEffect(() => {
    if (open) {
      setLabel(pad?.label ?? "");
      setSource(pad?.source ?? "bell");
      setColor(pad?.color ?? PAD_COLORS[Math.floor(Math.random() * PAD_COLORS.length)]);
    }
  }, [open, pad]);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent className="w-72">
        <div className="space-y-3">
          <input
            autoFocus
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={PAD_SOURCES[source].label}
            className="h-8 w-full rounded-lg border border-line bg-white/5 px-2.5 text-sm outline-none focus:border-accent/60"
          />
          <div className="grid grid-cols-4 gap-1">
            {(Object.keys(PAD_SOURCES) as PadSource[]).map((s) => (
              <button
                key={s}
                onClick={() => setSource(s)}
                className={cn("flex flex-col items-center gap-0.5 rounded-lg border px-1 py-1.5 text-[9px]", source === s ? "border-accent/60 bg-accent/15" : "border-transparent hover:bg-white/10")}
              >
                <Icon name={PAD_SOURCES[s].icon} size={14} />
                <span className="w-full truncate text-center">{PAD_SOURCES[s].label}</span>
              </button>
            ))}
          </div>
          <div className="flex gap-1.5">
            {PAD_COLORS.map((c) => (
              <button key={c} aria-label={c} onClick={() => setColor(c)} className={cn("h-5 w-5 rounded-full", color === c && "ring-2 ring-white ring-offset-2 ring-offset-neutral-900")} style={{ background: c }} />
            ))}
          </div>
          <button
            onClick={() => {
              onSave({ label: label.trim() || PAD_SOURCES[source].label, source, color });
              setOpen(false);
            }}
            className="h-8 w-full rounded-lg bg-white text-xs font-medium text-neutral-900 hover:bg-white/90"
          >
            {pad ? "Save pad" : "Add pad"}
          </button>
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ─── Builder (Create soundscape) ────────────────────────────────────────────

function Builder({
  scene,
  yours,
  playing,
  onPick,
  onNew,
  onToggle,
  onChange,
  onLayer,
  onDelete,
}: {
  scene: Scene | null;
  yours: Scene[];
  playing: boolean;
  onPick: (id: string) => void;
  onNew: () => void;
  onToggle: () => void;
  onChange: (patch: Partial<Scene>) => void;
  onLayer: (layerId: string, patch: Partial<SceneLayer>) => void;
  onDelete: () => void;
}) {
  if (!scene)
    return (
      <div className="grid h-full min-h-72 place-items-center p-6 text-center">
        <div>
          <Icon name="audio-lines" size={26} className="mx-auto text-accent" />
          <p className="mt-3 text-sm">Layer rain, wind, fire, crowds and drones into your own scene.</p>
          <button onClick={onNew} className="mt-4 h-9 rounded-xl bg-white px-4 text-sm font-medium text-neutral-900 hover:bg-white/90">
            Create soundscape
          </button>
          {yours.length > 0 && (
            <div className="mt-6 flex flex-wrap justify-center gap-1.5">
              {yours.map((s) => (
                <button key={s.id} onClick={() => onPick(s.id)} className="h-7 rounded-lg border border-line px-2.5 text-xs hover:bg-white/10">
                  {s.name}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    );

  const addLayer = (source: LayerSource) => onChange({ layers: [...scene.layers, { id: newId(), source, volume: 0.5 }] });
  const groups = [...new Set(Object.values(LAYER_SOURCES).map((s) => s.group))];

  return (
    <div className="mx-auto max-w-2xl p-5">
      <div className="flex gap-4">
        <div className="group relative h-24 w-36 shrink-0">
          <MediaPicker
            accept="image"
            align="start"
            seed={scene.name}
            query={scene.name === "New soundscape" ? scene.category.toLowerCase() : scene.name.replace(/\s*\(mine\)$/, "")}
            orientation="landscape"
            onSelect={(m) => onChange({ coverUrl: m.url })}
            trigger={
              <button aria-label="Change cover" className="relative block h-full w-full overflow-hidden rounded-xl">
                <SceneCover scene={scene} className="h-full w-full" />
                <span className="absolute inset-0 grid place-items-center bg-black/45 text-[11px] text-white opacity-0 transition group-hover:opacity-100">
                  <span className="flex items-center gap-1">
                    <Icon name="image" size={13} /> Change cover
                  </span>
                </span>
              </button>
            }
          />
          {scene.coverUrl && (
            <Tooltip content="Use the default photo">
              <button
                aria-label="Use the default photo"
                onClick={() => onChange({ coverUrl: null })}
                className="absolute top-1 right-1 grid h-6 w-6 place-items-center rounded-md bg-black/60 text-white opacity-0 transition group-hover:opacity-100 hover:bg-black/80"
              >
                <Icon name="rotate-ccw" size={12} />
              </button>
            </Tooltip>
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          <input
            value={scene.name}
            onChange={(e) => onChange({ name: e.target.value })}
            aria-label="Soundscape name"
            className="h-9 w-full rounded-lg bg-transparent px-2 font-heading text-lg font-semibold outline-none hover:bg-white/5 focus:bg-white/5"
          />
          <div className="flex flex-wrap gap-1 px-1">
            {SCENE_CATEGORIES.map((c) => (
              <button
                key={c}
                onClick={() => onChange({ category: c })}
                className={cn("h-6 rounded-full border px-2.5 text-[11px]", scene.category === c ? "border-accent/60 bg-accent/15" : "border-line text-muted hover:text-fg")}
              >
                {c}
              </button>
            ))}
          </div>
          <div className="flex gap-2 px-1">
            <button onClick={onToggle} className="flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-medium text-neutral-900 hover:bg-white/90">
              <Icon name={playing ? "square" : "play"} size={12} /> {playing ? "Stop" : "Preview"}
            </button>
            <button onClick={onDelete} className="flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs text-rose-300 hover:bg-rose-500/10">
              <Icon name="trash-2" size={13} /> Delete
            </button>
          </div>
        </div>
      </div>

      <h3 className="mt-6 mb-2 text-xs font-medium tracking-wide text-muted uppercase">Layers</h3>
      <div className="space-y-1.5">
        {scene.layers.map((l) => (
          <div key={l.id} className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.03] px-3 py-2">
            <Icon name={LAYER_SOURCES[l.source]?.icon ?? "circle"} size={16} className={l.muted ? "text-muted" : "text-accent"} />
            <span className="w-32 truncate text-sm">{LAYER_SOURCES[l.source]?.label}</span>
            <Slider label="Layer volume" value={l.volume} onChange={(v) => onLayer(l.id, { volume: v })} className="flex-1" />
            <span className="w-8 text-right font-mono text-[10px] text-muted">{Math.round(l.volume * 100)}</span>
            <button aria-label={l.muted ? "Unmute" : "Mute"} onClick={() => onLayer(l.id, { muted: !l.muted })} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
              <Icon name={l.muted ? "volume-x" : "volume-2"} size={13} />
            </button>
            <button aria-label="Remove layer" onClick={() => onChange({ layers: scene.layers.filter((x) => x.id !== l.id) })} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-rose-300">
              <Icon name="x" size={13} />
            </button>
          </div>
        ))}
        {scene.layers.length === 0 && <p className="rounded-xl border border-dashed border-line p-4 text-center text-xs text-muted">Silence. Add a layer below.</p>}
      </div>

      <h3 className="mt-6 mb-2 text-xs font-medium tracking-wide text-muted uppercase">Add a layer</h3>
      <div className="space-y-3">
        {groups.map((g) => (
          <div key={g}>
            <div className="mb-1 text-[10px] text-muted">{g}</div>
            <div className="flex flex-wrap gap-1.5">
              {(Object.keys(LAYER_SOURCES) as LayerSource[])
                .filter((s) => LAYER_SOURCES[s].group === g)
                .map((s) => (
                  <button key={s} onClick={() => addLayer(s)} className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white/[0.03] px-2.5 text-xs hover:bg-white/10">
                    <Icon name={LAYER_SOURCES[s].icon} size={13} /> {LAYER_SOURCES[s].label}
                  </button>
                ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
