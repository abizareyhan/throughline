// Import parsing (server only): files → proposed documents with a guessed type.
// Sources: Obsidian vaults, Notion markdown exports, Google Docs / Word (.docx via mammoth),
// World Anvil JSON (best effort), manuscripts (chapters → notes).
import JSZip from "jszip";
import mammoth from "mammoth";
import { markdownPlain, splitFrontmatter } from "./markdown";

export type ImportSource = "obsidian" | "notion" | "gdocs" | "worldanvil" | "word" | "manuscript" | "auto";

export interface TypeRow {
  id: string;
  name: string;
  pluralName: string | null;
  parentId: string | null;
}

export interface ParsedItem {
  key: string;
  path: string;
  title: string;
  kind: "card" | "note";
  typeId: string | null;
  guessedFrom: "frontmatter" | "folder" | "template" | "keyword" | null;
  include: boolean;
  markdown: string;
  aliases: string[];
  properties: Array<{ name: string; value: string | string[] }>;
  coverUrl: string | null;
  words: number;
  excerpt: string;
}

interface Raw {
  path: string;
  markdown: string;
  title?: string;
  template?: string;
  frontmatter?: Record<string, unknown>;
}

const MAX_ITEMS = 1000;
const SKIP = /(^|\/)(__MACOSX|\.obsidian|\.trash|\.git|node_modules)(\/|$)|(^|\/)\.[^/]+$/;
const NOTION_ID = /\s+[0-9a-f]{32}$/i;

const baseName = (p: string) => p.split("/").pop() ?? p;
const stripExt = (p: string) => p.replace(/\.[^./]+$/, "");
const cleanSegment = (s: string) => stripExt(s).replace(NOTION_ID, "").trim();

// ─── Converters ─────────────────────────────────────────────────────────────

type MammothMd = { convertToMarkdown(input: { buffer: Buffer }): Promise<{ value: string; messages: unknown[] }> };

async function docxToMarkdown(buf: Buffer) {
  const { value } = await (mammoth as unknown as MammothMd).convertToMarkdown({ buffer: buf });
  return value
    .replace(/!\[[^\]]*\]\(data:[^)]+\)/g, "") // embedded images are dropped
    .replace(/__(.+?)__/g, "**$1**")
    .replace(/<a id="[^"]*"><\/a>/g, "");
}

