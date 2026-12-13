import { useCallback, useMemo } from "react";
import type { DocSummary, TypeSummary } from "~/lib/types";
import { useWorkspace } from "./context";

/**
 * Where a folder's default card type came from:
 * - `explicit`  — set by hand (folder context menu → "New cards here are…")
 * - `derived`   — inferred from the cards the folder already holds
 * - `inherited` — resolved from an ancestor folder the same way
 */
export type DefaultTypeSource = "explicit" | "derived" | "inherited";

export interface ResolvedDefaultType {
  type: TypeSummary | null;
  source: DefaultTypeSource | null;
}

const NONE: ResolvedDefaultType = { type: null, source: null };

/** A folder's contents have to lean this heavily towards one type before we assume it. */
const DERIVE_RATIO = 0.6;

/** Most common type among these cards, when they lean clearly enough one way. */
function dominantType(docs: DocSummary[]): string | null {
  const counts = new Map<string, number>();
  for (const d of docs) if (d.kind === "card" && d.typeId) counts.set(d.typeId, (counts.get(d.typeId) ?? 0) + 1);
  const total = [...counts.values()].reduce((a, b) => a + b, 0);
  if (!total) return null;
  const [topId, topN] = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return topN / total >= DERIVE_RATIO ? topId : null;
}

/**
 * The type a new card in this folder should be, with no questions asked.
 * Explicit choice wins; otherwise we read it off the folder's contents, then its ancestors.
 * Existing worlds get this for free — a folder full of Characters makes Characters.
 */
export function useFolderDefaultType() {
  const ws = useWorkspace();

  const docsByFolder = useMemo(() => {
    const m = new Map<string, DocSummary[]>();
    for (const d of ws.docs) if (d.folderId) m.set(d.folderId, [...(m.get(d.folderId) ?? []), d]);
    return m;
  }, [ws.docs]);

  const folderById = useMemo(() => new Map(ws.folders.map((f) => [f.id, f])), [ws.folders]);

  return useCallback(
    (folderId: string | null | undefined): ResolvedDefaultType => {
      if (!folderId) return NONE;
      const seen = new Set<string>();
      let id: string | null | undefined = folderId;
      let depth = 0;

      while (id && !seen.has(id)) {
        seen.add(id);
        const folder = folderById.get(id);
        if (!folder) return NONE;

        const explicit = folder.defaultTypeId ? ws.typeById.get(folder.defaultTypeId) : undefined;
        if (explicit) return { type: explicit, source: depth === 0 ? "explicit" : "inherited" };

        const derivedId = dominantType(docsByFolder.get(id) ?? []);
        const derived = derivedId ? ws.typeById.get(derivedId) : undefined;
        if (derived) return { type: derived, source: depth === 0 ? "derived" : "inherited" };

        id = folder.parentId;
        depth++;
      }
      return NONE;
    },
    [folderById, docsByFolder, ws.typeById],
  );
}

/**
 * Types ordered by how likely you are to want them right here, right now:
 * the folder's default, then what the folder already holds, then what you touched
 * recently across the world, then everything else.
 */
export function useRankedTypes() {
  const ws = useWorkspace();
  const defaultType = useFolderDefaultType();

  const recentTypeIds = useMemo(() => {
    const ids: string[] = [];
    for (const docId of ws.recentDocIds) {
      const d = ws.docById.get(docId);
      if (d?.kind === "card" && d.typeId && !ids.includes(d.typeId)) ids.push(d.typeId);
    }
    return ids;
  }, [ws.recentDocIds, ws.docById]);

  const docsByFolder = useMemo(() => {
    const m = new Map<string, DocSummary[]>();
    for (const d of ws.docs) if (d.folderId) m.set(d.folderId, [...(m.get(d.folderId) ?? []), d]);
    return m;
  }, [ws.docs]);

  return useCallback(
    (folderId: string | null | undefined): TypeSummary[] => {
      const out: TypeSummary[] = [];
      const push = (t: TypeSummary | null | undefined) => {
        if (t && !out.some((x) => x.id === t.id)) out.push(t);
      };

      push(defaultType(folderId).type);

      // What this folder already holds, most-used first.
      const counts = new Map<string, number>();
      for (const d of docsByFolder.get(folderId ?? "") ?? []) {
        if (d.kind === "card" && d.typeId) counts.set(d.typeId, (counts.get(d.typeId) ?? 0) + 1);
      }
      for (const [id] of [...counts.entries()].sort((a, b) => b[1] - a[1])) push(ws.typeById.get(id));

      for (const id of recentTypeIds) push(ws.typeById.get(id));
      for (const t of ws.types) push(t);
      return out;
    },
    [defaultType, docsByFolder, recentTypeIds, ws.typeById, ws.types],
  );
}

/**
 * How well `needle` matches `haystack`, or 0 for no match at all. Higher is better, so that
 * "nat" puts "Faction › Nation" above "Event › Battle" — which a plain subsequence test does not.
 */
export function matchScore(haystack: string, needle: string): number {
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase().trim();
  if (!n) return 1;
  if (h.startsWith(n)) return 4;
  if (h.split(/[^a-z0-9]+/).some((w) => w.startsWith(n))) return 3;
  if (h.includes(n)) return 2;
  // Last resort: the letters appear in order ("hka" → "House Karr").
  let i = 0;
  for (const ch of h) if (ch === n[i] && ++i === n.length) return 1;
  return 0;
}

/** "Noble" under "Character" reads better as "Character › Noble" in a flat list. */
export function useTypeCrumb() {
  const ws = useWorkspace();
  return useCallback(
    (t: TypeSummary) => {
      const parent = t.parentId ? ws.typeById.get(t.parentId) : null;
      return parent ? `${parent.name} › ${t.name}` : t.name;
    },
    [ws.typeById],
  );
}
