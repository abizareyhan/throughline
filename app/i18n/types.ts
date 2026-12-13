// Catalog types (no runtime code, safe to import from any namespace file).

/** Plural forms keyed by Intl.PluralRules categories; `other` is required. */
export type PluralForms = Partial<Record<"zero" | "one" | "two" | "few" | "many", string>> & { other: string };

export type Message = string | PluralForms;

/**
 * A translation of an English namespace: same keys, all optional (missing keys fall back to English).
 *
 *   import type en from "../en/auth";
 *   const id: Translation<typeof en> = { "auth.login.title": "Masuk" };
 */
export type Translation<T> = { [K in keyof T]?: T[K] extends string ? string : PluralForms };

/** Interpolation values: `{name}` placeholders. `count` also selects the plural form. */
export type Vars = Record<string, string | number | null | undefined>;
