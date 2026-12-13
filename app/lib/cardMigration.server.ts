// One-off conversion of stored cards from the old block list (`content.blocks`, per-block translations,
// `data.blocks` in the Y.Doc) to one body document. The collab server also converts a card when it loads
// it (migrateLegacyCard); this does every row at once — DB columns, Yjs state and the published wiki copy.
import { and, eq, inArray, sql } from "drizzle-orm";
import * as Y from "yjs";
import { blocksToDoc, blocksToTranslatedDocs, legacyBlocks } from "~/collab/cardDoc";
import { deriveFromYDoc, migrateLegacyCard } from "~/collab/ydoc.server";
import type { DocI18n } from "~/i18n/content";
import { db, schema } from "./db.server";
import { tiptapToText } from "./derive";
import { publishDocument } from "./publish.server";

/** Convert every legacy card (optionally only in these worlds). Returns how many were converted. */
export async function migrateCardRows(worldIds?: string[]): Promise<number> {
  const d = schema.documents;
  const rows = await db
    .select()
    .from(d)
    .where(and(eq(d.kind, "card"), sql`${d.content} ? 'blocks'`, worldIds?.length ? inArray(d.worldId, worldIds) : undefined));
  let n = 0;
  for (const row of rows) {
    const blocks = legacyBlocks(row.content);
    if (!blocks) continue;
    let set: Partial<typeof d.$inferInsert>;
    if (row.yState && row.yState.length > 2) {
      const ydoc = new Y.Doc();
      Y.applyUpdate(ydoc, row.yState);
      migrateLegacyCard(ydoc);
      const derived = deriveFromYDoc(ydoc, "card");
      set = { content: derived.content, contentText: derived.contentText, i18n: derived.i18n, yState: Y.encodeStateAsUpdate(ydoc) };
      ydoc.destroy();
    } else {
      // Never opened in the editor: convert the JSON (the Y.Doc is seeded from it on first open).
      const content = blocksToDoc(blocks);
      const i18n: DocI18n = {};
      for (const [lang, tr] of Object.entries(row.i18n ?? {})) {
        if (!tr) continue;
        const { blocks: trBlocks, ...rest } = tr;
        const body = trBlocks ? blocksToTranslatedDocs(blocks, { [lang]: { blocks: trBlocks } })[lang] : undefined;
        i18n[lang] = { ...rest, ...(body && !rest.body ? { body } : {}) };
      }
      set = { content, contentText: tiptapToText(content).trim(), i18n };
    }
    await db.update(d).set(set).where(eq(d.id, row.id));
    // The public copy was a block snapshot too: republish it (a no-op when the wiki isn't published).
    const published = await db.query.publishedDocuments.findFirst({ where: eq(schema.publishedDocuments.documentId, row.id), columns: { documentId: true } });
    if (published) await publishDocument(row.worldId, row.id);
    n++;
  }
  // Cards the collab server already converted on load can still have a block snapshot on the wiki.
  const pd = schema.publishedDocuments;
  const stale = await db
    .select({ worldId: pd.worldId, id: pd.documentId })
    .from(pd)
    .where(and(eq(pd.kind, "card"), sql`${pd.data} ? 'blocks'`, worldIds?.length ? inArray(pd.worldId, worldIds) : undefined));
  for (const r of stale) await publishDocument(r.worldId, r.id);
  return n;
}
