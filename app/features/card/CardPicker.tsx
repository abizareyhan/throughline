import { useMemo, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";

/** Searchable list of cards (optionally restricted to types + their subtypes), with "create". */
export function CardPicker({
  targetTypeIds,
  excludeIds = [],
  onPick,
  onCreate,
  kinds = ["card"],
  placeholder,
}: {
  targetTypeIds?: string[];
  excludeIds?: string[];
  onPick: (id: string) => void;
  onCreate?: (title: string) => void;
  kinds?: string[];
  placeholder?: string;
}) {
  const ws = useWorkspace();
  const t = useT();
  const [q, setQ] = useState("");
  const [idx, setIdx] = useState(0);

  const allowed = useMemo(() => {
    if (!targetTypeIds?.length) return null;
    const set = new Set(targetTypeIds);
    let grew = true;
    while (grew) {
      grew = false;
      for (const t of ws.types) if (t.parentId && set.has(t.parentId) && !set.has(t.id)) (set.add(t.id), (grew = true));
    }
    return set;
  }, [targetTypeIds, ws.types]);

  const items = ws.docs
    .filter((d) => kinds.includes(d.kind) && !excludeIds.includes(d.id))
    .filter((d) => !allowed || (d.typeId && allowed.has(d.typeId)))
    .filter((d) => !q || `${d.title} ${d.aliases.join(" ")}`.toLowerCase().includes(q.toLowerCase()))
    .slice(0, 40);

  return (
    <div className="w-72">
      <input
        autoFocus
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setIdx(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), setIdx((i) => Math.min(i + 1, items.length - (onCreate && q ? 0 : 1))));
          if (e.key === "ArrowUp") (e.preventDefault(), setIdx((i) => Math.max(i - 1, 0)));
          if (e.key === "Enter") {
            e.preventDefault();
            if (items[idx]) onPick(items[idx].id);
            else if (onCreate && q.trim()) onCreate(q.trim());
          }
        }}
        placeholder={placeholder ?? t("card.picker.search")}
        className="mb-1 h-8 w-full rounded-lg bg-white/[0.06] px-2.5 text-sm outline-none placeholder:text-muted"
      />
      <div className="max-h-64 overflow-y-auto scrollbar-thin">
        {items.map((d, i) => (
          <button
            key={d.id}
            onMouseEnter={() => setIdx(i)}
            onClick={() => onPick(d.id)}
            className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px]", i === idx && "bg-white/10")}
          >
            {d.coverUrl ? (
              <img src={d.coverUrl} alt="" className="h-5 w-5 rounded object-cover" />
            ) : (
              <Icon name={ws.docIcon(d)} size={14} style={{ color: ws.docColor(d) }} />
            )}
            <span className="flex-1 truncate">{d.title}</span>
            <span className="text-[11px] text-muted">{ws.typeById.get(d.typeId ?? "")?.name}</span>
          </button>
        ))}
        {onCreate && q.trim() && (
          <button
            onMouseEnter={() => setIdx(items.length)}
            onClick={() => onCreate(q.trim())}
            className={cn("flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[13px] text-accent", idx === items.length && "bg-white/10")}
          >
            <Icon name="plus" size={14} /> {t("card.text.create", { name: q.trim() })}
          </button>
        )}
        {!items.length && !(onCreate && q.trim()) && <div className="px-2 py-3 text-center text-xs text-muted">{t("card.picker.empty")}</div>}
      </div>
    </div>
  );
}
