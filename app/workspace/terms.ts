import { useMemo } from "react";
import { useLocale } from "~/i18n/react";
import { makeTranslator } from "~/i18n/core";
import { KIND_TERM, makeTerm, resolveTerms } from "~/lib/terms";
import { KIND_META, useWorkspace } from "./context";

/** `t("card")` → this world's word for a card in the UI language ("Card", "Entry", "Kartu", "Entri"…). */
export function useTerms() {
  const ws = useWorkspace();
  const locale = useLocale();
  const custom = ws.world.preferences.terms;
  const byLocale = ws.world.preferences.termsI18n;
  return useMemo(() => {
    const t = makeTerm(resolveTerms(custom, locale, byLocale));
    const tr = makeTranslator(locale);
    /** Label for a document kind, honouring the vocabulary for core kinds. */
    const kindLabel = (kind: string) => {
      const key = KIND_TERM[kind];
      return key ? t(key) : tr.dyn(`kind.${kind}`, undefined, KIND_META[kind]?.label ?? kind);
    };
    return Object.assign(t, { kindLabel });
  }, [custom, byLocale, locale]);
}
