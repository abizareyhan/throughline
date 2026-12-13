// Safe TipTap JSON → React renderer for the Throughline schema (no dangerouslySetInnerHTML).
// Secret content (secretBlock, hiddenText, hidden blocks) is never rendered, even if present.
import { Fragment, useState, type ReactNode } from "react";
import { mediaIdFromUrl, type MediaCredit } from "~/lib/media-source";
import { safeHref, safeSrc } from "./model";

type Json = Record<string, any>;

export interface RenderCtx {
  /** Href for a card/doc id, or null when it's not published (render as plain text). */
  linkFor: (id: string) => string | null;
  /** Render an embedded document (docEmbed node). */
  renderEmbed?: (docId: string, kind: string | null, config?: Json) => ReactNode;
  /** Link component (router Link in-app/public). */
  Link?: (p: { to: string; className?: string; children: ReactNode }) => ReactNode;
  /** Licence credit for an imported image (by src), when its licence requires one. */
  creditFor?: (src: unknown) => MediaCredit | null;
  /** Render an image gallery (galleryBlock node's `data`). */
  renderGallery?: (data: unknown) => ReactNode;
  /** Pages: headings rendered as page sections (h2/h3/h4 + anchor ids by top-level index). */
  sections?: { idAt: (index: number) => string | undefined };
}

/** Look up credits (keyed by media id) by image src. */
export const creditLookup =
  (credits: Record<string, MediaCredit> | undefined) =>
  (src: unknown): MediaCredit | null => {
    const id = mediaIdFromUrl(typeof src === "string" ? src : null);
    return (id && credits?.[id]) || null;
  };

/** Small credit line for an imported image — only rendered when the licence requires one. */
export function ImageCredit({ credit, className, overlay }: { credit?: MediaCredit | null; className?: string; overlay?: "left" | "right" }) {
  if (!credit?.required) return null;
  const cls = overlay
    ? `absolute bottom-1.5 ${overlay === "left" ? "left-2" : "right-2"} z-[1] max-w-[70%] truncate rounded bg-black/50 px-1.5 py-px text-[10px] leading-4 text-white/85 backdrop-blur-sm`
    : `wk-muted block truncate text-[10.5px] leading-snug ${className ?? ""}`;
  const href = credit.url ? safeHref(credit.url) : null;
  return href ? (
    <a href={href} target="_blank" rel="noreferrer nofollow" className={`${cls} hover:underline`} aria-label={`${credit.text} — view the original`}>
      {credit.text}
    </a>
  ) : (
    <span className={cls}>
      {credit.text}
    </span>
  );
}

const HEADING_TAGS = { 1: "h3", 2: "h4", 3: "h5" } as const;
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%]+\)|hsla?\([\d\s.,%deg]+\)|[a-z]{3,20})$/i;
const ALIGN = new Set(["left", "center", "right", "justify"]);
const FX = new Set(["glow", "shake", "wave", "whisper", "typewriter"]);

export function RichText({ doc, ctx, className }: { doc: Json | null | undefined; ctx: RenderCtx; className?: string }) {
  if (!doc) return null;
  return <div className={className ?? "wk-prose"}>{renderChildren(doc, ctx)}</div>;
}

function renderChildren(node: Json, ctx: RenderCtx): ReactNode {
  const kids = Array.isArray(node.content) ? node.content : [];
  return kids.map((c: Json, i: number) => <Fragment key={i}>{renderNode(c, ctx, node.type === "doc" ? i : undefined)}</Fragment>);
}

const SECTION_TAGS = { 1: "h2", 2: "h3", 3: "h4" } as const;
const SECTION_CLASS = {
  1: "wk-heading wk-border mt-10 mb-3 border-b pb-1.5 text-2xl font-semibold scroll-mt-6",
  2: "wk-heading mt-8 mb-2 text-xl font-semibold scroll-mt-6",
  3: "wk-heading mt-6 mb-1.5 text-lg font-semibold scroll-mt-6",
} as const;

