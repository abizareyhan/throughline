// Chat documents (kind "chat"): group chats, servers and social feeds, written like the real apps.
// Isomorphic and data-only — used by the editor, the wiki, the Manuscript reader/exports and the MCP server.
//
// Yjs layout (see COLLECTIONS in app/collab/kinds.ts):
//   data.settings  plain ChatSettings value (screen, per-skin looks, feed layout…)
//   data.members   Y.Map<id, ChatMember>   characters (optionally a card) and guests
//   data.channels  Y.Map<id, ChatChannel>  server skin only
//   data.messages  Y.Map<id, ChatMessage>  every message, post and comment (ordered by `sort`)
//
// One message list, three skins:
//   messenger  top-level messages (no parentId) as bubbles; the point-of-view member is on the right
//   server     messages grouped by channelId (none → the first text channel)
//   feed       top-level messages are posts; messages with parentId are comments on that post

export type ChatSkin = "messenger" | "server" | "feed";
export type FeedLayout = "photo" | "timeline" | "video";
export type ChatMode = "dark" | "light";
export type Presence = "online" | "idle" | "dnd" | "offline";

/** Colours of one skin: a preset, light/dark, and optional overrides. */
export interface ChatLook {
  preset?: string;
  mode?: ChatMode;
  accent?: string;
  /** Messenger: my bubble / their bubble (colour or CSS gradient). */
  mine?: string;
  other?: string;
  /** Messenger: "plain" | "dots" | "doodle" | "gradient" | "#hex" | image URL. */
  wallpaper?: string;
}

export interface ChatSettings {
  skin: ChatSkin;
  /** Group / server / feed-app name shown in the header. */
  name: string;
  /** Member whose phone this is: their messages sit on the right (messenger), they "like" in the feed. */
  povId: string | null;
  /** Group picture (messenger) / server icon. */
  avatarUrl?: string | null;
  /** Tick marks on the point-of-view member's messages. */
  receipts: boolean;
  showTimes: boolean;
  /** Colours per skin. */
  looks?: Partial<Record<ChatSkin, ChatLook>>;
  /** @deprecated v1 global look (still honoured when a skin has no look). */
  theme?: ChatMode;
  /** @deprecated v1 global accent. */
  accent?: string;
  /** Phone status bar. */
  clock?: string;
  battery?: number;
  /** Messenger header: subtitle override ("typing…", "last seen today at 21:04"), unread badge on the back arrow. */
  subtitle?: string;
  unread?: number;
  /** Members shown as "typing…" at the bottom (messenger, server). */
  typingIds?: string[];
  /** Messenger: pinned message banner. */
  pinnedId?: string | null;
  /** Feed: photo grid app, text timeline or full-screen videos. */
  feedLayout?: FeedLayout;
  /** Feed (photo): stories row at the top. */
  stories?: boolean;
  /** Feed: show this member's profile page instead of the feed. */
  profileId?: string | null;
}

export interface ChatMember {
  id: string;
  /** Display name (used when no card is linked, and as the fallback). */
  name: string;
  cardId?: string | null;
  /** Not a character: a random commenter, an unknown number, a bot… (kept out of headers and member lists). */
  guest?: boolean;
  /** @handle (feed) or nickname. */
  handle?: string;
  /** Name colour; defaults to a hue derived from the name. */
  color?: string | null;
  /** Role label (server skin), e.g. "Moderator". */
  role?: string;
  avatarUrl?: string | null;
  verified?: boolean;
  bot?: boolean;
  /** Server: presence dot and custom status. */
  status?: Presence;
  statusText?: string;
  /** Feed profile. */
  bio?: string;
  followers?: number;
  following?: number;
  sort: number;
}

export interface ChatChannel {
  id: string;
  name: string;
  topic?: string;
  /** Sidebar group, e.g. "Text channels", "Staff". */
  category?: string;
  type?: "text" | "announce" | "voice";
  unread?: boolean;
  mentions?: number;
  /** Voice channel: who's connected. */
  voiceIds?: string[];
  sort: number;
}

export type ChatMessageKind = "text" | "system" | "day";
export type ChatStatus = "sent" | "delivered" | "read";
export type AttachType = "voice" | "file" | "location" | "link" | "call" | "poll" | "contact";
export type MediaAspect = "auto" | "square" | "portrait" | "landscape" | "tall";

export interface ChatMedia {
  id: string;
  src: string;
  mime: string;
}

