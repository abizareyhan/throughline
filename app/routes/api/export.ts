// GET /api/worlds/:worldId/export
//   ?stats=1   → { documents, archived, media, mediaBytes }
//   ?doc=<id>  → a single document as Markdown
//   (default)  → zip: Obsidian-compatible Markdown vault + throughline.json backup
//   ?media=1   → … plus the original uploaded files
import path from "node:path";
import { asc, eq, getTableColumns, inArray } from "drizzle-orm";
import JSZip from "jszip";
import { cardBodyFromContent, cardTranslationBody } from "~/collab/cardDoc";
import { tiptapToMarkdown, toFrontmatter } from "~/features/world-settings/markdown";
import { localizeProps, localizeStructured } from "~/i18n/content";
import { fail, json, worldApi } from "~/lib/api.server";
import { db, schema } from "~/lib/db.server";
import { storage } from "~/lib/storage.server";
import type { PropertyEntry } from "~/lib/types";
import type { Route } from "./+types/export";

const KIND_FOLDER: Record<string, string> = {
  map: "Maps",
  canvas: "Canvases",
  tree: "Relation trees",
  timeline: "Timelines",
  graph: "Graphs",
  dialogue: "Dialogues",
  chat: "Chats",
  soundscape: "Soundscapes",
  tradeRoutes: "Trade routes",
  tool: "Tools",
  note: "Notes",
};

