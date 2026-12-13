// /api/worlds/:worldId/tools — catalog, enable/disable per world, and extension CRUD.
import { and, eq } from "drizzle-orm";
import { STARTER_TOOL_CODE } from "~/features/tools/catalog";
import { ensureCatalog, findTool, installTool, listCatalog, uninstallTool } from "~/features/tools/catalog.server";
import { fail, json, readBody, worldApi } from "~/lib/api.server";
import { canEdit } from "~/lib/auth.server";
import { db, schema } from "~/lib/db.server";
import { newId, slugify } from "~/lib/ids";
import type { Route } from "./+types/tools";

const MAX_CODE = 256 * 1024;

/**
 * GET                → { tools: CatalogTool[], installed: string[] }
 * GET ?id=<toolId>   → { tool } (includes `code` for sandbox tools you can see)
 * GET ?mine=1        → { tools } created by you (drafts included)
 */
export async function loader({ request, params }: Route.LoaderArgs) {
  const { user, world } = await worldApi(request, params.worldId);
  const url = new URL(request.url);
  const id = url.searchParams.get("id");
  if (id) {
    const tool = await findTool(id, user.id);
    return tool ? json({ tool }) : fail("Tool not found", 404);
  }
  const tools = await listCatalog({ userId: user.id, worldId: world.id });
  if (url.searchParams.get("mine")) return json({ tools: tools.filter((t) => t.creatorId === user.id) });
  return json({ tools, installed: tools.filter((t) => t.installed).map((t) => t.id) });
}

function bumpVersion(v: string) {
  const [a = 0, b = 1, c = 0] = v.split(".").map((x) => Number.parseInt(x, 10) || 0);
  return `${a}.${b}.${c + 1}`;
}

export async function action({ request, params }: Route.ActionArgs) {
  const { user, world, role } = await worldApi(request, params.worldId);
  await ensureCatalog();
  const body = await readBody(request);
  const t = schema.tools;

  const ownTool = async (id: unknown) => {
    if (typeof id !== "string") return null;
    const row = await db.query.tools.findFirst({ where: eq(t.id, id) });
    return row && row.creatorId === user.id && row.runtime === "sandbox" ? row : null;
  };

  switch (body.intent) {
    case "install":
    case "uninstall": {
      if (!canEdit(role)) return fail("Only editors can change this world's tools", 403);
      const tool = await findTool(String(body.toolId ?? ""), user.id);
      if (!tool) return fail("Tool not found", 404);
      if (body.intent === "install") await installTool(world.id, tool.id);
      else await uninstallTool(world.id, tool.id);
      return json({ ok: true, toolId: tool.id, installed: body.intent === "install" });
    }

    // ─── Extensions ──────────────────────────────────────────────────────
    case "create-tool": {
      const name = String(body.name ?? "").trim().slice(0, 60) || "Untitled extension";
      const id = `wt_${newId()}`;
      await db.insert(t).values({
        id,
        slug: `${slugify(name)}-${newId().slice(0, 4)}`,
        name,
        tagline: "A custom extension",
        description: "",
        category: "Worldbuilding",
        icon: "puzzle",
        version: "0.1.0",
        runtime: "sandbox",
        docKind: "tool",
        code: STARTER_TOOL_CODE,
        status: "draft",
        creatorId: user.id,
      });
      if (canEdit(role)) await installTool(world.id, id);
      return json({ id });
    }

    case "save-tool": {
      const row = await ownTool(body.id);
      if (!row) return fail("Tool not found", 404);
      const set: Partial<typeof t.$inferInsert> = { updatedAt: new Date() };
      if (typeof body.name === "string") set.name = body.name.trim().slice(0, 60) || row.name;
      if (typeof body.tagline === "string") set.tagline = body.tagline.trim().slice(0, 120);
      if (typeof body.description === "string") set.description = body.description.slice(0, 4000);
      if (typeof body.icon === "string") set.icon = body.icon.slice(0, 40);
      if (typeof body.category === "string") set.category = body.category.slice(0, 40);
      if (typeof body.code === "string") {
        if (body.code.length > MAX_CODE) return fail("Tools are limited to 256 KB of code");
        set.code = body.code;
      }
      await db.update(t).set(set).where(eq(t.id, row.id));
      return json({ ok: true });
    }

    case "submit-tool": {
      const row = await ownTool(body.id);
      if (!row) return fail("Tool not found", 404);
      if (!row.code?.trim()) return fail("Add some code before publishing");
      if (!row.name.trim()) return fail("Give your tool a name");
      const status = "published" as const;
      const version = bumpVersion(row.version);
      await db.update(t).set({ status, version, updatedAt: new Date() }).where(eq(t.id, row.id));
      return json({ ok: true, status, version });
    }

    case "unpublish-tool": {
      const row = await ownTool(body.id);
      if (!row) return fail("Tool not found", 404);
      await db.update(t).set({ status: "draft", updatedAt: new Date() }).where(eq(t.id, row.id));
      return json({ ok: true, status: "draft" });
    }

    case "delete-tool": {
      const row = await ownTool(body.id);
      if (!row) return fail("Tool not found", 404);
      // world_tools rows cascade; documents made with the tool are kept (they show a notice).
      await db.delete(t).where(and(eq(t.id, row.id), eq(t.creatorId, user.id)));
      return json({ ok: true });
    }

    default:
      return fail("Unknown intent");
  }
}
