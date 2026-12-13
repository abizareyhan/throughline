// Client-side manuscript exports: EPUB (jszip), PDF (print-styled window) and DOCX (docx).
// Loaded lazily from the Export tab so jszip/docx stay out of the main bundle.
import { AlignmentType, Document, ExternalHyperlink, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } from "docx";
import JSZip from "jszip";
import { slugify } from "~/lib/ids";
import { chatTranscript, normalizeChat } from "~/features/tools/chat/types";
import { blockHtml } from "./render";
import type { ExportChapter, ExportPayload, TiptapJSON } from "./types";

export function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const baseName = (p: ExportPayload) => slugify(p.story.title) || "story";

const BOOK_CSS = `
body { font-family: Georgia, "Times New Roman", serif; line-height: 1.6; margin: 0 5%; }
h1 { font-size: 1.8em; text-align: center; margin: 2.5em 0 1.5em; font-weight: normal; letter-spacing: .02em; }
h2, h3, h4 { margin: 1.6em 0 .6em; }
p { margin: 0; text-indent: 1.4em; }
h1 + p, h2 + p, h3 + p, h4 + p, hr + p, blockquote + p, p.first { text-indent: 0; }
blockquote { margin: 1em 1.5em; font-style: italic; }
figure.quote figcaption { text-align: right; font-size: .9em; }
hr { border: none; text-align: center; margin: 1.4em 0; }
hr::after { content: "* * *"; letter-spacing: .5em; }
.mention { font-variant: small-caps; }
.fx-glow { text-shadow: 0 0 6px rgba(160,120,255,.6); }
.fx-whisper { font-style: italic; opacity: .7; }
.fx-typewriter { font-family: "Courier New", monospace; }
.spoiler { background: #222; color: #222; }
.title-page { text-align: center; margin-top: 30%; }
.title-page .t { font-size: 2.2em; }
.title-page .s { font-style: italic; margin-top: .6em; }
.title-page .a { margin-top: 3em; letter-spacing: .2em; text-transform: uppercase; font-size: .85em; }
table { border-collapse: collapse; } td, th { border: 1px solid #999; padding: .2em .4em; }
`;

// ─── EPUB ───────────────────────────────────────────────────────────────────

const xhtml = (title: string, body: string) => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE html>
<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops" lang="en" xml:lang="en">
<head><meta charset="UTF-8"/><title>${esc(title)}</title><link rel="stylesheet" type="text/css" href="style.css"/></head>
<body>
${body}
</body>
</html>`;

async function fetchCover(url: string | undefined) {
  if (!url) return null;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const blob = await res.blob();
    const ext = ({ "image/jpeg": "jpg", "image/png": "png", "image/gif": "gif", "image/webp": "webp" } as Record<string, string>)[blob.type];
    return ext ? { data: await blob.arrayBuffer(), ext, mime: blob.type } : null;
  } catch {
    return null;
  }
}

export async function exportEpub(p: ExportPayload, chapters: ExportChapter[]) {
  const zip = new JSZip();
  zip.file("mimetype", "application/epub+zip", { compression: "STORE" });
  zip.file(
    "META-INF/container.xml",
    `<?xml version="1.0" encoding="UTF-8"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>`,
  );
  const { title, subtitle, author } = p.story;
  const uid = `urn:uuid:${crypto.randomUUID()}`;
  const cover = await fetchCover(p.story.cover.imageUrl);
  const o = zip.folder("OEBPS")!;
  o.file("style.css", BOOK_CSS);
  if (cover) o.file(`cover.${cover.ext}`, cover.data);
  o.file(
    "title.xhtml",
    xhtml(
      title,
      cover
        ? `<section epub:type="cover" style="text-align:center"><img src="cover.${cover.ext}" alt="${esc(title)}" style="max-width:100%;max-height:95vh"/></section>`
        : `<section epub:type="titlepage" class="title-page"><div class="t">${esc(title)}</div>${subtitle ? `<div class="s">${esc(subtitle)}</div>` : ""}${author ? `<div class="a">${esc(author)}</div>` : ""}</section>`,
    ),
  );
  chapters.forEach((c, i) =>
    o.file(`chapter-${i + 1}.xhtml`, xhtml(c.title, `<section epub:type="chapter"><h1>${esc(c.title)}</h1>\n${blockHtml(c.doc, { xhtml: true, images: false })}</section>`)),
  );
  const navList = chapters.map((c, i) => `<li><a href="chapter-${i + 1}.xhtml">${esc(c.title)}</a></li>`).join("");
  o.file(
    "nav.xhtml",
    xhtml("Contents", `<nav epub:type="toc" id="toc"><h1>Contents</h1><ol>${navList}</ol></nav>`),
  );
  o.file(
    "toc.ncx",
    `<?xml version="1.0" encoding="UTF-8"?><ncx xmlns="http://www.daisy.org/z3986/2005/ncx/" version="2005-1"><head><meta name="dtb:uid" content="${uid}"/></head><docTitle><text>${esc(title)}</text></docTitle><navMap>${chapters
      .map((c, i) => `<navPoint id="np${i + 1}" playOrder="${i + 1}"><navLabel><text>${esc(c.title)}</text></navLabel><content src="chapter-${i + 1}.xhtml"/></navPoint>`)
      .join("")}</navMap></ncx>`,
  );
  const items = [
    `<item id="css" href="style.css" media-type="text/css"/>`,
    `<item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/>`,
    `<item id="ncx" href="toc.ncx" media-type="application/x-dtbncx+xml"/>`,
    `<item id="title" href="title.xhtml" media-type="application/xhtml+xml"/>`,
    ...(cover ? [`<item id="cover-img" href="cover.${cover.ext}" media-type="${cover.mime}" properties="cover-image"/>`] : []),
    ...chapters.map((_, i) => `<item id="c${i + 1}" href="chapter-${i + 1}.xhtml" media-type="application/xhtml+xml"/>`),
  ];
  const spine = [`<itemref idref="title"/>`, `<itemref idref="nav"/>`, ...chapters.map((_, i) => `<itemref idref="c${i + 1}"/>`)];
  o.file(
    "content.opf",
    `<?xml version="1.0" encoding="UTF-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="bookid" xml:lang="en">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/">
