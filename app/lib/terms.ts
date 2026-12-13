// World vocabulary: what the app calls things in this world ("Card" → "Entry", "Wiki" → "Guidebook"…).
// Per UI language: `preferences.terms` holds the English words, `preferences.termsI18n[locale]` the
// words for other UI languages (e.g. "Card" → "Entry" in English and "Entri" in Indonesian).

export type TermKey = "world" | "card" | "wiki" | "map" | "canvas" | "timeline" | "tree" | "note" | "story";

export interface TermValue {
  one: string;
  many: string;
}

export type Terms = Record<TermKey, TermValue>;

export const DEFAULT_TERMS: Terms = {
  world: { one: "World", many: "Worlds" },
  card: { one: "Card", many: "Cards" },
  wiki: { one: "Wiki", many: "Wikis" },
  map: { one: "Map", many: "Maps" },
  canvas: { one: "Canvas", many: "Canvases" },
  timeline: { one: "Timeline", many: "Timelines" },
  tree: { one: "Connections", many: "Connections" },
  note: { one: "Note", many: "Notes" },
  story: { one: "Story", many: "Stories" },
};

/** Built-in vocabulary per UI locale (English = DEFAULT_TERMS). */
export const DEFAULT_TERMS_BY_LOCALE: Record<string, Terms> = {
  en: DEFAULT_TERMS,
  id: {
    world: { one: "Dunia", many: "Dunia" },
    card: { one: "Kartu", many: "Kartu" },
    wiki: { one: "Wiki", many: "Wiki" },
    map: { one: "Peta", many: "Peta" },
    canvas: { one: "Kanvas", many: "Kanvas" },
    timeline: { one: "Linimasa", many: "Linimasa" },
    tree: { one: "Koneksi", many: "Koneksi" },
    note: { one: "Catatan", many: "Catatan" },
    story: { one: "Cerita", many: "Cerita" },
  },
};

export const defaultTermsFor = (locale?: string | null) => (locale && DEFAULT_TERMS_BY_LOCALE[locale]) || DEFAULT_TERMS;

export const TERM_KEYS = Object.keys(DEFAULT_TERMS) as TermKey[];

export const TERM_INFO: Record<TermKey, { icon: string; hint: string }> = {
  world: { icon: "globe", hint: "The whole setting — world switcher, home and invites." },
  card: { icon: "file-text", hint: "Every typed entry: people, places, groups, ideas…" },
  wiki: { icon: "book-open-text", hint: "The site you publish for readers." },
  map: { icon: "map", hint: "Maps and floor plans." },
  canvas: { icon: "layout-grid", hint: "Boards for moodboards, plotting or evidence." },
  timeline: { icon: "chart-gantt", hint: "Calendars, eras and events." },
  tree: { icon: "network", hint: "How people, groups and places relate." },
  note: { icon: "sticky-note", hint: "Loose pages without a type." },
  story: { icon: "pen-line", hint: "Long-form drafts and manuscripts." },
};

export type TermOverrides = Partial<Record<TermKey, Partial<TermValue>>>;

/**
 * Resolve the vocabulary. `custom` = English overrides (preferences.terms); for other locales pass
 * `locale` + `byLocale` (preferences.termsI18n) — English overrides don't apply to other languages.
 */
export function resolveTerms(custom?: TermOverrides | null, locale?: string | null, byLocale?: Partial<Record<string, TermOverrides>> | null): Terms {
  const base = defaultTermsFor(locale);
  const overrides = !locale || locale === "en" ? custom : byLocale?.[locale];
  const out = { ...base };
  for (const k of TERM_KEYS) {
    const c = overrides?.[k];
    if (c) out[k] = { one: c.one?.trim() || base[k].one, many: c.many?.trim() || base[k].many };
  }
  return out;
}

/** Lower-case the first letter unless the term starts with an acronym ("NPC", "AI"). */
function lowerFirst(s: string) {
  const first = s.split(" ")[0];
  if (first.length > 1 && first === first.toUpperCase()) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

export type TermFn = (key: TermKey, opts?: { plural?: boolean; lower?: boolean }) => string;

export function makeTerm(terms: Terms): TermFn {
  return (key, opts) => {
    const s = opts?.plural ? terms[key].many : terms[key].one;
    return opts?.lower ? lowerFirst(s) : s;
  };
}

/** Interpolation vars for UI messages: {world} {worlds} {card} {cards} {wiki} {wikis} {map} {maps}… */
export function termVars(terms: Terms): Record<string, string> {
  const plural: Record<TermKey, string> = {
    world: "worlds",
    card: "cards",
    wiki: "wikis",
    map: "maps",
    canvas: "canvases",
    timeline: "timelines",
    tree: "trees",
    note: "notes",
    story: "stories",
  };
  const out: Record<string, string> = {};
  for (const k of TERM_KEYS) {
    out[k] = terms[k].one;
    out[plural[k]] = terms[k].many;
  }
  return out;
}

/** Which term names a document kind (other kinds keep their tool name). */
export const KIND_TERM: Partial<Record<string, TermKey>> = {
  card: "card",
  map: "map",
  canvas: "canvas",
  timeline: "timeline",
  tree: "tree",
  note: "note",
};
