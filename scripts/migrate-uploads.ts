/**
 * Copies uploaded files from the local uploads folder (UPLOAD_DIR, where files used to live) into the configured
 * storage (S3_BUCKET → the RustFS container from docker-compose, or any S3-compatible service). Keys stay the
 * media rows' `path`, so no row changes. Safe to re-run: files already in storage are skipped.
 *   npm run uploads:migrate
 */
import "dotenv/config";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { db, schema, sql } from "~/lib/db.server";
import { UPLOAD_DIR } from "~/lib/storage.server";
import { s3Storage } from "./lib/s3-storage";

async function main() {
  if (!process.env.S3_BUCKET) throw new Error("S3_BUCKET isn't set — there's nowhere to migrate to.");
  const storage = s3Storage();
  const rows = await db.select({ id: schema.media.id, path: schema.media.path, mime: schema.media.mime }).from(schema.media);
  let copied = 0;
  let present = 0;
  let missing = 0;
  for (const m of rows) {
    if (await storage.exists(m.path)) {
      present++;
      continue;
    }
    const full = path.join(UPLOAD_DIR, m.path);
    const bytes = full.startsWith(UPLOAD_DIR + path.sep) ? await readFile(full).catch(() => null) : null;
    if (!bytes) {
      missing++;
      continue;
    }
    await storage.put(m.path, bytes, m.mime);
    copied++;
  }
  console.log(`${rows.length} media rows: ${copied} copied, ${present} already in storage, ${missing} with no file in ${UPLOAD_DIR}.`);
  await sql.end();
}

main().catch(async (err) => {
  console.error(err instanceof Error ? err.message : err);
  await sql.end();
  process.exit(1);
});
