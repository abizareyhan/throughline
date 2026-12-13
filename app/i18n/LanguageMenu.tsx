// Quick UI-language switcher: a submenu for dropdown menus (account menus) and a hook.
import { useFetcher } from "react-router";
import { DropdownItem, DropdownSub, DropdownSubContent, DropdownSubTrigger } from "~/components/ui/Overlay";
import { UI_LOCALES, type Locale } from "./core";
import { nativeName } from "./languages";
import { useLocale, useT } from "./react";

/** Switch the UI language (cookie + account). All loaders revalidate, so the page re-renders translated. */
export function useSetLocale() {
  const fetcher = useFetcher();
  return (locale: Locale) => fetcher.submit({ locale }, { method: "post", action: "/api/locale" });
}

/** `<DropdownMenu>` submenu: "Language ▸ English / Bahasa Indonesia". */
export function LanguageSubmenu() {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  return (
    <DropdownSub>
      <DropdownSubTrigger icon="languages">{t("lang.switch")}</DropdownSubTrigger>
      <DropdownSubContent className="w-52">
        {UI_LOCALES.map((l) => (
          <DropdownItem key={l} icon={l === locale ? "check" : undefined} onSelect={() => l !== locale && setLocale(l)}>
            <span lang={l}>{nativeName(l)}</span>
          </DropdownItem>
        ))}
      </DropdownSubContent>
    </DropdownSub>
  );
}
