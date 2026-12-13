// World settings → Languages: the world's default content language + the translations it offers.
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger } from "~/components/ui/Overlay";
import { worldLanguages } from "~/i18n/content";
import { LANGUAGES, langBadge, languageName, nativeName } from "~/i18n/languages";
import { useLocale, useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { SectionHeader, canAdminRole } from "./shared";

export function LanguagesSection() {
  const ws = useWorkspace();
  const t = useT();
  const locale = useLocale();
  const canAdmin = canAdminRole(ws.role);
  const saved = worldLanguages(ws.world.preferences);
  const [def, setDef] = useState(saved.default);
  const [enabled, setEnabled] = useState<string[]>(saved.enabled.filter((l) => l !== saved.default));
  const [busy, setBusy] = useState(false);
  const dirty = def !== saved.default || enabled.join() !== saved.enabled.filter((l) => l !== saved.default).join();
  const label = (code: string) => (
    <span className="flex items-center gap-2">
      <span className="w-6 text-[10px] font-semibold tracking-wide text-muted">{langBadge(code)}</span>
      <span lang={code}>{nativeName(code)}</span>
      {nativeName(code) !== languageName(code, locale) && <span className="text-xs text-muted">· {languageName(code, locale)}</span>}
    </span>
  );

  async function save() {
    setBusy(true);
    try {
      await ws.api("settings", { method: "PATCH", body: { preferences: { languages: { default: def, enabled: [def, ...enabled.filter((l) => l !== def)] } } } });
      toast.success(t("content.settings.saved"));
      ws.revalidate();
    } finally {
      setBusy(false);
    }
  }

  const available = LANGUAGES.filter((l) => l.code !== def && !enabled.includes(l.code));

  return (
    <div>
      <SectionHeader title={t("content.settings.title")} description={t("content.settings.description")} />
      {!canAdmin && <p className="mb-3 rounded-lg border border-line p-2 text-xs text-muted">{t("content.settings.adminOnly")}</p>}

      <h3 className="mb-1.5 text-xs font-semibold text-muted">{t("content.settings.default")}</h3>
      <DropdownMenu>
        <DropdownTrigger asChild disabled={!canAdmin}>
          <button className="flex h-9 w-full max-w-sm items-center justify-between rounded-xl border border-line bg-white/[0.04] px-3 text-sm hover:bg-white/[0.07] disabled:opacity-60" data-testid="default-language">
            {label(def)}
            <Icon name="chevrons-up-down" size={14} className="text-muted" />
          </button>
        </DropdownTrigger>
        <DropdownContent align="start" className="max-h-80 w-72 overflow-y-auto">
          {LANGUAGES.map((l) => (
            <DropdownItem
              key={l.code}
              icon={l.code === def ? "check" : undefined}
              onSelect={() => {
                setEnabled((e) => e.filter((x) => x !== l.code).concat(def !== l.code && e.includes(l.code) ? [def] : []));
                setDef(l.code);
              }}
            >
              {label(l.code)}
            </DropdownItem>
          ))}
        </DropdownContent>
      </DropdownMenu>
      <p className="mt-1.5 max-w-lg text-xs text-muted">{t("content.settings.defaultHint")}</p>

      <h3 className="mt-5 mb-1.5 text-xs font-semibold text-muted">{t("content.settings.enabled")}</h3>
      <div className="flex flex-wrap items-center gap-1.5">
        {!enabled.length && <span className="text-xs text-muted">{t("content.settings.none")}</span>}
        {enabled.map((code) => (
          <span key={code} className="flex h-8 items-center gap-1.5 rounded-lg border border-line bg-white/[0.05] pr-1 pl-2.5 text-sm">
            {label(code)}
            {canAdmin && (
              <button
                aria-label={t("common.remove")}
                onClick={() => window.confirm(t("content.settings.removeConfirm", { language: nativeName(code) })) && setEnabled(enabled.filter((x) => x !== code))}
                className="grid h-6 w-6 place-items-center rounded-md opacity-60 hover:bg-white/10 hover:opacity-100"
              >
                <Icon name="x" size={12} />
              </button>
            )}
          </span>
        ))}
        {canAdmin && available.length > 0 && (
          <DropdownMenu>
            <DropdownTrigger asChild>
              <button className="flex h-8 items-center gap-1 rounded-lg px-2 text-sm text-muted hover:bg-white/5 hover:text-fg" data-testid="add-language">
                <Icon name="plus" size={14} /> {t("content.settings.add")}
              </button>
            </DropdownTrigger>
            <DropdownContent align="start" className="max-h-80 w-72 overflow-y-auto">
              {available.map((l) => (
                <DropdownItem key={l.code} onSelect={() => setEnabled([...enabled, l.code])}>
                  {label(l.code)}
                </DropdownItem>
              ))}
            </DropdownContent>
          </DropdownMenu>
        )}
      </div>

      <div className="mt-6 rounded-xl border border-line bg-white/[0.03] p-4 text-sm">
        <div className="mb-2 flex items-center gap-1.5 font-medium">
          <Icon name="languages" size={15} className="text-accent" /> {t("content.settings.howTitle")}
        </div>
        <ul className="list-disc space-y-1 pl-5 text-xs text-fg/80">
          <li>{t("content.settings.how1")}</li>
          <li>{t("content.settings.how2")}</li>
          <li>{t("content.settings.how3")}</li>
        </ul>
        <p className="mt-3 text-xs text-muted">
          <Icon name="info" size={12} className="mr-1 inline" />
          {t("content.settings.uiNote")}
        </p>
      </div>

      <div className="mt-5 flex justify-end gap-2">
        <Button
          size="sm"
          variant="ghost"
          disabled={!dirty || busy}
          onClick={() => {
            setDef(saved.default);
            setEnabled(saved.enabled.filter((l) => l !== saved.default));
          }}
        >
          {t("common.discard")}
        </Button>
        <Button size="sm" variant="primary" disabled={!dirty || busy || !canAdmin} onClick={save}>
          {t("common.save")}
        </Button>
      </div>
    </div>
  );
}
