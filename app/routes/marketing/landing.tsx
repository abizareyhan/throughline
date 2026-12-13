// The public landing page.
//
// Two rules hold this file together:
//
//  1. Everything countable is read from the data the app runs on — the type spine (DEFAULT_TYPES),
//     the starter kits (KITS), the property kinds and the live extension catalogue. A hand-written
//     feature list drifts; this cannot.
//  2. The chrome is monochrome (see `[data-surface="marketing"]` in app.css). Every colour you see
//     belongs to real data: the colours a world's types carry, and the generated extension glyphs.
import { useState } from "react";
import { Link } from "react-router";
import { Logo } from "~/components/Logo";
import { Icon } from "~/components/ui/Icon";
import { LiveEmbed, SHOTS, ShotFrame, TOOL_SHOTS } from "~/features/marketing/shots";
import { listCatalog } from "~/features/tools/catalog.server";
import { ToolBadge } from "~/features/tools/ui";
import { getUser } from "~/lib/auth.server";
import { DEFAULT_TYPES } from "~/lib/defaults";
import { redirectToSetupIfNeeded } from "~/lib/instance.server";
import { KITS } from "~/lib/kits";
import { PROPERTY_KINDS } from "~/lib/types";
import type { Route } from "./+types/landing";

/** Reads best top-to-bottom: what a world is made of, then what you bolt onto it. */
const CATEGORY_ORDER = ["Worldbuilding", "Writing", "Game Development", "Game Dev", "TTRPG", "Audio", "Utilities"];

export async function loader({ request }: Route.LoaderArgs) {
  await redirectToSetupIfNeeded();
  const user = await getUser(request).catch(() => null);
  // The catalogue is a nicety, not the point of the page — never let it take the landing page down.
  const catalog = await listCatalog().catch(() => []);

  const tools = catalog.map((t) => ({
    slug: t.slug,
    name: t.name,
    tagline: t.tagline,
    description: t.description || t.tagline,
    icon: t.icon,
    badge: t.badge,
    category: t.category,
    providesBlock: t.providesBlock,
    ownDocKind: Boolean(t.docKind) && t.docKind !== "tool",
    defaultInstalled: t.defaultInstalled,
  }));

  const categories = [...new Set(tools.map((t) => t.category))].sort((a, b) => {
    const ia = CATEGORY_ORDER.indexOf(a);
    const ib = CATEGORY_ORDER.indexOf(b);
    return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || a.localeCompare(b);
  });

  return {
    user: user ? { username: user.username } : null,
    propertyKinds: [...PROPERTY_KINDS],
    spine: DEFAULT_TYPES.map((t) => ({
      name: t.name,
      plural: t.pluralName,
      icon: t.icon,
      color: t.color,
      properties: t.properties.map((p) => p.name),
      subtypes: t.subtypes,
      sections: t.template.blocks.map((b) => b.title ?? ""),
    })),
    kits: KITS.map((k) => ({
      id: k.id,
      name: k.name,
      tagline: k.tagline,
      icon: k.icon,
      color: k.color,
      genres: k.genres,
      types: k.types.map((t) => ({ name: t.name, plural: t.pluralName, icon: t.icon, color: t.color })),
      relationships: k.relationships.map((r) => r.name),
    })),
    tools,
    categories,
  };
}

const DESCRIPTION =
  "Throughline is a workspace for invented worlds: typed entries, maps, timelines and relationships, with a wiki you can publish. Built for any genre, not just fantasy.";

export const meta: Route.MetaFunction = () => [
  { title: "Throughline — keep every world consistent" },
  { name: "description", content: DESCRIPTION },
  { property: "og:title", content: "Throughline — keep every world consistent" },
  { property: "og:description", content: DESCRIPTION },
  { property: "og:type", content: "website" },
  { name: "theme-color", content: "#0b0a0a" },
];

type Data = Route.ComponentProps["loaderData"];
type User = Data["user"];
type Kit = Data["kits"][number];
type Tool = Data["tools"][number];
type SpineType = Data["spine"][number];

