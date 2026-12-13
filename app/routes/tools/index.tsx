// Extensions tab (/worlds/:worldId/tools).
//
// Throughline is self-hosted: there is no marketplace, no ratings, no install counts and no review
// queue. An extension is either on in this world or it isn't. So this is one list with switches,
// not a store with an Explore tab — the only question worth asking is "what does it do?".
import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { DOC_TITLE_BY_SLUG, type CatalogTool } from "~/features/tools/catalog";
import { listCatalog } from "~/features/tools/catalog.server";
import { ToolBadge, ToolGlyph, timeAgo } from "~/features/tools/ui";
import { requireWorld } from "~/lib/auth.server";
import { KIND_META, useWorkspace } from "~/workspace/context";
import type { Route } from "./+types/index";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { user, world } = await requireWorld(request, params.worldId);
  const tools = await listCatalog({ userId: user.id, worldId: world.id });
  return { tools, userId: user.id };
}

function docNoun(tool: CatalogTool) {
  if (!tool.docKind) return null;
  if (tool.runtime === "sandbox") return tool.name;
  if (tool.slug === "conversation") return "Conversation";
  if (tool.docKind === "tool") return tool.name;
  return KIND_META[tool.docKind]?.label ?? tool.name;
}

function useToolActions() {
  const ws = useWorkspace();
  const [busy, setBusy] = useState<string | null>(null);

  const newDoc = (tool: CatalogTool) =>
    ws.createDoc(tool.docKind!, {
      toolId: tool.id,
      title: tool.runtime === "sandbox" ? tool.name : DOC_TITLE_BY_SLUG[tool.slug],
    });

  const setEnabled = async (tool: CatalogTool, on: boolean) => {
    if (!ws.canEdit) {
      toast.error("Only editors can change this world's extensions");
      return;
    }
    setBusy(tool.id);
    try {
      await ws.api("tools", { body: { intent: on ? "install" : "uninstall", toolId: tool.id } });
      ws.revalidate();
      const noun = docNoun(tool);
      if (on)
        toast.success(`${tool.name} is on in ${ws.world.name}`, noun ? { action: { label: `New ${noun.toLowerCase()}`, onClick: () => void newDoc(tool) } } : undefined);
      else toast.success(`${tool.name} turned off. Documents made with it are kept.`);
    } finally {
      setBusy(null);
    }
  };
  return { busy, setEnabled, newDoc };
}

type Actions = ReturnType<typeof useToolActions>;

function matches(t: CatalogTool, q: string) {
  const s = q.trim().toLowerCase();
  if (!s) return true;
  return [t.name, t.tagline, t.description, t.category].some((x) => x.toLowerCase().includes(s));
}

/** One extension: what it is, what it adds, and a switch. */
function ExtensionRow({ tool, actions }: { tool: CatalogTool; actions: Actions }) {
  const ws = useWorkspace();
  const noun = docNoun(tool);
  const busy = actions.busy === tool.id;
  return (
    <li className="flex items-start gap-3.5 py-4">
      <ToolGlyph tool={tool} size={36} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[14px] font-medium text-fg">{tool.name}</span>
          <ToolBadge badge={tool.badge} status={tool.status} />
        </div>
        <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{tool.description || tool.tagline}</p>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted/80">
          {noun && (
            <span className="inline-flex items-center gap-1">
              <Icon name="file-plus" size={11} /> Adds {noun.toLowerCase()} documents
            </span>
          )}
          {tool.providesBlock && (
            <span className="inline-flex items-center gap-1">
              <Icon name="square-plus" size={11} /> Adds a card block
            </span>
          )}
        </div>
        {tool.installed && noun && ws.canEdit && (
          <button
            onClick={() => void actions.newDoc(tool)}
            className="mt-2 inline-flex items-center gap-1 text-[12px] text-accent transition hover:underline"
          >
            <Icon name="plus" size={12} /> New {noun.toLowerCase()}
          </button>
        )}
      </div>
      <button
        role="switch"
        aria-checked={tool.installed}
        aria-label={`${tool.name}: ${tool.installed ? "on" : "off"} in this world`}
        disabled={busy || !ws.canEdit}
        onClick={() => actions.setEnabled(tool, !tool.installed)}
        className={cn(
          "mt-1 grid h-5 w-9 shrink-0 place-items-center rounded-full border transition disabled:opacity-40",
          tool.installed ? "border-accent/50 bg-accent/80" : "border-line bg-white/[0.06]",
        )}
      >
        <span
          className={cn(
            "block h-3.5 w-3.5 rounded-full bg-white transition-transform",
            tool.installed ? "translate-x-[8px]" : "-translate-x-[8px]",
          )}
        />
      </button>
    </li>
  );
}

