// Wiki languages (server): resolve the reader's language and localise wiki models/pages.
// source "published" (public wiki) reads ONLY published_documents.i18n (sanitised at publish time);
// source "live" (in-app preview, share links) reads documents.i18n and sanitises it exactly like a publish.
import { and, eq, inArray, sql } from "drizzle-orm";
import type { World } from "~/db/schema";
import { cardTranslationBody, publishedCardBody } from "~/collab/cardDoc";
import { hasTiptapContent, localizeProps, localizeStructured, structuredHasLang, worldLanguages, type DocTranslation } from "~/i18n/content";
import { negotiate } from "~/i18n/server";
import { db, schema } from "~/lib/db.server";
import { stripSecrets } from "~/lib/derive";
import { sanitizeTranslations } from "~/lib/publish.server";
import { WIKI_LANG_COOKIE, type PageTranslation, type WikiLang } from "./lang";
import type { DocPageData, WikiDocFull, WikiModel } from "./model";

type Json = Record<string, any>;
export type WikiSource = "published" | "live";

/** `?lang=` → remembered cookie → Accept-Language (enabled languages only) → the world's default. */
export function resolveWikiLang(request: Request, world: Pick<World, "preferences">): WikiLang {
  const langs = worldLanguages(world.preferences);
  const url = new URL(request.url);
  const ok = (l: string | null | undefined): l is string => !!l && langs.enabled.includes(l);
  const q = url.searchParams.get("lang");
  const cookie = new RegExp(`(?:^|;\\s*)${WIKI_LANG_COOKIE}=([A-Za-z-]+)`).exec(request.headers.get("Cookie") ?? "")?.[1];
  const accepted = negotiate(request.headers.get("Accept-Language"), (tag) => {
    const base = tag.toLowerCase().split(/[-_]/)[0];
    return langs.enabled.includes(base) ? base : null;
  });
  const current = ok(q) ? q : ok(cookie) ? cookie : ok(accepted) ? accepted : langs.default;
  return { current, default: langs.default, enabled: langs.enabled, origin: url.origin };
}

/** Titles/aliases of every doc in the model in the reader's language (fallback: default language). */
export async function localizeModel(model: WikiModel, worldId: string, lang: WikiLang, source: WikiSource = "published"): Promise<WikiModel> {
  const out = { ...model, lang };
  if (lang.current === lang.default) return out;
  // Type / subtype names (cardTypes.i18n) in the reader's language.
  out.types = model.types.map((t) => {
    const tr = (t as { i18n?: Record<string, { name?: string; pluralName?: string } | undefined> }).i18n?.[lang.current];
    return tr ? { ...t, name: tr.name?.trim() || t.name, pluralName: tr.pluralName?.trim() || t.pluralName } : t;
  });
  const t = source === "published" ? schema.publishedDocuments : schema.documents;
  const idCol = source === "published" ? schema.publishedDocuments.documentId : schema.documents.id;
  const rows = await db
    .select({
      id: idCol,
      title: sql<string | null>`${t.i18n}->${lang.current}->>'title'`,
      aliases: sql<string[] | null>`${t.i18n}->${lang.current}->'aliases'`,
    })
    .from(t)
    .where(eq(t.worldId, worldId));
  const byId = new Map(rows.map((r) => [r.id, r]));
  out.docs = model.docs.map((d) => {
    const r = byId.get(d.id);
    return { ...d, title: r?.title?.trim() || d.title, aliases: r?.aliases?.length ? r.aliases : d.aliases };
  });
  return out;
}

function localizeDoc(d: WikiDocFull, tr: DocTranslation | undefined, lang: string): WikiDocFull {
  const out: WikiDocFull = { ...d, title: tr?.title?.trim() || d.title, aliases: tr?.aliases?.length ? tr.aliases : d.aliases };
  if (d.kind === "card") {
    const body = publishedCardBody(d.data);
    const trBody = cardTranslationBody(d.data, tr, lang);
    const translated = !!trBody && hasTiptapContent(trBody);
    out.data = {
      ...d.data,
      blocks: undefined,
      body: translated ? stripSecrets(trBody!) : body,
      untranslated: !translated && hasTiptapContent(body),
      properties: localizeProps((d.data?.properties ?? []) as never[], tr?.props),
    };
  } else if (d.kind === "note") {
    const translated = !!tr?.body && hasTiptapContent(tr.body);
    out.data = { ...d.data, body: translated ? tr!.body : d.data?.body, untranslated: !translated && hasTiptapContent(d.data?.body) };
  } else if (d.data?.content) out.data = { ...d.data, content: localizeStructured(d.data.content, lang) };
  return out;
}