/* ─── Page furniture ─────────────────────────────────────────────────────── */

const SHELL = "mx-auto w-full max-w-[64rem] px-6";

function Cta({ user, tone = "solid" }: { user: User; tone?: "solid" | "quiet" }) {
  const label = user ? "Open your worlds" : "Start a world";
  return (
    <Link
      to={user ? "/worlds" : "/signup"}
      className={
        tone === "solid"
          ? "inline-flex h-11 shrink-0 items-center rounded-full bg-fg px-6 text-[14px] font-semibold text-[var(--tl-bg)] transition hover:opacity-85"
          : "inline-flex h-11 shrink-0 items-center rounded-full border border-line px-6 text-[14px] font-medium text-fg transition hover:bg-white/[0.05]"
      }
    >
      {label}
    </Link>
  );
}

/**
 * Sections are numbered and ruled rather than boxed: the page is a reference to be read down, and a
 * running number tells you where you are in it without another card grid.
 */
function Section({
  n,
  id,
  title,
  lead,
  children,
  tint = false,
}: {
  n: string;
  id?: string;
  title: string;
  lead?: React.ReactNode;
  children: React.ReactNode;
  tint?: boolean;
}) {
  return (
    <section id={id} className={`scroll-mt-14 border-t border-line ${tint ? "bg-surface" : ""}`} aria-labelledby={`${n}-t`}>
      <div className={`${SHELL} py-16 sm:py-20`}>
        <div className="grid gap-x-10 gap-y-5 md:grid-cols-[6.5rem_minmax(0,1fr)]">
          <div className="pt-1.5 font-mono text-[12px] text-muted/50">{n}</div>
          <div className="min-w-0">
            <h2 id={`${n}-t`} className="mk-title max-w-2xl text-[clamp(1.5rem,3.2vw,2.1rem)]">
              {title}
            </h2>
            {lead && <p className="mt-3 max-w-[46rem] text-[15px] leading-[1.65] text-muted">{lead}</p>}
            <div className="mt-9">{children}</div>
          </div>
        </div>
      </div>
    </section>
  );
}

/** A type rendered the way the app renders it: its own icon, in its own colour. */
function TypeChip({ type, size = "md" }: { type: { plural: string; icon: string; color: string }; size?: "sm" | "md" }) {
  return (
    <span className={`inline-flex items-center gap-2 rounded-full border border-line ${size === "sm" ? "px-2.5 py-1 text-[12px]" : "px-3 py-1.5 text-[13px]"} text-fg`}>
      <span className="size-2 shrink-0 rounded-full" style={{ background: type.color }} />
      {type.plural}
    </span>
  );
}

function Nav({ user }: { user: User }) {
  const links = [
    { href: "#kits", label: "Kits" },
    { href: "#cards", label: "Cards" },
    { href: "#extensions", label: "Extensions" },
    { href: "#workspace", label: "Workspace" },
  ];
  return (
    <header className="sticky top-0 z-50 border-b border-line bg-[var(--tl-bg)]">
      <nav className={`${SHELL} flex h-14 items-center gap-7`} aria-label="Main">
        <Link to="/" className="flex items-center gap-2 text-fg">
          <Logo size={18} />
          <span className="text-[15px] font-extrabold tracking-[-0.02em]">Throughline</span>
        </Link>
        <div className="hidden flex-1 items-center gap-6 lg:flex">
          {links.map((l) => (
            <a key={l.href} href={l.href} className="text-[13px] text-muted transition hover:text-fg">
              {l.label}
            </a>
          ))}
        </div>
        <div className="flex-1 lg:hidden" />
        {user ? (
          <Link to="/worlds" className="flex h-8 items-center rounded-full bg-fg px-4 text-[13px] font-semibold text-[var(--tl-bg)] transition hover:opacity-85">
            Your worlds
          </Link>
        ) : (
          <>
            <Link to="/login" className="text-[13px] text-muted transition hover:text-fg">
              Log in
            </Link>
            <Link to="/signup" className="flex h-8 items-center rounded-full bg-fg px-4 text-[13px] font-semibold text-[var(--tl-bg)] transition hover:opacity-85">
              Create an account
            </Link>
          </>
        )}
      </nav>
    </header>
  );
}