<dc:identifier id="bookid">${uid}</dc:identifier>
<dc:title>${esc(title)}</dc:title>
${author ? `<dc:creator>${esc(author)}</dc:creator>` : ""}
<dc:language>en</dc:language>
<meta property="dcterms:modified">${new Date().toISOString().replace(/\.\d+Z$/, "Z")}</meta>
${cover ? `<meta name="cover" content="cover-img"/>` : ""}
</metadata>
<manifest>${items.join("")}</manifest>
<spine toc="ncx">${spine.join("")}</spine>
</package>`,
  );
  const blob = await zip.generateAsync({ type: "blob", mimeType: "application/epub+zip" });
  download(blob, `${baseName(p)}.epub`);
}

// ─── PDF (print window) ─────────────────────────────────────────────────────

/** Opens a print window synchronously (call from the click handler so pop-up blockers allow it). */
export function openPrintWindow() {
  const w = window.open("", "_blank");
  if (w) w.document.write(`<p style="font:14px system-ui;color:#555;padding:2rem">Preparing your PDF…</p>`);
  return w;
}

export function exportPdf(p: ExportPayload, chapters: ExportChapter[], opts: { font?: string; win?: Window | null } = {}) {
  const w = opts.win ?? window.open("", "_blank");
  if (!w) throw new Error("Allow pop-ups for this site to export a PDF.");
  const origin = window.location.origin;
  const font = opts.font || "EB Garamond";
  const { title, subtitle, author, cover } = p.story;
  const coverHtml = cover.imageUrl
    ? `<section class="cover" style="background-image:url('${esc(origin + cover.imageUrl)}')"></section>`
    : `<section class="cover plain" style="background:${esc(cover.color ?? "#3b2a4d")};color:${esc(cover.textColor ?? "#f4efe6")}"><div class="t">${esc(title)}</div>${subtitle ? `<div class="s">${esc(subtitle)}</div>` : ""}${author ? `<div class="a">${esc(author)}</div>` : ""}</section>`;
  const toc = `<section class="toc"><h2>Contents</h2><ol>${chapters.map((c) => `<li>${esc(c.title)}</li>`).join("")}</ol></section>`;
  const body = chapters
    .map((c) => `<section class="chapter"><h1>${esc(c.title)}</h1>${blockHtml(c.doc, { images: true, origin })}</section>`)
    .join("\n");
  w.document.open();
  w.document.write(`<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title><base href="${origin}/">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=${encodeURIComponent(font).replace(/%20/g, "+")}:ital,wght@0,400;0,600;1,400&display=swap">
<style>
@page { size: A5; margin: 18mm 16mm 20mm; }
html, body { margin: 0; }
body { font-family: "${font}", Georgia, serif; font-size: 11pt; line-height: 1.55; color: #1d1a16; }
.cover { height: 100vh; page-break-after: always; background-size: cover; background-position: center; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
.cover .t { font-size: 28pt; padding: 0 12mm; } .cover .s { font-style: italic; margin-top: 6mm; } .cover .a { margin-top: 30mm; letter-spacing: .2em; text-transform: uppercase; font-size: 9pt; }
.toc { page-break-after: always; } .toc h2 { text-align: center; font-weight: normal; letter-spacing: .1em; text-transform: uppercase; font-size: 11pt; margin-top: 25mm; } .toc ol { line-height: 2; }
.chapter { page-break-before: always; }
.chapter h1 { font-weight: normal; text-align: center; font-size: 20pt; margin: 20mm 0 12mm; }
p { margin: 0; text-indent: 1.3em; orphans: 2; widows: 2; } h1 + p, h2 + p, h3 + p, h4 + p, hr + p, blockquote + p { text-indent: 0; }
h1 + p::first-letter { font-size: 2.6em; float: left; line-height: .85; padding: .05em .08em 0 0; }
blockquote { margin: .8em 1.4em; font-style: italic; } figure { margin: 1em 0; text-align: center; } img { max-width: 100%; }
hr { border: none; text-align: center; margin: 1em 0; } hr::after { content: "⁂"; }
.mention { font-variant: small-caps; } .fx-glow { text-shadow: 0 0 4px rgba(120,90,200,.55); } .fx-whisper { font-style: italic; opacity: .7; } .fx-typewriter { font-family: "Courier New", monospace; }
.spoiler { background: #1d1a16; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
table { border-collapse: collapse; margin: 1em 0; } td, th { border: 1px solid #aaa; padding: 2px 6px; }
</style></head><body>${coverHtml}${toc}${body}</body></html>`);
  w.document.close();
  const go = () => {
    w.focus();
    w.print();
  };
  const fonts = (w.document as unknown as { fonts?: FontFaceSet }).fonts;
  if (fonts?.ready) fonts.ready.then(() => setTimeout(go, 250), () => setTimeout(go, 250));
  else setTimeout(go, 800);
}