/** A special message body: voice note, file, location, link preview/embed, call, poll or contact card. */
export interface ChatAttach {
  type: AttachType;
  /** File name / link title / place / poll question / contact name. */
  title?: string;
  /** File size / link description / address / poll hint / phone number. */
  subtitle?: string;
  /** Link: site or URL. */
  url?: string;
  /** Voice note / call length, e.g. "0:42". */
  duration?: string;
  callType?: "voice" | "video";
  missed?: boolean;
  /** Link preview image. */
  image?: string | null;
  /** Server embed colour bar. */
  color?: string;
  options?: Array<{ id: string; text: string; votes: number }>;
}

export interface ChatMessage {
  id: string;
  sort: number;
  kind: ChatMessageKind;
  /** Member id; null for system messages and day dividers. */
  authorId: string | null;
  text: string;
  /** In-world clock label, e.g. "21:04" or "2h". */
  time?: string;
  channelId?: string | null;
  /** Feed: the post this comment belongs to. */
  parentId?: string | null;
  replyToId?: string | null;
  /** @deprecated v1 single attachment (still shown). */
  media?: { src: string; mime: string } | null;
  /** Photos and videos (feed carousel, message photo grid). */
  attachments?: ChatMedia[];
  attach?: ChatAttach | null;
  /** Feed: shape of the photos. */
  aspect?: MediaAspect;
  /** emoji → member ids who reacted, plus extra anonymous reactions per emoji. */
  reactions?: Record<string, string[]>;
  reactionExtra?: Record<string, number>;
  /** Members who liked it, plus extra anonymous likes. */
  likedBy?: string[];
  likes?: number;
  /** Feed: comment total shown ("View all 1,204 comments") — at least the comments written here. */
  comments?: number;
  shares?: number;
  reposts?: number;
  views?: number;
  saves?: number;
  /** Timeline: quoted post. */
  quoteId?: string | null;
  /** Feed post extras. */
  location?: string;
  audio?: string;
  sponsored?: boolean;
  /** Feed comment: "liked by the author". */
  authorLiked?: boolean;
  /** Pinned comment (feed) / pinned message (server). */
  pinned?: boolean;
  starred?: boolean;
  forwarded?: boolean;
  /** Server: thread started from this message. */
  thread?: { name: string; count: number } | null;
  status?: ChatStatus;
  edited?: boolean;
  /** Unsent: shows as "This message was deleted". */
  deleted?: boolean;
  /** Kept out of the published wiki and Manuscript. */
  hidden?: boolean;
}

export interface ChatData {
  settings: ChatSettings;
  members: ChatMember[];
  channels: ChatChannel[];
  messages: ChatMessage[];
}

export const CHAT_SKINS: Array<{ value: ChatSkin; label: string; icon: string; hint: string }> = [
  { value: "messenger", label: "Messenger", icon: "message-circle", hint: "A group chat on a phone" },
  { value: "server", label: "Server", icon: "hash", hint: "Channels, roles and threads" },
  { value: "feed", label: "Feed", icon: "image", hint: "Posts, likes and comments" },
];

export const FEED_LAYOUTS: Array<{ value: FeedLayout; label: string; icon: string; hint: string }> = [
  { value: "photo", label: "Photos", icon: "image", hint: "Square photos, stories, likes and comments" },
  { value: "timeline", label: "Timeline", icon: "text", hint: "Short posts, replies, reposts and views" },
  { value: "video", label: "Videos", icon: "clapperboard", hint: "Full-screen clips with a side bar" },
];

export const ATTACH_TYPES: Array<{ type: AttachType; label: string; icon: string }> = [
  { type: "voice", label: "Voice note", icon: "mic" },
  { type: "file", label: "File", icon: "file-text" },
  { type: "location", label: "Location", icon: "map-pin" },
  { type: "link", label: "Link preview", icon: "link" },
  { type: "call", label: "Call", icon: "phone" },
  { type: "poll", label: "Poll", icon: "chart-bar" },
  { type: "contact", label: "Contact", icon: "contact" },
];

export const ASPECTS: Array<{ value: MediaAspect; label: string; ratio: string }> = [
  { value: "auto", label: "Original", ratio: "" },
  { value: "square", label: "Square", ratio: "1 / 1" },
  { value: "portrait", label: "Portrait", ratio: "4 / 5" },
  { value: "landscape", label: "Wide", ratio: "1.91 / 1" },
  { value: "tall", label: "Tall", ratio: "9 / 16" },
];

export const QUICK_REACTIONS = ["❤️", "😂", "😮", "😢", "🙏", "👍", "🔥", "💀"];

export const DEFAULT_CHAT_SETTINGS: ChatSettings = {
  skin: "messenger",
  name: "Group chat",
  povId: null,
  avatarUrl: null,
  receipts: true,
  showTimes: true,
  looks: {},
  clock: "9:41",
  battery: 82,
  feedLayout: "photo",
  stories: true,
};

