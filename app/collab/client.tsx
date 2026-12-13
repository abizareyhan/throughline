// Client-side Yjs document sync over HTTP (no separate WebSocket collab server required).
import { useCallback, useEffect, useMemo, useReducer, useState } from "react";
import * as Y from "yjs";

export interface CollabUser {
  id: string;
  name: string;
  color: string;
}

export class LocalAwareness {
  readonly clientID: number;
  private states = new Map<number, Record<string, any>>();
  private listeners = new Map<string, Set<(...args: any[]) => void>>();

  constructor(clientID: number) {
    this.clientID = clientID;
    this.states.set(clientID, {});
  }

  getStates() {
    return this.states;
  }

  getLocalState() {
    return this.states.get(this.clientID) ?? null;
  }

  setLocalState(state: Record<string, any> | null) {
    if (state === null) this.states.delete(this.clientID);
    else this.states.set(this.clientID, state);
    this.emit("change");
  }

  setLocalStateField(field: string, value: unknown) {
    const cur = { ...(this.states.get(this.clientID) ?? {}) };
    cur[field] = value;
    this.states.set(this.clientID, cur);
    this.emit("change");
  }

  on(event: string, fn: (...args: any[]) => void) {
    let set = this.listeners.get(event);
    if (!set) {
      set = new Set();
      this.listeners.set(event, set);
    }
    set.add(fn);
  }

  off(event: string, fn: (...args: any[]) => void) {
    this.listeners.get(event)?.delete(fn);
  }

  private emit(event: string) {
    for (const fn of this.listeners.get(event) ?? []) fn();
  }
}

export class HttpDocProvider {
  readonly awareness: LocalAwareness;

  constructor(ydoc: Y.Doc) {
    this.awareness = new LocalAwareness(ydoc.clientID);
  }

  setAwarenessField(field: string, value: unknown) {
    this.awareness.setLocalStateField(field, value);
  }
}

export interface CollabHandle {
  docId: string;
  ydoc: Y.Doc;
  provider: HttpDocProvider;
  synced: boolean;
  status: "connecting" | "connected" | "disconnected";
  error: string | null;
  readOnly: boolean;
  /** title, aliases, properties, coverUrl, typeId, icon, hidden */
  meta: Y.Map<any>;
  /** structured document data (collections are nested Y.Maps) */
  data: Y.Map<any>;
  user: CollabUser;
}

/**
 * Loads a document's Yjs state over HTTP and persists local edits back to Postgres.
 * Returns null during SSR and until the initial fetch completes on the client.
 */
export function useCollabDoc(
  docId: string,
  opts: { url?: string; token: string; user: CollabUser; readOnly?: boolean },
): CollabHandle | null {
  const [conn, setConn] = useState<{ docId: string; ydoc: Y.Doc; provider: HttpDocProvider } | null>(null);
  const [synced, setSynced] = useState(false);
  const [status, setStatus] = useState<CollabHandle["status"]>("connecting");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const ydoc = new Y.Doc();
    const provider = new HttpDocProvider(ydoc);
    provider.setAwarenessField("user", opts.user);
    setSynced(false);
    setStatus("connecting");
    setError(null);

    const qs = opts.token.startsWith("share:") ? `?token=${encodeURIComponent(opts.token)}` : "";
    const endpoint = `/api/docs/${encodeURIComponent(docId)}/yjs${qs}`;
    let cancelled = false;
    let dirty = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    let saving = false;

    const flush = async (keepalive = false) => {
      if (opts.readOnly || !dirty || saving) return;
      dirty = false;
      saving = true;
      try {
        const state = Y.encodeStateAsUpdate(ydoc);
        const res = await fetch(endpoint, {
          method: "POST",
          headers: { "content-type": "application/octet-stream" },
          body: state as unknown as BodyInit,
          keepalive,
        });
        if (!res.ok) throw new Error(`Save failed (${res.status})`);
      } catch (err) {
        dirty = true;
        if (!cancelled) console.error("[doc-sync]", err);
      } finally {
        saving = false;
        if (dirty && !cancelled && !keepalive) scheduleSave();
      }
    };

    const scheduleSave = () => {
      if (opts.readOnly) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        timer = null;
        void flush(false);
      }, 1800);
    };

    const onUpdate = (_update: Uint8Array, origin: unknown) => {
      if (origin === "remote" || opts.readOnly) return;
      dirty = true;
      scheduleSave();
    };
    ydoc.on("update", onUpdate);

    const onPageHide = () => {
      if (dirty) void flush(true);
    };
    window.addEventListener("pagehide", onPageHide);

    setConn({ docId, ydoc, provider });

    fetch(endpoint)
      .then(async (res) => {
        if (!res.ok) throw new Error(res.status === 403 ? "Access denied" : `Load failed (${res.status})`);
        return new Uint8Array(await res.arrayBuffer());
      })
      .then((bytes) => {
        if (cancelled) return;
        if (bytes.byteLength > 0) Y.applyUpdate(ydoc, bytes, "remote");
        setSynced(true);
        setStatus("connected");
      })
      .catch((err) => {
        if (cancelled) return;
        setError(err instanceof Error ? err.message : "Failed to load document");
        setStatus("disconnected");
      });

    return () => {
      cancelled = true;
      window.removeEventListener("pagehide", onPageHide);
      ydoc.off("update", onUpdate);
      if (timer) clearTimeout(timer);
      if (dirty) void flush(true);
      ydoc.destroy();
      setConn(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, opts.token, opts.readOnly]);

  return useMemo(() => {
    if (!conn || conn.docId !== docId) return null;
    return {
      docId,
      ydoc: conn.ydoc,
      provider: conn.provider,
      synced,
      status,
      error,
      readOnly: !!opts.readOnly,
      meta: conn.ydoc.getMap("meta"),
      data: conn.ydoc.getMap("data"),
      user: opts.user,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conn, docId, synced, status, error, opts.readOnly]);
}

