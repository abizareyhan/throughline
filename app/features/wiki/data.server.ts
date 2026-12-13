// Server-side wiki data: access control, public model (published_documents ONLY), live preview, diff.
import { createHash } from "node:crypto";
import { and, asc, eq, inArray, isNull, or, sql } from "drizzle-orm";
import { createCookie, redirect } from "react-router";
import type { Doc, World } from "~/db/schema";
import { getUser, getWorldAccess, verifyPassword } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { getEnv } from "~/lib/runtime.server";
import { cardBodyFromContent, publishedCardBody } from "~/collab/cardDoc";
import { stripSecrets } from "~/lib/derive";
import { mediaCredits } from "~/lib/media.server";
import { isPublishable, publicLooks, publishContext, sanitizeStructured } from "~/lib/publish.server";
import type { TypeSummary } from "~/lib/types";
import { listTypes } from "~/lib/world.server";
import { publicStories } from "~/features/story/public.server";
import { computeBacklinks, PUBLISHABLE_KINDS, snippet, type DocPageData, type WikiDocFull, type WikiDocSummary, type WikiModel } from "./model";
import type { WikiSettingsExt, WikiVisibilityExt } from "./theme";

type Json = Record<string, any>;

export const notFound = () => new Response("Not found", { status: 404, statusText: "Not found" });

// ─── Password unlock cookie (signed; one fingerprint per world) ────────────

function getWikiUnlockCookie() {
  return createCookie("lf_wiki", {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: getEnv("NODE_ENV") === "production",
    secrets: [getEnv("SESSION_SECRET") ?? "dev-secret"],
    maxAge: 60 * 60 * 24 * 30,
  });
}

/** Changing the password changes the fingerprint, which re-locks old cookies. */
const fingerprint = (hash: string) => createHash("sha256").update(hash).digest("hex").slice(0, 20);

async function unlockedMap(request: Request): Promise<Record<string, string>> {
  const v = await getWikiUnlockCookie().parse(request.headers.get("Cookie"));
  return v && typeof v === "object" ? (v as Record<string, string>) : {};
}

export type WikiAccess =
  | { status: "ok"; world: World; member: boolean }
  | { status: "password"; world: World }
  | { status: "invite"; world: World; loggedIn: boolean };

export function wikiVisibility(world: Pick<World, "wiki">): WikiVisibilityExt {
  return ((world.wiki?.visibility as WikiVisibilityExt) ?? "private") || "private";
}

/** Resolves reader access for /wiki/:slug. Throws 404 when missing, private or never published. */
export async function resolveWikiAccess(request: Request, slug: string): Promise<WikiAccess> {
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.slug, slug) });
  if (!world) throw notFound();
  const vis = wikiVisibility(world);
  if (vis === "private" || !world.wikiPublishedAt) throw notFound();
  const user = vis === "invite" || vis === "password" ? await getUser(request) : null;
  const member = user ? !!(await getWorldAccess(user.id, world.id)) : false;
  if (vis === "invite") return member ? { status: "ok", world, member } : { status: "invite", world, loggedIn: !!user };
  if (vis === "password") {
    if (member) return { status: "ok", world, member };
    const map = await unlockedMap(request);
    if (world.wikiPasswordHash && map[world.id] === fingerprint(world.wikiPasswordHash)) return { status: "ok", world, member: false };
    return { status: "password", world };
  }
  return { status: "ok", world, member: false };
}

/** Action shared by wiki routes: verify the password, set the per-world cookie, reload. */
export async function unlockAction(request: Request, slug: string) {
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.slug, slug) });
  if (!world || wikiVisibility(world) !== "password" || !world.wikiPublishedAt) throw notFound();
  const form = await request.formData();
  const password = String(form.get("password") ?? "");
  const ok = !!world.wikiPasswordHash && !!password && (await verifyPassword(password, world.wikiPasswordHash).catch(() => false));
  if (!ok) {
    await new Promise((r) => setTimeout(r, 400)); // slow down guessing
    return { error: "wiki.locked.wrongPassword" }; // i18n key — LockedScreen translates it
  }
  const map = await unlockedMap(request);
  map[world.id] = fingerprint(world.wikiPasswordHash!);
  const url = new URL(request.url);
  return redirect(url.pathname + url.search, { headers: { "Set-Cookie": await getWikiUnlockCookie().serialize(map) } });
}

