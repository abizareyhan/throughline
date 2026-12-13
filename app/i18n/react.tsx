// React bindings: <I18nProvider>, useT(), useLocale().
import { Fragment, createContext, isValidElement, useContext, useMemo, type ReactNode } from "react";
import { DEFAULT_LOCALE, applyFilter, makeTranslator, template, type Locale, type MessageKey, type Translator, type Vars } from "./core";

interface I18nState {
  locale: Locale;
  /** Default interpolation values (the workspace provides the world vocabulary: {card}, {cards}, {wiki}…). */
  vars: Vars;
}

// Kept on globalThis so a hot update of this module (e.g. after a catalog edit) doesn't orphan the providers.
const Ctx: React.Context<I18nState> = ((globalThis as { __lfI18nCtx?: React.Context<I18nState> }).__lfI18nCtx ??= createContext<I18nState>({ locale: DEFAULT_LOCALE, vars: {} }));

/** Set the UI locale (and/or default vars) for a subtree. Omitted props inherit from the parent. */
export function I18nProvider({ locale, vars, children }: { locale?: Locale; vars?: Vars; children: ReactNode }) {
  const parent = useContext(Ctx);
  const value = useMemo<I18nState>(
    () => ({ locale: locale ?? parent.locale, vars: vars ? { ...parent.vars, ...vars } : parent.vars }),
    [locale, vars, parent],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const useLocale = () => useContext(Ctx).locale;

export type RichVars = Record<string, ReactNode>;

export interface TFunction extends Translator {
  /** Like t() but placeholders may be React nodes: t.rich("x", { link: <a/> }). */
  rich: (key: MessageKey, vars?: RichVars) => ReactNode;
}

/** The translator for the current locale: `const t = useT(); t("common.save")`. */
export function useT(): TFunction {
  const { locale, vars } = useContext(Ctx);
  return useMemo(() => {
    const t = makeTranslator(locale, vars) as TFunction;
    t.rich = (key, rich) => {
      const all = { ...vars, ...rich } as Record<string, unknown>;
      const tpl = template(locale, key as string, all as Vars);
      const parts: ReactNode[] = [];
      let last = 0;
      let i = 0;
      for (const m of tpl.matchAll(/\{(\w+)(?:\|(\w+))?\}/g)) {
        parts.push(tpl.slice(last, m.index));
        const v = all[m[1]];
        if (isValidElement(v)) parts.push(<Fragment key={i++}>{v}</Fragment>);
        else if (v == null) parts.push(m[0]);
        else parts.push(applyFilter(typeof v === "number" ? t.number(v) : String(v), m[2]));
        last = m.index! + m[0].length;
      }
      parts.push(tpl.slice(last));
      return <>{parts}</>;
    };
    return t;
  }, [locale, vars]);
}
