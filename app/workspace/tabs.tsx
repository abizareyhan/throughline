import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useSyncExternalStore } from "react";
import { useLocation, useNavigate } from "react-router";
import { toast } from "sonner";
import { useT } from "~/i18n/react";
import { useDocTitle } from "./contentLang";
import { useWorkspace } from "./context";
import { appendColumns, MAX_COLUMNS, panelIdsFromUrl, panelsHref } from "./trail";

/**
 * Workspace tabs. Each tab owns its own column trail (see panels.ts): the trail is how you follow
 * links inside one line of exploration, tabs keep several of those lines around at once.
 *
 * The URL describes only the active tab — /editor/:first?with=b,c&tab=<id> — so links, reloads and
 * Back/Forward keep working. A URL without `tab=` loads into the active tab (like typing an address
 * into a browser tab); an unknown `tab=` becomes a new tab. The tab list itself is saved per user
 * and world in `workspace_state.editorTabs`, so it follows you across devices (last write wins).
 */

export interface EditorTab {
  id: string;
  columns: string[];
  pinned?: boolean;
}

export interface TabsState {
  tabs: EditorTab[];
  activeId: string;
  /** Recently closed tabs, newest first, for "Reopen closed tab". */
  closed: EditorTab[];
}

export const MAX_TABS = 12;
const MAX_CLOSED = 10;
const SAVE_DELAY = 800;
/** Drag payload when a tab is dragged out of the tab strip. */
export const TAB_MIME = "application/x-tl-tab";
/** Shortcut labels (see the keyboard handler in TabsProvider). */
export const TAB_KEYS = { new: "⌥⇧ T", close: "⌥⇧ W", reopen: "⌥⇧ R", cycle: "⌥⇧ , / .", jump: "⌥ 1–9" };

const newTabId = () => Math.random().toString(36).slice(2, 10);
const sameColumns = (a: string[], b: string[]) => a.length === b.length && a.every((c, i) => c === b[i]);
/** Pinned tabs always sit at the start of the strip. */
const sortPinned = (tabs: EditorTab[]) => [...tabs.filter((t) => t.pinned), ...tabs.filter((t) => !t.pinned)];

function sanitizeTab(v: unknown): EditorTab | null {
  if (!v || typeof v !== "object") return null;
  const t = v as Record<string, unknown>;
  if (typeof t.id !== "string" || !t.id) return null;
  const columns = Array.isArray(t.columns) ? [...new Set(t.columns.filter((c): c is string => typeof c === "string" && !!c))].slice(0, MAX_COLUMNS) : [];
  return { id: t.id, columns, ...(t.pinned === true ? { pinned: true } : {}) };
}

function fromPersisted(v: unknown): TabsState {
  const raw = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const tabs: EditorTab[] = [];
  for (const item of Array.isArray(raw.tabs) ? raw.tabs : []) {
    const tab = sanitizeTab(item);
    if (tab && !tabs.some((t) => t.id === tab.id) && tabs.length < MAX_TABS) tabs.push(tab);
  }
  if (!tabs.length) tabs.push({ id: "main", columns: [] });
  const closed = (Array.isArray(raw.closed) ? raw.closed : [])
    .map(sanitizeTab)
    .filter((t): t is EditorTab => !!t && t.columns.length > 0)
    .slice(0, MAX_CLOSED);
  const activeId = typeof raw.activeId === "string" && tabs.some((t) => t.id === raw.activeId) ? raw.activeId : tabs[0].id;
  return { tabs: sortPinned(tabs), activeId, closed };
}

/** Carry query params that aren't part of the trail (e.g. `?settings=`) over to a rebuilt editor URL. */
function withExtras(href: string, from: URLSearchParams) {
  const rest = new URLSearchParams(from);
  rest.delete("with");
  rest.delete("tab");
  const qs = rest.toString();
  return qs ? `${href}${href.includes("?") ? "&" : "?"}${qs}` : href;
}

/**
 * Fold the current URL into the tab state. `redirect` is set when the URL should be rewritten in
 * place: a bare /editor restores the active tab, and a trail without `tab=` gets the active tab's id.
 */