function align(node: Json): React.CSSProperties | undefined {
  const a = node.attrs?.textAlign;
  return a && ALIGN.has(a) && a !== "left" ? { textAlign: a } : undefined;
}

function renderNode(node: Json, ctx: RenderCtx, index?: number): ReactNode {
  if (!node || typeof node !== "object") return null;
  if (node.attrs?.hidden === true) return null;
  switch (node.type) {
    case "doc":
      return renderChildren(node, ctx);
    case "text":
      return renderText(node, ctx);
    case "paragraph":
      return <p style={align(node)}>{renderChildren(node, ctx)}</p>;
    case "heading": {
      const level = ([1, 2, 3].includes(node.attrs?.level) ? node.attrs.level : 2) as 1 | 2 | 3;
      if (ctx.sections) {
        const Tag = SECTION_TAGS[level];
        return (
          <Tag id={index !== undefined ? ctx.sections.idAt(index) : undefined} className={SECTION_CLASS[level]} style={align(node)}>
            {renderChildren(node, ctx)}
          </Tag>
        );
      }
      const Tag = HEADING_TAGS[level] ?? "h4";
      return <Tag style={align(node)}>{renderChildren(node, ctx)}</Tag>;
    }
    case "bulletList":
      return <ul>{renderChildren(node, ctx)}</ul>;
    case "orderedList": {
      const start = Number(node.attrs?.start) || 1;
      return <ol start={start !== 1 ? start : undefined}>{renderChildren(node, ctx)}</ol>;
    }
    case "listItem":
      return <li>{renderChildren(node, ctx)}</li>;
    case "blockquote":
      return <blockquote>{renderChildren(node, ctx)}</blockquote>;
    case "attributedQuote":
      return (
        <figure className="wk-quote">
          <blockquote>{renderChildren(node, ctx)}</blockquote>
          {node.attrs?.attribution ? <figcaption>— {String(node.attrs.attribution)}</figcaption> : null}
        </figure>
      );
    case "codeBlock":
      return (
        <pre>
          <code>{(node.content ?? []).map((t: Json) => t.text ?? "").join("")}</code>
        </pre>
      );
    case "hardBreak":
      return <br />;
    case "horizontalRule":
      return <hr />;
    case "image": {
      const src = safeSrc(node.attrs?.src);
      if (!src) return null;
      const credit = ctx.creditFor?.(src);
      const img = <img src={src} alt={String(node.attrs?.alt ?? "")} loading="lazy" />;
      return credit?.required ? (
        <>
          {img}
          <ImageCredit credit={credit} />
        </>
      ) : (
        img
      );
    }
    case "mediaBlock":
      return <MediaFigure src={node.attrs?.src} mime={node.attrs?.mime} caption={node.attrs?.caption} width={node.attrs?.width} credit={ctx.creditFor?.(node.attrs?.src)} />;
    case "table":
      return (
        <div className="wk-table">
          <table>
            <tbody>{renderChildren(node, ctx)}</tbody>
          </table>
        </div>
      );
    case "tableRow":
      return <tr>{renderChildren(node, ctx)}</tr>;
    case "tableHeader":
    case "tableCell": {
      const Tag = node.type === "tableHeader" ? "th" : "td";
      const colSpan = Number(node.attrs?.colspan) > 1 ? Number(node.attrs.colspan) : undefined;
      const rowSpan = Number(node.attrs?.rowspan) > 1 ? Number(node.attrs.rowspan) : undefined;
      return (
        <Tag colSpan={colSpan} rowSpan={rowSpan}>
          {renderChildren(node, ctx)}
        </Tag>
      );
    }
    case "mention": {
      const id = String(node.attrs?.id ?? "");
      const label = String(node.attrs?.label ?? "");
      const href = id ? ctx.linkFor(id) : null;
      if (!href) return <span className="wk-mention-dead">{label}</span>;
      return <DocLink ctx={ctx} to={href} className="wk-mention">{label}</DocLink>;
    }
    case "docEmbed":
      return node.attrs?.docId && ctx.renderEmbed ? <div className="wk-embed">{ctx.renderEmbed(String(node.attrs.docId), node.attrs?.kind ?? null, node.attrs?.config)}</div> : null;
    case "toolBlock":
      return <ToolData tool={node.attrs?.tool} data={node.attrs?.data} />;
    case "galleryBlock":
      return ctx.renderGallery ? <div className="wk-gallery my-4">{ctx.renderGallery(node.attrs?.data)}</div> : null;
    case "secretBlock":
      return null;
    default:
      // Unknown node: render its children so text isn't lost.
      return node.content ? renderChildren(node, ctx) : null;
  }
}

