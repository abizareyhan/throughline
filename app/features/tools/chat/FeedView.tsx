// Feed skin: three layouts — Photos (stories, carousels, hearts), Timeline (short posts, reposts, views)
// and Videos (full-screen clips) — plus a profile page for any member.
import { useState, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { Actions, AttachView, Carousel, ChatAvatar, MediaGrid, MediaItem, MemberName, NameLine, RichText, selectable, type Ctx } from "./parts";
import { compact, hueOf, likeCount, mediaOf, visibleMessages, type ChatMember, type ChatMessage } from "./types";

type Post = ChatMessage;

function commentsOf(ctx: Ctx, post: Post) {
  return ctx.data.messages.filter((m) => m.parentId === post.id && m.kind === "text");
}

/** Top-level comments (pinned first) and the replies under each. */
function threads(comments: ChatMessage[]) {
  const ids = new Set(comments.map((c) => c.id));
  const rootOf = (c: ChatMessage): string => {
    let cur = c;
    const seen = new Set<string>();
    while (cur.replyToId && ids.has(cur.replyToId) && !seen.has(cur.id)) {
      seen.add(cur.id);
      cur = comments.find((x) => x.id === cur.replyToId)!;
    }
    return cur.id;
  };
  const roots = comments.filter((c) => rootOf(c) === c.id).sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned));
  return roots.map((r) => ({ root: r, replies: comments.filter((c) => c.id !== r.id && rootOf(c) === r.id) }));
}

function useLike(ctx: Ctx, post: Post) {
  const actor = ctx.edit?.actorId ?? ctx.povId;
  const liked = !!actor && (post.likedBy ?? []).includes(actor);
  const toggle = ctx.edit?.onLike ? () => ctx.edit!.onLike!(post) : undefined;
  return { actor, liked, toggle };
}

function textCard(post: Post) {
  const h = hueOf(post.id);
  return { background: `linear-gradient(140deg, hsl(${h} 62% 46%), hsl(${(h + 55) % 360} 58% 30%))`, color: "#fff" };
}

export function FeedView({ ctx }: { ctx: Ctx }) {
  const s = ctx.data.settings;
  const layout = s.feedLayout ?? "photo";
  const profile = s.profileId ? ctx.members.get(s.profileId) : undefined;
  const posts = visibleMessages(ctx.data, "feed");
  if (layout === "video" && !profile) return <VideoFeed ctx={ctx} posts={posts} />;
  const composer = ctx.edit?.composer?.({ skin: "feed", channelId: null, parentId: null, placeholder: layout === "timeline" ? "What's happening?" : "Write a caption…" });
  return (
    <>
      <FeedHeader ctx={ctx} profile={profile} />
      <div className="min-h-0 flex-1 overflow-y-auto bg-[var(--ch-bg)] [scrollbar-width:thin]" onClick={() => ctx.edit?.onSelect?.(null)}>
        {profile ? (
          <Profile ctx={ctx} member={profile} posts={posts.filter((p) => p.authorId === profile.id && p.kind === "text")} />
        ) : (
          <>
            {layout === "photo" && s.stories !== false && <Stories ctx={ctx} />}
            {composer}
            {posts.length === 0 && <div className="grid h-40 place-items-center text-xs text-[var(--ch-muted)]">No posts yet</div>}
            {posts.map((p) =>
              p.kind === "system" ? (
                <SystemNotice key={p.id} ctx={ctx} m={p} />
              ) : layout === "timeline" ? (
                <TimelinePost key={p.id} ctx={ctx} post={p} />
              ) : (
                <PhotoPost key={p.id} ctx={ctx} post={p} />
              ),
            )}
          </>
        )}
      </div>
      <BottomNav ctx={ctx} />
    </>
  );
}

function SystemNotice({ ctx, m }: { ctx: Ctx; m: ChatMessage }) {
  const editing = ctx.edit?.editing?.(m);
  return (
    <div className="group/msg relative flex justify-center px-6 py-2">
      <span {...selectable(ctx, m, "rounded-lg bg-[var(--ch-panel-2)] px-2.5 py-1 text-center text-[11.5px] text-[var(--ch-muted)]")}>{editing ?? m.text}</span>
      <Actions ctx={ctx} m={m} skin="feed" className="absolute top-1 right-2" />
    </div>
  );
}