// ─── Public model (reads published_documents only) ─────────────────────────

async function ownerName(ownerId: string) {
  const u = await db.query.users.findFirst({ where: eq(schema.users.id, ownerId), columns: { username: true } });
  return u?.username ?? "someone";
}

/** Only types used by the given docs (and their ancestors) — never leak names of hidden types. */
function typesUsedBy(types: TypeSummary[], docs: Array<{ typeId: string | null }>) {
  const byId = new Map(types.map((t) => [t.id, t]));
  const keep = new Set<string>();
  for (const d of docs) {
    let t = d.typeId ? byId.get(d.typeId) : undefined;
    while (t && !keep.has(t.id)) {
      keep.add(t.id);
      t = t.parentId ? byId.get(t.parentId) : undefined;
    }
  }
  return types.filter((t) => keep.has(t.id));
}

function worldSettings(world: World, owner: string) {
  return { id: world.id, name: world.name, slug: world.slug, iconUrl: world.iconUrl, description: world.description, ownerName: owner };
}

export async function loadPublicModel(world: World): Promise<WikiModel> {
  const settings = world.wiki as WikiSettingsExt;
  const hiddenKinds = new Set(settings.hiddenKinds ?? []);
  const [rows, types, owner] = await Promise.all([
    db
      .select({
        id: schema.publishedDocuments.documentId,
        kind: schema.publishedDocuments.kind,
        title: schema.publishedDocuments.title,
        typeId: schema.publishedDocuments.typeId,
        coverUrl: schema.publishedDocuments.coverUrl,
        aliases: schema.publishedDocuments.aliases,
      })
      .from(schema.publishedDocuments)
      .where(eq(schema.publishedDocuments.worldId, world.id))
      .orderBy(asc(schema.publishedDocuments.title)),
    listTypes(world.id),
    ownerName(world.ownerId),
  ]);
  const docs: WikiDocSummary[] = rows.filter((r) => !hiddenKinds.has(r.kind));
  const stories = await publicStories(world.id, docs.map((d) => d.id));
  const credits = await mediaCredits([world.iconUrl, settings.bannerUrl]);
  return { world: worldSettings(world, owner), settings: publicSettings(settings), docs, types: typesUsedBy(types, docs), stories, credits };
}

/** Image URLs a doc page shows (cover and looks, media / gallery blocks, images inside text) — for licence credits. */
function imageUrls(doc: { coverUrl: string | null; kind: string; data: Json }) {
  const out: string[] = [];
  const visit = (n: Json | null | undefined) => {
    if (!n || typeof n !== "object") return;
    if (typeof n.attrs?.src === "string") out.push(n.attrs.src);
    if (n.type === "galleryBlock") for (const it of (n.attrs?.data?.items ?? []) as Json[]) if (typeof it?.url === "string") out.push(it.url);
    for (const c of n.content ?? []) visit(c);
  };
  if (doc.coverUrl) out.push(doc.coverUrl);
  if (doc.kind === "card") {
    for (const a of (doc.data?.appearances ?? []) as Json[]) if (typeof a?.url === "string") out.push(a.url);
    visit(publishedCardBody(doc.data));
  }
  if (doc.kind === "note") visit(doc.data?.body);
  return out;
}

/** Settings safe to send to readers (drops nothing secret today, but keeps the surface explicit). */
function publicSettings(s: WikiSettingsExt): WikiSettingsExt {
  const { customDomain: _c, ...rest } = s;
  return rest;
}