function htmlToMarkdown(html: string) {
  const body = /<body[^>]*>([\s\S]*)<\/body>/i.exec(html)?.[1] ?? html;
  return body
    .replace(/<(script|style|head)[\s\S]*?<\/\1>/gi, "")
    .replace(/<h([1-6])[^>]*>([\s\S]*?)<\/h\1>/gi, (_m, n: string, t: string) => `\n\n${"#".repeat(Number(n))} ${t}\n\n`)
    .replace(/<li[^>]*>([\s\S]*?)<\/li>/gi, "\n- $1")
    .replace(/<(strong|b)>([\s\S]*?)<\/\1>/gi, "**$2**")
    .replace(/<(em|i)>([\s\S]*?)<\/\1>/gi, "*$2*")
    .replace(/<a [^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, "[$2]($1)")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|blockquote|ul|ol|table|tr)>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** World Anvil BBCode → Markdown (best effort). */
export function bbcodeToMarkdown(src: string) {
  return src
    .replace(/\r\n/g, "\n")
    .replace(/@\[([^\]]+)\]\([^)]*\)/g, "[[$1]]")
    .replace(/\[h([1-4])\]([\s\S]*?)\[\/h\1\]/gi, (_m, n: string, t: string) => `\n\n${"#".repeat(Number(n))} ${t.trim()}\n\n`)
    .replace(/\[b\]([\s\S]*?)\[\/b\]/gi, "**$1**")
    .replace(/\[i\]([\s\S]*?)\[\/i\]/gi, "*$1*")
    .replace(/\[s\]([\s\S]*?)\[\/s\]/gi, "~~$1~~")
    .replace(/\[u\]([\s\S]*?)\[\/u\]/gi, "$1")
    .replace(/\[url[:=]([^\]]+)\]([\s\S]*?)\[\/url\]/gi, "[$2]($1)")
    .replace(/\[quote\]([\s\S]*?)\[\/quote\]/gi, (_m, t: string) => `\n\n${t.trim().split("\n").map((l) => `> ${l}`).join("\n")}\n\n`)
    .replace(/\[li\]([\s\S]*?)\[\/li\]/gi, "\n- $1")
    .replace(/\[\/?(ul|ol|list)\]/gi, "\n")
    .replace(/\[br\]/gi, "\n")
    .replace(/\[hr\]/gi, "\n\n---\n\n")
    .replace(/\[p\]([\s\S]*?)\[\/p\]/gi, "\n\n$1\n\n")
    .replace(/\[img:[^\]]*\]/gi, "")
    .replace(/\[\/?[a-z][a-z0-9]*(?:[:=][^\]]*)?\]/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function fromWorldAnvil(json: unknown, path: string): Raw[] {
  const list: any[] = Array.isArray(json)
    ? json
    : Array.isArray((json as any)?.articles)
      ? (json as any).articles
      : [json];
  const out: Raw[] = [];
  for (const a of list) {
    if (!a || typeof a !== "object" || typeof a.title !== "string") continue;
    const parts = ["content", "body", "text", "sidebarcontent", "sidepanelcontenttop", "sidepanelcontent", "fullfooter", "footnotes"]
      .map((k) => (typeof a[k] === "string" ? a[k] : ""))
      .filter(Boolean);
    if (!parts.length && typeof a.excerpt === "string") parts.push(a.excerpt);
    const template = [a.templateType, a.template, a.entityClass, a.type].find((x) => typeof x === "string") as string | undefined;
    const tags = typeof a.tags === "string" ? a.tags.split(",").map((t: string) => t.trim()).filter(Boolean) : Array.isArray(a.tags) ? a.tags : undefined;
    out.push({
      path,
      title: a.title,
      template,
      markdown: parts.map(bbcodeToMarkdown).join("\n\n"),
      frontmatter: { ...(tags ? { tags } : {}), ...(typeof a.subheading === "string" && a.subheading ? { Subtitle: a.subheading } : {}) },
    });
  }
  return out;
}

async function extract(name: string, buf: Buffer, warnings: string[]): Promise<Raw[]> {
  if (SKIP.test(name)) return [];
  const ext = name.split(".").pop()?.toLowerCase() ?? "";
  try {
    if (ext === "zip") {
      const zip = await JSZip.loadAsync(buf);
      const out: Raw[] = [];
      for (const entry of Object.values(zip.files)) {
        if (entry.dir || SKIP.test(entry.name)) continue;
        const e = entry.name.split(".").pop()?.toLowerCase() ?? "";
        if (!["md", "markdown", "txt", "docx", "json", "html", "htm"].includes(e)) continue;
        out.push(...(await extract(entry.name, await entry.async("nodebuffer"), warnings)));
        if (out.length > MAX_ITEMS) break;
      }
      return out;
    }
    if (["md", "markdown", "txt"].includes(ext)) return [{ path: name, markdown: buf.toString("utf8") }];
    if (ext === "docx") return [{ path: name, markdown: await docxToMarkdown(buf) }];
    if (ext === "html" || ext === "htm") return [{ path: name, markdown: htmlToMarkdown(buf.toString("utf8")) }];
    if (ext === "json") return fromWorldAnvil(JSON.parse(buf.toString("utf8")), name);
  } catch (err) {
    warnings.push(`Couldn't read ${baseName(name)}: ${(err as Error).message}`);
    return [];
  }
  warnings.push(`Skipped ${baseName(name)} (unsupported file type)`);
  return [];
}

// ─── Type guessing ──────────────────────────────────────────────────────────

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^\p{L}\p{N}& ]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
const singular = (s: string) => s.replace(/ies$/, "y").replace(/(ses|xes|ches|shes)$/, (m) => m.slice(0, -2)).replace(/(?<!s)s$/, "");