function FeedHeader({ ctx, profile }: { ctx: Ctx; profile?: ChatMember }) {
  const s = ctx.data.settings;
  const pov = ctx.povId ? ctx.R(ctx.povId) : null;
  if (profile) {
    const w = ctx.R(profile.id);
    return (
      <div className="flex h-12 shrink-0 items-center gap-3 border-b border-[var(--ch-line)] bg-[var(--ch-panel)] px-3">
        <Icon name="arrow-left" size={20} />
        <span className="flex min-w-0 items-center gap-1 text-[16px] font-bold">
          <span className="truncate">{profile.handle?.replace(/^@/, "") || w.name}</span>
          {profile.verified && <Icon name="badge-check" size={15} className="fill-[var(--ch-accent)] text-[var(--ch-panel)]" />}
        </span>
        <span className="flex-1" />
        <Icon name="bell" size={19} />
        <Icon name="ellipsis" size={19} />
      </div>
    );
  }
  if ((s.feedLayout ?? "photo") === "timeline")
    return (
      <div className="shrink-0 border-b border-[var(--ch-line)] bg-[var(--ch-panel)]">
        <div className="flex h-12 items-center px-3">
          {pov ? <ChatAvatar name={pov.name} url={pov.avatarUrl} size={30} /> : <span className="w-[30px]" />}
          <span className="flex-1 truncate text-center text-[17px] font-extrabold tracking-tight">{s.name}</span>
          <Icon name="settings" size={18} className="text-[var(--ch-muted)]" />
        </div>
        <div className="flex text-[14px]">
          <span className="flex flex-1 justify-center">
            <span className="border-b-4 border-[var(--ch-accent)] pb-2.5 font-bold">For you</span>
          </span>
          <span className="flex flex-1 justify-center pb-3 text-[var(--ch-muted)]">Following</span>
        </div>
      </div>
    );
  return (
    <div className="flex h-12 shrink-0 items-center gap-4 border-b border-[var(--ch-line)] bg-[var(--ch-panel)] px-4">
      <span className="truncate font-display text-[22px] italic">{s.name}</span>
      <Icon name="chevron-down" size={15} className="-ml-3" />
      <span className="flex-1" />
      <Icon name="heart" size={22} />
      <span className="relative">
        <Icon name="send" size={21} />
        {!!s.unread && <span className="absolute -top-1.5 -right-2 min-w-4 rounded-full bg-[var(--ch-like)] px-1 text-center text-[10px] leading-4 font-bold text-white">{s.unread}</span>}
      </span>
    </div>
  );
}

function BottomNav({ ctx }: { ctx: Ctx }) {
  const pov = ctx.povId ? ctx.R(ctx.povId) : null;
  const timeline = (ctx.data.settings.feedLayout ?? "photo") === "timeline";
  return (
    <div className="flex h-12 shrink-0 items-center justify-around border-t border-[var(--ch-line)] bg-[var(--ch-panel)]">
      <Icon name="house" size={23} />
      <Icon name="search" size={23} />
      <Icon name={timeline ? "users" : "square-plus"} size={23} />
      <Icon name={timeline ? "bell" : "clapperboard"} size={23} />
      {pov ? <ChatAvatar name={pov.name} url={pov.avatarUrl} size={25} /> : <Icon name="circle-user" size={23} />}
    </div>
  );
}

function Stories({ ctx }: { ctx: Ctx }) {
  const people = ctx.data.members.filter((m) => !m.guest);
  const ordered = [...people.filter((m) => m.id === ctx.povId), ...people.filter((m) => m.id !== ctx.povId)];
  if (!ordered.length) return null;
  return (
    <div className="flex gap-3.5 overflow-x-auto border-b border-[var(--ch-line)] bg-[var(--ch-panel)] px-3 py-2.5 [scrollbar-width:none]">
      {ordered.map((m) => {
        const w = ctx.R(m.id);
        const mine = m.id === ctx.povId;
        return (
          <div key={m.id} className="flex w-16 shrink-0 flex-col items-center gap-1">
            <span className="relative" data-noselect="" onClick={() => ctx.edit?.onSelectMember?.(m.id)}>
              <ChatAvatar name={w.name} url={w.avatarUrl} size={58} story={!mine} className={mine ? "" : undefined} />
              {mine && (
                <span className="absolute right-0 bottom-0 grid h-5 w-5 place-items-center rounded-full border-2 border-[var(--ch-panel)] bg-[var(--ch-accent)] text-white">
                  <Icon name="plus" size={12} />
                </span>
              )}
            </span>
            <span className="w-full truncate text-center text-[11px]">{mine ? "Your story" : m.handle?.replace(/^@/, "") || w.name.split(" ")[0]}</span>
          </div>
        );
      })}
    </div>
  );
}

