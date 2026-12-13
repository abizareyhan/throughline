import { Suspense, lazy, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { AmbienceChips } from "~/features/ambience/Ambience";
import { HomeStories } from "~/features/story/HomeStories";
import { useT } from "~/i18n/react";
import { useDocTitle } from "~/workspace/contentLang";
import { useWorkspace } from "~/workspace/context";
import { useTerms } from "~/workspace/terms";

const WorldGraph = lazy(() => import("~/features/graph/WorldGraph"));

/** Getting-started checklist for young worlds (Throughline extra). */
function Checklist() {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const [dismissed, setDismissed] = useLocalState(`lf:checklist:${ws.world.id}`, false);
  const term = useTerms();
  const t = useT();
  const cards = ws.docs.filter((d) => d.kind === "card").length;
  // English article for "Add a/an {map}" (other languages ignore {article}).
  const article = /^[aeiou]/i.test(term("map")) ? "an" : "a";
  const steps = [
    { done: cards > 0, label: t("workspace.home.firstCard"), icon: "file-text", go: () => navigate(`${ws.base}/editor`) },
    { done: ws.docs.some((d) => d.kind === "map"), label: t("workspace.home.addMap", { article }), icon: "map", go: () => navigate(`${ws.base}/editor`) },
    { done: cards >= 3, label: t("workspace.home.linkCards"), icon: "at-sign", go: () => navigate(`${ws.base}/editor`) },
    { done: !!ws.world.themeId && ws.world.themeId !== "nightfall", label: t("workspace.home.pickTheme"), icon: "palette", go: () => navigate(`?settings=theme`) },
    { done: !!ws.world.wikiPublishedAt && ws.world.wiki.visibility !== "private", label: t("workspace.home.publishWiki"), icon: "globe", go: () => navigate(`${ws.base}/wiki`) },
  ];
  const doneCount = steps.filter((s) => s.done).length;
  if (dismissed || doneCount === steps.length || !ws.canEdit) return null;
  return (
    <div className="panel pointer-events-auto rounded-2xl p-3">
      <div className="mb-2 flex items-center justify-between px-1">
        <span className="text-xs font-medium text-muted">{t("workspace.home.gettingStarted", { done: doneCount, total: steps.length })}</span>
        <button aria-label={t("workspace.home.dismissChecklist")} onClick={() => setDismissed(true)} className="rounded p-0.5 text-muted hover:text-fg">
          <Icon name="x" size={13} />
        </button>
      </div>
      <div className="mb-2 h-1 overflow-hidden rounded-full bg-white/10">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${(doneCount / steps.length) * 100}%` }} />
      </div>
      {steps.map((s) => (
        <button key={s.label} onClick={s.go} disabled={s.done} className="flex h-8 w-full items-center gap-2.5 rounded-lg px-1.5 text-left text-[13px] hover:bg-white/5 disabled:hover:bg-transparent">
          <span className={s.done ? "text-emerald-300" : "text-muted"}>
            <Icon name={s.done ? "circle-check" : s.icon} size={15} />
          </span>
          <span className={s.done ? "text-muted line-through" : ""}>{s.label}</span>
        </button>
      ))}
    </div>
  );
}

/** The world's web of links, full width and tall enough to read; expands to fill the window. */
function Structure() {
  const ws = useWorkspace();
  const t = useT();
  const navigate = useNavigate();
  const [client, setClient] = useState(false);
  useEffect(() => setClient(true), []);
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && !e.defaultPrevented && setExpanded(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  return (
    <section className="mt-10">
      <div className="mb-3 flex items-end justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-xs font-medium tracking-wide text-muted uppercase">{t("workspace.home.structure")}</h2>
          <p className="mt-1 text-[13px] text-muted">{t("workspace.home.structureHint")}</p>
        </div>
        <Button size="sm" variant="ghost" onClick={() => setExpanded(true)} className="shrink-0">
          <Icon name="maximize-2" size={14} /> {t("workspace.home.expandGraph")}
        </Button>
      </div>
      {/* The frame keeps its height while the graph is fullscreen, so the page doesn't jump; the graph stays the
          same element either way and keeps its layout. */}
      <div className="h-[clamp(420px,68vh,720px)]">
        <div
          className={cn(
            "flex flex-col overflow-hidden",
            expanded ? "surface-solid fixed inset-0 z-40" : "h-full rounded-[var(--radius-panel)] border border-line bg-surface",
          )}
        >
          {expanded && (
            <div className="flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line px-4">
              <div className="min-w-0 truncate text-sm">
                <span className="font-medium">{ws.world.name}</span>
                <span className="text-muted"> · {t("workspace.home.structure")}</span>
              </div>
              <Button size="sm" variant="ghost" onClick={() => setExpanded(false)}>
                <Icon name="minimize-2" size={14} /> {t("workspace.home.closeGraph")}
              </Button>
            </div>
          )}
          <div className="min-h-0 flex-1">
            {client && (
              <Suspense fallback={null}>
                <WorldGraph worldId={ws.world.id} wheelZoomNeedsModifier={!expanded} onOpen={(id) => navigate(ws.docHref(id))} />
              </Suspense>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

export default function Home() {
  const ws = useWorkspace();
  const term = useTerms();
  const t = useT();
  const titleOf = useDocTitle();
  const navigate = useNavigate();
  const [client, setClient] = useState(false);
  useEffect(() => setClient(true), []);
  const recent = ws.recentDocIds.map((id) => ws.docById.get(id)).filter((d): d is NonNullable<typeof d> => !!d);
  const last = recent[0];
  const cards = ws.docs.filter((d) => d.kind === "card").length;

  const shortcuts = [
    { to: `${ws.base}/editor`, icon: "layout-grid", label: t("workspace.worldEditor") },
    { to: `${ws.base}/wiki`, icon: "book-open-text", label: term("wiki") },
    { to: `${ws.base}/manuscript`, icon: "pen-line", label: t("workspace.manuscript") },
    { to: `${ws.base}/tools`, icon: "puzzle", label: t("workspace.tools") },
  ];

  return (
    // A page you read, not a panel floating over a graph.
    <div className="h-full overflow-y-auto scrollbar-thin">
      <div className="mx-auto max-w-5xl px-4 py-5 sm:px-6 sm:py-8">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-heading text-[26px] leading-tight font-semibold tracking-tight">{ws.world.name}</h1>
            <p className="mt-1 text-sm text-muted">
              {t("workspace.home.holds", { cards, docs: ws.docs.length })}
            </p>
          </div>
          <AmbienceChips />
        </header>

        <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px]">
          <div className="min-w-0 space-y-8">
            {last && (
              <section>
                <h2 className="mb-2.5 text-xs font-medium tracking-wide text-muted uppercase">{t("workspace.home.continue")}</h2>
                <Link to={ws.docHref(last.id)} className="group flex items-center gap-3 rounded-[var(--radius-panel)] border border-line bg-surface p-3 transition hover:border-accent/40">
                  {last.coverUrl ? (
                    <img src={last.coverUrl} alt="" className="h-12 w-12 shrink-0 rounded-[var(--radius-control)] object-cover" />
                  ) : (
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[var(--radius-control)] bg-white/8">
                      <Icon name={ws.docIcon(last)} size={18} style={{ color: ws.docColor(last) }} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-[15px] font-medium">{titleOf(last)}</div>
                    <div className="text-xs text-muted">
                      {last.kind === "card" ? (ws.typeById.get(last.typeId ?? "")?.name ?? term("card")) : term.kindLabel(last.kind)}
                    </div>
                  </div>
                  <Icon name="arrow-right" size={16} className="shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-fg" />
                </Link>
              </section>
            )}

            {recent.length > 1 && (
              <section>
                <h2 className="mb-2.5 text-xs font-medium tracking-wide text-muted uppercase">{t("workspace.home.recent")}</h2>
                <ul className="divide-y divide-line border-y border-line">
                  {recent.slice(1, 9).map((d) => (
                    <li key={d.id}>
                      <Link to={ws.docHref(d.id)} className="flex h-11 items-center gap-2.5 text-[13px] transition hover:bg-white/[0.025]">
                        {d.coverUrl ? (
                          <img src={d.coverUrl} alt="" className="h-6 w-6 shrink-0 rounded object-cover" />
                        ) : (
                          <Icon name={ws.docIcon(d)} size={15} className="shrink-0" style={{ color: ws.docColor(d) }} />
                        )}
                        <span className="min-w-0 flex-1 truncate">{titleOf(d)}</span>
                        <span className="shrink-0 text-[11px] text-muted" suppressHydrationWarning>
                          {client ? t.relative(d.updatedAt) : ""}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <HomeStories />
          </div>

          <aside className="space-y-6">
            <nav className="space-y-0.5">
              {shortcuts.map((sc) => (
                <Link
                  key={sc.to}
                  to={sc.to}
                  className="flex h-9 items-center gap-2.5 rounded-[var(--radius-control)] px-2 text-[13px] text-fg/80 transition hover:bg-white/[0.05] hover:text-fg"
                >
                  <Icon name={sc.icon} size={15} className="shrink-0 text-muted" />
                  {sc.label}
                </Link>
              ))}
            </nav>
            <Checklist />
          </aside>
        </div>

        <Structure />
      </div>
    </div>
  );
}
