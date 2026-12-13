import { and, eq, inArray, isNull } from "drizzle-orm";
import { useEffect, useLayoutEffect, useRef } from "react";
import { redirect, useSearchParams, type ShouldRevalidateFunctionArgs } from "react-router";
import { requireWorld } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { touchRecent } from "~/lib/world.server";
import type { EditorDoc } from "~/workspace/editor-types";
import { Panel } from "~/workspace/Panel";
import { MAX_COLUMNS } from "~/workspace/panels";
import { registerStrip, setVisibleColumns } from "~/workspace/columns";
import { useTabs } from "~/workspace/tabs";
import type { Route } from "./+types/doc";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { world, user } = await requireWorld(request, params.worldId);
  const url = new URL(request.url);
  const ids = [params.docId, ...(url.searchParams.get("with")?.split(",").filter(Boolean) ?? [])].slice(0, MAX_COLUMNS);
  const d = schema.documents;
  const rows = await db
    .select({
      id: d.id,
      worldId: d.worldId,
      kind: d.kind,
      title: d.title,
      typeId: d.typeId,
      toolId: d.toolId,
      coverUrl: d.coverUrl,
      coverOrientation: d.coverOrientation,
      aliases: d.aliases,
      hidden: d.hidden,
      content: d.content,
      meta: d.meta,
      updatedAt: d.updatedAt,
    })
    .from(d)
    .where(and(eq(d.worldId, world.id), inArray(d.id, ids), isNull(d.archivedAt)));
  const primary = rows.find((r) => r.id === params.docId);
  if (!primary) throw new Response("Document not found", { status: 404 });
  // Manuscript drafts, story notes and interactive story flows live in their story, not the World Editor.
  const storyId = (primary.meta as { storyId?: string } | null)?.storyId;
  if (storyId && (primary.kind === "draft" || primary.kind === "note" || primary.kind === "storyflow")) throw redirect(`/worlds/${world.id}/manuscript/${storyId}`);
  await touchRecent(user.id, world.id, params.docId);
  const docs: EditorDoc[] = ids
    .map((id) => rows.find((r) => r.id === id))
    .filter((r): r is (typeof rows)[number] => !!r)
    .map((r) => ({ ...r, updatedAt: r.updatedAt.toISOString() }) as EditorDoc);
  return { docs };
}

export function shouldRevalidate({ currentUrl, nextUrl, formMethod, defaultShouldRevalidate }: ShouldRevalidateFunctionArgs) {
  if (!formMethod && currentUrl.pathname === nextUrl.pathname && currentUrl.searchParams.get("with") === nextUrl.searchParams.get("with")) return false;
  return defaultShouldRevalidate;
}

/**
 * Where each column was scrolled, per workspace tab, so switching tabs brings you back to the same
 * spot. Kept in memory only: only the active tab is mounted, since every column is a live editor.
 */
const scrollMemory = new Map<string, { path: number[]; top: number; left: number }>();
const stripMemory = new Map<string, number>();

/** Child-index path from a column to the element that scrolled inside it. */
function pathTo(root: Element, el: Element) {
  const path: number[] = [];
  for (let n: Element | null = el; n && n !== root; n = n.parentElement) {
    if (!n.parentElement) return null;
    path.unshift([...n.parentElement.children].indexOf(n));
  }
  return path;
}

function follow(root: Element, path: number[]) {
  let n: Element | undefined = root;
  for (const i of path) n = n?.children[i];
  return n ?? null;
}

/**
 * The column stack. Each document you follow becomes a column to the right of the one you came
 * from; the trail scrolls horizontally and snaps, and opening a new column scrolls it into view.
 * Each workspace tab gets its own stack (keyed by tab, so switching tabs remounts the columns).
 */
export default function DocRoute({ loaderData }: Route.ComponentProps) {
  const { activeId } = useTabs();
  const [sp] = useSearchParams();
  // The URL's tab first: it is already right on the render that shows the new tab's documents.
  const tabId = sp.get("tab") ?? activeId;
  return <Columns key={tabId} tabId={tabId} docs={loaderData.docs} />;
}

