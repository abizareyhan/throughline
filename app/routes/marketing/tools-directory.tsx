// Public extensions reference (/tools).
//
// Not a store: nothing here is bought, ranked or installed from this page. It documents what ships
// with Throughline so you can see what a world can do before you run one.
import { useMemo, useState } from "react";
import { Link } from "react-router";
import { Logo } from "~/components/Logo";
import { Icon } from "~/components/ui/Icon";
import { type CatalogTool } from "~/features/tools/catalog";
import { listCatalog } from "~/features/tools/catalog.server";
import { ToolBadge, ToolGlyph } from "~/features/tools/ui";
import { getUser } from "~/lib/auth.server";
import type { Route } from "./+types/tools-directory";

export const meta: Route.MetaFunction = () => [
  { title: "Extensions — Throughline" },
  {
    name: "description",
    content:
      "Every extension that ships with Throughline: maps, timelines, connections, dialogue, soundscapes, tables and more. Turn any of them on per world.",
  },
];

export async function loader({ request }: Route.LoaderArgs) {
  const user = await getUser(request);
  const tools = await listCatalog();
  return { tools, user: user ? { username: user.username } : null };
}

function Row({ tool }: { tool: CatalogTool }) {
  return (
    <li>
      <Link to={`/t/${tool.slug}`} className="group flex items-start gap-3.5 py-4 transition hover:bg-white/[0.025]">
        <ToolGlyph tool={tool} size={36} />
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14px] font-medium text-fg">{tool.name}</span>
            <ToolBadge badge={tool.badge} />
          </div>
          <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{tool.description || tool.tagline}</p>
          {tool.providesBlock && (
            <span className="mt-1.5 inline-flex items-center gap-1 text-[11px] text-muted/80">
              <Icon name="square-plus" size={11} /> Adds a card block
            </span>
          )}
        </div>
        <Icon
          name="arrow-right"
          size={15}
          className="mt-1 shrink-0 -translate-x-1 text-muted opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100"
        />
      </Link>
    </li>
  );
}

export default function ToolsDirectory({ loaderData }: Route.ComponentProps) {
  const { tools, user } = loaderData;
  const [q, setQ] = useState("");

  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    if (!s) return tools;
    return tools.filter((t) => [t.name, t.tagline, t.description].some((x) => x.toLowerCase().includes(s)));
  }, [tools, q]);
  const core = shown.filter((t) => t.badge === "core");
  const rest = shown.filter((t) => t.badge !== "core");

  return (
    <div data-surface="marketing" className="min-h-screen">
      <header className="sticky top-0 z-50 border-b border-line bg-[var(--tl-bg)]">
        <nav className="mx-auto flex h-14 max-w-5xl items-center gap-6 px-6" aria-label="Main">
          <Link to="/" className="flex items-center gap-2 text-fg">
            <Logo size={19} />
            <span className="font-heading text-[15px] font-semibold tracking-tight">Throughline</span>
          </Link>
          <div className="flex-1" />
          <Link
            to={user ? "/worlds" : "/signup"}
            className="flex h-8 items-center rounded-[var(--radius-control)] bg-accent px-3 text-[13px] font-medium text-[var(--tl-on-accent)] transition hover:opacity-90"
          >
            {user ? "Your worlds" : "Create an account"}
          </Link>
        </nav>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <h1 className="font-heading text-[28px] leading-tight font-semibold tracking-tight">Extensions</h1>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted">
          Extra document kinds and card blocks. Every one of these ships with Throughline — turn them on or off per world, and write your own
          if none of them fit.
        </p>

        <div className="mt-7 flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-line px-2.5">
          <Icon name="search" size={14} className="shrink-0 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search extensions…"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted"
          />
        </div>

        {core.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xs font-medium tracking-wide text-muted uppercase">Core</h2>
            <ul className="mt-1 divide-y divide-line border-y border-line">
              {core.map((t) => (
                <Row key={t.id} tool={t} />
              ))}
            </ul>
          </section>
        )}

        {rest.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xs font-medium tracking-wide text-muted uppercase">Also included</h2>
            <ul className="mt-1 divide-y divide-line border-y border-line">
              {rest.map((t) => (
                <Row key={t.id} tool={t} />
              ))}
            </ul>
          </section>
        )}

        {!shown.length && <p className="mt-10 text-center text-sm text-muted">Nothing matches “{q}”.</p>}
      </main>

      <footer className="mx-auto flex max-w-3xl flex-wrap items-center gap-x-5 gap-y-2 px-6 py-8 text-[13px] text-muted">
        <span className="flex items-center gap-1.5 text-fg">
          <Logo size={14} />
          Throughline
        </span>
        <Link to="/" className="transition hover:text-fg">
          Home
        </Link>
        <Link to="/login" className="transition hover:text-fg">
          Log in
        </Link>
      </footer>
    </div>
  );
}
