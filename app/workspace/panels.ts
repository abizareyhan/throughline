import { useCallback } from "react";
import { useLocation, useNavigate, useParams, useSearchParams } from "react-router";
import { useWorkspace } from "./context";
import { useTabs } from "./tabs";
import { MAX_COLUMNS, panelIdsFromUrl, panelsHref, pushColumn } from "./trail";

export { MAX_COLUMNS, panelIdsFromUrl, panelsHref, pushColumn };

/**
 * Throughline navigates a world as a **column stack** (a trail) inside each workspace tab.
 *
 * Following a link inside a document pushes that document as a new column to the right; the trail
 * you walked stays on screen and scrollable, so "this character → their faction → its city" reads
 * as a visible chain. Picking something from the sidebar starts a fresh trail in the current tab;
 * tabs (tabs.tsx) keep several trails around at once, each with its own columns.
 *
 * URL: /worlds/:worldId/editor/:firstId?with=idB,idC&tab=t — the active tab's trail, shareable and restorable.
 */
export function usePanels() {
  const ws = useWorkspace();
  const { activeId } = useTabs();
  const { docId } = useParams();
  const [sp] = useSearchParams();
  const navigate = useNavigate();
  const withIds = (sp.get("with") ?? "").split(",").filter(Boolean);
  const ids = docId ? [docId, ...withIds.filter((i) => i !== docId)].slice(0, MAX_COLUMNS) : [];
  const tabId = sp.get("tab") ?? activeId;

  const hrefFor = useCallback((list: string[]) => panelsHref(ws.base, list, tabId), [ws.base, tabId]);

  return {
    ids,
    hrefFor,
    /** Follow a link: push the document as a new column to the right of the trail. */
    open: (id: string, opts?: { replace?: boolean }) => {
      if (opts?.replace || !ids.length) return navigate(hrefFor([id]));
      if (ids[ids.length - 1] === id) return;
      navigate(hrefFor(pushColumn(ids, id)));
    },
    /** Start a fresh trail at this document in the current tab (sidebar, search, command palette). */
    openRoot: (id: string) => navigate(hrefFor([id])),
    /** Walk back to a column already in the trail, dropping everything to its right. */
    truncateTo: (id: string) => {
      const at = ids.indexOf(id);
      if (at < 0) return;
      navigate(hrefFor(ids.slice(0, at + 1)));
    },
    /** Close a column and everything opened from it. */
    close: (id: string) => {
      const at = ids.indexOf(id);
      navigate(hrefFor(at < 0 ? ids : ids.slice(0, at)));
    },
  };
}

/** The active tab's trail, readable from anywhere under the workspace layout (the tab row included). */
export function useTrail() {
  const ws = useWorkspace();
  const location = useLocation();
  return panelIdsFromUrl(ws.base, location.pathname, location.search);
}
