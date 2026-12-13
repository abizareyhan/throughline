// The language the current user reads & writes world content in (per world, remembered in localStorage).
// Sidebar, search, tabs and editors show titles in this language, falling back to the default language.
import { createContext, useCallback, useContext, useMemo, type ReactNode } from "react";
import { useLocalState } from "~/components/ui/useLocalState";
import { worldLanguages } from "~/i18n/content";
import { useLocale } from "~/i18n/react";
import { useWorkspace } from "./context";

export interface ContentLangState {
  /** Current content language. */
  lang: string;
  setLang: (lang: string) => void;
  /** The world's default language (base fields). */
  defaultLang: string;
  enabled: string[];
  /** More than one language enabled. */
  multi: boolean;
  /** Writing in the default language (base fields). */
  isDefault: boolean;
}

const Ctx = createContext<ContentLangState | null>(null);

export function ContentLangProvider({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  const uiLocale = useLocale();
  const langs = worldLanguages(ws.world.preferences);
  const [stored, setStored] = useLocalState<string>(`lf:content-lang:${ws.world.id}`, "");
  const lang = langs.enabled.includes(stored) ? stored : langs.enabled.includes(uiLocale) ? uiLocale : langs.default;
  const value = useMemo<ContentLangState>(
    () => ({ lang, setLang: setStored, defaultLang: langs.default, enabled: langs.enabled, multi: langs.multi, isDefault: lang === langs.default }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [lang, setStored, langs.default, langs.enabled.join(","), langs.multi],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useContentLang(): ContentLangState {
  const v = useContext(Ctx);
  if (v) return v;
  return { lang: "en", setLang: () => {}, defaultLang: "en", enabled: ["en"], multi: false, isDefault: true };
}

/** `titleOf(doc)` → the document title in the user's content language (fallback: default language). */
export function useDocTitle() {
  const { lang, isDefault } = useContentLang();
  return useCallback((d: { title: string; titles?: Record<string, string> | null } | null | undefined) => {
    if (!d) return "";
    return (!isDefault && d.titles?.[lang]?.trim()) || d.title;
  }, [lang, isDefault]);
}
