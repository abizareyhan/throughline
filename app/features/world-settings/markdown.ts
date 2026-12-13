// Markdown ⇄ TipTap JSON + YAML frontmatter helpers (isomorphic; used by import and export).
// Obsidian flavoured: [[wikilinks]] ⇄ mention nodes, ==highlight==, %%hidden%%, callouts for GM-only blocks.
import { Lexer } from "marked";

type Json = Record<string, any>;

/** Resolve a [[wikilink]] target to a card id (or null → plain text). */
export type Resolve = (name: string) => string | null;

// ─── Frontmatter ────────────────────────────────────────────────────────────

const FM_RE = /^﻿?---[ \t]*\r?\n([\s\S]*?)\r?\n(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/;

function unquote(s: string) {
  const t = s.trim();
  if ((t.startsWith('"') && t.endsWith('"')) || (t.startsWith("'") && t.endsWith("'"))) {
    if (t.startsWith('"')) {
      try {
        return JSON.parse(t) as string;
      } catch {
        /* fall through */
      }
    }
    return t.slice(1, -1).replace(/''/g, "'");
  }
  return t;
}

function scalar(raw: string): unknown {
  const s = raw.trim();
  if (s === "" || s === "~" || s === "null") return null;
  if (/^(true|yes)$/i.test(s)) return true;
  if (/^(false|no)$/i.test(s)) return false;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  return unquote(s);
}

function flowList(raw: string): unknown[] {
  const inner = raw.trim().slice(1, -1);
  const out: string[] = [];
  let cur = "";
  let quote: string | null = null;
  let depth = 0;
  for (const ch of inner) {
    if (quote) {
      cur += ch;
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
      cur += ch;
    } else if (ch === "[") {
      depth++;
      cur += ch;
    } else if (ch === "]") {
      depth--;
      cur += ch;
    } else if (ch === "," && depth === 0) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  if (cur.trim()) out.push(cur);
  return out.map((x) => scalar(x)).filter((x) => x !== null);
}

/** Minimal YAML frontmatter parser: scalars, flow lists, block lists. Nested maps are skipped. */
export function splitFrontmatter(src: string): { data: Record<string, unknown>; body: string } {
  const m = FM_RE.exec(src);
  if (!m) return { data: {}, body: src.replace(/^﻿/, "") };
  const data: Record<string, unknown> = {};
  let listKey: string | null = null;
  for (const line of m[1].split(/\r?\n/)) {
    if (!line.trim() || line.trim().startsWith("#")) continue;
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item && listKey) {
      const v = scalar(item[1]);
      if (v !== null) (data[listKey] as unknown[]).push(v);
      continue;
    }
    if (/^\s/.test(line)) continue; // nested map content — ignored
    const kv = /^("[^"]+"|'[^']+'|[^:]+):(.*)$/.exec(line);
    if (!kv) continue;
    const key = unquote(kv[1]).trim();
    const rest = kv[2].trim();
    listKey = null;
    if (!rest) {
      data[key] = [];
      listKey = key;
    } else if (rest.startsWith("[") && rest.endsWith("]")) data[key] = flowList(rest);
    else data[key] = scalar(rest);
  }
  for (const [k, v] of Object.entries(data)) if (Array.isArray(v) && !v.length) data[k] = null;
  return { data, body: src.slice(m[0].length) };
}

function yamlKey(k: string) {
  return /^[A-Za-z_][\w -]*[\w]$|^[A-Za-z_]$/.test(k) ? k : JSON.stringify(k);
}

function yamlScalar(v: unknown) {
  if (typeof v === "number" || typeof v === "boolean") return String(v);
  return JSON.stringify(String(v));
}

/** Serialise frontmatter (JSON-quoted strings are valid YAML; lists use block style like Obsidian). */
export function toFrontmatter(data: Record<string, unknown>): string {
  const lines: string[] = [];
  for (const [k, v] of Object.entries(data)) {
    if (v === undefined || v === null || v === "") continue;
    if (Array.isArray(v)) {
      if (!v.length) continue;
      lines.push(`${yamlKey(k)}:`, ...v.map((x) => `  - ${yamlScalar(x)}`));
    } else lines.push(`${yamlKey(k)}: ${yamlScalar(v)}`);
  }
  return lines.length ? `---\n${lines.join("\n")}\n---\n\n` : "";
}

// ─── Markdown → TipTap ──────────────────────────────────────────────────────

const WIKI_RE = /(!?)\[\[([^\]\n]+?)\]\]/g;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|svg|avif|bmp)$/i;

