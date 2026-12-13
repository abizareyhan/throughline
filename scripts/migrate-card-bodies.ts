// Converts cards stored as the old ordered block list into one body document (DB content, translations,
// Yjs state, published wiki copy). Idempotent; cards already converted are skipped.
//   npm run db:migrate-cards
import "dotenv/config";
import { migrateCardRows } from "~/lib/cardMigration.server";
import { sql } from "~/lib/db.server";

const n = await migrateCardRows();
console.log(`Converted ${n} card${n === 1 ? "" : "s"} to single-document bodies.`);
await sql.end();
