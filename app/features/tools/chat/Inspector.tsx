// Chat inspector: edit whatever is selected — the screen (look, header, layout, channels, people), a member,
// or a message / post / comment (author, media, attachment, counts, flags, order).
import { useState, type ReactNode } from "react";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { NumberInput } from "~/components/ui/NumberInput";
import { Switch, Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { Slider } from "~/components/ui/Slider";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { newId } from "~/lib/ids";
import { useWorkspace } from "~/workspace/context";
import { CardPicker } from "../cards";
import { LOOK_PRESETS, WALLPAPERS, lookOf, paletteFor, presetOf } from "./looks";
import { ChatAvatar, type ResolvedMember } from "./parts";
import {
  ASPECTS,
  ATTACH_TYPES,
  FEED_LAYOUTS,
  QUICK_REACTIONS,
  attachDefaults,
  likeCount,
  mediaOf,
  reactionList,
  type AttachType,
  type ChatAttach,
  type ChatChannel,
  type ChatData,
  type ChatLook,
  type ChatMember,
  type ChatMessage,
  type ChatSettings,
  type Presence,
} from "./types";

export type Selection = { type: "msg" | "member"; id: string } | null;

export interface ChatOps {
  data: ChatData;
  resolve: (m: ChatMember) => ResolvedMember;
  setSettings: (patch: Partial<ChatSettings>) => void;
  /** Patch the current skin's look (null = back to the preset's colours). */
  setLook: (patch: Partial<ChatLook> | null) => void;
  updateMsg: (id: string, patch: Partial<ChatMessage>) => void;
  removeMsg: (m: ChatMessage) => void;
  move: (m: ChatMessage, dir: -1 | 1) => void;
  duplicate: (m: ChatMessage) => void;
  addMember: (patch: Partial<ChatMember>) => string;
  updateMember: (id: string, patch: Partial<ChatMember>) => void;
  removeMember: (id: string) => void;
  newGuest: () => string;
  addChannel: () => void;
  updateChannel: (id: string, patch: Partial<ChatChannel>) => void;
  removeChannel: (id: string) => void;
  select: (sel: Selection) => void;
  readOnly: boolean;
}

const field = "h-8 w-full min-w-0 rounded-lg border border-line bg-white/[0.04] px-2.5 text-[13px] outline-none focus:border-accent/60";
const selectCls = "h-8 pl-2.5 text-[13px]";
const chip = "flex h-7 items-center gap-1.5 rounded-lg px-2 text-xs";

// ─── Small controls ─────────────────────────────────────────────────────────

function Section({ title, icon, children, right }: { title: string; icon?: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="border-b border-line/50 px-3 py-3">
      <h4 className="mb-2.5 flex items-center gap-1.5 text-[11px] font-semibold tracking-wide text-muted uppercase">
        {icon && <Icon name={icon} size={12} />}
        <span className="flex-1">{title}</span>
        {right}
      </h4>
      <div className="space-y-2.5">{children}</div>
    </section>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3 text-[13px]">
      <span className="min-w-0 text-fg/85" title={hint}>
        {label}
      </span>
      <div className="flex shrink-0 items-center gap-1.5">{children}</div>
    </div>
  );
}

function Stack({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-[12px] text-fg/70">{label}</span>
      {children}
    </label>
  );
}

function Txt({ value, onChange, placeholder, rows }: { value: string | undefined; onChange: (v: string) => void; placeholder?: string; rows?: number }) {
  return rows ? (
    <textarea value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} rows={rows} className={cn(field, "h-auto resize-y py-1.5 leading-snug")} />
  ) : (
    <input value={value ?? ""} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={field} />
  );
}

function Num({ value, onChange, min = 0, className }: { value: number | undefined; onChange: (v: number) => void; min?: number; className?: string }) {
  return (
    <NumberInput
      min={min}
      value={value ?? 0}
      onChange={(e) => onChange(Math.max(min, Math.round(Number(e.target.value) || 0)))}
      className={cn(field, "h-7 w-24 text-right tabular-nums", className)}
    />
  );
}

function Toggle({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return <Switch checked={checked} onCheckedChange={onChange} />;
}

function Seg<T extends string>({ value, options, onChange }: { value: T; options: Array<{ value: T; label: string; icon?: string }>; onChange: (v: T) => void }) {
  return (
    <div className="flex w-full gap-0.5 rounded-lg bg-white/[0.04] p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => onChange(o.value)}
          className={cn("flex h-7 flex-1 items-center justify-center gap-1 rounded-md px-1.5 text-[12px]", value === o.value ? "bg-white/12 text-fg shadow-sm" : "text-muted hover:text-fg")}
        >
          {o.icon && <Icon name={o.icon} size={12} />}
          {o.label}
        </button>
      ))}
    </div>
  );
}

function Swatch({ value, onChange, onReset, label }: { value: string | undefined; onChange: (c: string) => void; onReset?: () => void; label: string }) {
  return (
    <span className="flex items-center gap-1">
      {value && onReset && (
        <button type="button" onClick={onReset} className="text-[11px] text-muted hover:text-fg">
          reset
        </button>
      )}
      <ColorPicker
        value={value && value.startsWith("#") ? value : ""}
        onChange={onChange}
        trigger={<button type="button" aria-label={label} className="h-7 w-7 shrink-0 rounded-lg border border-line" style={{ background: value || "transparent" }} />}
      />
    </span>
  );
}

function MemberSelect({ ops, value, onChange, allowNone, noneLabel = "Nobody" }: { ops: ChatOps; value: string | null | undefined; onChange: (id: string | null) => void; allowNone?: boolean; noneLabel?: string }) {
  const chars = ops.data.members.filter((m) => !m.guest);
  const guests = ops.data.members.filter((m) => m.guest);
  return (
    <Select value={value ?? ""} onChange={(e) => onChange(e.target.value || null)} className={selectCls}>
      {(allowNone || !value) && <option value="">{noneLabel}</option>}
      {chars.length > 0 && (
        <optgroup label="Characters">
          {chars.map((m) => (
            <option key={m.id} value={m.id}>
              {ops.resolve(m).name}
            </option>
          ))}
        </optgroup>
      )}
      {guests.length > 0 && (
        <optgroup label="Guests">
          {guests.map((m) => (
            <option key={m.id} value={m.id}>
              {ops.resolve(m).name}
              {m.handle ? ` (@${m.handle.replace(/^@/, "")})` : ""}
            </option>
          ))}
        </optgroup>
      )}
    </Select>
  );
}

