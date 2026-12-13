import { eq } from "drizzle-orm";
import { wikiStatus, wikiVisibility } from "~/features/wiki/data.server";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { limitsEnforced, limitsFor } from "~/lib/plans";
import { publishWorld } from "~/lib/publish.server";
import type { Route } from "./+types/wiki";

/** GET → publish status + "changes since last publish". */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { world } = await worldApi(request, params.worldId);
  return json(await wikiStatus(world));
}

/** POST {intent:"publish"} → snapshot to published_documents; {intent:"unpublish"} → clear + private. */
export async function action({ request, params }: Route.ActionArgs) {
  const { world } = await worldApi(request, params.worldId, "admin");
  if (request.method !== "POST") return fail("Unsupported", 405);
  const body = await readBody(request);

  if (body.intent === "publish") {
    let vis = wikiVisibility(world);
    if (vis === "private") {
      vis = "unlisted";
      await db.update(schema.worlds).set({ wiki: { ...world.wiki, visibility: "unlisted" } }).where(eq(schema.worlds.id, world.id));
    }
    if (vis === "password" && !world.wikiPasswordHash) return fail("Set a password before publishing a password-protected wiki.");
    if (limitsEnforced()) {
      const owner = await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId), columns: { plan: true } });
      const limits = limitsFor(owner?.plan);
      if (vis === "public" && !limits.publicWiki) return fail("Public wikis need the Pro plan.", 402);
      if (vis === "password" && !limits.passwordWiki) return fail("Password-protected wikis need the Pro plan.", 402);
      if (vis === "invite" && !limits.privateLinks) return fail("Invite-only wikis need the Hobbyist plan.", 402);
    }
    const count = await publishWorld(world.id);
    const fresh = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, world.id) });
    return json({ ok: true, count, status: await wikiStatus(fresh!) });
  }

  if (body.intent === "unpublish") {
    await db.transaction(async (tx) => {
      await tx.delete(schema.publishedDocuments).where(eq(schema.publishedDocuments.worldId, world.id));
      await tx
        .update(schema.worlds)
        .set({ wiki: { ...world.wiki, visibility: "private" }, wikiPublishedAt: null, updatedAt: new Date() })
        .where(eq(schema.worlds.id, world.id));
    });
    const fresh = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, world.id) });
    return json({ ok: true, status: await wikiStatus(fresh!) });
  }

  return fail("Unknown intent");
}
