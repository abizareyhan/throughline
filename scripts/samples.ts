/**
 * Seeds one fully set-up sample world per starter kit into the demo account.
 * Re-running replaces the sample worlds (matched by name). Other worlds are untouched.
 *   npm run db:samples            # all kits
 *   npm run db:samples school scifi   # just these kits
 */
import "dotenv/config";
import { and, eq, inArray } from "drizzle-orm";
import { ensureCatalog } from "~/features/tools/catalog.server";
import { hashPassword } from "~/lib/auth.server";
import { db, schema, sql } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { DEMO_EMAIL, DEMO_PASSWORD } from "~/lib/instance";
import { storage } from "~/lib/storage.server";
import { migrateCardRows } from "~/lib/cardMigration.server";
import { ensureBuiltinTools } from "~/lib/world.server";
import { loadSamples } from "./samples/index";
import { sampleWorldName } from "./samples/lib";

async function demoUser() {
  let user = await db.query.users.findFirst({ where: eq(schema.users.email, DEMO_EMAIL) });
  if (!user) {
    const id = newId();
    await db.insert(schema.users).values({ id, email: DEMO_EMAIL, username: "demo", passwordHash: await hashPassword(DEMO_PASSWORD), isAdmin: true, avatarColor: "#c084fc" });
    user = (await db.query.users.findFirst({ where: eq(schema.users.id, id) }))!;
  }
  await db
    .insert(schema.instance)
    .values({ id: "default", name: "Throughline", registration: "open", demoLogin: true, setupAt: new Date() })
    .onConflictDoNothing();
  return user;
}

async function main() {
  await ensureBuiltinTools();
  await ensureCatalog();
  const user = await demoUser();
  const SAMPLES = await loadSamples();
  const only = process.argv.slice(2);
  const picked = SAMPLES.filter((s) => !only.length || only.includes(s.kit));
  if (!picked.length) throw new Error(`No sample for ${only.join(", ")} (have: ${SAMPLES.map((s) => s.kit).join(", ")})`);

  for (const s of picked) {
    // Replace this sample (current labelled name, and the unlabelled name older seeds used).
    const olds = await db
      .select({ id: schema.worlds.id })
      .from(schema.worlds)
      .where(and(eq(schema.worlds.ownerId, user.id), inArray(schema.worlds.name, [s.name, sampleWorldName(s.kit, s.name)])));
    for (const old of olds) {
      await db.delete(schema.worlds).where(eq(schema.worlds.id, old.id));
      await storage.deletePrefix(`${old.id}/`);
    }
    const t0 = Date.now();
    const r = await s.build(user.id);
    // Samples are authored as titled sections; store them as card bodies like the editor does.
    const built = await db
      .select({ id: schema.worlds.id })
      .from(schema.worlds)
      .where(and(eq(schema.worlds.ownerId, user.id), inArray(schema.worlds.name, [s.name, sampleWorldName(s.kit, s.name)])));
    await migrateCardRows(built.map((w) => w.id));
    console.log(`✓ ${s.name} (${s.kit}) — ${r.documents} documents, ${r.published} published · ${((Date.now() - t0) / 1000).toFixed(1)}s`);
  }
  console.log(`\nLog in as ${DEMO_EMAIL} / ${DEMO_PASSWORD}`);
  await sql.end();
}

main().catch(async (err) => {
  console.error(err);
  await sql.end();
  process.exit(1);
});