export function reconcile(
  s: TabsState,
  base: string,
  pathname: string,
  search: string,
  exists: (id: string) => boolean = () => true,
): { state: TabsState; redirect: string | null } {
  if (!pathname.slice(base.length).startsWith("/editor")) return { state: s, redirect: null };
  const sp = new URLSearchParams(search);
  const tabParam = sp.get("tab");
  const ids = panelIdsFromUrl(base, pathname, search);
  const active = s.tabs.find((t) => t.id === s.activeId) ?? s.tabs[0];
  if (!tabParam && !ids.length) {
    return { state: s, redirect: withExtras(panelsHref(base, active.columns.filter(exists), active.id), sp) };
  }
  const target = tabParam ?? active.id;
  let tabs = s.tabs;
  if (!tabs.some((t) => t.id === target)) {
    const at = tabs.indexOf(active) + 1;
    tabs = sortPinned([...tabs.slice(0, at), { id: target, columns: [] }, ...tabs.slice(at)]);
  }
  if (!sameColumns(tabs.find((t) => t.id === target)!.columns, ids)) tabs = tabs.map((t) => (t.id === target ? { ...t, columns: ids } : t));
  const state = tabs === s.tabs && s.activeId === target ? s : { ...s, tabs, activeId: target };
  return { state, redirect: tabParam ? null : withExtras(panelsHref(base, ids, target), sp) };
}

function createStore(initial: TabsState) {
  let state = initial;
  const subs = new Set<() => void>();
  return {
    get: () => state,
    set: (next: TabsState) => {
      if (next === state) return;
      state = next;
      subs.forEach((f) => f());
    },
    subscribe: (f: () => void) => {
      subs.add(f);
      return () => void subs.delete(f);
    },
  };
}
type Store = ReturnType<typeof createStore>;

function isEditable(el: EventTarget | null) {
  const e = el as HTMLElement | null;
  return !!e && (e.isContentEditable || e.tagName === "INPUT" || e.tagName === "TEXTAREA" || e.tagName === "SELECT");
}

