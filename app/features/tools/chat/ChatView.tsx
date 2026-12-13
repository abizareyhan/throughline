// Chat renderer: messenger, server and feed skins over plain ChatData, inside an optional device frame.
// No workspace dependency — the editor, the wiki, the Manuscript reader and public tool pages share it.
import { useMemo, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { FeedView } from "./FeedView";
import { paletteFor, paletteVars } from "./looks";
import { MessengerView } from "./MessengerView";
import type { ChatEditHooks, Ctx, ResolvedMember } from "./parts";
import { ServerView } from "./ServerView";
import { nameColor, type ChatData, type ChatMember } from "./types";

export { ChatAvatar } from "./parts";
export type { ChatEditHooks, ComposerCtx, ResolvedMember } from "./parts";

export interface ChatViewProps {
  data: ChatData;
  resolve?: (m: ChatMember) => ResolvedMember;
  /** Phone chrome (messenger, feed) or a window (server). */
  frame?: boolean;
  /** Height of the view (it scrolls inside). Default: fill the parent; 640 with a frame. */
  height?: number | string;
  edit?: ChatEditHooks;
  renderLink?: (href: string, children: ReactNode) => ReactNode;
  /** Server skin: controlled channel. */
  channelId?: string | null;
  onChannel?: (id: string) => void;
  className?: string;
}

export function ChatView(p: ChatViewProps) {
  const { data } = p;
  const s = data.settings;
  const skin = s.skin;
  const pal = paletteFor(s, skin);
  const members = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members]);
  const byId = useMemo(() => new Map(data.messages.map((m) => [m.id, m])), [data.messages]);
  const ctx: Ctx = {
    data,
    pal,
    members,
    byId,
    edit: p.edit,
    povId: s.povId,
    R: (id) => {
      const m = id ? members.get(id) : undefined;
      if (!m) return { name: id ? "Unknown" : "", avatarUrl: null, color: "var(--ch-muted)", member: null };
      const r = p.resolve ? p.resolve(m) : { name: m.name, avatarUrl: m.avatarUrl ?? null };
      return { ...r, avatarUrl: r.avatarUrl ?? m.avatarUrl ?? null, color: nameColor({ color: m.color, name: r.name }, pal.mode), member: m };
    },
    link: (href, children) => (href && p.renderLink ? p.renderLink(href, children) : children),
  };
  const style = paletteVars(pal);
  const body =
    skin === "server" ? <ServerView ctx={ctx} channelId={p.channelId} onChannel={p.onChannel} /> : skin === "feed" ? <FeedView ctx={ctx} /> : <MessengerView ctx={ctx} />;

  if (!p.frame)
    return (
      <div className={cn("flex h-full min-h-0 flex-col overflow-hidden bg-[var(--ch-bg)]", p.className)} style={{ ...style, height: p.height }}>
        {body}
      </div>
    );
  const height = p.height ?? 640;
  if (skin === "server")
    return (
      <div className={cn("flex flex-col overflow-hidden rounded-xl border border-black/40 shadow-2xl", p.className)} style={{ ...style, height }}>
        <div className="flex h-6 shrink-0 items-center gap-1.5 bg-[var(--ch-rail)] px-2.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[#ff5f57]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#febc2e]" />
          <span className="h-2.5 w-2.5 rounded-full bg-[#28c840]" />
          <span className="flex-1 text-center text-[11px] text-[var(--ch-muted)]">{s.name}</span>
        </div>
        <div className="flex min-h-0 flex-1 flex-col bg-[var(--ch-bg)]">{body}</div>
      </div>
    );
  const video = skin === "feed" && (s.feedLayout ?? "photo") === "video" && !s.profileId;
  const battery = Math.max(0, Math.min(100, s.battery ?? 82));
  return (
    <div className={cn("mx-auto w-full max-w-[390px] rounded-[2.6rem] bg-[#09090b] p-[9px] shadow-2xl ring-1 ring-white/10", p.className)} style={{ height }}>
      <div className="relative flex h-full flex-col overflow-hidden rounded-[2.05rem] bg-[var(--ch-bg)]" style={style}>
        <div className={cn("flex h-8 shrink-0 items-center justify-between px-7 pt-1 text-[12px] font-semibold", video ? "bg-black text-white" : "bg-[var(--ch-panel)]")}>
          <span>{s.clock || "9:41"}</span>
          <span className="absolute left-1/2 top-2 h-[18px] w-[76px] -translate-x-1/2 rounded-full bg-black" />
          <span className="flex items-center gap-1">
            <Icon name="signal" size={12} />
            <Icon name="wifi" size={12} />
            <span className="relative ml-0.5 flex h-[11px] w-[22px] items-center rounded-[3px] border border-current/50 p-[1.5px]">
              <span className={cn("h-full rounded-[1.5px]", battery <= 20 ? "bg-rose-500" : "bg-current")} style={{ width: `${battery}%` }} />
              <span className="absolute top-1/2 -right-[3px] h-1 w-[2px] -translate-y-1/2 rounded-r bg-current/50" />
            </span>
          </span>
        </div>
        {body}
      </div>
    </div>
  );
}
