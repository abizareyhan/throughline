// Language registry: codes, names and which languages have a UI catalog.
// Content languages (what a world is written in) can be any of these; the UI is translated only
// for the ones listed in `UI_LOCALES` (see ./core.ts — add a catalog there to add a UI language).

export interface LanguageInfo {
  /** BCP-47 primary tag ("en", "id", "pt"…). Used in Y.Doc field suffixes (`title@id`). */
  code: string;
  /** English name. */
  name: string;
  /** The language's own name (shown in pickers). */
  native: string;
}

export const LANGUAGES: LanguageInfo[] = [
  { code: "en", name: "English", native: "English" },
  { code: "id", name: "Indonesian", native: "Bahasa Indonesia" },
  { code: "ms", name: "Malay", native: "Bahasa Melayu" },
  { code: "jv", name: "Javanese", native: "Basa Jawa" },
  { code: "su", name: "Sundanese", native: "Basa Sunda" },
  { code: "es", name: "Spanish", native: "Español" },
  { code: "fr", name: "French", native: "Français" },
  { code: "de", name: "German", native: "Deutsch" },
  { code: "pt", name: "Portuguese", native: "Português" },
  { code: "it", name: "Italian", native: "Italiano" },
  { code: "nl", name: "Dutch", native: "Nederlands" },
  { code: "ja", name: "Japanese", native: "日本語" },
  { code: "ko", name: "Korean", native: "한국어" },
  { code: "zh", name: "Chinese", native: "中文" },
  { code: "th", name: "Thai", native: "ไทย" },
  { code: "vi", name: "Vietnamese", native: "Tiếng Việt" },
  { code: "tl", name: "Filipino", native: "Filipino" },
];

const BY_CODE = new Map(LANGUAGES.map((l) => [l.code, l]));

export const isLanguageCode = (code: unknown): code is string => typeof code === "string" && BY_CODE.has(code);

/** Native name of a language ("Bahasa Indonesia"); falls back to the code. */
export function nativeName(code: string) {
  return BY_CODE.get(code)?.native ?? code;
}

/** Name of `code` in the UI language (`Intl.DisplayNames`), e.g. "Indonesian" / "Inggris". */
export function languageName(code: string, uiLocale: string) {
  try {
    const dn = new Intl.DisplayNames([uiLocale], { type: "language" });
    const n = dn.of(code);
    if (n && n !== code) return n.charAt(0).toLocaleUpperCase(uiLocale) + n.slice(1);
  } catch {
    /* old runtimes */
  }
  return BY_CODE.get(code)?.name ?? code;
}

/** Short badge label ("EN", "ID"). */
export const langBadge = (code: string) => code.toUpperCase();