function pageState(d: WikiDocFull, tr: DocTranslation | undefined, lang: string): PageTranslation["state"] {
  if (d.kind === "card") {
    const done = hasTiptapContent(cardTranslationBody(d.data, tr, lang));
    return done ? "full" : tr?.title ? "partial" : hasTiptapContent(publishedCardBody(d.data)) ? "none" : "full";
  }
  if (d.kind === "note") {
    const done = !!tr?.body && hasTiptapContent(tr.body);
    return done ? "full" : tr?.title ? "partial" : hasTiptapContent(d.data?.body) ? "none" : "full";
  }
  const has = structuredHasLang(d.data?.content, lang);
  return has || tr?.title ? "full" : "none";
}

/** Translations of some docs in one language, sanitised for readers. */
async function translationsFor(worldId: string, ids: string[], lang: string, source: WikiSource) {
  if (!ids.length) return new Map<string, DocTranslation | undefined>();
  if (source === "published") {
    const pd = schema.publishedDocuments;
    const rows = await db
      .select({ id: pd.documentId, tr: sql<DocTranslation | null>`${pd.i18n}->${lang}` })
      .from(pd)
      .where(and(eq(pd.worldId, worldId), inArray(pd.documentId, ids)));
    return new Map(rows.map((r) => [r.id, r.tr ?? undefined]));
  }
  const d = schema.documents;
  const rows = await db
    .select({ id: d.id, kind: d.kind, content: d.content, tr: sql<DocTranslation | null>`${d.i18n}->${lang}` })
    .from(d)
    .where(and(eq(d.worldId, worldId), inArray(d.id, ids)));
  // Live text is sanitised like a publish: secrets and hidden blocks stripped from the translated body.
  return new Map(rows.map((r) => [r.id, r.tr ? sanitizeTranslations({ kind: r.kind, content: r.content, i18n: { [lang]: r.tr } })[lang] : undefined]));
}

/** A page (doc, embeds, backlinks) in the reader's language, plus how translated it is. */
export async function localizePage(page: DocPageData, worldId: string, lang: WikiLang, source: WikiSource = "published"): Promise<DocPageData> {
  if (lang.current === lang.default) return page;
  const ids = [...new Set([page.doc.id, ...Object.keys(page.embeds), ...page.backlinks.map((b) => b.id)])];
  const tr = await translationsFor(worldId, ids, lang.current, source);
  const embeds = Object.fromEntries(Object.entries(page.embeds).map(([id, e]) => [id, localizeDoc(e, tr.get(id), lang.current)]));
  // Backlinks "via property “Name”": the source card's property name in the reader's language.
  const propNames = new Map<string, Map<string, string>>();
  const viaProp = page.backlinks.filter((b) => b.via.includes("“")).map((b) => b.id);
  if (viaProp.length) {
    const rows =
      source === "published"
        ? await db
            .select({ id: schema.publishedDocuments.documentId, props: sql<Json[] | null>`${schema.publishedDocuments.data}->'properties'` })
            .from(schema.publishedDocuments)
            .where(and(eq(schema.publishedDocuments.worldId, worldId), inArray(schema.publishedDocuments.documentId, viaProp)))
        : await db
            .select({ id: schema.documents.id, props: schema.documents.properties })
            .from(schema.documents)
            .where(and(eq(schema.documents.worldId, worldId), inArray(schema.documents.id, viaProp)));
    for (const r of rows) {
      const m = new Map<string, string>();
      for (const p of (r.props ?? []) as Json[]) {
        const name = tr.get(r.id)?.props?.[String(p.id)]?.name?.trim();
        if (name && p.name) m.set(String(p.name), name);
      }
      propNames.set(r.id, m);
    }
  }
  return {
    ...page,
    doc: localizeDoc(page.doc, tr.get(page.doc.id), lang.current),
    embeds,
    backlinks: page.backlinks.map((b) => ({
      ...b,
      title: tr.get(b.id)?.title?.trim() || b.title,
      via: b.via.replace(/“([^”]+)”/g, (m, name: string) => `“${propNames.get(b.id)?.get(name) ?? name}”`),
    })),
    translation: { lang: lang.current, defaultLang: lang.default, state: pageState(page.doc, tr.get(page.doc.id), lang.current) },
  };
}
