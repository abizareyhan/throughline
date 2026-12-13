/**
 * Content translation model (isomorphic, no React).
 *
 * A world has content languages (`preferences.languages = { default, enabled }`). The DEFAULT
 * language lives in the normal fields; every other language lives NEXT TO it in the same Y.Doc,
 * so real-time collaboration, presence and undo keep working per field:
 *
 *   Y.Map "meta"      title@id · aliases@id · props@id = { [propId]: { name?, value?, options? } }
 *   XmlFragment       body@id  (card and note bodies: the whole translated document)
 *   structured items  i18n: { id: { label?, title?, description?, name?, text?, line? } }
 *                     (map pins/zones/labels, timeline items, tree nodes, canvas nodes, dialogue lines)
 *   Manuscript (design)    chapter drafts `body@id`, interactive scenes `scene:<sceneId>@id` — see NOTES/i18n.md
 *
 * Links and mentions are ids, so they don't change between languages. Select property VALUES stay
 * canonical (conditions/engines compare them); only their labels are translated (`options` map).
 *
 * On every collab store the server derives `documents.i18n` = { [lang]: DocTranslation } (only the
 * translated parts, plus `contentText` for search). Publishing copies a sanitised version to
 * `published_documents.i18n`. Readers use `localize*()` below, which fall back to the default language.
 */
import type { ContentLanguages, PropertyEntry, PropertyValue } from "~/lib/types";

type Json = Record<string, any>;

export const LANG_SEP = "@";

export interface PropTranslation {
  name?: string;
  /** text / date / tags values (other kinds are language-neutral). */
  value?: PropertyValue;
  /** select: canonical option → translated label. */
  options?: Record<string, string>;
}

/** Legacy (cards stored as blocks): one block's translation. Read when converting old data. */
export interface BlockTranslation {
  title?: string;
  caption?: string;
  /** TipTap JSON of the translated text block. */
  doc?: Json;
}

export interface DocTranslation {
  title?: string;
  aliases?: string[];
  props?: Record<string, PropTranslation>;
  /** Legacy: per-block translations of a card stored as blocks (converted to `body`). */
  blocks?: Record<string, BlockTranslation>;
  /** Card / note body (TipTap JSON). */
  body?: Json;
  /** Plain text of the translation (search). */
  contentText?: string;
  /**
   * Other rich-text fragments by base name (e.g. interactive-story scenes `scene:<id>` → TipTap JSON),
   * derived generically from `<base>@<lang>` fragments of non-card/note documents.
   */
  fragments?: Record<string, Json>;
}

/** Fragment name of an interactive-story scene in a language (`scene:<id>` / `scene:<id>@id`). */
export const sceneField = (sceneId: string, lang?: string | null, defaultLang?: string) => langKey(`scene:${sceneId}`, lang, defaultLang ?? lang ?? "");

export type DocI18n = Record<string, DocTranslation>;

/** Kinds whose text lives in XmlFragments with `@lang` twins. */
export const TRANSLATABLE_KINDS = new Set(["card", "note"]);
/** Structured kinds with per-element `i18n` maps. */
export const STRUCTURED_I18N_KINDS = new Set(["map", "timeline", "tree", "canvas", "dialogue"]);
/** Text fields of structured elements that can be translated. */
export const STRUCTURED_TEXT_FIELDS = ["label", "title", "description", "name", "text", "line", "caption", "endingTitle", "lockedHint", "placeholder", "group"] as const;

// ─── world settings ─────────────────────────────────────────────────────────

/** Normalised content languages of a world (always contains the default). */
export function worldLanguages(prefs?: { languages?: ContentLanguages | null } | null): ContentLanguages & { multi: boolean } {
  const def = prefs?.languages?.default || "en";
  const enabled = [def, ...(prefs?.languages?.enabled ?? []).filter((l) => l && l !== def)];
  const unique = [...new Set(enabled)];
  return { default: def, enabled: unique, multi: unique.length > 1 };
}

// ─── field names ────────────────────────────────────────────────────────────

/** `title` → `title@id` (the default language keeps the bare name). */
export const langKey = (base: string, lang: string | null | undefined, defaultLang: string) => (!lang || lang === defaultLang ? base : `${base}${LANG_SEP}${lang}`);