function embeddedIds(doc: { kind: string; data: Json }) {
  const ids = new Set<string>();
  const visit = (n: Json | null | undefined) => {
    if (!n || typeof n !== "object") return;
    if (n.type === "docEmbed" && n.attrs?.docId) ids.add(String(n.attrs.docId));
    for (const c of n.content ?? []) visit(c);
  };
  if (doc.kind === "card") visit(publishedCardBody(doc.data));
  if (doc.kind === "note") visit(doc.data?.body);
  return [...ids];
}

const pubToFull = (r: typeof schema.publishedDocuments.$inferSelect): WikiDocFull => ({
  id: r.documentId,
  kind: r.kind,
  title: r.title,
  typeId: r.typeId,
  coverUrl: r.coverUrl,
  aliases: r.aliases,
  data: r.data as Json,
});

export async function loadPublishedDocPage(world: World, docId: string): Promise<DocPageData | null> {
  const hiddenKinds = new Set((world.wiki as WikiSettingsExt).hiddenKinds ?? []);
  const all = (await db.select().from(schema.publishedDocuments).where(eq(schema.publishedDocuments.worldId, world.id)))
    .filter((r) => !hiddenKinds.has(r.kind))
    .map(pubToFull);
  const doc = all.find((d) => d.id === docId);
  if (!doc) return null;
  const byId = new Map(all.map((d) => [d.id, d]));
  const embeds: Record<string, WikiDocFull> = {};
  for (const id of embeddedIds(doc)) {
    const e = byId.get(id);
    if (e) embeds[id] = e;
  }
  return { doc, embeds, backlinks: computeBacklinks(doc.id, all), credits: await mediaCredits(imageUrls(doc)) };
}

/** `lang`: a translation language — its title/text are searched and shown (falling back to the default). */
export async function searchPublished(world: World, q: string, lang?: string) {
  const term = `%${q.replace(/[%_\\]/g, (c) => "\\" + c)}%`;
  const hiddenKinds = new Set((world.wiki as WikiSettingsExt).hiddenKinds ?? []);
  const pd = schema.publishedDocuments;
  const trText = lang ? sql`coalesce(${pd.i18n}->${lang}->>'contentText', '')` : sql`''`;
  const rows = await db
    .select({
      id: pd.documentId,
      kind: pd.kind,
      title: lang ? sql<string>`coalesce(nullif(${pd.i18n}->${lang}->>'title', ''), ${pd.title})` : pd.title,
      typeId: pd.typeId,
      coverUrl: pd.coverUrl,
      aliases: pd.aliases,
      searchText: pd.searchText,
      trText: sql<string>`${trText}`,
    })
    .from(pd)
    .where(and(eq(pd.worldId, world.id), or(sql`${pd.searchText} ILIKE ${term}`, sql`array_to_string(${pd.aliases}, ' ') ILIKE ${term}`, sql`${trText} ILIKE ${term}`)))
    .limit(60);
  const lower = q.toLowerCase();
  return rows
    .filter((r) => !hiddenKinds.has(r.kind))
    .map(({ searchText, trText, ...r }) => ({
      ...r,
      snippet: trText && trText.toLowerCase().includes(lower) ? snippet(trText, q) : snippet(searchText.slice(r.title.length), q),
      score: r.title.toLowerCase().includes(lower) ? 0 : 1,
    }))
    .sort((a, b) => a.score - b.score || a.title.localeCompare(b.title));
}

// ─── Live preview (members only) — uses publish.server's helpers, so it matches a publish ───

/** Same data shape as a published_documents row, computed from a live document. */
export function liveData(doc: Pick<Doc, "kind" | "content" | "properties" | "coverOrientation" | "coverUrl" | "meta">): Json {
  if (doc.kind === "card")
    return { body: stripSecrets(cardBodyFromContent(doc.content)) ?? { type: "doc", content: [] }, properties: doc.properties, coverOrientation: doc.coverOrientation, ...publicLooks(doc) };
  if (doc.kind === "note") return { body: stripSecrets(doc.content as Json) ?? { type: "doc", content: [] } };
  return { content: sanitizeStructured(doc.kind, doc.content as Json) };
}