const encTarget = (t: string) => encodeURIComponent(t).replace(/\(/g, "%28").replace(/\)/g, "%29");

/** Turn [[Target|Alias]] into markdown links with a `wikilink:` scheme the converter understands. */
export function preprocessWikilinks(md: string): string {
  return md
    .replace(/%%[\s\S]*?%%/g, "") // Obsidian comments
    .replace(WIKI_RE, (_m, bang: string, inner: string) => {
      const [targetRaw, alias] = inner.split("|");
      const target = targetRaw.split("#")[0].trim();
      if (bang && IMAGE_EXT.test(target)) return ""; // vault attachments aren't imported
      const label = (alias ?? targetRaw.replace("#", " › ")).trim().replace(/[[\]]/g, "\\$&");
      if (!target) return label;
      return `[${label}](wikilink:${encTarget(target)})`;
    });
}

const ENT: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", apos: "'", nbsp: " " };
const decode = (s: string) => s.replace(/&(amp|lt|gt|quot|#39|apos|nbsp);/g, (_, k: string) => ENT[k]);

interface Ctx {
  resolve?: Resolve;
  images: Json[];
}

function plain(tokens: any[] | undefined): string {
  return (tokens ?? []).map((t) => (t.tokens ? plain(t.tokens) : decode(String(t.text ?? "")))).join("");
}

function inline(tokens: any[] | undefined, ctx: Ctx, marks: Json[] = []): Json[] {
  const out: Json[] = [];
  const text = (s: string, m = marks) => {
    if (s) out.push(m.length ? { type: "text", text: s, marks: m } : { type: "text", text: s });
  };
  for (const t of tokens ?? []) {
    switch (t.type) {
      case "text":
        if (t.tokens?.length) out.push(...inline(t.tokens, ctx, marks));
        else text(decode(String(t.text ?? "")));
        break;
      case "escape":
        text(decode(String(t.text ?? "")));
        break;
      case "strong":
        out.push(...inline(t.tokens, ctx, [...marks, { type: "bold" }]));
        break;
      case "em":
        out.push(...inline(t.tokens, ctx, [...marks, { type: "italic" }]));
        break;
      case "del":
        out.push(...inline(t.tokens, ctx, [...marks, { type: "strike" }]));
        break;
      case "codespan":
        text(decode(String(t.text ?? "")), [{ type: "code" }]);
        break;
      case "br":
        out.push({ type: "hardBreak" });
        break;
      case "link": {
        const href = String(t.href ?? "");
        if (href.startsWith("wikilink:")) {
          let target = href.slice(9);
          try {
            target = decodeURIComponent(target);
          } catch {
            /* keep raw */
          }
          const label = plain(t.tokens) || target;
          const id = ctx.resolve?.(target) ?? null;
          if (id) out.push({ type: "mention", attrs: { id, label } });
          else text(label);
        } else if (/^(https?:|mailto:|\/)/i.test(href)) {
          out.push(...inline(t.tokens, ctx, [...marks, { type: "link", attrs: { href } }]));
        } else {
          out.push(...inline(t.tokens, ctx, marks)); // relative vault links → plain text
        }
        break;
      }
      case "image":
        if (/^(https?:|\/)/i.test(String(t.href ?? ""))) ctx.images.push({ type: "image", attrs: { src: t.href, alt: t.text || null, title: t.title || null } });
        break;
      case "html":
        if (/^<br\s*\/?>$/i.test(String(t.text ?? "").trim())) out.push({ type: "hardBreak" });
        break;
      case "checkbox":
        break;
      default:
        if (typeof t.text === "string") text(decode(t.text));
    }
  }
  // Highlights (==text==) inside plain text nodes.
  return out.flatMap((n) => {
    if (n.type !== "text" || !n.text.includes("==") || n.marks?.some((m: Json) => m.type === "code")) return [n];
    const parts = n.text.split(/==([^=]+)==/);
    return parts
      .map((p: string, i: number) =>
        p ? { ...n, text: p, ...(i % 2 ? { marks: [...(n.marks ?? []), { type: "highlight" }] } : {}) } : null,
      )
      .filter(Boolean) as Json[];
  });
}

function flush(ctx: Ctx, out: Json[]) {
  if (ctx.images.length) out.push(...ctx.images.splice(0));
}

function listItem(item: any, ctx: Ctx): Json {
  const content = blocks(item.tokens ?? [], ctx);
  if (!content.length || content[0].type !== "paragraph") content.unshift({ type: "paragraph" });
  if (item.task) {
    const p = content[0];
    p.content = [{ type: "text", text: item.checked ? "☑ " : "☐ " }, ...(p.content ?? [])];
  }
  return { type: "listItem", content };
}

function blocks(tokens: any[], ctx: Ctx): Json[] {
  const out: Json[] = [];
  for (const t of tokens) {
    switch (t.type) {
      case "space":
      case "def":
      case "checkbox":
        break;
      case "heading": {
        const content = inline(t.tokens, ctx);
        out.push({ type: "heading", attrs: { level: Math.min(3, Math.max(1, Number(t.depth) || 1)) }, ...(content.length ? { content } : {}) });
        flush(ctx, out);
        break;
      }
      case "paragraph":
      case "text": {
        const content = inline(t.tokens ?? [{ type: "text", text: t.text }], ctx);
        if (content.length) out.push({ type: "paragraph", content });
        flush(ctx, out);
        break;
      }
      case "blockquote": {
        const inner = blocks(t.tokens ?? [], ctx);
        out.push({ type: "blockquote", content: inner.length ? inner : [{ type: "paragraph" }] });
        break;
      }
      case "list": {
        const ordered = !!t.ordered;
        const start = typeof t.start === "number" ? t.start : 1;
        out.push({
          type: ordered ? "orderedList" : "bulletList",
          ...(ordered && start !== 1 ? { attrs: { start } } : {}),
          content: (t.items ?? []).map((it: any) => listItem(it, ctx)),
        });
        flush(ctx, out);
        break;
      }
      case "code":
        out.push({ type: "codeBlock", attrs: { language: t.lang || null }, ...(t.text ? { content: [{ type: "text", text: String(t.text) }] } : {}) });
        break;
      case "hr":
        out.push({ type: "horizontalRule" });
        break;
      case "table": {
        const cell = (c: any, header: boolean) => {
          const content = inline(c.tokens, ctx);
          return { type: header ? "tableHeader" : "tableCell", content: [{ type: "paragraph", ...(content.length ? { content } : {}) }] };
        };
        const rows = [
          { type: "tableRow", content: (t.header ?? []).map((c: any) => cell(c, true)) },
          ...(t.rows ?? []).map((r: any[]) => ({ type: "tableRow", content: r.map((c) => cell(c, false)) })),
        ].filter((r) => r.content.length);
        if (rows.length) out.push({ type: "table", content: rows });
        flush(ctx, out);
        break;
      }
      case "html": {
        const text = decode(String(t.text ?? "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ")).trim();
        if (text) out.push({ type: "paragraph", content: [{ type: "text", text }] });
        break;
      }
      default:
        if (typeof t.text === "string" && t.text.trim()) out.push({ type: "paragraph", content: [{ type: "text", text: decode(t.text) }] });
    }
  }
  return out;
}

function lex(md: string) {
  return new Lexer({ gfm: true }).lex(preprocessWikilinks(md)) as any[];
}

/** Markdown → a TipTap `doc`. */
export function markdownToTiptap(md: string, resolve?: Resolve): Json {
  const content = blocks(lex(md), { resolve, images: [] });
  return { type: "doc", content: content.length ? content : [{ type: "paragraph" }] };
}

/**
 * Markdown → titled card blocks: every H1/H2 starts a new block;
 * text before the first heading becomes `fallbackTitle`.
 */
export function markdownToSections(md: string, resolve?: Resolve, fallbackTitle = "Overview"): Array<{ title: string; doc: Json | null }> {
  const sections: Array<{ title: string; tokens: any[]; explicit: boolean }> = [];
  let cur = { title: fallbackTitle, tokens: [] as any[], explicit: false };
  for (const t of lex(md)) {
    if (t.type === "heading" && Number(t.depth) <= 2) {
      if (cur.explicit || cur.tokens.some((x) => x.type !== "space")) sections.push(cur);
      cur = { title: plain(t.tokens).trim() || fallbackTitle, tokens: [], explicit: true };
    } else cur.tokens.push(t);
  }
  if (cur.explicit || cur.tokens.some((x) => x.type !== "space")) sections.push(cur);
  if (!sections.length) return [{ title: fallbackTitle, doc: null }];
  return sections.map((s) => {
    const content = blocks(s.tokens, { resolve, images: [] });
    return { title: s.title.slice(0, 120), doc: content.length ? { type: "doc", content } : null };
  });
}

/** Rough plain text of markdown (for excerpts and word counts). */
export function markdownPlain(md: string) {
  return md
    .replace(WIKI_RE, (_m, _b, inner: string) => inner.split("|").pop() ?? "")
    .replace(/```[\s\S]*?```/g, " ")
    .replace(/!\[[^\]]*\]\([^)]*\)/g, " ")
    .replace(/\[([^\]]*)\]\([^)]*\)/g, "$1")
    .replace(/[#>*_`~=|-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

// ─── TipTap → Markdown ──────────────────────────────────────────────────────

export interface MdOptions {
  /** Markdown for a mention / embed of a document id (default `[[label]]`). */
  linkFor?: (id: string, label: string) => string;
  /** Rewrite media URLs (e.g. to relative paths inside an export). */
  mediaUrl?: (src: string) => string;
}

const DELIM: Record<string, string> = { bold: "**", italic: "*", strike: "~~", highlight: "==", hiddenText: "%%" };

const esc = (s: string) => s.replace(/([\\*_`[\]])/g, "\\$1");

function inlineMd(nodes: Json[] | undefined, opts: MdOptions): string {
  let out = "";
  let open: string[] = [];
  const keyOf = (m: Json) => (m.type === "link" ? `link:${m.attrs?.href ?? ""}` : m.type);
  const openStr = (k: string) => (k.startsWith("link:") ? "[" : DELIM[k] ?? "");
  const closeStr = (k: string) => (k.startsWith("link:") ? `](${k.slice(5)})` : DELIM[k] ?? "");
  for (const n of nodes ?? []) {
    const isCode = n.type === "text" && n.marks?.some((m: Json) => m.type === "code");
    const marks: string[] =
      n.type === "text" && !isCode ? (n.marks ?? []).map(keyOf).filter((k: string) => k in DELIM || k.startsWith("link:")) : [];
    let keep = 0;
    while (keep < open.length && marks.includes(open[keep])) keep++;
    for (let i = open.length - 1; i >= keep; i--) out += closeStr(open[i]);
    open = open.slice(0, keep);
    for (const k of marks)
      if (!open.includes(k)) {
        out += openStr(k);
        open.push(k);
      }
    if (n.type === "text") out += isCode ? `\`${n.text}\`` : esc(String(n.text ?? ""));
    else if (n.type === "mention") {
      const label = String(n.attrs?.label ?? n.attrs?.id ?? "");
      out += opts.linkFor ? opts.linkFor(String(n.attrs?.id), label) : `[[${label}]]`;
    } else if (n.type === "hardBreak") out += "  \n";
    else if (n.type === "image") out += `![${n.attrs?.alt ?? ""}](${(opts.mediaUrl ?? ((s) => s))(String(n.attrs?.src ?? ""))})`;
    else if (n.content) out += inlineMd(n.content, opts);
  }
  for (let i = open.length - 1; i >= 0; i--) out += closeStr(open[i]);
  return out;
}

const prefixLines = (s: string, p: string) =>
  s
    .split("\n")
    .map((l) => (l ? p + l : p.trimEnd()))
    .join("\n");

function listItemMd(li: Json, marker: string, opts: MdOptions) {
  const pad = " ".repeat(marker.length);
  const parts = (li.content ?? []).map((c: Json) => blockMd(c, opts)).filter((s: string) => s !== "");
  const [first = "", ...rest] = parts;
  return [marker + first.replace(/\n/g, `\n${pad}`), ...rest.map((r: string) => prefixLines(r, pad))].join("\n");
}

function textOf(n: Json): string {
  if (n.type === "text") return n.text ?? "";
  return (n.content ?? []).map(textOf).join("");
}

function tableMd(n: Json, opts: MdOptions) {
  const rows: string[][] = (n.content ?? []).map((r: Json) =>
    (r.content ?? []).map((c: Json) =>
      (c.content ?? [])
        .map((p: Json) => inlineMd(p.content, opts))
        .join(" ")
        .replace(/\|/g, "\\|")
        .replace(/\n/g, " "),
    ),
  );
  if (!rows.length) return "";
  const width = Math.max(...rows.map((r) => r.length));
  const line = (r: string[]) => `| ${Array.from({ length: width }, (_, i) => r[i] ?? "").join(" | ")} |`;
  return [line(rows[0]), `| ${Array.from({ length: width }, () => "---").join(" | ")} |`, ...rows.slice(1).map(line)].join("\n");
}

function blockMd(n: Json, opts: MdOptions): string {
  const kids = () => (n.content ?? []).map((c: Json) => blockMd(c, opts)).filter((s: string) => s !== "");
  const media = opts.mediaUrl ?? ((s: string) => s);
  switch (n.type) {
    case "paragraph":
      return inlineMd(n.content, opts);
    case "heading":
      return `${"#".repeat(Math.min(6, Number(n.attrs?.level) || 1))} ${inlineMd(n.content, opts)}`;
    case "bulletList":
      return (n.content ?? []).map((li: Json) => listItemMd(li, "- ", opts)).join("\n");
    case "orderedList": {
      const start = Number(n.attrs?.start) || 1;
      return (n.content ?? []).map((li: Json, i: number) => listItemMd(li, `${start + i}. `, opts)).join("\n");
    }
    case "listItem":
      return listItemMd(n, "- ", opts);
    case "blockquote":
      return prefixLines(kids().join("\n\n"), "> ");
    case "attributedQuote": {
      const body = kids().join("\n\n");
      return prefixLines(n.attrs?.attribution ? `${body}\n\n— ${n.attrs.attribution}` : body, "> ");
    }
    case "codeBlock":
      return `\`\`\`${n.attrs?.language ?? ""}\n${textOf(n)}\n\`\`\``;
    case "horizontalRule":
      return "---";
    case "image":
      return `![${n.attrs?.alt ?? ""}](${media(String(n.attrs?.src ?? ""))})`;
    case "mediaBlock": {
      const src = media(String(n.attrs?.src ?? ""));
      if (!n.attrs?.src) return "";
      return String(n.attrs?.mime ?? "").startsWith("image") ? `![${n.attrs?.caption ?? ""}](${src})` : `[${n.attrs?.caption || "Attachment"}](${src})`;
    }
    case "docEmbed":
      return n.attrs?.docId ? `!${opts.linkFor ? opts.linkFor(String(n.attrs.docId), "") : `[[${n.attrs.docId}]]`}` : "";
    case "toolBlock":
      return `<!-- ${n.attrs?.tool ?? "tool"} block (full data in throughline.json) -->`;
    case "galleryBlock":
      return ((n.attrs?.data?.items ?? []) as Json[])
        .filter((it) => it?.url)
        .map((it) => `![${it.caption ?? it.alt ?? ""}](${media(String(it.url))})`)
        .join("\n");
    case "secretBlock":
      return prefixLines(`[!secret] ${n.attrs?.label ?? "GM only"}\n${kids().join("\n\n")}`, "> ");
    case "table":
      return tableMd(n, opts);
    default:
      return n.content ? kids().join("\n\n") : "";
  }
}

/** TipTap JSON → Markdown. */
export function tiptapToMarkdown(doc: Json | null | undefined, opts: MdOptions = {}): string {
  if (!doc) return "";
  const parts = (doc.type === "doc" ? doc.content ?? [] : [doc])
    .map((c: Json) => {
      const md = blockMd(c, opts);
      return md && c.attrs?.hidden ? `${md} %%hidden from wiki%%` : md;
    })
    .filter((s: string) => s !== "");
  return parts.join("\n\n").replace(/\n{3,}/g, "\n\n").trim();
}