function Stat({ icon, n, active, color, onClick }: { icon: string; n?: number; active?: boolean; color?: string; onClick?: () => void }) {
  const inner = (
    <>
      <Icon name={icon} size={17} className={cn(active && "fill-current")} />
      {!!n && <span className="text-[13px]">{compact(n)}</span>}
    </>
  );
  const cls = "flex items-center gap-1.5";
  return onClick ? (
    <button type="button" onClick={onClick} className={cls} style={active ? { color } : undefined}>
      {inner}
    </button>
  ) : (
    <span className={cls} style={active ? { color } : undefined}>
      {inner}
    </span>
  );
}

// ─── Photos layout ──────────────────────────────────────────────────────────

function PhotoPost({ ctx, post }: { ctx: Ctx; post: Post }) {
  const { R, edit } = ctx;
  const [open, setOpen] = useState(false);
  const [more, setMore] = useState(false);
  const who = R(post.authorId);
  const media = post.deleted ? [] : mediaOf(post);
  const comments = commentsOf(ctx, post);
  const total = Math.max(post.comments ?? 0, comments.length);
  const { actor, liked, toggle } = useLike(ctx, post);
  const likes = likeCount(post);
  const likers = (post.likedBy ?? []).filter((id) => id !== actor && ctx.members.has(id));
  const tree = threads(comments);
  const shown = open ? tree : tree.slice(0, 2).map((t) => ({ root: t.root, replies: [] as ChatMessage[] }));
  const editing = edit?.editing?.(post);
  const textOnly = !media.length && !post.attach;
  // Short text-only posts become a colour card; longer ones read as a status update.
  const card = textOnly && !post.deleted && post.text.length <= 90;
  const long = post.text.length > 140 && !more;

  return (
    <article {...selectable(ctx, post, cn("group/msg relative mb-2 bg-[var(--ch-panel)] pb-3", post.hidden && "opacity-55"))}>
      <div className="flex items-center gap-2.5 px-3 py-2.5">
        <span data-noselect="" onClick={() => who.member && edit?.onSelectMember?.(who.member.id)}>
          <ChatAvatar name={who.name} url={who.avatarUrl} size={32} story />
        </span>
        <div className="min-w-0 flex-1 leading-tight">
          <div className="flex min-w-0 items-center gap-1 text-[13.5px] font-semibold">
            <NameLine ctx={ctx} who={who} handle />
            {post.time && <span className="shrink-0 font-normal whitespace-nowrap text-[var(--ch-muted)]">• {post.time}</span>}
          </div>
          {(post.sponsored || post.location || post.audio) && (
            <div className="truncate text-[11.5px]">
              {post.sponsored ? "Sponsored" : post.audio ? `♫ ${post.audio}` : post.location}
            </div>
          )}
        </div>
        <Icon name="ellipsis" size={18} className="shrink-0" />
      </div>
      <Actions ctx={ctx} m={post} skin="feed" className="absolute top-2 right-10 z-10" />
      {media.length > 0 && <Carousel items={media} aspect={post.aspect} />}
      {card && (
        <div className="grid aspect-square place-items-center p-8 text-center text-[22px] leading-snug font-semibold break-words" style={textCard(post)}>
          {editing ?? <RichText text={post.text} />}
        </div>
      )}
      {post.attach && !post.deleted && <AttachView a={post.attach} seed={post.id} className="mx-3 mt-2" />}
      <div className="flex items-center gap-4 px-3 pt-2.5">
        <Stat icon="heart" active={liked} color="var(--ch-like)" onClick={toggle} />
        <Stat icon="message-circle" />
        <Stat icon="send" />
        <span className="flex-1" />
        <Icon name="bookmark" size={20} />
      </div>
      {likes > 0 && (
        <div className="px-3 pt-1.5 text-[13.5px]">
          {likers.length ? (
            <>
              Liked by <b>{R(likers[0]).member?.handle?.replace(/^@/, "") || R(likers[0]).name}</b>
              {likes > 1 && (
                <>
                  {" "}
                  and <b>{compact(likes - 1)} {likes - 1 === 1 ? "other" : "others"}</b>
                </>
              )}
            </>
          ) : (
            <b>
              {compact(likes)} like{likes === 1 ? "" : "s"}
            </b>
          )}
        </div>
      )}
      {!card && (post.text || editing) && (
        <div className="px-3 pt-1 text-[13.5px] leading-snug break-words whitespace-pre-wrap">
          {editing ?? (
            <>
              <b className="mr-1.5">{who.member?.handle?.replace(/^@/, "") || who.name}</b>
              {post.deleted ? <i className="text-[var(--ch-muted)]">post deleted</i> : <RichText text={long ? `${post.text.slice(0, 130).trimEnd()}…` : post.text} />}
              {long && (
                <button type="button" onClick={() => setMore(true)} className="ml-1 text-[var(--ch-muted)]">
                  more
                </button>
              )}
              {post.edited && <span className="ml-1 text-[11px] text-[var(--ch-muted)]">· edited</span>}
            </>
          )}
        </div>
      )}
      {total > shown.length && (
        <button type="button" onClick={() => setOpen(!open)} className="px-3 pt-1 text-[13.5px] text-[var(--ch-muted)]">
          {open ? "Hide comments" : `View all ${compact(total)} comments`}
        </button>
      )}
      <div className="px-3">
        {shown.map(({ root, replies }) => (
          <div key={root.id}>
            <Comment ctx={ctx} c={root} post={post} full={open} />
            {replies.map((r) => (
              <Comment key={r.id} ctx={ctx} c={r} post={post} nested full />
            ))}
          </div>
        ))}
      </div>
      {edit?.composer?.({ skin: "feed", channelId: null, parentId: post.id, placeholder: "Add a comment…", compact: true })}
    </article>
  );
}

