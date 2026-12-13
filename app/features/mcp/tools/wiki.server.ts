// Wiki: settings, publish status ("changes since last publish"), publish / unpublish. Admin/owner for changes.
import { eq } from "drizzle-orm";
import { z } from "zod";
import { wikiStatus, wikiVisibility } from "~/features/wiki/data.server";
import { hashPassword } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { limitsEnforced, limitsFor } from "~/lib/plans";
import { publishWorld } from "~/lib/publish.server";
import { WIKI_VISIBILITIES } from "~/lib/types";
import { fail, worldFor, type McpContext } from "../context.server";
import { defineTool } from "../registry.server";
import { absUrl, loadNames } from "../util.server";

const worldId = z.string();

async function wikiResult(ctx: McpContext, wId: string) {
  const world = (await db.query.worlds.findFirst({ where: eq(schema.worlds.id, wId) }))!;
  const status = await wikiStatus(world);
  return { settings: world.wiki, status: { ...status, url: absUrl(ctx, status.url) } };
}

async function planGate(ownerId: string, wiki: Record<string, unknown>) {
  if (!limitsEnforced()) return;
  const owner = await db.query.users.findFirst({ where: eq(schema.users.id, ownerId), columns: { plan: true } });
  const limits = limitsFor(owner?.plan);
  if (wiki.visibility === "public" && !limits.publicWiki) fail("Public wikis need the Pro plan.");
  if (wiki.visibility === "password" && !limits.passwordWiki) fail("Password-protected wikis need the Pro plan.");
  if (wiki.visibility === "invite" && !limits.privateLinks) fail("Invite-only wikis need the Hobbyist plan.");
}

export const wikiTools = [
  defineTool({
    name: "get_wiki",
    title: "Get wiki",
    kind: "read",
    description: "Wiki settings (visibility, layout, auto-publish, title, featured pages…) and publish status: public URL, published/publishable counts and the list of changes since the last publish.",
    input: { worldId },
    run: async (args, ctx) => {
      await worldFor(ctx, args.worldId);
      return wikiResult(ctx, args.worldId);
    },
  }),

  defineTool({
    name: "update_wiki_settings",
    title: "Update wiki settings",
    kind: "write",
    idempotent: true,
    description:
      "Admin/owner: change the published wiki's settings — visibility (private, unlisted, public, password, invite), layout (default, traditional), autoPublish (re-publish every save), title, description, banner, featured pages, hidden document kinds, fonts, colours, footer — or set/clear its password. null clears a setting.",
    input: {
      worldId,
      visibility: z.enum(WIKI_VISIBILITIES as [string, ...string[]]).optional(),
      layout: z.enum(["default", "traditional"]).optional(),
      autoPublish: z.boolean().optional(),
      title: z.string().nullable().optional(),
      description: z.string().nullable().optional(),
      bannerUrl: z.string().nullable().optional(),
      featured: z.array(z.string()).optional().describe("Featured documents (titles or ids)."),
      hiddenKinds: z.array(z.string()).optional().describe("Document kinds kept off the site, e.g. [\"canvas\",\"timeline\"]."),
      headerFont: z.string().nullable().optional(),
      bodyFont: z.string().nullable().optional(),
      colors: z.object({ background: z.string().optional(), text: z.string().optional(), accent: z.string().optional() }).nullable().optional(),
      footer: z.string().nullable().optional(),
      grouping: z.enum(["type", "manual"]).optional(),
      password: z.string().nullable().optional().describe("Password for visibility “password”; null removes it."),
    },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId, "admin", true);
      const { worldId: _w, password, featured, ...patch } = args;
      const wiki: Record<string, unknown> = { ...world.wiki };
      for (const [k, v] of Object.entries(patch)) if (v !== undefined) wiki[k] = v;
      if (featured) {
        const names = await loadNames(world.id);
        wiki.featuredIds = featured.map((f) => names.get(f).id);
      }
      for (const k of Object.keys(wiki)) if (wiki[k] === null) delete wiki[k];
      await planGate(world.ownerId, wiki);
      const set: Record<string, unknown> = { wiki, updatedAt: new Date() };
      if (password !== undefined) set.wikiPasswordHash = password ? await hashPassword(password) : null;
      await db.update(schema.worlds).set(set).where(eq(schema.worlds.id, world.id));
      const republish = !!wiki.autoPublish && JSON.stringify(wiki.hiddenKinds ?? []) !== JSON.stringify(world.wiki?.hiddenKinds ?? []);
      if (republish && world.wikiPublishedAt) await publishWorld(world.id);
      return wikiResult(ctx, world.id);
    },
  }),

  defineTool({
    name: "publish_wiki",
    title: "Publish wiki",
    kind: "write",
    description: "Admin/owner: publish a sanitised snapshot of the world (secrets, hidden blocks/cards/types stripped) to /wiki/<slug>. A private wiki becomes unlisted.",
    input: { worldId },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId, "admin", true);
      let vis = wikiVisibility(world);
      if (vis === "private") {
        vis = "unlisted";
        await db.update(schema.worlds).set({ wiki: { ...world.wiki, visibility: "unlisted" } }).where(eq(schema.worlds.id, world.id));
      }
      if (vis === "password" && !world.wikiPasswordHash) fail("Set a password (update_wiki_settings { password }) before publishing a password-protected wiki.");
      await planGate(world.ownerId, { visibility: vis });
      const count = await publishWorld(world.id);
      return { ok: true, publishedDocuments: count, ...(await wikiResult(ctx, world.id)) };
    },
  }),

  defineTool({
    name: "unpublish_wiki",
    title: "Unpublish wiki",
    kind: "write",
    description: "Admin/owner: remove the published wiki and make it private.",
    input: { worldId },
    run: async (args, ctx) => {
      const { world } = await worldFor(ctx, args.worldId, "admin", true);
      await db.transaction(async (tx) => {
        await tx.delete(schema.publishedDocuments).where(eq(schema.publishedDocuments.worldId, world.id));
        await tx.update(schema.worlds).set({ wiki: { ...world.wiki, visibility: "private" }, wikiPublishedAt: null, updatedAt: new Date() }).where(eq(schema.worlds.id, world.id));
      });
      return { ok: true, ...(await wikiResult(ctx, world.id)) };
    },
  }),
];
