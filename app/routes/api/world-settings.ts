import { eq } from "drizzle-orm";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { isLanguageCode } from "~/i18n/languages";
import { hashPassword } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { slugify } from "~/lib/ids";
import { invalidateNameIndex } from "~/lib/links.server";
import { limitsEnforced, limitsFor } from "~/lib/plans";
import { publishWorld } from "~/lib/publish.server";
import { storage } from "~/lib/storage.server";
import { WIKI_VISIBILITIES, type WikiVisibility } from "~/lib/types";
import type { Route } from "./+types/world-settings";

/** World settings panel: name/description/genres/icon, theme, preferences, wiki settings. */
export async function action({ request, params }: Route.ActionArgs) {
  const { world, user } = await worldApi(request, params.worldId, "admin");
  const body = await readBody(request);

  if (request.method === "DELETE") {
    if (world.ownerId !== user.id) return fail("Only the owner can delete a world", 403);
    if (body.confirm !== world.name) return fail("Type the world name to confirm");
    await db.delete(schema.worlds).where(eq(schema.worlds.id, world.id));
    await storage.deletePrefix(`${world.id}/`).catch(() => {});
    return json({ ok: true });
  }

  const set: Record<string, unknown> = { updatedAt: new Date() };
  if (typeof body.name === "string") set.name = body.name.trim() || world.name;
  if (typeof body.description === "string") set.description = body.description;
  if (Array.isArray(body.genres)) set.genres = body.genres.map(String).slice(0, 8);
  if ("iconUrl" in body) set.iconUrl = body.iconUrl || null;
  if (body.theme && typeof body.theme === "object") set.theme = body.theme;
  if ("themeId" in body) set.themeId = body.themeId ?? null;
  if (body.preferences && typeof body.preferences === "object") {
    const prefs = { ...world.preferences, ...body.preferences };
    // Content languages: known codes only; the default is always enabled and listed first.
    if (body.preferences.languages) {
      const l = body.preferences.languages as { default?: unknown; enabled?: unknown };
      if (!isLanguageCode(l.default)) return fail("Unknown default language");
      const enabled = Array.isArray(l.enabled) ? l.enabled.filter(isLanguageCode) : [];
      prefs.languages = { default: l.default, enabled: [...new Set([l.default, ...enabled])].slice(0, 12) };
    }
    // Temporal mode: on/off + the precision of period dates.
    if (body.preferences.temporal) {
      const tm = body.preferences.temporal as { enabled?: unknown; granularity?: unknown };
      const granularity = tm.granularity === "year" || tm.granularity === "month" || tm.granularity === "day" ? tm.granularity : (world.preferences?.temporal?.granularity ?? "year");
      prefs.temporal = { enabled: !!tm.enabled, granularity };
    }
    set.preferences = prefs;
    invalidateNameIndex(world.id);
  }
  if (Array.isArray(body.calendarPresets)) set.calendarPresets = body.calendarPresets;
  if (typeof body.slug === "string" && body.slug !== world.slug) {
    const slug = slugify(body.slug);
    if (slug.length < 3) return fail("Addresses need at least 3 characters (letters, numbers, dashes).");
    const taken = await db.query.worlds.findFirst({ where: eq(schema.worlds.slug, slug), columns: { id: true } });
    if (taken && taken.id !== world.id) return fail("That address is already taken.", 409);
    set.slug = slug;
  }

  let republish = false;
  if (body.wiki && typeof body.wiki === "object") {
    const owner = world.ownerId === user.id ? user : await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId) });
    const limits = limitsFor(owner?.plan);
    const wiki: Record<string, unknown> = { ...world.wiki, ...body.wiki };
    // Cleared settings arrive as null → remove them.
    for (const k of Object.keys(wiki)) if (wiki[k] === null) delete wiki[k];
    if (wiki.visibility && !WIKI_VISIBILITIES.includes(wiki.visibility as WikiVisibility)) return fail("Unknown wiki visibility");
    if (limitsEnforced()) {
      if (wiki.visibility === "public" && !limits.publicWiki) return fail("Public wikis need the Pro plan.", 402);
      if (wiki.visibility === "password" && !limits.passwordWiki) return fail("Password-protected wikis need the Pro plan.", 402);
      if (wiki.visibility === "invite" && !limits.privateLinks) return fail("Invite-only wikis need the Hobbyist plan.", 402);
      if (wiki.customDomain && !limits.customDomain) return fail("Custom domains need the Pro plan.", 402);
    }
    set.wiki = wiki;
    republish = !!wiki.autoPublish && JSON.stringify(wiki.hiddenKinds ?? []) !== JSON.stringify(world.wiki?.hiddenKinds ?? []);
  }
  if ("wikiPassword" in body) {
    if (body.wikiPassword && limitsEnforced()) {
      const owner = await db.query.users.findFirst({ where: eq(schema.users.id, world.ownerId) });
      if (!limitsFor(owner?.plan).passwordWiki) return fail("Password-protected wikis need the Pro plan.", 402);
    }
    set.wikiPasswordHash = body.wikiPassword ? await hashPassword(String(body.wikiPassword)) : null;
  }

  await db.update(schema.worlds).set(set).where(eq(schema.worlds.id, world.id));
  if (republish && world.wikiPublishedAt) await publishWorld(world.id);
  return json({ ok: true });
}
