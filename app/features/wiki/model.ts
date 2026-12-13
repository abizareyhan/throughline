// Isomorphic wiki model + pure helpers (grouping, backlinks, dates, URL safety).
import { publishedCardBody } from "~/collab/cardDoc";
import type { PublicStorySummary } from "~/features/story/public-types";
import type { MediaCredit } from "~/lib/media-source";
import { looksOf } from "~/lib/looks";
import type { CardAppearance, TypeSummary } from "~/lib/types";
import type { WikiSettingsExt } from "./theme";
import type { PageTranslation, WikiLang } from "./lang";

type Json = Record<string, any>;

/** Lightweight doc summary for nav, grids, links. */
export interface WikiDocSummary {
  id: string;
  kind: string;
  title: string;
  typeId: string | null;
  coverUrl: string | null;
  aliases: string[];
}

/** A full published (or preview) document. `data` has the published_documents.data shape. */
export interface WikiDocFull extends WikiDocSummary {
  data: Json;
}

export interface WikiWorld {
  id: string;
  name: string;
  slug: string;
  iconUrl: string | null;
  description: string;
  ownerName: string;
}

export interface WikiModel {
  world: WikiWorld;
  settings: WikiSettingsExt;
  docs: WikiDocSummary[];
  types: TypeSummary[];
  /** Published Manuscript stories of this world (public site only; see app/features/story/public.server.ts). */
  stories?: PublicStorySummary[];
  /** Credits for imported images (world icon, banner) keyed by media id — see ~/lib/media-source. */
  credits?: Record<string, MediaCredit>;
  /** Reader language (public site; see ./lang.server.ts). Doc titles above are already in `lang.current`. */
  lang?: WikiLang;
}

export interface Backlink {
  id: string;
  title: string;
  kind: string;
  via: string;
}

export interface DocPageData {
  doc: WikiDocFull;
  /** Embedded docs referenced by blocks (map/timeline/tree/canvas/note), published only. */
  embeds: Record<string, WikiDocFull>;
  backlinks: Backlink[];
  /** Credits for imported images on this page (cover, media blocks) keyed by media id. */
  credits?: Record<string, MediaCredit>;
  /** Set when reading a translation language: how much of this page is translated. */
  translation?: PageTranslation;
}

export const KIND_LABELS: Record<string, { one: string; many: string; icon: string }> = {
  card: { one: "Card", many: "Cards", icon: "file-text" },
  map: { one: "Map", many: "Maps", icon: "map" },
  timeline: { one: "Timeline", many: "Timelines", icon: "chart-gantt" },
  tree: { one: "Relation tree", many: "Relation trees", icon: "network" },
  canvas: { one: "Canvas", many: "Canvases", icon: "layout-grid" },
  note: { one: "Note", many: "Notes", icon: "sticky-note" },
  chat: { one: "Chat", many: "Chats", icon: "message-circle" },
};

export const PUBLISHABLE_KINDS = ["card", "map", "timeline", "tree", "canvas", "note", "chat"] as const;

// ─── Types / grouping ───────────────────────────────────────────────────────

export function typeHelpers(types: TypeSummary[]) {
  const byId = new Map(types.map((t) => [t.id, t]));
  const root = (id: string | null | undefined) => {
    let t = id ? byId.get(id) : undefined;
    while (t?.parentId && byId.has(t.parentId)) t = byId.get(t.parentId);
    return t ?? null;
  };
  const chain = (id: string | null | undefined) => {
    const out: TypeSummary[] = [];
    let t = id ? byId.get(id) : undefined;
    while (t) {
      out.unshift(t);
      t = t.parentId ? byId.get(t.parentId) : undefined;
    }
    return out;
  };
  return { byId, root, chain };
}

export interface NavGroup {
  key: string;
  label: string;
  icon: string;
  color?: string;
  docs: WikiDocSummary[];
  /** Sub-groups (subtypes) for cards grouped by type. */
  subgroups?: Array<{ key: string; label: string; docs: WikiDocSummary[] }>;
}

