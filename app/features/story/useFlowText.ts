// Story-flow items (scenes, choices, variables) in the editor's content language — a typed wrapper around
// `useElementText()` (app/features/card/translation.tsx), whose `i18n[lang][field]` convention they follow.
import { useMemo } from "react";
import { useElementText } from "~/features/card/translation";

type Item = object | null | undefined;
type WithI18n = { i18n?: Record<string, Record<string, unknown> | undefined> | null };

export function useFlowText() {
  const et = useElementText();
  return useMemo(() => {
    const loose = (x: Item) => x as never;
    return {
      lang: et.lang,
      translating: et.translating,
      defaultLang: et.defaultLang,
      enabled: et.enabled,
      multi: et.multi,
      name: et.name,
      /** Text to display in the current language (fallback: the default language). */
      text: (item: Item, field: string) => et.text(loose(item), field),
      /** Input value: the translation while translating ('' when missing), else the default-language text. */
      value: (item: Item, field: string) => et.value(loose(item), field),
      /** Input placeholder: the default-language text while translating. */
      placeholder: (item: Item, field: string, fallback = "") => et.placeholder(loose(item), field, fallback),
      /** Has default-language text but no translation yet. */
      missing: (item: Item, field: string) => et.missing(loose(item), field),
      /** Patch for `collection.update(id, …)`: the field, or `i18n[lang][field]` while translating. */
      patch: <T extends object>(item: T, field: string, value: string) => et.patch(item as never, field, value) as Partial<T>,
      /** The raw translation of a field whose default-language value lives elsewhere (ending title, input placeholder). */
      tr: (item: Item, field: string) => {
        const v = (item as WithI18n | null | undefined)?.i18n?.[et.lang]?.[field];
        return typeof v === "string" ? v : "";
      },
    };
  }, [et]);
}