/** `block:abc@id` → { base: "block:abc", lang: "id" }. */
export function splitLangKey(name: string): { base: string; lang: string | null } {
  const i = name.lastIndexOf(LANG_SEP);
  if (i <= 0) return { base: name, lang: null };
  const lang = name.slice(i + 1);
  return /^[a-z]{2,3}(-[a-z0-9]+)?$/i.test(lang) ? { base: name.slice(0, i), lang } : { base: name, lang: null };
}

// ─── TipTap helpers ─────────────────────────────────────────────────────────

const EMPTY_TYPES = new Set(["doc", "paragraph", "hardBreak"]);

/** Whether TipTap JSON has any real content (text, mentions, images, rules…). */
export function hasTiptapContent(node: Json | null | undefined): boolean {
  if (!node || typeof node !== "object") return false;
  if (node.type === "text") return !!String(node.text ?? "").trim();
  if (node.type && !EMPTY_TYPES.has(node.type)) return true;
  return (node.content ?? []).some((c: Json) => hasTiptapContent(c));
}

// ─── localisation (readers: wiki, sidebar, search, share) ───────────────────

export function localizedTitle(doc: { title: string; i18n?: DocI18n | null; titles?: Record<string, string> | null }, lang: string | null | undefined) {
  if (!lang) return doc.title;
  return doc.titles?.[lang]?.trim() || doc.i18n?.[lang]?.title?.trim() || doc.title;
}

export function localizedAliases(doc: { aliases: string[]; i18n?: DocI18n | null }, lang: string | null | undefined) {
  const a = lang ? doc.i18n?.[lang]?.aliases : undefined;
  return a && a.length ? a : doc.aliases;
}

/** Property list with translated names / values / select labels. */
export function localizeProps<P extends Pick<PropertyEntry, "id" | "name" | "kind" | "value">>(props: P[], tr?: Record<string, PropTranslation> | null): P[] {
  if (!tr) return props;
  return props.map((p) => {
    const x = tr[p.id];
    if (!x) return p;
    const out: P = { ...p, name: x.name?.trim() || p.name };
    if (p.kind === "select" && x.options && typeof p.value === "string" && x.options[p.value]) out.value = x.options[p.value];
    else if ((p.kind === "text" || p.kind === "date" || p.kind === "tags") && x.value != null && x.value !== "" && !(Array.isArray(x.value) && !x.value.length)) out.value = x.value;
    return out;
  });
}

/** Swap translated text fields of structured elements (anything carrying an `i18n` map). */
export function localizeStructured<T>(content: T, lang: string | null | undefined, depth = 0): T {
  if (!lang || depth > 5 || !content || typeof content !== "object") return content;
  if (Array.isArray(content)) return content.map((c) => localizeStructured(c, lang, depth + 1)) as T;
  const obj = content as Json;
  let out: Json = obj;
  const tr = obj.i18n?.[lang];
  if (tr && typeof tr === "object") {
    out = { ...obj };
    for (const f of STRUCTURED_TEXT_FIELDS) if (typeof tr[f] === "string" && tr[f].trim()) out[f] = tr[f];
  }
  for (const [k, v] of Object.entries(out)) {
    if (k === "i18n" || !v || typeof v !== "object") continue;
    const next = localizeStructured(v, lang, depth + 1);
    if (next !== v) {
      if (out === obj) out = { ...obj };
      out[k] = next;
    }
  }
  return out as T;
}

/** Whether a structured document has any translation for `lang`. */
export function structuredHasLang(content: unknown, lang: string, depth = 0): boolean {
  if (!content || typeof content !== "object" || depth > 5) return false;
  if (Array.isArray(content)) return content.some((c) => structuredHasLang(c, lang, depth + 1));
  const obj = content as Json;
  if (obj.i18n?.[lang] && Object.values(obj.i18n[lang]).some((v) => typeof v === "string" && v.trim())) return true;
  return Object.entries(obj).some(([k, v]) => k !== "i18n" && structuredHasLang(v, lang, depth + 1));
}

/** How much of a document is translated: its body (cards, notes). */
export function translationCoverage(kind: string, content: Json | null | undefined, tr: DocTranslation | null | undefined) {
  if (kind === "card" || kind === "note") return { done: hasTiptapContent(tr?.body) ? 1 : 0, total: hasTiptapContent(content) ? 1 : 0, title: !!tr?.title?.trim() };
  return { done: 0, total: 0, title: !!tr?.title?.trim() };
}
