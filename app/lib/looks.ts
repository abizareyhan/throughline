// Looks: a card's cover images (stored as `meta.appearances`, the name predates the UI). One look is
// the primary — mirrored into `coverUrl`, which lists, links and search use — and in temporal worlds
// "By period" rules (`meta.coverTemporal`) pick the look shown from a period or date onwards.
// Shared by the card editor, the wiki, the graph / canvas / tree and the MCP tools.
import { valueAt, type EpochIndex } from "./epochs";
import type { CardAppearance, CoverLooksDisplay, TemporalValue } from "./types";

export interface LooksSource {
  coverUrl?: string | null;
  coverFocus?: { x: number; y: number } | null;
  appearances?: CardAppearance[] | null;
  coverTemporal?: TemporalValue[] | null;
}

/** Id of the look synthesised for older cards that only have a `coverUrl`. */
export const LEGACY_LOOK_ID = "cover";

type LegacyLook = CardAppearance & { epochId?: string | null; shape?: unknown; note?: unknown };

/** A card's looks, primary first-class: older cards with only a cover get it as their single look. */
export function looksOf(src: LooksSource): CardAppearance[] {
  const list = (src.appearances ?? []).filter((a): a is CardAppearance => !!a?.url && !!a.id).map(clean);
  if (list.length) return list.some((a) => a.isDefault) ? list : list.map((a, i) => ({ ...a, isDefault: i === 0 }));
  return src.coverUrl ? [{ id: LEGACY_LOOK_ID, url: src.coverUrl, label: "", isDefault: true, focus: src.coverFocus ?? null }] : [];
}

export function primaryLook(looks: CardAppearance[]): CardAppearance | null {
  return looks.find((a) => a.isDefault) ?? looks[0] ?? null;
}

/** "By period" rules, including the legacy per-look `epochId` (before rules were separate). */
export function lookRules(src: LooksSource): TemporalValue[] {
  const rules = [...(src.coverTemporal ?? [])];
  for (const a of (src.appearances ?? []) as LegacyLook[]) {
    if (a?.epochId && !rules.some((r) => r.sinceEpochId === a.epochId)) rules.push({ sinceEpochId: a.epochId, value: a.id });
  }
  return rules;
}

/** The look shown at a point in time (`pos` on the period index), or the primary without one. */
export function lookAt(src: LooksSource, pos: number | null | undefined, idx: EpochIndex): CardAppearance | null {
  const looks = looksOf(src);
  const primary = primaryLook(looks);
  if (!primary || pos == null) return primary;
  const rules = lookRules(src);
  if (!rules.length) return primary;
  const id = valueAt({ value: primary.id, temporal: rules }, pos, idx);
  return looks.find((a) => a.id === id) ?? primary;
}

/** Cover URL at a point in time — the one-liner for thumbnails (graph nodes, canvas cards…). */
export function coverAt(src: LooksSource, pos: number | null | undefined, idx: EpochIndex): string | null {
  return lookAt(src, pos, idx)?.url ?? src.coverUrl ?? null;
}

/**
 * The stored shape after an edit: legacy `epochId`s become rules, dead fields are dropped, exactly
 * one look is primary, and `coverUrl` / `coverFocus` mirror it.
 */
export function normalizeLooks(src: LooksSource): { appearances: CardAppearance[]; coverTemporal: TemporalValue[]; coverUrl: string | null; coverFocus: { x: number; y: number } | null } {
  const appearances = looksOf(src);
  const ids = new Set(appearances.map((a) => a.id));
  const coverTemporal = lookRules(src).filter((r) => ids.has(String(r.value)));
  const primary = primaryLook(appearances);
  return { appearances, coverTemporal, coverUrl: primary?.url ?? null, coverFocus: primary?.focus ?? null };
}

function clean(a: CardAppearance): CardAppearance {
  const { epochId: _e, shape: _s, note: _n, ...rest } = a as LegacyLook;
  return rest;
}

export const COVER_LOOKS_DISPLAYS: CoverLooksDisplay[] = ["dots", "strip", "off"];
