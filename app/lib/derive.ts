// Pure derivation helpers: plain text, mentions, auto-links and graph edges.
// Used by the collab server on store, and by server actions.
import type { CardBlockWithDoc } from "~/collab/kinds";
import { referenceRuns, refIds, type EpochIndex } from "./epochs";
import type { PropertyEntry } from "./types";

type Json = Record<string, any>;

/** All TipTap docs inside a document's content (a body; older cards: their text blocks). */
export function docsOf(content: Json | null | undefined): Json[] {
  if (!content) return [];
  if (Array.isArray(content.blocks)) return (content.blocks as CardBlockWithDoc[]).map((b) => b.doc).filter(Boolean) as Json[];
  if (content.type === "doc") return [content];
  return [];
}

/** Plain text from TipTap/ProseMirror JSON (block-separated by newlines). */
export function tiptapToText(node: Json | null | undefined): string {
  if (!node) return "";
  if (node.type === "text") return node.text ?? "";
  if (node.type === "mention") return node.attrs?.label ?? "";
  if (node.type === "hardBreak") return "\n";
  // Page blocks: captions are searchable text.
  if (node.type === "mediaBlock") return node.attrs?.caption ? `${node.attrs.caption}\n` : "";
  if (node.type === "galleryBlock") {
    const items = (node.attrs?.data?.items ?? []) as Json[];
    const caps = items.map((i) => i.caption).filter(Boolean);
    return caps.length ? `${caps.join("\n")}\n` : "";
  }
  const inner = (node.content ?? []).map(tiptapToText).join(node.type === "doc" ? "\n" : "");
  const block = ["paragraph", "heading", "blockquote", "listItem", "codeBlock"].includes(node.type);
  return block ? inner + "\n" : inner;
}

/** Remove secret content (hidden marks, GM-only blocks) — used for the published wiki. */
export function stripSecrets(node: Json): Json | null {
  if (node.type === "secretBlock") return null;
  if (node.attrs?.hidden === true) return null;
  if (node.type === "text" && node.marks?.some((m: Json) => m.type === "hiddenText")) return null;
  if (!node.content) return node;
  return { ...node, content: node.content.map(stripSecrets).filter(Boolean) };
}

/** Walk every node in a TipTap tree. */
export function walkTiptap(node: Json | null | undefined, fn: (n: Json) => void) {
  if (!node) return;
  fn(node);
  for (const child of node.content ?? []) walkTiptap(child, fn);
}

export function mentionIds(doc: Json | null | undefined): string[] {
  const ids = new Set<string>();
  walkTiptap(doc, (n) => {
    if (n.type === "mention" && n.attrs?.id) ids.add(String(n.attrs.id));
    for (const m of n.marks ?? []) if (m.type === "cardLink" && m.attrs?.id) ids.add(String(m.attrs.id));
  });
  return [...ids];
}

/** Ids referenced by embedded blocks (card map/timeline/tree/canvas/note blocks + inline docEmbeds). */
export function embeddedDocIds(content: Json | null | undefined): string[] {
  const ids = new Set<string>();
  if (Array.isArray(content?.blocks)) for (const b of content!.blocks as CardBlockWithDoc[]) if (b.docId) ids.add(String(b.docId));
  for (const doc of docsOf(content))
    walkTiptap(doc, (n) => {
      if (n.type === "docEmbed" && n.attrs?.docId) ids.add(String(n.attrs.docId));
    });
  return [...ids];
}

export interface NameIndexEntry {
  id: string;
  title: string;
  aliases: string[];
}

