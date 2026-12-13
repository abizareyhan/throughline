import { and, eq, isNull, ne, sql } from "drizzle-orm";
import { json, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import type { Route } from "./+types/search";

/** Title/alias prefix matches rank first, then full-text hits in content with a snippet. */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  const q = (new URL(request.url).searchParams.get("q") ?? "").trim();
  if (!q) return json({ results: [] });
  const like = `%${q.replace(/[%_]/g, "\\$&")}%`;
  const d = schema.documents;
  // Translations (documents.i18n): every language's title + text is searchable too.
  const trText = sql`coalesce((select string_agg(coalesce(e.value->>'title', '') || ' ' || coalesce(e.value->>'contentText', ''), ' ') from jsonb_each(${d.i18n}) e), '')`;
  const rows = await db
    .select({
      id: d.id,
      title: d.title,
      kind: d.kind,
      typeId: d.typeId,
      aliases: d.aliases,
      rank: sql<number>`(
        case when ${d.title} ilike ${q + "%"} then 3 when ${d.title} ilike ${like} then 2
             when exists (select 1 from unnest(${d.aliases}) a where a ilike ${like}) then 2
             when exists (select 1 from jsonb_each(${d.i18n}) e where e.value->>'title' ilike ${like}) then 2 else 0 end
      ) + ts_rank(to_tsvector('simple', ${d.title} || ' ' || ${d.contentText} || ' ' || ${trText}), plainto_tsquery('simple', ${q}))`,
      snippet: sql<string>`ts_headline('simple', ${d.contentText} || ' ' || ${trText}, plainto_tsquery('simple', ${q}), 'MaxWords=18, MinWords=6, StartSel=«, StopSel=»')`,
      titles: sql<Record<string, string> | null>`(select jsonb_object_agg(e.key, e.value->>'title') from jsonb_each(${d.i18n}) e where e.value ? 'title')`,
    })
    .from(d)
    .where(
      and(
        eq(d.worldId, world.id),
        isNull(d.archivedAt),
        ne(d.kind, "draft"),
        ne(d.kind, "storyflow" as string as typeof d.$inferSelect.kind),
        sql`(${d.title} ilike ${like} or ${d.contentText} ilike ${like} or ${trText} ilike ${like}
             or exists (select 1 from unnest(${d.aliases}) a where a ilike ${like})
             or to_tsvector('simple', ${d.title} || ' ' || ${d.contentText}) @@ plainto_tsquery('simple', ${q}))`,
      ),
    )
    .orderBy(sql`6 desc`)
    .limit(30);
  return json({ results: rows });
}
