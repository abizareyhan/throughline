import { useEffect, useState } from "react";
import { Link } from "react-router";
import { Icon } from "~/components/ui/Icon";
import { EpochDot } from "~/features/epochs/EpochPicker";
import { useTemporal } from "~/features/epochs/useTemporal";
import { useT } from "~/i18n/react";
import { KIND_META, useWorkspace } from "~/workspace/context";
import { useTerms } from "~/workspace/terms";

interface Incoming {
  originId: string;
  sourceId: string;
  kind: string;
  label: string;
  title: string;
  originKind: string;
  storyId?: string | null;
  sinceEpochId?: string | null;
  untilEpochId?: string | null;
}

/** "● since Year 11 · through Year 12" for links tied to periods (temporal worlds). */
function PeriodTag({ since, until }: { since?: string | null; until?: string | null }) {
  const temporal = useTemporal();
  const t = useT();
  if (!temporal.active) return null;
  const s = since ? temporal.index.byId.get(since) : undefined;
  const u = until ? temporal.index.byId.get(until) : undefined;
  if (!s && !u) return null;
  const text = [s && t("views.tree.periodSince", { name: s.name }), u && t("views.tree.periodUntil", { name: u.name })].filter(Boolean).join(" · ");
  return (
    <span className="flex shrink-0 items-center gap-1 text-[10.5px] text-muted" title={text}>
      <EpochDot color={(s ?? u)!.color} className="h-1.5 w-1.5" />
      <span className="max-w-40 truncate">{text}</span>
    </span>
  );
}
interface Outgoing {
  targetId: string;
  kind: string;
  label: string;
  title: string;
  targetKind: string;
}

const GROUPS: Array<{ kind: string; label: string; icon: string }> = [
  { kind: "mention", label: "Mentioned in", icon: "at-sign" },
  { kind: "property", label: "Referenced by", icon: "link-2" },
  { kind: "tree", label: "In relation trees", icon: "network" },
  { kind: "map", label: "On maps", icon: "map" },
  { kind: "timeline", label: "In timelines", icon: "chart-gantt" },
  { kind: "canvas", label: "On canvases", icon: "layout-grid" },
  { kind: "dialogue", label: "In dialogues", icon: "messages-square" },
  { kind: "chat", label: "In chats", icon: "message-circle" },
];

/** Backlinks for a card (Throughline extra): who mentions, references or places it — and what it links to. */
export function Backlinks({ docId, refreshKey }: { docId: string; refreshKey?: unknown }) {
  const ws = useWorkspace();
  const t = useTerms();
  const [data, setData] = useState<{ incoming: Incoming[]; outgoing: Outgoing[] } | null>(null);
  useEffect(() => {
    ws.api<{ incoming: Incoming[]; outgoing: Outgoing[] }>(`backlinks/${docId}`).then(setData).catch(() => setData({ incoming: [], outgoing: [] }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [docId, refreshKey]);

  if (!data) return <div className="text-xs text-muted">Loading links…</div>;
  const groups = GROUPS.map((g) => {
    const rows = data.incoming.filter((l) => l.kind === g.kind);
    const seen = new Set<string>();
    return {
      ...g,
      rows: rows.filter((r) => {
        const k = `${r.originId}|${r.label}|${r.sinceEpochId ?? ""}|${r.untilEpochId ?? ""}`;
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      }),
    };
  }).filter((g) => g.rows.length);
  const outgoing = data.outgoing.filter((o, i, a) => a.findIndex((x) => x.targetId === o.targetId) === i);

  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div>
        <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Linked here</h4>
        {groups.length === 0 && <p className="text-xs text-muted">Nothing links here yet.</p>}
        {groups.map((g) => (
          <div key={g.kind} className="mb-3">
            <div className="mb-1 flex items-center gap-1.5 text-xs text-fg/70">
              <Icon name={g.icon} size={12} /> {g.label}
            </div>
            {g.rows.map((r) => {
              const d = ws.docById.get(r.originId);
              const inManuscript = !!r.storyId;
              return (
                <Link
                  key={`${r.originId}-${r.label}-${r.sinceEpochId ?? ""}-${r.untilEpochId ?? ""}`}
                  to={inManuscript ? `${ws.base}/manuscript/${r.storyId}` : ws.docHref(r.originId)}
                  className="flex h-7 items-center gap-2 rounded-md px-1.5 text-[13px] hover:bg-white/5"
                >
                  <Icon name={inManuscript ? "pen-line" : d ? ws.docIcon(d) : (KIND_META[r.originKind]?.icon ?? "file")} size={13} style={d ? { color: ws.docColor(d) } : undefined} />
                  <span className="flex-1 truncate">{inManuscript ? `Manuscript · ${r.title}` : r.title}</span>
                  {r.label && r.kind !== "mention" && <span className="text-[11px] text-muted">{r.label}</span>}
                  <PeriodTag since={r.sinceEpochId} until={r.untilEpochId} />
                </Link>
              );
            })}
          </div>
        ))}
      </div>
      <div>
        <h4 className="mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase">Links from here</h4>
        {outgoing.length === 0 && <p className="text-xs text-muted">No links yet. Type @ to link {t("card", { lower: true, plural: false }).match(/^[aeiou]/i) ? "an" : "a"} {t("card", { lower: true })}.</p>}
        {outgoing.map((o) => {
          const d = ws.docById.get(o.targetId);
          return (
            <Link key={o.targetId} to={ws.docHref(o.targetId)} className="flex h-7 items-center gap-2 rounded-md px-1.5 text-[13px] hover:bg-white/5">
              <Icon name={d ? ws.docIcon(d) : "file"} size={13} style={d ? { color: ws.docColor(d) } : undefined} />
              <span className="flex-1 truncate">{o.title}</span>
              {o.label && <span className="text-[11px] text-muted">{o.label}</span>}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
