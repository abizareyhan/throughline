// Card lookups & pickers shared by tool editors (workspace-only).
import { useCallback, useMemo, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import type { DocSummary } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import type { CardInfo } from "./sandbox";
import { hueOf } from "./ui";

export function useCardHelpers() {
  const ws = useWorkspace();
  const cards = useMemo(() => ws.docs.filter((d) => d.kind === "card"), [ws.docs]);

  const toInfo = useCallback(
    (d: DocSummary): CardInfo => ({
      id: d.id,
      title: d.title,
      kind: d.kind,
      type: (d.typeId && ws.typeById.get(d.typeId)?.name) || null,
      aliases: d.aliases,
      coverUrl: d.coverUrl,
    }),
    [ws.typeById],
  );

  const list = useCallback(
    (query: string | null) => {
      const q = query?.trim().toLowerCase();
      return cards
        .filter((d) => !q || d.title.toLowerCase().includes(q) || d.aliases.some((a) => a.toLowerCase().includes(q)))
        .slice(0, 500)
        .map(toInfo);
    },
    [cards, toInfo],
  );

  const get = useCallback(
    async (id: string) => {
      const res = await fetch(`/api/worlds/${ws.world.id}/docs?id=${encodeURIComponent(id)}`);
      if (!res.ok) throw new Error("Card not found");
      const { doc } = (await res.json()) as { doc: any };
      return {
        id: doc.id,
        title: doc.title,
        kind: doc.kind,
        type: (doc.typeId && ws.typeById.get(doc.typeId)?.name) || null,
        aliases: doc.aliases ?? [],
        coverUrl: doc.coverUrl ?? null,
        properties: (doc.properties ?? []).map((p: any) => ({ name: p.name, kind: p.kind, value: p.value })),
        text: String(doc.contentText ?? "").slice(0, 20000),
      };
    },
    [ws.world.id, ws.typeById],
  );

  return { cards, list, get, byId: ws.docById };
}

/** Round avatar for a speaker: card cover, else initials on a hue from the name. */
export function SpeakerAvatar({ name, coverUrl, size = 32, className }: { name: string; coverUrl?: string | null; size?: number; className?: string }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((p) => p[0]?.toUpperCase())
      .join("") || "?";
  const h = hueOf(name || "?");
  return coverUrl ? (
    <img src={coverUrl} alt="" className={cn("shrink-0 rounded-full border border-white/15 object-cover", className)} style={{ width: size, height: size }} />
  ) : (
    <span
      className={cn("grid shrink-0 place-items-center rounded-full border border-white/15 font-semibold text-white/90", className)}
      style={{ width: size, height: size, fontSize: Math.max(9, size * 0.36), background: `linear-gradient(135deg, hsl(${h} 40% 42%), hsl(${(h + 40) % 360} 35% 22%))` }}
    >
      {initials}
    </span>
  );
}

/** Popover listing the world's cards with a search box. */
export function CardPicker({
  trigger,
  onSelect,
  onClear,
  align = "start",
  title = "Link a card",
}: {
  trigger: React.ReactNode;
  onSelect: (card: DocSummary) => void;
  onClear?: () => void;
  align?: "start" | "center" | "end";
  title?: string;
}) {
  const ws = useWorkspace();
  const { cards } = useCardHelpers();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const shown = cards
    .filter((c) => !q || c.title.toLowerCase().includes(q.toLowerCase()) || c.aliases.some((a) => a.toLowerCase().includes(q.toLowerCase())))
    .slice(0, 60);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align={align} className="w-72 p-2" onClick={(e) => e.stopPropagation()}>
        <div className="mb-1.5 px-1 text-[11px] font-medium tracking-wide text-muted uppercase">{title}</div>
        <input
          autoFocus
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search cards…"
          className="mb-1.5 h-8 w-full rounded-lg border border-line bg-white/5 px-2.5 text-sm outline-none focus:border-accent/60"
        />
        <div className="max-h-64 overflow-y-auto scrollbar-thin">
          {shown.length === 0 && <div className="px-2 py-3 text-center text-xs text-muted">No cards found</div>}
          {shown.map((c) => (
            <button
              key={c.id}
              onClick={() => {
                onSelect(c);
                setOpen(false);
                setQ("");
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-sm hover:bg-white/10"
            >
              {c.coverUrl ? (
                <img src={c.coverUrl} alt="" className="h-6 w-6 rounded-md object-cover" />
              ) : (
                <span className="grid h-6 w-6 place-items-center rounded-md bg-white/5" style={{ color: ws.docColor(c) }}>
                  <Icon name={ws.docIcon(c)} size={13} />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{c.title}</span>
              {c.typeId && <span className="shrink-0 text-[10px] text-muted">{ws.typeById.get(c.typeId)?.name}</span>}
            </button>
          ))}
        </div>
        {onClear && (
          <button
            onClick={() => {
              onClear();
              setOpen(false);
            }}
            className="mt-1 flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-xs text-muted hover:bg-white/10 hover:text-fg"
          >
            <Icon name="unlink" size={13} /> Unlink card
          </button>
        )}
      </PopoverContent>
    </Popover>
  );
}
