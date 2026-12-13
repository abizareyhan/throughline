// Public wiki chrome: themed root, header, sidebar nav, locked (password / invite) screens.
import { useMemo, useState, type ReactNode } from "react";
import { Link, useFetcher, useLocation } from "react-router";
import { Icon } from "~/components/ui/Icon";
import type { LinkCtx } from "./DocView";
import { WikiHeader } from "./Home";
import { groupDocs, safeSrc, type WikiModel } from "./model";
import { wikiFontsHref, wikiThemeVars, type WikiSettingsExt } from "./theme";
import { isLocale } from "~/i18n/core";
import { I18nProvider, useT } from "~/i18n/react";
import { WikiLangSwitch, withLang } from "./lang";
import "./wiki.css";

export function RouterLink({ to, className, children }: { to: string; className?: string; children: ReactNode }) {
  return (
    <Link to={to} className={className} prefetch="intent">
      {children}
    </Link>
  );
}

export function usePublicLinks(model: WikiModel): LinkCtx {
  return useMemo(() => {
    const ids = new Set(model.docs.map((d) => d.id));
    // Reading a translation: keep ?lang= on every internal link (shareable URLs per language).
    return { linkFor: (id: string) => (ids.has(id) ? withLang(`/wiki/${model.world.slug}/${id}`, model.lang) : null), Link: RouterLink };
  }, [model]);
}

export function ThemedRoot({ settings, children, className, lang }: { settings: WikiSettingsExt; children: ReactNode; className?: string; lang?: string }) {
  const fonts = wikiFontsHref([settings.headerFont, settings.bodyFont]);
  return (
    <div className={`wk-root ${className ?? ""}`} style={wikiThemeVars(settings)} lang={lang}>
      {fonts && <link rel="stylesheet" href={fonts} />}
      {children}
    </div>
  );
}

export function WikiShell({ model, children, sidebar }: { model: WikiModel; children: ReactNode; sidebar: boolean }) {
  // The wiki's own chrome follows the reader's language when the UI speaks it.
  const current = model.lang?.current;
  return (
    <I18nProvider locale={isLocale(current) ? current : undefined}>
      <WikiShellInner model={model} sidebar={sidebar}>
        {children}
      </WikiShellInner>
    </I18nProvider>
  );
}

function WikiShellInner({ model, children, sidebar }: { model: WikiModel; children: ReactNode; sidebar: boolean }) {
  const links = usePublicLinks(model);
  const [navOpen, setNavOpen] = useState(false);
  const t = useT();
  return (
    <ThemedRoot settings={model.settings} className="min-h-screen" lang={model.lang?.current}>
      <WikiHeader
        model={model}
        links={links}
        homeHref={withLang(`/wiki/${model.world.slug}`, model.lang)}
        right={
          <>
            {model.lang && <WikiLangSwitch lang={model.lang} />}
            {sidebar ? (
              <button onClick={() => setNavOpen((o) => !o)} className="wk-btn shrink-0 @4xl:hidden" aria-expanded={navOpen} aria-label={t("wiki.browse")}>
                <Icon name="panel-left" size={14} />
              </button>
            ) : null}
          </>
        }
      />
      {sidebar ? (
        <div className="mx-auto grid w-full max-w-7xl @4xl:grid-cols-[16rem_minmax(0,1fr)]">
          <aside className={`${navOpen ? "block" : "hidden"} px-3 pt-4 @4xl:block`}>
            <div className="@4xl:sticky @4xl:top-20 @4xl:max-h-[calc(100vh-6rem)] @4xl:overflow-y-auto wk-scroll">
              <WikiSidebar model={model} links={links} onNavigate={() => setNavOpen(false)} />
            </div>
          </aside>
          <main className="min-w-0">{children}</main>
        </div>
      ) : (
        <main>{children}</main>
      )}
    </ThemedRoot>
  );
}

