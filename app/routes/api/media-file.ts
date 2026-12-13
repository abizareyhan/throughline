import { eq } from "drizzle-orm";
import { db, schema } from "~/lib/db.server";
import { storage } from "~/lib/storage.server";
import type { Route } from "./+types/media-file";

/** Serves an uploaded file. Ids are unguessable, so published wikis can embed them. */
export async function loader({ params }: Route.LoaderArgs) {
  const item = await db.query.media.findFirst({ where: eq(schema.media.id, params.mediaId) });
  if (!item) throw new Response("Not found", { status: 404 });
  const bytes = await storage.get(item.path).catch(() => null);
  if (!bytes) throw new Response("Not found", { status: 404 });
  return new Response(new Uint8Array(bytes), {
    headers: {
      "content-type": item.mime,
      "cache-control": "public, max-age=31536000, immutable",
      "content-disposition": `inline; filename="${encodeURIComponent(item.filename)}"`,
      "x-content-type-options": "nosniff",
      ...(item.mime === "image/svg+xml" ? { "content-security-policy": "script-src 'none'" } : {}),
    },
  });
}
