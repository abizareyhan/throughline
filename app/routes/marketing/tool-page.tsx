// Public extension page (/t/:slug): what it does, an interactive preview, and how to turn it on.
// No ratings or install counts — self-hosted software has no marketplace to rank things in.
import { and, eq, inArray } from "drizzle-orm";
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { findTool } from "~/features/tools/catalog.server";
import { PublicFooter, PublicHeader } from "~/features/tools/public/PublicChrome";
import { ToolPreview } from "~/features/tools/public/ToolPreview";
import { ToolBadge, ToolGlyph, hueOf } from "~/features/tools/ui";
import { getUser } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { listWorldsForUser } from "~/lib/world.server";
import type { Route } from "./+types/tool-page";

export const meta: Route.MetaFunction = ({ loaderData }) =>
  loaderData
    ? [{ title: `${loaderData.tool.name} — Throughline tools` }, { name: "description", content: loaderData.tool.tagline }]
    : [{ title: "Tool not found — Throughline" }];

export async function loader({ request, params }: Route.LoaderArgs) {
  const user = await getUser(request);
  const found = await findTool(params.slug, user?.id);
  if (!found) throw new Response("Tool not found", { status: 404 });
  const { code: _code, ...tool } = found;
  const worlds = user ? await listWorldsForUser(user.id) : [];
  const editable = worlds.filter((w) => w.role !== "viewer");
  const installedIn = editable.length
    ? (
        await db
          .select({ worldId: schema.worldTools.worldId })
          .from(schema.worldTools)
          .where(and(eq(schema.worldTools.toolId, tool.id), inArray(schema.worldTools.worldId, editable.map((w) => w.id))))
      ).map((r) => r.worldId)
    : [];
  return {
    tool,
    user: user ? { id: user.id, username: user.username } : null,
    worlds: editable.map((w) => ({ id: w.id, name: w.name, installed: installedIn.includes(w.id) })),
  };
}

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });

export default function ToolPage({ loaderData }: Route.ComponentProps) {
  const { tool, user, worlds } = loaderData;
  const here = `/t/${tool.slug}`;

  return (
    <div data-surface="marketing" className="min-h-screen">
      <PublicHeader user={user} redirectTo={here} />
      <main className="mx-auto max-w-5xl px-5 pb-20">
        <Link to="/tools" className="mt-8 inline-flex items-center gap-1 text-xs text-white/45 hover:text-white">
          <Icon name="arrow-left" size={12} /> All tools
        </Link>

        <section className="mt-6 flex flex-col gap-6 sm:flex-row sm:items-center">
          <ToolGlyph tool={tool} size={84} className="rounded-3xl" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-display text-4xl tracking-tight sm:text-5xl">{tool.name}</h1>
              <ToolBadge badge={tool.badge} status={tool.status} className="text-[10px]" />
            </div>
            <p className="mt-2 text-lg text-white/60">{tool.tagline}</p>
          </div>
          <UseButton tool={tool} user={user} worlds={worlds} redirectTo={here} />
        </section>

        <section className="mt-10">
          <ToolPreview tool={tool} />
        </section>

        <section className="mt-8 grid grid-cols-1 gap-px overflow-hidden rounded-2xl border border-white/10 bg-white/10 sm:grid-cols-3">
          {[
            ["Version", tool.version, "tag"],
            ["Creator", tool.creatorName ?? "Throughline", "user-round"],
            ["Last updated", fmtDate(tool.updatedAt), "calendar"],
          ].map(([label, value, icon]) => (
            <div key={label} className="bg-surface px-4 py-3">
              <div className="flex items-center gap-1.5 text-[10px] tracking-[0.14em] text-white/40 uppercase">
                <Icon name={icon} size={11} /> {label}
              </div>
              <div className="mt-1 truncate font-medium">{value}</div>
            </div>
          ))}
        </section>

        <section className="mt-10">
          <div>
            <h2 className="font-display text-2xl">About</h2>
            <p className="mt-3 leading-relaxed whitespace-pre-line text-white/70">{tool.description || tool.tagline}</p>
            <div className="mt-4 flex flex-wrap gap-1.5">
              {tool.categories.map((c) => (
                <Link key={c} to="/tools" className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-white/55 hover:text-white">
                  {c}
                </Link>
              ))}
              {tool.providesBlock && <span className="rounded-full border border-violet-300/30 px-2.5 py-0.5 text-[11px] text-violet-200">Card block</span>}
            </div>
          </div>
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

function UseButton({
  tool,
  user,
  worlds,
  redirectTo,
}: {
  tool: { id: string; name: string };
  user: { username: string } | null;
  worlds: Array<{ id: string; name: string; installed: boolean }>;
  redirectTo: string;
}) {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const cls = "inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-5 text-sm font-medium text-neutral-900 hover:bg-white/90";
  if (!user)
    return (
      <div className="flex flex-col items-start gap-1.5 sm:items-end">
        <Link to={`/signup?redirectTo=${encodeURIComponent(redirectTo)}`} className={cls}>
          Use {tool.name}
        </Link>
        <Link to={`/login?redirectTo=${encodeURIComponent(redirectTo)}`} className="text-xs text-white/50 hover:text-white">
          Already have an account? Log in
        </Link>
      </div>
    );
  if (!worlds.length)
    return (
      <Link to="/worlds" className={cls}>
        Create a world to use it
      </Link>
    );

  const install = async (w: { id: string; installed: boolean }) => {
    if (w.installed) return navigate(`/worlds/${w.id}/tools?view=library`);
    setBusy(true);
    try {
      const res = await fetch(`/api/worlds/${w.id}/tools`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ intent: "install", toolId: tool.id }) });
      if (!res.ok) throw new Error((await res.json().catch(() => ({})))?.error ?? "Couldn't install");
      toast.success(`${tool.name} added`);
      navigate(`/worlds/${w.id}/tools?view=library`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <button className={cls} disabled={busy}>
          {busy ? <Icon name="loader-circle" size={15} className="animate-spin" /> : null} Use {tool.name} <Icon name="chevron-down" size={14} />
        </button>
      </DropdownTrigger>
      <DropdownContent align="end" className="w-64">
        <DropdownLabel>Add to a world</DropdownLabel>
        {worlds.map((w) => (
          <DropdownItem key={w.id} icon={w.installed ? "check" : "plus"} onSelect={() => void install(w)}>
            {w.installed ? `Open in ${w.name}` : `Add to ${w.name}`}
          </DropdownItem>
        ))}
      </DropdownContent>
    </DropdownMenu>
  );
}