/** Groups docs for nav/sections: by root type (+subtypes) then by kind, or manual sections. */
export function groupDocs(docs: WikiDocSummary[], types: TypeSummary[], settings: WikiSettingsExt): NavGroup[] {
  const hiddenKinds = new Set(settings.hiddenKinds ?? []);
  const visible = docs.filter((d) => !hiddenKinds.has(d.kind));
  const byId = new Map(visible.map((d) => [d.id, d]));

  if (settings.grouping === "manual" && settings.sections?.length) {
    const used = new Set<string>();
    const groups: NavGroup[] = settings.sections.map((s) => {
      const ds = s.docIds.map((id) => byId.get(id)).filter(Boolean) as WikiDocSummary[];
      ds.forEach((d) => used.add(d.id));
      return { key: `section:${s.id}`, label: s.name || "Untitled section", icon: "bookmark", docs: ds };
    });
    const rest = visible.filter((d) => !used.has(d.id));
    if (rest.length) groups.push({ key: "section:other", label: "Other pages", icon: "files", docs: rest });
    return groups.filter((g) => g.docs.length);
  }

  const th = typeHelpers(types);
  const groups: NavGroup[] = [];
  const roots = types.filter((t) => !t.parentId || !th.byId.has(t.parentId)).sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name));
  const cards = visible.filter((d) => d.kind === "card");
  for (const r of roots) {
    const inRoot = cards.filter((d) => th.root(d.typeId)?.id === r.id);
    if (!inRoot.length) continue;
    const bySub = new Map<string, WikiDocSummary[]>();
    for (const d of inRoot) {
      const c = th.chain(d.typeId);
      const sub = c[1];
      const key = sub ? sub.id : r.id;
      bySub.set(key, [...(bySub.get(key) ?? []), d]);
    }
    const subgroups = [...bySub.entries()].map(([key, ds]) => ({
      key,
      label: key === r.id ? r.pluralName || r.name : th.byId.get(key)?.pluralName || th.byId.get(key)?.name || "Other",
      docs: sortByTitle(ds),
    }));
    subgroups.sort((a, b) => (a.key === r.id ? -1 : b.key === r.id ? 1 : a.label.localeCompare(b.label)));
    groups.push({ key: `type:${r.id}`, label: r.pluralName || r.name, icon: r.icon, color: r.color, docs: sortByTitle(inRoot), subgroups });
  }
  const untyped = cards.filter((d) => !th.root(d.typeId));
  if (untyped.length) groups.push({ key: "type:none", label: "Cards", icon: "file-text", docs: sortByTitle(untyped) });
  for (const kind of PUBLISHABLE_KINDS) {
    if (kind === "card") continue;
    const ds = visible.filter((d) => d.kind === kind);
    if (ds.length) groups.push({ key: `kind:${kind}`, label: KIND_LABELS[kind].many, icon: KIND_LABELS[kind].icon, docs: sortByTitle(ds) });
  }
  return groups;
}

export const sortByTitle = <T extends { title: string }>(xs: T[]) => [...xs].sort((a, b) => a.title.localeCompare(b.title));

export function typeLabel(doc: Pick<WikiDocSummary, "kind" | "typeId">, types: TypeSummary[]) {
  if (doc.kind !== "card") return KIND_LABELS[doc.kind]?.one ?? doc.kind;
  const t = doc.typeId ? types.find((x) => x.id === doc.typeId) : null;
  return t?.name ?? "Card";
}

// ─── Backlinks (computed from published data only) ──────────────────────────

function walk(node: Json | null | undefined, fn: (n: Json) => void) {
  if (!node || typeof node !== "object") return;
  fn(node);
  for (const c of node.content ?? []) walk(c, fn);
}

const vals = (o: unknown): Json[] => (o && typeof o === "object" ? (Object.values(o as Json).filter((v) => v && typeof v === "object") as Json[]) : []);

/** Ids a published doc points to, each with how it points there. */
export function outgoingRefs(doc: { kind: string; data: Json }): Array<{ id: string; via: string }> {
  const out: Array<{ id: string; via: string }> = [];
  const d = doc.data ?? {};
  const textDocs: Json[] = [];
  if (doc.kind === "card") {
    const body = publishedCardBody(d);
    if (body) textDocs.push(body);
    for (const p of (d.properties ?? []) as Json[]) {
      if (p.kind !== "card" && p.kind !== "cards") continue;
      const v = Array.isArray(p.value) ? p.value : p.value ? [p.value] : [];
      for (const id of v) out.push({ id: String(id), via: p.name ? `property “${p.name}”` : "property" });
    }
  } else if (doc.kind === "note" && d.body) textDocs.push(d.body);
  for (const t of textDocs)
    walk(t, (n) => {
      if (n.type === "mention" && n.attrs?.id) out.push({ id: String(n.attrs.id), via: "mention" });
      if (n.type === "docEmbed" && n.attrs?.docId) out.push({ id: String(n.attrs.docId), via: "embed" });
      for (const m of n.marks ?? []) if (m.type === "cardLink" && m.attrs?.id) out.push({ id: String(m.attrs.id), via: "mention" });
    });
  const c = d.content ?? {};
  if (doc.kind === "map") for (const p of [...vals(c.pins), ...vals(c.zones)]) if (p.cardId) out.push({ id: String(p.cardId), via: "map" });
  if (doc.kind === "timeline") for (const it of vals(c.items)) for (const id of it.cardIds ?? []) out.push({ id: String(id), via: "timeline" });
  if (doc.kind === "tree") for (const n of vals(c.nodes)) if (n.cardId) out.push({ id: String(n.cardId), via: "relation tree" });
  if (doc.kind === "canvas") for (const n of vals(c.nodes)) if (n.cardId) out.push({ id: String(n.cardId), via: "canvas" });
  return out;
}