const safeName = (s: string) =>
  s
    .replace(/[\\/:*?"<>|#^[\]]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120) || "Untitled";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { yState: _yState, ...docColumns } = getTableColumns(schema.documents);
  const { world } = await worldApi(request, params.worldId, "editor");
  const url = new URL(request.url);

  const docs = await db
    .select(docColumns)
    .from(schema.documents)
    .where(eq(schema.documents.worldId, world.id))
    .orderBy(asc(schema.documents.sort));
  const mediaRows = await db.select().from(schema.media).where(eq(schema.media.worldId, world.id));

  if (url.searchParams.get("stats")) {
    return json({
      documents: docs.filter((d) => !d.archivedAt && d.kind !== "draft").length,
      archived: docs.filter((d) => d.archivedAt).length,
      media: mediaRows.length,
      mediaBytes: mediaRows.reduce((n, m) => n + m.size, 0),
    });
  }

  const [types, folders, relationshipTypes, links, stories, epochs, contexts] = await Promise.all([
    db.select().from(schema.cardTypes).where(eq(schema.cardTypes.worldId, world.id)).orderBy(asc(schema.cardTypes.sort)),
    db.select().from(schema.folders).where(eq(schema.folders.worldId, world.id)),
    db.select().from(schema.relationshipTypes).where(eq(schema.relationshipTypes.worldId, world.id)),
    db.select().from(schema.links).where(eq(schema.links.worldId, world.id)),
    db.select().from(schema.stories).where(eq(schema.stories.worldId, world.id)),
    db.select().from(schema.epochs).where(eq(schema.epochs.worldId, world.id)).orderBy(asc(schema.epochs.sort)),
    db.select().from(schema.contexts).where(eq(schema.contexts.worldId, world.id)).orderBy(asc(schema.contexts.sort)),
  ]);
  const contextName = new Map(contexts.map((c) => [c.id, c.name]));
  const chapters = stories.length
    ? await db
        .select()
        .from(schema.chapters)
        .where(inArray(schema.chapters.storyId, stories.map((s) => s.id)))
        .orderBy(asc(schema.chapters.sort))
    : [];

  const withMedia = url.searchParams.get("media") === "1";
  const typeById = new Map(types.map((t) => [t.id, t]));
  const folderById = new Map(folders.map((f) => [f.id, f]));
  const docById = new Map(docs.map((d) => [d.id, d]));
  const mediaById = new Map(mediaRows.map((m) => [m.id, m]));
  const live = docs.filter((d) => !d.archivedAt && d.kind !== "draft");
  type DocRow = (typeof docs)[number];

  // ─── Paths & unique link names (Obsidian resolves [[links]] by file name) ─
  const folderPath = (id: string | null): string[] => {
    const out: string[] = [];
    let f = id ? folderById.get(id) : undefined;
    for (let guard = 0; f && guard < 20; guard++) {
      out.unshift(safeName(f.name));
      f = f.parentId ? folderById.get(f.parentId) : undefined;
    }
    return out;
  };
  const typeFolder = (typeId: string | null): string[] => {
    const t = typeId ? typeById.get(typeId) : undefined;
    if (!t) return ["Cards"];
    const root = t.parentId ? typeById.get(t.parentId) : undefined;
    return root ? [safeName(root.pluralName || root.name), safeName(t.name)] : [safeName(t.pluralName || t.name)];
  };
  const dirOf = (d: DocRow) =>
    d.folderId ? folderPath(d.folderId) : d.kind === "card" ? typeFolder(d.typeId) : [KIND_FOLDER[d.kind] ?? "Other"];

  const used = new Set<string>();
  const nameOf = new Map<string, string>();
  for (const d of live) {
    let n = safeName(d.title);
    for (let i = 2; used.has(n.toLowerCase()); i++) n = `${safeName(d.title)} (${i})`;
    used.add(n.toLowerCase());
    nameOf.set(d.id, n);
  }

  const mediaFile = (m: (typeof mediaRows)[number]) => `_media/${m.id}-${safeName(m.filename).replace(/ /g, "_")}`;
  const linkFor = (id: string, label: string) => {
    const target = nameOf.get(id) ?? docById.get(id)?.title ?? label;
    return !label || label === target ? `[[${target}]]` : `[[${target}|${label}]]`;
  };
  const rewriteMedia = (depth: number) => (src: string) => {
    const m = /^\/media\/([a-z0-9]+)/.exec(src);
    const row = m && withMedia ? mediaById.get(m[1]) : undefined;
    return row ? `${"../".repeat(depth)}${mediaFile(row)}` : src;
  };

  const propValue = (p: PropertyEntry): unknown => {
    if (p.value === null || p.value === "" || (Array.isArray(p.value) && !p.value.length)) return null;
    if (p.kind === "card") return linkFor(String(p.value), "");
    if (p.kind === "cards") return (p.value as string[]).map((v) => linkFor(v, ""));
    return p.value;
  };

  function docMarkdown(d: DocRow, depth: number, mediaUrl: (src: string) => string = rewriteMedia(depth), lang?: string) {
    const mdOpts = { linkFor, mediaUrl };
    const t = d.typeId ? typeById.get(d.typeId) : undefined;
    const fm: Record<string, unknown> = {
      title: d.title,
      ...(d.kind === "card" ? { type: t?.name } : { kind: d.kind }),
      aliases: d.aliases,
      cover: d.coverUrl ? mediaUrl(d.coverUrl) : null,
      ...(lang ? { lang } : {}),
    };
    for (const p of d.properties ?? []) {
      const key = p.name.trim();
      if (key && !Object.keys(fm).some((k) => k.toLowerCase() === key.toLowerCase())) fm[key] = propValue(p);
      // a context's baseline as its own key, "Friendly (Private)" (per-period values stay in throughline.json)
      for (const c of p.contexts ?? []) {
        const name = contextName.get(c.contextId);
        const ckey = name && key ? `${key} (${name})` : "";
        if (ckey && c.value !== undefined && !Object.keys(fm).some((k) => k.toLowerCase() === ckey.toLowerCase())) fm[ckey] = propValue({ ...p, value: c.value });
      }
    }
    if (d.hidden) fm.hidden = true;
    fm["throughline-id"] = d.id;

    let body = "";
    const content = d.content as Record<string, unknown>;
    if (d.kind === "card") {
      body = tiptapToMarkdown(cardBodyFromContent(content), mdOpts);
    } else if (d.kind === "note" || d.kind === "draft") {
      body = tiptapToMarkdown(content, mdOpts);
    } else {
      const targets = [
        ...new Set(links.filter((l) => l.originId === d.id).map((l) => (l.sourceId === d.id ? l.targetId : l.sourceId))),
      ].filter((id) => nameOf.has(id));
      body = [
        `*${d.kind} document — its full data is in \`throughline.json\`.*`,
        targets.length ? `## Linked\n\n${targets.map((id) => `- ${linkFor(id, "")}`).join("\n")}` : "",
      ]
        .filter(Boolean)
        .join("\n\n");
    }
    return `${toFrontmatter(fm)}${body}\n`;
  }

  // ─── Single document ────────────────────────────────────────────────
  const single = url.searchParams.get("doc");
  if (single) {
    const d = docById.get(single);
    if (!d) return fail("Not found", 404);
    return new Response(docMarkdown(d, 0), {
      headers: {
        "content-type": "text/markdown; charset=utf-8",
        "content-disposition": `attachment; filename*=UTF-8''${encodeURIComponent(`${safeName(d.title)}.md`)}`,
        "cache-control": "no-store",
      },
    });
  }

  // ─── Zip ────────────────────────────────────────────────────────────
  const zip = new JSZip();
  const root = safeName(world.name);
  const vault = `${root}/vault`;
  for (const d of live) {
    const dir = dirOf(d);
    zip.file(`${vault}/${[...dir, `${nameOf.get(d.id)}.md`].join("/")}`, docMarkdown(d, dir.length));
  }
  // Translations: a Markdown copy per content language next to the vault (translated parts; anything not
  // translated falls back to the default language). The full per-language data is in throughline.json (`i18n`).
  for (const d of live) {
    for (const [lang, tr] of Object.entries(d.i18n ?? {})) {
      if (!tr || (!tr.title && !tr.blocks && !tr.body && !tr.props)) continue;
      const content = d.content as Record<string, unknown>;
      const localized: DocRow = {
        ...d,
        title: tr.title?.trim() || d.title,
        aliases: tr.aliases?.length ? tr.aliases : d.aliases,
        properties: localizeProps(d.properties ?? [], tr.props),
        content:
          d.kind === "card"
            ? (cardTranslationBody(content, tr, lang) ?? cardBodyFromContent(content))
            : (d.kind === "note" || d.kind === "draft") && tr.body
              ? tr.body
              : localizeStructured(content, lang),
      };
      const dir = dirOf(d);
      const up = "../".repeat(dir.length + 2); // translations/<lang>/<dir…>/file.md → zip root
      const mediaUrl = (src: string) => {
        const m = /^\/media\/([a-z0-9]+)/.exec(src);
        const row = m && withMedia ? mediaById.get(m[1]) : undefined;
        return row ? `${up}vault/${mediaFile(row)}` : src;
      };
      zip.file(`${root}/translations/${lang}/${[...dir, `${nameOf.get(d.id)}.md`].join("/")}`, docMarkdown(localized, dir.length, mediaUrl, lang));
    }
  }

  // Manuscript: one file per chapter (its current draft).
  for (const s of stories) {
    chapters
      .filter((c) => c.storyId === s.id)
      .forEach((c, i) => {
        const draft = c.currentDraftId ? docById.get(c.currentDraftId) : undefined;
        const md = draft ? tiptapToMarkdown(draft.content as Record<string, unknown>, { linkFor, mediaUrl: rewriteMedia(2) }) : "";
        zip.file(`${vault}/Manuscript/${safeName(s.title)}/${String(i + 1).padStart(2, "0")} ${safeName(c.title)}.md`, `# ${c.title}\n\n${md}\n`);
      });
  }

  const { wikiPasswordHash: _pw, ...worldData } = world;
  const backup = {
    format: "throughline-backup",
    version: 1,
    exportedAt: new Date().toISOString(),
    world: worldData,
    types,
    relationshipTypes,
    epochs,
    contexts,
    folders,
    documents: docs,
    links,
    stories,
    chapters,
    media: mediaRows.map((m) => ({ ...m, url: `/media/${m.id}`, file: withMedia ? `vault/${mediaFile(m)}` : null })),
  };
  zip.file(`${root}/throughline.json`, JSON.stringify(backup, null, 2));

  let mediaCount = 0;
  if (withMedia) {
    for (const m of mediaRows) {
      const bytes = await storage.get(m.path).catch(() => null);
      if (!bytes) continue;
      zip.file(`${vault}/${mediaFile(m)}`, bytes, { binary: true, compression: "STORE" });
      mediaCount++;
    }
  }

  zip.file(
    `${root}/README.md`,
    [
      `# ${world.name} — Throughline export`,
      "",
      `Exported ${new Date().toUTCString()}.`,
      "",
      "- `vault/` — one Markdown file per document. Open it as an Obsidian vault: cards carry YAML",
      "  frontmatter (type, aliases, properties) and mentions are `[[wikilinks]]`.",
      "- `throughline.json` — the complete backup (world settings, types, folders, every document with",
      "  its full content, links, stories). Maps, canvases, timelines and trees live here in full.",
      withMedia
        ? `- \`vault/_media/\` — ${mediaCount} original uploaded file(s).`
        : "- Media files are not included in this export (choose “Complete with media”).",
      "",
    ].join("\n"),
  );

  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `${world.slug}-${stamp}${withMedia ? "-complete" : ""}.zip`;
  const bytes = await zip.generateAsync({ type: "uint8array", compression: "DEFLATE", compressionOptions: { level: 6 } });
  return new Response(bytes as unknown as BodyInit, {
    headers: {
      "content-type": "application/zip",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
    },
  });
}
