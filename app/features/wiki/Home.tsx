// Wiki home (Default + Traditional layouts), header pill and footer. Presentational: edit
// affordances are passed in as slots so the in-app preview and the public site share it.
import { DropdownMenu as DM } from "radix-ui";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { Select } from "~/components/ui/Select";
import { WikiStoriesSection } from "~/features/story/WikiStories";
import { useT } from "~/i18n/react";
import type { WikiGridItem } from "~/lib/types";
import type { LinkCtx } from "./DocView";
import { groupDocs, KIND_LABELS, safeSrc, typeLabel, type NavGroup, type WikiDocSummary, type WikiModel } from "./model";
import { creditLookup, ImageCredit } from "./RichText";
import { resolveColors } from "./theme";

export interface HomeSlots {
  mark?: ReactNode;
  featured?: ReactNode;
  banner?: ReactNode;
  title?: ReactNode;
  grid?: ReactNode;
  footer?: ReactNode;
  section?: (key: string) => ReactNode;
}

export interface SearchResult extends WikiDocSummary {
  snippet: string;
}

function hue(s: string) {
  return [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 11);
}

// ─── Header pill ────────────────────────────────────────────────────────────

export function WikiHeader({ model, links, homeHref, markSlot, right }: { model: WikiModel; links: LinkCtx; homeHref: string; markSlot?: ReactNode; right?: ReactNode }) {
  const groups = useMemo(() => groupDocs(model.docs, model.types, model.settings), [model]);
  const title = model.settings.title || model.world.name;
  const icon = safeSrc(model.world.iconUrl);
  const t = useT();
  return (
    <header className="sticky top-3 z-30 mx-auto flex w-[calc(100%-1.5rem)] max-w-6xl items-center gap-1 rounded-full border px-2 py-1.5 shadow-lg wk-border" style={{ background: "color-mix(in oklab, var(--wk-bg) 94%, var(--wk-text))" }}>
      <span className="relative flex shrink-0 items-center">
        <links.Link to={homeHref} className="flex items-center gap-2 rounded-full py-0.5 pr-3 pl-0.5 hover:brightness-110">
          {icon ? <img src={icon} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="wk-surface-2 wk-heading grid h-8 w-8 place-items-center rounded-full font-semibold">{title.slice(0, 1)}</span>}
          <span className="wk-heading hidden max-w-48 truncate text-sm font-semibold @xl:inline">{title}</span>
        </links.Link>
        {markSlot}
      </span>
      <nav className="wk-scroll flex min-w-0 flex-1 items-center gap-0.5 overflow-x-auto">
        {groups.map((g) => (
          <NavDropdown key={g.key} group={g} links={links} />
        ))}
        {model.stories?.length ? (
          <links.Link to={`/wiki/${model.world.slug}/stories`} className="wk-link flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm whitespace-nowrap hover:bg-[var(--wk-surface-2)]">
            <Icon name="book-open" size={13} /> {t("wikiHome.header.stories")}
          </links.Link>
        ) : null}
      </nav>
      {right}
    </header>
  );
}

function NavDropdown({ group, links }: { group: NavGroup; links: LinkCtx }) {
  const sections = group.subgroups && group.subgroups.length > 1 ? group.subgroups : [{ key: group.key, label: "", docs: group.docs }];
  return (
    <DM.Root modal={false}>
      <DM.Trigger className="wk-link flex h-8 shrink-0 items-center gap-1 rounded-full px-3 text-sm whitespace-nowrap outline-none hover:bg-[var(--wk-surface-2)] data-[state=open]:bg-[var(--wk-surface-2)]">
        {group.label}
        <Icon name="chevron-down" size={13} className="opacity-60" />
      </DM.Trigger>
      <DM.Content
        align="start"
        sideOffset={8}
        className="wk-scroll wk-border z-40 max-h-[60vh] w-64 overflow-y-auto rounded-2xl border p-1.5 text-sm shadow-2xl"
        style={{ background: "var(--wk-bg)", color: "var(--wk-text)", fontFamily: "var(--wk-font-body)" }}
      >
        {sections.map((s) => (
          <div key={s.key}>
            {s.label && <div className="wk-muted px-2.5 pt-2 pb-1 text-[11px] tracking-wide uppercase">{s.label}</div>}
            {s.docs.map((d) => {
              const href = links.linkFor(d.id);
              return href ? (
                <DM.Item key={d.id} asChild>
                  <links.Link to={href} className="flex items-center gap-2 rounded-lg px-2.5 py-1.5 outline-none data-[highlighted]:bg-[var(--wk-surface-2)]">
                    <MiniThumb doc={d} />
                    <span className="truncate">{d.title}</span>
                  </links.Link>
                </DM.Item>
              ) : null;
            })}
          </div>
        ))}
      </DM.Content>
    </DM.Root>
  );
}

