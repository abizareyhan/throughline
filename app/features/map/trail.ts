// Nested-map breadcrumbs: remembers the maps a user came through (session) or finds parents via
// `submap` backlinks. Shared by the image / indoor editor and the real-world editor.
import { useEffect, useState } from "react";

const trailKey = (id: string) => `lf:maptrail:${id}`;

function readTrail(id: string): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(trailKey(id)) ?? "[]");
    return Array.isArray(v) ? v.filter((x) => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function pushTrail(parentId: string, childId: string) {
  try {
    const t = [...readTrail(parentId).filter((x) => x !== childId), parentId].slice(-6);
    sessionStorage.setItem(trailKey(childId), JSON.stringify(t));
  } catch {
    /* ignore */
  }
}

/** Ancestor maps: the trail we navigated through, else parents found via `submap` backlinks. */
export function useMapTrail(docId: string, worldId: string, enabled: boolean) {
  const [trail, setTrail] = useState<string[]>([]);
  useEffect(() => {
    if (!enabled) return;
    const stored = readTrail(docId);
    if (stored.length) return void setTrail(stored);
    let alive = true;
    (async () => {
      const chain: string[] = [];
      let cur = docId;
      for (let i = 0; i < 4; i++) {
        const res = await fetch(`/api/worlds/${worldId}/backlinks/${cur}`)
          .then((r) => (r.ok ? r.json() : null))
          .catch(() => null);
        const parent = res?.incoming?.find((l: any) => l.originKind === "map" && l.label === "submap" && l.originId !== docId && !chain.includes(l.originId));
        if (!parent) break;
        chain.unshift(parent.originId);
        cur = parent.originId;
      }
      if (alive) setTrail(chain);
    })();
    return () => {
      alive = false;
    };
  }, [docId, worldId, enabled]);
  return trail;
}