export function computeBacklinks(targetId: string, docs: Array<{ id: string; kind: string; title: string; data: Json }>): Backlink[] {
  const out: Backlink[] = [];
  for (const d of docs) {
    if (d.id === targetId) continue;
    const vias = [...new Set(outgoingRefs(d).filter((r) => r.id === targetId).map((r) => r.via))];
    if (vias.length) out.push({ id: d.id, title: d.title, kind: d.kind, via: vias.join(", ") });
  }
  return out.sort((a, b) => a.title.localeCompare(b.title));
}

// ─── Timeline dates ─────────────────────────────────────────────────────────

export interface TimelineDate {
  year?: number;
  month?: number;
  day?: number;
}

export function formatTimelineDate(date: TimelineDate | undefined, calendar: Json | undefined) {
  if (!date || typeof date.year !== "number") return "";
  const before = calendar?.suffixBefore ?? "";
  const after = calendar?.suffixAfter ?? "";
  const year = date.year < 0 ? `${-date.year}${before ? " " + before : ""}` : `${date.year}${after ? " " + after : ""}`;
  const months: Array<{ name: string }> = Array.isArray(calendar?.months) ? calendar!.months : [];
  let month = "";
  if (typeof date.month === "number") {
    // Months are stored 1-based (1 = first month); fall back to 0-based if out of range.
    const m = months[date.month - 1] ?? months[date.month];
    month = m?.name ?? `Month ${date.month}`;
  }
  return [date.day && month ? `${date.day} ${month}` : month, year].filter(Boolean).join(", ");
}

export const dateKey = (d: TimelineDate | undefined) => (d?.year ?? 0) * 1e6 + (d?.month ?? 0) * 1e3 + (d?.day ?? 0);

// ─── URL safety ─────────────────────────────────────────────────────────────

export function safeHref(href: unknown): string | null {
  if (typeof href !== "string") return null;
  const h = href.trim();
  if (/^(https?:|mailto:)/i.test(h) || h.startsWith("/") || h.startsWith("#")) return h.startsWith("//") ? null : h;
  return null;
}

export function safeSrc(src: unknown): string | null {
  if (typeof src !== "string") return null;
  const s = src.trim();
  if (/^https?:\/\//i.test(s) || (s.startsWith("/") && !s.startsWith("//"))) return s;
  if (/^data:image\/(png|jpe?g|gif|webp|avif);base64,/i.test(s)) return s;
  return null;
}

/** A card's looks with a displayable URL (published `data.appearances`; older snapshots only have the cover). */
export function docLooks(doc: WikiDocFull): CardAppearance[] {
  if (doc.kind !== "card") return [];
  return looksOf({ coverUrl: doc.coverUrl, appearances: Array.isArray(doc.data?.appearances) ? doc.data.appearances : [] })
    .map((a) => ({ ...a, url: safeSrc(a.url) ?? "" }))
    .filter((a) => a.url);
}

/** The page's share image: its cover, else the first image in its body (media, gallery or inline image). */
export function pageImage(doc: WikiDocFull): string | null {
  const cover = safeSrc(doc.coverUrl);
  if (cover || doc.kind !== "card") return cover;
  let found: string | null = null;
  walk(publishedCardBody(doc.data), (n) => {
    if (found) return;
    if (n.type === "mediaBlock" && String(n.attrs?.mime ?? "image/").startsWith("image/")) found = safeSrc(n.attrs?.src);
    else if (n.type === "image") found = safeSrc(n.attrs?.src);
    else if (n.type === "galleryBlock") found = ((n.attrs?.data?.items ?? []) as Json[]).map((it) => safeSrc(it?.url)).find(Boolean) ?? null;
  });
  return found;
}

/** Excerpt of plain text around the first match of `q`. */
export function snippet(text: string, q: string, len = 160) {
  const flat = text.replace(/\s+/g, " ").trim();
  const i = q ? flat.toLowerCase().indexOf(q.toLowerCase()) : -1;
  if (i < 0) return flat.slice(0, len) + (flat.length > len ? "…" : "");
  const start = Math.max(0, i - 50);
  return (start > 0 ? "…" : "") + flat.slice(start, start + len) + (start + len < flat.length ? "…" : "");
}
