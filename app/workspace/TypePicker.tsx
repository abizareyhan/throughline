import { createContext, useCallback, useContext, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Dialog, DialogContent } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { TypeSummary } from "~/lib/types";
import { useWorkspace } from "./context";
import { useTerms } from "./terms";

type Resolver = (typeId: string | null) => void;
type PickerCtx = { pick: (title?: string) => Promise<string | null> } | null;
// Kept on globalThis so a hot update of this module (it re-runs whenever the i18n catalogs change in dev)
// doesn't orphan the provider → "useTypePicker outside provider".
const Ctx: React.Context<PickerCtx> = ((globalThis as { __lfTypePickerCtx?: React.Context<PickerCtx> }).__lfTypePickerCtx ??= createContext<PickerCtx>(null));

/** "Select a Type" dialog: root types on the left, root + subtypes as tiles on the right. */
export function TypePickerProvider({ children }: { children: React.ReactNode }) {
  const ws = useWorkspace();
  const [open, setOpen] = useState(false);
  const tr = useT();
  const [title, setTitle] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const roots = useMemo(() => ws.types.filter((t) => !t.parentId), [ws.types]);
  const [rootId, setRootId] = useState<string | null>(null);
  const resolver = useRef<Resolver | null>(null);

  const pick = useCallback(
    (t?: string) =>
      new Promise<string | null>((resolve) => {
        resolver.current = resolve;
        setTitle(t ?? null);
        setQ("");
        setRootId(roots[0]?.id ?? null);
        setOpen(true);
      }),
    [roots],
  );

  const choose = (id: string | null) => {
    resolver.current?.(id);
    resolver.current = null;
    setOpen(false);
  };

  const tiles: TypeSummary[] = q
    ? ws.types.filter((t) => t.name.toLowerCase().includes(q.toLowerCase()))
    : rootId
      ? [ws.types.find((t) => t.id === rootId)!, ...ws.types.filter((t) => t.parentId === rootId)].filter(Boolean)
      : [];

  return (
    <Ctx.Provider value={{ pick }}>
      {children}
      <Dialog open={open} onOpenChange={(o) => !o && choose(null)}>
        <DialogContent className="w-[min(94vw,760px)] p-0" title={undefined}>
          <div className="flex items-center justify-center gap-2 border-b border-line py-3 text-sm font-semibold">
            <Icon name="square-stack" size={15} /> {title ?? tr("workspace.typePicker.title")}
          </div>
          <div className="grid h-[420px] grid-cols-[200px_1fr]">
            <div className="border-r border-line p-2">
              <label className="mb-2 flex h-8 items-center gap-2 rounded-lg px-2 text-muted focus-within:bg-white/5">
                <Icon name="search" size={14} />
                <input
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder={tr("workspace.typePicker.search")}
                  className="w-full bg-transparent text-sm text-fg outline-none placeholder:text-muted"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && tiles[0]) choose(tiles[0].id);
                  }}
                />
              </label>
              {roots.map((r) => (
                <button
                  key={r.id}
                  onMouseEnter={() => !q && setRootId(r.id)}
                  onClick={() => {
                    setQ("");
                    setRootId(r.id);
                  }}
                  className={cn(
                    "flex h-8 w-full items-center gap-2.5 rounded-lg px-2 text-left text-sm",
                    rootId === r.id && !q ? "bg-white/10 text-fg" : "text-fg/80 hover:bg-white/5",
                  )}
                >
                  <Icon name={r.icon} size={15} style={{ color: r.color }} />
                  {r.name}
                </button>
              ))}
            </div>
            <div className="grid auto-rows-[88px] grid-cols-3 content-start gap-2 overflow-y-auto p-3 scrollbar-thin">
              {tiles.map((t) => (
                <button
                  key={t.id}
                  onClick={() => choose(t.id)}
                  className="flex flex-col items-center justify-center gap-2 rounded-xl border border-line bg-white/[0.04] text-xs text-fg/90 transition hover:border-accent/50 hover:bg-white/10"
                >
                  <Icon name={t.icon} size={18} style={{ color: t.color }} />
                  {t.name}
                </button>
              ))}
              {!tiles.length && <div className="col-span-3 py-10 text-center text-sm text-muted">{tr("workspace.typePicker.noMatch")}</div>}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </Ctx.Provider>
  );
}

export function useTypePicker() {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error("useTypePicker outside provider");
  return ctx;
}

/** Pick a type, then create a card named "New <Type>". */
export function useCreateCard() {
  const ws = useWorkspace();
  const { pick } = useTypePicker();
  const t = useT();
  const term = useTerms();
  return useCallback(
    async (opts: { folderId?: string | null; parentId?: string | null; open?: boolean; title?: string } = {}) => {
      const typeId = await pick();
      if (!typeId) return null;
      const type = ws.typeById.get(typeId);
      return ws.createDoc("card", { typeId, title: opts.title ?? t("workspace.typePicker.newCard", { type: type?.name ?? term("card") }), ...opts });
    },
    [pick, ws, t, term],
  );
}
