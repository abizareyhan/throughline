// Messenger skin: a phone group chat — header, pinned banner, wallpaper, bubbles, typing dots.
import { useEffect, useRef, type CSSProperties } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { Actions, AttachView, ChatAvatar, Day, MediaGrid, MemberName, RichText, TypingDots, selectable, type Ctx } from "./parts";
import { ATTACH_TYPES, isJumbo, mediaOf, reactionList, visibleMessages, type ChatMessage } from "./types";

export function useAutoScroll(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const prev = useRef(-1);
  useEffect(() => {
    const el = ref.current;
    if (el && count > prev.current) el.scrollTop = el.scrollHeight;
    prev.current = count;
  }, [count]);
  return ref;
}

const MINE: CSSProperties = { background: "var(--ch-mine)", color: "var(--ch-mine-text)", "--ch-link": "inherit" } as CSSProperties;
const OTHER: CSSProperties = { background: "var(--ch-other)", color: "var(--ch-other-text)" };

export function MessengerView({ ctx }: { ctx: Ctx }) {
  const { data, R, povId, edit, pal } = ctx;
  const s = data.settings;
  const items = visibleMessages(data, "messenger");
  const people = data.members.filter((m) => !m.guest);
  const others = people.filter((m) => m.id !== povId);
  const group = people.length > 2;
  const typing = (s.typingIds ?? []).filter((id) => id !== povId && ctx.members.has(id));
  const scroll = useAutoScroll(items.length + typing.length);
  const other0 = others[0] ? R(others[0].id) : null;
  const title = group || !other0 ? s.name : other0.name;
  const subtitle =
    s.subtitle?.trim() ||
    (typing.length ? (group ? `${R(typing[0]).name.split(" ")[0]} is typing…` : "typing…") : group ? others.map((m) => R(m.id).name.split(" ")[0]).join(", ") : other0 ? "online" : "");
  const pinned = s.pinnedId ? ctx.byId.get(s.pinnedId) : undefined;
  const same = (a?: ChatMessage, b?: ChatMessage) => !!a && !!b && a.kind === "text" && b.kind === "text" && a.authorId === b.authorId;
  const tickRead = pal.mineText === "#ffffff" ? "#cde8ff" : "#34b7f1";

  return (
    <>
      <div className="flex h-14 shrink-0 items-center gap-2 border-b border-[var(--ch-line)] bg-[var(--ch-panel)] px-2">
        <span className="flex items-center text-[var(--ch-accent)]">
          <Icon name="chevron-left" size={24} />
          {!!s.unread && <span className="-ml-1 min-w-5 rounded-full bg-[var(--ch-accent)] px-1.5 text-center text-[11px] leading-5 font-semibold text-white">{s.unread > 99 ? "99+" : s.unread}</span>}
        </span>
        {s.avatarUrl || !group ? (
          <ChatAvatar name={title} url={s.avatarUrl ?? (group ? null : other0?.avatarUrl)} size={36} />
        ) : (
          <span className="relative h-9 w-9 shrink-0">
            {others.slice(0, 2).map((m, i) => (
              <ChatAvatar key={m.id} name={R(m.id).name} url={R(m.id).avatarUrl} size={25} className={cn("absolute ring-2 ring-[var(--ch-panel)]", i ? "right-0 bottom-0" : "top-0 left-0")} />
            ))}
          </span>
        )}
        <div className="min-w-0 flex-1 leading-tight">
          <div className="truncate text-[15px] font-semibold">{title}</div>
          {subtitle && <div className={cn("truncate text-[11.5px]", typing.length && !s.subtitle ? "text-[var(--ch-accent)]" : "text-[var(--ch-muted)]")}>{subtitle}</div>}
        </div>
        <Icon name="video" size={20} className="text-[var(--ch-accent)]" />
        <Icon name="phone" size={18} className="mr-1.5 ml-3.5 text-[var(--ch-accent)]" />
      </div>
      {pinned && (
        <div className="flex shrink-0 items-center gap-2 border-b border-[var(--ch-line)] bg-[var(--ch-panel)] px-3 py-1.5 text-[12px]">
          <span className="h-7 w-0.5 rounded-full bg-[var(--ch-accent)]" />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold text-[var(--ch-accent)]">Pinned message</div>
            <div className="truncate text-[var(--ch-muted)]">
              {pinned.text ||
                (pinned.attach?.type === "poll"
                  ? `📊 ${pinned.attach.title || "Poll"}`
                  : pinned.attach
                    ? (ATTACH_TYPES.find((a) => a.type === pinned.attach!.type)?.label ?? "Attachment")
                    : mediaOf(pinned).length
                      ? "📷 Photo"
                      : "Message")}
            </div>
          </div>
          <Icon name="pin" size={14} className="text-[var(--ch-muted)]" />
        </div>
      )}
      <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto px-2.5 py-3 [scrollbar-width:thin]" style={{ background: "var(--ch-wall)" }} onClick={() => edit?.onSelect?.(null)}>
        {items.length === 0 && !typing.length && <div className="grid h-full place-items-center text-xs text-[var(--ch-muted)]">No messages yet</div>}
        {items.map((m, i) => {
          if (m.kind === "day" || m.kind === "system") {
            const editing = edit?.editing?.(m);
            return (
              <div key={m.id} className="group/msg relative my-2.5 flex justify-center px-8">
                <div {...selectable(ctx, m, "rounded-lg")}>
                  {editing ? (
                    <div className="rounded-lg bg-[var(--ch-panel)] p-1.5 text-[12px] shadow">{editing}</div>
                  ) : m.kind === "day" ? (
                    <Day text={m.text} />
                  ) : (
                    <span className="block rounded-lg bg-[var(--ch-panel)]/80 px-2.5 py-1 text-center text-[11.5px] text-[var(--ch-muted)] shadow-sm">{m.text || "System message"}</span>
                  )}
                </div>
                <Actions ctx={ctx} m={m} skin="messenger" className="absolute top-1/2 right-0 -translate-y-1/2" />
              </div>
            );
          }
          const mine = !!povId && m.authorId === povId;
          const first = !same(items[i - 1], m);
          const last = !same(m, items[i + 1]);
          const who = R(m.authorId);
          const reply = m.replyToId ? ctx.byId.get(m.replyToId) : undefined;
          const reacts = reactionList(m);
          const total = reacts.reduce((n, [, c]) => n + c, 0);
          const media = m.deleted ? [] : mediaOf(m);
          const editing = edit?.editing?.(m);
          const jumbo = !editing && !m.deleted && !media.length && !m.attach && !reply && isJumbo(m.text);
          const mediaOnly = media.length > 0 && !m.text.trim() && !m.attach && !editing;
          const showMeta = (s.showTimes && !!m.time) || (mine && s.receipts && !m.deleted) || !!m.edited || !!m.starred;
          const meta = showMeta && (
            <span className={cn("inline-flex items-center gap-0.5 text-[10.5px] whitespace-nowrap", mediaOnly ? "text-white" : "opacity-70")}>
              {m.starred && <Icon name="star" size={10} className="fill-current" />}
              {m.edited && !m.deleted && <span>edited</span>}
              {s.showTimes && m.time && <span>{m.time}</span>}
              {mine && s.receipts && !m.deleted && (
                <Icon name={m.status === "sent" ? "check" : "check-check"} size={14} style={{ color: m.status === "read" || !m.status ? tickRead : undefined }} />
              )}
            </span>
          );
          return (
            <div key={m.id} className={cn("group/msg relative flex items-end gap-1.5", mine ? "flex-row-reverse" : "flex-row", first ? "mt-2" : "mt-0.5", total > 0 && "mb-4")}>
              {group &&
                !mine &&
                (last ? (
                  <span data-noselect="" onClick={() => who.member && edit?.onSelectMember?.(who.member.id)}>
                    <ChatAvatar name={who.name} url={who.avatarUrl} size={26} />
                  </span>
                ) : (
                  <span className="w-[26px] shrink-0" />
                ))}
              <div
                {...selectable(
                  ctx,
                  m,
                  cn(
                    "relative max-w-[78%] text-[14.5px] leading-snug",
                    jumbo ? "px-1" : "min-w-[64px] rounded-[18px] p-[3px] shadow-sm",
                    !jumbo && last && (mine ? "rounded-br-[6px]" : "rounded-bl-[6px]"),
                    m.hidden && "opacity-55",
                  ),
                )}
                style={jumbo ? undefined : mine ? MINE : OTHER}
              >
                {group && !mine && first && !jumbo && (
                  <div className="px-2 pt-0.5 text-[12.5px] font-semibold" style={{ color: who.color }}>
                    <MemberName ctx={ctx} who={who} />
                    {who.member?.guest && who.member.handle && <span className="ml-1.5 font-normal opacity-60">~{who.member.handle}</span>}
                  </div>
                )}
                {m.forwarded && (
                  <div className="flex items-center gap-1 px-2 pt-0.5 text-[11px] italic opacity-70">
                    <Icon name="forward" size={11} /> Forwarded
                  </div>
                )}
                {reply && (
                  <div className="mx-0 mb-0.5 rounded-[13px] border-l-[3px] px-2 py-1 text-[12px]" style={{ borderColor: R(reply.authorId).color, background: "color-mix(in oklab, currentColor 9%, transparent)" }}>
                    <div className="font-semibold" style={{ color: mine ? undefined : R(reply.authorId).color }}>
                      {reply.authorId && reply.authorId === povId ? "You" : R(reply.authorId).name || "Message"}
                    </div>
                    <div className="line-clamp-2 opacity-80">{reply.deleted ? "Deleted message" : reply.text || (mediaOf(reply).length ? "📷 Photo" : reply.attach ? "Attachment" : "")}</div>
                  </div>
                )}
                {media.length > 0 && (
                  <div className="relative">
                    <MediaGrid items={media} className="rounded-[15px]" />
                    {mediaOnly && meta && <span className="absolute right-2 bottom-1.5 rounded-full bg-black/45 px-1.5 py-0.5">{meta}</span>}
                  </div>
                )}
                {m.attach && !m.deleted && <AttachView a={m.attach} seed={m.id} className="px-1.5 pt-1" />}
                {!mediaOnly && (
                  <div className={cn(jumbo ? "" : "px-2 pt-0.5 pb-1")}>
                    {editing ?? (
                      <span className={cn("break-words whitespace-pre-wrap", jumbo && "block text-[44px] leading-tight")}>
                        {m.deleted ? (
                          <span className="italic opacity-70">
                            <Icon name="ban" size={12} className="mr-1 inline" />
                            {mine ? "You deleted this message" : "This message was deleted"}
                          </span>
                        ) : (
                          <RichText text={m.text} hashtags={false} />
                        )}
                      </span>
                    )}
                    {meta && !editing && <span className={cn(jumbo ? "block text-right text-[var(--ch-muted)]" : "float-right mt-1.5 ml-2 translate-y-0.5")}>{meta}</span>}
                  </div>
                )}
                {total > 0 && (
                  <span
                    className={cn(
                      "absolute -bottom-4 flex items-center gap-0.5 rounded-full border-2 border-[var(--ch-bg)] bg-[var(--ch-panel)] px-1.5 py-px text-[12px] text-[var(--ch-text)] shadow",
                      mine ? "right-2" : "left-2",
                    )}
                  >
                    {reacts.slice(0, 3).map(([e]) => (
                      <span key={e}>{e}</span>
                    ))}
                    {total > 1 && <span className="ml-0.5 text-[11px] text-[var(--ch-muted)]">{total}</span>}
                  </span>
                )}
                {/* Hover toolbar: just above the bubble, on its outer edge — never over this bubble's text. */}
                <Actions ctx={ctx} m={m} skin="messenger" className={cn("absolute bottom-full z-10 mb-1", mine ? "right-0" : "left-0")} />
              </div>
            </div>
          );
        })}
        {typing.map((id) => {
          const w = R(id);
          return (
            <div key={id} className="mt-2 flex items-end gap-1.5">
              {group && <ChatAvatar name={w.name} url={w.avatarUrl} size={26} />}
              <div className="rounded-[18px] rounded-bl-[6px] px-2.5 py-1 shadow-sm" style={OTHER}>
                <TypingDots />
              </div>
            </div>
          );
        })}
      </div>
      {edit?.composer?.({ skin: "messenger", channelId: null, parentId: null, placeholder: "Message" })}
    </>
  );
}
