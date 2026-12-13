/**
 * Isomorphic translation core (no React). See app/i18n/README section in NOTES/i18n.md.
 *
 * - Catalogs: `app/i18n/en/*.ts` is the source (flat keys, namespaced: "auth.login.title").
 *   `app/i18n/id/*.ts` translates them (`Translation<typeof en>`); missing keys fall back to English.
 * - Adding a UI language = add `app/i18n/<code>/index.ts` + register it in `CATALOGS` below.
 * - Messages: "Hello {name}", filters "{card|lower}" / "{card|upper}" / "{card|cap}",
 *   plurals `{ one: "{count} card", other: "{count} cards" }` (Intl.PluralRules on `count`).
 */
import en from "./en";
import id from "./id";
import type { Message, PluralForms, Vars } from "./types";

export type { Message, PluralForms, Translation, Vars } from "./types";

export type Messages = typeof en;
export type MessageKey = keyof Messages;
type Catalog = Partial<Record<string, Message>>;

/** UI catalogs. Register a new language here (and give it `native` name in ./languages.ts). */
const CATALOGS: Record<string, Catalog> = { en, id };

export type Locale = "en" | "id";
export const UI_LOCALES = Object.keys(CATALOGS) as Locale[];
export const DEFAULT_LOCALE: Locale = "en";

export const isLocale = (v: unknown): v is Locale => typeof v === "string" && v in CATALOGS;

/** Best supported UI locale for a language tag ("id-ID" → "id", "pt-BR" → null). */
export function matchLocale(tag: string | null | undefined): Locale | null {
  if (!tag) return null;
  const base = tag.toLowerCase().split(/[-_]/)[0];
  if (isLocale(base)) return base;
  // Malay speakers read Indonesian more easily than English.
  if (base === "ms" || base === "in") return "id";
  return null;
}

const pluralRules = new Map<string, Intl.PluralRules>();
function pluralOf(locale: string, n: number) {
  let r = pluralRules.get(locale);
  if (!r) pluralRules.set(locale, (r = new Intl.PluralRules(locale)));
  return r.select(n);
}

/** Lower-case the first letter unless the word starts with an acronym ("NPC", "AI"). */
export function lowerFirst(s: string) {
  const first = s.split(" ")[0];
  if (first.length > 1 && first === first.toUpperCase()) return s;
  return s.charAt(0).toLowerCase() + s.slice(1);
}

const capFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const PLACEHOLDER = /\{(\w+)(?:\|(\w+))?\}/g;

export function applyFilter(v: string, filter: string | undefined) {
  if (filter === "lower") return lowerFirst(v);
  if (filter === "upper") return v.toUpperCase();
  if (filter === "cap") return capFirst(v);
  return v;
}

/** Look up a raw message (string or plural forms) with English fallback. */
export function lookup(locale: string, key: string): Message | undefined {
  return CATALOGS[locale]?.[key] ?? CATALOGS[DEFAULT_LOCALE][key];
}

/** Pick the plural form (if any) and return the template string. */
export function template(locale: string, key: string, vars?: Vars): string {
  const msg = lookup(locale, key);
  if (msg == null) return key;
  if (typeof msg === "string") return msg;
  const count = Number(vars?.count ?? 0);
  const forms = msg as PluralForms;
  if (count === 0 && forms.zero) return forms.zero;
  return forms[pluralOf(locale, count)] ?? forms.other;
}

/** Format a template with `{var}` placeholders; numbers are locale-formatted. */
export function interpolate(locale: string, tpl: string, vars?: Vars) {
  if (!vars) return tpl;
  return tpl.replace(PLACEHOLDER, (m, name: string, filter?: string) => {
    const v = vars[name];
    if (v == null) return m;
    return applyFilter(typeof v === "number" ? formatNumber(locale, v) : String(v), filter);
  });
}

export function translate(locale: string, key: string, vars?: Vars) {
  return interpolate(locale, template(locale, key, vars), vars);
}

export const hasKey = (locale: string, key: string) => lookup(locale, key) != null;

// ─── Intl helpers ───────────────────────────────────────────────────────────

export function formatNumber(locale: string, n: number, opts?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locale, opts).format(n);
}

export function formatDate(locale: string, d: Date | string | number, opts: Intl.DateTimeFormatOptions = { dateStyle: "medium" }) {
  const date = d instanceof Date ? d : new Date(d);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat(locale, opts).format(date);
}

/** "5 minutes ago" / "5 menit yang lalu". */
export function formatRelative(locale: string, d: Date | string | number, now = Date.now()) {
  const date = d instanceof Date ? d : new Date(d);
  const diff = (date.getTime() - now) / 1000;
  const abs = Math.abs(diff);
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });
  if (abs < 45) return rtf.format(0, "second");
  if (abs < 3600) return rtf.format(Math.round(diff / 60), "minute");
  if (abs < 86400) return rtf.format(Math.round(diff / 3600), "hour");
  if (abs < 86400 * 30) return rtf.format(Math.round(diff / 86400), "day");
  if (abs < 86400 * 365) return rtf.format(Math.round(diff / (86400 * 30)), "month");
  return rtf.format(Math.round(diff / (86400 * 365)), "year");
}

export function formatList(locale: string, items: string[], type: Intl.ListFormatType = "conjunction") {
  try {
    return new Intl.ListFormat(locale, { type }).format(items);
  } catch {
    return items.join(", ");
  }
}

// ─── Non-React translator (loaders, meta, server code, toasts outside components) ───

export interface Translator {
  (key: MessageKey, vars?: Vars): string;
  locale: Locale;
  /** Dynamic keys (e.g. `kind.${kind}`); returns `fallback` (or the key) when missing. */
  dyn: (key: string, vars?: Vars, fallback?: string) => string;
  has: (key: string) => boolean;
  number: (n: number, opts?: Intl.NumberFormatOptions) => string;
  date: (d: Date | string | number, opts?: Intl.DateTimeFormatOptions) => string;
  relative: (d: Date | string | number) => string;
  list: (items: string[], type?: Intl.ListFormatType) => string;
}

export function makeTranslator(locale: Locale, defaults?: Vars): Translator {
  const merge = (vars?: Vars) => (defaults ? { ...defaults, ...vars } : vars);
  const t = ((key: MessageKey, vars?: Vars) => translate(locale, key as string, merge(vars))) as Translator;
  t.locale = locale;
  t.dyn = (key, vars, fallback) => (hasKey(locale, key) ? translate(locale, key, merge(vars)) : (fallback ?? key));
  t.has = (key) => hasKey(locale, key);
  t.number = (n, opts) => formatNumber(locale, n, opts);
  t.date = (d, opts) => formatDate(locale, d, opts);
  t.relative = (d) => formatRelative(locale, d);
  t.list = (items, type) => formatList(locale, items, type);
  return t;
}