export default function ToolsRoute({ loaderData }: Route.ComponentProps) {
  const { tools, userId } = loaderData;
  const ws = useWorkspace();
  const navigate = useNavigate();
  const actions = useToolActions();
  const [q, setQ] = useState("");
  const [creating, setCreating] = useState(false);

  const shown = useMemo(() => tools.filter((t) => matches(t, q)), [tools, q]);
  const on = shown.filter((t) => t.installed);
  const off = shown.filter((t) => !t.installed);
  const mine = tools.filter((t) => t.creatorId === userId && t.runtime === "sandbox");

  const create = async () => {
    setCreating(true);
    try {
      const { id } = await ws.api<{ id: string }>("tools", { body: { intent: "create-tool", name: "Untitled extension" } });
      ws.revalidate();
      navigate(`${ws.base}/tools/extension/${id}`);
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto scrollbar-thin">
      <div className="mx-auto max-w-3xl px-6 py-8">
        <header>
          <h1 className="font-heading text-[26px] leading-tight font-semibold tracking-tight">Extensions</h1>
          <p className="mt-1 text-sm text-muted">
            Extra document kinds and card blocks for {ws.world.name}. Turning one off keeps everything you made with it.
          </p>
        </header>

        <div className="mt-6 flex h-9 items-center gap-2 rounded-[var(--radius-control)] border border-line px-2.5">
          <Icon name="search" size={14} className="shrink-0 text-muted" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search extensions…"
            className="min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-muted"
          />
        </div>

        {on.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xs font-medium tracking-wide text-muted uppercase">On in this world</h2>
            <ul className="mt-1 divide-y divide-line border-y border-line">
              {on.map((t) => (
                <ExtensionRow key={t.id} tool={t} actions={actions} />
              ))}
            </ul>
          </section>
        )}

        {off.length > 0 && (
          <section className="mt-8">
            <h2 className="text-xs font-medium tracking-wide text-muted uppercase">Available</h2>
            <ul className="mt-1 divide-y divide-line border-y border-line">
              {off.map((t) => (
                <ExtensionRow key={t.id} tool={t} actions={actions} />
              ))}
            </ul>
          </section>
        )}

        {!shown.length && <p className="mt-10 text-center text-sm text-muted">Nothing matches “{q}”.</p>}

        {/* Building your own is a normal part of the app, not a developer programme you apply to. */}
        <section className="mt-12 border-t border-line pt-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <h2 className="font-heading text-[19px] font-semibold tracking-tight">Build your own</h2>
              <p className="mt-1 max-w-lg text-[13px] leading-relaxed text-muted">
                An extension is one HTML file. It runs in a locked-down sandbox — no network, no cookies, no access to the page around it —
                and reads and writes only its own document, plus card lookups in the world it runs in.
              </p>
            </div>
            <Button variant="primary" onClick={create} disabled={creating}>
              <Icon name={creating ? "loader-circle" : "plus"} size={15} className={creating ? "animate-spin" : undefined} /> New extension
            </Button>
          </div>

          {mine.length > 0 && (
            <ul className="mt-5 divide-y divide-line border-y border-line">
              {mine.map((t) => (
                <li key={t.id}>
                  <Link to={`${ws.base}/tools/extension/${t.id}`} className="flex items-center gap-3 py-3 transition hover:bg-white/[0.025]">
                    <ToolGlyph tool={t} size={32} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[13.5px] font-medium">{t.name}</span>
                        <ToolBadge status={t.status} badge={null} />
                      </div>
                      <div className="truncate text-[11px] text-muted">
                        v{t.version} · updated {timeAgo(t.updatedAt)}
                      </div>
                    </div>
                    <Icon name="chevron-right" size={16} className="shrink-0 text-muted" />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
