import { useMemo, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";

/** Searchable card list in a popover (reads live workspace docs). */
export function CardPicker({
  trigger,
  exclude = [],
  onPick,
  align = "start",
}: {
  trigger: React.ReactNode;
  exclude?: string[];
  onPick: (id: string) => void;
  align?: "start" | "center" | "end";
}) {
  const ws = useWorkspace();
  const t = useT();
  const docTitle = useDocTitle();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const cards = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return ws.docs
      .filter((d) => d.kind === "card" && !exclude.includes(d.id))
      .filter((d) => !needle || d.title.toLowerCase().includes(needle) || docTitle(d).toLowerCase().includes(needle) || d.aliases.some((a) => a.toLowerCase().includes(needle)))
      .sort((a, b) => docTitle(a).localeCompare(docTitle(b)))
      .slice(0, 60);
  }, [ws.docs, q, exclude, docTitle]);

  return (
    <Popover
      open={open}
      onOpenChange={(o) => {
        setOpen(o);
        if (!o) setQ("");
      }}
    >
      <PopoverTrigger asChild>{trigger}</PopoverTrigger>
      <PopoverContent align={align} className="w-64 p-1.5">
        <Input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder={t("views.timeline.searchCards")} className="mb-1 h-8" />
        <div className="max-h-64 overflow-y-auto scrollbar-thin">
          {cards.map((d) => (
            <button
              key={d.id}
              onClick={() => {
                onPick(d.id);
                setOpen(false);
                setQ("");
              }}
              className="flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left text-[13px] hover:bg-white/10"
            >
              {d.coverUrl ? (
                <img src={d.coverUrl} alt="" className="h-5 w-5 rounded object-cover" />
              ) : (
                <Icon name={ws.docIcon(d)} size={14} style={{ color: ws.docColor(d) }} />
              )}
              <span className="flex-1 truncate">{docTitle(d)}</span>
            </button>
          ))}
          {!cards.length && <div className="px-2 py-4 text-center text-xs text-muted">{t("views.timeline.noCardsFound")}</div>}
        </div>
      </PopoverContent>
    </Popover>
  );
}