function Comment({ ctx, c, post, nested, full }: { ctx: Ctx; c: ChatMessage; post: Post; nested?: boolean; full?: boolean }) {
  const w = ctx.R(c.authorId);
  const author = ctx.R(post.authorId);
  const { liked, toggle } = useLike(ctx, c);
  const likes = likeCount(c);
  const editing = ctx.edit?.editing?.(c);
  if (!full)
    return (
      <p {...selectable(ctx, c, "group/msg rounded py-0.5 text-[13.5px] leading-snug")}>
        <b className="mr-1.5">{w.member?.handle?.replace(/^@/, "") || w.name}</b>
        {c.pinned && <Icon name="pin" size={11} className="mr-1 inline text-[var(--ch-muted)]" />}
        {editing ?? (c.deleted ? <i className="text-[var(--ch-muted)]">comment deleted</i> : <RichText text={c.text} />)}
      </p>
    );
  return (
    <div {...selectable(ctx, c, cn("group/msg relative flex gap-2.5 rounded-lg py-1.5", nested && "ml-10", c.hidden && "opacity-55"))}>
      <span data-noselect="" onClick={() => w.member && ctx.edit?.onSelectMember?.(w.member.id)}>
        <ChatAvatar name={w.name} url={w.avatarUrl} size={nested ? 24 : 32} />
      </span>
      <div className="min-w-0 flex-1 text-[13px] leading-snug">
        <div className="flex items-center gap-1.5 text-[12.5px]">
          <span className="font-semibold">
            <NameLine ctx={ctx} who={w} handle />
          </span>
          {c.time && <span className="text-[var(--ch-muted)]">{c.time}</span>}
          {c.pinned && (
            <span className="flex items-center gap-0.5 text-[var(--ch-muted)]">
              <Icon name="pin" size={10} /> Pinned
            </span>
          )}
        </div>
        <div className="break-words whitespace-pre-wrap">{editing ?? (c.deleted ? <i className="text-[var(--ch-muted)]">comment deleted</i> : <RichText text={c.text} />)}</div>
        <div className="mt-1 flex flex-wrap items-center gap-3 text-[11.5px] font-medium text-[var(--ch-muted)]">
          {likes > 0 && (
            <span>
              {compact(likes)} like{likes === 1 ? "" : "s"}
            </span>
          )}
          <span>Reply</span>
          {c.authorLiked && (
            <span className="flex items-center gap-1">
              <ChatAvatar name={author.name} url={author.avatarUrl} size={14} />
              <Icon name="heart" size={10} className="fill-[var(--ch-like)] text-[var(--ch-like)]" /> by author
            </span>
          )}
        </div>
      </div>
      <Actions ctx={ctx} m={c} skin="feed" className="absolute -top-3 right-7 z-10" />
      <Stat icon="heart" active={liked} color="var(--ch-like)" onClick={toggle} />
    </div>
  );
}

// ─── Timeline layout ────────────────────────────────────────────────────────

