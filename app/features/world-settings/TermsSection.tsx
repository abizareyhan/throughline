// World settings → Vocabulary: rename what the app calls cards, the wiki, timelines… in this world —
// separately for every interface language ("Card" → "Entry" in English, "Entri" in Indonesian).
import { useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import { UI_LOCALES } from "~/i18n/core";
import { languageName, nativeName } from "~/i18n/languages";
import { useLocale, useT } from "~/i18n/react";
import { KITS } from "~/lib/kits";
import { TERM_INFO, TERM_KEYS, defaultTermsFor, resolveTerms, type TermKey, type Terms } from "~/lib/terms";
import { useWorkspace } from "~/workspace/context";
import { SectionHeader, canAdminRole } from "./shared";

const chip = "flex items-center gap-1 rounded-full border border-line px-2.5 py-1 text-xs text-fg/80 hover:bg-white/10 disabled:opacity-50";
const same = (a: Terms, b: Terms) => TERM_KEYS.every((k) => a[k].one === b[k].one && a[k].many === b[k].many);

export function TermsSection() {
  const ws = useWorkspace();
  const t = useT();
  const uiLocale = useLocale();
  const [, setParams] = useSearchParams();
  const canAdmin = canAdminRole(ws.role);
  const [locale, setLocale] = useState<string>(uiLocale);
  const prefs = ws.world.preferences;
  const defaults = defaultTermsFor(locale);
  const saved = resolveTerms(prefs.terms, locale, prefs.termsI18n);
  const [drafts, setDrafts] = useState<Record<string, Terms>>({});
  const draft = drafts[locale] ?? saved;
  const [busy, setBusy] = useState(false);
  const dirty = !same(draft, saved);

  const setDraft = (next: Terms) => setDrafts((d) => ({ ...d, [locale]: next }));
  const set = (k: TermKey, field: "one" | "many", v: string) => setDraft({ ...draft, [k]: { ...draft[k], [field]: v } });

  async function save() {
    setBusy(true);
    // Only store what differs from this language's defaults.
    const terms = Object.fromEntries(
      TERM_KEYS.flatMap((k) => {
        const v = { one: draft[k].one.trim() || defaults[k].one, many: draft[k].many.trim() || defaults[k].many };
        return v.one === defaults[k].one && v.many === defaults[k].many ? [] : [[k, v]];
      }),
    );
    const preferences = locale === "en" ? { terms } : { termsI18n: { ...(prefs.termsI18n ?? {}), [locale]: terms } };
    try {
      await ws.api("settings", { method: "PATCH", body: { preferences } });
      toast.success(t("worldPanel.terms.saved"));
      setDrafts((d) => {
        const { [locale]: _done, ...rest } = d;
        return rest;
      });
      ws.revalidate();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <SectionHeader title={t("worldPanel.terms.title")} description={t("worldPanel.terms.description")} />
      {!canAdmin && <p className="mb-3 rounded-lg border border-line p-2 text-xs text-muted">{t("worldPanel.terms.adminOnly")}</p>}

      {UI_LOCALES.length > 1 && (
        <div className="mb-3">
          <div role="tablist" className="inline-flex rounded-lg border border-line p-0.5 text-xs">
            {UI_LOCALES.map((l) => (
              <button
                key={l}
                role="tab"
                aria-selected={l === locale}
                onClick={() => setLocale(l)}
                className={cn("h-7 rounded-md px-3", l === locale ? "bg-white/10 text-fg" : "text-muted hover:text-fg")}
              >
                <span lang={l}>{nativeName(l)}</span>
              </button>
            ))}
          </div>
          <p className="mt-1.5 text-xs text-muted">{t("worldPanel.terms.perLanguage", { language: languageName(locale, uiLocale) })}</p>
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-xs text-muted">{t("worldPanel.terms.startFrom")}</span>
        <button onClick={() => setDraft(defaults)} disabled={!canAdmin} className={chip}>
          {t("worldPanel.terms.default")}
        </button>
        {/* Starter-kit vocabularies are written in English. */}
        {locale === "en" &&
          KITS.filter((k) => k.terms).map((k) => (
            <button key={k.id} onClick={() => setDraft(resolveTerms(k.terms))} disabled={!canAdmin} className={chip}>
              <Icon name={k.icon} size={12} style={{ color: k.color }} /> {k.name}
            </button>
          ))}
      </div>
      <div className="overflow-hidden rounded-xl border border-line" lang={locale}>
        <div className="grid grid-cols-[1fr_9rem_9rem] gap-2 border-b border-line bg-white/[0.03] px-3 py-2 text-[11px] font-medium tracking-wide text-muted uppercase">
          <span>{t("worldPanel.terms.thing")}</span>
          <span>{t("worldPanel.terms.one")}</span>
          <span>{t("worldPanel.terms.many")}</span>
        </div>
        {TERM_KEYS.map((k) => (
          <div key={k} className="grid grid-cols-[1fr_9rem_9rem] items-center gap-2 border-b border-line px-3 py-2 last:border-0">
            <div className="flex min-w-0 items-start gap-2.5">
              <Icon name={TERM_INFO[k].icon} size={15} className="mt-0.5 shrink-0 text-muted" />
              <div className="min-w-0">
                <div className="text-sm">{defaults[k].one}</div>
                <div className="truncate text-xs text-muted">{t.dyn(`worldPanel.terms.hint.${k}`, undefined, TERM_INFO[k].hint)}</div>
              </div>
            </div>
            <Input
              value={draft[k].one}
              onChange={(e) => set(k, "one", e.target.value)}
              placeholder={defaults[k].one}
              disabled={!canAdmin}
              className="h-8 text-sm"
              aria-label={t("worldPanel.terms.oneLabel", { thing: defaults[k].one })}
            />
            <Input
              value={draft[k].many}
              onChange={(e) => set(k, "many", e.target.value)}
              placeholder={defaults[k].many}
              disabled={!canAdmin}
              className="h-8 text-sm"
              aria-label={t("worldPanel.terms.manyLabel", { thing: defaults[k].many })}
            />
          </div>
        ))}
      </div>
      <p className="mt-3 text-xs text-muted">
        <Icon name="tag" size={12} className="mr-1 inline" />
        {t.rich("worldPanel.terms.typesNote", {
          types: (
            <button
              onClick={() =>
                setParams(
                  (p) => {
                    p.set("settings", "types");
                    return p;
                  },
                  { preventScrollReset: true },
                )
              }
              className="text-accent hover:underline"
            >
              {t("worldPanel.terms.types")}
            </button>
          ),
        })}
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <Button size="sm" variant="ghost" disabled={!dirty || busy} onClick={() => setDraft(saved)}>
          {t("common.discard")}
        </Button>
        <Button size="sm" variant="primary" disabled={!dirty || busy || !canAdmin} onClick={save}>
          {t("common.save")}
        </Button>
      </div>
    </div>
  );
}
