// World-level relationship types (persisted via /api/worlds/:worldId/relationships).
// A tiny shared store per world so every open tree panel sees creates/edits immediately.
import { useCallback, useEffect, useMemo, useSyncExternalStore } from "react";
import { useWorkspace } from "~/workspace/context";

export type LineStyle = "solid" | "dashed" | "dotted";

export interface RelationshipType {
  id: string;
  name: string;
  inverseName: string | null;
  icon: string;
  color: string;
  lineStyle: LineStyle;
}

interface Store {
  list: RelationshipType[];
  loaded: boolean;
  loading: boolean;
  listeners: Set<() => void>;
}

const stores = new Map<string, Store>();
const byName = (a: RelationshipType, b: RelationshipType) => a.name.localeCompare(b.name);

function storeFor(worldId: string, initial: RelationshipType[]) {
  let s = stores.get(worldId);
  if (!s) {
    s = { list: [...initial].sort(byName), loaded: false, loading: false, listeners: new Set() };
    stores.set(worldId, s);
  }
  return s;
}

const emit = (s: Store) => s.listeners.forEach((l) => l());

type RawRelationship = { id: string } & Partial<Omit<RelationshipType, "id" | "lineStyle">> & { lineStyle?: string | null };

const normalise = (r: RawRelationship): RelationshipType => ({
  id: r.id,
  name: r.name ?? "Related",
  inverseName: r.inverseName ?? null,
  icon: r.icon ?? "link",
  color: r.color ?? "#94a3b8",
  lineStyle: (["solid", "dashed", "dotted"].includes(String(r.lineStyle)) ? r.lineStyle : "solid") as LineStyle,
});

export function useRelationshipTypes() {
  const ws = useWorkspace();
  const worldId = ws.world.id;
  const store = storeFor(worldId, (ws.relationshipTypes ?? []).map(normalise));

  const subscribe = useCallback(
    (cb: () => void) => {
      store.listeners.add(cb);
      return () => store.listeners.delete(cb);
    },
    [store],
  );
  const list = useSyncExternalStore(subscribe, () => store.list, () => store.list);

  const refresh = useCallback(async () => {
    if (store.loading) return;
    store.loading = true;
    try {
      const res = await fetch(`/api/worlds/${worldId}/relationships`);
      if (res.ok) {
        const d = await res.json();
        store.list = ((d.relationships ?? []) as RelationshipType[]).map(normalise).sort(byName);
        store.loaded = true;
        emit(store);
      }
    } finally {
      store.loading = false;
    }
  }, [store, worldId]);

  useEffect(() => {
    if (!store.loaded) refresh();
  }, [store, refresh]);

  const create = useCallback(
    async (t: Omit<RelationshipType, "id">) => {
      const { id } = await ws.api<{ id: string }>("relationships", { body: t });
      const created = normalise({ ...t, id });
      store.list = [...store.list, created].sort(byName);
      emit(store);
      ws.revalidate();
      return created;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, ws.api],
  );

  const update = useCallback(
    async (id: string, patch: Partial<Omit<RelationshipType, "id">>) => {
      const prev = store.list;
      store.list = store.list.map((r) => (r.id === id ? normalise({ ...r, ...patch }) : r)).sort(byName);
      emit(store);
      try {
        await ws.api("relationships", { method: "PATCH", body: { id, ...patch } });
        ws.revalidate();
      } catch {
        store.list = prev;
        emit(store);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, ws.api],
  );

  const remove = useCallback(
    async (id: string) => {
      const prev = store.list;
      store.list = store.list.filter((r) => r.id !== id);
      emit(store);
      try {
        await ws.api("relationships", { method: "DELETE", body: { id } });
        ws.revalidate();
      } catch {
        store.list = prev;
        emit(store);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [store, ws.api],
  );

  const byId = useMemo(() => Object.fromEntries(list.map((r) => [r.id, r])) as Record<string, RelationshipType>, [list]);
  return { list, byId, create, update, remove, refresh, canEdit: ws.canEdit };
}
