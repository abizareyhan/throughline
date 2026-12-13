/**
 * Adds (or replaces) the interactive demo story in the existing demo world — no db:reset needed.
 *   npx tsx scripts/seed-story.ts
 * `npm run db:seed` / `db:reset` include it automatically (Fantasy sample world).
 */
import "dotenv/config";
import { and, eq } from "drizzle-orm";
import { seedInteractiveDemo } from "~/features/story/demo.server";
import { db, schema, sql } from "~/lib/db.server";

async function main() {
  const user = await db.query.users.findFirst({ where: eq(schema.users.email, "demo@throughline.local") });
  const world = user ? await db.query.worlds.findFirst({ where: and(eq(schema.worlds.ownerId, user.id), eq(schema.worlds.name, "The Ashen Reach")) }) : null;
  if (!user || !world) throw new Error("Demo world not found — run `npm run db:seed` first.");
  const r = await seedInteractiveDemo({ worldId: world.id, userId: user.id });
  console.log(`Interactive demo story ready in world ${world.id}: /play/${r.slug}`);
  await sql.end();
}

main().catch(async (err) => {
  console.error(err);
  await sql.end();
  process.exit(1);
});