/** World Anvil template → Throughline type name candidates. */
const TEMPLATE_MAP: Record<string, string[]> = {
  person: ["Character"],
  character: ["Character"],
  location: ["Location"],
  settlement: ["City", "Town", "Location"],
  landmark: ["Landmark", "Location"],
  building: ["Landmark", "Location"],
  geography: ["Location"],
  country: ["Country", "Kingdom", "Location"],
  organization: ["Faction"],
  organisation: ["Faction"],
  ethnicity: ["Culture", "Lore"],
  species: ["Species", "Ecology"],
  item: ["Item"],
  vehicle: ["Vehicle", "Item"],
  material: ["Item"],
  document: ["Document", "Lore"],
  myth: ["Lore"],
  religion: ["Lore"],
  tradition: ["Culture", "Lore"],
  language: ["Lore"],
  spell: ["Lore"],
  technology: ["Technology", "Lore"],
  law: ["Law", "Lore"],
  profession: ["Lore"],
  rank: ["Lore"],
  condition: ["Lore"],
  "military conflict": ["Event"],
  conflict: ["Event"],
  event: ["Event"],
  plot: ["Event"],
  report: ["Event"],
  "natural law": ["Lore"],
  formation: ["Faction"],
};

const KEYWORDS: Array<{ names: string[]; title?: RegExp; body?: RegExp }> = [
  {
    names: ["Faction", "Organization", "Organisation"],
    title: /\b(order|guild|house|clan|church|company|council|brotherhood|sisterhood|collective|faction|legion|cult|army|alliance|society|syndicate|league)\b/i,
    body: /\bis an? (guild|faction|organi[sz]ation|order|cult|company|secret society|alliance|clan|house)\b/i,
  },
  {
    names: ["Location", "Place", "Places"],
    title: /(port|ford|haven|hold|burg|shire|vale|keep|reach|spire|city|town|village|kingdom|empire|mountains?|forest|river|sea|isle|island|lake|valley|desert|castle|citadel)$/i,
    body: /\bis an? ([\w-]+ )?(city|town|village|region|kingdom|river|mountain|forest|island|continent|country|planet|capital|port|fortress|realm|province)\b/i,
  },
  {
    names: ["Item", "Artifact", "Artefact"],
    title: /\b(sword|blade|crown|ring|amulet|staff|tome|relic|artifact|artefact|weapon|potion|shield|dagger|orb)\b/i,
    body: /\bis an? ([\w-]+ )?(sword|blade|artifact|artefact|weapon|relic|device|tool|potion)\b/i,
  },
  {
    names: ["Event"],
    title: /\b(war|battle|siege|accord|treaty|festival|plague|fall|rising|coronation|revolution|rebellion|massacre)\b/i,
    body: /\b(took place|was fought|broke out)\b/i,
  },
  {
    names: ["Ecology", "Species", "Creature"],
    body: /\bis an? ([\w-]+ )?(species|creature|beast|plant|flower|tree|animal|fungus|monster)\b/i,
  },
  {
    names: ["Lore"],
    title: /\b(history|religion|myth|legend|magic|language|calendar|culture|law|prophecy|tradition)\b/i,
  },
  {
    names: ["Character", "Person", "People"],
    title: /^(sir|lady|lord|king|queen|prince|princess|captain|dr\.?|master|mistress|saint)\b/i,
    body: /\b(he|she|they) (was|is|were) (born|raised)\b|\b(his|her|their) (father|mother|sister|brother|daughter|son)\b|\bwas born\b/i,
  },
];

