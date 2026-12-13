// Public wiki languages: reader language switch (remembered), link helpers, hreflang, "not translated" notes.
import { useEffect, type ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { Icon } from "~/components/ui/Icon";
import { langBadge, nativeName } from "~/i18n/languages";
import { useT } from "~/i18n/react";

export const WIKI_LANG_COOKIE = "lf_wiki_lang";

/** The reader's language on a published wiki (resolved in the layout loader). */
export interface WikiLang {
  current: string;
  default: string;
  enabled: string[];
  /** Absolute origin for hreflang alternates. */
  origin: string;
}

/** How much of a page exists in the reader's language. */
export interface PageTranslation {
  lang: string;
  defaultLang: string;
  state: "full" | "partial" | "none";
}

/** `/wiki/x/y` → `/wiki/x/y?lang=id` when reading a non-default language. */
export function withLang(href: string, lang?: WikiLang | null) {
  if (!lang || lang.current === lang.default) return href;
  const [path, query = ""] = href.split("?");
  const p = new URLSearchParams(query);
  p.set("lang", lang.current);
  return `${path}?${p.toString()}`;
}

/** `<link rel="alternate" hreflang>` descriptors for a wiki path (every enabled language + x-default). */
export function hreflangLinks(lang: WikiLang | null | undefined, pathname: string) {
  if (!lang || lang.enabled.length < 2) return [];
  const base = `${lang.origin}${pathname}`;
  return [
    ...lang.enabled.map((code) => ({ tagName: "link" as const, rel: "alternate", hrefLang: code, href: `${base}?lang=${code}` })),
    { tagName: "link" as const, rel: "alternate", hrefLang: "x-default", href: base },
  ];
}

/** Reader language switch for the wiki header; remembers the choice in a cookie. */
export function WikiLangSwitch({ lang }: { lang: WikiLang }) {
  const t = useT();
  const location = useLocation();
  useEffect(() => {
    document.cookie = `${WIKI_LANG_COOKIE}=${lang.current}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, [lang.current]);
  if (lang.enabled.length < 2) return null;
  const hrefFor = (code: string) => {
    const p = new URLSearchParams(location.search);
    p.set("lang", code);
    return `${location.pathname}?${p.toString()}`;
  };
  return (
    <nav aria-label={t("wiki.lang.label")} className="wk-border flex shrink-0 items-center rounded-full border p-0.5 text-[11px] font-semibold" data-testid="wiki-lang">
      <Icon name="languages" size={13} className="wk-muted mx-1.5" />
      {lang.enabled.map((code) => (
        <Link
          key={code}
          to={hrefFor(code)}
          hrefLang={code}
          lang={code}
          aria-label={nativeName(code)}
          aria-current={code === lang.current ? "true" : undefined}
          className={`rounded-full px-2 py-1 tracking-wide ${code === lang.current ? "wk-surface-2" : "wk-muted hover:text-[var(--wk-text)]"}`}
        >
          {langBadge(code)}
        </Link>
      ))}
    </nav>
  );
}

/** Banner on a page that has no translation (or only part of one) in the reader's language. */
export function TranslationNotice({ translation }: { translation?: PageTranslation | null }) {
  const t = useT();
  if (!translation || translation.state === "full") return null;
  const vars = { language: nativeName(translation.lang), source: nativeName(translation.defaultLang) };
  return (
    <p className="wk-surface-2 wk-muted mb-5 flex items-start gap-2 rounded-xl px-3 py-2 text-sm" role="note" data-testid="wiki-untranslated">
      <Icon name="languages" size={15} className="mt-0.5 shrink-0" />
      <span>{translation.state === "none" ? t("wiki.lang.notTranslated", vars) : t("wiki.lang.partial", vars)}</span>
    </p>
  );
}

/** Small note under a block still shown in the default language. */
export function BlockUntranslated({ lang, children }: { lang: string; children?: ReactNode }) {
  const t = useT();
  return (
    <div lang={children ? undefined : lang}>
      {children}
      <p className="wk-muted mt-1 flex items-center gap-1 text-xs italic">
        <Icon name="languages" size={12} /> {t("wiki.lang.blockNotTranslated", { language: nativeName(lang) })}
      </p>
    </div>
  );
}