/* ─── 02 · The spine ─────────────────────────────────────────────────────── */

const PROP_KIND_LABEL: Record<string, string> = {
  text: "Text",
  number: "Number",
  card: "Link to one card",
  cards: "Link to many cards",
  tags: "Tags",
  date: "Date",
  select: "Options",
  url: "URL",
  boolean: "Checkbox",
};

function Spine({ spine, propertyKinds }: { spine: SpineType[]; propertyKinds: string[] }) {
  return (
    <>
      <ul className="divide-y divide-line border-y border-line">
        {spine.map((t) => (
          <li key={t.name} className="grid gap-x-6 gap-y-2 py-4 sm:grid-cols-[10rem_minmax(0,1fr)]">
            <div className="flex items-center gap-2">
              <Icon name={t.icon} size={14} style={{ color: t.color }} className="shrink-0" />
              <span className="text-[14px] font-semibold text-fg">{t.plural}</span>
            </div>
            <div className="min-w-0 space-y-1.5">
              <p className="text-[13px] leading-relaxed text-muted">
                <span className="text-fg">Properties</span> {t.properties.join(" · ")}
              </p>
              <p className="text-[13px] leading-relaxed text-muted">
                <span className="text-fg">Opens with</span> {t.sections.join(" · ")}
              </p>
              {t.subtypes.length > 0 && (
                <p className="text-[13px] leading-relaxed text-muted">
                  <span className="text-fg">Subtypes</span> {t.subtypes.join(" · ")}
                </p>
              )}
            </div>
          </li>
        ))}
      </ul>
      <div className="mt-8">
        <p className="text-[12px] font-medium text-muted">The {propertyKinds.length} property kinds</p>
        <div className="mt-3 flex flex-wrap gap-1.5">
          {propertyKinds.map((k) => (
            <span key={k} className="rounded-full border border-line px-3 py-1 text-[12.5px] text-muted">
              {PROP_KIND_LABEL[k] ?? k}
            </span>
          ))}
        </div>
      </div>
    </>
  );
}

/* ─── 03 · Starter kits ──────────────────────────────────────────────────── */

/**
 * The genre-neutral claim is argued, not asserted: pick any kit and watch the same spine take on
 * that project's vocabulary. It opens on "General" — leading with a genre would be exactly the
 * recommendation the product declines to make.
 */
function KitExplorer({ kits }: { kits: Kit[] }) {
  const [activeId, setActiveId] = useState(kits[0]?.id ?? "general");
  const active = kits.find((k) => k.id === activeId) ?? kits[0];
  if (!active) return null;

  return (
    <div className="grid gap-x-10 gap-y-6 lg:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
      <div className="flex flex-wrap gap-1 lg:flex-col lg:flex-nowrap lg:gap-0 lg:divide-y lg:divide-line lg:border-y lg:border-line">
        {kits.map((k) => {
          const on = k.id === active.id;
          return (
            <button
              key={k.id}
              type="button"
              aria-pressed={on}
              onClick={() => setActiveId(k.id)}
              className={`flex items-center gap-2.5 rounded-full px-3 py-2 text-left text-[13.5px] transition lg:rounded-none lg:px-0 lg:py-2.5 ${
                on ? "bg-white/[0.07] font-semibold text-fg lg:bg-transparent" : "text-muted hover:text-fg"
              }`}
            >
              <Icon name={k.icon} size={14} style={{ color: k.color }} className="shrink-0" />
              <span className="truncate">{k.name}</span>
              {on && <Icon name="arrow-right" size={13} className="ml-auto hidden shrink-0 text-accent lg:block" />}
            </button>
          );
        })}
      </div>

      <div role="region" aria-live="polite" aria-label="Selected starter kit" className="min-w-0 self-start border-t border-line pt-5 lg:border-t-0 lg:pt-0">
        <h3 className="mk-title text-[20px]">{active.name}</h3>
        <p className="mt-1.5 max-w-[42rem] text-[13.5px] leading-relaxed text-muted">{active.tagline}</p>

        <p className="mt-7 text-[12px] font-medium text-muted">Types it creates</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {active.types.map((t) => (
            <TypeChip key={t.name} type={t} />
          ))}
        </div>

        <p className="mt-6 text-[12px] font-medium text-muted">Relationships it names</p>
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {active.relationships.map((r) => (
            <span key={r} className="rounded-full border border-line px-3 py-1 text-[12.5px] text-muted">
              {r}
            </span>
          ))}
        </div>

        <p className="mt-7 border-t border-line pt-4 text-[13px] leading-relaxed text-muted">
          Every name above is a starting point. Rename a type, add properties, delete what you do not need — a kit is the first five
          minutes, not a cage.
        </p>
      </div>
    </div>
  );
}

