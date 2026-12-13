// Temporal mode for the current world: settings + the chronological period index (app/lib/epochs.ts).
import { useMemo } from "react";
import { epochIndex } from "~/lib/epochs";
import type { TemporalGranularity } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";

export function useTemporal() {
  const ws = useWorkspace();
  const cfg = ws.world.preferences?.temporal;
  const index = useMemo(() => epochIndex(ws.epochs ?? []), [ws.epochs]);
  const enabled = !!cfg?.enabled;
  return {
    enabled,
    granularity: (cfg?.granularity ?? "year") as TemporalGranularity,
    index,
    /** Chronological. */
    epochs: index.list,
    /** Temporal mode is on and there is at least one period to tie things to. */
    active: enabled && index.list.length > 0,
  };
}

export type Temporal = ReturnType<typeof useTemporal>;