function QuoteCard({ ctx, post }: { ctx: Ctx; post: Post }) {
  const w = ctx.R(post.authorId);
  const media = mediaOf(post);
  return (
    <div className="mt-2 overflow-hidden rounded-2xl border border-[var(--ch-line)]">
      <div className="flex items-center gap-1.5 px-3 pt-2.5 text-[14px]">
        <ChatAvatar name={w.name} url={w.avatarUrl} size={18} />
        <b className="truncate">{w.name}</b>
        {w.member?.verified && <Icon name="badge-check" size={14} className="fill-[var(--ch-accent)] text-[var(--ch-panel)]" />}
        <span className="truncate text-[var(--ch-muted)]">
          @{w.member?.handle?.replace(/^@/, "") || w.name.toLowerCase().replace(/\s+/g, "")}
          {post.time ? ` · ${post.time}` : ""}
        </span>
      </div>
      <div className="line-clamp-4 px-3 pt-0.5 pb-2.5 text-[14px] whitespace-pre-wrap">
        <RichText text={post.text} />
      </div>
      {media[0] && <MediaItem item={media[0]} className="max-h-60 w-full object-cover" />}
    </div>
  );
}

function TimelinePost({ ctx, post, reply }: { ctx: Ctx; post: Post; reply?: boolean }) {
  const { R, edit } = ctx;
  const [open, setOpen] = useState(false);
  const who = R(post.authorId);
  const media = post.deleted ? [] : mediaOf(post);
  const comments = reply ? [] : commentsOf(ctx, post);
  const total = Math.max(post.comments ?? 0, comments.length);
  const { liked, toggle } = useLike(ctx, post);
  const quote = post.quoteId ? ctx.byId.get(post.quoteId) : undefined;
  const editing = edit?.editing?.(post);
  const handle = who.member?.handle?.replace(/^@/, "") || who.name.toLowerCase().replace(/\s+/g, "");
  const shown = open ? comments : comments.slice(0, 2);
  return (
    <>
      <article {...selectable(ctx, post, cn("group/msg relative flex gap-3 bg-[var(--ch-panel)] px-4 py-3", !reply && "border-b border-[var(--ch-line)]", reply && "pt-2", post.hidden && "opacity-55"))}>
        <span data-noselect="" className="shrink-0" onClick={() => who.member && edit?.onSelectMember?.(who.member.id)}>
          <ChatAvatar name={who.name} url={who.avatarUrl} size={reply ? 32 : 40} />
        </span>
        <Actions ctx={ctx} m={post} skin="feed" className="absolute top-1.5 right-10 z-10" />
        <div className="min-w-0 flex-1">
          {post.pinned && !reply && (
            <div className="mb-0.5 flex items-center gap-1 text-[12.5px] font-semibold text-[var(--ch-muted)]">
              <Icon name="pin" size={12} /> Pinned
            </div>
          )}
          <div className="flex min-w-0 items-center gap-1 text-[15px]">
            <b className="min-w-0">
              <NameLine ctx={ctx} who={who} />
            </b>
            <span className="min-w-0 truncate text-[var(--ch-muted)]">
              @{handle}
              {post.time ? ` · ${post.time}` : ""}
            </span>
            <Icon name="ellipsis" size={17} className="ml-auto shrink-0 text-[var(--ch-muted)]" />
          </div>
          {reply && (
            <div className="text-[13px] text-[var(--ch-muted)]">
              Replying to <span className="text-[var(--ch-accent)]">@{R(ctx.byId.get(post.parentId ?? "")?.authorId).member?.handle?.replace(/^@/, "") || "post"}</span>
            </div>
          )}
          <div className="text-[15px] leading-[1.35] break-words whitespace-pre-wrap">
            {editing ?? (post.deleted ? <i className="text-[var(--ch-muted)]">This post was deleted</i> : <RichText text={post.text} />)}
            {post.edited && !editing && <span className="ml-1 text-[12px] text-[var(--ch-muted)]">· Edited</span>}
          </div>
          {media.length > 0 && <MediaGrid items={media} className="mt-2.5 rounded-2xl border border-[var(--ch-line)]" />}
          {post.attach && !post.deleted && <AttachView a={post.attach} seed={post.id} className="mt-2" />}
          {quote && <QuoteCard ctx={ctx} post={quote} />}
          {post.location && (
            <div className="mt-1.5 flex items-center gap-1 text-[12.5px] text-[var(--ch-muted)]">
              <Icon name="map-pin" size={12} /> {post.location}
            </div>
          )}
          {post.sponsored && <div className="mt-1 text-[12px] text-[var(--ch-muted)]">Ad</div>}
          <div className="mt-2.5 flex max-w-md items-center justify-between text-[var(--ch-muted)]">
            <Stat icon="message-circle" n={total} />
            <Stat icon="repeat-2" n={post.reposts} />
            <Stat icon="heart" n={likeCount(post)} active={liked} color="var(--ch-like)" onClick={toggle} />
            <Stat icon="chart-no-axes-column" n={post.views} />
            <span className="flex items-center gap-3">
              <Icon name="bookmark" size={17} />
              <Icon name="share" size={17} />
            </span>
          </div>
        </div>
      </article>
      {!reply && comments.length > 0 && (
        <div className="border-b border-[var(--ch-line)] bg-[var(--ch-panel)] pb-1">
          {shown.map((c) => (
            <div key={c.id} className="relative pl-6">
              <span className="absolute top-0 bottom-0 left-[39px] w-0.5 bg-[var(--ch-line)]" />
              <TimelinePost ctx={ctx} post={c} reply />
            </div>
          ))}
          {comments.length > 2 && (
            <button type="button" onClick={() => setOpen(!open)} className="px-[72px] pb-2 text-[14px] text-[var(--ch-accent)]">
              {open ? "Show fewer replies" : `Show ${comments.length - 2} more replies`}
            </button>
          )}
        </div>
      )}
      {!reply && edit?.composer && (
        <div className="border-b border-[var(--ch-line)] bg-[var(--ch-panel)]">{edit.composer({ skin: "feed", channelId: null, parentId: post.id, placeholder: "Post your reply", compact: true })}</div>
      )}
    </>
  );
}

