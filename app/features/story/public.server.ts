// Published stories of a world, for the public wiki (Stories section/page, “Appears in”).
// Reads ONLY published data: stories.published_flow and chapters.published_content.
import { and, asc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import { db, schema } from "~/lib/db.server";
import type { PublicStorySummary } from "./public-types";

type Json = Record<string, any>;

function mentionIds(node: Json | null | undefined, out: Set<string>) {
  if (!node || typeof node !== "object") return;
  if (node.type === "mention" && node.attrs?.id) out.add(String(node.attrs.id));
  for (const c of node.content ?? []) mentionIds(c, out);
}

export async function publicStories(worldId: string, wikiDocIds: Iterable<string>): Promise<PublicStorySummary[]> {
  const S = schema.stories;
  const flow = sql`coalesce(${S.publishedFlow}, '{}'::jsonb)`;
  const rows = await db
    .select({
      id: S.id,
      slug: S.publishSlug,
      title: S.title,
      subtitle: S.subtitle,
      author: S.author,
      cover: S.cover,
      format: S.format,
      flowAt: S.flowPublishedAt,
      i18n: S.i18n,
      scenes: sql<number>`(select count(*) from jsonb_object_keys(coalesce(${flow}->'graph'->'scenes', '{}'::jsonb)))`,
      endings: sql<number>`(select count(*) from jsonb_each(coalesce(${flow}->'graph'->'scenes', '{}'::jsonb)) e where e.value->'ending'->>'kind' in ('good', 'bad', 'neutral'))`,
      flowChapters: sql<number>`jsonb_array_length(coalesce(${flow}->'graph'->'chapters', '[]'::jsonb))`,
      flowCards: sql<string[]>`(select coalesce(array_agg(k), '{}') from jsonb_object_keys(coalesce(${flow}->'cards', '{}'::jsonb)) k)`,
    })
    .from(S)
    .where(and(eq(S.worldId, worldId), eq(S.published, true), isNotNull(S.publishSlug)))
    .orderBy(asc(S.createdAt));
  if (!rows.length) return [];
  const chapters = await db
    .select({ storyId: schema.chapters.storyId, content: schema.chapters.publishedContent })
    .from(schema.chapters)
    .where(and(inArray(schema.chapters.storyId, rows.map((r) => r.id)), eq(schema.chapters.published, true)));
  const wiki = new Set(wikiDocIds);
  const out: PublicStorySummary[] = [];
  for (const r of rows) {
    const own = chapters.filter((c) => c.storyId === r.id);
    const interactive = r.format === "interactive" && !!r.flowAt;
    if (!interactive && !own.length) continue;
    const ids = new Set<string>();
    if (interactive) for (const id of r.flowCards ?? []) ids.add(id);
    else for (const c of own) mentionIds((c.content as Json | null)?.doc, ids);
    const i18n: NonNullable<PublicStorySummary["i18n"]> = {};
    for (const [lang, tr] of Object.entries(r.i18n ?? {})) {
      const title = tr?.title?.trim();
      const subtitle = tr?.subtitle?.trim();
      if (title || subtitle) i18n[lang] = { ...(title ? { title } : {}), ...(subtitle ? { subtitle } : {}) };
    }
    out.push({
      ...(Object.keys(i18n).length ? { i18n } : {}),
      slug: r.slug!,
      title: r.title,
      subtitle: r.subtitle,
      author: r.author,
      cover: r.cover,
      format: interactive ? "interactive" : "linear",
      href: interactive ? `/play/${r.slug}` : `/read/${r.slug}`,
      chapters: interactive ? Number(r.flowChapters) : own.length,
      scenes: interactive ? Number(r.scenes) : 0,
      endings: interactive ? Number(r.endings) : 0,
      words: interactive ? 0 : own.reduce((n, c) => n + Number((c.content as Json | null)?.words ?? 0), 0),
      cardIds: [...ids].filter((id) => wiki.has(id)),
    });
  }
  return out;
}