/* ─── 04 · Cards ─────────────────────────────────────────────────────────── */

/** The ten block kinds a card can hold (CardBlockKind in app/collab/kinds.ts). */
const BLOCKS = [
  { icon: "align-left", label: "Text", body: "Rich text with links, headings and embeds — the ordinary body of an entry." },
  { icon: "image", label: "Media", body: "A single image, video or audio file from the world's media library." },
  { icon: "images", label: "Gallery", body: "A grid of images with captions, for reference art and photo sets." },
  { icon: "map", label: "Map", body: "A whole map, pins and all, rendered inline on the card." },
  { icon: "layout-grid", label: "Canvas", body: "An infinite board of cards, notes, sections and freehand sketches." },
  { icon: "chart-gantt", label: "Timeline", body: "Events on a calendar of your own design, scoped to this entry." },
  { icon: "network", label: "Connections", body: "A relationship tree or web, drawn from the links you have already made." },
  { icon: "sticky-note", label: "Note", body: "A loose scratch page that needs no type of its own." },
  { icon: "puzzle", label: "Extension", body: "Any extension that provides a block — a radar chart, a table, a dialogue tree." },
  { icon: "file-text", label: "Linked doc", body: "Another document, transcluded so it stays in one place." },
];

const EXAMPLE_VALUES = ["Harbourmaster", "Dock Authority", "Saltmere", "Active"];