export function makeTypeGuesser(types: TypeRow[]) {
  const index = new Map<string, TypeRow>();
  const add = (key: string, t: TypeRow, overwrite = false) => {
    const k = norm(key);
    if (k && (overwrite || !index.has(k))) index.set(k, t);
  };
  // Roots first, then subtypes (subtype names win ties — they are more specific).
  const ordered = [...types.filter((t) => !t.parentId), ...types.filter((t) => t.parentId)];
  for (const t of ordered) {
    add(t.name, t, !!t.parentId);
    add(singular(norm(t.name)), t, !!t.parentId);
    if (t.pluralName) add(t.pluralName, t);
    add(`${t.name}s`, t);
  }
  const lookup = (s: unknown): TypeRow | null => {
    if (typeof s !== "string" || !s.trim()) return null;
    const v = s.replace(/^\[\[|\]\]$/g, "");
    const segs = [v, ...v.split("/").reverse()];
    for (const seg of segs) {
      const n = norm(seg);
      const hit = index.get(n) ?? index.get(singular(n));
      if (hit) return hit;
    }
    return null;
  };
  const byNames = (names: string[]) => {
    for (const n of names) {
      const hit = lookup(n);
      if (hit) return hit;
    }
    return null;
  };

  return function guess(raw: { title: string; markdown: string; folders: string[]; frontmatter: Record<string, unknown>; template?: string }) {
    const fm = raw.frontmatter;
    for (const key of ["type", "Type", "category", "Category", "kind", "class"]) {
      const v = fm[key];
      const hit = Array.isArray(v) ? v.map(lookup).find(Boolean) : lookup(v);
      if (hit) return { typeId: hit.id, from: "frontmatter" as const };
    }
    const tags = Array.isArray(fm.tags) ? fm.tags : typeof fm.tags === "string" ? fm.tags.split(/[,\s]+/) : [];
    for (const tag of tags) {
      const hit = lookup(String(tag).replace(/^#/, ""));
      if (hit) return { typeId: hit.id, from: "frontmatter" as const };
    }
    for (const seg of [...raw.folders].reverse()) {
      const hit = lookup(seg);
      if (hit) return { typeId: hit.id, from: "folder" as const };
    }
    if (raw.template) {
      const hit = byNames(TEMPLATE_MAP[raw.template.toLowerCase()] ?? [raw.template]);
      if (hit) return { typeId: hit.id, from: "template" as const };
    }
    const head = raw.markdown.slice(0, 800);
    for (const k of KEYWORDS) {
      if ((k.title && k.title.test(raw.title)) || (k.body && k.body.test(head))) {
        const hit = byNames(k.names);
        if (hit) return { typeId: hit.id, from: "keyword" as const };
      }
    }
    return { typeId: null, from: null };
  };
}

// ─── Main entry ─────────────────────────────────────────────────────────────

const RESERVED_FM = new Set([
  "title", "type", "category", "kind", "class", "aliases", "alias", "tags", "cssclass", "cssclasses", "publish", "permalink",
  "cover", "image", "banner", "created", "updated", "modified", "date created", "date modified", "throughline-id", "hidden",
]);

function notionProperties(body: string): { props: Record<string, string>; body: string } {
  const lines = body.split("\n");
  const props: Record<string, string> = {};
  let i = 0;
  while (i < lines.length && !lines[i].trim()) i++;
  const start = i;
  while (i < lines.length) {
    const m = /^([A-Z][\w &'-]{0,40}):\s+(.+)$/.exec(lines[i]);
    if (!m) break;
    props[m[1]] = m[2].trim();
    i++;
  }
  if (!Object.keys(props).length || (i < lines.length && lines[i].trim())) return { props: {}, body };
  return { props, body: [...lines.slice(0, start), ...lines.slice(i)].join("\n") };
}

export async function parseUploads(files: File[], source: ImportSource, types: TypeRow[]) {
  const warnings: string[] = [];
  const raws: Raw[] = [];
  for (const f of files) raws.push(...(await extract(f.name, Buffer.from(await f.arrayBuffer()), warnings)));
  if (raws.length > MAX_ITEMS) {
    warnings.push(`Only the first ${MAX_ITEMS} documents were read.`);
    raws.length = MAX_ITEMS;
  }
  const guess = makeTypeGuesser(types);
  const items: ParsedItem[] = [];

  for (const raw of raws) {
    const { data, body: afterFm } = splitFrontmatter(raw.markdown.replace(/\r\n/g, "\n"));
    const frontmatter = { ...(raw.frontmatter ?? {}), ...data };
    const segs = raw.path.split("/").filter(Boolean);
    const folders = segs.slice(0, -1).map(cleanSegment).filter(Boolean);
    let body = afterFm;
    let title = typeof frontmatter.title === "string" && frontmatter.title.trim() ? frontmatter.title.trim() : raw.title ?? "";
    const h1 = /^\s*#\s+(.+?)\s*#*\s*(?:\n|$)/.exec(body);
    if (h1 && (!title || norm(h1[1]) === norm(title))) {
      title = title || h1[1].trim();
      body = body.slice(h1[0].length);
    }
    if (!title) title = cleanSegment(baseName(raw.path)) || "Untitled";

    const extraProps: Record<string, string> = {};
    if (source === "notion" || NOTION_ID.test(stripExt(baseName(raw.path)))) {
      const np = notionProperties(body);
      Object.assign(extraProps, np.props);
      body = np.body;
    }

    // Manuscripts: split into chapters on H1 when a file holds several.
    const chapters: Array<{ title: string; body: string }> = [];
    if (source === "manuscript") {
      const parts = body.split(/^#\s+(.+)$/m);
      if (parts.length >= 5) {
        if (parts[0].trim()) chapters.push({ title: `${title} — Prologue`, body: parts[0] });
        for (let i = 1; i < parts.length; i += 2) chapters.push({ title: parts[i].trim(), body: parts[i + 1] ?? "" });
      }
    }
    if (!chapters.length) chapters.push({ title, body });

    for (const ch of chapters) {
      const aliasesRaw = frontmatter.aliases ?? frontmatter.alias;
      const aliases = (Array.isArray(aliasesRaw) ? aliasesRaw : typeof aliasesRaw === "string" ? aliasesRaw.split(",") : [])
        .map((a) => String(a).trim())
        .filter(Boolean)
        .slice(0, 20);
      const properties: ParsedItem["properties"] = [];
      for (const [k, v] of Object.entries(frontmatter)) {
        if (RESERVED_FM.has(k.toLowerCase()) || v === null || typeof v === "object" && !Array.isArray(v)) continue;
        properties.push({ name: k, value: Array.isArray(v) ? v.map(String) : String(v) });
      }
      for (const [k, v] of Object.entries(extraProps)) properties.push({ name: k, value: v });
      const tags = Array.isArray(frontmatter.tags) ? frontmatter.tags.map(String) : typeof frontmatter.tags === "string" ? frontmatter.tags.split(/[,\s]+/).filter(Boolean) : [];
      if (tags.length) properties.push({ name: "Tags", value: tags.map((t) => t.replace(/^#/, "")) });
      const coverRaw = [frontmatter.cover, frontmatter.image, frontmatter.banner].find((v) => typeof v === "string" && /^https?:\/\//.test(v));

      const text = markdownPlain(ch.body);
      const kind: ParsedItem["kind"] = source === "manuscript" ? "note" : "card";
      const g = kind === "card" ? guess({ title: ch.title, markdown: ch.body, folders, frontmatter, template: raw.template }) : { typeId: null, from: null };
      const inTemplates = folders.some((f) => /^(templates?|_templates?)$/i.test(f));
      items.push({
        key: String(items.length),
        path: raw.path,
        title: ch.title.slice(0, 200),
        kind,
        typeId: g.typeId,
        guessedFrom: g.from,
        include: !inTemplates && (text.length > 0 || ch.title.length > 0),
        markdown: ch.body.trim(),
        aliases,
        properties,
        coverUrl: (coverRaw as string | undefined) ?? null,
        words: text ? text.split(" ").length : 0,
        excerpt: text.slice(0, 140),
      });
    }
  }
  return { items, warnings };
}