function useTabActions(store: Store) {
  const ws = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const t = useT();
  const live = useRef({ ws, location, navigate, t });
  live.current = { ws, location, navigate, t };

  return useMemo(() => {
    const inEditor = () => live.current.location.pathname.startsWith(`${live.current.ws.base}/editor`);
    const hrefOf = (tab: EditorTab) => panelsHref(live.current.ws.base, tab.columns, tab.id);
    const go = (tab: EditorTab, replace = false) => live.current.navigate(hrefOf(tab), { replace });
    /** New tabs open right after the active one (never inside the pinned group). */
    const insertAt = (s: TabsState, afterId = s.activeId) =>
      Math.max(s.tabs.findIndex((x) => x.id === afterId) + 1, s.tabs.filter((x) => x.pinned).length);
    const insert = (s: TabsState, tab: EditorTab, afterId?: string) => {
      const at = insertAt(s, afterId);
      return [...s.tabs.slice(0, at), tab, ...s.tabs.slice(at)];
    };
    const full = (s: TabsState) => {
      if (s.tabs.length < MAX_TABS) return false;
      toast.error(live.current.t("workspace.tabs.limit", { count: MAX_TABS }));
      return true;
    };
    const remember = (closed: EditorTab[], gone: EditorTab[]) =>
      [...gone.filter((x) => x.columns.length).map((x) => ({ id: x.id, columns: x.columns })), ...closed].slice(0, MAX_CLOSED);

    const actions = {
      hrefOf,
      /** Bring a tab to the front (restores its whole trail). */
      switchTo(id: string) {
        const s = store.get();
        const tab = s.tabs.find((x) => x.id === id);
        if (!tab || (tab.id === s.activeId && inEditor())) return;
        go(tab);
      },
      /** Open a new tab holding `columns` (an empty tab shows the quick-create grid). */
      newTab(columns: string[] = [], opts: { background?: boolean } = {}) {
        const s = store.get();
        if (full(s)) return null;
        const tab = { id: newTabId(), columns: columns.slice(0, MAX_COLUMNS) };
        store.set({ ...s, tabs: insert(s, tab) });
        if (!opts.background) go(tab);
        return tab.id;
      },
      openInNewTab(docId: string, opts: { background?: boolean } = {}) {
        return actions.newTab([docId], opts);
      },
      closeTab(id: string, opts: { force?: boolean } = {}) {
        const s = store.get();
        const at = s.tabs.findIndex((x) => x.id === id);
        if (at < 0) return;
        const tab = s.tabs[at];
        if (tab.pinned && !opts.force) return void toast(live.current.t("workspace.tabs.pinnedNoClose"));
        const closed = remember(s.closed, [tab]);
        let tabs = s.tabs.filter((x) => x.id !== id);
        if (id !== s.activeId) return store.set({ ...s, tabs, closed });
        if (!tabs.length) tabs = [{ id: newTabId(), columns: [] }];
        const next = tabs[Math.min(at, tabs.length - 1)];
        store.set({ tabs, activeId: next.id, closed });
        if (inEditor()) go(next, true);
      },
      /** Close every other unpinned tab. */
      closeOthers(id: string) {
        const s = store.get();
        const keep = s.tabs.filter((x) => x.id === id || x.pinned);
        if (keep.length === s.tabs.length) return;
        const activeKept = keep.some((x) => x.id === s.activeId);
        store.set({ tabs: keep, activeId: activeKept ? s.activeId : id, closed: remember(s.closed, s.tabs.filter((x) => !keep.includes(x)).reverse()) });
        if (!activeKept && inEditor()) go(keep.find((x) => x.id === id)!, true);
      },
      /** Close the unpinned tabs to the right of this one. */
      closeToRight(id: string) {
        const s = store.get();
        const at = s.tabs.findIndex((x) => x.id === id);
        const gone = s.tabs.filter((x, i) => i > at && !x.pinned);
        if (at < 0 || !gone.length) return;
        const tabs = s.tabs.filter((x) => !gone.includes(x));
        const activeKept = tabs.some((x) => x.id === s.activeId);
        store.set({ tabs, activeId: activeKept ? s.activeId : id, closed: remember(s.closed, [...gone].reverse()) });
        if (!activeKept && inEditor()) go(tabs.find((x) => x.id === id)!, true);
      },
      reopenClosed() {
        const s = store.get();
        const [tab, ...closed] = s.closed;
        if (!tab || full(s)) return;
        const next = { id: s.tabs.some((x) => x.id === tab.id) ? newTabId() : tab.id, columns: tab.columns };
        store.set({ ...s, tabs: insert(s, next), closed });
        go(next);
      },
      duplicateTab(id: string) {
        const s = store.get();
        const src = s.tabs.find((x) => x.id === id);
        if (!src || full(s)) return;
        const tab = { id: newTabId(), columns: [...src.columns] };
        store.set({ ...s, tabs: insert(s, tab, id) });
        go(tab);
      },
      togglePin(id: string) {
        const s = store.get();
        const at = s.tabs.findIndex((x) => x.id === id);
        if (at < 0) return;
        const tab = s.tabs[at];
        const rest = s.tabs.filter((x) => x.id !== id);
        const pinnedCount = rest.filter((x) => x.pinned).length;
        // Pinning moves the tab to the end of the pinned group; unpinning to just after it.
        const next = tab.pinned ? { id: tab.id, columns: tab.columns } : { ...tab, pinned: true };
        store.set({ ...s, tabs: [...rest.slice(0, pinnedCount), next, ...rest.slice(pinnedCount)] });
      },
      /** Drag-reorder in the strip; a tab can't cross between the pinned and unpinned groups. */
      moveTab(id: string, targetId: string, after: boolean) {
        const s = store.get();
        const tab = s.tabs.find((x) => x.id === id);
        if (!tab || id === targetId) return;
        const rest = s.tabs.filter((x) => x.id !== id);
        const at = rest.findIndex((x) => x.id === targetId);
        if (at < 0) return;
        const pos = after ? at + 1 : at;
        store.set({ ...s, tabs: sortPinned([...rest.slice(0, pos), tab, ...rest.slice(pos)]) });
      },
      /** Move a column (and everything opened from it) out of the active trail into its own tab. */
      splitToNewTab(docId: string) {
        const s = store.get();
        const active = s.tabs.find((x) => x.id === s.activeId);
        const at = active?.columns.indexOf(docId) ?? -1;
        if (!active || at <= 0 || full(s)) return;
        const tab = { id: newTabId(), columns: active.columns.slice(at) };
        const tabs = insert(s, tab).map((x) => (x.id === active.id ? { ...x, columns: active.columns.slice(0, at) } : x));
        store.set({ ...s, tabs });
        go(tab);
      },
      /** Open the active trail from `docId` onwards in a new tab, leaving this one as it is. */
      copyTrailToNewTab(docId: string, opts: { background?: boolean } = {}) {
        const s = store.get();
        const active = s.tabs.find((x) => x.id === s.activeId);
        const at = active?.columns.indexOf(docId) ?? -1;
        if (!active || at < 0) return;
        actions.newTab(active.columns.slice(at), opts);
      },
      /** Fold another tab's trail into the active one (drag a tab onto the columns). */
      mergeIntoActive(id: string) {
        const s = store.get();
        const src = s.tabs.find((x) => x.id === id);
        const active = s.tabs.find((x) => x.id === s.activeId);
        if (!src || !active || id === active.id) return;
        const merged = { ...active, columns: appendColumns(active.columns, src.columns) };
        store.set({ ...s, tabs: s.tabs.filter((x) => x.id !== id).map((x) => (x.id === active.id ? merged : x)) });
        go(merged);
      },
      /** Step to the previous/next tab, wrapping around. */
      cycle(dir: 1 | -1) {
        const s = store.get();
        if (s.tabs.length < 2) return;
        const at = s.tabs.findIndex((x) => x.id === s.activeId);
        actions.switchTo(s.tabs[(at + dir + s.tabs.length) % s.tabs.length].id);
      },
    };
    return actions;
  }, [store]);
}

