import { Fragment } from "react";
import { Link } from "react-router";
import { UI_LOCALES } from "~/i18n/core";
import { useSetLocale } from "~/i18n/LanguageMenu";
import { nativeName } from "~/i18n/languages";
import { useLocale, useT } from "~/i18n/react";
import { Icon } from "./ui/Icon";
import { Logo } from "./Logo";

/** "English · Bahasa Indonesia": lets signed-out visitors switch the UI language. */
function LanguageLinks() {
  const t = useT();
  const locale = useLocale();
  const setLocale = useSetLocale();
  return (
    <span role="group" aria-label={t("lang.switch")} className="flex gap-1.5">
      {UI_LOCALES.map((l, idx) => (
        <Fragment key={l}>
          {idx > 0 && <span aria-hidden>·</span>}
          <button
            type="button"
            lang={l}
            aria-pressed={l === locale}
            onClick={() => l !== locale && setLocale(l)}
            className={l === locale ? "text-fg/80" : "hover:text-fg"}
          >
            {nativeName(l)}
          </button>
        </Fragment>
      ))}
    </span>
  );
}

const POINTS = [
  { icon: "file-text", key: "auth.shell.point.structure" },
  { icon: "network", key: "auth.shell.point.connect" },
  { icon: "book-open-text", key: "auth.shell.point.publish" },
] as const;

/**
 * Two plain columns: the form where a form belongs, and a quiet statement of what the thing is.
 * No scene to pick, no animation to wait through — signing in is not the interesting part.
 */
export function AuthShell({ children, footer }: { children: React.ReactNode; footer?: React.ReactNode }) {
  const t = useT();
  return (
    <div className="min-h-screen bg-[var(--tl-bg)] text-fg">
      <div className="mx-auto grid min-h-screen max-w-5xl grid-cols-1 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        {/* Form column */}
        <div className="flex flex-col px-6 py-8 md:px-10">
          <Link to="/" className="flex w-fit items-center gap-2">
            <Logo size={20} />
            <span className="font-heading text-[15px] font-semibold tracking-tight">Throughline</span>
          </Link>

          <div className="flex flex-1 flex-col justify-center py-12">
            <div className="w-full max-w-sm">
              <h1 className="font-heading mb-1 text-[26px] leading-tight font-semibold tracking-tight">{t("auth.shell.title")}</h1>
              <p className="mb-7 text-sm text-muted">{t("auth.shell.subtitle")}</p>
              {children}
            </div>
          </div>

          <div className="flex flex-wrap gap-3 text-xs text-muted">
            {footer}
            <LanguageLinks />
            <Link to="/" className="hover:text-fg">
              {t("auth.shell.home")}
            </Link>
          </div>
        </div>

        {/* Statement column — plain panel, no imagery. */}
        <aside className="hidden border-l border-line bg-surface px-10 py-8 md:flex md:flex-col md:justify-center">
          <p className="font-heading max-w-sm text-[22px] leading-snug tracking-tight text-fg">{t("auth.shell.pitch")}</p>
          <ul className="mt-8 max-w-sm space-y-4">
            {POINTS.map((p) => (
              <li key={p.key} className="flex gap-3 text-sm text-muted">
                <Icon name={p.icon} size={15} className="mt-0.5 shrink-0 text-accent" />
                <span>{t(p.key)}</span>
              </li>
            ))}
          </ul>
        </aside>
      </div>
    </div>
  );
}

export function AuthInput(props: React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className="h-10 w-full rounded-[var(--radius-control)] border border-line bg-white/[0.03] px-3 text-sm text-fg placeholder:text-muted outline-none transition focus:border-accent/60"
    />
  );
}