function Columns({ tabId, docs }: { tabId: string; docs: EditorDoc[] }) {
  const scroller = useRef<HTMLDivElement>(null);
  const count = docs.length;
  const mounted = useRef(false);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    if (!mounted.current && stripMemory.has(tabId)) el.scrollLeft = stripMemory.get(tabId)!;
    else el.scrollTo({ left: el.scrollWidth, behavior: count > 1 && mounted.current ? "smooth" : "auto" });
    mounted.current = true;
  }, [count, tabId]);

  // Tell the trail (tab row) which columns are on screen: at least half of the column, or half
  // of the strip for a column wider than it.
  const docKey = docs.map((d) => d.id).join(",");
  useEffect(() => {
    const strip = scroller.current;
    if (!strip) return;
    registerStrip(strip);
    let frame = 0;
    const measure = () => {
      frame = 0;
      const box = strip.getBoundingClientRect();
      const ids = [...strip.querySelectorAll<HTMLElement>("[data-doc-id]")]
        .filter((col) => {
          const r = col.getBoundingClientRect();
          const overlap = Math.min(r.right, box.right) - Math.max(r.left, box.left);
          return overlap >= Math.min(r.width, box.width) / 2;
        })
        .map((col) => col.dataset.docId!);
      setVisibleColumns(ids);
    };
    const schedule = () => (frame ||= requestAnimationFrame(measure));
    const resize = new ResizeObserver(schedule);
    resize.observe(strip);
    strip.querySelectorAll("[data-doc-id]").forEach((col) => resize.observe(col));
    strip.addEventListener("scroll", schedule, { passive: true });
    measure();
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      strip.removeEventListener("scroll", schedule);
      registerStrip(null);
    };
  }, [docKey]);

  // Remember scroll positions as they change…
  useEffect(() => {
    const strip = scroller.current;
    if (!strip) return;
    const onScroll = (e: Event) => {
      const el = e.target as Element;
      if (el === strip) return void stripMemory.set(tabId, strip.scrollLeft);
      const col = el.closest?.<HTMLElement>("[data-doc-id]");
      const path = col && pathTo(col, el);
      if (col && path) scrollMemory.set(`${tabId}:${col.dataset.docId}`, { path, top: el.scrollTop, left: el.scrollLeft });
    };
    strip.addEventListener("scroll", onScroll, { capture: true, passive: true });
    return () => strip.removeEventListener("scroll", onScroll, { capture: true });
  }, [tabId]);

  // …and put them back when a tab's columns mount. Editors fill in asynchronously (live collab),
  // so retry for a moment until the content is tall enough, and stop as soon as the user scrolls.
  useLayoutEffect(() => {
    const strip = scroller.current;
    if (!strip) return;
    const pending = [...strip.querySelectorAll<HTMLElement>("[data-doc-id]")]
      .map((col) => ({ col, mem: scrollMemory.get(`${tabId}:${col.dataset.docId}`) }))
      .filter((p): p is { col: HTMLElement; mem: NonNullable<typeof p.mem> } => !!p.mem);
    if (!pending.length) return;
    const timers: ReturnType<typeof setTimeout>[] = [];
    let left = pending;
    const attempt = () => {
      left = left.filter(({ col, mem }) => {
        const el = follow(col, mem.path);
        if (!el) return true;
        el.scrollTop = mem.top;
        el.scrollLeft = mem.left;
        return Math.abs(el.scrollTop - mem.top) > 2;
      });
    };
    const stop = () => timers.forEach(clearTimeout);
    attempt();
    for (const ms of [50, 150, 400, 900, 1600]) timers.push(setTimeout(attempt, ms));
    strip.addEventListener("wheel", stop, { once: true, passive: true });
    strip.addEventListener("pointerdown", stop, { once: true });
    return () => {
      stop();
      strip.removeEventListener("wheel", stop);
      strip.removeEventListener("pointerdown", stop);
    };
  }, [tabId]);

  return (
    <div
      ref={scroller}
      className="flex h-full min-w-0 snap-x snap-proximity gap-px overflow-x-auto overflow-y-hidden scrollbar-thin"
    >
      {docs.map((doc, i) => (
        <Panel key={doc.id} doc={doc} primary={i === 0} count={count} index={i} />
      ))}
    </div>
  );
}