/** Live documents that the next publish would include (id + updatedAt + optional content). */
async function publishableLive(world: World, withContent: boolean) {
  const ctx = await publishContext(world.id, (world.wiki as WikiSettingsExt).hiddenKinds ?? []);
  const rows = await db
    .select({
      id: schema.documents.id,
      kind: schema.documents.kind,
      title: schema.documents.title,
      typeId: schema.documents.typeId,
      coverUrl: schema.documents.coverUrl,
      coverOrientation: schema.documents.coverOrientation,
      aliases: schema.documents.aliases,
      hidden: schema.documents.hidden,
      meta: schema.documents.meta,
      updatedAt: schema.documents.updatedAt,
      properties: schema.documents.properties,
      ...(withContent ? { content: schema.documents.content } : {}),
    })
    .from(schema.documents)
    .where(and(eq(schema.documents.worldId, world.id), isNull(schema.documents.archivedAt), inArray(schema.documents.kind, [...PUBLISHABLE_KINDS])))
    .orderBy(asc(schema.documents.title));
  return rows.filter((d) => isPublishable({ ...d, archivedAt: null }, ctx));
}

export async function loadPreviewModel(world: World): Promise<WikiModel> {
  const [live, types, owner] = await Promise.all([publishableLive(world, false), listTypes(world.id), ownerName(world.ownerId)]);
  const docs = live.map((d) => ({ id: d.id, kind: d.kind, title: d.title, typeId: d.typeId, coverUrl: d.coverUrl, aliases: d.aliases }));
  const credits = await mediaCredits([world.iconUrl, (world.wiki as WikiSettingsExt).bannerUrl]);
  return { world: worldSettings(world, owner), settings: world.wiki as WikiSettingsExt, docs, types, credits };
}

export async function loadPreviewDocPage(world: World, docId: string): Promise<DocPageData | null> {
  const live = await publishableLive(world, true);
  const all: WikiDocFull[] = live.map((d) => ({
    id: d.id,
    kind: d.kind,
    title: d.title,
    typeId: d.typeId,
    coverUrl: d.coverUrl,
    aliases: d.aliases,
    data: liveData({ kind: d.kind, content: (d as any).content ?? {}, properties: d.properties, coverOrientation: d.coverOrientation, coverUrl: d.coverUrl, meta: d.meta }),
  }));
  const doc = all.find((d) => d.id === docId);
  if (!doc) return null;
  const byId = new Map(all.map((d) => [d.id, d]));
  const embeds: Record<string, WikiDocFull> = {};
  for (const id of embeddedIds(doc)) if (byId.get(id)) embeds[id] = byId.get(id)!;
  return { doc, embeds, backlinks: computeBacklinks(doc.id, all), credits: await mediaCredits(imageUrls(doc)) };
}

// ─── Status + "changes since last publish" ──────────────────────────────────

export interface WikiChange {
  id: string;
  title: string;
  kind: string;
  change: "new" | "updated" | "removed";
  at: string | null;
}