function MiniThumb({ doc }: { doc: WikiDocSummary }) {
  const src = safeSrc(doc.coverUrl);
  return src ? <img src={src} alt="" className="h-6 w-6 shrink-0 rounded-md object-cover" /> : <Icon name={KIND_LABELS[doc.kind]?.icon ?? "file"} size={14} className="wk-muted shrink-0" />;
}

// ─── Search ─────────────────────────────────────────────────────────────────

export function SearchBox({ value, onChange, onSubmit, placeholder }: { value: string; onChange: (v: string) => void; onSubmit?: (v: string) => void; placeholder: string }) {
  const t = useT();
  return (
    <form
      role="search"
      className="relative"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit?.(value);
      }}
    >
      <Icon name="search" size={15} className="wk-muted pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2" />
      <input type="search" name="q" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="wk-input" aria-label={t("wikiHome.search.ariaLabel")} />
    </form>
  );
}

function useSearch(model: WikiModel, initial = "") {
  const [q, setQ] = useState(initial);
  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return null;
    return model.docs.filter((d) => d.title.toLowerCase().includes(t) || d.aliases.some((a) => a.toLowerCase().includes(t)));
  }, [q, model.docs]);
  return { q, setQ, filtered };
}

function SearchResultsList({ results, links, model, query }: { results: SearchResult[]; links: LinkCtx; model: WikiModel; query: string }) {
  const t = useT();
  return (
    <section className="mb-6">
      <h2 className="wk-muted mb-2 text-xs tracking-wide uppercase">
        {t("wikiHome.search.resultsFor", { count: results.length, query })}
      </h2>
      <ul className="wk-divide wk-surface wk-border overflow-hidden rounded-2xl border">
        {results.map((r) => {
          const href = links.linkFor(r.id);
          return href ? (
            <li key={r.id}>
              <links.Link to={href} className="flex gap-3 p-3 hover:bg-[var(--wk-surface-2)]">
                <MiniThumb doc={r} />
                <span className="min-w-0">
                  <span className="block font-medium">
                    {r.title} <span className="wk-muted text-xs font-normal">· {typeLabel(r, model.types)}</span>
                  </span>
                  {r.snippet && <span className="wk-muted line-clamp-2 block text-sm">{r.snippet}</span>}
                </span>
              </links.Link>
            </li>
          ) : null;
        })}
        {!results.length && <li className="wk-muted p-4 text-sm">{t("wikiHome.search.noMatches")}</li>}
      </ul>
    </section>
  );
}

// ─── Default layout ─────────────────────────────────────────────────────────

export interface HomeProps {
  model: WikiModel;
  links: LinkCtx;
  slots?: HomeSlots;
  /** Edit Layout mode for the grid (in-app only). */
  layoutEditing?: { items: WikiGridItem[]; onChange: (items: WikiGridItem[]) => void } | null;
  /** Full-text search (public site): submitted query + results. */
  search?: { query: string; results: SearchResult[] | null; onSubmit: (q: string) => void };
}

