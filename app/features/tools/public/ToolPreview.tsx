// Interactive demos for public tool pages (no workspace, no persistence).
import { useEffect, useMemo, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { LIBRARY, DEFAULT_PADS, SceneCover, ScenePhotoCredits } from "../audio/library";
import { useAmbience } from "../audio/player";
import { TOOL_BLOCKS } from "../blocks";
import { ChatView } from "../chat/ChatView";
import { CHAT_SKINS, DEFAULT_CHAT_SETTINGS, FEED_LAYOUTS, type ChatData, type ChatMessage, type ChatSkin, type FeedLayout } from "../chat/types";
import type { CatalogTool } from "../catalog";
import { SAMPLE_SCENE, WalkPlayer } from "../dialogue/shared";
import { DAYS_PER_MONTH, clock, exampleNetwork, initSim, priceOf, step } from "../trade/sim";
import { ToolGlyph } from "../ui";

export function ToolPreview({ tool }: { tool: CatalogTool }) {
  switch (tool.slug) {
    case "dialogue":
    case "conversation":
      return (
        <Frame label="Walk mode · an original sample scene" hint="Press 1–9 to choose, Backspace to go back">
          <div className="h-[440px]">
            <WalkPlayer nodes={SAMPLE_SCENE.nodes} startId={SAMPLE_SCENE.startId} resolveSpeaker={(n) => ({ name: n.speaker, coverUrl: null })} />
          </div>
        </Frame>
      );
    case "chat":
      return <ChatPreview />;
    case "soundscapes":
      return <AudioPreview />;
    case "trade-routes":
      return <TradePreview />;
    case "radar-chart":
      return <BlockPreview slug={tool.slug} />;
    default:
      return (
        <div className="relative grid h-72 place-items-center overflow-hidden rounded-3xl border border-white/10 bg-[radial-gradient(circle_at_30%_20%,rgba(196,181,253,.18),transparent_60%),radial-gradient(circle_at_80%_90%,rgba(125,211,252,.12),transparent_55%)]">
          <div className="text-center">
            <ToolGlyph tool={tool} size={88} className="mx-auto rounded-3xl" />
            <p className="mt-5 font-display text-2xl text-white/90">{tool.tagline}</p>
            <div className="mt-3 flex flex-wrap justify-center gap-1.5">
              {tool.categories.map((c) => (
                <span key={c} className="rounded-full border border-white/10 px-2.5 py-0.5 text-[11px] text-white/60">
                  {c}
                </span>
              ))}
            </div>
          </div>
        </div>
      );
  }
}

function Frame({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-3xl border border-white/10 bg-[#110e19]/90 shadow-2xl">
      <div className="flex items-center gap-2 border-b border-white/5 px-4 py-2 text-[11px] text-white/50">
        <span className="h-2 w-2 rounded-full bg-emerald-400/80" />
        {label}
        <div className="flex-1" />
        {hint && <span className="hidden sm:inline">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function AudioPreview() {
  const player = useAmbience();
  const scenes = LIBRARY.filter((_, i) => i % 3 === 0).slice(0, 6);
  return (
    <Frame label="Everything you hear is generated live in your browser">
      <div className="grid gap-4 p-4 lg:grid-cols-[1.4fr_1fr]">
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
          {scenes.map((s) => {
            const on = player.playingId === s.id;
            return (
              <button key={s.id} onClick={() => (on ? player.stop() : player.play(s))} className={cn("group overflow-hidden rounded-xl border text-left", on ? "border-violet-300/70" : "border-white/10")}>
                <div className="relative aspect-[16/10]">
                  <SceneCover scene={s} className="h-full w-full" />
                  <span className={cn("absolute inset-0 grid place-items-center bg-black/30 transition", on ? "opacity-100" : "opacity-0 group-hover:opacity-100")}>
                    <span className="grid h-9 w-9 place-items-center rounded-full bg-white text-neutral-900">
                      <Icon name={on ? "pause" : "play"} size={14} />
                    </span>
                  </span>
                </div>
                <div className="px-2 py-1.5 text-xs">
                  <div className="truncate font-medium text-white/90">{s.name}</div>
                  <div className="text-[10px] text-white/45">{s.category}</div>
                </div>
              </button>
            );
          })}
          <ScenePhotoCredits className="col-span-full text-white/45 hover:text-white/80" />
        </div>
        <div>
          <div className="mb-2 text-[11px] text-white/50">Soundboard</div>
          <div className="grid grid-cols-3 gap-2">
            {DEFAULT_PADS.slice(0, 9).map((p) => (
              <button
                key={p.id}
                onClick={() => player.pad(p.source)}
                className="aspect-square rounded-xl p-2 text-left text-xs font-semibold text-neutral-900 transition active:scale-95"
                style={{ background: `linear-gradient(145deg, ${p.color}, color-mix(in oklab, ${p.color} 55%, black))` }}
              >
                {p.label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </Frame>
  );
}

function TradePreview() {
  const net = useMemo(() => {
    let n = 0;
    return exampleNetwork(() => `x${n++}`);
  }, []);
  const [sim, setSim] = useState(() => initSim(net.markets, net.goods));
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    if (!playing) return;
    const id = setInterval(() => setSim((s) => step(s, net.markets, net.routes, net.goods)), 220);
    return () => clearInterval(id);
  }, [playing, net]);
  const c = clock(sim.t);
  const pos = (id: string) => {
    const m = net.markets.find((x) => x.id === id)!;
    return { x: m.x + 60, y: m.y + 50 };
  };
  const grain = net.goods[0];
  return (
    <Frame label="A simulated trade network">
      <div className="relative">
        <svg viewBox="0 0 1000 600" className="w-full">
          <defs>
            <radialGradient id="tp-bg" cx="50%" cy="40%" r="70%">
              <stop offset="0" stopColor="#1f1a2e" />
              <stop offset="1" stopColor="#0c0a12" />
            </radialGradient>
          </defs>
          <rect width="1000" height="600" fill="url(#tp-bg)" />
          {net.routes.map((r) => {
            const a = pos(r.source);
            const b = pos(r.target);
            return <line key={r.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="rgba(255,255,255,.25)" strokeWidth={2} strokeDasharray={r.risk >= 0.15 ? "8 6" : undefined} />;
          })}
          {sim.shipments.map((s) => {
            const r = net.routes.find((x) => x.id === s.routeId)!;
            const a = pos(s.from);
            const b = pos(s.to);
            const p = Math.min(1, (sim.t - s.departed) / Math.max(1, s.arrives - s.departed));
            const g = net.goods.find((x) => x.id === s.goodId);
            return r ? <circle key={s.id} cx={a.x + (b.x - a.x) * p} cy={a.y + (b.y - a.y) * p} r={5} fill={s.lost ? "#f87171" : g?.color} /> : null;
          })}
          {net.markets.map((m) => {
            const { x, y } = pos(m.id);
            const hist = sim.history[m.id]?.[grain.id] ?? [];
            const price = hist[hist.length - 1] ?? priceOf(grain, 20, 0);
            const min = Math.min(...hist);
            const max = Math.max(...hist);
            const pts = hist.slice(-40).map((v, i, arr) => `${x - 50 + (i / Math.max(1, arr.length - 1)) * 100},${y + 56 - ((v - min) / (max - min || 1)) * 22}`).join(" ");
            return (
              <g key={m.id}>
                <circle cx={x} cy={y} r={24} fill="#1a1526" stroke="#c4b5fd" strokeWidth={2} />
                <text x={x} y={y + 5} textAnchor="middle" fontSize="16" fill="#e8e6f0">
                  ⚓
                </text>
                <text x={x} y={y - 34} textAnchor="middle" fontSize="16" fill="#e8e6f0" fontWeight={600}>
                  {m.name}
                </text>
                <text x={x} y={y + 42} textAnchor="middle" fontSize="12" fill="#facc15">
                  grain {price.toFixed(1)}
                </text>
                {hist.length > 1 && <polyline points={pts} fill="none" stroke="#facc15" strokeWidth={1.5} opacity={0.7} />}
              </g>
            );
          })}
        </svg>
        <div className="absolute top-3 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-xl border border-white/10 bg-black/60 px-2 py-1 text-xs text-white/80 backdrop-blur">
          <button aria-label={playing ? "Pause" : "Play"} onClick={() => setPlaying(!playing)} className="grid h-6 w-6 place-items-center rounded-md bg-white text-neutral-900">
            <Icon name={playing ? "pause" : "play"} size={12} />
          </button>
          <span className="tabular-nums">
            {c.season}, Month {c.month} · {playing ? "running" : "paused"} · {c.day}/{DAYS_PER_MONTH}
          </span>
        </div>
      </div>
    </Frame>
  );
}

const DEMO_MEMBERS = [
  { id: "mara", name: "Mara Quell", handle: "mara.q", role: "Keeper", verified: true, status: "online" as const, sort: 1, followers: 12400, following: 310, bio: "Lighthouse keeper (unofficially) 🌊\nDrawing the coast one fog at a time." },
  { id: "theo", name: "Theo Aldine", handle: "theo_draws", status: "idle" as const, statusText: "sketching 🎨", sort: 2 },
  { id: "priya", name: "Priya Sen", handle: "priyasen", status: "dnd" as const, sort: 3 },
  { id: "g1", name: "Remy Hart", handle: "saltwater.fern", guest: true, sort: 4 },
  { id: "g2", name: "Harbour Bot", handle: "harbourbot", guest: true, bot: true, sort: 5 },
];

/** An original, generated "photo" (no external assets). */
const photo = (h: number, sun = true) =>
  `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400' viewBox='0 0 400 400'><defs><linearGradient id='s' x1='0' y1='0' x2='0' y2='1'><stop offset='0' stop-color='hsl(${h},70%,64%)'/><stop offset='1' stop-color='hsl(${(h + 40) % 360},65%,34%)'/></linearGradient></defs><rect width='400' height='400' fill='url(#s)'/>${sun ? "<circle cx='285' cy='140' r='46' fill='#ffe8b0' opacity='.9'/>" : ""}<path d='M0 292 Q100 250 200 286 T400 270 V400 H0Z' fill='#10243a' opacity='.86'/><path d='M120 292 v-112 l12-18 12 18 v112' fill='#f5f0e6'/><rect x='124' y='174' width='16' height='10' fill='#ffd36b'/></svg>`,
  )}`;

function chatDemo(skin: ChatSkin, feedLayout: FeedLayout): ChatData {
  const t = (id: string, sort: number, authorId: string, text: string, extra: Partial<ChatMessage> = {}): ChatMessage => ({ id, sort, kind: "text", authorId, text, ...extra });
  const img = (id: string, h: number, sun?: boolean) => ({ id, src: photo(h, sun), mime: "image/svg+xml" });
  const settings = {
    ...DEFAULT_CHAT_SETTINGS,
    skin,
    feedLayout,
    povId: "mara",
    name: skin === "server" ? "Lantern Club" : skin === "feed" ? "glimpse" : "Night shift 🌙",
    typingIds: skin === "feed" ? [] : ["priya"],
    pinnedId: skin === "messenger" ? "m6" : null,
  };
  const channels = [
    { id: "general", name: "general", topic: "Harbour watch & gossip", category: "Harbour", type: "text" as const, sort: 1 },
    { id: "sightings", name: "sightings", category: "Harbour", type: "text" as const, unread: true, mentions: 2, sort: 2 },
    { id: "news", name: "announcements", category: "Harbour", type: "announce" as const, sort: 3 },
    { id: "pier", name: "The Pier", category: "Voice", type: "voice" as const, voiceIds: ["theo", "priya"], sort: 4 },
  ];
  if (skin === "feed")
    return {
      settings,
      members: DEMO_MEMBERS,
      channels,
      messages: [
        t("p1", 1, "mara", "Finished the lighthouse series at 3am. Worth it? 🌊 #coast #sketchbook", {
          time: "2h",
          attachments: [img("a1", 12), img("a2", 200, false), img("a3", 280)],
          likedBy: ["priya"],
          likes: 1283,
          comments: 214,
          reposts: 96,
          views: 48200,
          shares: 57,
          saves: 312,
          location: "North Pier",
          audio: "sea shanty (slowed)",
        }),
        t("c1", 2, "priya", "WORTH IT. The fog on the left!!", { parentId: "p1", time: "1h", likes: 41, authorLiked: true, pinned: true }),
        t("c2", 3, "g1", "is this the old keeper's light?? my gran used to talk about it", { parentId: "p1", time: "58m", likes: 12 }),
        t("c3", 4, "mara", "@saltwater.fern it is — and it was lit again last night 👀", { parentId: "p1", replyToId: "c2", time: "40m", likes: 88 }),
        t("p2", 5, "theo", "Day 3 of learning the old harbour songs. My neighbours are thrilled.", { time: "5h", likes: 42, comments: 7, views: 3100, reposts: 3 }),
      ],
    };
  return {
    settings,
    members: DEMO_MEMBERS,
    channels,
    messages: [
      { id: "d1", sort: 0, kind: "day", authorId: null, text: "Today" },
      t("m1", 1, "theo", "who left the lighthouse door open", { time: "23:02" }),
      t("m2", 2, "priya", "not me. I was asleep like a **normal person**", { time: "23:03", reactions: { "😂": ["mara"] }, reactionExtra: { "😂": 1 } }),
      t("m3", 3, "mara", "It was open when I got there.", { time: "23:05", attachments: [img("x1", 230, false)] }),
      t("m4", 4, "mara", "And the lamp was already lit.", { time: "23:05", status: "read" }),
      t("m5", 5, "theo", "…Mara, the keeper retired in March", { time: "23:07", replyToId: "m4", reactions: { "😮": ["priya", "mara"] } }),
      t("m6", 6, "priya", "", { time: "23:08", attach: { type: "poll", title: "Are we going back up there?", subtitle: "Select one", options: [{ id: "o1", text: "Tonight", votes: 2 }, { id: "o2", text: "In daylight, like sane people", votes: 1 }] } }),
      { id: "s1", sort: 7, kind: "system", authorId: null, text: "Priya renamed the group “Night shift 🌙”" },
      t("m7", 8, "theo", "", { time: "23:10", attach: { type: "voice", duration: "0:24" } }),
      t("m8", 9, "g2", "Tide alert: high water at 23:41. Stay off the causeway.", { time: "23:11" }),
      t("m9", 10, "mara", "🔦", { time: "23:12", status: "delivered" }),
    ],
  };
}

function ChatPreview() {
  const [skin, setSkin] = useState<ChatSkin>("messenger");
  const [layout, setLayout] = useState<FeedLayout>("photo");
  const data = useMemo(() => chatDemo(skin, layout), [skin, layout]);
  const tab = (on: boolean) => cn("flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-medium", on ? "bg-white/15 text-white" : "text-white/55 hover:text-white");
  return (
    <Frame label="An original sample chat — switch the app" hint="Same world, three kinds of screen">
      <div className="flex flex-col items-center gap-3 p-4">
        <div className="flex flex-wrap justify-center gap-2">
          <div className="flex gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
            {CHAT_SKINS.map((s) => (
              <button key={s.value} type="button" onClick={() => setSkin(s.value)} className={tab(skin === s.value)}>
                <Icon name={s.icon} size={13} /> {s.label}
              </button>
            ))}
          </div>
          {skin === "feed" && (
            <div className="flex gap-1 rounded-xl border border-white/10 bg-black/30 p-1">
              {FEED_LAYOUTS.map((l) => (
                <button key={l.value} type="button" onClick={() => setLayout(l.value)} className={tab(layout === l.value)}>
                  <Icon name={l.icon} size={13} /> {l.label}
                </button>
              ))}
            </div>
          )}
        </div>
        <ChatView
          data={{ ...data, settings: { ...data.settings, looks: skin === "feed" ? { feed: { preset: layout === "timeline" ? "pulse" : layout === "video" ? "reel" : "gallery" } } : {} } }}
          frame
          height={skin === "server" ? 460 : 640}
          className={skin === "server" ? "w-full" : undefined}
        />
      </div>
    </Frame>
  );
}

function BlockPreview({ slug }: { slug: string }) {
  const def = TOOL_BLOCKS[slug];
  const [data, setData] = useState<Record<string, any>>(() => def.initialData());
  const C = def.Component;
  return (
    <Frame label={`${def.name} — as a block inside a card`}>
      <div className="p-4">
        <C data={data} onChange={setData} />
      </div>
    </Frame>
  );
}
