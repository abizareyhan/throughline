// Reader language on the public story pages (/read/:slug, /play/:slug): switcher, "not translated" notes.
// Shares the reader-language cookie with the public wiki (`lf_wiki_lang`).
import { useEffect } from "react";
import { Link, useLocation } from "react-router";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import type { ReaderLang, TranslationState } from "~/features/manuscript/types";
import { WIKI_LANG_COOKIE } from "~/features/wiki/lang";
import { langBadge, nativeName } from "~/i18n/languages";
import { useT } from "~/i18n/react";

const UI_FONT = { fontFamily: "ui-sans-serif, system-ui" } as const;

/** Language pills for the reader header (only when more than one language has content). */
export function ReaderLangSwitch({ lang, className }: { lang: ReaderLang; className?: string }) {
  const t = useT();
  const location = useLocation();
  // An explicit choice (?lang=) is remembered for the wiki and every story of the site.
  const chosen = new URLSearchParams(location.search).get("lang");
  useEffect(() => {
    if (chosen && chosen === lang.current) document.cookie = `${WIKI_LANG_COOKIE}=${lang.current}; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`;
  }, [chosen, lang.current]);
  if (lang.enabled.length < 2) return null;
  const hrefFor = (code: string) => {
    const p = new URLSearchParams(location.search);
    p.set("lang", code);
    return `${location.pathname}?${p.toString()}`;
  };
  return (
    <nav aria-label={t("story.reader.language")} className={cn("flex shrink-0 items-center rounded-full border border-[var(--qr-rule)] p-0.5 text-[11px] font-semibold", className)} style={UI_FONT} data-testid="reader-lang">
      <Icon name="languages" size={13} className="mx-1.5 opacity-60" />
      {lang.enabled.map((code) => (
        <Link
          key={code}
          to={hrefFor(code)}
          replace
          preventScrollReset
          hrefLang={code}
          lang={code}
          aria-label={nativeName(code)}
          aria-current={code === lang.current ? "true" : undefined}
          className={cn("rounded-full px-2 py-1 tracking-wide transition", code === lang.current ? "bg-[color-mix(in_oklab,var(--qr-fg)_14%,transparent)]" : "opacity-60 hover:opacity-100")}
        >
          {langBadge(code)}
        </Link>
      ))}
    </nav>
  );
}

/** Banner when the story (or part of it) isn't available in the reader's language. */
export function ReaderTranslationNotice({ lang, state, className }: { lang: ReaderLang; state: TranslationState; className?: string }) {
  const t = useT();
  if (state === "full" || lang.current === lang.default) return null;
  const vars = { language: nativeName(lang.current), source: nativeName(lang.default) };
  return (
    <p role="note" data-testid="reader-untranslated" className={cn("flex items-start gap-2 rounded-xl border border-[var(--qr-rule)] px-3 py-2 text-sm", className)} style={{ ...UI_FONT, color: "var(--qr-muted)" }}>
      <Icon name="languages" size={15} className="mt-0.5 shrink-0" />
      <span>{state === "none" ? t("story.reader.notTranslated", vars) : t("story.reader.partial", vars)}</span>
    </p>
  );
}

/** Small note above a chapter / scene still shown in the default language. */
export function UntranslatedNote({ lang, source, kind, className }: { lang: string; source: string; kind: "chapter" | "scene"; className?: string }) {
  const t = useT();
  const vars = { language: nativeName(lang), source: nativeName(source) };
  return (
    <p className={cn("flex items-center gap-1.5 text-[11px] italic", className)} style={{ ...UI_FONT, color: "var(--qr-muted)", textIndent: 0 }} data-testid="untranslated-note">
      <Icon name="languages" size={12} className="shrink-0" />
      {kind === "chapter" ? t("story.reader.chapterNotTranslated", vars) : t("story.reader.sceneNotTranslated", vars)}
    </p>
  );
}