/** Initial document content for a new chat. */
export function emptyChat() {
  return {
    settings: { ...DEFAULT_CHAT_SETTINGS },
    members: {},
    channels: { general: { id: "general", name: "general", category: "Text channels", type: "text", sort: 1 } },
    messages: {},
  };
}

export function attachDefaults(type: AttachType): ChatAttach {
  switch (type) {
    case "voice":
      return { type, duration: "0:18" };
    case "file":
      return { type, title: "notes.pdf", subtitle: "1.2 MB" };
    case "location":
      return { type, title: "Pinned location", subtitle: "" };
    case "link":
      return { type, title: "Link title", subtitle: "A short description of the page.", url: "example.com" };
    case "call":
      return { type, callType: "voice", duration: "4:12", missed: false };
    case "poll":
      return {
        type,
        title: "Where are we meeting?",
        subtitle: "Select one",
        options: [
          { id: "o1", text: "The pier", votes: 2 },
          { id: "o2", text: "Usual café", votes: 1 },
        ],
      };
    case "contact":
      return { type, title: "Contact name", subtitle: "+00 000 000 000" };
  }
}

type Json = Record<string, any>;
const list = <T>(v: unknown): T[] => (Array.isArray(v) ? v : v && typeof v === "object" ? Object.values(v as Json) : []) as T[];
const bySort = (a: { sort?: number }, b: { sort?: number }) => (a.sort ?? 0) - (b.sort ?? 0);

/** Document content (collections as objects or arrays) → sorted arrays with defaults filled in. */
export function normalizeChat(content: unknown): ChatData {
  const c = (content && typeof content === "object" ? content : {}) as Json;
  return {
    settings: { ...DEFAULT_CHAT_SETTINGS, ...((c.settings ?? {}) as Partial<ChatSettings>) },
    members: list<ChatMember>(c.members).filter((m) => m && m.id).sort(bySort),
    channels: list<ChatChannel>(c.channels).filter((m) => m && m.id).sort(bySort),
    messages: list<ChatMessage>(c.messages)
      .filter((m) => m && m.id)
      .map((m) => ({ ...m, kind: m.kind ?? "text", text: m.text ?? "" }))
      .sort(bySort),
  };
}

/** Published copy: hidden messages (and comments on hidden posts) removed. */
export function sanitizeChat(content: Json): Json {
  const hidden = new Set(list<ChatMessage>(content.messages).filter((m) => m?.hidden).map((m) => m.id));
  const messages = Object.fromEntries(
    Object.entries((content.messages ?? {}) as Json).filter(([, m]) => m && !m.hidden && !(m.parentId && hidden.has(m.parentId))),
  );
  return { ...content, messages };
}

export function hueOf(s: string) {
  let h = 7;
  for (const ch of s) h = (h * 31 + ch.charCodeAt(0)) % 360;
  return h;
}

export const nameColor = (m: Pick<ChatMember, "color" | "name">, mode: ChatMode = "dark") =>
  m.color || `hsl(${hueOf(m.name || "?")} ${mode === "dark" ? "70% 68%" : "60% 38%"})`;

/** Photos/videos of a message (v1 `media` + `attachments`). */
export const mediaOf = (m: ChatMessage): ChatMedia[] => [...(m.media?.src ? [{ id: "media", ...m.media }] : []), ...(m.attachments ?? [])];

export const likeCount = (m: ChatMessage) => (m.likes ?? 0) + (m.likedBy?.length ?? 0);

/** [emoji, total, member ids] for every reaction with a count. */
export function reactionList(m: ChatMessage): Array<[string, number, string[]]> {
  const keys = new Set([...Object.keys(m.reactions ?? {}), ...Object.keys(m.reactionExtra ?? {})]);
  return [...keys].map((e) => [e, (m.reactions?.[e]?.length ?? 0) + (m.reactionExtra?.[e] ?? 0), m.reactions?.[e] ?? []] as [string, number, string[]]).filter(([, n]) => n > 0);
}

/** 1234 → "1.2K", 3400000 → "3.4M". */
export function compact(n: number) {
  const f = (v: number, s: string) => `${v.toFixed(v < 10 ? 1 : 0).replace(/\.0$/, "")}${s}`;
  if (n >= 1e9) return f(n / 1e9, "B");
  if (n >= 1e6) return f(n / 1e6, "M");
  if (n >= 1e4) return f(n / 1e3, "K");
  return n.toLocaleString("en-US");
}