function DocLink({ ctx, to, className, children }: { ctx: RenderCtx; to: string; className?: string; children: ReactNode }) {
  if (ctx.Link) return <ctx.Link to={to} className={className}>{children}</ctx.Link>;
  return (
    <a href={to} className={className}>
      {children}
    </a>
  );
}

function renderText(node: Json, ctx: RenderCtx): ReactNode {
  const marks: Json[] = Array.isArray(node.marks) ? node.marks : [];
  if (marks.some((m) => m.type === "hiddenText")) return null;
  let el: ReactNode = String(node.text ?? "");
  // Apply inner marks first; link/cardLink/spoiler outermost.
  const order = (m: Json) => (m.type === "link" || m.type === "cardLink" ? 2 : m.type === "spoiler" ? 3 : 1);
  for (const m of [...marks].sort((a, b) => order(a) - order(b))) {
    switch (m.type) {
      case "bold":
        el = <strong>{el}</strong>;
        break;
      case "italic":
        el = <em>{el}</em>;
        break;
      case "underline":
        el = <u>{el}</u>;
        break;
      case "strike":
        el = <s>{el}</s>;
        break;
      case "code":
        el = <code>{el}</code>;
        break;
      case "subscript":
        el = <sub>{el}</sub>;
        break;
      case "superscript":
        el = <sup>{el}</sup>;
        break;
      case "highlight": {
        const c = typeof m.attrs?.color === "string" && COLOR.test(m.attrs.color) ? m.attrs.color : undefined;
        el = <mark style={c ? { background: c } : undefined}>{el}</mark>;
        break;
      }
      case "textEffect": {
        const fx = FX.has(m.attrs?.effect) ? m.attrs.effect : "glow";
        el = <span className={`tl-fx tl-fx-${fx}`}>{el}</span>;
        break;
      }
      case "link": {
        const href = safeHref(m.attrs?.href);
        if (href) {
          const external = /^https?:/i.test(href);
          el = (
            <a href={href} target={external ? "_blank" : undefined} rel={external ? "noopener noreferrer nofollow" : undefined}>
              {el}
            </a>
          );
        }
        break;
      }
      case "cardLink": {
        const href = m.attrs?.id ? ctx.linkFor(String(m.attrs.id)) : null;
        if (href) el = <DocLink ctx={ctx} to={href} className="wk-mention">{el}</DocLink>;
        break;
      }
      case "spoiler":
        el = <Spoiler>{el}</Spoiler>;
        break;
      default:
        break;
    }
  }
  return el;
}

export function Spoiler({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      aria-pressed={open}
      aria-label={open ? undefined : "Spoiler — click to reveal"}
      className={open ? "wk-spoiler revealed" : "wk-spoiler"}
      onClick={() => setOpen((o) => !o)}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          setOpen((o) => !o);
        }
      }}
    >
      <span aria-hidden={!open}>{children}</span>
    </span>
  );
}