function escapeRegExp(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Build a matcher that finds card names/aliases in free text.
 * Longest names first so "Redwake Harbor" wins over "Redwake".
 */
export function buildNameMatcher(entries: NameIndexEntry[]) {
  const names: Array<{ name: string; id: string }> = [];
  for (const e of entries) {
    for (const n of [e.title, ...e.aliases]) {
      const t = n?.trim();
      if (t && t.length >= 3 && t.toLowerCase() !== "untitled") names.push({ name: t, id: e.id });
    }
  }
  names.sort((a, b) => b.name.length - a.name.length);
  if (!names.length) return null;
  const byLower = new Map(names.map((n) => [n.name.toLowerCase(), n.id]));
  const re = new RegExp(`(?<![\\p{L}\\p{N}])(${names.map((n) => escapeRegExp(n.name)).join("|")})(?![\\p{L}\\p{N}])`, "giu");
  return {
    re,
    idFor: (match: string) => byLower.get(match.toLowerCase()) ?? null,
    /** All distinct ids mentioned in `text`. */
    idsIn(text: string, excludeId?: string) {
      const out = new Set<string>();
      for (const m of text.matchAll(re)) {
        const id = byLower.get(m[1].toLowerCase());
        if (id && id !== excludeId) out.add(id);
      }
      return [...out];
    },
    /** Ranges for highlighting. */
    ranges(text: string, excludeId?: string) {
      const out: Array<{ from: number; to: number; id: string }> = [];
      for (const m of text.matchAll(re)) {
        const id = byLower.get(m[1].toLowerCase());
        if (id && id !== excludeId) out.push({ from: m.index!, to: m.index! + m[1].length, id });
      }
      return out;
    },
  };
}

const STOP = new Set(
  "The A An And Or But If Then When While Of In On At To For From By With As Is Was Were Be Been It Its This That These Those He She They We You I His Her Their Our Your My Mr Mrs Ms Dr Sir Lady Lord Chapter Overview Notes History Summary".split(
    " ",
  ),
);

/**
 * On-device entity detection (no AI, nothing leaves the server):
 * repeated capitalised phrases that are not already cards and are not sentence-initial stop words.
 */
export function detectEntities(text: string, known: NameIndexEntry[], minCount = 1) {
  const knownLower = new Set(known.flatMap((k) => [k.title, ...k.aliases].map((n) => n.toLowerCase())));
  const counts = new Map<string, number>();
  const re = /(?<![\p{L}\p{N}'’])(\p{Lu}[\p{L}'’-]+(?:\s+(?:of|the|de|van|von)?\s*\p{Lu}[\p{L}'’-]+){0,3})/gu;
  for (const m of text.matchAll(re)) {
    const phrase = m[1].trim();
    const first = phrase.split(/\s+/)[0];
    if (STOP.has(first) && !phrase.includes(" ")) continue;
    const before = text.slice(Math.max(0, m.index! - 2), m.index!);
    const sentenceStart = m.index === 0 || /[.!?\n]\s*$/.test(before);
    if (sentenceStart && !phrase.includes(" ") && STOP.has(first)) continue;
    if (phrase.length < 3 || knownLower.has(phrase.toLowerCase())) continue;
    counts.set(phrase, (counts.get(phrase) ?? 0) + (sentenceStart ? 0.5 : 1));
  }
  return [...counts.entries()]
    .filter(([, c]) => c >= minCount)
    .sort((a, b) => b[1] - a[1])
    .map(([name, score]) => ({ name, score, suggestedKind: guessTypeKey(name, text) }));
}

/**
 * A display-only hint ("Looks like a place") for entities picked out of prose — it is never resolved
 * against the world's real types. Vocabulary spans genres on purpose: a corporate thriller and a
 * secondary-world epic should both get a usable guess.
 */
function guessTypeKey(name: string, text: string): string {
  const around = new RegExp(`(.{0,40})${escapeRegExp(name)}(.{0,40})`, "i").exec(text);
  const ctx = (around ? around[1] + " " + around[2] : "").toLowerCase();
  if (
    /\b(city|town|village|district|street|harbor|harbour|station|river|mountain|sea|coast|isle|island|forest|desert|kingdom|realm|region|valley|planet|colony|campus|in|at|from|near)\b/.test(ctx) ||
    /(port|ford|haven|hold|burg|shire|vale|keep|deep|reach|spire|heights|park|tower)$/i.test(name)
  )
    return "place";
  if (/\b(order|guild|house|clan|church|company|corporation|agency|bureau|syndicate|council|union|academy|school|department|collective|faction|crew)\b/i.test(name + " " + ctx))
    return "group";
  if (/\b(sword|blade|crown|ring|amulet|staff|tome|relic|artifact|device|prototype|file|dossier|ledger|key|recording)\b/i.test(name + " " + ctx))
    return "object";
  if (/\b(war|battle|siege|raid|accord|treaty|summit|festival|plague|outbreak|crash|trial|fall|rising|incident)\b/i.test(name)) return "event";
  return "character";
}

// ─── Graph edges per document kind ──────────────────────────────────────────

export interface DerivedLink {
  targetId: string;
  sourceId?: string; // defaults to the document itself
  kind: "mention" | "property" | "tree" | "map" | "timeline" | "canvas" | "dialogue" | "chat";
  label?: string;
  /** Temporal worlds (app/lib/epochs.ts): holds from this period… */
  sinceEpochId?: string | null;
  /** …through the end of this one. */
  untilEpochId?: string | null;
}

const values = (o: unknown): Json[] => (o && typeof o === "object" ? Object.values(o as Json) : []);

export function deriveLinks(input: {
  id: string;
  kind: string;
  content: Json;
  contentText: string;
  properties: PropertyEntry[];
  autoLinkMatcher: ReturnType<typeof buildNameMatcher> | null;
  /** The world's periods: temporal card-reference values become links tied to periods. */
  epochs?: EpochIndex | null;
}): DerivedLink[] {
  const { id, kind, content } = input;
  const out: DerivedLink[] = [];
  const push = (l: DerivedLink) => {
    if (l.targetId && l.targetId !== (l.sourceId ?? id)) out.push(l);
  };

  if (kind === "card" || kind === "note" || kind === "draft") {
    for (const doc of docsOf(content)) for (const t of mentionIds(doc)) push({ targetId: t, kind: "mention" });
    if (input.autoLinkMatcher) for (const t of input.autoLinkMatcher.idsIn(input.contentText, id)) push({ targetId: t, kind: "mention" });
    for (const p of input.properties ?? []) {
      if (p.kind !== "card" && p.kind !== "cards") continue;
      if (input.epochs && p.temporal?.length)
        for (const r of referenceRuns(p, input.epochs)) push({ targetId: r.targetId, kind: "property", label: p.name, sinceEpochId: r.sinceEpochId, untilEpochId: r.untilEpochId });
      else for (const t of refIds(p.value)) push({ targetId: t, kind: "property", label: p.name });
    }
    for (const t of embeddedDocIds(content)) push({ targetId: t, kind: "mention", label: "embed" });
  }

  if (kind === "map") {
    // pins/zones (rooms too) on every base kind; paths (routes) and fixtures (floor-plan furniture).
    for (const p of [...values(content.pins), ...values(content.zones), ...values(content.paths), ...values(content.fixtures)]) {
      if (p.cardId) push({ targetId: p.cardId, kind: "map" });
      if (p.childMapId) push({ targetId: p.childMapId, kind: "map", label: "submap" });
    }
  }

  if (kind === "tree") {
    const nodes = new Map(values(content.nodes).map((n) => [n.id, n]));
    for (const n of nodes.values()) if (n.cardId) push({ targetId: n.cardId, kind: "tree" });
    for (const e of values(content.edges)) {
      const a = nodes.get(e.source)?.cardId;
      const b = nodes.get(e.target)?.cardId;
      if (a && b && a !== b) {
        if (e.temporal?.length) {
          for (const ph of e.temporal) {
            out.push({ sourceId: a, targetId: b, kind: "tree", label: ph.label ?? e.label ?? "", sinceEpochId: ph.sinceEpochId ?? null, untilEpochId: ph.untilEpochId ?? null });
          }
        } else {
          out.push({ sourceId: a, targetId: b, kind: "tree", label: e.label ?? "", sinceEpochId: e.sinceEpochId ?? null, untilEpochId: e.untilEpochId ?? null });
        }
      }
    }
  }

  if (kind === "timeline") {
    for (const it of values(content.items)) for (const c of it.cardIds ?? []) push({ targetId: c, kind: "timeline" });
  }

  if (kind === "canvas") {
    const nodes = new Map(values(content.nodes).map((n) => [n.id, n]));
    for (const n of nodes.values()) if (n.cardId) push({ targetId: n.cardId, kind: "canvas" });
    for (const e of values(content.edges)) {
      const a = nodes.get(e.source)?.cardId;
      const b = nodes.get(e.target)?.cardId;
      if (a && b && a !== b) out.push({ sourceId: a, targetId: b, kind: "canvas", label: e.label ?? "" });
    }
  }

  if (kind === "dialogue") {
    for (const n of values(content.nodes)) if (n.speakerCardId) push({ targetId: n.speakerCardId, kind: "dialogue" });
  }

  if (kind === "chat") {
    for (const m of values(content.members)) if (m.cardId) push({ targetId: m.cardId, kind: "chat" });
  }

  // Tool documents (tables, dictionaries, trade networks…): any cardId/cardIds anywhere.
  if (kind === "tool" || kind === "tradeRoutes" || kind === "soundscape") {
    const walk = (v: unknown, depth = 0): void => {
      if (depth > 8 || !v || typeof v !== "object") return;
      if (Array.isArray(v)) return v.forEach((x) => walk(x, depth + 1));
      for (const [k, x] of Object.entries(v as Json)) {
        if ((k === "cardId" || k === "speakerCardId") && typeof x === "string") push({ targetId: x, kind: "mention" });
        else if (k === "cardIds" && Array.isArray(x)) for (const id of x) if (typeof id === "string") push({ targetId: id, kind: "mention" });
        else walk(x, depth + 1);
      }
    };
    walk(content);
  }

  // de-duplicate
  const seen = new Set<string>();
  return out.filter((l) => {
    const k = `${l.sourceId ?? id}|${l.targetId}|${l.kind}|${l.label ?? ""}|${l.sinceEpochId ?? ""}|${l.untilEpochId ?? ""}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

const TEXT_KEYS = new Set(["label", "title", "name", "text", "description", "line", "word", "gloss", "markdown", "caption", "notes", "definition"]);

/** Searchable text for non-text documents (recursive; covers maps, canvases, tools, sheets…). */
export function structuredText(_kind: string, content: Json): string {
  const parts: string[] = [];
  let size = 0;
  const walk = (v: unknown, key: string, depth: number): void => {
    if (size > 40_000 || depth > 10 || v == null) return;
    if (typeof v === "string") {
      if (TEXT_KEYS.has(key) || key === "cell") {
        parts.push(v);
        size += v.length;
      }
      return;
    }
    if (Array.isArray(v)) return v.forEach((x) => walk(x, key === "cells" ? "cell" : key, depth + 1));
    if (typeof v === "object") for (const [k, x] of Object.entries(v as Json)) walk(x, key === "cells" ? "cell" : k, depth + 1);
  };
  walk(content ?? {}, "", 0);
  return parts.join("\n");
}

export function wordCount(text: string) {
  return (text.match(/[\p{L}\p{N}'’-]+/gu) ?? []).length;
}