/** Only one to three emoji → shown big, without a bubble. */
export function isJumbo(text: string) {
  const t = text.trim();
  if (!t || t.length > 24 || !/^[\p{Extended_Pictographic}\p{Emoji_Component}‍️\s]+$/u.test(t) || /[0-9#*]/.test(t)) return false;
  const seg = typeof Intl !== "undefined" && "Segmenter" in Intl ? [...new Intl.Segmenter().segment(t.replace(/\s/g, ""))].length : t.length / 2;
  return seg <= 3;
}

/** Next sort key after every message. */
export const nextSort = (items: Array<{ sort: number }>) => items.reduce((n, m) => Math.max(n, m.sort ?? 0), 0) + 1;

/** Messages shown in one skin/channel (feed: posts and system lines; comments are grouped per post). */
export function visibleMessages(data: ChatData, skin: ChatSkin, channelId?: string | null) {
  const top = data.messages.filter((m) => !m.parentId);
  if (skin === "feed") return top.filter((m) => m.kind !== "day");
  if (skin !== "server") return top;
  const first = data.channels.find((c) => c.type !== "voice")?.id ?? data.channels[0]?.id ?? null;
  const ch = channelId ?? first;
  return top.filter((m) => (m.channelId ?? first) === ch);
}

const GUEST_FIRST = ["Juniper", "Remy", "Ada", "Kit", "Noor", "Otis", "Wren", "Sol", "Ines", "Bram", "Tali", "Milo", "Esme", "Cato", "Lark", "Iris", "Dov", "Pia"];
const GUEST_LAST = ["Vale", "Hart", "Okafor", "Lund", "Reyes", "Moss", "Quint", "Arden", "Sato", "Fenn", "Rowe", "Kaur", "Blythe", "Voss"];
const HANDLE_A = ["salt", "night", "paper", "moth", "static", "harbour", "velvet", "tiny", "late", "cloud", "rust", "honey", "quiet", "neon", "fern"];
const HANDLE_B = ["and.ink", "owl", "_club", "lights", "fox", "kid", "tapes", "diaries", ".exe", "ghost", "wave", "crumbs", "hours", "bloom"];

/** A believable stranger for comments, unknown numbers and passers-by. */
export function randomGuest(seed = Math.random()) {
  const r = (n: number, k: number) => Math.floor(((seed * 9973 * (k + 1)) % 1) * n);
  const pick = <T>(xs: T[], k: number) => xs[r(xs.length, k)];
  const name = `${pick(GUEST_FIRST, 1)} ${pick(GUEST_LAST, 2)}`;
  const handle = `${pick(HANDLE_A, 3)}${pick(HANDLE_B, 4)}${r(10, 5) > 5 ? r(99, 6) : ""}`;
  return { name, handle };
}

const describeAttach = (a: ChatAttach) => {
  switch (a.type) {
    case "voice":
      return `[voice note ${a.duration ?? ""}]`.replace(" ]", "]");
    case "file":
      return `[file: ${a.title ?? "file"}]`;
    case "location":
      return `[location: ${a.title ?? ""}]`;
    case "link":
      return `[link: ${a.title ?? a.url ?? ""}]`;
    case "call":
      return `[${a.missed ? "missed " : ""}${a.callType ?? "voice"} call${a.duration && !a.missed ? ` ${a.duration}` : ""}]`;
    case "poll":
      return `[poll: ${a.title ?? ""} — ${(a.options ?? []).map((o) => `${o.text} (${o.votes})`).join(", ")}]`;
    case "contact":
      return `[contact: ${a.title ?? ""}]`;
  }
};

/** Plain-text transcript ("Name: text"), for exports and search. */
export function chatTranscript(data: ChatData, nameOf: (m: ChatMember) => string = (m) => m.name): string[] {
  const members = new Map(data.members.map((m) => [m.id, m]));
  const who = (id: string | null) => (id && members.get(id) ? nameOf(members.get(id)!) : "Someone");
  const body = (m: ChatMessage) =>
    m.deleted ? "This message was deleted" : [mediaOf(m).length ? `[${mediaOf(m).length === 1 ? "photo" : `${mediaOf(m).length} photos`}]` : "", m.attach ? describeAttach(m.attach) : "", m.text].filter(Boolean).join(" ");
  const out: string[] = [];
  for (const m of data.messages) {
    if (m.parentId) continue;
    if (m.kind === "day") out.push(`— ${m.text} —`);
    else if (m.kind === "system") out.push(`(${m.text})`);
    else {
      out.push(`${who(m.authorId)}${m.time ? ` (${m.time})` : ""}: ${body(m)}`);
      for (const c of data.messages.filter((x) => x.parentId === m.id && x.kind === "text")) out.push(`    ${who(c.authorId)}: ${body(c)}`);
    }
  }
  return out;
}