export function MediaFigure({ src, mime, caption, width, credit }: { src: unknown; mime?: unknown; caption?: unknown; width?: unknown; credit?: MediaCredit | null }) {
  const url = safeSrc(src);
  if (!url) return null;
  const m = String(mime ?? "image/png");
  return (
    <figure className={`wk-media ${width === "half" ? "wk-media-half" : ""}`}>
      {m.startsWith("audio") ? (
        <audio src={url} controls preload="none" className="w-full" />
      ) : m.startsWith("video") ? (
        <video src={url} controls preload="metadata" className="w-full rounded-lg" />
      ) : (
        <img src={url} alt={caption ? String(caption) : ""} loading="lazy" />
      )}
      {caption ? <figcaption>{String(caption)}</figcaption> : null}
      <ImageCredit credit={credit} className="mt-0.5" />
    </figure>
  );
}


/** Read-only radar chart (the "radar-chart" tool block). */
function RadarView({ data }: { data: Json }) {
  const axes = (Array.isArray(data.axes) ? data.axes : []) as Array<{ label?: string; value?: number }>;
  const max = Number(data.max) > 0 ? Number(data.max) : 10;
  const color = typeof data.color === "string" && /^#[0-9a-f]{3,8}$/i.test(data.color) ? data.color : "#c4b5fd";
  if (axes.length < 3) return null;
  const size = 280;
  const c = size / 2;
  const r = 92;
  const at = (i: number, ratio: number) => {
    const a = -Math.PI / 2 + (i * 2 * Math.PI) / axes.length;
    return [c + Math.cos(a) * r * ratio, c + Math.sin(a) * r * ratio] as const;
  };
  const ring = (ratio: number) => axes.map((_, i) => at(i, ratio).join(",")).join(" ");
  const shape = axes.map((a, i) => at(i, Math.max(0, Math.min(1, Number(a.value ?? 0) / max))).join(",")).join(" ");
  return (
    <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto block w-full max-w-[300px]" role="img" aria-label={axes.map((a) => `${a.label}: ${a.value}`).join(", ")}>
      <g fill="none" stroke="currentColor" opacity={0.18}>
        {[0.25, 0.5, 0.75, 1].map((q) => (
          <polygon key={q} points={ring(q)} />
        ))}
        {axes.map((_, i) => {
          const [x, y] = at(i, 1);
          return <line key={i} x1={c} y1={c} x2={x} y2={y} />;
        })}
      </g>
      <polygon points={shape} fill={color} fillOpacity={0.35} stroke={color} strokeWidth={2} />
      {axes.map((a, i) => {
        const [x, y] = at(i, 1.22);
        return (
          <text key={i} x={x} y={y} fontSize={11} textAnchor={Math.abs(x - c) < 4 ? "middle" : x > c ? "start" : "end"} dominantBaseline="middle" fill="currentColor">
            {a.label} <tspan opacity={0.6}>{a.value}</tspan>
          </text>
        );
      })}
    </svg>
  );
}

/** Read-only rendering of a tool block: known tools get a proper view, others list their primitive fields. */
export function ToolData({ tool, data }: { tool: unknown; data: unknown }) {
  const d = (data && typeof data === "object" ? data : {}) as Json;
  const slug = String(d.tool ?? tool ?? "");
  if (slug === "radar-chart") return <RadarView data={d} />;
  const entries = Object.entries(d).filter(
    ([k, v]) => k !== "tool" && (typeof v === "string" || typeof v === "number" || typeof v === "boolean"),
  );
  return (
    <div className="wk-tool">
      <div className="wk-tool-name">{String(tool ?? "Tool block")}</div>
      {entries.length ? (
        <dl>
          {entries.slice(0, 40).map(([k, v]) => (
            <Fragment key={k}>
              <dt>{k}</dt>
              <dd>{String(v)}</dd>
            </Fragment>
          ))}
        </dl>
      ) : (
        <p className="wk-muted text-sm">Interactive block — open it in Throughline to use it.</p>
      )}
    </div>
  );
}