/** Re-render when a Y type changes. */
export function useYObserve(type: Y.AbstractType<any> | null | undefined, deep = false) {
  const [version, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!type) return;
    const h = () => bump();
    if (deep) type.observeDeep(h);
    else type.observe(h);
    return () => (deep ? type.unobserveDeep(h) : type.unobserve(h));
  }, [type, deep]);
  return version;
}

/** A single key of a Y.Map as React state. */
export function useYMapValue<T>(map: Y.Map<any> | null | undefined, key: string, fallback: T): [T, (v: T) => void] {
  useYObserve(map);
  const raw = map?.get(key);
  const value = (raw !== undefined ? raw : fallback) as T;
  const set = useCallback((v: T) => map?.set(key, v), [map, key]);
  return [value, set];
}

/**
 * A collection (nested Y.Map<id, item>) under `collab.data[key]`.
 * Items are plain objects; `update` replaces the item with a merged copy.
 */
export function useYCollection<T extends { id: string }>(collab: CollabHandle | null, key: string) {
  const data = collab?.data;
  useYObserve(data); // in case the collection map is created later
  let col = data?.get(key) as Y.Map<T> | undefined;
  if (!(col instanceof Y.Map)) col = undefined;

  useEffect(() => {
    if (collab && collab.synced && !collab.readOnly && !(collab.data.get(key) instanceof Y.Map)) {
      collab.data.set(key, new Y.Map());
    }
  }, [collab, key]);

  const version = useYObserve(col);
  const items = useMemo(() => (col ? [...col.values()] : []), [col, version]);
  const byId = useMemo(() => Object.fromEntries(items.map((i) => [i.id, i])) as Record<string, T>, [items]);

  const set = useCallback((item: T) => col?.set(item.id, item), [col]);
  const update = useCallback(
    (id: string, patch: Partial<T> | ((prev: T) => Partial<T>)) => {
      const prev = col?.get(id);
      if (!prev || !col) return;
      const p = typeof patch === "function" ? patch(prev) : patch;
      col.set(id, { ...prev, ...p });
    },
    [col],
  );
  const remove = useCallback((id: string) => col?.delete(id), [col]);
  const transact = useCallback((fn: () => void) => (collab ? collab.ydoc.transact(fn) : fn()), [collab]);

  return { items, byId, set, update, remove, transact, ymap: col ?? null };
}

/** Undo/redo over a set of Y types (for structured editors). */
export function useYUndo(collab: CollabHandle | null, keys: string[]) {
  const [manager, setManager] = useState<Y.UndoManager | null>(null);
  const [, bump] = useReducer((x: number) => x + 1, 0);
  useEffect(() => {
    if (!collab?.synced) return;
    const scopes = keys.map((k) => collab.data.get(k)).filter((t): t is Y.Map<any> => t instanceof Y.Map);
    if (!scopes.length) return;
    const um = new Y.UndoManager([...scopes, collab.data], { captureTimeout: 400 });
    const h = () => bump();
    um.on("stack-item-added", h);
    um.on("stack-item-popped", h);
    setManager(um);
    return () => um.destroy();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [collab?.synced, collab?.ydoc, keys.join(",")]);
  return {
    undo: () => manager?.undo(),
    redo: () => manager?.redo(),
    canUndo: (manager?.undoStack.length ?? 0) > 0,
    canRedo: (manager?.redoStack.length ?? 0) > 0,
  };
}

export interface PresenceState {
  clientId: number;
  user?: CollabUser;
  [field: string]: any;
}

/** Awareness states of everyone in the document (including self, flagged by `isSelf`). */
export function usePresence(collab: CollabHandle | null) {
  const [states, setStates] = useState<Array<PresenceState & { isSelf: boolean }>>([]);
  useEffect(() => {
    const awareness = collab?.provider.awareness;
    if (!awareness) return;
    const read = () =>
      setStates(
        [...awareness.getStates().entries()].map(([clientId, s]) => ({ clientId, ...(s as object), isSelf: clientId === awareness.clientID })),
      );
    read();
    awareness.on("change", read);
    return () => awareness.off("change", read);
  }, [collab?.provider]);
  const setLocal = useCallback((field: string, value: unknown) => collab?.provider.setAwarenessField(field, value), [collab?.provider]);
  return { states, others: states.filter((s) => !s.isSelf && s.user), setLocal };
}
