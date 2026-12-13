// Searchable document list (live from the workspace), used by "Add card" and "Link card" pickers.
import { useMemo, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import type { DocSummary } from "~/lib/types";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";
import { useTerms } from "~/workspace/terms";

export function DocSearchList({
  onPick,
  onCreate,
  kinds = ["card"],
  exclude,
  placeholder,
  className,
}: {
  onPick: (d: DocSummary) => void;
  /** Offer "Create card “query”" when set. */
  onCreate?: (title: string) => void;
  kinds?: string[];
  exclude?: string[];
  placeholder?: string;
  className?: string;
}) {
  const ws = useWorkspace();
  const t = useT();
  const term = useTerms();
  const docTitle = useDocTitle();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const list = useMemo(() => {
    const ql = q.trim().toLowerCase();
    return ws.docs
      .filter((d) => kinds.includes(d.kind) && !exclude?.includes(d.id))
      .filter((d) => !ql || d.title.toLowerCase().includes(ql) || docTitle(d).toLowerCase().includes(ql) || d.aliases.some((a) => a.toLowerCase().includes(ql)))
      .sort((a, b) => {
        if (ql) {
          const as = a.title.toLowerCase().startsWith(ql) ? 0 : 1;
          const bs = b.title.toLowerCase().startsWith(ql) ? 0 : 1;
          if (as !== bs) return as - bs;
        }
        return docTitle(a).localeCompare(docTitle(b));
      })
      .slice(0, 80);
  }, [ws.docs, q, kinds, exclude, docTitle]);
  const canCreate = !!onCreate && !!q.trim() && !list.some((d) => d.title.toLowerCase() === q.trim().toLowerCase());
  const total = list.length + (canCreate ? 1 : 0);

  const choose = (i: number) => {
    if (i < list.length) onPick(list[i]);
    else if (canCreate) onCreate!(q.trim());
  };

  return (
    <div className={cn("w-72", className)}>
      <Input
        autoFocus
        value={q}
        placeholder={placeholder ?? t("views.canvas.searchCards")}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(total - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === "Enter") {
            e.preventDefault();
            choose(active);
          }
        }}
        className="h-8"
      />
      <div className="mt-2 max-h-72 overflow-y-auto scrollbar-thin">
        {list.map((d, i) => {
          const type = d.typeId ? ws.typeById.get(d.typeId) : undefined;
          return (
            <button
              key={d.id}
              onMouseEnter={() => setActive(i)}
              onClick={() => choose(i)}
              className={cn("flex h-9 w-full items-center gap-2 rounded-lg px-1.5 text-left text-[13px]", i === active ? "bg-white/10" : "hover:bg-white/5")}
            >
              {d.coverUrl ? (
                <img src={d.coverUrl} alt="" className="h-6 w-6 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-md bg-white/5" style={{ color: ws.docColor(d) }}>
                  <Icon name={ws.docIcon(d)} size={13} />
                </span>
              )}
              <span className="min-w-0 flex-1 truncate">{docTitle(d) || t("common.untitled")}</span>
              <span className="shrink-0 text-[11px] text-muted">{d.kind === "card" ? type?.name : term.kindLabel(d.kind)}</span>
            </button>
          );
        })}
        {canCreate && (
          <button
            onMouseEnter={() => setActive(list.length)}
            onClick={() => choose(list.length)}
            className={cn("flex h-9 w-full items-center gap-2 rounded-lg px-1.5 text-left text-[13px] text-accent", active === list.length ? "bg-white/10" : "hover:bg-white/5")}
          >
            <span className="grid h-6 w-6 place-items-center rounded-md bg-accent/15">
              <Icon name="plus" size={13} />
            </span>
            <span className="truncate">{t("views.canvas.createCard", { name: q.trim() })}</span>
          </button>
        )}
        {!total && <div className="py-6 text-center text-xs text-muted">{q ? t("views.canvas.nothingMatches") : t("views.canvas.noCardsYet")}</div>}
      </div>
    </div>
  );
}
