// Makes the world vocabulary available to every UI message inside the workspace:
// "New {card}" → "New Entry" / "{card} baru" → "Entri baru".
import { useMemo, type ReactNode } from "react";
import { I18nProvider, useLocale } from "~/i18n/react";
import { resolveTerms, termVars } from "~/lib/terms";
import { useWorkspace } from "./context";

export function WorkspaceI18n({ children }: { children: ReactNode }) {
  const ws = useWorkspace();
  const locale = useLocale();
  const { terms, termsI18n } = ws.world.preferences;
  const vars = useMemo(() => termVars(resolveTerms(terms, locale, termsI18n)), [terms, termsI18n, locale]);
  return <I18nProvider vars={vars}>{children}</I18nProvider>;
}