export async function wikiStatus(world: World) {
  const [live, published] = await Promise.all([
    publishableLive(world, false),
    db
      .select({ id: schema.publishedDocuments.documentId, title: schema.publishedDocuments.title, kind: schema.publishedDocuments.kind, publishedAt: schema.publishedDocuments.publishedAt })
      .from(schema.publishedDocuments)
      .where(eq(schema.publishedDocuments.worldId, world.id)),
  ]);
  const pub = new Map(published.map((p) => [p.id, p]));
  const liveIds = new Set(live.map((d) => d.id));
  const changes: WikiChange[] = [];
  const everPublished = !!world.wikiPublishedAt;
  for (const d of live) {
    const p = pub.get(d.id);
    if (!p) {
      if (everPublished || published.length === 0) changes.push({ id: d.id, title: d.title, kind: d.kind, change: "new", at: d.updatedAt.toISOString() });
    } else if (d.updatedAt.getTime() > p.publishedAt.getTime() + 1000 || d.title !== p.title) {
      changes.push({ id: d.id, title: d.title, kind: d.kind, change: "updated", at: d.updatedAt.toISOString() });
    }
  }
  for (const p of published) if (!liveIds.has(p.id)) changes.push({ id: p.id, title: p.title, kind: p.kind, change: "removed", at: null });
  const order = { new: 0, updated: 1, removed: 2 } as const;
  changes.sort((a, b) => order[a.change] - order[b.change] || (b.at ?? "").localeCompare(a.at ?? ""));
  return {
    visibility: wikiVisibility(world),
    publishedAt: world.wikiPublishedAt?.toISOString() ?? null,
    hasPassword: !!world.wikiPasswordHash,
    autoPublish: !!world.wiki?.autoPublish,
    publishedCount: published.length,
    publishableCount: live.length,
    changes: changes.slice(0, 200),
    changeCount: changes.length,
    url: `/wiki/${world.slug}`,
  };
}

export type WikiStatus = Awaited<ReturnType<typeof wikiStatus>>;

// ─── Share links (/share/:token) ────────────────────────────────────────────

/**
 * A shared document is the LIVE document, sanitised like a publish (secrets, hidden blocks and
 * hidden items removed). Links/property chips resolve only against the published wiki, so titles
 * of unpublished cards never leak.
 */
export async function loadSharePage(request: Request, token: string) {
  const link = await db.query.shareLinks.findFirst({ where: eq(schema.shareLinks.id, token) });
  if (!link) throw notFound();
  const doc = await db.query.documents.findFirst({ where: eq(schema.documents.id, link.documentId), columns: { yState: false } });
  if (!doc || doc.archivedAt) throw notFound();
  const world = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, doc.worldId) });
  if (!world) throw notFound();
  const user = await getUser(request);
  const member = user ? !!(await getWorldAccess(user.id, world.id)) : false;

  const live = wikiVisibility(world) !== "private" && !!world.wikiPublishedAt;
  const published = live
    ? await db
        .select({
          id: schema.publishedDocuments.documentId,
          kind: schema.publishedDocuments.kind,
          title: schema.publishedDocuments.title,
          typeId: schema.publishedDocuments.typeId,
          coverUrl: schema.publishedDocuments.coverUrl,
          aliases: schema.publishedDocuments.aliases,
        })
        .from(schema.publishedDocuments)
        .where(eq(schema.publishedDocuments.worldId, world.id))
    : [];

  const full: WikiDocFull = {
    id: doc.id,
    kind: doc.kind,
    title: doc.title,
    typeId: doc.typeId,
    coverUrl: doc.coverUrl,
    aliases: doc.aliases,
    data: liveData(doc),
  };
  const embeds: Record<string, WikiDocFull> = {};
  const ids = embeddedIds(full);
  if (ids.length) {
    const rows = await db
      .select()
      .from(schema.documents)
      .where(and(eq(schema.documents.worldId, world.id), inArray(schema.documents.id, ids), isNull(schema.documents.archivedAt)));
    for (const r of rows)
      if (!r.hidden) embeds[r.id] = { id: r.id, kind: r.kind, title: r.title, typeId: r.typeId, coverUrl: r.coverUrl, aliases: r.aliases, data: liveData(r) };
  }
  const types = await listTypes(world.id);
  const typesFor = typesUsedBy(types, [...published, { typeId: doc.typeId }]);
  const model: WikiModel = {
    world: worldSettings(world, await ownerName(world.ownerId)),
    settings: publicSettings(world.wiki as WikiSettingsExt),
    docs: published,
    types: typesFor,
  };
  const page: DocPageData = { doc: full, embeds, backlinks: [], credits: await mediaCredits(imageUrls(full)) };
  return { model, page, permission: link.permission, member, loggedIn: !!user, worldId: world.id, wikiLive: live };
}
