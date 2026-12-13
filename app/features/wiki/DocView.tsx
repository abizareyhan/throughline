// A wiki document page (card / map / timeline / tree / canvas / note) rendered from published-shape data.
import { Fragment, Suspense, lazy, useEffect, useState, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { Lightbox, type LightboxImage } from "~/components/ui/Lightbox";
import { GalleryView } from "~/features/card/GalleryView";
import { gallerySettings, type GallerySettings } from "~/lib/gallery";
import { primaryLook } from "~/lib/looks";
import type { CardAppearance } from "~/lib/types";
import { IndoorPlanView, type PlanLinks } from "~/features/map/indoor/PlanView";
import { AppearsIn } from "~/features/story/WikiStories";
import { dateKey, docLooks, formatTimelineDate, KIND_LABELS, safeHref, safeSrc, typeHelpers, type DocPageData, type WikiDocFull, type WikiDocSummary, type WikiModel } from "./model";
import { cardSections, publishedCardBody } from "~/collab/cardDoc";
import { hasTiptapContent } from "~/i18n/content";
import { creditLookup, ImageCredit, RichText, type RenderCtx } from "./RichText";
import { useT } from "~/i18n/react";
import { BlockUntranslated, TranslationNotice } from "./lang";
import { ChatView } from "~/features/tools/chat/ChatView";
import { normalizeChat } from "~/features/tools/chat/types";

type Json = Record<string, any>;

export interface LinkCtx {
  linkFor: (id: string) => string | null;
  Link: (p: { to: string; className?: string; children: ReactNode }) => ReactNode;
}

const vals = (o: unknown): Json[] => (o && typeof o === "object" ? (Object.values(o as Json).filter((v) => v && typeof v === "object") as Json[]) : []);

export function DocView({ page, model, links, toolbar }: { page: DocPageData; model: WikiModel; links: LinkCtx; toolbar?: ReactNode }) {
  const { doc } = page;
  const t = useT();
  const th = typeHelpers(model.types);
  const chain = doc.kind === "card" ? th.chain(doc.typeId) : [];
  const docById = new Map(model.docs.map((d) => [d.id, d]));
  const ctx: RenderCtx = {
    linkFor: links.linkFor,
    Link: links.Link,
    renderEmbed: (id, _kind, config) => (page.embeds[id] ? <EmbedView doc={page.embeds[id]} model={model} links={links} embedData={config} /> : null),
    creditFor: creditLookup(page.credits),
    renderGallery: (data) => {
      const g = wikiGallery(data);
      return g.items.length ? <GalleryView settings={g} overlay={(it) => <ImageCredit credit={ctx.creditFor?.(it.url)} overlay="right" />} /> : null;
    },
  };
  // A card is one document; its top-level headings are the page's sections (and table of contents).
  const body = doc.kind === "card" ? publishedCardBody(doc.data) : null;
  const sections = cardSections(body);
  const sectionIds = new Map(sections.map((sct, i) => [sct.index, `s-${i + 1}-${slug(sct.text)}`]));
  const cardCtx: RenderCtx = { ...ctx, sections: { idAt: (i) => sectionIds.get(i) } };
  const hasBody = !!body && hasTiptapContent(body);
  const coverAspect =
    { landscape: "aspect-video", wide: "aspect-[4/3]", square: "aspect-square" }[doc.data.coverOrientation as string] ?? "aspect-[3/4]";
  const props = doc.kind === "card" ? ((doc.data.properties ?? []) as Json[]).filter((p) => hasValue(p, docById)) : [];
  const looks = docLooks(doc);
  const cover = primaryLook(looks)?.url ?? null;
  const hasInfobox = doc.kind === "card" && (cover || props.length > 0);

  return (
    <article className="wk-fade mx-auto w-full max-w-5xl px-5 py-8 @3xl:px-10 @3xl:py-12">
      <nav className="wk-muted mb-3 flex flex-wrap items-center gap-1.5 text-xs tracking-wide uppercase">
        <Icon name={doc.kind === "card" ? chain[0]?.icon ?? "file-text" : KIND_LABELS[doc.kind]?.icon ?? "file"} size={13} />
        {doc.kind === "card" ? (
          chain.length ? (
            chain.map((t, i) => (
              <Fragment key={t.id}>
                {i > 0 && <span className="opacity-50">›</span>}
                <span>{t.name}</span>
              </Fragment>
            ))
          ) : (
            <span>{t("wiki.doc.card")}</span>
          )
        ) : (
          <span>{t.dyn(`kind.${doc.kind}`, undefined, KIND_LABELS[doc.kind]?.one ?? doc.kind)}</span>
        )}
        {toolbar && <span className="ml-auto flex items-center gap-2 normal-case">{toolbar}</span>}
      </nav>
      <h1 className="wk-heading text-4xl leading-tight font-semibold @3xl:text-5xl">{doc.title}</h1>
      {doc.aliases.length > 0 && (
        <p className="wk-muted mt-2 text-sm">
          {t.rich("wiki.doc.alsoKnownAs", {
            names: (
              <>
                {doc.aliases.map((a, i) => (
                  <Fragment key={a}>
                    {i > 0 && ", "}
                    <em>{a}</em>
                  </Fragment>
                ))}
              </>
            ),
          })}
        </p>
      )}
      <hr className="wk-rule my-6" />
      <TranslationNotice translation={page.translation} />

      <div className={hasInfobox ? "grid gap-8 @3xl:grid-cols-[minmax(0,1fr)_17rem]" : ""}>
        {hasInfobox && (
          <aside className="@3xl:order-2">
            <div className="wk-surface wk-border overflow-hidden rounded-2xl border @3xl:sticky @3xl:top-6">
              {cover && <CoverLooks looks={looks} title={doc.title} aspect={coverAspect} strip={doc.data.coverLooks !== "off"} ctx={ctx} />}
              {props.length > 0 && (
                <dl className="wk-divide text-sm">
                  {props.map((p) => (
                    <div key={p.id ?? p.name} className="grid grid-cols-[7rem_1fr] gap-3 px-4 py-2.5">
                      <dt className="wk-muted">{p.name}</dt>
                      <dd className="min-w-0">
                        <PropertyValue p={p} docById={docById} links={links} />
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          </aside>
        )}

        <div className="min-w-0">
          {sections.length >= 3 && (
            <nav className="wk-surface wk-border mb-8 inline-block rounded-xl border px-5 py-3 text-sm" aria-label={t("wiki.doc.contents")}>
              <div className="wk-heading mb-1 font-semibold">{t("wiki.doc.contents")}</div>
              <ol className="list-decimal pl-5">
                {sections.map((sct) => (
                  <li key={sct.index} className={sct.level > 1 ? "ml-3" : undefined}>
                    <a href={`#${sectionIds.get(sct.index)}`} className="wk-link">
                      {sct.text}
                    </a>
                  </li>
                ))}
              </ol>
            </nav>
          )}

          {doc.kind === "card" &&
            hasBody &&
            (doc.data.untranslated && page.translation ? (
              // Still in the default language: mark it (and its language) for readers and screen readers.
              <div lang={page.translation.defaultLang}>
                <BlockUntranslated lang={page.translation.lang}>
                  <RichText doc={body} ctx={cardCtx} />
                </BlockUntranslated>
              </div>
            ) : (
              <RichText doc={body} ctx={cardCtx} />
            ))}
          {doc.kind === "card" && !hasBody && <p className="wk-muted italic">{t("wiki.doc.empty")}</p>}
          {doc.kind !== "card" && <EmbedView doc={doc} model={model} links={links} full />}

          <AppearsIn model={model} docId={doc.id} />

          {page.backlinks.length > 0 && (
            <section className="wk-border mt-12 border-t pt-6">
              <h2 className="wk-heading mb-3 text-lg font-semibold">{t("wiki.doc.mentionedIn")}</h2>
              <ul className="grid gap-2 @xl:grid-cols-2">
                {page.backlinks.map((b) => {
                  const href = links.linkFor(b.id);
                  const d = docById.get(b.id);
                  return (
                    <li key={b.id}>
                      {href ? (
                        <links.Link to={href} className="wk-surface wk-border flex items-center gap-3 rounded-xl border p-2 pr-3 hover:brightness-110">
                          <Thumb doc={d} kind={b.kind} />
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{b.title}</span>
                            <span className="wk-muted block truncate text-xs">
                              {t("wiki.doc.via", {
                                via: b.via
                                  .split(", ")
                                  .map((v) => (v.startsWith("property “") ? t("wiki.doc.viaProperty", { name: v.slice(10, -1) }) : t.dyn(`wiki.doc.via.${v.replace("relation tree", "tree")}`, undefined, v)))
                                  .join(", "),
                              })}
                            </span>
                          </span>
                        </links.Link>
                      ) : null}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}
        </div>
      </div>
    </article>
  );
}

function Thumb({ doc, kind }: { doc?: WikiDocSummary; kind: string }) {
  const src = safeSrc(doc?.coverUrl);
  return src ? (
    <img src={src} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover" />
  ) : (
    <span className="wk-surface-2 grid h-10 w-10 shrink-0 place-items-center rounded-lg">
      <Icon name={KIND_LABELS[kind]?.icon ?? "file"} size={16} />
    </span>
  );
}

/**
 * The infobox cover: the primary look, plus a thumbnail row of every look when there are several
 * (unless the card turns them off). Clicking any of them opens the lightbox on all looks.
 */
function CoverLooks({ looks, title, aspect, strip, ctx }: { looks: CardAppearance[]; title: string; aspect: string; strip: boolean; ctx: RenderCtx }) {
  const t = useT();
  const [open, setOpen] = useState<number | null>(null);
  const main = Math.max(0, looks.findIndex((a) => a.isDefault));
  const cover = looks[main];
  const name = (a: CardAppearance, i: number) => a.label || (looks.length > 1 ? t("wiki.doc.lookN", { n: i + 1 }) : title);
  const images: LightboxImage[] = looks.map((a, i) => ({ url: a.url, alt: name(a, i), label: a.label || undefined }));
  const focus = (a: CardAppearance) => (a.focus ? { objectPosition: `${a.focus.x}% ${a.focus.y}%` } : undefined);
  if (!cover) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(main)} className="block w-full cursor-zoom-in" aria-label={t("wiki.doc.enlargeCover")}>
        <img src={cover.url} alt={cover.label || title} className={`w-full object-cover ${aspect}`} style={focus(cover)} />
      </button>
      <ImageCredit credit={ctx.creditFor?.(cover.url)} className="px-4 pt-1.5" />
      {strip && looks.length > 1 && (
        <ul className="flex gap-1.5 overflow-x-auto px-4 pt-2.5 pb-3" aria-label={t("wiki.doc.looks")}>
          {looks.map((a, i) => (
            <li key={a.id} className="shrink-0">
              <button
                type="button"
                onClick={() => setOpen(i)}
                title={name(a, i)}
                aria-current={i === main || undefined}
                className={`wk-border block h-12 w-12 overflow-hidden rounded-lg border-2 transition ${i === main ? "" : "opacity-75 hover:opacity-100"}`}
                style={i === main ? { borderColor: "var(--wk-accent)" } : undefined}
              >
                <img src={a.url} alt={name(a, i)} loading="lazy" className="h-full w-full object-cover" style={focus(a)} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <Lightbox images={images} index={open} onIndexChange={setOpen} onClose={() => setOpen(null)} />
    </>
  );
}

/** Gallery settings with only displayable image URLs (sanitised like every other wiki image). */
function wikiGallery(data: unknown): GallerySettings {
  const g = gallerySettings(data as Json);
  return { ...g, items: g.items.map((it) => ({ ...it, url: safeSrc(it.url) ?? "" })).filter((it) => it.url) };
}

/** URL-safe anchor fragment for a section heading. */
function slug(text: string) {
  return (
    text
      .toLowerCase()
      .normalize("NFKD")
      .replace(/[^\p{L}\p{N}]+/gu, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "section"
  );
}

function YesNo({ v }: { v: boolean }) {
  const t = useT();
  return <>{v ? t("common.yes") : t("common.no")}</>;
}

function hasValue(p: Json, docById: Map<string, WikiDocSummary>) {
  const v = p.value;
  if (v === null || v === undefined || v === "") return false;
  if (p.kind === "card" || p.kind === "cards") {
    const ids = Array.isArray(v) ? v : [v];
    return ids.some((id) => docById.has(String(id)));
  }
  if (Array.isArray(v)) return v.length > 0;
  return true;
}

function PropertyValue({ p, docById, links }: { p: Json; docById: Map<string, WikiDocSummary>; links: LinkCtx }) {
  const v = p.value;
  if (p.kind === "card" || p.kind === "cards") {
    const ids = (Array.isArray(v) ? v : [v]).map(String).filter((id) => docById.has(id));
    return (
      <span className="flex flex-wrap gap-1">
        {ids.map((id) => (
          <CardChip key={id} doc={docById.get(id)!} links={links} />
        ))}
      </span>
    );
  }
  if (p.kind === "boolean") return <YesNo v={!!v} />;
  if (p.kind === "url") {
    const href = safeHref(String(v));
    return href ? (
      <a href={href} target="_blank" rel="noopener noreferrer nofollow" className="wk-accent break-all underline">
        {String(v).replace(/^https?:\/\//, "")}
      </a>
    ) : (
      <>{String(v)}</>
    );
  }
  if (Array.isArray(v))
    return (
      <span className="flex flex-wrap gap-1">
        {v.map((t) => (
          <span key={String(t)} className="wk-surface-2 rounded-full px-2 py-0.5 text-xs">
            {String(t)}
          </span>
        ))}
      </span>
    );
  if (typeof v === "number") return <>{v.toLocaleString("en")}</>;
  return <>{String(v)}</>;
}

export function CardChip({ doc, links }: { doc: WikiDocSummary; links: LinkCtx }) {
  const href = links.linkFor(doc.id);
  const src = safeSrc(doc.coverUrl);
  const inner = (
    <>
      {src ? <img src={src} alt="" className="h-4 w-4 rounded-full object-cover" /> : <Icon name={KIND_LABELS[doc.kind]?.icon ?? "file"} size={12} />}
      <span className="truncate">{doc.title}</span>
    </>
  );
  const cls = "wk-surface-2 inline-flex max-w-full items-center gap-1.5 rounded-full py-0.5 pr-2.5 pl-1 text-xs";
  return href ? (
    <links.Link to={href} className={`${cls} hover:brightness-110`}>
      {inner}
    </links.Link>
  ) : (
    <span className={cls}>{inner}</span>
  );
}

// ─── Embedded / structured documents ────────────────────────────────────────

export function EmbedView({ doc, model, links, full, embedData }: { doc: WikiDocFull; model: WikiModel; links: LinkCtx; full?: boolean; embedData?: Json }) {
  const docById = new Map(model.docs.map((d) => [d.id, d]));
  const title = !full && (
    <div className="wk-muted mb-2 flex items-center gap-1.5 text-xs">
      <Icon name={KIND_LABELS[doc.kind]?.icon ?? "file"} size={13} />
      {links.linkFor(doc.id) ? (
        <links.Link to={links.linkFor(doc.id)!} className="wk-link font-medium">
          {doc.title}
        </links.Link>
      ) : (
        <span className="font-medium">{doc.title}</span>
      )}
    </div>
  );
  const content = (doc.data?.content ?? {}) as Json;
  let body: ReactNode = null;
  if (doc.kind === "map") body = <MapView content={content} docById={docById} links={links} />;
  else if (doc.kind === "timeline") body = <TimelineView content={content} docById={docById} links={links} visibleLanes={embedData?.visibleLanes as string[] | undefined} />;
  else if (doc.kind === "tree") body = <TreeView content={content} docById={docById} links={links} />;
  else if (doc.kind === "canvas") body = <CanvasView content={content} docById={docById} links={links} />;
  else if (doc.kind === "note")
    body =
      doc.data?.untranslated && model.lang ? (
        <div lang={model.lang.default}>
          <BlockUntranslated lang={model.lang.current}>
            <RichText doc={doc.data?.body} ctx={{ linkFor: links.linkFor, Link: links.Link }} />
          </BlockUntranslated>
        </div>
      ) : (
        <RichText doc={doc.data?.body} ctx={{ linkFor: links.linkFor, Link: links.Link }} />
      );
  else if (doc.kind === "chat") body = <WikiChat content={content} docById={docById} links={links} />;
  else if (doc.kind === "card") body = links.linkFor(doc.id) ? <CardChip doc={doc} links={links} /> : null;
  return (
    <div>
      {title}
      {body}
    </div>
  );
}

/** A chat as it looks on screen; member names link to their published cards. */
function WikiChat({ content, docById, links }: { content: Json; docById: Map<string, WikiDocSummary>; links: LinkCtx }) {
  const data = normalizeChat(content);
  return (
    <div className="py-2">
      <ChatView
        data={data}
        frame
        height={data.settings.skin === "server" ? 560 : 680}
        resolve={(m) => {
          const c = m.cardId ? docById.get(m.cardId) : undefined;
          return { name: c?.title ?? m.name, avatarUrl: safeSrc(m.avatarUrl) ?? safeSrc(c?.coverUrl) ?? null, href: c ? links.linkFor(c.id) : null };
        }}
        renderLink={(href, children) => (
          <links.Link to={href} className="hover:underline">
            {children}
          </links.Link>
        )}
      />
    </div>
  );
}

// Real-world maps load MapLibre on the client only (placeholder during SSR / before hydration).
const WorldMapLazy = lazy(() => import("~/features/map/world/WorldMapView"));

function WorldMapBlock({ content, links }: { content: Json; links: PlanLinks }) {
  const [mounted, setMounted] = useState(false);
  const t = useT();
  useEffect(() => setMounted(true), []);
  const placeholder = (
    <div className="wk-border wk-surface-2 wk-muted grid aspect-[16/10] w-full place-items-center rounded-2xl border text-xs">
      <span className="flex items-center gap-1.5">
        <Icon name="globe" size={14} /> {t("wiki.doc.loadingMap")}
      </span>
    </div>
  );
  if (!mounted) return placeholder;
  return (
    <Suspense fallback={placeholder}>
      <WorldMapLazy content={content} links={links} />
    </Suspense>
  );
}

function MapView({ content, docById, links }: { content: Json; docById: Map<string, WikiDocSummary>; links: LinkCtx }) {
  if (content.base === "world" || content.base === "indoor") {
    const planLinks: PlanLinks = { linkFor: (id) => (docById.has(id) ? links.linkFor(id) : null), Link: links.Link, titleOf: (id) => docById.get(id)?.title };
    return content.base === "world" ? <WorldMapBlock content={content} links={planLinks} /> : <IndoorPlanView content={content} links={planLinks} />;
  }
  const bg = content.background ?? {};
  const w = Number(bg.width) || 1600;
  const h = Number(bg.height) || 1000;
  const src = safeSrc(bg.url);
  const layers = content.layers ?? {};
  const visible = (x: Json) => !x.layerId || layers[x.layerId]?.visible !== false;
  const pins = vals(content.pins).filter(visible);
  const zones = vals(content.zones).filter(visible);
  const labels = vals(content.labels).filter(visible);
  const pinSize = (s: string) => (s === "lg" ? 34 : s === "sm" ? 20 : 26);
  return (
    <figure className="wk-border overflow-hidden rounded-2xl border">
      <div className="wk-surface-2 relative w-full" style={{ aspectRatio: `${w} / ${h}` }}>
        {src && <img src={src} alt="" className="absolute inset-0 h-full w-full object-cover" />}
        <svg viewBox={`0 0 ${w} ${h}`} className="absolute inset-0 h-full w-full" preserveAspectRatio="none" aria-hidden>
          {zones.map((z) =>
            Array.isArray(z.points) && z.points.length > 2 ? (
              <polygon
                key={z.id}
                points={z.points.map((p: number[]) => `${p[0]},${p[1]}`).join(" ")}
                fill={safeFill(z.color)}
                fillOpacity={typeof z.opacity === "number" ? z.opacity : 0.25}
                stroke={safeFill(z.color)}
                strokeWidth={3}
              />
            ) : null,
          )}
          {labels.map((l) => (
            <text
              key={l.id}
              x={l.x}
              y={l.y}
              fill={safeFill(l.color, "#ffffff")}
              fontSize={l.size === "lg" ? 42 : l.size === "sm" ? 20 : 28}
              fontStyle={l.italic ? "italic" : undefined}
              fontWeight={l.bold ? 700 : undefined}
              fontFamily="Georgia, serif"
              style={{ paintOrder: "stroke", stroke: "rgba(0,0,0,.45)", strokeWidth: 3 }}
            >
              {String(l.text ?? "")}
            </text>
          ))}
        </svg>
        {zones.map((z) => {
          const href = z.cardId && docById.has(z.cardId) ? links.linkFor(z.cardId) : null;
          if (!z.label || !Array.isArray(z.points) || !z.points.length) return null;
          const cx = z.points.reduce((a: number, p: number[]) => a + p[0], 0) / z.points.length;
          const cy = z.points.reduce((a: number, p: number[]) => a + p[1], 0) / z.points.length;
          const style = { left: `${(cx / w) * 100}%`, top: `${(cy / h) * 100}%` };
          const cls = "absolute -translate-x-1/2 -translate-y-1/2 rounded bg-black/45 px-1.5 text-[11px] font-medium text-white whitespace-nowrap";
          return href ? (
            <span key={z.id} className={cls} style={style}>
              <links.Link to={href} className="underline decoration-white/50 hover:text-white/80">
                {z.label}
              </links.Link>
            </span>
          ) : (
            <span key={z.id} className={cls} style={style}>
              {z.label}
            </span>
          );
        })}
        {pins.map((p) => {
          const size = pinSize(p.size);
          const linked = p.cardId && docById.has(p.cardId) ? docById.get(p.cardId)! : null;
          const href = linked ? links.linkFor(linked.id) : null;
          const style = { left: `${(Number(p.x) / w) * 100}%`, top: `${(Number(p.y) / h) * 100}%` };
          const marker = (
            <>
              <span
                className="grid place-items-center rounded-full border-2 border-white/90 text-white shadow-lg transition group-hover:scale-110"
                style={{ width: size, height: size, background: safeFill(p.color, "#f59e0b") }}
              >
                <Icon name={p.icon || "map-pin"} size={Math.round(size * 0.55)} />
              </span>
              {p.label && <span className="mt-0.5 rounded bg-black/55 px-1.5 text-[11px] font-medium whitespace-nowrap text-white">{p.label}</span>}
            </>
          );
          const cls = "group absolute flex -translate-x-1/2 -translate-y-1/2 flex-col items-center";
          return href ? (
            <span key={p.id} className={cls} style={style}>
              <links.Link to={href} className="flex flex-col items-center">
                {marker}
              </links.Link>
            </span>
          ) : (
            <span key={p.id} className={cls} style={style}>
              {marker}
            </span>
          );
        })}
      </div>
      {pins.some((p) => p.cardId && docById.has(p.cardId)) && (
        <figcaption className="wk-muted wk-border flex flex-wrap gap-1.5 border-t px-3 py-2 text-xs">
          <span className="mr-1">
            <PlacesLabel />
          </span>
          {pins
            .filter((p) => p.cardId && docById.has(p.cardId))
            .map((p) => (
              <CardChip key={p.id} doc={docById.get(p.cardId)!} links={links} />
            ))}
        </figcaption>
      )}
    </figure>
  );
}

function PlacesLabel() {
  const t = useT();
  return <>{t("wiki.doc.places")}</>;
}

const safeFill = (c: unknown, fallback = "#60a5fa") => (typeof c === "string" && /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\))$/i.test(c) ? c : fallback);

function TimelineView({ content, docById, links, visibleLanes }: { content: Json; docById: Map<string, WikiDocSummary>; links: LinkCtx; visibleLanes?: string[] }) {
  const t = useT();
  let items = vals(content.items);
  if (visibleLanes && visibleLanes.length > 0) {
    const showMain = visibleLanes.includes("__main__") || visibleLanes.includes("");
    const laneSet = new Set(visibleLanes);
    items = items.filter((it) => (!it.laneId ? showMain : laneSet.has(it.laneId)));
  }
  items.sort((a, b) => dateKey(a.start) - dateKey(b.start));
  if (!items.length) return <p className="wk-muted text-sm italic">{t("wiki.doc.noEvents")}</p>;
  return (
    <ol className="wk-border relative ml-2 border-l-2 pl-6">
      {items.map((it) => {
        const cards = ((it.cardIds ?? []) as string[]).filter((id) => docById.has(id));
        const isPhaseItem = it.type === "phase" || it.type === "age";
        return (
          <li key={it.id} className="relative mb-6 last:mb-0">
            <span
              className={`absolute top-1.5 -left-[33px] grid place-items-center rounded-full border-2 ${isPhaseItem ? "h-4 w-4 rounded-sm" : "h-4 w-4"}`}
              style={{ background: safeFill(it.color, "#a78bfa"), borderColor: "var(--wk-bg)" }}
            />
            <div className="wk-muted text-xs tracking-wide uppercase">
              {formatTimelineDate(it.start, content.calendar)}
              {isPhaseItem && (it.end ? ` – ${formatTimelineDate(it.end, content.calendar)}` : ` – ${t("views.timeline.present")}`)}
            </div>
            <div className="wk-heading flex items-center gap-1.5 text-lg font-semibold">
              {it.icon && <Icon name={it.icon} size={16} style={{ color: safeFill(it.color, "currentColor") }} />}
              {String(it.title ?? t("common.untitled"))}
            </div>
            {it.description && <p className="mt-1 text-sm whitespace-pre-line">{String(it.description)}</p>}
            {cards.length > 0 && (
              <div className="mt-2 flex flex-wrap gap-1">
                {cards.map((id) => (
                  <CardChip key={id} doc={docById.get(id)!} links={links} />
                ))}
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}

function TreeView({ content, docById, links }: { content: Json; docById: Map<string, WikiDocSummary>; links: LinkCtx }) {
  const t = useT();
  const variant = content.activeVariant ?? vals(content.variants)[0]?.id;
  const inVariant = (x: Json) => !x.variantId || !variant || x.variantId === variant;
  const nodes = new Map(vals(content.nodes).filter(inVariant).map((n) => [n.id, n]));
  const edges = vals(content.edges).filter(inVariant).filter((e) => nodes.has(e.source) && nodes.has(e.target));
  const name = (n: Json) => (n.cardId && docById.get(n.cardId)?.title) || n.name || "Unnamed";
  const NodeRef = ({ n }: { n: Json }) => {
    const d = n.cardId ? docById.get(n.cardId) : undefined;
    return (
      <span className={n.deceased ? "opacity-75" : undefined}>
        {d ? <CardChip doc={d} links={links} /> : <span className="wk-surface-2 rounded-full px-2.5 py-0.5 text-xs">{name(n)}</span>}
        {n.deceased && <span> †</span>}
      </span>
    );
  };
  if (!nodes.size) return <p className="wk-muted text-sm italic">{t("wiki.doc.noRelations")}</p>;
  const connected = new Set(edges.flatMap((e) => [e.source, e.target]));
  return (
    <div className="wk-surface wk-border rounded-2xl border p-4">
      {vals(content.variants).length > 1 && variant && <div className="wk-muted mb-2 text-xs">{t("wiki.doc.variant", { name: String(content.variants?.[variant]?.name ?? "") })}</div>}
      <ul className="space-y-2 text-sm">
        {edges.map((e) => (
          <li key={e.id} className="flex flex-wrap items-center gap-2">
            <NodeRef n={nodes.get(e.source)!} />
            <span className="wk-muted flex items-center gap-1 text-xs">
              <span className={`inline-block w-6 border-t-2 ${e.lineStyle === "dashed" ? "border-dashed" : e.lineStyle === "dotted" ? "border-dotted" : ""}`} style={{ borderColor: "var(--wk-muted)" }} />
              {e.label || t("wiki.doc.relatedTo")}
              <Icon name="arrow-right" size={12} />
            </span>
            <NodeRef n={nodes.get(e.target)!} />
          </li>
        ))}
      </ul>
      {[...nodes.values()].some((n) => !connected.has(n.id)) && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {[...nodes.values()]
            .filter((n) => !connected.has(n.id))
            .map((n) => (
              <NodeRef key={n.id} n={n} />
            ))}
        </div>
      )}
    </div>
  );
}

function CanvasView({ content, docById, links }: { content: Json; docById: Map<string, WikiDocSummary>; links: LinkCtx }) {
  const nodes = vals(content.nodes);
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const sections = nodes.filter((n) => n.type === "section");
  const cards = nodes.filter((n) => n.cardId && docById.has(n.cardId));
  const texts = nodes.filter((n) => n.type === "text" && n.text);
  const images = nodes.filter((n) => (n.type === "image" || n.type === "media") && safeSrc(n.src ?? n.url));
  const edges = vals(content.edges).filter((e) => byId.has(e.source) && byId.has(e.target));
  const t = useT();
  const label = (n: Json) => (n.cardId && docById.get(n.cardId)?.title) || n.title || n.text?.slice(0, 40) || t("wiki.doc.item");
  if (!nodes.length) return <p className="wk-muted text-sm italic">{t("wiki.doc.emptyBoard")}</p>;
  return (
    <div className="wk-surface wk-border space-y-4 rounded-2xl border p-4">
      {sections.length > 0 && <div className="wk-heading text-sm font-semibold">{sections.map((s) => s.title).filter(Boolean).join(" · ")}</div>}
      {cards.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {cards.map((n) => (
            <CardChip key={n.id} doc={docById.get(n.cardId)!} links={links} />
          ))}
        </div>
      )}
      {texts.length > 0 && (
        <div className="grid gap-2 @xl:grid-cols-2">
          {texts.map((n) => (
            <p key={n.id} className="rounded-lg p-3 text-sm whitespace-pre-line text-neutral-900" style={{ background: safeFill(n.color, "#fde68a") }}>
              {String(n.text)}
            </p>
          ))}
        </div>
      )}
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {images.map((n) => (
            <img key={n.id} src={safeSrc(n.src ?? n.url)!} alt="" className="aspect-square w-full rounded-lg object-cover" />
          ))}
        </div>
      )}
      {edges.length > 0 && (
        <ul className="wk-muted space-y-1 text-xs">
          {edges.map((e) => (
            <li key={e.id}>
              {label(byId.get(e.source)!)} → {e.label ? <em>{e.label}</em> : "→"} → {label(byId.get(e.target)!)}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