// ─── Videos layout ──────────────────────────────────────────────────────────

function VideoFeed({ ctx, posts }: { ctx: Ctx; posts: Post[] }) {
  const composer = ctx.edit?.composer?.({ skin: "feed", channelId: null, parentId: null, placeholder: "Describe your video…" });
  return (
    <div className="relative min-h-0 flex-1 bg-black text-white">
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex justify-center gap-5 pt-3 text-[15px] font-semibold drop-shadow">
        <span className="opacity-60">Following</span>
        <span className="border-b-2 border-white pb-1">For You</span>
      </div>
      <div className="h-full snap-y snap-mandatory overflow-y-auto [scrollbar-width:none]" onClick={() => ctx.edit?.onSelect?.(null)}>
        {posts.map((p) =>
          p.kind === "system" ? (
            <div key={p.id} className="flex h-24 snap-start items-center justify-center">
              <SystemNotice ctx={ctx} m={p} />
            </div>
          ) : (
            <VideoPost key={p.id} ctx={ctx} post={p} />
          ),
        )}
        {posts.length === 0 && <div className="grid h-full place-items-center text-xs text-white/60">No videos yet</div>}
        {composer && <div className="snap-start bg-[var(--ch-panel)] text-[var(--ch-text)]">{composer}</div>}
      </div>
    </div>
  );
}

