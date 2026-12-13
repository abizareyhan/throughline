// TipTap JSON renderers for Manuscript: React (reader + publish preview) and HTML strings (EPUB / PDF).
// Nothing here touches `window` at module scope, so it is SSR-safe.
import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { ChatView } from "~/features/tools/chat/ChatView";
import { chatTranscript, normalizeChat } from "~/features/tools/chat/types";
import type { TiptapJSON } from "./types";

type Mark = { type: string; attrs?: Record<string, any> };

export const TEXT_EFFECTS = [
  { id: "glow", label: "Glow", icon: "sparkles" },
  { id: "shake", label: "Shake", icon: "activity" },
  { id: "wave", label: "Wave", icon: "waves" },
  { id: "whisper", label: "Whisper", icon: "wind" },
  { id: "typewriter", label: "Typewriter", icon: "keyboard" },
] as const;
const FX = new Set<string>(TEXT_EFFECTS.map((e) => e.id));

export function safeHref(href: unknown) {
  const s = String(href ?? "").trim();
  return /^(https?:|mailto:|\/(?!\/)|#)/i.test(s) ? s : null;
}
export function safeSrc(src: unknown) {
  const s = String(src ?? "").trim();
  return /^(https?:|\/(?!\/)|data:image\/)/i.test(s) ? s : null;
}
const align = (node: TiptapJSON) => {
  const a = node.attrs?.textAlign;
  return a && a !== "left" ? (a as "center" | "right" | "justify") : undefined;
};

// ─── HTML strings (export) ──────────────────────────────────────────────────

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export interface HtmlOptions {
  /** Self-closing tags for EPUB XHTML. */
  xhtml?: boolean;
  /** Include images (PDF yes; EPUB drops remote images). */
  images?: boolean;
  /** Prefix for relative URLs (PDF print window). */
  origin?: string;
}

function inlineHtml(node: TiptapJSON, o: HtmlOptions): string {
  const br = o.xhtml ? "<br/>" : "<br>";
  if (node.type === "hardBreak") return br;
  if (node.type === "mention") return `<span class="mention">${esc(String(node.attrs?.label ?? ""))}</span>`;
  if (node.type === "image") return blockHtml(node, o);
  if (node.type !== "text") return (node.content ?? []).map((c) => inlineHtml(c, o)).join("");
  let html = esc(node.text ?? "");
  for (const m of [...(node.marks ?? [])].reverse() as Mark[]) {
    switch (m.type) {
      case "bold":
        html = `<strong>${html}</strong>`;
        break;
      case "italic":
        html = `<em>${html}</em>`;
        break;
      case "strike":
        html = `<s>${html}</s>`;
        break;
      case "underline":
        html = `<u>${html}</u>`;
        break;
      case "code":
        html = `<code>${html}</code>`;
        break;
      case "highlight":
        html = `<mark>${html}</mark>`;
        break;
      case "spoiler":
        html = `<span class="spoiler">${html}</span>`;
        break;
      case "textEffect":
        if (FX.has(m.attrs?.effect)) html = `<span class="fx fx-${m.attrs!.effect}">${html}</span>`;
        break;
      case "link": {
        const href = safeHref(m.attrs?.href);
        if (href) html = `<a href="${esc(href.startsWith("/") && o.origin ? o.origin + href : href)}">${html}</a>`;
        break;
      }
      case "hiddenText":
        return "";
    }
  }
  return html;
}

const inner = (node: TiptapJSON, o: HtmlOptions) => (node.content ?? []).map((c) => blockHtml(c, o)).join("\n");
const styleAttr = (node: TiptapJSON) => (align(node) ? ` style="text-align:${align(node)}"` : "");

export function blockHtml(node: TiptapJSON, o: HtmlOptions = {}): string {
  const hr = o.xhtml ? "<hr/>" : "<hr>";
  const abs = (u: string) => (u.startsWith("/") && o.origin ? o.origin + u : u);
  switch (node.type) {
    case "doc":
      return inner(node, o);
    case "paragraph":
      return `<p${styleAttr(node)}>${(node.content ?? []).map((c) => inlineHtml(c, o)).join("") || (o.xhtml ? "&#160;" : "&nbsp;")}</p>`;
    case "heading": {
      const lvl = Math.min(4, Math.max(2, Number(node.attrs?.level ?? 1) + 1));
      return `<h${lvl}${styleAttr(node)}>${(node.content ?? []).map((c) => inlineHtml(c, o)).join("")}</h${lvl}>`;
    }
    case "blockquote":
      return `<blockquote>${inner(node, o)}</blockquote>`;
    case "attributedQuote":
      return `<figure class="quote"><blockquote>${inner(node, o)}</blockquote>${node.attrs?.attribution ? `<figcaption>— ${esc(String(node.attrs.attribution))}</figcaption>` : ""}</figure>`;
    case "bulletList":
      return `<ul>${inner(node, o)}</ul>`;
    case "orderedList":
      return `<ol>${inner(node, o)}</ol>`;
    case "listItem":
      return `<li>${inner(node, o)}</li>`;
    case "horizontalRule":
      return hr;
    case "codeBlock":
      return `<pre><code>${esc((node.content ?? []).map((c) => c.text ?? "").join(""))}</code></pre>`;
    case "image": {
      const src = safeSrc(node.attrs?.src);
      if (!src || !o.images) return "";
      return `<img src="${esc(abs(src))}" alt="${esc(String(node.attrs?.alt ?? ""))}"${o.xhtml ? "/" : ""}>`;
    }
    case "mediaBlock": {
      const src = safeSrc(node.attrs?.src);
      if (!src || !o.images || !String(node.attrs?.mime ?? "image").startsWith("image")) return "";
      const cap = node.attrs?.caption ? `<figcaption>${esc(String(node.attrs.caption))}</figcaption>` : "";
      return `<figure><img src="${esc(abs(src))}" alt=""${o.xhtml ? "/" : ""}>${cap}</figure>`;
    }
    case "table":
      return `<table><tbody>${inner(node, o)}</tbody></table>`;
    case "tableRow":
      return `<tr>${inner(node, o)}</tr>`;
    case "tableHeader":
    case "tableCell": {
      const tag = node.type === "tableHeader" ? "th" : "td";
      const cs = Number(node.attrs?.colspan ?? 1);
      const rs = Number(node.attrs?.rowspan ?? 1);
      const span = `${cs > 1 ? ` colspan="${cs}"` : ""}${rs > 1 ? ` rowspan="${rs}"` : ""}`;
      return `<${tag}${span}>${inner(node, o)}</${tag}>`;
    }
    case "text":
    case "mention":
    case "hardBreak":
      return inlineHtml(node, o);
    case "docEmbed": {
      // Chats are frozen into the node when a chapter is published or exported (attrs.chat); other embeds are skipped.
      if (!node.attrs?.chat) return "";
      const data = normalizeChat(node.attrs.chat);
      return `<div class="chat"><p class="chat-title"><strong>${esc(data.settings.name)}</strong></p>${chatTranscript(data).map((l) => `<p class="chat-line">${esc(l)}</p>`).join("")}</div>`;
    }
    default:
      // toolBlock / secretBlock and unknown nodes are not part of a manuscript export.
      return "";
  }
}

// ─── React (reader) ─────────────────────────────────────────────────────────

export interface ViewOptions {
  /** card id → URL (published wiki); cards without a link render as plain highlighted names. */
  cardLinks?: Record<string, string>;
  /** Show per-paragraph audio buttons. */
  audio?: boolean;
  /** Animate text effects (typewriter waits until the text scrolls into view). */
  animate?: boolean;
}

export function TiptapView({ doc, ...opts }: { doc: TiptapJSON | null | undefined } & ViewOptions) {
  return <>{(doc?.content ?? []).map((n, i) => <Block key={i} node={n} o={opts} />)}</>;
}

function Inline({ nodes, o }: { nodes: TiptapJSON[] | undefined; o: ViewOptions }) {
  return (
    <>
      {(nodes ?? []).map((n, i) => {
        if (n.type === "hardBreak") return <br key={i} />;
        if (n.type === "mention") {
          const id = String(n.attrs?.id ?? "");
          const label = String(n.attrs?.label ?? "");
          const href = o.cardLinks?.[id];
          return href ? (
            <a key={i} href={href} className="qr-mention" target="_blank" rel="noreferrer">
              {label}
            </a>
          ) : (
            <span key={i} className="qr-mention">
              {label}
            </span>
          );
        }
        if (n.type === "image") return <Block key={i} node={n} o={o} />;
        if (n.type !== "text") return null;
        const marks = (n.marks ?? []) as Mark[];
        if (marks.some((m) => m.type === "hiddenText")) return null;
        const fx = marks.find((m) => m.type === "textEffect")?.attrs?.effect;
        let el: ReactNode = fx && FX.has(fx) ? <FxText effect={fx} text={n.text ?? ""} animate={o.animate !== false} /> : n.text;
        for (const m of [...marks].reverse()) {
          if (m.type === "bold") el = <strong>{el}</strong>;
          else if (m.type === "italic") el = <em>{el}</em>;
          else if (m.type === "strike") el = <s>{el}</s>;
          else if (m.type === "underline") el = <u>{el}</u>;
          else if (m.type === "code") el = <code>{el}</code>;
          else if (m.type === "highlight") el = <mark style={m.attrs?.color ? { background: m.attrs.color } : undefined}>{el}</mark>;
          else if (m.type === "spoiler") el = <Spoiler>{el}</Spoiler>;
          else if (m.type === "link") {
            const href = safeHref(m.attrs?.href);
            if (href) el = <a href={href} target={href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">{el}</a>;
          }
        }
        return <Fragment key={i}>{el}</Fragment>;
      })}
    </>
  );
}

function Block({ node, o }: { node: TiptapJSON; o: ViewOptions }): ReactNode {
  const kids = (node.content ?? []).map((c, i) => <Block key={i} node={c} o={o} />);
  const style = align(node) ? { textAlign: align(node) } : undefined;
  const audio = o.audio && typeof node.attrs?.audio === "string" ? safeSrc(node.attrs.audio) : null;
  switch (node.type) {
    case "paragraph":
      return (
        <p style={style} className={cn(audio && "qr-has-audio")}>
          {audio && <AudioButton src={audio} className="qr-audio-btn" />}
          <Inline nodes={node.content} o={o} />
        </p>
      );
    case "heading": {
      const lvl = Math.min(4, Math.max(2, Number(node.attrs?.level ?? 1) + 1));
      const H = `h${lvl}` as "h2" | "h3" | "h4";
      return (
        <H style={style} className={cn(audio && "qr-has-audio")}>
          {audio && <AudioButton src={audio} className="qr-audio-btn" />}
          <Inline nodes={node.content} o={o} />
        </H>
      );
    }
    case "blockquote":
      return <blockquote>{kids}</blockquote>;
    case "attributedQuote":
      return (
        <figure className="qr-quote">
          <blockquote>{kids}</blockquote>
          {node.attrs?.attribution && <figcaption>— {String(node.attrs.attribution)}</figcaption>}
        </figure>
      );
    case "bulletList":
      return <ul>{kids}</ul>;
    case "orderedList":
      return <ol start={node.attrs?.start ?? undefined}>{kids}</ol>;
    case "listItem":
      return <li>{kids}</li>;
    case "horizontalRule":
      return <hr />;
    case "codeBlock":
      return (
        <pre>
          <code>{(node.content ?? []).map((c) => c.text ?? "").join("")}</code>
        </pre>
      );
    case "image": {
      const src = safeSrc(node.attrs?.src);
      return src ? <img src={src} alt={String(node.attrs?.alt ?? "")} loading="lazy" /> : null;
    }
    case "mediaBlock": {
      const src = safeSrc(node.attrs?.src);
      if (!src) return null;
      const mime = String(node.attrs?.mime ?? "image/png");
      return (
        <figure>
          {mime.startsWith("audio") ? <audio src={src} controls className="w-full" /> : mime.startsWith("video") ? <video src={src} controls className="w-full rounded-lg" /> : <img src={src} alt="" loading="lazy" />}
          {node.attrs?.caption && <figcaption>{String(node.attrs.caption)}</figcaption>}
        </figure>
      );
    }
    case "table":
      return (
        <div className="qr-table">
          <table>
            <tbody>{kids}</tbody>
          </table>
        </div>
      );
    case "tableRow":
      return <tr>{kids}</tr>;
    case "tableHeader":
    case "tableCell": {
      const cs = Number(node.attrs?.colspan ?? 1);
      const Cell = node.type === "tableHeader" ? "th" : "td";
      return <Cell colSpan={cs > 1 ? cs : undefined}>{kids}</Cell>;
    }
    case "text":
    case "mention":
    case "hardBreak":
      return <Inline nodes={[node]} o={o} />;
    case "docEmbed": {
      if (!node.attrs?.chat) return null;
      const data = normalizeChat(node.attrs.chat);
      return (
        <div className="qr-chat">
          <ChatView
            data={data}
            frame
            height={data.settings.skin === "server" ? 520 : 620}
            resolve={(m) => ({ name: m.name, avatarUrl: safeSrc(m.avatarUrl), href: m.cardId ? o.cardLinks?.[m.cardId] : null })}
            renderLink={(href, children) => (
              <a href={href} target="_blank" rel="noreferrer">
                {children}
              </a>
            )}
          />
        </div>
      );
    }
    default:
      return null;
  }
}

// ─── Reader bits ────────────────────────────────────────────────────────────

function Spoiler({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={() => setOpen(true)}
      onKeyDown={(e) => e.key === "Enter" && setOpen(true)}
      className={cn("tl-spoiler", open && "revealed")}
    >
      {children}
    </span>
  );
}

/** Splits text into per-letter spans (words kept unbroken) with staggered animation. */
function Letters({ text, effect }: { text: string; effect: "wave" | "shake" }) {
  let i = 0;
  return (
    <span className={`qr-fx-${effect}`} aria-label={text}>
      {text.split(/(\s+)/).map((word, w) =>
        /^\s+$/.test(word) ? (
          word
        ) : (
          <span key={w} className="inline-block whitespace-nowrap" aria-hidden>
            {[...word].map((ch, k) => {
              const delay = effect === "wave" ? `${(i++ * 0.07) % 1.6}s` : `${((i++ * 37) % 100) / 300}s`;
              return (
                <span key={k} className={`tl-fx-${effect}`} style={{ animationDelay: delay }}>
                  {ch}
                </span>
              );
            })}
          </span>
        ),
      )}
    </span>
  );
}

function Typewriter({ text }: { text: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [shown, setShown] = useState(text.length);
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    setShown(0);
    let timer: ReturnType<typeof setInterval> | null = null;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting || timer) return;
        timer = setInterval(() => {
          setShown((n) => {
            if (n >= text.length) {
              if (timer) clearInterval(timer);
              return n;
            }
            return n + 1;
          });
        }, Math.max(18, Math.min(60, 1800 / Math.max(1, text.length))));
        io.disconnect();
      },
      { threshold: 0.6 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      if (timer) clearInterval(timer);
    };
  }, [text]);
  return (
    <span ref={ref} className="tl-fx-typewriter" aria-label={text}>
      <span aria-hidden>{text.slice(0, shown)}</span>
      {shown < text.length && <span className="qr-caret" aria-hidden />}
      <span aria-hidden className="opacity-0">
        {text.slice(shown)}
      </span>
    </span>
  );
}

