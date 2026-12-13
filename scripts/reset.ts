// Drops every table in the public schema (dev only), and every stored file with it (the media rows that pointed
// at them are gone). Used by `npm run db:reset`.
import "dotenv/config";
import postgres from "postgres";
import { storage } from "~/lib/storage.server";

const sql = postgres(process.env.DATABASE_URL!);
await sql.unsafe(`DROP SCHEMA public CASCADE; CREATE SCHEMA public;`);
await sql.end();
if (storage.kind === "s3") await storage.deletePrefix("");
console.log("Database reset.");
