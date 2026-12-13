// Restore a `throughline.json` backup (World settings → Export) into a world — a COPY with fresh ids, including
// translations (documents.i18n, element `i18n` maps) and the world's content languages / per-language vocabulary.
// Not restored (yet): Manuscript stories/chapters/drafts, interactive story flows, media files from another server.
import { eq } from "drizzle-orm";
import JSZip from "jszip";
import { db, schema } from "~/lib/db.server";
import { newId } from "~/lib/ids";
import { invalidateNameIndex, recomputeLinks } from "~/lib/links.server";
import type { WorldPreferences } from "~/lib/types";

type Json = Record<string, any>;

export interface RestoreResult {
  documents: number;
  types: number;
  folders: number;
  relationshipTypes: number;
  skipped: number;
  /** i18n keys (worldPanel.restore.*) for the UI. */
  warnings: string[];
}

/** Reads throughline.json from an uploaded .json or the export .zip. Errors are i18n keys. */
export async function readBackupFile(file: File): Promise<Json> {
  const buf = Buffer.from(await file.arrayBuffer());
  try {
    if (file.name.toLowerCase().endsWith(".zip") || buf.subarray(0, 2).toString("latin1") === "PK") {
      const zip = await JSZip.loadAsync(buf);
      const entry = Object.values(zip.files).find((f) => !f.dir && /(^|\/)throughline\.json$/i.test(f.name));
      if (!entry) throw new Error("worldPanel.restore.noJson");
      return JSON.parse(await entry.async("string"));
    }
    return JSON.parse(buf.toString("utf8"));
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("worldPanel.")) throw err;
    throw new Error("worldPanel.restore.invalid");
  }
}

const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const SKIP_KINDS = new Set(["draft", "storyflow"]);

// "loreforge-backup" is the pre-rename header — still accepted so older exports keep restoring.
const BACKUP_FORMATS = new Set(["throughline-backup", "loreforge-backup"]);

