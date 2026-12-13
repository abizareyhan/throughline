// Server skin: server rail, channel sidebar with categories, messages, member list by role.
import { useMemo, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useAutoScroll } from "./MessengerView";
import { Actions, AttachView, ChatAvatar, MediaGrid, MemberName, NameLine, RichText, TypingDots, selectable, type Ctx } from "./parts";
import { mediaOf, reactionList, visibleMessages, type ChatChannel, type ChatMember, type ChatMessage } from "./types";

const CHANNEL_ICON: Record<string, string> = { text: "hash", announce: "megaphone", voice: "volume-2" };

export function ServerView({ ctx, channelId, onChannel }: { ctx: Ctx; channelId?: string | null; onChannel?: (id: string) => void }) {
  const { data, R, edit, povId } = ctx;
  const s = data.settings;
  const [localChannel, setLocalChannel] = useState<string | null>(null);
  const channels: ChatChannel[] = data.channels.length ? data.channels : [{ id: "general", name: "general", sort: 0, type: "text" }];
  const textChannels = channels.filter((c) => c.type !== "voice");
  const active = textChannels.find((c) => c.id === (channelId ?? localChannel)) ?? textChannels[0] ?? channels[0];
  const choose = (id: string) => (onChannel ? onChannel(id) : setLocalChannel(id));
  const items = visibleMessages({ ...data, channels }, "server", active.id);
  const typing = (s.typingIds ?? []).filter((id) => id !== povId && ctx.members.has(id));
  const scroll = useAutoScroll(items.length + typing.length);
  const categories = useMemo(() => {
    const out: Array<[string, ChatChannel[]]> = [];
    for (const c of channels) {
      const cat = c.category?.trim() || (c.type === "voice" ? "Voice channels" : "Text channels");
      const hit = out.find(([k]) => k === cat);
      if (hit) hit[1].push(c);
      else out.push([cat, [c]]);
    }
    return out;
  }, [channels]);
  const roster = useMemo(() => {
    const listed = data.members.filter((m) => !m.guest || m.bot);
    const groups: Array<[string, ChatMember[]]> = [];
    for (const m of listed) {
      const key = m.status === "offline" ? "Offline" : m.role?.trim() || "Members";
      const hit = groups.find(([k]) => k === key);
      if (hit) hit[1].push(m);
      else groups.push([key, [m]]);
    }
    return groups.sort(([a], [b]) => Number(a === "Offline") - Number(b === "Offline"));
  }, [data.members]);
  const pov = povId ? R(povId) : null;
  const povNames = pov ? [pov.name.split(" ")[0], pov.member?.handle?.replace(/^@/, "")].filter(Boolean).map((x) => x!.toLowerCase()) : [];
  const mentionsMe = (m: ChatMessage) => /@(everyone|here)\b/i.test(m.text) || povNames.some((n) => m.text.toLowerCase().includes(`@${n}`));
  const continues = (a?: ChatMessage, b?: ChatMessage) => !!a && !!b && a.kind === "text" && b.kind === "text" && a.authorId === b.authorId && !b.replyToId && !b.forwarded;

  return (
    <div className="@container flex min-h-0 flex-1">
      <nav className="hidden w-[62px] shrink-0 flex-col items-center gap-2 bg-[var(--ch-rail)] py-3 @[780px]:flex">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[var(--ch-accent)] text-white">
          <Icon name="messages-square" size={20} />
        </span>
        <span className="h-0.5 w-8 rounded-full bg-[var(--ch-line)]" />
        <span className="relative">
          <span className="absolute top-1/2 -left-3 h-9 w-1 -translate-y-1/2 rounded-r-full bg-[var(--ch-text)]" />
          <ChatAvatar name={s.name} url={s.avatarUrl} size={44} className="rounded-2xl" />
        </span>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--ch-panel-2)] text-emerald-500">
          <Icon name="plus" size={20} />
        </span>
        <span className="grid h-11 w-11 place-items-center rounded-full bg-[var(--ch-panel-2)] text-emerald-500">
          <Icon name="compass" size={20} />
        </span>
      </nav>
      <aside className="hidden w-52 shrink-0 flex-col @[560px]:flex" style={{ background: "var(--ch-sidebar)", color: "var(--ch-sidebar-text)" }}>
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-black/20 px-3 text-[14px] font-semibold" style={{ color: "var(--ch-text)" }}>
          <span className="truncate" style={{ color: "inherit" }}>
            {s.name}
          </span>
          <Icon name="chevron-down" size={15} className="ml-auto opacity-70" />
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-2 [scrollbar-width:thin]">
          {categories.map(([cat, list]) => (
            <div key={cat}>
              <div className="flex items-center gap-0.5 px-1 pt-4 pb-1 text-[11px] font-semibold tracking-wide uppercase opacity-80">
                <Icon name="chevron-down" size={11} /> {cat}
              </div>
              {list.map((c) => (
                <div key={c.id}>
                  <button
                    type="button"
                    onClick={() => c.type !== "voice" && choose(c.id)}
                    className={cn(
                      "relative flex h-8 w-full items-center gap-1.5 rounded-md px-2 text-left text-[14px]",
                      c.id === active.id ? "bg-black/15 font-medium" : "hover:bg-black/10",
                      (c.id === active.id || c.unread || c.mentions) && "font-semibold",
                    )}
                    style={c.id === active.id || c.unread || c.mentions ? { color: "var(--ch-text)" } : undefined}
                  >
                    {c.unread && c.id !== active.id && <span className="absolute top-1/2 -left-2 h-2 w-1 -translate-y-1/2 rounded-r-full bg-current" />}
                    <Icon name={CHANNEL_ICON[c.type ?? "text"]} size={17} className="shrink-0 opacity-70" />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    {!!c.mentions && <span className="min-w-4 rounded-full bg-[#f23f43] px-1 text-center text-[11px] leading-4 font-bold text-white">{c.mentions}</span>}
                  </button>
                  {c.type === "voice" &&
                    (c.voiceIds ?? [])
                      .filter((id) => ctx.members.has(id))
                      .map((id) => (
                        <div key={id} className="flex h-7 items-center gap-2 pl-8 text-[13px]">
                          <ChatAvatar name={R(id).name} url={R(id).avatarUrl} size={20} />
                          <span className="truncate">{R(id).name}</span>
                        </div>
                      ))}
                </div>
              ))}
            </div>
          ))}
        </div>
        {pov && (
          <div className="flex h-[52px] shrink-0 items-center gap-2 bg-black/15 px-2">
            <ChatAvatar name={pov.name} url={pov.avatarUrl} size={32} presence={pov.member?.status ?? "online"} />
            <div className="min-w-0 flex-1 leading-tight">
              <div className="truncate text-[13px] font-semibold" style={{ color: "var(--ch-text)" }}>
                {pov.name}
              </div>
              <div className="truncate text-[11px]">{pov.member?.statusText || (pov.member?.status === "dnd" ? "Do Not Disturb" : pov.member?.status === "idle" ? "Idle" : "Online")}</div>
            </div>
            <Icon name="mic" size={16} />
            <Icon name="headphones" size={16} />
            <Icon name="settings" size={16} />
          </div>
        )}
      </aside>
      <section className="flex min-w-0 flex-1 flex-col bg-[var(--ch-bg)]">
        <div className="flex h-12 shrink-0 items-center gap-2 border-b border-black/20 px-3 shadow-sm">
          <Icon name={CHANNEL_ICON[active.type ?? "text"]} size={20} className="text-[var(--ch-muted)]" />
          {textChannels.length > 1 ? (
            <Select
              variant="ghost"
              value={active.id}
              onValueChange={choose}
              aria-label="Channel"
              className="-ml-1 min-w-0 gap-1 px-1 text-[15px] font-semibold text-inherit hover:bg-black/10 hover:text-inherit @[560px]:pointer-events-none @[560px]:[&>svg]:hidden"
            >
              {textChannels.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </Select>
          ) : (
            <span className="text-[15px] font-semibold">{active.name}</span>
          )}
          {active.topic && <span className="hidden min-w-0 truncate border-l border-[var(--ch-line)] pl-2 text-[13px] text-[var(--ch-muted)] @[480px]:inline">{active.topic}</span>}
          <span className="ml-auto hidden items-center gap-3.5 text-[var(--ch-muted)] @[640px]:flex">
            <Icon name="bell" size={18} />
            <Icon name="pin" size={18} />
            <Icon name="users" size={18} />
          </span>
        </div>
        <div ref={scroll} className="min-h-0 flex-1 overflow-y-auto pt-3 pb-2 [scrollbar-width:thin]" onClick={() => edit?.onSelect?.(null)}>
          {items.length === 0 && (
            <div className="px-4 py-6">
              <div className="grid h-16 w-16 place-items-center rounded-full bg-[var(--ch-panel-2)]">
                <Icon name={CHANNEL_ICON[active.type ?? "text"]} size={34} />
              </div>
              <div className="mt-2 text-[22px] font-bold">Welcome to #{active.name}!</div>
              <div className="text-[13px] text-[var(--ch-muted)]">This is the start of the #{active.name} channel.</div>
            </div>
          )}
          {items.map((m, i) => {
            const editing = edit?.editing?.(m);
            if (m.kind === "day")
              return (
                <div key={m.id} className="group/msg relative mx-4 my-3 flex items-center gap-2 text-[11px] font-semibold text-[var(--ch-muted)]">
                  <span className="h-px flex-1 bg-[var(--ch-line)]" />
                  <span {...selectable(ctx, m, "rounded px-1")}>{editing ?? (m.text || "Today")}</span>
                  <span className="h-px flex-1 bg-[var(--ch-line)]" />
                  <Actions ctx={ctx} m={m} skin="server" className="absolute -top-3 right-0" />
                </div>
              );
            if (m.kind === "system")
              return (
                <div key={m.id} {...selectable(ctx, m, "group/msg relative flex items-center gap-3 px-4 py-1 text-[14px] text-[var(--ch-muted)] hover:bg-black/5")}>
                  <Icon name="arrow-right" size={16} className="w-10 text-emerald-500" />
                  <span className="min-w-0 flex-1">{editing ?? <RichText text={m.text} />}</span>
                  {m.time && <span className="text-[11px]">{m.time}</span>}
                  <Actions ctx={ctx} m={m} skin="server" className="absolute -top-3 right-4" />
                </div>
              );
            const who = R(m.authorId);
            const cont = continues(items[i - 1], m);
            const reply = m.replyToId ? ctx.byId.get(m.replyToId) : undefined;
            const reacts = reactionList(m);
            const media = m.deleted ? [] : mediaOf(m);
            const mineIds = new Set([edit?.actorId, povId].filter(Boolean) as string[]);
            const hot = mentionsMe(m);
            return (
              <div
                key={m.id}
                {...selectable(
                  ctx,
                  m,
                  cn(
                    "group/msg relative px-4 hover:bg-black/[0.06]",
                    cont ? "py-0.5" : "mt-3 pt-1 pb-0.5",
                    hot && "border-l-2 border-[#f0b232] bg-[#f0b232]/10 pl-[14px] hover:bg-[#f0b232]/15",
                    m.hidden && "opacity-55",
                  ),
                )}
              >
                {reply && (
                  <div className="mb-1 flex min-w-0 items-center gap-1.5 pl-[52px] text-[12.5px] text-[var(--ch-muted)]">
                    <span className="-mb-2 ml-[-32px] h-3 w-7 shrink-0 rounded-tl-md border-t-2 border-l-2 border-[var(--ch-line)]" />
                    <ChatAvatar name={R(reply.authorId).name} url={R(reply.authorId).avatarUrl} size={16} />
                    <span className="shrink-0 font-semibold" style={{ color: R(reply.authorId).color }}>
                      @{R(reply.authorId).name}
                    </span>
                    <span className="truncate">{reply.deleted ? "Original message was deleted" : reply.text || "Click to see attachment"}</span>
                  </div>
                )}
                <div className="flex gap-3">
                  {cont ? (
                    <span className="w-10 shrink-0 pt-0.5 text-right text-[10px] leading-5 text-transparent group-hover/msg:text-[var(--ch-muted)]">{m.time}</span>
                  ) : (
                    <span data-noselect="" className="mt-0.5 shrink-0" onClick={() => who.member && edit?.onSelectMember?.(who.member.id)}>
                      <ChatAvatar name={who.name} url={who.avatarUrl} size={40} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    {!cont && (
                      <div className="flex items-baseline gap-2">
                        <span className="text-[15px] font-semibold" style={{ color: who.color }}>
                          <NameLine ctx={ctx} who={who} />
                        </span>
                        {m.time && <span className="text-[11.5px] text-[var(--ch-muted)]">{m.time}</span>}
                        {m.pinned && <Icon name="pin" size={12} className="text-[var(--ch-muted)]" />}
                      </div>
                    )}
                    {m.forwarded && (
                      <div className="mt-0.5 flex items-center gap-1 text-[12px] text-[var(--ch-muted)] italic">
                        <Icon name="forward" size={12} /> Forwarded
                      </div>
                    )}
                    {editing ?? (
                      <div className={cn("text-[15px] leading-[1.375] break-words whitespace-pre-wrap", m.forwarded && "border-l-4 border-[var(--ch-line)] pl-3")}>
                        {m.deleted ? <span className="text-[var(--ch-muted)] italic">(message deleted)</span> : <RichText text={m.text} hashtags={false} />}
                        {m.edited && !m.deleted && <span className="ml-1 text-[10px] text-[var(--ch-muted)]">(edited)</span>}
                      </div>
                    )}
                    {media.length > 0 && <MediaGrid items={media} className="mt-1.5 max-w-sm rounded-lg" />}
                    {m.attach && !m.deleted && <AttachView a={m.attach} seed={m.id} skin="server" className="mt-1.5 max-w-sm" />}
                    {reacts.length > 0 && (
                      <div className="mt-1 flex flex-wrap gap-1">
                        {reacts.map(([e, n, ids]) => (
                          <span
                            key={e}
                            className={cn(
                              "flex h-6 items-center gap-1 rounded-lg border px-1.5 text-[13px]",
                              ids.some((id) => mineIds.has(id)) ? "border-[var(--ch-accent)] bg-[var(--ch-accent)]/15" : "border-transparent bg-[var(--ch-panel-2)]",
                            )}
                          >
                            {e} <span className="text-[12px] font-semibold">{n}</span>
                          </span>
                        ))}
                      </div>
                    )}
                    {m.thread && (
                      <div className="mt-1.5 flex max-w-sm items-center gap-2 rounded-md bg-[var(--ch-panel-2)] px-2.5 py-1.5 text-[13px]">
                        <Icon name="messages-square" size={15} className="text-[var(--ch-muted)]" />
                        <span className="font-semibold">{m.thread.name || "Thread"}</span>
                        <span className="text-[var(--ch-accent)]">{m.thread.count} message{m.thread.count === 1 ? "" : "s"} ›</span>
                      </div>
                    )}
                  </div>
                </div>
                <Actions ctx={ctx} m={m} skin="server" className="absolute -top-3 right-4" />
              </div>
            );
          })}
        </div>
        {typing.length > 0 && (
          <div className="flex h-5 shrink-0 items-center gap-1 px-4 text-[12px] text-[var(--ch-muted)]">
            <TypingDots />
            <b>{typing.map((id) => R(id).name.split(" ")[0]).join(", ")}</b> {typing.length === 1 ? "is" : "are"} typing…
          </div>
        )}
        {edit?.composer?.({ skin: "server", channelId: active.id, parentId: null, placeholder: `Message #${active.name}` })}
      </section>
      <aside className="hidden w-52 shrink-0 overflow-y-auto px-2 py-3 @[900px]:block" style={{ background: "var(--ch-sidebar)", color: "var(--ch-sidebar-text)" }}>
        {roster.map(([role, list]) => (
          <div key={role} className="mb-3">
            <div className="px-2 pb-1 text-[11px] font-semibold tracking-wide uppercase">
              {role} — {list.length}
            </div>
            {list.map((m) => {
              const w = R(m.id);
              return (
                <div key={m.id} className={cn("flex h-11 items-center gap-2.5 rounded-md px-2", m.status === "offline" && "opacity-45")}>
                  <ChatAvatar name={w.name} url={w.avatarUrl} size={32} presence={m.status ?? "online"} />
                  <div className="min-w-0 leading-tight">
                    <div className="flex items-center gap-1 truncate text-[14px] font-medium" style={{ color: w.color }}>
                      <MemberName ctx={ctx} who={w} className="truncate" />
                      {m.bot && <span className="rounded-[3px] bg-[var(--ch-accent)] px-1 text-[9px] leading-[14px] font-bold text-white">BOT</span>}
                    </div>
                    {m.statusText && <div className="truncate text-[11px]">{m.statusText}</div>}
                  </div>
                </div>
              );
            })}
          </div>
        ))}
      </aside>
    </div>
  );
}