function VideoPost({ ctx, post }: { ctx: Ctx; post: Post }) {
  const [sheet, setSheet] = useState(false);
  const who = ctx.R(post.authorId);
  const media = post.deleted ? [] : mediaOf(post);
  const comments = commentsOf(ctx, post);
  const total = Math.max(post.comments ?? 0, comments.length);
  const { liked, toggle } = useLike(ctx, post);
  const editing = ctx.edit?.editing?.(post);
  const handle = who.member?.handle?.replace(/^@/, "") || who.name.toLowerCase().replace(/\s+/g, "");
  const side = (icon: string, n: number | undefined, active?: boolean, onClick?: () => void, color?: string): ReactNode => (
    <button type="button" onClick={onClick} className="flex flex-col items-center gap-0.5 drop-shadow">
      <Icon name={icon} size={30} className={cn(active && "fill-current")} style={active ? { color } : undefined} />
      <span className="text-[12px] font-semibold">{n ? compact(n) : icon === "heart" ? "Like" : ""}</span>
    </button>
  );
  return (
    <section {...selectable(ctx, post, cn("group/msg relative h-full snap-start overflow-hidden", post.hidden && "opacity-55"))}>
      {media[0] ? (
        <MediaItem item={media[0]} autoPlay className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 grid place-items-center p-10 text-center text-[24px] leading-snug font-bold" style={textCard(post)}>
          {editing ?? <RichText text={post.text} />}
        </div>
      )}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-black/75 to-transparent" />
      <Actions ctx={ctx} m={post} skin="feed" className="absolute top-12 right-3 text-[var(--ch-text)]" />
      <div className="absolute right-2.5 bottom-20 flex flex-col items-center gap-4">
        <span data-noselect="" className="relative mb-2" onClick={() => who.member && ctx.edit?.onSelectMember?.(who.member.id)}>
          <ChatAvatar name={who.name} url={who.avatarUrl} size={46} className="ring-2 ring-white" />
          <span className="absolute -bottom-2 left-1/2 grid h-5 w-5 -translate-x-1/2 place-items-center rounded-full bg-[var(--ch-accent)]">
            <Icon name="plus" size={12} />
          </span>
        </span>
        {side("heart", likeCount(post), liked, toggle, "var(--ch-like)")}
        {side("message-circle", total, false, () => setSheet(true))}
        {side("bookmark", post.saves)}
        {side("forward", post.shares)}
        <span className="grid h-10 w-10 animate-spin place-items-center rounded-full bg-gradient-to-br from-neutral-700 to-neutral-900 [animation-duration:6s]">
          <ChatAvatar name={who.name} url={who.avatarUrl} size={22} />
        </span>
      </div>
      <div className="absolute right-20 bottom-4 left-3 text-[14px] drop-shadow">
        <div className="flex items-center gap-1 text-[15px] font-bold">
          <MemberName ctx={ctx} who={who}>
            @{handle}
          </MemberName>
          {who.member?.verified && <Icon name="badge-check" size={15} className="fill-[var(--ch-accent)] text-white" />}
          {post.time && <span className="ml-1 text-[12px] font-normal opacity-75">· {post.time}</span>}
        </div>
        {media[0] && <div className="mt-1 line-clamp-3 break-words whitespace-pre-wrap">{editing ?? <RichText text={post.text} />}</div>}
        {post.location && (
          <div className="mt-1 inline-flex items-center gap-1 rounded bg-white/15 px-1.5 py-0.5 text-[12px]">
            <Icon name="map-pin" size={11} /> {post.location}
          </div>
        )}
        <div className="mt-1.5 flex items-center gap-1.5 text-[13px]">
          <Icon name="music" size={13} />
          <span className="truncate">{post.audio || `original sound - ${handle}`}</span>
        </div>
      </div>
      {sheet && (
        <div data-noselect="" className="absolute inset-x-0 bottom-0 flex h-[64%] flex-col rounded-t-2xl bg-[var(--ch-panel)] text-[var(--ch-text)]">
          <div className="relative flex h-11 shrink-0 items-center justify-center text-[13px] font-semibold">
            {compact(total)} comments
            <button type="button" aria-label="Close" onClick={() => setSheet(false)} className="absolute right-3">
              <Icon name="x" size={18} />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto px-3">
            {threads(comments).map(({ root, replies }) => (
              <div key={root.id}>
                <Comment ctx={ctx} c={root} post={post} full />
                {replies.map((r) => (
                  <Comment key={r.id} ctx={ctx} c={r} post={post} nested full />
                ))}
              </div>
            ))}
          </div>
          {ctx.edit?.composer?.({ skin: "feed", channelId: null, parentId: post.id, placeholder: "Add comment…", compact: true })}
        </div>
      )}
    </section>
  );
}

// ─── Profile ────────────────────────────────────────────────────────────────