export function WikiSidebar({ model, links, onNavigate }: { model: WikiModel; links: LinkCtx; onNavigate?: () => void }) {
  const [filter, setFilter] = useState("");
  const [closed, setClosed] = useState<Record<string, boolean>>(() => (model.settings.foldAll ? Object.fromEntries(groupDocs(model.docs, model.types, model.settings).map((g) => [g.key, true])) : {}));
  const location = useLocation();
  const tr = useT();
  const groups = useMemo(() => groupDocs(model.docs, model.types, model.settings), [model]);
  const f = filter.trim().toLowerCase();
  const match = (t: string, aliases: string[]) => !f || t.toLowerCase().includes(f) || aliases.some((a) => a.toLowerCase().includes(f));
  return (
    <nav aria-label={tr("wiki.pagesNav")} className="pb-6 text-sm">
      <div className="relative mb-3">
        <Icon name="filter" size={13} className="wk-muted pointer-events-none absolute top-1/2 left-3 -translate-y-1/2" />
        <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder={tr("wiki.filter")} className="wk-input !py-1.5 !pl-8 text-sm" aria-label={tr("wiki.filter")} />
      </div>
      {groups.map((g) => {
        const subs = g.subgroups && g.subgroups.length > 1 ? g.subgroups : [{ key: g.key, label: "", docs: g.docs }];
        const anyMatch = subs.some((s) => s.docs.some((d) => match(d.title, d.aliases)));
        if (!anyMatch) return null;
        const isClosed = closed[g.key] && !f;
        return (
          <div key={g.key} className="mb-2">
            <button onClick={() => setClosed((c) => ({ ...c, [g.key]: !c[g.key] }))} className="wk-heading flex w-full items-center gap-1.5 rounded-lg px-2 py-1 text-left font-semibold hover:bg-[var(--wk-surface-2)]" aria-expanded={!isClosed}>
              <Icon name={isClosed ? "chevron-right" : "chevron-down"} size={13} className="wk-muted" />
              <Icon name={g.icon} size={14} style={g.color ? { color: g.color } : undefined} />
              <span className="flex-1 truncate">{g.label}</span>
              <span className="wk-muted text-xs font-normal">{g.docs.length}</span>
            </button>
            {!isClosed &&
              subs.map((s) => (
                <div key={s.key} className="ml-4">
                  {s.label && <div className="wk-muted px-2 pt-1.5 text-[11px] tracking-wide uppercase">{s.label}</div>}
                  {s.docs
                    .filter((d) => match(d.title, d.aliases))
                    .map((d) => {
                      const href = links.linkFor(d.id)!;
                      const active = location.pathname === href.split("?")[0];
                      return (
                        <Link key={d.id} to={href} prefetch="intent" onClick={onNavigate} aria-current={active ? "page" : undefined} className={`block truncate rounded-lg px-2 py-1 ${active ? "wk-surface-2 font-medium" : "wk-muted hover:text-[var(--wk-text)]"}`}>
                          {d.title}
                        </Link>
                      );
                    })}
                </div>
              ))}
          </div>
        );
      })}
    </nav>
  );
}

export type LockedInfo = { kind: "password" | "invite"; worldName: string; slug: string; iconUrl: string | null; loggedIn: boolean; settings: WikiSettingsExt };

export function LockedScreen({ info }: { info: LockedInfo }) {
  const fetcher = useFetcher<{ error?: string }>();
  const location = useLocation();
  const t = useT();
  const icon = safeSrc(info.iconUrl);
  const busy = fetcher.state !== "idle";
  return (
    <ThemedRoot settings={info.settings} className="grid min-h-screen place-items-center p-6">
      <div className="wk-surface wk-border w-full max-w-sm rounded-3xl border p-7 text-center shadow-xl">
        {icon ? <img src={icon} alt="" className="mx-auto mb-3 h-14 w-14 rounded-full object-cover" /> : <Icon name="book-open-text" size={30} className="mx-auto mb-3" />}
        <h1 className="wk-heading text-2xl font-semibold">{info.worldName}</h1>
        {info.kind === "password" ? (
          <fetcher.Form method="post" action={location.pathname + location.search} className="mt-5 space-y-3">
            <p className="wk-muted text-sm">{t("wiki.locked.password")}</p>
            <input type="password" name="password" required autoFocus autoComplete="current-password" placeholder={t("common.password")} className="wk-input !pl-4" aria-label={t("wiki.locked.passwordLabel")} />
            {fetcher.data?.error && (
              <p role="alert" className="text-sm text-rose-500">
                {t.dyn(fetcher.data.error, undefined, fetcher.data.error)}
              </p>
            )}
            <button type="submit" disabled={busy} className="w-full rounded-full px-4 py-2 text-sm font-semibold disabled:opacity-60" style={{ background: "var(--wk-accent)", color: "var(--wk-bg)" }}>
              {busy ? t("wiki.locked.checking") : t("wiki.locked.enter")}
            </button>
          </fetcher.Form>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="wk-muted text-sm">{info.loggedIn ? t("wiki.locked.inviteMember") : t("wiki.locked.inviteLogin")}</p>
            {!info.loggedIn && (
              <a href={`/login?redirectTo=${encodeURIComponent(location.pathname)}`} className="inline-block rounded-full px-5 py-2 text-sm font-semibold" style={{ background: "var(--wk-accent)", color: "var(--wk-bg)" }}>
                {t("wiki.locked.login")}
              </a>
            )}
          </div>
        )}
      </div>
    </ThemedRoot>
  );
}