export function WikiHome(props: HomeProps) {
  if (props.model.settings.layout !== "traditional") return <DefaultHome {...props} />;
  return (
    <>
      <TraditionalHome {...props} />
      {props.model.stories?.length ? (
        <div className="mx-auto max-w-5xl px-5 pb-10 @3xl:px-10">
          <WikiStoriesSection model={props.model} links={props.links} />
        </div>
      ) : null}
    </>
  );
}

export function orderedGridItems(model: WikiModel): WikiGridItem[] {
  const ids = new Set(model.docs.map((d) => d.id));
  if (model.settings.grid) return model.settings.grid.filter((g) => ids.has(g.id));
  const groups = groupDocs(model.docs, model.types, model.settings);
  const seen = new Set<string>();
  const out: WikiGridItem[] = [];
  for (const g of groups)
    for (const d of g.docs)
      if (!seen.has(d.id)) {
        seen.add(d.id);
        out.push({ id: d.id, size: d.kind === "card" ? "sm" : "md" });
      }
  return out;
}

function DefaultHome({ model, links, slots, layoutEditing, search }: HomeProps) {
  const { q, setQ, filtered } = useSearch(model, search?.query ?? "");
  const byId = useMemo(() => new Map(model.docs.map((d) => [d.id, d])), [model.docs]);
  const featured = (model.settings.featuredIds ?? []).map((id) => byId.get(id)).filter(Boolean) as WikiDocSummary[];
  const title = model.settings.title || model.world.name;
  const description = model.settings.description ?? model.world.description;
  const banner = safeSrc(model.settings.bannerUrl);
  const items = layoutEditing ? layoutEditing.items : orderedGridItems(model);
  const t = useT();
  const showServerResults = search && search.results && search.query && q === search.query;

  return (
    <div className="mx-auto grid w-full max-w-6xl gap-6 px-3 pt-6 pb-10 @4xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)] @4xl:px-6">
      <div className="@4xl:sticky @4xl:top-20 @4xl:h-[calc(100vh-7rem)] @4xl:min-h-[28rem]">
        <FeaturedCarousel docs={featured} model={model} links={links} slot={slots?.featured} />
      </div>
      <div className="min-w-0">
        <div className="wk-surface-2 wk-border relative mb-5 overflow-hidden rounded-3xl border" style={{ aspectRatio: "3 / 1" }}>
          {banner ? (
            <>
              <img src={banner} alt="" className="absolute inset-0 h-full w-full object-cover" />
              <ImageCredit credit={creditLookup(model.credits)(banner)} overlay="left" />
            </>
          ) : (
            <div className="wk-muted absolute inset-0 grid place-items-center text-sm" style={{ background: `linear-gradient(135deg, hsl(${hue(title)} 40% 40% / .35), transparent)` }}>
              {slots?.banner ? t("wikiHome.banner.empty") : null}
            </div>
          )}
          {slots?.banner && <div className="absolute right-3 bottom-3">{slots.banner}</div>}
        </div>
        <div className="mb-1 flex items-start gap-3">
          <h1 className="wk-heading min-w-0 flex-1 text-4xl leading-tight font-semibold @3xl:text-5xl">{title}</h1>
          {slots?.title}
        </div>
        {description && <p className="wk-muted mb-5 max-w-2xl">{description}</p>}
        <div className="mb-5">
          <SearchBox value={q} onChange={setQ} onSubmit={search?.onSubmit} placeholder={t("wikiHome.search.placeholder", { name: model.world.name })} />
        </div>
        {showServerResults ? (
          <SearchResultsList results={search!.results!} links={links} model={model} query={search!.query} />
        ) : filtered ? (
          <SearchResultsList results={filtered.map((d) => ({ ...d, snippet: d.aliases.join(", ") }))} links={links} model={model} query={q} />
        ) : (
          <>
            {slots?.grid && <div className="mb-3 flex justify-end">{slots.grid}</div>}
            <CardGrid items={items} byId={byId} model={model} links={links} editing={layoutEditing ?? null} />
          </>
        )}
        <WikiStoriesSection model={model} links={links} />
        <WikiFooter model={model} slot={slots?.footer} />
      </div>
    </div>
  );
}

