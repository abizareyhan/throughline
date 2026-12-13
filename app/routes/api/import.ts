// POST /api/worlds/:worldId/import
//  - multipart (intent=parse, source, file[]) → { items, warnings }  proposed documents for review
//  - JSON { intent: "commit", items }         → { created, ids, skipped, error? }
import { eq } from "drizzle-orm";
import { parseUploads, type ImportSource, type ParsedItem } from "~/features/world-settings/import.server";
import { readBackupFile, restoreBackup } from "~/features/world-settings/backup.server";
import { getT } from "~/i18n/server";
import { markdownToTiptap } from "~/features/world-settings/markdown";
import { fail, json, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { tiptapToText } from "~/lib/derive";
import { newId } from "~/lib/ids";
import { invalidateNameIndex, nameIndex, recomputeLinks } from "~/lib/links.server";
import type { PropertyDef, PropertyEntry } from "~/lib/types";
import { createDocument, LimitError } from "~/lib/world.server";
import type { Route } from "./+types/import";

const SOURCES = new Set<ImportSource>(["obsidian", "notion", "gdocs", "worldanvil", "word", "manuscript", "auto"]);
const MAX_UPLOAD = 60 * 1024 * 1024;

export async function loader() {
  return fail("Use POST", 405);
}

type CommitItem = Pick<ParsedItem, "title" | "kind" | "typeId" | "markdown" | "aliases" | "properties" | "coverUrl">;

const stripLink = (v: string) => v.trim().replace(/^\[\[([^\]|#]+)(?:[#|][^\]]*)?\]\]$/, "$1").trim();

export async function action({ request, params }: Route.ActionArgs) {
  const { world, user } = await worldApi(request, params.worldId, "editor");
  if (request.method !== "POST") return fail("Unsupported", 405);
  const types = await db
    .select({
      id: schema.cardTypes.id,
      name: schema.cardTypes.name,
      pluralName: schema.cardTypes.pluralName,
      parentId: schema.cardTypes.parentId,
      properties: schema.cardTypes.properties,
    })
    .from(schema.cardTypes)
    .where(eq(schema.cardTypes.worldId, world.id));

  // ─── Parse ────────────────────────────────────────────────────────────
  if ((request.headers.get("content-type") ?? "").includes("multipart/form-data")) {
    if (Number(request.headers.get("content-length") ?? 0) > MAX_UPLOAD) return fail("Uploads are limited to 60 MB per import.", 413);
    const form = await request.formData();
    // Restore a Throughline backup (throughline.json or the export .zip) as a copy, translations included.
    if (form.get("intent") === "restore") {
      const t = await getT(request, user);
      const file = form.get("file");
      if (!(file instanceof File) || !file.size) return fail(t("worldPanel.restore.chooseFile"));
      try {
        const result = await restoreBackup(world.id, user.id, await readBackupFile(file));
        return json({ ...result, warnings: result.warnings.map((w) => t.dyn(w)) });
      } catch (err) {
        const msg = err instanceof Error && err.message.startsWith("worldPanel.") ? t.dyn(err.message) : t("worldPanel.restore.invalid");
        return fail(msg);
      }
    }
    const files = form.getAll("file").filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return fail("Choose at least one file");
    const src = String(form.get("source") ?? "auto") as ImportSource;
    const result = await parseUploads(files, SOURCES.has(src) ? src : "auto", types);
    if (!result.items.length) return fail(result.warnings[0] ?? "Nothing importable was found in those files.");
    return json(result);
  }

  // ─── Commit ───────────────────────────────────────────────────────────
  const body = (await request.json().catch(() => ({}))) as { intent?: string; items?: CommitItem[] };
  if (body.intent !== "commit" || !Array.isArray(body.items)) return fail("Unknown intent");
  const items = body.items.slice(0, 1000).filter((i) => i && typeof i.title === "string");
  if (!items.length) return fail("Nothing selected");

  const typeById = new Map(types.map((t) => [t.id, t]));
  const defsFor = (typeId: string | null): PropertyDef[] => {
    const chain = [];
    let t = typeId ? typeById.get(typeId) : undefined;
    while (t) {
      chain.unshift(t);
      t = t.parentId ? typeById.get(t.parentId) : undefined;
    }
    return chain.flatMap((x) => x.properties ?? []);
  };

  // Pass 1: create documents so every title has an id before links are resolved.
  const created: Array<{ id: string; item: CommitItem }> = [];
  let error: string | undefined;
  for (const item of items) {
    const kind = item.kind === "note" ? "note" : "card";
    const typeId = kind === "card" && item.typeId && typeById.has(item.typeId) ? item.typeId : null;
    try {
      const id = await createDocument({
        worldId: world.id,
        userId: user.id,
        plan: user.plan,
        kind,
        title: item.title.slice(0, 200) || "Untitled",
        typeId,
        aliases: kind === "card" ? (item.aliases ?? []).map(String).slice(0, 20) : [],
        content: { type: "doc", content: [{ type: "paragraph" }] },
        properties: [],
      });
      created.push({ id, item: { ...item, kind, typeId } });
    } catch (err) {
      if (err instanceof LimitError) {
        error = err.message;
        break;
      }
      throw err;
    }
  }

  // Name index: imported titles/aliases win over existing cards with the same name.
  const names = new Map<string, string>();
  invalidateNameIndex(world.id);
  for (const e of await nameIndex(world.id)) for (const n of [e.title, ...e.aliases]) if (n) names.set(n.trim().toLowerCase(), e.id);
  for (const { id, item } of created) {
    if (item.kind !== "card") continue;
    for (const n of [item.title, ...(item.aliases ?? [])]) names.set(n.trim().toLowerCase(), id);
  }
  const resolve = (name: string) => names.get(stripLink(name).toLowerCase()) ?? null;

  // Pass 2: content, properties, links.
  for (const { id, item } of created) {
    let content: Record<string, unknown>;
    let contentText: string;
    let properties: PropertyEntry[] = [];
    // Cards and notes are both one document (a card's ## headings become its sections).
    content = markdownToTiptap(item.markdown ?? "", resolve);
    contentText = tiptapToText(content);
    if (item.kind !== "note") {

      const values = new Map((item.properties ?? []).map((p) => [p.name.trim().toLowerCase(), p.value]));
      const used = new Set<string>();
      properties = defsFor(item.typeId).map((d) => {
        const key = d.name.trim().toLowerCase();
        const raw = values.get(key);
        if (raw !== undefined) used.add(key);
        const list = raw === undefined ? [] : Array.isArray(raw) ? raw : String(raw).split(/,\s*/);
        const first = list[0] ?? null;
        let value: PropertyEntry["value"] = d.kind === "cards" || d.kind === "tags" ? [] : null;
        if (raw !== undefined) {
          if (d.kind === "number") value = Number.isFinite(Number(first)) ? Number(first) : null;
          else if (d.kind === "boolean") value = /^(true|yes|1|y)$/i.test(String(first));
          else if (d.kind === "tags") value = list.map((v) => stripLink(String(v))).filter(Boolean);
          else if (d.kind === "card") value = first ? resolve(String(first)) : null;
          else if (d.kind === "cards") value = list.map((v) => resolve(String(v))).filter((x): x is string => !!x);
          else value = Array.isArray(raw) ? raw.map((v) => stripLink(String(v))).join(", ") : stripLink(String(raw));
        }
        return { ...d, value, fromType: true };
      });
      for (const p of item.properties ?? []) {
        const key = p.name.trim().toLowerCase();
        if (!key || used.has(key)) continue;
        const list = Array.isArray(p.value) ? p.value.map(String) : [String(p.value)];
        const links = list.every((v) => /^\[\[.+\]\]$/.test(v.trim())) ? list.map(resolve) : [];
        if (links.length && links.every(Boolean)) {
          properties.push({
            id: newId(),
            name: p.name,
            kind: links.length > 1 ? "cards" : "card",
            value: links.length > 1 ? (links as string[]) : links[0],
            fromType: false,
          });
        } else if (Array.isArray(p.value)) {
          properties.push({ id: newId(), name: p.name, kind: "tags", value: list.map(stripLink), fromType: false });
        } else {
          properties.push({ id: newId(), name: p.name, kind: "text", value: stripLink(String(p.value)), fromType: false });
        }
      }
    }
    // Brand-new documents have no Yjs state yet, so writing the columns directly is safe:
    // the collab server seeds Yjs from `content` on first open.
    await db
      .update(schema.documents)
      .set({ content, contentText, properties, ...(item.coverUrl ? { coverUrl: item.coverUrl } : {}) })
      .where(eq(schema.documents.id, id));
    await recomputeLinks({ id, worldId: world.id, kind: item.kind, content, contentText, properties });
  }
  invalidateNameIndex(world.id);

  return json({ created: created.length, ids: created.map((c) => c.id), skipped: items.length - created.length, error });
}