export type TabActions = ReturnType<typeof useTabActions>;

type TabsCtx = { store: Store; actions: TabActions };
// Kept on globalThis so a hot update of this module in dev doesn't orphan the provider (as in context.tsx).
const Ctx: React.Context<TabsCtx | null> = ((globalThis as { __tlTabsCtx?: React.Context<TabsCtx | null> }).__tlTabsCtx ??= createContext<TabsCtx | null>(null));

export function TabsProvider({ children }: { children: React.ReactNode }) {
  const ws = useWorkspace();
  const location = useLocation();
  const navigate = useNavigate();
  const storeRef = useRef<Store | null>(null);
  storeRef.current ??= createStore(reconcile(fromPersisted(ws.workspaceState.editorTabs), ws.base, location.pathname, location.search).state);
  const store = storeRef.current;
  const actions = useTabActions(store);
  const docById = useRef(ws.docById);
  docById.current = ws.docById;

  // URL → state: the address bar always describes the active tab.
  useEffect(() => {
    const known = docById.current;
    const { state, redirect } = reconcile(store.get(), ws.base, location.pathname, location.search, (id) => !known.size || known.has(id));
    store.set(state);
    if (redirect && redirect !== location.pathname + location.search) navigate(redirect, { replace: true });
  }, [location.pathname, location.search, ws.base, store, navigate]);

  // Deleted or archived documents drop out of background tabs (the active trail handles its own).
  useEffect(() => {
    if (!ws.docById.size) return;
    const s = store.get();
    const prune = (tab: EditorTab) => {
      const columns = tab.columns.filter((c) => ws.docById.has(c));
      return columns.length === tab.columns.length ? tab : { ...tab, columns };
    };
    const tabs = s.tabs.flatMap((tab) => {
      if (tab.id === s.activeId) return [tab];
      const next = prune(tab);
      return next.columns.length || !tab.columns.length ? [next] : [];
    });
    const closed = s.closed.map(prune).filter((x) => x.columns.length);
    const changed = tabs.length !== s.tabs.length || tabs.some((x, i) => x !== s.tabs[i]) || closed.length !== s.closed.length || closed.some((x, i) => x !== s.closed[i]);
    if (changed) store.set({ ...s, tabs, closed });
  }, [ws.docById, store]);

  // Save the tab list (debounced; flushed when the page goes away).
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    let pending = false;
    const save = () => {
      pending = false;
      const { tabs, activeId, closed } = store.get();
      void fetch(`/api/worlds/${ws.world.id}/workspace`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ state: { editorTabs: { tabs, activeId, closed } } }),
        keepalive: true,
      }).catch(() => {});
    };
    const flush = () => {
      clearTimeout(timer);
      if (pending) save();
    };
    const unsubscribe = store.subscribe(() => {
      pending = true;
      clearTimeout(timer);
      timer = setTimeout(save, SAVE_DELAY);
    });
    window.addEventListener("pagehide", flush);
    return () => {
      flush();
      unsubscribe();
      window.removeEventListener("pagehide", flush);
    };
  }, [store, ws.world.id]);

  // Keyboard: ⌥⇧T new · ⌥⇧W close · ⌥⇧R reopen · ⌥⇧, / ⌥⇧. previous/next · ⌥1–9 jump.
  // Browsers keep ⌘T/⌘W/⌃Tab for themselves; the installed app gets those as well.
  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone), (display-mode: window-controls-overlay)").matches;
    const mac = /Mac|iPhone|iPad/.test(navigator.platform);
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented) return;
      const alt = e.altKey && !e.metaKey && !e.ctrlKey;
      const mod = standalone && (e.metaKey || e.ctrlKey) && !e.altKey;
      const s = store.get();
      let act: (() => void) | null = null;
      if ((alt && e.shiftKey && e.code === "KeyT") || (mod && !e.shiftKey && e.code === "KeyT")) act = () => actions.newTab();
      else if ((alt && e.shiftKey && e.code === "KeyW") || (mod && !e.shiftKey && e.code === "KeyW")) act = () => actions.closeTab(s.activeId);
      else if ((alt && e.shiftKey && e.code === "KeyR") || (mod && e.shiftKey && e.code === "KeyT")) act = () => actions.reopenClosed();
      else if (alt && e.shiftKey && (e.code === "Comma" || e.code === "Period")) act = () => actions.cycle(e.code === "Comma" ? -1 : 1);
      else if (standalone && e.ctrlKey && !e.altKey && e.code === "Tab") act = () => actions.cycle(e.shiftKey ? -1 : 1);
      else if ((alt || mod) && !e.shiftKey && /^Digit[1-9]$/.test(e.code)) {
        // ⌥+digit types ¡ ™ £ • … on a Mac keyboard, so leave it alone while typing there.
        if (alt && mac && isEditable(e.target)) return;
        const n = Number(e.code.slice(5));
        const tab = n === 9 ? s.tabs.at(-1) : s.tabs[n - 1];
        if (tab) act = () => actions.switchTo(tab.id);
      }
      if (!act) return;
      e.preventDefault();
      act();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [store, actions]);

  const value = useMemo(() => ({ store, actions }), [store, actions]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useTabs() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTabs must be used inside the world workspace");
  const state = useSyncExternalStore(ctx.store.subscribe, ctx.store.get, ctx.store.get);
  const active = state.tabs.find((t) => t.id === state.activeId) ?? state.tabs[0];
  return { ...state, active, ...ctx.actions };
}

/** A tab is named after the newest column in its trail. */
export function useTabTitle() {
  const ws = useWorkspace();
  const titleOf = useDocTitle();
  const t = useT();
  return useCallback(
    (tab: EditorTab) => {
      const doc = ws.docById.get(tab.columns.at(-1) ?? "");
      return doc ? titleOf(doc) : t("workspace.tabs.untitled");
    },
    [ws.docById, titleOf, t],
  );
}
