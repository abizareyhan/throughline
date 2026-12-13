// React hook that keeps a set of synthesized layers in sync with a scene (local playback only).
import { useCallback, useEffect, useRef, useState } from "react";
import type { SceneLayer } from "./library";
import { AudioEngine, type LayerHandle, type LayerSource, type PadSource } from "./synth";

export function useAmbience() {
  const layers = useRef(new Map<string, { source: LayerSource; handle: LayerHandle }>());
  const started = useRef(false);
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [master, setMasterState] = useState(0.8);

  /** Start/stop/re-level layers so they match `sceneLayers`. */
  const apply = useCallback((sceneLayers: SceneLayer[], overrides?: Record<string, number>) => {
    const engine = AudioEngine.get();
    started.current = true;
    const want = new Map(sceneLayers.map((l) => [l.id, l]));
    for (const [id, cur] of layers.current) {
      const l = want.get(id);
      if (!l || l.source !== cur.source) {
        cur.handle.stop();
        layers.current.delete(id);
      }
    }
    for (const l of sceneLayers) {
      const vol = l.muted ? 0 : (overrides?.[l.id] ?? l.volume);
      const cur = layers.current.get(l.id);
      if (cur) cur.handle.setVolume(vol);
      else layers.current.set(l.id, { source: l.source, handle: engine.startLayer(l.source, vol) });
    }
  }, []);

  const play = useCallback(
    (scene: { id: string; layers: SceneLayer[] }, overrides?: Record<string, number>) => {
      if (playingId !== scene.id) {
        layers.current.forEach((l) => l.handle.stop());
        layers.current.clear();
      }
      apply(scene.layers, overrides);
      setPlayingId(scene.id);
    },
    [apply, playingId],
  );

  const stop = useCallback(() => {
    layers.current.forEach((l) => l.handle.stop());
    layers.current.clear();
    setPlayingId(null);
  }, []);

  const setMaster = useCallback((v: number) => {
    setMasterState(v);
    if (started.current) AudioEngine.get().setMasterVolume(v);
  }, []);

  const pad = useCallback((source: PadSource, volume = 0.8) => {
    started.current = true;
    AudioEngine.get().playPad(source, volume);
  }, []);

  useEffect(
    () => () => {
      layers.current.forEach((l) => l.handle.stop(0.3));
      layers.current.clear();
    },
    [],
  );

  return { playingId, play, stop, apply, master, setMaster, pad };
}
