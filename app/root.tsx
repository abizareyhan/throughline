import { isRouteErrorResponse, Links, Meta, Outlet, Scripts, ScrollRestoration, useMatches, useRouteLoaderData, type ShouldRevalidateFunctionArgs } from "react-router";
import { Toaster } from "sonner";
import type { Route } from "./+types/root";
import "./app.css";
import { TooltipProvider } from "./components/ui/Overlay";
import { DEFAULT_LOCALE, isLocale, makeTranslator } from "./i18n/core";
import { I18nProvider, useT } from "./i18n/react";
import { resolveLocale } from "./i18n/server";
import { PrivacyProvider } from "./workspace/privacy";
import { getUser } from "./lib/auth.server";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400;1,600&family=Space+Grotesk:wght@300..700&family=Space+Mono:ital,wght@0,400;0,700;1,400;1,700&family=Fraunces:ital,opsz,wght@0,9..144,300..700;1,9..144,300..700&display=swap",
  },
  { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
  { rel: "manifest", href: "/manifest.webmanifest" },
];

/** UI locale: signed-in user's language → `lf_lang` cookie → Accept-Language → English. */
export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request).catch(() => null);
  return { locale: await resolveLocale(request, user) };
}

/** The locale only changes through actions (account settings, /api/locale, login) — skip plain navigations. */
export function shouldRevalidate({ formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  return formMethod ? defaultShouldRevalidate : false;
}

export const meta: Route.MetaFunction = ({ loaderData }) => {
  const t = makeTranslator(isLocale(loaderData?.locale) ? loaderData.locale : DEFAULT_LOCALE);
  return [
    { title: t("app.metaTitle") },
    { name: "description", content: t("app.metaDescription") },
  ];
};

export function Layout({ children }: { children: React.ReactNode }) {
  const data = useRouteLoaderData<typeof loader>("root");
  const locale = isLocale(data?.locale) ? data.locale : DEFAULT_LOCALE;
  // A route may declare the language of its content (public wiki pages in Indonesian…).
  const matches = useMatches();
  const contentLang = [...matches].reverse().map((m) => (m.loaderData as { htmlLang?: unknown } | undefined)?.htmlLang).find((l) => typeof l === "string") as string | undefined;
  // suppressHydrationWarning: the inline script below sets data-privacy on <html> before React
  // hydrates, which is the whole point of it — the mismatch is deliberate, not a bug.
  return (
    <html lang={contentLang ?? locale} data-mode="dark" suppressHydrationWarning>
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="theme-color" content="#07070b" />
        {/* The app is already dark; stop dark-mode extensions rewriting the DOM (breaks hydration). */}
        <meta name="darkreader-lock" />
        <script
          dangerouslySetInnerHTML={{
            __html: `try{if(localStorage.getItem('tl_privacy_enabled')==='true'){document.documentElement.dataset.privacy='true';var s=localStorage.getItem('tl_privacy_style');if(s)document.documentElement.dataset.privacyStyle=s;}}catch(e){}`,
          }}
        />
        {/* Any image that fails to load (a deleted file, a dead link) is tagged data-broken, and app.css doesn't draw
            it, so the browser's broken-image icon and alt text never show. A later successful load untags it. Capture
            listeners on the document, installed before the body parses, see every <img>, including server-rendered ones. */}
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){function m(e){var t=e.target;if(t&&t.tagName==='IMG'){if(e.type==='error')t.setAttribute('data-broken','');else t.removeAttribute('data-broken');}}document.addEventListener('error',m,true);document.addEventListener('load',m,true);})();`,
          }}
        />
        <Meta />
        <Links />
      </head>
      <body>
        <I18nProvider locale={locale}>
          {/* Global, because the masking CSS and the bootstrap script above are global: scoping the
              provider to the workspace left privacy mode stuck on — and unescapable — everywhere else. */}
          <PrivacyProvider>
            <TooltipProvider>{children}</TooltipProvider>
          </PrivacyProvider>
        </I18nProvider>
        <Toaster theme="dark" position="bottom-right" toastOptions={{ className: "!rounded-xl" }} />
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  const t = useT();
  let message = t("common.somethingWrong");
  let details = t("error.unexpected");
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? t("error.notFoundTitle") : t("error.title", { status: error.status });
    details = error.status === 404 ? t("error.notFoundBody") : error.statusText || String(error.data ?? details);
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#07070b] p-6 text-[#e8e6f0]">
      <div className="max-w-xl text-center">
        <h1 className="font-display text-4xl">{message}</h1>
        <p className="mt-3 text-sm text-white/60">{details}</p>
        <a href="/worlds" className="mt-6 inline-block rounded-xl bg-white px-4 py-2 text-sm font-medium text-neutral-900">
          {t("error.backToWorlds")}
        </a>
        {stack && <pre className="mt-6 max-h-80 overflow-auto rounded-lg bg-black/50 p-4 text-left text-xs">{stack}</pre>}
      </div>
    </main>
  );
}