// ─── DOCX ───────────────────────────────────────────────────────────────────

type Ctx = { quote?: boolean; list?: { ordered: boolean; level: number; instance: number } };
let listInstance = 0;

type Run = TextRun | ExternalHyperlink;

function runs(nodes: TiptapJSON[] | undefined, ctx: Ctx): Run[] {
  const out: Run[] = [];
  for (const n of nodes ?? []) {
    if (n.type === "hardBreak") out.push(new TextRun({ text: "", break: 1 }));
    else if (n.type === "mention") out.push(new TextRun({ text: String(n.attrs?.label ?? ""), smallCaps: true, italics: ctx.quote }));
    else if (n.type === "text") {
      const marks = n.marks ?? [];
      if (marks.some((m) => m.type === "hiddenText")) continue;
      const has = (t: string) => marks.some((m) => m.type === t);
      const fx = marks.find((m) => m.type === "textEffect")?.attrs?.effect;
      const run = new TextRun({
        text: n.text ?? "",
        bold: has("bold"),
        italics: has("italic") || ctx.quote || fx === "whisper",
        strike: has("strike"),
        underline: has("underline") ? {} : undefined,
        highlight: has("highlight") ? "yellow" : undefined,
        font: has("code") || fx === "typewriter" ? "Courier New" : undefined,
        style: has("link") ? "Hyperlink" : undefined,
      });
      const link = marks.find((m) => m.type === "link")?.attrs?.href;
      out.push(link && /^https?:/i.test(String(link)) ? new ExternalHyperlink({ link: String(link), children: [run] }) : run);
    }
  }
  return out;
}