function MemberChips({ ops, value, onToggle }: { ops: ChatOps; value: string[]; onToggle: (id: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {ops.data.members.map((m) => {
        const on = value.includes(m.id);
        const r = ops.resolve(m);
        return (
          <button key={m.id} type="button" onClick={() => onToggle(m.id)} className={cn(chip, "h-6 pl-0.5", on ? "bg-accent/25 text-fg" : "bg-white/[0.05] text-muted hover:text-fg")}>
            <ChatAvatar name={r.name} url={r.avatarUrl} size={18} />
            <span className="max-w-24 truncate">{r.name.split(" ")[0]}</span>
          </button>
        );
      })}
    </div>
  );
}

const toggleIn = (list: string[] | undefined, id: string) => (list?.includes(id) ? list.filter((x) => x !== id) : [...(list ?? []), id]);

// ─── Inspector ──────────────────────────────────────────────────────────────

export function Inspector({ ops, sel, onClose }: { ops: ChatOps; sel: Selection; onClose: () => void }) {
  const msg = sel?.type === "msg" ? ops.data.messages.find((m) => m.id === sel.id) : undefined;
  const member = sel?.type === "member" ? ops.data.members.find((m) => m.id === sel.id) : undefined;
  const title = msg ? (msg.kind === "day" ? "Day divider" : msg.kind === "system" ? "System line" : ops.data.settings.skin === "feed" ? (msg.parentId ? "Comment" : "Post") : "Message") : member ? "Person" : "Screen";
  return (
    <aside className="flex w-[310px] shrink-0 flex-col border-l border-line/60 bg-black/15">
      <div className="flex h-11 shrink-0 items-center gap-1 border-b border-line/60 px-2">
        {(msg || member) && (
          <Tooltip content="Back to the screen settings">
            <button type="button" aria-label="Back" onClick={() => ops.select(null)} className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-fg">
              <Icon name="arrow-left" size={15} />
            </button>
          </Tooltip>
        )}
        <span className="flex-1 px-1 text-[13px] font-semibold">{title}</span>
        <Tooltip content="Hide inspector">
          <button type="button" aria-label="Hide inspector" onClick={onClose} className="grid h-7 w-7 place-items-center rounded-lg text-muted hover:bg-white/10 hover:text-fg">
            <Icon name="panel-right-close" size={15} />
          </button>
        </Tooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {msg ? <MessagePanel key={msg.id} ops={ops} m={msg} /> : member ? <MemberPanel key={member.id} ops={ops} m={member} /> : <ScreenPanel ops={ops} />}
      </div>
    </aside>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

function ScreenPanel({ ops }: { ops: ChatOps }) {
  const s = ops.data.settings;
  const skin = s.skin;
  const look = lookOf(s, skin);
  const preset = presetOf(skin, look.preset);
  const mode = look.mode ?? preset.mode;
  const texts = ops.data.messages.filter((m) => m.kind === "text" && !m.parentId);
  const layout = s.feedLayout ?? "photo";
  return (
    <>
      <Section title="Look" icon="palette" right={(look.accent || look.mine || look.other || look.wallpaper) && <button type="button" onClick={() => ops.setLook({ preset: preset.id, mode, accent: undefined, mine: undefined, other: undefined, wallpaper: undefined })} className="normal-case tracking-normal text-muted hover:text-fg">Reset colours</button>}>
        <div className="grid grid-cols-2 gap-1.5">
          {LOOK_PRESETS[skin].map((p) => {
            const pal = paletteFor({ ...s, looks: { ...(s.looks ?? {}), [skin]: { preset: p.id, mode } } }, skin);
            const on = p.id === preset.id;
            return (
              <button
                key={p.id}
                type="button"
                title={p.hint}
                onClick={() => {
                  ops.setLook({ preset: p.id, mode, accent: undefined, mine: undefined, other: undefined });
                  if (skin === "feed" && p.layout) ops.setSettings({ feedLayout: p.layout });
                }}
                className={cn("overflow-hidden rounded-lg border text-left transition", on ? "border-accent ring-1 ring-accent" : "border-line hover:border-white/30")}
              >
                <div className="flex h-11 items-stretch" style={{ background: pal.wall }}>
                  {skin === "server" && <span className="w-5" style={{ background: pal.sidebar }} />}
                  <span className="flex flex-1 flex-col justify-center gap-1 px-2">
                    <span className="h-2 w-12 rounded-full" style={{ background: skin === "messenger" ? pal.other : pal.muted, opacity: skin === "messenger" ? 1 : 0.5 }} />
                    <span className="ml-auto h-2 w-10 rounded-full" style={{ background: skin === "messenger" ? pal.mine : pal.accent }} />
                  </span>
                  {skin === "feed" && <Icon name="heart" size={14} className="m-1.5 self-end" style={{ color: pal.like, fill: pal.like }} />}
                </div>
                <div className="px-2 py-1">
                  <div className="text-[12px] font-medium">{p.name}</div>
                  <div className="truncate text-[10px] text-muted">{p.hint}</div>
                </div>
              </button>
            );
          })}
        </div>
        <Seg value={mode} options={[{ value: "dark", label: "Dark", icon: "moon" }, { value: "light", label: "Light", icon: "sun" }]} onChange={(v) => ops.setLook({ mode: v })} />
        <Row label="Accent">
          <Swatch label="Accent colour" value={look.accent} onChange={(c) => ops.setLook({ accent: c })} onReset={() => ops.setLook({ accent: undefined })} />
        </Row>
        {skin === "messenger" && (
          <>
            <Row label="My bubbles">
              <Swatch label="My bubble colour" value={look.mine} onChange={(c) => ops.setLook({ mine: c })} onReset={() => ops.setLook({ mine: undefined })} />
            </Row>
            <Row label="Their bubbles">
              <Swatch label="Their bubble colour" value={look.other} onChange={(c) => ops.setLook({ other: c })} onReset={() => ops.setLook({ other: undefined })} />
            </Row>
            <Stack label="Wallpaper">
              <div className="flex flex-wrap gap-1">
                {WALLPAPERS.map((w) => (
                  <button key={w.id} type="button" onClick={() => ops.setLook({ wallpaper: w.id })} className={cn(chip, (look.wallpaper ?? preset.wallpaper ?? "plain") === w.id ? "bg-white/12 text-fg" : "bg-white/[0.04] text-muted hover:text-fg")}>
                    {w.label}
                  </button>
                ))}
                <MediaPicker
                  accept="image"
                  onSelect={(x) => ops.setLook({ wallpaper: x.url })}
                  trigger={
                    <button type="button" className={cn(chip, /^(\/|http|data:)/.test(look.wallpaper ?? "") ? "bg-white/12 text-fg" : "bg-white/[0.04] text-muted hover:text-fg")}>
                      <Icon name="image" size={12} /> Photo
                    </button>
                  }
                />
                <ColorPicker
                  value={look.wallpaper?.startsWith("#") ? look.wallpaper : ""}
                  onChange={(c) => ops.setLook({ wallpaper: c })}
                  trigger={
                    <button type="button" className={cn(chip, look.wallpaper?.startsWith("#") ? "bg-white/12 text-fg" : "bg-white/[0.04] text-muted hover:text-fg")}>
                      <Icon name="paint-bucket" size={12} /> Colour
                    </button>
                  }
                />
              </div>
            </Stack>
          </>
        )}
      </Section>

      {skin === "feed" && (
        <Section title="Feed" icon="layout-list">
          <Seg value={layout} options={FEED_LAYOUTS.map((l) => ({ value: l.value, label: l.label, icon: l.icon }))} onChange={(v) => ops.setSettings({ feedLayout: v })} />
          <p className="text-[11px] text-muted">{FEED_LAYOUTS.find((l) => l.value === layout)?.hint}</p>
          {layout === "photo" && (
            <Row label="Stories row">
              <Toggle checked={s.stories !== false} onChange={(v) => ops.setSettings({ stories: v })} />
            </Row>
          )}
          <Stack label="Show">
            <Select value={s.profileId ?? ""} onChange={(e) => ops.setSettings({ profileId: e.target.value || null })} className={selectCls}>
              <option value="">The feed</option>
              {ops.data.members.map((m) => (
                <option key={m.id} value={m.id}>
                  {ops.resolve(m).name}'s profile
                </option>
              ))}
            </Select>
          </Stack>
        </Section>
      )}

      <Section title={skin === "server" ? "Server" : skin === "feed" ? "App" : "Chat header"} icon="smartphone">
        <Stack label={skin === "server" ? "Server name" : skin === "feed" ? "App name" : "Group name"}>
          <Txt value={s.name} onChange={(v) => ops.setSettings({ name: v })} />
        </Stack>
        <Row label={skin === "server" ? "Server icon" : "Group picture"}>
          {s.avatarUrl && (
            <button type="button" onClick={() => ops.setSettings({ avatarUrl: null })} className="text-[11px] text-muted hover:text-fg">
              remove
            </button>
          )}
          <MediaPicker
            accept="image"
            seed={s.name}
            onSelect={(x) => ops.setSettings({ avatarUrl: x.url })}
            trigger={
              <button type="button" className="rounded-full hover:opacity-80">
                <ChatAvatar name={s.name} url={s.avatarUrl} size={30} />
              </button>
            }
          />
        </Row>
        {skin === "messenger" && (
          <>
            <Stack label="Subtitle under the name">
              <Txt value={s.subtitle} onChange={(v) => ops.setSettings({ subtitle: v })} placeholder="auto: members / online / typing…" />
            </Stack>
            <Row label="Unread badge" hint="Number on the back arrow">
              <Num value={s.unread} onChange={(v) => ops.setSettings({ unread: v })} />
            </Row>
            <Stack label="Pinned message">
              <Select value={s.pinnedId ?? ""} onChange={(e) => ops.setSettings({ pinnedId: e.target.value || null })} className={selectCls}>
                <option value="">None</option>
                {texts.map((m) => (
                  <option key={m.id} value={m.id}>
                    {(m.text || "Attachment").slice(0, 48)}
                  </option>
                ))}
              </Select>
            </Stack>
          </>
        )}
        {skin === "feed" && (
          <Row label="Messages badge">
            <Num value={s.unread} onChange={(v) => ops.setSettings({ unread: v })} />
          </Row>
        )}
        {skin !== "feed" && (
          <Stack label="Typing right now">
            <MemberChips ops={ops} value={s.typingIds ?? []} onToggle={(id) => ops.setSettings({ typingIds: toggleIn(s.typingIds, id) })} />
          </Stack>
        )}
        <Row label="Time stamps">
          <Toggle checked={s.showTimes} onChange={(v) => ops.setSettings({ showTimes: v })} />
        </Row>
        {skin === "messenger" && (
          <Row label="Read ticks">
            <Toggle checked={s.receipts} onChange={(v) => ops.setSettings({ receipts: v })} />
          </Row>
        )}
        {skin !== "server" && (
          <>
            <Row label="Phone clock">
              <input value={s.clock ?? ""} onChange={(e) => ops.setSettings({ clock: e.target.value })} placeholder="9:41" className={cn(field, "h-7 w-24 text-right")} />
            </Row>
            <Row label={`Battery ${s.battery ?? 82}%`}>
              <Slider min={1} max={100} value={s.battery ?? 82} onChange={(v) => ops.setSettings({ battery: v })} className="w-28" aria-label="Battery" />
            </Row>
          </>
        )}
      </Section>

      {skin === "server" && <ChannelsSection ops={ops} />}

      <PeopleSection ops={ops} />
    </>
  );
}

function ChannelsSection({ ops }: { ops: ChatOps }) {
  const [open, setOpen] = useState<string | null>(null);
  return (
    <Section
      title="Channels"
      icon="hash"
      right={
        <button type="button" onClick={ops.addChannel} className="normal-case tracking-normal text-muted hover:text-fg">
          + Add
        </button>
      }
    >
      {ops.data.channels.map((c) => (
        <div key={c.id} className="rounded-lg bg-white/[0.03]">
          <button type="button" onClick={() => setOpen(open === c.id ? null : c.id)} className="flex h-8 w-full items-center gap-1.5 px-2 text-left text-[13px]">
            <Icon name={c.type === "voice" ? "volume-2" : c.type === "announce" ? "megaphone" : "hash"} size={13} className="text-muted" />
            <span className="min-w-0 flex-1 truncate">{c.name}</span>
            {!!c.mentions && <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{c.mentions}</span>}
            <Icon name={open === c.id ? "chevron-up" : "chevron-down"} size={13} className="text-muted" />
          </button>
          {open === c.id && (
            <div className="space-y-2 px-2 pb-2">
              <Txt value={c.name} onChange={(v) => ops.updateChannel(c.id, { name: v.toLowerCase().replace(/\s+/g, "-") })} placeholder="name" />
              <Txt value={c.topic} onChange={(v) => ops.updateChannel(c.id, { topic: v })} placeholder="topic" />
              <Txt value={c.category} onChange={(v) => ops.updateChannel(c.id, { category: v })} placeholder="category (e.g. Staff)" />
              <Seg
                value={c.type ?? "text"}
                options={[
                  { value: "text", label: "Text", icon: "hash" },
                  { value: "announce", label: "News", icon: "megaphone" },
                  { value: "voice", label: "Voice", icon: "volume-2" },
                ]}
                onChange={(v) => ops.updateChannel(c.id, { type: v })}
              />
              {c.type === "voice" ? (
                <Stack label="Connected">
                  <MemberChips ops={ops} value={c.voiceIds ?? []} onToggle={(id) => ops.updateChannel(c.id, { voiceIds: toggleIn(c.voiceIds, id) })} />
                </Stack>
              ) : (
                <>
                  <Row label="Unread">
                    <Toggle checked={!!c.unread} onChange={(v) => ops.updateChannel(c.id, { unread: v })} />
                  </Row>
                  <Row label="Mentions badge">
                    <Num value={c.mentions} onChange={(v) => ops.updateChannel(c.id, { mentions: v })} />
                  </Row>
                </>
              )}
              <button type="button" onClick={() => ops.removeChannel(c.id)} className="flex items-center gap-1 text-[12px] text-rose-300 hover:text-rose-200">
                <Icon name="trash-2" size={12} /> Delete channel
              </button>
            </div>
          )}
        </div>
      ))}
    </Section>
  );
}

function PeopleSection({ ops }: { ops: ChatOps }) {
  const s = ops.data.settings;
  const groups: Array<[string, ChatMember[]]> = [
    ["Characters", ops.data.members.filter((m) => !m.guest)],
    ["Guests", ops.data.members.filter((m) => m.guest)],
  ];
  return (
    <Section title="People" icon="users">
      {groups.map(([label, list]) =>
        list.length ? (
          <div key={label}>
            <div className="mb-1 text-[11px] text-muted">{label}</div>
            {list.map((m) => {
              const r = ops.resolve(m);
              return (
                <button key={m.id} type="button" onClick={() => ops.select({ type: "member", id: m.id })} className="flex h-9 w-full items-center gap-2 rounded-lg px-1.5 text-left hover:bg-white/[0.05]">
                  <ChatAvatar name={r.name} url={r.avatarUrl} size={24} />
                  <span className="min-w-0 flex-1 truncate text-[13px]">{r.name}</span>
                  {m.id === s.povId && <Icon name="smartphone" size={13} className="text-accent" />}
                  {m.cardId && <Icon name="id-card" size={13} className="text-muted" />}
                  <Icon name="chevron-right" size={13} className="text-muted" />
                </button>
              );
            })}
          </div>
        ) : null,
      )}
      {!ops.readOnly && (
        <div className="grid grid-cols-3 gap-1">
          <CardPicker
            title="Add a card"
            onSelect={(c) => ops.select({ type: "member", id: ops.addMember({ name: c.title, cardId: c.id }) })}
            trigger={
              <button type="button" className="flex h-8 items-center justify-center gap-1 rounded-lg bg-white/[0.06] text-[11.5px] hover:bg-white/10">
                <Icon name="id-card" size={13} /> Card
              </button>
            }
          />
          <button type="button" onClick={() => ops.select({ type: "member", id: ops.addMember({ name: "New member" }) })} className="flex h-8 items-center justify-center gap-1 rounded-lg bg-white/[0.06] text-[11.5px] hover:bg-white/10">
            <Icon name="user-plus" size={13} /> Name
          </button>
          <Tooltip content="Someone who isn't a character: a random commenter, an unknown number, a bot…">
            <button type="button" onClick={() => ops.select({ type: "member", id: ops.newGuest() })} className="flex h-8 items-center justify-center gap-1 rounded-lg bg-white/[0.06] text-[11.5px] hover:bg-white/10">
              <Icon name="user-round-search" size={13} /> Guest
            </button>
          </Tooltip>
        </div>
      )}
    </Section>
  );
}

// ─── Member ─────────────────────────────────────────────────────────────────

function MemberPanel({ ops, m }: { ops: ChatOps; m: ChatMember }) {
  const ws = useWorkspace();
  const s = ops.data.settings;
  const r = ops.resolve(m);
  const card = m.cardId ? ws.docById.get(m.cardId) : undefined;
  const up = (p: Partial<ChatMember>) => ops.updateMember(m.id, p);
  const count = ops.data.messages.filter((x) => x.authorId === m.id).length;
  return (
    <>
      <Section title="Profile" icon="user-round">
        <div className="flex items-center gap-3">
          <MediaPicker
            accept="image"
            seed={r.name}
            onSelect={(x) => up({ avatarUrl: x.url })}
            trigger={
              <button type="button" className="rounded-full hover:opacity-80" title="Change picture">
                <ChatAvatar name={r.name} url={r.avatarUrl} size={52} />
              </button>
            }
          />
          <div className="min-w-0 flex-1 space-y-1">
            {card ? (
              <div className="truncate text-[14px] font-semibold" title="Name comes from the linked card">
                {r.name}
              </div>
            ) : (
              <Txt value={m.name} onChange={(v) => up({ name: v })} placeholder="Name" />
            )}
            {m.avatarUrl && (
              <button type="button" onClick={() => up({ avatarUrl: null })} className="text-[11px] text-muted hover:text-fg">
                {card ? "Use the card's picture" : "Remove picture"}
              </button>
            )}
          </div>
        </div>
        <Stack label={s.skin === "feed" ? "@handle" : "Nickname / handle"}>
          <Txt value={m.handle} onChange={(v) => up({ handle: v.replace(/^@/, "") })} placeholder="handle" />
        </Stack>
        <Row label="Name colour">
          <Swatch label="Name colour" value={m.color ?? undefined} onChange={(c) => up({ color: c })} onReset={() => up({ color: null })} />
        </Row>
        <Row label="Phone owner" hint="Their messages sit on the right">
          <Toggle checked={s.povId === m.id} onChange={(v) => ops.setSettings({ povId: v ? m.id : null })} />
        </Row>
        <Row label="Guest (not a character)" hint="Kept out of the header and member lists">
          <Toggle checked={!!m.guest} onChange={(v) => up({ guest: v })} />
        </Row>
        <Row label="Verified badge">
          <Toggle checked={!!m.verified} onChange={(v) => up({ verified: v })} />
        </Row>
        <Row label="Bot">
          <Toggle checked={!!m.bot} onChange={(v) => up({ bot: v })} />
        </Row>
      </Section>
      {s.skin === "server" && (
        <Section title="Server" icon="hash">
          <Stack label="Role">
            <Txt value={m.role} onChange={(v) => up({ role: v })} placeholder="e.g. Moderator" />
          </Stack>
          <Seg
            value={m.status ?? "online"}
            options={(["online", "idle", "dnd", "offline"] as Presence[]).map((p) => ({ value: p, label: p === "dnd" ? "Busy" : p[0].toUpperCase() + p.slice(1) }))}
            onChange={(v) => up({ status: v })}
          />
          <Stack label="Custom status">
            <Txt value={m.statusText} onChange={(v) => up({ statusText: v })} placeholder="🎧 listening to rain" />
          </Stack>
        </Section>
      )}
      {s.skin === "feed" && (
        <Section title="Profile page" icon="layout-grid" right={<button type="button" onClick={() => ops.setSettings({ profileId: s.profileId === m.id ? null : m.id })} className="normal-case tracking-normal text-muted hover:text-fg">{s.profileId === m.id ? "Back to feed" : "Show it"}</button>}>
          <Stack label="Bio">
            <Txt value={m.bio} onChange={(v) => up({ bio: v })} rows={3} placeholder="Line one\nLine two" />
          </Stack>
          <Row label="Followers">
            <Num value={m.followers} onChange={(v) => up({ followers: v })} />
          </Row>
          <Row label="Following">
            <Num value={m.following} onChange={(v) => up({ following: v })} />
          </Row>
        </Section>
      )}
      <Section title="Card" icon="id-card">
        {card ? (
          <Row label={card.title}>
            <button type="button" onClick={() => up({ cardId: null, name: r.name })} className="flex items-center gap-1 text-[12px] text-muted hover:text-fg">
              <Icon name="unlink" size={12} /> Unlink
            </button>
          </Row>
        ) : (
          <CardPicker
            title="Link to a card"
            onSelect={(c) => up({ cardId: c.id, name: c.title, guest: false })}
            trigger={
              <button type="button" className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] text-xs hover:bg-white/10">
                <Icon name="link" size={13} /> Link to a card
              </button>
            }
          />
        )}
      </Section>
      {!ops.readOnly && (
        <div className="p-3">
          <button
            type="button"
            onClick={() => {
              ops.removeMember(m.id);
              ops.select(null);
            }}
            className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-rose-500/10 text-xs text-rose-300 hover:bg-rose-500/20"
          >
            <Icon name="trash-2" size={13} /> Remove from chat{count ? ` (${count} message${count === 1 ? "" : "s"} become "Unknown")` : ""}
          </button>
        </div>
      )}
    </>
  );
}

// ─── Message ────────────────────────────────────────────────────────────────

function MessagePanel({ ops, m }: { ops: ChatOps; m: ChatMessage }) {
  const s = ops.data.settings;
  const skin = s.skin;
  const up = (p: Partial<ChatMessage>) => ops.updateMsg(m.id, p);
  const isPost = skin === "feed" && !m.parentId;
  const isComment = !!m.parentId;
  const layout = s.feedLayout ?? "photo";
  const media = mediaOf(m);

  const order = (
    <Section title="Order" icon="arrow-up-down">
      <div className="grid grid-cols-2 gap-1">
        <button type="button" onClick={() => ops.move(m, -1)} className="flex h-8 items-center justify-center gap-1 rounded-lg bg-white/[0.06] text-xs hover:bg-white/10">
          <Icon name="arrow-up" size={13} /> Move up
        </button>
        <button type="button" onClick={() => ops.move(m, 1)} className="flex h-8 items-center justify-center gap-1 rounded-lg bg-white/[0.06] text-xs hover:bg-white/10">
          <Icon name="arrow-down" size={13} /> Move down
        </button>
        <button type="button" onClick={() => ops.duplicate(m)} className="flex h-8 items-center justify-center gap-1 rounded-lg bg-white/[0.06] text-xs hover:bg-white/10">
          <Icon name="copy" size={13} /> Duplicate
        </button>
        <button
          type="button"
          onClick={() => {
            ops.removeMsg(m);
            ops.select(null);
          }}
          className="flex h-8 items-center justify-center gap-1 rounded-lg bg-rose-500/10 text-xs text-rose-300 hover:bg-rose-500/20"
        >
          <Icon name="trash-2" size={13} /> Delete
        </button>
      </div>
      <p className="text-[11px] text-muted">Tip: double-click a message to edit its text; Delete removes the selection.</p>
    </Section>
  );

  if (m.kind === "day" || m.kind === "system")
    return (
      <>
        <Section title={m.kind === "day" ? "Divider" : "System line"} icon={m.kind === "day" ? "calendar-days" : "info"}>
          <Txt value={m.text} onChange={(v) => up({ text: v })} rows={m.kind === "system" ? 2 : undefined} placeholder={m.kind === "day" ? "Today / Monday / 12 March" : "Maya added Theo"} />
          {m.kind === "system" && (
            <Row label="Time">
              <input value={m.time ?? ""} onChange={(e) => up({ time: e.target.value })} className={cn(field, "h-7 w-24 text-right")} />
            </Row>
          )}
          <Row label="Hide from wiki & Manuscript">
            <Toggle checked={!!m.hidden} onChange={(v) => up({ hidden: v })} />
          </Row>
        </Section>
        {order}
      </>
    );

  const threadMsgs = ops.data.messages.filter((x) => x.id !== m.id && x.kind === "text" && (x.parentId ?? null) === (m.parentId ?? null));
  const posts = ops.data.messages.filter((x) => x.id !== m.id && x.kind === "text" && !x.parentId);
  const comments = isPost ? ops.data.messages.filter((x) => x.parentId === m.id && x.kind === "text").length : 0;
  const setLikes = (total: number) => {
    const ids = m.likedBy ?? [];
    up(total < ids.length ? { likedBy: ids.slice(0, total), likes: 0 } : { likes: total - ids.length });
  };

  return (
    <>
      <Section title="Content" icon="message-square-text">
        <Stack label="Author">
          <div className="flex gap-1">
            <MemberSelect ops={ops} value={m.authorId} onChange={(id) => up({ authorId: id })} />
            <Tooltip content="New guest author">
              <button type="button" aria-label="New guest" onClick={() => up({ authorId: ops.newGuest() })} className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/[0.06] hover:bg-white/10">
                <Icon name="user-round-plus" size={14} />
              </button>
            </Tooltip>
          </div>
        </Stack>
        <Stack label={isPost ? "Caption / post text" : "Text"}>
          <Txt value={m.text} onChange={(v) => up({ text: v })} rows={3} placeholder="**bold**  _italic_  `code`  ||spoiler||  @name  #tag" />
        </Stack>
        <Row label="Time">
          <input value={m.time ?? ""} onChange={(e) => up({ time: e.target.value })} placeholder={isPost ? "2h" : "21:04"} className={cn(field, "h-7 w-24 text-right")} />
        </Row>
      </Section>

      <Section title="Photos & videos" icon="images">
        {media.length > 0 && (
          <div className="grid grid-cols-4 gap-1">
            {media.map((x) => (
              <div key={x.id} className="group relative aspect-square overflow-hidden rounded-md bg-black/30">
                {x.mime.startsWith("video") ? <video src={x.src} className="h-full w-full object-cover" muted /> : <img src={x.src} alt="" className="h-full w-full object-cover" />}
                <button
                  type="button"
                  aria-label="Remove"
                  onClick={() => up(x.id === "media" ? { media: null } : { attachments: (m.attachments ?? []).filter((a) => a.id !== x.id) })}
                  className="absolute top-0.5 right-0.5 hidden h-5 w-5 place-items-center rounded-full bg-black/75 text-white group-hover:grid"
                >
                  <Icon name="x" size={11} />
                </button>
              </div>
            ))}
          </div>
        )}
        <MediaPicker
          accept="any"
          onSelect={(x) => up({ attachments: [...(m.attachments ?? []), { id: newId(), src: x.url, mime: x.mime }] })}
          trigger={
            <button type="button" className="flex h-8 w-full items-center justify-center gap-1.5 rounded-lg bg-white/[0.06] text-xs hover:bg-white/10">
              <Icon name="image-plus" size={13} /> Add photo or video
            </button>
          }
        />
        {isPost && layout === "photo" && media.length > 0 && <Seg value={m.aspect ?? (media.length === 1 ? "auto" : "square")} options={ASPECTS.map((a) => ({ value: a.value, label: a.label }))} onChange={(v) => up({ aspect: v })} />}
      </Section>

      <AttachSection m={m} up={up} server={skin === "server"} />

      {skin !== "feed" && (
        <Section title="Chat details" icon="message-circle">
          <Stack label="Replying to">
            <Select value={m.replyToId ?? ""} onChange={(e) => up({ replyToId: e.target.value || null })} className={selectCls}>
              <option value="">Not a reply</option>
              {threadMsgs.map((x) => (
                <option key={x.id} value={x.id}>
                  {(x.text || "Attachment").slice(0, 48)}
                </option>
              ))}
            </Select>
          </Stack>
          <ReactionsEditor m={m} up={up} />
          {skin === "messenger" && m.authorId === s.povId && (
            <Stack label="Receipt">
              <Seg
                value={m.status ?? "read"}
                options={[
                  { value: "sent", label: "Sent", icon: "check" },
                  { value: "delivered", label: "Delivered", icon: "check-check" },
                  { value: "read", label: "Read", icon: "check-check" },
                ]}
                onChange={(v) => up({ status: v })}
              />
            </Stack>
          )}
          <Row label="Forwarded">
            <Toggle checked={!!m.forwarded} onChange={(v) => up({ forwarded: v })} />
          </Row>
          {skin === "messenger" ? (
            <>
              <Row label="Starred">
                <Toggle checked={!!m.starred} onChange={(v) => up({ starred: v })} />
              </Row>
              <Row label="Pinned at the top">
                <Toggle checked={s.pinnedId === m.id} onChange={(v) => ops.setSettings({ pinnedId: v ? m.id : null })} />
              </Row>
            </>
          ) : (
            <>
              <Row label="Pinned">
                <Toggle checked={!!m.pinned} onChange={(v) => up({ pinned: v })} />
              </Row>
              <Row label="Thread">
                <Toggle checked={!!m.thread} onChange={(v) => up({ thread: v ? { name: "Thread", count: 3 } : null })} />
              </Row>
              {m.thread && (
                <div className="flex gap-1.5">
                  <Txt value={m.thread.name} onChange={(v) => up({ thread: { ...m.thread!, name: v } })} placeholder="Thread name" />
                  <Num value={m.thread.count} onChange={(v) => up({ thread: { ...m.thread!, count: v } })} className="w-20" />
                </div>
              )}
            </>
          )}
        </Section>
      )}

      {isPost && (
        <Section title="Post numbers" icon="chart-no-axes-column">
          <Row label="Likes">
            <Num value={likeCount(m)} onChange={setLikes} />
          </Row>
          <Stack label="Liked by (named in “Liked by…”)">
            <MemberChips ops={ops} value={m.likedBy ?? []} onToggle={(id) => up({ likedBy: toggleIn(m.likedBy, id) })} />
          </Stack>
          <Row label="Comments" hint="Total shown — you don't have to write them all">
            <Num value={Math.max(m.comments ?? 0, comments)} min={comments} onChange={(v) => up({ comments: v })} />
          </Row>
          {layout === "timeline" ? (
            <>
              <Row label="Reposts">
                <Num value={m.reposts} onChange={(v) => up({ reposts: v })} />
              </Row>
              <Row label="Views">
                <Num value={m.views} onChange={(v) => up({ views: v })} />
              </Row>
            </>
          ) : (
            <>
              <Row label="Shares">
                <Num value={m.shares} onChange={(v) => up({ shares: v })} />
              </Row>
              <Row label="Saves">
                <Num value={m.saves} onChange={(v) => up({ saves: v })} />
              </Row>
            </>
          )}
        </Section>
      )}

      {isPost && (
        <Section title="Post details" icon="sparkles">
          <Stack label="Location">
            <Txt value={m.location} onChange={(v) => up({ location: v })} placeholder="Harbour Street" />
          </Stack>
          <Stack label="Audio / music line">
            <Txt value={m.audio} onChange={(v) => up({ audio: v })} placeholder="original sound – …" />
          </Stack>
          <Row label="Sponsored">
            <Toggle checked={!!m.sponsored} onChange={(v) => up({ sponsored: v })} />
          </Row>
          {layout === "timeline" && (
            <>
              <Row label="Pinned to profile">
                <Toggle checked={!!m.pinned} onChange={(v) => up({ pinned: v })} />
              </Row>
              <Stack label="Quote another post">
                <Select value={m.quoteId ?? ""} onChange={(e) => up({ quoteId: e.target.value || null })} className={selectCls}>
                  <option value="">No quote</option>
                  {posts.map((x) => (
                    <option key={x.id} value={x.id}>
                      {(x.text || "Photo post").slice(0, 48)}
                    </option>
                  ))}
                </Select>
              </Stack>
            </>
          )}
        </Section>
      )}

      {skin === "feed" && isComment && (
        <Section title="Comment details" icon="message-circle">
          <Row label="Likes">
            <Num value={likeCount(m)} onChange={setLikes} />
          </Row>
          <Row label="Liked by the author">
            <Toggle checked={!!m.authorLiked} onChange={(v) => up({ authorLiked: v })} />
          </Row>
          <Row label="Pinned comment">
            <Toggle checked={!!m.pinned} onChange={(v) => up({ pinned: v })} />
          </Row>
          <Stack label="Replying to">
            <Select value={m.replyToId ?? ""} onChange={(e) => up({ replyToId: e.target.value || null })} className={selectCls}>
              <option value="">The post</option>
              {threadMsgs.map((x) => (
                <option key={x.id} value={x.id}>
                  {(x.text || "Comment").slice(0, 48)}
                </option>
              ))}
            </Select>
          </Stack>
        </Section>
      )}

      <Section title="Flags" icon="flag">
        <Row label="Edited">
          <Toggle checked={!!m.edited} onChange={(v) => up({ edited: v })} />
        </Row>
        <Row label="Deleted (unsent)">
          <Toggle checked={!!m.deleted} onChange={(v) => up({ deleted: v })} />
        </Row>
        <Row label="Hide from wiki & Manuscript">
          <Toggle checked={!!m.hidden} onChange={(v) => up({ hidden: v })} />
        </Row>
      </Section>
      {order}
    </>
  );
}

function ReactionsEditor({ m, up }: { m: ChatMessage; up: (p: Partial<ChatMessage>) => void }) {
  const [custom, setCustom] = useState("");
  const list = reactionList(m);
  const setTotal = (e: string, n: number) => {
    const ids = m.reactions?.[e] ?? [];
    const reactions = { ...(m.reactions ?? {}), [e]: ids.slice(0, n) };
    const reactionExtra = { ...(m.reactionExtra ?? {}), [e]: Math.max(0, n - ids.length) };
    up({ reactions, reactionExtra });
  };
  const remove = (e: string) => {
    const reactions = { ...(m.reactions ?? {}) };
    const reactionExtra = { ...(m.reactionExtra ?? {}) };
    delete reactions[e];
    delete reactionExtra[e];
    up({ reactions, reactionExtra });
  };
  const add = (e: string) => {
    const t = e.trim();
    if (!t || list.some(([x]) => x === t)) return;
    setTotal(t, 1);
    setCustom("");
  };
  return (
    <Stack label="Reactions">
      <div className="space-y-1">
        {list.map(([e, n]) => (
          <div key={e} className="flex items-center gap-1.5">
            <span className="w-7 text-center text-lg">{e}</span>
            <Num value={n} onChange={(v) => setTotal(e, v)} className="flex-1" />
            <button type="button" aria-label="Remove reaction" onClick={() => remove(e)} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:text-rose-300">
              <Icon name="x" size={13} />
            </button>
          </div>
        ))}
      </div>
      <div className="flex flex-wrap items-center gap-0.5">
        {QUICK_REACTIONS.filter((e) => !list.some(([x]) => x === e)).map((e) => (
          <button key={e} type="button" onClick={() => add(e)} className="grid h-7 w-7 place-items-center rounded-md text-base hover:bg-white/10">
            {e}
          </button>
        ))}
        <input value={custom} onChange={(e) => setCustom(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add(custom)} placeholder="+ any" maxLength={8} className={cn(field, "h-7 w-16 px-1.5 text-center")} />
      </div>
    </Stack>
  );
}

function AttachSection({ m, up, server }: { m: ChatMessage; up: (p: Partial<ChatMessage>) => void; server: boolean }) {
  const a = m.attach ?? null;
  const set = (p: Partial<ChatAttach>) => a && up({ attach: { ...a, ...p } });
  return (
    <Section title="Attachment" icon="paperclip">
      <Select
        value={a?.type ?? ""}
        onChange={(e) => up({ attach: e.target.value ? attachDefaults(e.target.value as AttachType) : null })}
        className={selectCls}
      >
        <option value="">None</option>
        {ATTACH_TYPES.map((t) => (
          <option key={t.type} value={t.type}>
            {t.label}
          </option>
        ))}
      </Select>
      {a?.type === "voice" && (
        <Row label="Length">
          <input value={a.duration ?? ""} onChange={(e) => set({ duration: e.target.value })} placeholder="0:18" className={cn(field, "h-7 w-24 text-right")} />
        </Row>
      )}
      {a?.type === "file" && (
        <>
          <Txt value={a.title} onChange={(v) => set({ title: v })} placeholder="file name.pdf" />
          <Txt value={a.subtitle} onChange={(v) => set({ subtitle: v })} placeholder="2.4 MB" />
        </>
      )}
      {a?.type === "location" && (
        <>
          <Txt value={a.title} onChange={(v) => set({ title: v })} placeholder="Place name" />
          <Txt value={a.subtitle} onChange={(v) => set({ subtitle: v })} placeholder="Address" />
        </>
      )}
      {a?.type === "link" && (
        <>
          <Txt value={a.url} onChange={(v) => set({ url: v })} placeholder="site.com" />
          <Txt value={a.title} onChange={(v) => set({ title: v })} placeholder="Page title" />
          <Txt value={a.subtitle} onChange={(v) => set({ subtitle: v })} rows={2} placeholder="Description" />
          <Row label="Preview image">
            {a.image && (
              <button type="button" onClick={() => set({ image: null })} className="text-[11px] text-muted hover:text-fg">
                remove
              </button>
            )}
            <MediaPicker
              accept="image"
              onSelect={(x) => set({ image: x.url })}
              trigger={
                <button type="button" className="h-8 w-12 overflow-hidden rounded-md border border-line bg-white/[0.04]">
                  {a.image ? <img src={a.image} alt="" className="h-full w-full object-cover" /> : <Icon name="image-plus" size={13} className="mx-auto text-muted" />}
                </button>
              }
            />
          </Row>
          {server && (
            <Row label="Embed colour">
              <Swatch label="Embed colour" value={a.color} onChange={(c) => set({ color: c })} onReset={() => set({ color: undefined })} />
            </Row>
          )}
        </>
      )}
      {a?.type === "call" && (
        <>
          <Seg
            value={a.callType ?? "voice"}
            options={[
              { value: "voice", label: "Voice", icon: "phone" },
              { value: "video", label: "Video", icon: "video" },
            ]}
            onChange={(v) => set({ callType: v })}
          />
          <Row label="Missed">
            <Toggle checked={!!a.missed} onChange={(v) => set({ missed: v })} />
          </Row>
          {!a.missed && (
            <Row label="Length">
              <input value={a.duration ?? ""} onChange={(e) => set({ duration: e.target.value })} placeholder="4:12" className={cn(field, "h-7 w-24 text-right")} />
            </Row>
          )}
        </>
      )}
      {a?.type === "poll" && (
        <>
          <Txt value={a.title} onChange={(v) => set({ title: v })} placeholder="Question" />
          <Txt value={a.subtitle} onChange={(v) => set({ subtitle: v })} placeholder="Select one" />
          {(a.options ?? []).map((o, i) => (
            <div key={o.id} className="flex items-center gap-1">
              <input value={o.text} onChange={(e) => set({ options: (a.options ?? []).map((x, j) => (j === i ? { ...x, text: e.target.value } : x)) })} className={field} />
              <Num value={o.votes} onChange={(v) => set({ options: (a.options ?? []).map((x, j) => (j === i ? { ...x, votes: v } : x)) })} className="w-16" />
              <button type="button" aria-label="Remove option" onClick={() => set({ options: (a.options ?? []).filter((_, j) => j !== i) })} className="grid h-7 w-7 shrink-0 place-items-center text-muted hover:text-rose-300">
                <Icon name="x" size={12} />
              </button>
            </div>
          ))}
          <button type="button" onClick={() => set({ options: [...(a.options ?? []), { id: newId(), text: "Another option", votes: 0 }] })} className="text-[12px] text-muted hover:text-fg">
            + Add option
          </button>
        </>
      )}
      {a?.type === "contact" && (
        <>
          <Txt value={a.title} onChange={(v) => set({ title: v })} placeholder="Name" />
          <Txt value={a.subtitle} onChange={(v) => set({ subtitle: v })} placeholder="Phone number" />
        </>
      )}
    </Section>
  );
}
