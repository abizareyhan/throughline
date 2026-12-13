import { useState } from "react";
import { useNavigate } from "react-router";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { DOC_TITLE_BY_SLUG } from "~/features/tools/catalog";
import { useT } from "~/i18n/react";
import { KIND_META, useWorkspace } from "./context";
import { useTerms } from "./terms";
import { useCreateCard } from "./TypePicker";

/** Doc kinds this world can create (core kinds + installed tool kinds). */
export function useCreatableKinds() {
  const ws = useWorkspace();
  const core = ["map", "canvas", "timeline", "tree", "note"];
  const installed = new Set(ws.tools.map((t) => t.docKind).filter(Boolean) as string[]);
  const extra = ws.tools.filter((t) => t.docKind && !core.includes(t.docKind) && t.docKind !== "card");
  return {
    core: core.filter((k) => installed.has(k) || k === "note" || k === "map" || k === "canvas"),
    extra: extra.map((t) => ({ key: `${t.docKind}:${t.id}`, kind: t.docKind!, label: t.name, icon: t.icon, toolId: t.id })),
  };
}

export function useCreate() {
  const ws = useWorkspace();
  const createCard = useCreateCard();
  const t = useT();
  return (kind: string, opts: { folderId?: string | null; parentId?: string | null; toolId?: string | null; title?: string } = {}) => {
    if (kind === "card") return createCard(opts);
    // Several tools share a document kind — name the new document after its tool.
    const tool = opts.toolId ? ws.tools.find((t) => t.id === opts.toolId) : undefined;
    const title = opts.title ?? (tool ? (DOC_TITLE_BY_SLUG[tool.slug] ?? t("workspace.quickCreate.newToolDoc", { name: tool.name })) : undefined);
    return ws.createDoc(kind, { ...opts, title });
  };
}

/** Big empty-state launcher (Card · Map · Canvas · Timeline · More). */
export function QuickCreateGrid() {
  const create = useCreate();
  const navigate = useNavigate();
  const ws = useWorkspace();
  const { core, extra } = useCreatableKinds();
  const [more, setMore] = useState(false);
  const term = useTerms();
  const t = useT();
  const first = ["card", "map", "canvas", "timeline"].filter((k) => k === "card" || core.includes(k));
  const rest: Array<{ key: string; kind: string; label: string; icon: string; toolId?: string | null }> = [
    ...core.filter((k) => !first.includes(k)).map((k) => ({ key: k, kind: k, label: term.kindLabel(k), icon: KIND_META[k].icon })),
    ...extra,
  ];
  const Tile = ({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) => (
    <button onClick={onClick} className="group flex w-20 flex-col items-center gap-2 text-xs text-fg/80">
      <span className="panel grid h-11 w-11 place-items-center rounded-xl transition group-hover:bg-white/10 group-hover:text-fg">
        <Icon name={icon} size={18} />
      </span>
      {label}
    </button>
  );
  return (
    <div className="mx-auto max-w-md text-left">
      <h2 className="font-heading text-[19px] font-semibold tracking-tight">{t("workspace.quickCreate.emptyTitle")}</h2>
      <p className="mt-1.5 text-sm leading-relaxed text-muted">{t("workspace.quickCreate.emptyBody")}</p>
      <ul className="mt-6 divide-y divide-line border-y border-line">
        {[...first.map((k) => ({ key: k, kind: k, label: term.kindLabel(k), icon: KIND_META[k].icon, toolId: null as string | null })), ...(more ? rest : [])].map(
          (r) => (
            <li key={r.key}>
              <button
                onClick={() => create(r.kind, { toolId: r.toolId ?? null })}
                className="group flex h-11 w-full items-center gap-3 text-left text-[13px] transition hover:bg-white/[0.025]"
              >
                <Icon name={r.icon} size={15} className="shrink-0 text-muted" />
                <span className="flex-1">{r.label}</span>
                <Icon name="arrow-right" size={14} className="shrink-0 text-muted opacity-0 transition group-hover:opacity-100" />
              </button>
            </li>
          ),
        )}
      </ul>
      <div className="mt-4 flex items-center gap-4 text-xs text-muted">
        {rest.length > 0 && (
          <button onClick={() => setMore(!more)} className="transition hover:text-fg">
            {more ? t("workspace.quickCreate.less") : t("common.more")}
          </button>
        )}
        <button onClick={() => navigate(`${ws.base}/tools`)} className="transition hover:text-fg">
          {t("workspace.quickCreate.exploreTools")}
        </button>
      </div>
    </div>
  );
}

/** Compact row at the bottom of the sidebar. */
export function QuickCreateRow() {
  const create = useCreate();
  const navigate = useNavigate();
  const ws = useWorkspace();
  const { core, extra } = useCreatableKinds();
  const term = useTerms();
  const t = useT();
  const all = ["card", ...core.filter((k) => k !== "card")];
  return (
    <div className="border-t border-line p-1.5">
      <DropdownMenu>
        <DropdownTrigger asChild>
          <button
            className={cn(
              "flex h-8 w-full items-center gap-2 rounded-[var(--radius-control)] px-2 text-[13px] text-fg/80 transition hover:bg-white/[0.06] hover:text-fg",
            )}
          >
            <Icon name="plus" size={15} className="shrink-0 text-muted" />
            <span className="flex-1 text-left">{t("workspace.quickCreate.new")}</span>
            <Icon name="chevron-up" size={13} className="shrink-0 text-muted" />
          </button>
        </DropdownTrigger>
        <DropdownContent side="top" align="start" className="w-56">
          {all.map((k) => (
            <DropdownItem key={k} icon={KIND_META[k].icon} onSelect={() => create(k)}>
              {term.kindLabel(k)}
            </DropdownItem>
          ))}
          {extra.map((e) => (
            <DropdownItem key={e.key} icon={e.icon} onSelect={() => create(e.kind, { toolId: e.toolId })}>
              {e.label}
            </DropdownItem>
          ))}
          <DropdownSeparator />
          <DropdownItem icon="wrench" onSelect={() => navigate(`${ws.base}/tools`)}>
            {t("workspace.quickCreate.exploreTools")}
          </DropdownItem>
        </DropdownContent>
      </DropdownMenu>
    </div>
  );
}
