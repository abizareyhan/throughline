// Shared building blocks of the chat skins: context, avatars, rich text, media and attachments.
// Data-only and SSR-safe (no workspace imports).
import { Fragment, useState, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import type { Palette } from "./looks";
import { ASPECTS, hueOf, type ChatAttach, type ChatData, type ChatMedia, type ChatMember, type ChatMessage, type ChatSkin, type MediaAspect, type Presence } from "./types";

export interface ResolvedMember {
  name: string;
  avatarUrl: string | null;
  href?: string | null;
}

export interface ComposerCtx {
  skin: ChatSkin;
  channelId: string | null;
  /** Feed: the post being commented on. */
  parentId: string | null;
  placeholder: string;
  compact?: boolean;
}

export interface ChatEditHooks {
  /** The input bar for a skin / post. */
  composer?: (ctx: ComposerCtx) => ReactNode;
  /** Hover toolbar for a message. */
  actions?: (m: ChatMessage, skin: ChatSkin) => ReactNode;
  /** Inline editor shown instead of the message text (null = not editing). */
  editing?: (m: ChatMessage) => ReactNode | null;
  onLike?: (m: ChatMessage) => void;
  /** Member acting in the editor: whose likes/reactions show as "mine". */
  actorId?: string | null;
  /** Click to select (inspector), double-click to edit the text. */
  selectedId?: string | null;
  onSelect?: (id: string | null) => void;
  onEditText?: (id: string) => void;
  /** Click a member (avatar / name) to edit them. */
  onSelectMember?: (id: string) => void;
}

export interface ResolvedWho extends ResolvedMember {
  color: string;
  member: ChatMember | null;
}

export interface Ctx {
  data: ChatData;
  pal: Palette;
  members: Map<string, ChatMember>;
  R: (id: string | null | undefined) => ResolvedWho;
  edit?: ChatEditHooks;
  povId: string | null;
  link: (href: string | null | undefined, children: ReactNode) => ReactNode;
  byId: Map<string, ChatMessage>;
}

const NO_SELECT = "button,a,input,textarea,select,video,audio,label,[data-noselect]";

/** Click → select in the inspector, double-click → edit the text; plus the selection outline. */
export function selectable(ctx: Ctx, m: ChatMessage, className?: string) {
  const e = ctx.edit;
  if (!e?.onSelect) return { className };
  return {
    className: cn(className, "cursor-pointer", e.selectedId === m.id && "outline-2 outline-offset-2 outline-[var(--ch-accent)]"),
    onClick: (ev: React.MouseEvent) => {
      if ((ev.target as HTMLElement).closest(NO_SELECT)) return;
      ev.stopPropagation();
      e.onSelect!(m.id);
    },
    onDoubleClick: (ev: React.MouseEvent) => {
      if ((ev.target as HTMLElement).closest(NO_SELECT)) return;
      ev.stopPropagation();
      e.onEditText?.(m.id);
    },
  };
}

/** A member name that opens the member inspector in the editor (or links to its card when published). */
export function MemberName({ ctx, who, className, children }: { ctx: Ctx; who: ResolvedWho; className?: string; children?: ReactNode }) {
  const label = children ?? who.name;
  if (ctx.edit?.onSelectMember && who.member)
    return (
      <span role="button" tabIndex={-1} data-noselect="" onClick={() => ctx.edit!.onSelectMember!(who.member!.id)} className={cn("cursor-pointer hover:underline", className)}>
        {label}
      </span>
    );
  return <span className={className}>{ctx.link(who.href, label)}</span>;
}

// ─── Avatars & badges ───────────────────────────────────────────────────────

export const PRESENCE_COLOR: Record<Presence, string> = { online: "#23a55a", idle: "#f0b232", dnd: "#f23f43", offline: "#80848e" };

export function ChatAvatar({
  name,
  url,
  size = 32,
  className,
  presence,
  story,
}: {
  name: string;
  url?: string | null;
  size?: number;
  className?: string;
  presence?: Presence | null;
  story?: boolean;
}) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase())
      .join("") || "?";
  const h = hueOf(name || "?");
  let el: ReactNode = url ? (
    <img src={url} alt="" className={cn("max-w-none shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size, minWidth: size }} />
  ) : (
    <span
      className={cn("grid shrink-0 place-items-center rounded-full font-semibold text-white", className)}
      data-avatar=""
      style={{ width: size, height: size, fontSize: Math.max(8, size * 0.38), background: `linear-gradient(135deg, hsl(${h} 45% 48%), hsl(${(h + 40) % 360} 40% 28%))` }}
    >
      {initials}
    </span>
  );
  if (presence)
    el = (
      <span className="relative inline-flex shrink-0">
        {el}
        <span
          className="absolute -right-0.5 -bottom-0.5 rounded-full border-[2.5px] border-[var(--ch-sidebar,var(--ch-panel))]"
          style={{ width: Math.max(9, size * 0.36), height: Math.max(9, size * 0.36), background: PRESENCE_COLOR[presence] }}
        />
      </span>
    );
  if (story)
    el = (
      <span className="inline-flex shrink-0 rounded-full bg-gradient-to-tr from-amber-400 via-rose-500 to-fuchsia-600 p-[2px]">
        <span className="inline-flex rounded-full bg-[var(--ch-panel)] p-[2px]">{el}</span>
      </span>
    );
  return el;
}

export function Verified({ size = 14 }: { size?: number }) {
  return <Icon name="badge-check" size={size} className="inline shrink-0 fill-[var(--ch-accent)] text-[var(--ch-panel)]" />;
}

export function BotTag() {
  return <span className="rounded-[3px] bg-[var(--ch-accent)] px-1 text-[9px] leading-[14px] font-bold text-white">BOT</span>;
}

/** Name + verified + bot badges. */
export function NameLine({ ctx, who, handle, className }: { ctx: Ctx; who: ResolvedWho; handle?: boolean; className?: string }) {
  const m = who.member;
  return (
    <span className={cn("inline-flex min-w-0 items-center gap-1", className)}>
      <MemberName ctx={ctx} who={who} className="truncate">
        {handle && m?.handle ? m.handle.replace(/^@/, "") : who.name}
      </MemberName>
      {m?.verified && <Verified />}
      {m?.bot && <BotTag />}
    </span>
  );
}

// ─── Rich text ──────────────────────────────────────────────────────────────

const TOKEN = /(\|\|[^|]+\|\||\*\*[^*]+\*\*|~~[^~]+~~|`[^`\n]+`|(?<![\p{L}\p{N}])_[^_\n]+_(?![\p{L}\p{N}])|@[\p{L}\p{N}_.-]*[\p{L}\p{N}_]|#[\p{L}\p{N}_]+|https?:\/\/[^\s]+)/gu;

function Spoiler({ children }: { children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <span
      data-noselect=""
      onClick={() => setOpen(true)}
      className={cn("rounded px-0.5 transition", open ? "bg-black/15" : "cursor-pointer bg-current [&>*]:invisible")}
    >
      <span className={open ? "" : "invisible"}>{children}</span>
    </span>
  );
}

function inline(text: string, hashtags: boolean) {
  const out: ReactNode[] = [];
  let last = 0;
  let k = 0;
  for (const m of text.matchAll(TOKEN)) {
    const t = m[0];
    const i = m.index ?? 0;
    if (i > last) out.push(text.slice(last, i));
    if (t.startsWith("||")) out.push(<Spoiler key={k++}>{t.slice(2, -2)}</Spoiler>);
    else if (t.startsWith("**")) out.push(<strong key={k++}>{t.slice(2, -2)}</strong>);
    else if (t.startsWith("~~")) out.push(<s key={k++}>{t.slice(2, -2)}</s>);
    else if (t.startsWith("`")) out.push(<code key={k++} className="rounded bg-black/20 px-1 font-mono text-[0.88em]">{t.slice(1, -1)}</code>);
    else if (t.startsWith("_")) out.push(<em key={k++}>{t.slice(1, -1)}</em>);
    else if (t.startsWith("@") || (t.startsWith("#") && hashtags))
      out.push(
        <span key={k++} className="font-medium text-[var(--ch-link,var(--ch-accent))]">
          {t}
        </span>,
      );
    else if (t.startsWith("#")) out.push(t);
    else
      out.push(
        <span key={k++} className="break-all text-[var(--ch-link,var(--ch-accent))] underline decoration-1 underline-offset-2">
          {t.replace(/^https?:\/\//, "")}
        </span>,
      );
    last = i + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

/** **bold**, _italic_, ~~strike~~, `code`, ```blocks```, ||spoilers||, @mentions, #tags and links. */
export function RichText({ text, hashtags = true }: { text: string; hashtags?: boolean }) {
  const parts = text.split("```");
  return (
    <>
      {parts.map((p, i) =>
        i % 2 ? (
          <code key={i} className="my-1 block overflow-x-auto rounded-md bg-black/25 px-2 py-1.5 font-mono text-[12px] whitespace-pre">
            {p.replace(/^\n/, "")}
          </code>
        ) : (
          <Fragment key={i}>{inline(p, hashtags)}</Fragment>
        ),
      )}
    </>
  );
}

// ─── Media ──────────────────────────────────────────────────────────────────

export const aspectRatio = (a?: MediaAspect) => ASPECTS.find((x) => x.value === a)?.ratio || undefined;

export function MediaItem({ item, className, autoPlay }: { item: Pick<ChatMedia, "src" | "mime">; className?: string; autoPlay?: boolean }) {
  if (item.mime?.startsWith("video"))
    return <video src={item.src} className={className} muted playsInline preload="metadata" loop autoPlay={autoPlay} controls={!autoPlay} />;
  if (item.mime?.startsWith("audio")) return <audio src={item.src} controls className="w-full min-w-[220px]" />;
  return <img src={item.src} alt="" loading="lazy" className={className} />;
}

/** Photos in a message: 1 big, 2 side by side, 3 = one tall + two, 4+ = a 2×2 grid with "+N". */
export function MediaGrid({ items, className }: { items: ChatMedia[]; className?: string }) {
  if (!items.length) return null;
  const shown = items.slice(0, 4);
  const more = items.length - shown.length;
  if (shown.length === 1)
    return (
      <div className={cn("overflow-hidden", className)}>
        <MediaItem item={shown[0]} className="max-h-80 w-full object-cover" />
      </div>
    );
  return (
    <div className={cn("grid grid-cols-2 gap-0.5 overflow-hidden", className)}>
      {shown.map((it, i) => (
        <div key={it.id ?? i} className={cn("relative overflow-hidden bg-black/20", shown.length === 3 && i === 0 ? "row-span-2" : "aspect-square")}>
          <MediaItem item={it} className="h-full w-full object-cover" />
          {more > 0 && i === shown.length - 1 && <span className="absolute inset-0 grid place-items-center bg-black/55 text-2xl font-semibold text-white">+{more}</span>}
        </div>
      ))}
    </div>
  );
}

/** Feed carousel with dots and a "2/5" counter. */
export function Carousel({ items, aspect, className }: { items: ChatMedia[]; aspect?: MediaAspect; className?: string }) {
  const [i, setI] = useState(0);
  if (!items.length) return null;
  const at = Math.min(i, items.length - 1);
  // One photo without a chosen shape keeps its own proportions; a carousel is square unless set.
  const natural = (!aspect && items.length === 1) || aspect === "auto";
  return (
    <div className={cn("relative overflow-hidden bg-black", className)} style={natural ? undefined : { aspectRatio: aspectRatio(aspect) ?? "1 / 1" }}>
      <MediaItem item={items[at]} className={natural ? "block max-h-[560px] w-full object-cover" : "h-full w-full object-cover"} />
      {items.length > 1 && (
        <>
          <span className="absolute top-3 right-3 rounded-full bg-black/60 px-2 py-0.5 text-[11px] font-medium text-white">
            {at + 1}/{items.length}
          </span>
          {at > 0 && (
            <button type="button" aria-label="Previous" onClick={() => setI(at - 1)} className="absolute top-1/2 left-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-black shadow">
              <Icon name="chevron-left" size={16} />
            </button>
          )}
          {at < items.length - 1 && (
            <button type="button" aria-label="Next" onClick={() => setI(at + 1)} className="absolute top-1/2 right-2 grid h-7 w-7 -translate-y-1/2 place-items-center rounded-full bg-white/85 text-black shadow">
              <Icon name="chevron-right" size={16} />
            </button>
          )}
          <span className="absolute bottom-2.5 left-1/2 flex -translate-x-1/2 gap-1">
            {items.map((_, k) => (
              <span key={k} className={cn("h-1.5 w-1.5 rounded-full", k === at ? "bg-white" : "bg-white/45")} />
            ))}
          </span>
        </>
      )}
    </div>
  );
}

// ─── Attachments ────────────────────────────────────────────────────────────

export function Waveform({ seed, bars = 30, played = 0.3 }: { seed: string; bars?: number; played?: number }) {
  return (
    <span className="flex h-6 items-center gap-[2px]">
      {Array.from({ length: bars }, (_, i) => {
        const h = 20 + (hueOf(`${seed}:${i}`) % 80);
        return <span key={i} className={cn("w-[3px] rounded-full bg-current", i / bars > played && "opacity-40")} style={{ height: `${h}%` }} />;
      })}
    </span>
  );
}

const EXT_COLOR: Record<string, string> = { PDF: "#e5484d", DOC: "#2b6cb0", DOCX: "#2b6cb0", XLS: "#1d8f5b", XLSX: "#1d8f5b", PPT: "#d9622b", ZIP: "#8b6f47", MP3: "#9b59b6", PNG: "#0f9d9a", JPG: "#0f9d9a", TXT: "#6b7280" };

function MapTile() {
  return (
    <svg viewBox="0 0 240 120" className="block h-[120px] w-full" aria-hidden>
      <rect width="240" height="120" fill="#e7e3d8" />
      <path d="M0 84 Q60 70 110 88 T240 72" stroke="#a9d3e8" strokeWidth="14" fill="none" />
      <path d="M-5 30 L245 44 M40 -5 L64 125 M150 -5 L132 125 M190 -5 L214 125" stroke="#ffffff" strokeWidth="6" />
      <path d="M-5 60 L245 22" stroke="#f6d78b" strokeWidth="5" />
      <rect x="72" y="8" width="44" height="26" rx="3" fill="#d6e8c8" />
      <rect x="160" y="52" width="34" height="18" rx="3" fill="#d6e8c8" />
      <g transform="translate(120 56)">
        <path d="M0 -20c-8 0-13 6-13 12 0 9 13 20 13 20s13-11 13-20c0-6-5-12-13-12z" fill="#ea4335" />
        <circle cy="-8" r="4.5" fill="#fff" />
      </g>
    </svg>
  );
}

/** Voice note, file, location, link preview (server: embed), call, poll and contact card. */
export function AttachView({ a, seed, skin, className }: { a: ChatAttach; seed: string; skin?: ChatSkin; className?: string }) {
  switch (a.type) {
    case "voice":
      return (
        <div className={cn("flex min-w-[220px] items-center gap-2.5 py-0.5", className)}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-[color-mix(in_oklab,currentColor_16%,transparent)]">
            <Icon name="play" size={15} className="ml-0.5 fill-current" />
          </span>
          <span className="min-w-0 flex-1">
            <Waveform seed={seed} />
            <span className="block text-[11px] opacity-70">{a.duration || "0:10"}</span>
          </span>
          <Icon name="mic" size={14} className="opacity-60" />
        </div>
      );
    case "file": {
      const ext = (a.title ?? "").split(".").pop()?.toUpperCase().slice(0, 4) || "FILE";
      return (
        <div className={cn("flex min-w-[220px] items-center gap-3 rounded-lg bg-black/10 p-2.5", className)}>
          <span className="grid h-10 w-8 shrink-0 place-items-center rounded-md text-[9px] font-bold text-white" style={{ background: EXT_COLOR[ext] ?? "#6b7280" }}>
            {ext}
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-[13px] font-medium">{a.title || "file"}</span>
            <span className="block text-[11px] opacity-70">{[a.subtitle, ext].filter(Boolean).join(" · ")}</span>
          </span>
          <Icon name="download" size={16} className="opacity-60" />
        </div>
      );
    }
    case "location":
      return (
        <div className={cn("w-[240px] overflow-hidden rounded-lg bg-black/10", className)}>
          <MapTile />
          <div className="px-2.5 py-2">
            <div className="text-[13px] font-semibold">{a.title || "Location"}</div>
            {a.subtitle && <div className="text-[11px] opacity-70">{a.subtitle}</div>}
          </div>
        </div>
      );
    case "link":
      if (skin === "server")
        return (
          <div className={cn("mt-1 max-w-md rounded-[4px] border-l-4 bg-[var(--ch-panel)] p-3", className)} style={{ borderColor: a.color || "var(--ch-accent)" }}>
            {a.url && <div className="text-[11px] text-[var(--ch-muted)]">{a.url}</div>}
            <div className="mt-0.5 text-[14px] font-semibold text-[var(--ch-accent)]">{a.title}</div>
            {a.subtitle && <div className="mt-1 text-[13px] leading-snug">{a.subtitle}</div>}
            {a.image && <img src={a.image} alt="" className="mt-2 max-h-56 rounded-md object-cover" />}
          </div>
        );
      return (
        <div className={cn("w-[250px] max-w-full overflow-hidden rounded-lg bg-black/10", className)}>
          {a.image && <img src={a.image} alt="" className="aspect-[1.91/1] w-full object-cover" />}
          <div className="px-2.5 py-2">
            {a.url && <div className="text-[10px] tracking-wide uppercase opacity-60">{a.url.replace(/^https?:\/\//, "")}</div>}
            <div className="text-[13px] leading-snug font-semibold">{a.title}</div>
            {a.subtitle && <div className="line-clamp-2 text-[12px] opacity-75">{a.subtitle}</div>}
          </div>
        </div>
      );
    case "call": {
      const kind = a.callType === "video" ? "video" : "voice";
      return (
        <div className={cn("flex min-w-[200px] items-center gap-3 py-0.5", className)}>
          <span className={cn("grid h-10 w-10 shrink-0 place-items-center rounded-full", a.missed ? "bg-rose-500/20 text-rose-500" : "bg-[color-mix(in_oklab,currentColor_16%,transparent)]")}>
            <Icon name={a.missed ? (kind === "video" ? "video-off" : "phone-missed") : kind === "video" ? "video" : "phone"} size={17} />
          </span>
          <span>
            <span className="block text-[14px] font-medium">{a.missed ? `Missed ${kind} call` : `${kind === "video" ? "Video" : "Voice"} call`}</span>
            <span className="block text-[11px] opacity-70">{a.missed ? "Tap to call back" : a.duration || "No answer"}</span>
          </span>
        </div>
      );
    }
    case "poll": {
      const opts = a.options ?? [];
      const total = opts.reduce((n, o) => n + (o.votes || 0), 0);
      return (
        <div className={cn("min-w-[230px] py-0.5", className)}>
          <div className="text-[14px] font-semibold">{a.title || "Poll"}</div>
          <div className="mb-2 text-[11px] opacity-65">{a.subtitle || "Select one"}</div>
          {opts.map((o) => {
            const pct = total ? Math.round(((o.votes || 0) / total) * 100) : 0;
            return (
              <div key={o.id} className="mb-1.5">
                <div className="flex justify-between gap-3 text-[13px]">
                  <span>{o.text}</span>
                  <span className="opacity-70">{pct}%</span>
                </div>
                <div className="mt-0.5 h-1.5 overflow-hidden rounded-full bg-[color-mix(in_oklab,currentColor_15%,transparent)]">
                  <div className="h-full rounded-full bg-current opacity-80" style={{ width: `${pct}%` }} />
                </div>
              </div>
            );
          })}
          <div className="mt-1 text-[11px] opacity-65">
            {total} vote{total === 1 ? "" : "s"}
          </div>
        </div>
      );
    }
    case "contact":
      return (
        <div className={cn("min-w-[220px]", className)}>
          <div className="flex items-center gap-2.5 py-1">
            <ChatAvatar name={a.title || "?"} size={40} />
            <div className="min-w-0">
              <div className="truncate text-[14px] font-semibold">{a.title || "Contact"}</div>
              {a.subtitle && <div className="text-[12px] opacity-70">{a.subtitle}</div>}
            </div>
          </div>
          <div className="mt-1 border-t border-current/15 pt-1.5 text-center text-[13px] font-medium opacity-90">Message</div>
        </div>
      );
  }
}

export function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 px-1 py-1.5">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-1.5 w-1.5 animate-bounce rounded-full bg-current opacity-60" style={{ animationDelay: `${i * 0.15}s` }} />
      ))}
    </span>
  );
}

export function Day({ text }: { text: string }) {
  return (
    <span className="rounded-lg bg-[var(--ch-panel)] px-2.5 py-1 text-[11px] font-medium text-[var(--ch-muted)] shadow-sm">{text || "Today"}</span>
  );
}

export function Actions({ ctx, m, skin, className }: { ctx: Ctx; m: ChatMessage; skin: ChatSkin; className?: string }) {
  if (!ctx.edit?.actions) return null;
  return (
    <div data-noselect="" className={cn("opacity-0 transition group-hover/msg:opacity-100 focus-within:opacity-100", className)}>
      {ctx.edit.actions(m, skin)}
    </div>
  );
}