function CardAnatomy({ character }: { character: SpineType }) {
  return (
    <div className="grid gap-x-10 gap-y-9 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
      <div className="self-start overflow-hidden rounded-xl border border-line bg-surface lg:sticky lg:top-20">
        <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
          <Icon name={character.icon} size={13} style={{ color: character.color }} />
          <span className="text-[12px]" style={{ color: character.color }}>
            {character.name}
          </span>
          <span className="ml-auto text-[11px] text-muted/60">card</span>
        </div>
        <div className="px-4 pt-4 pb-5">
          <h3 className="mk-title text-[19px]">Ileana Vasquez</h3>
          <dl className="mt-4 space-y-2.5">
            {character.properties.map((name, i) => (
              <div key={name} className="flex items-baseline gap-3 text-[13px]">
                <dt className="w-[86px] shrink-0 truncate text-muted">{name}</dt>
                <dd className="min-w-0 flex-1 text-fg">{EXAMPLE_VALUES[i] ?? "—"}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-5 space-y-2 border-t border-line pt-4">
            {character.sections.map((s) => (
              <div key={s} className="flex items-center gap-2 text-[12.5px] text-muted">
                <Icon name="align-left" size={11} className="shrink-0 opacity-50" />
                {s}
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="min-w-0">
        <p className="text-[14px] leading-[1.7] text-muted">
          A property is a date, a number, a set of options, or a link to another card — never a string you have to keep spelling the
          same way. Because links are real, the card at the other end knows about them: open a place and everyone based there is
          already listed. Below the properties, a card is an ordered stack of blocks, and any of these can sit in any card.
        </p>
        <ul className="mt-7 divide-y divide-line border-y border-line">
          {BLOCKS.map((b) => (
            <li key={b.label} className="flex items-start gap-3.5 py-3">
              <Icon name={b.icon} size={14} className="mt-0.5 shrink-0 text-muted/70" />
              <div className="min-w-0">
                <span className="text-[13.5px] font-semibold text-fg">{b.label}</span>
                <p className="mt-0.5 text-[13px] leading-relaxed text-muted">{b.body}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

/* ─── 05 · Extensions ────────────────────────────────────────────────────── */

function ToolShowcase({ tool }: { tool: Tool }) {
  const shot = TOOL_SHOTS[tool.slug];
  return (
    <li>
      <Link to={`/t/${tool.slug}`} className="group block">
        {shot ? (
          <ShotFrame shot={shot} className="transition group-hover:border-white/25" />
        ) : (
          <div className="flex h-[196px] items-center justify-center rounded-lg border border-dashed border-line px-6 text-center text-[12.5px] text-muted/70">
            No sample of this one in the demo worlds yet
          </div>
        )}
        <div className="mt-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[14.5px] font-bold text-fg transition group-hover:text-accent">{tool.name}</span>
            <ToolBadge badge={tool.badge} />
            {tool.defaultInstalled && <span className="text-[11.5px] text-muted/70">on by default</span>}
          </div>
          <p className="mt-1.5 text-[13px] leading-relaxed text-muted">{tool.description}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
            {tool.ownDocKind && (
              <span className="inline-flex items-center gap-1 text-[11.5px] text-muted/75">
                <Icon name="file-plus" size={11} /> Its own document kind
              </span>
            )}
            {tool.providesBlock && (
              <span className="inline-flex items-center gap-1 text-[11.5px] text-muted/75">
                <Icon name="square-plus" size={11} /> Adds a card block
              </span>
            )}
          </div>
        </div>
      </Link>
    </li>
  );
}

/** A feature shown rather than described: the real screen, then what it is. */
function Showcase({ shot, icon, title, body }: { shot: (typeof SHOTS)[keyof typeof SHOTS]; icon: string; title: string; body: string }) {
  return (
    <li>
      <ShotFrame shot={shot} />
      <div className="mt-3.5 flex items-start gap-2.5">
        <Icon name={icon} size={15} className="mt-0.5 shrink-0 text-muted/70" />
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-fg">{title}</h3>
          <p className="mt-1 text-[13px] leading-relaxed text-muted">{body}</p>
        </div>
      </div>
    </li>
  );
}

const SDK_SNIPPET = `<!-- One HTML file. The SDK is window.tl -->
<h2>Quest board</h2>
<ul id="list"></ul>

<script>
  tl.ready(async ({ data, readOnly }) => {
    // every card in the world
    const cards = await tl.listCards()
    render(data.quests || [], cards)
  })

  // Saving is collaborative — everyone sees it.
  save = (quests) => tl.setData({ quests })
  tl.onData((d) => render(d.quests, cards))
</script>`;

/* ─── 06–08 · Everything else ────────────────────────────────────────────── */

type Feature = { icon: string; title: string; body: string };

/** Workspace surfaces worth seeing, each paired with a capture of the real thing. */
const WORKSPACE_SHOWN: Array<Feature & { shot: (typeof SHOTS)[keyof typeof SHOTS] }> = [
  { icon: "house", title: "A world's home", body: "What you have been working on, the stories in flight, and the shape of the whole world in one screen.", shot: SHOTS.home },
  { icon: "command", title: "Command palette", body: "Search every document and run every action from the keyboard. This world is on a light theme — each one picks its own.", shot: SHOTS.palette },
  { icon: "globe", title: "Real-world maps", body: "Not only your own artwork: plot a setting onto real terrain, or build an indoor floor plan.", shot: SHOTS.mapReal },
  { icon: "puzzle", title: "Extensions, per world", body: "Turn any extension on or off for a world, and write your own when none of them fit.", shot: SHOTS.tools },
];

/** The rest: real, but nothing to look at. A list is the honest format. */
const WORKSPACE_REST: Feature[] = [
  { icon: "search", title: "Search", body: "Full-text across every card, note and document in the world." },
  { icon: "wand-sparkles", title: "Auto-linking", body: "Entity detection turns names you have already defined into real links as you write." },
  { icon: "shapes", title: "Type editor", body: "Design your own types: properties, subtypes, icon, colour, orientation and the template new entries open with." },
  { icon: "whole-word", title: "Vocabulary", body: "Rename every term the interface uses, per world. If your project calls them Houses, it says Houses." },
  { icon: "archive", title: "Archive", body: "Retire cards you are done with without deleting anything." },
  { icon: "square-plus", title: "Quick create", body: "Make a new entry without leaving the thing you were writing." },
];

const PUBLISHING_SHOWN: Array<Feature & { shot: (typeof SHOTS)[keyof typeof SHOTS] }> = [
  { icon: "book-open-text", title: "A wiki", body: "Publish any slice of a world as a readable site, on your own domain. Anything you mark private stays out of it.", shot: SHOTS.wikiPublic },
  { icon: "pen-line", title: "Manuscript", body: "Write the long-form draft beside the world it belongs to, in chapters, with your entries still linked inside the prose.", shot: SHOTS.manuscript },
  { icon: "waypoints", title: "Story flows", body: "Build a branching story as a map of scenes, choices and variables, then playtest it without leaving the editor.", shot: SHOTS.storyflow },
];

const PUBLISHING_REST: Feature[] = [
  { icon: "globe", title: "Your own domain", body: "A world address on the instance, or a custom domain with the DNS instructions built in." },
  { icon: "share-2", title: "Share links", body: "Hand someone one link to a single card, one map, or the whole trail you followed to get there." },
];

const OWNERSHIP: Feature[] = [
  { icon: "users", title: "Live collaboration", body: "Multiple people in the same document at once, with owner, admin, editor and viewer roles." },
  { icon: "languages", title: "Bilingual interface", body: "The workspace speaks English and Bahasa Indonesia, and the language your content is written in is tracked separately." },
  { icon: "bot", title: "MCP server", body: "Connect an AI agent over Model Context Protocol, with tools for cards, maps, trees, timelines, stories, media and the wiki." },
  { icon: "arrow-down-up", title: "Import and export", body: "Bring a world in from Markdown, take everything out again — text, images and structure — whenever you want." },
  { icon: "server", title: "Self-hosted", body: "One Postgres database and one folder of uploads. No tenant you are a guest in, no plan to outgrow." },
];

function FeatureList({ items }: { items: Feature[] }) {
  return (
    <ul className="grid gap-x-10 gap-y-0 sm:grid-cols-2">
      {items.map((f) => (
        <li key={f.title} className="flex items-start gap-3.5 border-t border-line py-4">
          <Icon name={f.icon} size={15} className="mt-0.5 shrink-0 text-muted/70" />
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-semibold text-fg">{f.title}</h3>
            <p className="mt-1 text-[13px] leading-relaxed text-muted">{f.body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}

/* ─── Page ───────────────────────────────────────────────────────────────── */

export default function Landing({ loaderData }: Route.ComponentProps) {
  const { user, spine, propertyKinds, kits, tools, categories } = loaderData;
  const genreKits = kits.filter((k) => k.genres.length > 0).length;
  const blockTools = tools.filter((t) => t.providesBlock).length;

  return (
    <div data-surface="marketing" className="min-h-screen">
      <Nav user={user} />

      {/* Hero. One claim, then the six slots the entire product is built on. */}
      <section className={`${SHELL} pt-20 pb-16 sm:pt-28 sm:pb-20`} aria-labelledby="hero-title">
        <h1 id="hero-title" className="mk-display max-w-[16ch] text-[clamp(2.6rem,7vw,4.6rem)]">
          Keep every world consistent.
        </h1>
        <p className="mt-6 max-w-[38rem] text-[17px] leading-[1.6] text-muted">
          A workspace for the things you invent — the people, places and events, how they connect, and when they happened.
          Structured enough to trust, quiet enough to write in.
        </p>
        <div className="mt-9 flex flex-wrap items-center gap-3">
          <Cta user={user} />
          <a href="#extensions" className="inline-flex h-11 items-center gap-2 rounded-full border border-line px-6 text-[14px] font-medium text-fg transition hover:bg-white/[0.05]">
            See everything in it
            <Icon name="arrow-down" size={14} className="text-muted" />
          </a>
        </div>

        <ShotFrame shot={SHOTS.card} className="mt-14" priority />

        <dl className="mt-14 grid grid-cols-2 gap-x-8 gap-y-7 border-t border-line pt-8 sm:grid-cols-4">
          {[
            { n: kits.length, label: "starter kits", sub: `${genreKits} genre, ${kits.length - genreKits} neutral` },
            { n: tools.length, label: "extensions", sub: `${blockTools} add a card block` },
            { n: BLOCKS.length, label: "block kinds", sub: "in any card" },
            { n: propertyKinds.length, label: "property kinds", sub: "dates to card links" },
          ].map((s) => (
            <div key={s.label}>
              <dd className="mk-title text-[2.4rem] leading-none">{s.n}</dd>
              <dt className="mt-2 text-[13px] font-semibold text-fg">{s.label}</dt>
              <dd className="mt-0.5 text-[12.5px] text-muted">{s.sub}</dd>
            </div>
          ))}
        </dl>
      </section>

      <Section
        n="01"
        title="Six slots, no genre."
        tint
        lead="Every world starts on the same neutral spine — the parts any setting has, whatever it is about. These are the defaults, and all of it is editable the moment you disagree."
      >
        <Spine spine={spine} propertyKinds={propertyKinds} />
      </Section>

      <Section
        n="02"
        id="kits"
        title="It does not assume your genre."
        lead={
          <>
            Want a head start? {kits.length} kits ship — two of them genre-neutral, and fantasy is one of the other {genreKits}. Pick
            one and see exactly what it would build before you commit to anything.
          </>
        }
      >
        <KitExplorer kits={kits} />
      </Section>

      <Section
        n="03"
        id="cards"
        title="Every entry is a card with a shape."
        tint
        lead="Not a blank document you have to remember the conventions for. A card knows what type it is, which properties that type carries, and which sections it opens with."
      >
        <CardAnatomy character={spine[0]} />
      </Section>

      <Section
        n="04"
        id="extensions"
        title="Maps, chat, dialogue, ambience — and room for what is missing."
        lead={
          <>
            A world is not only cards. Extensions add whole document kinds and card blocks, and you switch them on per world. All{" "}
            {tools.length} of these ship in the box; nothing is sold separately, ranked or held back.
          </>
        }
      >
        <div className="space-y-14">
          {categories.map((cat) => {
            const inCat = tools.filter((t) => t.category === cat);
            if (!inCat.length) return null;
            return (
              <div key={cat}>
                <p className="border-b border-line pb-2.5 text-[13px] font-semibold text-fg">{cat}</p>
                <ul className="mt-4 grid gap-x-7 gap-y-10 sm:grid-cols-2">
                  {inCat.map((t) => (
                    <ToolShowcase key={t.slug} tool={t} />
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
        <Link to="/tools" className="mt-9 inline-flex items-center gap-2 text-[13.5px] font-semibold text-accent transition hover:opacity-80">
          The full extensions reference
          <Icon name="arrow-right" size={14} />
        </Link>
      </Section>

      <Section
        n="05"
        title="If none of them fit, write the one that does."
        tint
        lead="An extension is a single HTML file. It runs sandboxed inside a world, reads your cards, and saves collaborative data through a small SDK — no build step, no publishing queue, no review to wait on."
      >
        <ShotFrame shot={SHOTS.tools} />
        <div className="mt-10 grid gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
          <ul className="space-y-3 self-start">
            {[
              "Runs in a sandboxed iframe — it cannot touch the rest of the app",
              "Reads the world's cards through tl.listCards()",
              "Saves through tl.setData(), so edits sync between collaborators",
              "Lives in one world, or shared with everyone on your instance",
            ].map((x) => (
              <li key={x} className="flex gap-2.5 text-[13.5px] leading-relaxed text-muted">
                <Icon name="check" size={14} className="mt-0.5 shrink-0 text-muted/70" />
                {x}
              </li>
            ))}
          </ul>
          <div className="overflow-hidden rounded-xl border border-line bg-[var(--tl-bg)]">
            <div className="flex items-center gap-2 border-b border-line px-3.5 py-2.5">
              <span className="size-2 rounded-full bg-accent/50" />
              <span className="font-mono text-[11px] text-muted">quest-board.html</span>
            </div>
            <pre className="overflow-x-auto px-3.5 py-4 font-mono text-[11.5px] leading-[1.75] text-muted">
              <code>{SDK_SNIPPET}</code>
            </pre>
          </div>
        </div>
      </Section>

      <Section
        n="06"
        id="workspace"
        title="The rest of the workspace."
        lead="The parts that are not documents at all — the navigation, the memory, and the knobs that let a world look and sound like itself."
      >
        <ul className="grid gap-x-7 gap-y-10 sm:grid-cols-2">
          {WORKSPACE_SHOWN.map((f) => (
            <Showcase key={f.title} {...f} />
          ))}
        </ul>
        <p className="mt-14 border-b border-line pb-2.5 text-[13px] font-semibold text-fg">And the quieter ones</p>
        <div className="mt-2">
          <FeatureList items={WORKSPACE_REST} />
        </div>
      </Section>

      <Section n="07" title="A world is no good locked in a tool." tint lead="When it is time to show someone, Throughline gets out of the way.">
        <ul className="grid gap-x-7 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {PUBLISHING_SHOWN.map((f) => (
            <Showcase key={f.title} {...f} />
          ))}
        </ul>
        {/* Not a screenshot: /play/:slug needs no account, so the page itself is embedded and playable. */}
        <div className="mt-14 border-t border-line pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h3 className="text-[15px] font-bold text-fg">Try one, here.</h3>
            <a
              href="/play/the-early-shift"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 text-[13px] text-muted transition hover:text-fg"
            >
              Open it full size
              <Icon name="arrow-up-right" size={13} />
            </a>
          </div>
          <p className="mt-1.5 max-w-[46rem] text-[13px] leading-relaxed text-muted">
            This is the real published story running below, not a picture of one — make a choice and it will follow you. It is a
            sample world; a story of yours would sit on a link of your own.
          </p>
          <LiveEmbed src="/play/the-early-shift" title="The Early Shift — a playable sample story" className="mt-5" height={620} />
        </div>

        <div className="mt-12">
          <FeatureList items={PUBLISHING_REST} />
        </div>
      </Section>

      <Section n="08" title="Yours, in every sense." lead="Shared with the people you choose, readable by the machines you point at it, and portable the day you want to leave.">
        <FeatureList items={OWNERSHIP} />
      </Section>

      <section className="border-t border-line bg-surface">
        <div className={`${SHELL} flex flex-wrap items-end justify-between gap-8 py-20`}>
          <div>
            <h2 className="mk-display max-w-[14ch] text-[clamp(2rem,4.6vw,3rem)]">Start with six slots and a name.</h2>
            <p className="mt-4 max-w-[34rem] text-[15px] leading-relaxed text-muted">
              Pick a kit or skip it. Everything you create stays yours, in a format you can walk away with.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Cta user={user} />
            <Link to="/tools" className="inline-flex h-11 shrink-0 items-center rounded-full border border-line px-6 text-[14px] font-medium text-fg transition hover:bg-white/[0.05]">
              Browse extensions
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className={`${SHELL} flex flex-wrap items-center gap-x-6 gap-y-2 py-10 text-[13px] text-muted`}>
          <span className="flex items-center gap-2 font-semibold text-fg">
            <Logo size={14} />
            Throughline
          </span>
          <Link to="/tools" className="transition hover:text-fg">
            Extensions
          </Link>
          <a href="#kits" className="transition hover:text-fg">
            Starter kits
          </a>
          <a href="#workspace" className="transition hover:text-fg">
            Workspace
          </a>
          <Link to="/login" className="transition hover:text-fg">
            Log in
          </Link>
        </div>
      </footer>
    </div>
  );
}