export async function restoreBackup(worldId: string, userId: string, backup: Json): Promise<RestoreResult> {
  if (!BACKUP_FORMATS.has(backup?.format as string) || !Array.isArray(backup.documents)) throw new Error("worldPanel.restore.invalid");
  const idMap = new Map<string, string>();
  const warnings: string[] = [];

  // ── Types: reuse this world's type with the same name (and parent name), else create it ──
  const existing = await db.select().from(schema.cardTypes).where(eq(schema.cardTypes.worldId, worldId));
  const key = (name: string, parent?: string | null) => `${(parent ?? "").toLowerCase()}/${name.trim().toLowerCase()}`;
  const existingByKey = new Map(existing.map((t) => [key(t.name, existing.find((p) => p.id === t.parentId)?.name), t.id]));
  const types = (Array.isArray(backup.types) ? backup.types : []) as Json[];
  const typeById = new Map(types.map((t) => [String(t.id), t]));
  let typesCreated = 0;
  for (const t of [...types].sort((a, b) => (a.parentId ? 1 : 0) - (b.parentId ? 1 : 0))) {
    const parentName = t.parentId ? typeById.get(String(t.parentId))?.name : null;
    const hit = existingByKey.get(key(String(t.name ?? ""), parentName));
    if (hit) {
      idMap.set(String(t.id), hit);
      continue;
    }
    const id = newId();
    idMap.set(String(t.id), id);
    await db.insert(schema.cardTypes).values({
      id,
      worldId,
      parentId: t.parentId ? (idMap.get(String(t.parentId)) ?? null) : null,
      name: String(t.name ?? "Type"),
      pluralName: t.pluralName ?? null,
      icon: t.icon ?? "file",
      color: t.color ?? "#a78bfa",
      sort: Number(t.sort) || 0,
      properties: Array.isArray(t.properties) ? t.properties : [],
      template: t.template ?? null,
      settings: t.settings ?? { imageOrientation: "portrait", siteVisible: true },
    });
    typesCreated++;
  }

  // ── Relationship types: by name ──
  const rels = await db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, worldId));
  let relsCreated = 0;
  for (const r of (Array.isArray(backup.relationshipTypes) ? backup.relationshipTypes : []) as Json[]) {
    const hit = rels.find((x) => x.name.toLowerCase() === String(r.name ?? "").toLowerCase());
    if (hit) {
      idMap.set(String(r.id), hit.id);
      continue;
    }
    const id = newId();
    idMap.set(String(r.id), id);
    await db.insert(schema.relationshipTypes).values({ id, worldId, name: String(r.name ?? ""), inverseName: r.inverseName ?? null, icon: r.icon ?? "link", color: r.color ?? "#94a3b8", lineStyle: r.lineStyle ?? "solid" });
    relsCreated++;
  }

  // ── Periods: by name, else created (tree relationships / property overrides are remapped with the documents) ──
  const epochRows = await db.select().from(schema.epochs).where(eq(schema.epochs.worldId, worldId));
  const num = (v: unknown) => (v == null || v === "" || !Number.isFinite(Number(v)) ? null : Math.round(Number(v)));
  for (const e of (Array.isArray(backup.epochs) ? backup.epochs : []) as Json[]) {
    const hit = epochRows.find((x) => x.name.toLowerCase() === String(e.name ?? "").toLowerCase());
    if (hit) {
      idMap.set(String(e.id), hit.id);
      continue;
    }
    const id = newId();
    idMap.set(String(e.id), id);
    await db.insert(schema.epochs).values({
      id,
      worldId,
      name: String(e.name ?? "Period"),
      startYear: num(e.startYear),
      startMonth: num(e.startMonth),
      startDay: num(e.startDay),
      endYear: num(e.endYear),
      endMonth: num(e.endMonth),
      endDay: num(e.endDay),
      color: typeof e.color === "string" ? e.color : "#a78bfa",
      sort: num(e.sort) ?? 0,
    });
  }

  // ── Property contexts: by name, else created (card `meta.contexts` / property values are remapped with the documents) ──
  const contextRows = await db.select().from(schema.contexts).where(eq(schema.contexts.worldId, worldId));
  for (const c of (Array.isArray(backup.contexts) ? backup.contexts : []) as Json[]) {
    const hit = contextRows.find((x) => x.name.toLowerCase() === String(c.name ?? "").toLowerCase());
    if (hit) {
      idMap.set(String(c.id), hit.id);
      continue;
    }
    const id = newId();
    idMap.set(String(c.id), id);
    await db.insert(schema.contexts).values({ id, worldId, name: String(c.name ?? "Context"), color: typeof c.color === "string" ? c.color : "#94a3b8", sort: num(c.sort) ?? 0 });
  }

  // ── Folders: always new (ids first, then rows with mapped parents) ──
  const folders = (Array.isArray(backup.folders) ? backup.folders : []) as Json[];
  for (const f of folders) idMap.set(String(f.id), newId());
  for (const f of folders)
    await db.insert(schema.folders).values({ id: idMap.get(String(f.id))!, worldId, parentId: f.parentId ? (idMap.get(String(f.parentId)) ?? null) : null, name: String(f.name ?? "Folder"), sort: Number(f.sort) || 0 });

  // ── Documents: fresh ids; every reference (typeId, folderId, parentId, cardId, mentions, embeds,
  //    property values, translations) is remapped by replacing old ids inside the JSON ──
  const docs = (backup.documents as Json[]).filter((d) => {
    const skip = SKIP_KINDS.has(d.kind) || !!d.meta?.storyId;
    return !skip;
  });
  const skipped = backup.documents.length - docs.length;
  if (skipped) warnings.push("worldPanel.restore.skippedManuscript");
  for (const d of docs) idMap.set(String(d.id), newId());
  const ids = [...idMap.keys()].filter(Boolean).sort((a, b) => b.length - a.length).map(esc);
  const re = ids.length ? new RegExp(`(?<![A-Za-z0-9])(${ids.join("|")})(?![A-Za-z0-9])`, "g") : null;
  const remap = <T,>(v: T): T => (re && v != null ? (JSON.parse(JSON.stringify(v).replace(re, (m) => idMap.get(m) ?? m)) as T) : v);
  const mapId = (v: unknown) => (typeof v === "string" && v ? (idMap.get(v) ?? null) : null);

  const rows = docs.map((d) => {
    const { storyId: _s, ...meta } = (d.meta ?? {}) as Json;
    return {
      id: idMap.get(String(d.id))!,
      worldId,
      kind: d.kind,
      title: String(d.title ?? "Untitled"),
      typeId: mapId(d.typeId),
      folderId: mapId(d.folderId),
      parentId: mapId(d.parentId),
      toolId: d.toolId ?? null,
      sort: Number(d.sort) || 0,
      icon: d.icon ?? null,
      coverUrl: d.coverUrl ?? null,
      coverOrientation: d.coverOrientation ?? null,
      aliases: Array.isArray(d.aliases) ? d.aliases.map(String) : [],
      properties: remap(Array.isArray(d.properties) ? d.properties : []),
      content: remap(d.content ?? {}),
      contentText: String(d.contentText ?? ""),
      meta: remap(meta),
      hidden: !!d.hidden,
      archivedAt: d.archivedAt ? new Date(d.archivedAt) : null,
      createdBy: userId,
      updatedBy: userId,
      i18n: remap(d.i18n ?? {}),
    };
  });
  for (let i = 0; i < rows.length; i += 100) if (rows.slice(i, i + 100).length) await db.insert(schema.documents).values(rows.slice(i, i + 100) as never);
  // No y_state: the collab server seeds each Y.Doc from these columns (incl. `@lang` fields from i18n) on first open.
  for (const r of rows) await recomputeLinks({ id: r.id, worldId, kind: r.kind, content: r.content, contentText: r.contentText, properties: r.properties });
  invalidateNameIndex(worldId);

  // ── Content languages & per-language vocabulary (only fills what this world doesn't have) ──
  const prefs = (backup.world?.preferences ?? {}) as Partial<WorldPreferences>;
  if (prefs.languages || prefs.termsI18n || prefs.temporal) {
    const w = await db.query.worlds.findFirst({ where: eq(schema.worlds.id, worldId), columns: { preferences: true } });
    const cur = w!.preferences;
    const next = { ...cur };
    if (prefs.languages && !cur.languages) next.languages = prefs.languages;
    if (prefs.temporal && !cur.temporal) next.temporal = prefs.temporal;
    if (prefs.termsI18n) next.termsI18n = { ...prefs.termsI18n, ...(cur.termsI18n ?? {}) };
    await db.update(schema.worlds).set({ preferences: next }).where(eq(schema.worlds.id, worldId));
  }

  return { documents: rows.length, types: typesCreated, folders: folders.length, relationshipTypes: relsCreated, skipped, warnings };
}