function FeaturedCarousel({ docs, model, links, slot }: { docs: WikiDocSummary[]; model: WikiModel; links: LinkCtx; slot?: ReactNode }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const t = useT();
  const n = docs.length;
  const idx = n ? i % n : 0;
  useEffect(() => {
    if (n < 2 || paused) return;
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
    const t = setInterval(() => setI((x) => (x + 1) % n), 6000);
    return () => clearInterval(t);
  }, [n, paused]);
  const d = docs[idx];
  const src = d ? safeSrc(d.coverUrl) : null;
  const href = d ? links.linkFor(d.id) : null;
  return (
    <section
      aria-roledescription="carousel"
      aria-label={t("wikiHome.featured.ariaLabel")}
      className="wk-surface-2 wk-border relative h-full min-h-[22rem] overflow-hidden rounded-3xl border"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      {d ? (
        <div key={d.id} className="wk-fade absolute inset-0">
          {src ? (
            <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />
          ) : (
            <div className="absolute inset-0" style={{ background: `radial-gradient(80% 60% at 50% 30%, hsl(${hue(d.title)} 45% 45%), hsl(${hue(d.title) + 40} 40% 12%))` }} />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/20 to-transparent" />
          <div className="absolute inset-x-0 bottom-0 p-6 text-white">
            <div className="mb-1 text-xs tracking-widest uppercase opacity-80">{typeLabel(d, model.types)}</div>
            {href ? (
              <links.Link to={href} className="wk-heading block text-3xl leading-tight font-semibold hover:underline">
                {d.title}
              </links.Link>
            ) : (
              <div className="wk-heading text-3xl font-semibold">{d.title}</div>
            )}
          </div>
        </div>
      ) : (
        <div className="wk-muted absolute inset-0 grid place-items-center p-6 text-center text-sm">
          <span className="flex flex-col items-center gap-2">
            <Icon name="gallery-horizontal-end" size={28} />
            {slot ? t("wikiHome.featured.placeholder") : model.world.name}
          </span>
        </div>
      )}
      {n > 1 && (
        <>
          <button onClick={() => setI((x) => (x - 1 + n) % n)} aria-label={t("wikiHome.featured.previous")} className="absolute top-1/2 left-3 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/35 text-white backdrop-blur hover:bg-black/55">
            <Icon name="chevron-left" size={18} />
          </button>
          <button onClick={() => setI((x) => (x + 1) % n)} aria-label={t("wikiHome.featured.next")} className="absolute top-1/2 right-3 grid h-9 w-9 -translate-y-1/2 place-items-center rounded-full bg-black/35 text-white backdrop-blur hover:bg-black/55">
            <Icon name="chevron-right" size={18} />
          </button>
          <div className="absolute right-6 bottom-6 flex gap-1.5">
            {docs.map((x, j) => (
              <button key={x.id} onClick={() => setI(j)} aria-label={t("wikiHome.featured.goTo", { n: j + 1 })} aria-current={j === idx} className={`h-1.5 rounded-full transition-all ${j === idx ? "w-5 bg-white" : "w-1.5 bg-white/50"}`} />
            ))}
          </div>
        </>
      )}
      {slot && <div className="absolute top-3 right-3">{slot}</div>}
    </section>
  );
}

const SIZE_CLASS: Record<WikiGridItem["size"], string> = {
  sm: "col-span-1 aspect-[3/4]",
  md: "col-span-2 aspect-[16/10] @2xl:aspect-auto",
  lg: "col-span-2 row-span-2 aspect-square",
};

function CardGrid({ items, byId, model, links, editing }: { items: WikiGridItem[]; byId: Map<string, WikiDocSummary>; model: WikiModel; links: LinkCtx; editing: HomeProps["layoutEditing"] }) {
  const [adding, setAdding] = useState("");
  const t = useT();
  const shown = items.filter((g) => byId.has(g.id));
  const move = (idx: number, dir: -1 | 1) => {
    if (!editing) return;
    const next = [...shown];
    const j = idx + dir;
    if (j < 0 || j >= next.length) return;
    [next[idx], next[j]] = [next[j], next[idx]];
    editing.onChange(next);
  };
  const missing = model.docs.filter((d) => !shown.some((g) => g.id === d.id));
  if (!shown.length && !editing) return <p className="wk-muted py-10 text-center text-sm">{t("wikiHome.empty")}</p>;
  return (
    <>
      <div className="grid grid-cols-2 gap-3 [grid-auto-flow:dense] @2xl:auto-rows-[minmax(9rem,auto)] @2xl:grid-cols-4">
        {shown.map((g, idx) => {
          const d = byId.get(g.id)!;
          return (
            <div key={g.id} className={`relative ${SIZE_CLASS[g.size] ?? SIZE_CLASS.sm}`}>
              <Tile doc={d} model={model} links={links} large={g.size !== "sm"} disabled={!!editing} />
              {editing && (
                <div className="absolute inset-x-1.5 top-1.5 flex items-center gap-1 rounded-full bg-black/70 p-1 text-[11px] text-white backdrop-blur">
                  {(["sm", "md", "lg"] as const).map((s) => (
                    <button key={s} onClick={() => editing.onChange(shown.map((x) => (x.id === g.id ? { ...x, size: s } : x)))} className={`h-5 w-5 rounded-full ${g.size === s ? "bg-white text-black" : "hover:bg-white/20"}`} aria-label={t(s === "sm" ? "wikiHome.grid.sizeSmall" : s === "md" ? "wikiHome.grid.sizeMedium" : "wikiHome.grid.sizeLarge")}>
                      {s === "sm" ? "S" : s === "md" ? "M" : "L"}
                    </button>
                  ))}
                  <span className="flex-1" />
                  <button onClick={() => move(idx, -1)} className="grid h-5 w-5 place-items-center rounded-full hover:bg-white/20" aria-label={t("wikiHome.grid.moveEarlier")}>
                    <Icon name="arrow-left" size={11} />
                  </button>
                  <button onClick={() => move(idx, 1)} className="grid h-5 w-5 place-items-center rounded-full hover:bg-white/20" aria-label={t("wikiHome.grid.moveLater")}>
                    <Icon name="arrow-right" size={11} />
                  </button>
                  <button onClick={() => editing.onChange(shown.filter((x) => x.id !== g.id))} className="grid h-5 w-5 place-items-center rounded-full hover:bg-rose-500/60" aria-label={t("wikiHome.grid.remove")}>
                    <Icon name="x" size={11} />
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {editing && missing.length > 0 && (
        <div className="wk-surface wk-border mt-3 flex items-center gap-2 rounded-2xl border p-2 text-sm">
          <Icon name="plus" size={14} className="wk-muted ml-1" />
          <Select
            value={adding}
            onChange={(e) => setAdding(e.target.value)}
            variant="ghost"
            portal={false}
            mode={resolveColors(model.settings).light ? "light" : "dark"}
            menuStyle={{ background: "var(--wk-bg)", color: "var(--wk-text)", borderColor: "var(--wk-border)" }}
            className="h-7 min-w-0 flex-1 px-1 text-inherit hover:bg-transparent hover:text-inherit light:hover:bg-transparent"
          >
            <option value="">{t("wikiHome.grid.addPlaceholder")}</option>
            {missing.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} ({typeLabel(d, model.types)})
              </option>
            ))}
          </Select>
          <button
            className="wk-btn"
            disabled={!adding}
            onClick={() => {
              if (!adding) return;
              editing.onChange([...shown, { id: adding, size: byId.get(adding)?.kind === "card" ? "sm" : "md" }]);
              setAdding("");
            }}
          >
            {t("common.add")}
          </button>
          <button className="wk-btn" onClick={() => editing.onChange([...shown, ...missing.map((d) => ({ id: d.id, size: (d.kind === "card" ? "sm" : "md") as WikiGridItem["size"] }))])}>
            {t("wikiHome.grid.addAll")}
          </button>
        </div>
      )}
    </>
  );
}

export function Tile({ doc, model, links, large, disabled }: { doc: WikiDocSummary; model: WikiModel; links: LinkCtx; large?: boolean; disabled?: boolean }) {
  const src = safeSrc(doc.coverUrl);
  const href = links.linkFor(doc.id);
  const inner = (
    <>
      {src ? (
        <img src={src} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover transition duration-500 group-hover:scale-[1.03]" />
      ) : (
        <div className="absolute inset-0 grid place-items-center" style={{ background: `linear-gradient(160deg, hsl(${hue(doc.title)} 35% 42%), hsl(${hue(doc.title) + 50} 35% 16%))` }}>
          <Icon name={KIND_LABELS[doc.kind]?.icon ?? "file"} size={large ? 40 : 26} className="text-white/70" />
        </div>
      )}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/10 to-transparent" />
      <div className="absolute inset-x-0 bottom-0 p-3 text-white">
        <div className="text-[10px] tracking-widest uppercase opacity-75">{typeLabel(doc, model.types)}</div>
        <div className={`wk-heading leading-tight font-semibold ${large ? "text-xl" : "text-sm"}`}>{doc.title}</div>
      </div>
    </>
  );
  const cls = "group wk-border relative block h-full min-h-[8rem] w-full overflow-hidden rounded-2xl border";
  return href && !disabled ? (
    <links.Link to={href} className={cls}>
      {inner}
    </links.Link>
  ) : (
    <div className={cls}>{inner}</div>
  );
}

// ─── Traditional layout ─────────────────────────────────────────────────────

function TraditionalHome({ model, links, slots, search }: HomeProps) {
  const t = useT();
  const { q, setQ, filtered } = useSearch(model, search?.query ?? "");
  const groups = useMemo(() => groupDocs(model.docs, model.types, model.settings), [model]);
  const title = model.settings.title || model.world.name;
  const description = model.settings.description ?? model.world.description;
  const banner = safeSrc(model.settings.bannerUrl);
  const showServerResults = search && search.results && search.query && q === search.query;
  return (
    <div className="wk-paper min-h-full">
      <div className="mx-auto w-full max-w-4xl px-5 pt-10 pb-12 @3xl:px-10">
        {banner && (
          <div className="relative mb-8">
            <img src={banner} alt="" className="wk-border aspect-[3/1] w-full rounded-sm border object-cover" />
            <ImageCredit credit={creditLookup(model.credits)(banner)} overlay="left" />
          </div>
        )}
        <div className="text-center">
          <div className="flex items-start justify-center gap-3">
            <h1 className="wk-heading text-4xl tracking-wide @3xl:text-6xl">{title}</h1>
            {slots?.title}
          </div>
          {description && <p className="wk-muted mx-auto mt-3 max-w-xl text-lg italic">{description}</p>}
          {slots?.banner && <div className="mt-3 flex justify-center">{slots.banner}</div>}
        </div>
        <hr className="wk-rule my-8" />
        <div className="mx-auto mb-8 max-w-md">
          <SearchBox value={q} onChange={setQ} onSubmit={search?.onSubmit} placeholder={t("wikiHome.search.placeholderTraditional", { name: model.world.name })} />
        </div>
        {showServerResults ? (
          <SearchResultsList results={search!.results!} links={links} model={model} query={search!.query} />
        ) : filtered ? (
          <SearchResultsList results={filtered.map((d) => ({ ...d, snippet: d.aliases.join(", ") }))} links={links} model={model} query={q} />
        ) : (
          <>
            {groups.length > 1 && (
              <nav className="wk-border mx-auto mb-10 w-fit min-w-64 border px-6 py-4 text-sm" aria-label={t("wikiHome.contents")}>
                <div className="wk-heading mb-2 text-center font-semibold tracking-widest uppercase">{t("wikiHome.contents")}</div>
                <ol className="list-decimal pl-5">
                  {groups.map((g) => (
                    <li key={g.key}>
                      <a href={`#s-${g.key.replace(/[^a-z0-9]/gi, "-")}`} className="wk-link">
                        {g.label}
                      </a>{" "}
                      <span className="wk-muted">({g.docs.length})</span>
                    </li>
                  ))}
                </ol>
              </nav>
            )}
            {groups.map((g) => {
              const view = model.settings.sectionViews?.[g.key] ?? (g.key.startsWith("kind:") ? "list" : "grid");
              return (
                <section key={g.key} id={`s-${g.key.replace(/[^a-z0-9]/gi, "-")}`} className="mb-10 scroll-mt-20">
                  <div className="wk-border mb-4 flex items-end gap-3 border-b-2 pb-1" style={{ borderBottomStyle: "double", borderBottomWidth: 4 }}>
                    <h2 className="wk-heading flex-1 text-2xl">{g.label}</h2>
                    {slots?.section?.(g.key)}
                  </div>
                  <SectionBody view={view} docs={g.docs} model={model} links={links} />
                </section>
              );
            })}
            {!groups.length && <p className="wk-muted text-center italic">{t("wikiHome.empty")}</p>}
          </>
        )}
        <WikiFooter model={model} slot={slots?.footer} />
      </div>
    </div>
  );
}

function SectionBody({ view, docs, model, links }: { view: string; docs: WikiDocSummary[]; model: WikiModel; links: LinkCtx }) {
  if (view === "list")
    return (
      <ul className="columns-1 gap-8 @xl:columns-2">
        {docs.map((d) => {
          const href = links.linkFor(d.id);
          return (
            <li key={d.id} className="mb-1.5 break-inside-avoid">
              {href ? (
                <links.Link to={href} className="wk-accent underline decoration-1 underline-offset-2">
                  {d.title}
                </links.Link>
              ) : (
                d.title
              )}
              <span className="wk-muted text-sm"> — {typeLabel(d, model.types)}</span>
            </li>
          );
        })}
      </ul>
    );
  if (view === "gallery")
    return (
      <div className="grid grid-cols-1 gap-6 @xl:grid-cols-2">
        {docs.map((d) => {
          const src = safeSrc(d.coverUrl);
          const href = links.linkFor(d.id);
          const body = (
            <>
              {src ? <img src={src} alt="" loading="lazy" className="wk-border aspect-[4/3] w-full border object-cover" /> : <div className="wk-surface-2 aspect-[4/3] w-full" />}
              <figcaption className="wk-heading mt-2 text-center text-lg">{d.title}</figcaption>
            </>
          );
          return <figure key={d.id}>{href ? <links.Link to={href}>{body}</links.Link> : body}</figure>;
        })}
      </div>
    );
  return (
    <div className="grid grid-cols-3 gap-3 @2xl:grid-cols-5">
      {docs.map((d) => (
        <div key={d.id} className="aspect-[3/4]">
          <Tile doc={d} model={model} links={links} />
        </div>
      ))}
    </div>
  );
}

// ─── Footer ─────────────────────────────────────────────────────────────────

export function WikiFooter({ model, slot }: { model: WikiModel; slot?: ReactNode }) {
  const t = useT();
  return (
    <footer className="wk-muted wk-border mt-12 flex flex-wrap items-center gap-3 border-t pt-5 text-xs">
      <span className="flex-1">
        {model.settings.footer ? <span className="mr-2 whitespace-pre-line">{model.settings.footer}</span> : null}
        {t.rich("wikiHome.footer.madeBy", { owner: <span className="font-medium">{model.world.ownerName}</span> })}
      </span>
      {slot}
    </footer>
  );
}

export function useHydrated() {
  const [h, setH] = useState(false);
  const ref = useRef(false);
  useEffect(() => {
    ref.current = true;
    setH(true);
  }, []);
  return h;
}