export function FxText({ effect, text, animate = true }: { effect: string; text: string; animate?: boolean }) {
  if (!animate) return <span className={`tl-fx-${effect}`}>{text}</span>;
  if (effect === "wave" || effect === "shake") return <Letters text={text} effect={effect} />;
  if (effect === "typewriter") return <Typewriter text={text} />;
  return <span className={`tl-fx-${effect}`}>{text}</span>;
}

// One paragraph plays at a time.
let playing: { audio: HTMLAudioElement; stop: () => void } | null = null;

export function AudioButton({ src, className, label = "paragraph audio" }: { src: string; className?: string; label?: string }) {
  const [on, setOn] = useState(false);
  const audio = useRef<HTMLAudioElement | null>(null);
  useEffect(
    () => () => {
      audio.current?.pause();
    },
    [],
  );
  const toggle = () => {
    if (!audio.current) {
      audio.current = new Audio(src);
      audio.current.onended = () => setOn(false);
    }
    if (on) {
      audio.current.pause();
      setOn(false);
      return;
    }
    if (playing && playing.audio !== audio.current) playing.stop();
    const a = audio.current;
    playing = { audio: a, stop: () => (a.pause(), setOn(false)) };
    a.play().then(() => setOn(true), () => setOn(false));
  };
  return (
    <button type="button" onClick={toggle} aria-label={on ? `Pause ${label}` : `Play ${label}`} className={className}>
      <Icon name={on ? "pause" : "volume-2"} size={13} />
    </button>
  );
}