function Profile({ ctx, member, posts }: { ctx: Ctx; member: ChatMember; posts: Post[] }) {
  const w = ctx.R(member.id);
  const layout = ctx.data.settings.feedLayout ?? "photo";
  const stats: Array<[string, number]> = [
    ["posts", posts.length],
    ["followers", member.followers ?? 0],
    ["following", member.following ?? 0],
  ];
  const pick = (m: Post) => ctx.edit?.onSelect?.(m.id);
  if (layout === "timeline")
    return (
      <div className="bg-[var(--ch-panel)]">
        <div className="h-28" style={{ background: `linear-gradient(120deg, color-mix(in oklab, var(--ch-accent) 70%, black), color-mix(in oklab, var(--ch-accent) 25%, black))` }} />
        <div className="-mt-9 flex items-end justify-between px-4">
          <span data-noselect="" onClick={() => ctx.edit?.onSelectMember?.(member.id)}>
            <ChatAvatar name={w.name} url={w.avatarUrl} size={72} className="ring-4 ring-[var(--ch-panel)]" />
          </span>
          <span className="rounded-full border border-[var(--ch-line)] px-4 py-1.5 text-[14px] font-bold">Follow</span>
        </div>
        <div className="px-4 pt-2">
          <div className="flex items-center gap-1 text-[19px] font-extrabold">
            {w.name}
            {member.verified && <Icon name="badge-check" size={18} className="fill-[var(--ch-accent)] text-[var(--ch-panel)]" />}
          </div>
          <div className="text-[14px] text-[var(--ch-muted)]">@{member.handle?.replace(/^@/, "") || w.name.toLowerCase().replace(/\s+/g, "")}</div>
          {member.bio && <p className="mt-2 text-[14px] whitespace-pre-wrap"><RichText text={member.bio} /></p>}
          <div className="mt-2 flex gap-4 text-[14px] text-[var(--ch-muted)]">
            <span>
              <b className="text-[var(--ch-text)]">{compact(member.following ?? 0)}</b> Following
            </span>
            <span>
              <b className="text-[var(--ch-text)]">{compact(member.followers ?? 0)}</b> Followers
            </span>
          </div>
        </div>
        <div className="mt-3 flex border-b border-[var(--ch-line)] text-[14px]">
          {["Posts", "Replies", "Media", "Likes"].map((t, i) => (
            <span key={t} className="flex flex-1 justify-center">
              <span className={cn("pb-2.5", i === 0 ? "border-b-4 border-[var(--ch-accent)] font-bold" : "text-[var(--ch-muted)]")}>{t}</span>
            </span>
          ))}
        </div>
        {posts.map((p) => (
          <TimelinePost key={p.id} ctx={ctx} post={p} />
        ))}
      </div>
    );
  return (
    <div className="min-h-full bg-[var(--ch-panel)]">
      <div className="flex items-center gap-6 px-4 pt-4">
        <span data-noselect="" onClick={() => ctx.edit?.onSelectMember?.(member.id)}>
          <ChatAvatar name={w.name} url={w.avatarUrl} size={80} story />
        </span>
        <div className="flex flex-1 justify-around text-center">
          {stats.map(([label, n]) => (
            <div key={label}>
              <div className="text-[16px] font-bold">{compact(n)}</div>
              <div className="text-[12.5px]">{label}</div>
            </div>
          ))}
        </div>
      </div>
      <div className="px-4 pt-3 text-[13.5px]">
        <div className="flex items-center gap-1 font-semibold">
          {w.name}
          {member.verified && <Icon name="badge-check" size={14} className="fill-[var(--ch-accent)] text-[var(--ch-panel)]" />}
        </div>
        {member.bio && <p className="whitespace-pre-wrap"><RichText text={member.bio} /></p>}
      </div>
      <div className="flex gap-2 px-4 pt-3">
        <span className="flex-1 rounded-lg bg-[var(--ch-accent)] py-1.5 text-center text-[13.5px] font-semibold text-white">Follow</span>
        <span className="flex-1 rounded-lg bg-[var(--ch-panel-2)] py-1.5 text-center text-[13.5px] font-semibold">Message</span>
      </div>
      <div className="mt-3 flex border-t border-[var(--ch-line)]">
        {["grid-3x3", "clapperboard", "contact"].map((ic, i) => (
          <span key={ic} className={cn("flex flex-1 justify-center py-2.5", i === 0 ? "border-t border-[var(--ch-text)]" : "text-[var(--ch-muted)]")}>
            <Icon name={ic} size={20} />
          </span>
        ))}
      </div>
      <div className="grid grid-cols-3 gap-0.5">
        {posts.map((p) => {
          const media = mediaOf(p);
          return (
            <button key={p.id} type="button" onClick={() => pick(p)} className="relative aspect-square overflow-hidden" style={media[0] ? undefined : textCard(p)}>
              {media[0] ? <MediaItem item={media[0]} className="h-full w-full object-cover" /> : <span className="line-clamp-4 p-2 text-[11px] font-semibold">{p.text}</span>}
              {media.length > 1 && <Icon name="copy" size={15} className="absolute top-1.5 right-1.5 text-white drop-shadow" />}
              {media[0]?.mime.startsWith("video") && <Icon name="clapperboard" size={15} className="absolute top-1.5 right-1.5 text-white drop-shadow" />}
            </button>
          );
        })}
      </div>
    </div>
  );
}
