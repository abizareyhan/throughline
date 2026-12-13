// Pure URL helpers for column trails, shared by the panel hooks (panels.ts) and the tab store (tabs.tsx).

export const MAX_COLUMNS = 6;

/** Editor URL for a column stack: /editor/:first?with=b,c&tab=t */
export function panelsHref(base: string, list: string[], tabId?: string | null) {
  const uniq = [...new Set(list)].slice(0, MAX_COLUMNS);
  const sp = new URLSearchParams();
  if (uniq.length > 1) sp.set("with", uniq.slice(1).join(","));
  if (tabId) sp.set("tab", tabId);
  const qs = sp.toString().replaceAll("%2C", ",");
  return `${base}/editor${uniq.length ? `/${uniq[0]}` : ""}${qs ? `?${qs}` : ""}`;
}

/** Columns open in a workspace URL (empty when not in the World Editor). */
export function panelIdsFromUrl(base: string, pathname: string, search: string) {
  const m = pathname.slice(base.length).match(/^\/editor\/([^/?]+)/);
  if (!m) return [];
  const withIds = (new URLSearchParams(search).get("with") ?? "").split(",").filter(Boolean);
  return [m[1], ...withIds.filter((i) => i !== m[1])].slice(0, MAX_COLUMNS);
}

/**
 * Push a column onto the stack. Re-opening something already in the trail walks *back* to it
 * rather than duplicating it; past the column limit the oldest column falls off the left.
 */
export function pushColumn(ids: string[], id: string) {
  if (!ids.length) return [id];
  const at = ids.indexOf(id);
  if (at >= 0) return ids.slice(0, at + 1);
  const next = [...ids, id];
  return next.length > MAX_COLUMNS ? next.slice(-MAX_COLUMNS) : next;
}

/** Append another trail's columns (skipping ones already open); the oldest fall off past the limit. */
export function appendColumns(ids: string[], more: string[]) {
  const next = [...ids, ...more.filter((id) => !ids.includes(id))];
  return next.length > MAX_COLUMNS ? next.slice(-MAX_COLUMNS) : next;
}