function blocks(node: TiptapJSON, ctx: Ctx = {}): Paragraph[] {
  const alignment =
    node.attrs?.textAlign === "center" ? AlignmentType.CENTER : node.attrs?.textAlign === "right" ? AlignmentType.RIGHT : node.attrs?.textAlign === "justify" ? AlignmentType.JUSTIFIED : undefined;
  const listProps = ctx.list
    ? ctx.list.ordered
      ? { numbering: { reference: "ordered", level: Math.min(ctx.list.level, 2), instance: ctx.list.instance } }
      : { bullet: { level: Math.min(ctx.list.level, 2) } }
    : {};
  const quoteIndent = ctx.quote ? { indent: { left: 720, right: 360 } } : {};
  switch (node.type) {
    case "doc":
      return (node.content ?? []).flatMap((c) => blocks(c, ctx));
    case "paragraph":
      return [new Paragraph({ children: runs(node.content, ctx), alignment, spacing: { after: 120 }, ...quoteIndent, ...listProps })];
    case "heading": {
      const lvl = Number(node.attrs?.level ?? 1);
      return [new Paragraph({ children: runs(node.content, ctx), alignment, heading: lvl <= 1 ? HeadingLevel.HEADING_2 : lvl === 2 ? HeadingLevel.HEADING_3 : HeadingLevel.HEADING_4 })];
    }
    case "blockquote":
      return (node.content ?? []).flatMap((c) => blocks(c, { ...ctx, quote: true }));
    case "attributedQuote":
      return [
        ...(node.content ?? []).flatMap((c) => blocks(c, { ...ctx, quote: true })),
        ...(node.attrs?.attribution ? [new Paragraph({ alignment: AlignmentType.RIGHT, children: [new TextRun({ text: `— ${node.attrs.attribution}`, italics: true })] })] : []),
      ];
    case "bulletList":
    case "orderedList": {
      const ordered = node.type === "orderedList";
      const level = ctx.list ? ctx.list.level + 1 : 0;
      const instance = ordered && level === 0 ? ++listInstance : (ctx.list?.instance ?? ++listInstance);
      return (node.content ?? []).flatMap((li) => (li.content ?? []).flatMap((c) => blocks(c, { ...ctx, list: { ordered, level, instance } })));
    }
    case "horizontalRule":
      return [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 200, after: 200 }, children: [new TextRun("*   *   *")] })];
    case "codeBlock":
      return [new Paragraph({ children: [new TextRun({ text: (node.content ?? []).map((c) => c.text ?? "").join(""), font: "Courier New" })] })];
    case "table":
      return (node.content ?? []).map(
        (row) =>
          new Paragraph({
            children: [new TextRun((row.content ?? []).map((cell) => (cell.content ?? []).map((p) => (p.content ?? []).map((t) => t.text ?? "").join("")).join(" ")).join("  |  "))],
          }),
      );
    case "docEmbed": {
      if (!node.attrs?.chat) return [];
      const data = normalizeChat(node.attrs.chat);
      return [
        new Paragraph({ spacing: { before: 240, after: 80 }, children: [new TextRun({ text: data.settings.name, bold: true, smallCaps: true })] }),
        ...chatTranscript(data).map((line) => new Paragraph({ indent: { left: 360 }, spacing: { after: 40 }, children: [new TextRun({ text: line, size: 20 })] })),
      ];
    }
    default:
      return [];
  }
}

export async function exportDocx(p: ExportPayload, chapters: ExportChapter[]) {
  listInstance = 0;
  const { title, subtitle, author } = p.story;
  const children: Paragraph[] = [
    new Paragraph({ heading: HeadingLevel.TITLE, alignment: AlignmentType.CENTER, spacing: { before: 2400 }, children: [new TextRun(title)] }),
    ...(subtitle ? [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: subtitle, italics: true, size: 28 })] })] : []),
    ...(author ? [new Paragraph({ alignment: AlignmentType.CENTER, spacing: { before: 1200 }, children: [new TextRun({ text: author.toUpperCase(), size: 20, characterSpacing: 60 })] })] : []),
  ];
  for (const c of chapters) {
    children.push(new Paragraph({ heading: HeadingLevel.HEADING_1, alignment: AlignmentType.CENTER, pageBreakBefore: true, spacing: { before: 1200, after: 600 }, children: [new TextRun(c.title)] }));
    children.push(...blocks(c.doc));
  }
  const doc = new Document({
    creator: author ?? "Throughline",
    title,
    styles: { default: { document: { run: { font: "Georgia", size: 24 } } } },
    numbering: {
      config: [
        {
          reference: "ordered",
          levels: [0, 1, 2].map((level) => ({
            level,
            format: level === 1 ? LevelFormat.LOWER_LETTER : level === 2 ? LevelFormat.LOWER_ROMAN : LevelFormat.DECIMAL,
            text: `%${level + 1}.`,
            alignment: AlignmentType.START,
            style: { paragraph: { indent: { left: 720 * (level + 1), hanging: 360 } } },
          })),
        },
      ],
    },
    sections: [{ children }],
  });
  download(await Packer.toBlob(doc), `${baseName(p)}.docx`);
}
