import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { toast } from "sonner";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import {
  ContextContent,
  ContextItem,
  ContextMenu,
  ContextSeparator,
  ContextSub,
  ContextSubContent,
  ContextSubTrigger,
  ContextTrigger,
  Dialog,
  DialogContent,
  DropdownContent,
  DropdownItem,
  DropdownMenu,
  DropdownSeparator,
  DropdownSub,
  DropdownSubContent,
  DropdownSubTrigger,
  DropdownTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { Select } from "~/components/ui/Select";
import { useLocalState } from "~/components/ui/useLocalState";
import { useT } from "~/i18n/react";
import type { DocSummary } from "~/lib/types";
import { useDocTitle } from "./contentLang";
import { KIND_META, useWorkspace } from "./context";
import { usePanels } from "./panels";
import { useTabs } from "./tabs";
import { useTerms } from "./terms";
import { QuickCreateRow, useCreatableKinds, useCreate } from "./QuickCreate";
import { useFolderDefaultType, useRankedTypes, useTypeCrumb } from "./cardCreation";
import { NewCardRow, type NewCardTarget } from "./NewCardRow";
import { useWorldSettings } from "./WorldSettingsPanel";

export const DOC_MIME = "application/x-throughline-doc";
type SortMode = "manual" | "az" | "za" | "updated";

const FOLDER_SWATCHES = [
  "#ef4444", "#f97316", "#f59e0b", "#84cc16", "#10b981",
  "#06b6d4", "#3b82f6", "#6366f1", "#8b5cf6", "#ec4899",
];

interface Folder {
  id: string;
  parentId: string | null;
  name: string;
  sort: number;
  color?: string | null;
  defaultTypeId?: string | null;
}

/** `title` = displayed (content-language) title, so A → Z matches what the user sees. */
function sorter(mode: SortMode, title: (d: DocSummary) => string = (d) => d.title) {
  return (a: DocSummary, b: DocSummary) =>
    mode === "az"
      ? title(a).localeCompare(title(b))
      : mode === "za"
        ? title(b).localeCompare(title(a))
        : mode === "updated"
          ? b.updatedAt.localeCompare(a.updatedAt)
          : a.sort - b.sort || title(a).localeCompare(title(b));
}

export function Sidebar() {
  const ws = useWorkspace();
  const panels = usePanels();
  const { docId: activeDocId } = useParams();
  const [collapsed, setCollapsed] = useLocalState(`lf:sidebar:${ws.world.id}`, false);
  useEffect(() => {
    if (typeof window === "undefined" || window.innerWidth >= 768) return;
    if (localStorage.getItem(`lf:sidebar:${ws.world.id}`) === null) {
      setCollapsed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ws.world.id]);
  useEffect(() => {
    if (activeDocId && typeof window !== "undefined" && window.innerWidth < 768) {
      setCollapsed(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeDocId]);
  const [width, setWidth] = useLocalState("tl:sidebar-width", 264);
  const [q, setQ] = useState("");
  const [sort, setSort] = useLocalState<SortMode>("tl:sidebar-sort", "manual");
  const [kindFilter, setKindFilter] = useState<string[]>([]);
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [renaming, setRenaming] = useState<string | null>(null);
  const [open, setOpen] = useLocalState<Record<string, boolean>>(`lf:sidebar-open:${ws.world.id}`, {});
  const [confirm, setConfirm] = useState<null | { ids: string[] }>(null);
  const [pinned, setPinned] = useLocalState<string[]>(`lf:pinned:${ws.world.id}`, []);
  /** The inline new-card row, and where its card will land. */
  const [creating, setCreating] = useState<NewCardTarget | null>(null);
  const create = useCreate();
  const info = useWorldSettings();
  const dragging = useRef<string | null>(null);
  const t = useT();
  const term = useTerms();
  const titleOf = useDocTitle();

  // ⌘\ toggles the sidebar; ⌘N opens the inline new-card row at the top of the tree.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "\\") {
        e.preventDefault();
        setCollapsed((c) => !c);
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "n" && !e.shiftKey && !e.altKey) {
        e.preventDefault();
        setCollapsed(false);
        setCreating({ folderId: null, parentId: null });
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [setCollapsed]);

  const byParent = useMemo(() => {
    const m = new Map<string, DocSummary[]>();
    for (const d of ws.docs) if (d.parentId) m.set(d.parentId, [...(m.get(d.parentId) ?? []), d]);
    return m;
  }, [ws.docs]);

  const filtering = q.trim() || kindFilter.length || typeFilter.length;
  const matches = (d: DocSummary) => {
    const hay = `${titleOf(d)} ${d.title} ${d.aliases.join(" ")}`.toLowerCase();
    if (q && !hay.includes(q.toLowerCase())) return false;
    if (kindFilter.length && !kindFilter.includes(d.kind)) return false;
    if (typeFilter.length && !(d.typeId && (typeFilter.includes(d.typeId) || typeFilter.includes(ws.rootType(d.typeId)?.id ?? "")))) return false;
    return true;
  };

  // ── mutations ──
  const move = async (id: string, patch: Record<string, unknown>) => ws.updateDoc(id, patch);
  const archive = async (ids: string[]) => {
    for (const id of ids) await ws.api("docs", { method: "PATCH", body: { id, archived: true } });
    toast.success(ids.length > 1 ? t("workspace.sidebar.archivedCount", { count: ids.length }) : t("workspace.movedToArchive"), {
      action: { label: t("common.undo"), onClick: async () => {
        for (const id of ids) await ws.api("docs", { body: { intent: "restore", id } });
        ws.revalidate();
      } },
    });
    setSelected(new Set());
    ids.forEach((id) => panels.ids.includes(id) && panels.close(id));
    ws.revalidate();
  };
  const newFolder = async (parentId: string | null = null) => {
    const { id } = await ws.api<{ id: string }>("folders", { body: { name: t("workspace.newFolder"), parentId } });
    ws.revalidate();
    setRenaming(`f:${id}`);
    if (parentId) setOpen((o) => ({ ...o, [`f:${parentId}`]: true }));
  };
  const renameFolder = async (id: string, name: string) => {
    await ws.api("folders", { method: "PATCH", body: { id, name } });
    ws.revalidate();
  };
  const setFolderColor = async (id: string, color: string | null) => {
    await ws.api("folders", { method: "PATCH", body: { id, color } });
    ws.revalidate();
  };
  const setFolderDefaultType = async (id: string, defaultTypeId: string | null) => {
    await ws.api("folders", { method: "PATCH", body: { id, defaultTypeId } });
    ws.revalidate();
  };
  /** Open the inline new-card row at a target, expanding whatever contains it. */
  const startCreate = (target: NewCardTarget) => {
    if (target.folderId) setOpen((o) => ({ ...o, [`f:${target.folderId}`]: true }));
    if (target.parentId) setOpen((o) => ({ ...o, [target.parentId!]: true }));
    if (target.typeId) setOpen((o) => ({ ...o, [`t:${ws.rootType(target.typeId)?.id ?? target.typeId}`]: true }));
    setCreating(target);
  };
  const deleteFolder = async (id: string) => {
    await ws.api("folders", { method: "DELETE", body: { id } });
    ws.revalidate();
  };

  const onDropOn = async (target: { folderId?: string | null; parentId?: string | null; beforeId?: string }) => {
    const id = dragging.current;
    dragging.current = null;
    if (!id) return;
    const doc = ws.docById.get(id);
    if (!doc) return;
    if (target.beforeId) {
      const sibling = ws.docById.get(target.beforeId);
      if (!sibling || sibling.id === id) return;
      const list = ws.docs
        .filter((d) => d.parentId === sibling.parentId && d.folderId === sibling.folderId && d.id !== id)
        .sort(sorter("manual"));
      const idx = list.findIndex((d) => d.id === sibling.id);
      list.splice(idx, 0, doc);
      await ws.api("docs", { body: { intent: "reorder", ids: list.map((d) => d.id), folderId: sibling.folderId, parentId: sibling.parentId } });
      ws.revalidate();
      return;
    }
    await move(id, { folderId: target.folderId ?? null, ...(target.parentId !== undefined ? { parentId: target.parentId } : { parentId: null }) });
  };

  useEffect(() => {
    window.dispatchEvent(new CustomEvent("tl:sidebar-state", { detail: collapsed }));
  }, [collapsed]);
  useEffect(() => {
    const onOpen = () => setCollapsed(false);
    window.addEventListener("tl:open-sidebar", onOpen);
    return () => window.removeEventListener("tl:open-sidebar", onOpen);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (collapsed) {
    if (activeDocId) return null;
    return (
      <Tooltip content={t("workspace.sidebar.expand")} side="right">
        <button
          aria-label={t("workspace.sidebar.expand")}
          onClick={() => setCollapsed(false)}
          className="panel absolute top-2 left-2 z-10 grid h-8 w-8 place-items-center rounded-lg"
        >
          <Icon name="panel-left-open" size={16} />
        </button>
      </Tooltip>
    );
  }

  // ── tree building ──
  const rootFolders = ws.folders.filter((f) => !f.parentId);
  const topLevel = ws.docs.filter((d) => !d.parentId && !d.folderId);
  const roots = ws.types.filter((t) => !t.parentId);
  const cardGroups = roots
    .map((t) => ({
      type: t,
      docs: topLevel.filter((d) => d.kind === "card" && ws.rootType(d.typeId)?.id === t.id).sort(sorter(sort, titleOf)),
    }))
    .filter((g) => g.docs.length);
  const untyped = topLevel.filter((d) => d.kind === "card" && !d.typeId).sort(sorter(sort, titleOf));
  const others = topLevel.filter((d) => d.kind !== "card").sort(sorter(sort, titleOf));
  const pinnedDocs = pinned.map((id) => ws.docById.get(id)).filter(Boolean) as DocSummary[];

  const rowProps = {
    ws,
    panels,
    selected,
    setSelected,
    renaming,
    setRenaming,
    open,
    setOpen,
    byParent,
    sort,
    pinned,
    setPinned,
    dragging,
    onDropOn,
    archive: (ids: string[]) => setConfirm({ ids }),
    newFolder,
    create,
    creating,
    startCreate,
    cancelCreate: () => setCreating(null),
  };

  return (
    <>
      <div
        aria-hidden
        onClick={() => setCollapsed(true)}
        className="fixed inset-0 top-11 z-30 bg-black/50 md:hidden"
      />
      <aside
        className="panel relative flex h-full shrink-0 flex-col rounded-2xl max-md:fixed max-md:top-12 max-md:bottom-2 max-md:left-2 max-md:z-40 max-md:h-auto max-md:w-[min(86vw,300px)]! max-md:shadow-2xl"
        style={{ width }}
      >
      {/* Header */}
      <div className="flex items-center gap-1 p-1.5">
        <label className="flex h-8 min-w-0 flex-1 items-center gap-2 rounded-lg bg-white/[0.05] px-2 text-muted focus-within:bg-white/[0.08]">
          <Icon name="search" size={14} />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder={t("workspace.sidebar.search")}
            className="min-w-0 flex-1 bg-transparent text-[13px] text-fg outline-none placeholder:text-muted"
            onKeyDown={(e) => {
              if (e.key === "Escape") setQ("");
              if (e.key === "Enter") {
                const first = ws.docs.find(matches);
                if (first) panels.openRoot(first.id);
              }
            }}
          />
          <FilterPopover
            sort={sort}
            setSort={setSort}
            kindFilter={kindFilter}
            setKindFilter={setKindFilter}
            typeFilter={typeFilter}
            setTypeFilter={setTypeFilter}
          />
        </label>
        {ws.canEdit && (
          <Tooltip content={t("workspace.newFolder")}>
            <button aria-label={t("workspace.newFolder")} onClick={() => newFolder()} className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
              <Icon name="folder-plus" size={15} />
            </button>
          </Tooltip>
        )}
        <Tooltip content={t("workspace.sidebar.close")}>
          <button aria-label={t("workspace.sidebar.close")} onClick={() => setCollapsed(true)} className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
            <Icon name="panel-left-close" size={15} />
          </button>
        </Tooltip>
      </div>

      {/* Tree */}
      <ContextMenu>
        <ContextTrigger asChild>
          <div
            className="min-h-0 flex-1 overflow-y-auto px-1.5 pb-2 scrollbar-thin"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              if (e.target === e.currentTarget) onDropOn({ folderId: null, parentId: null });
            }}
          >
            {ws.docs.length === 0 && ws.folders.length === 0 ? (
              <div className="flex flex-col items-center gap-2 pt-10 text-center text-sm text-muted">
                <span className="grid h-10 w-10 place-items-center rounded-xl bg-white/5">
                  <Icon name="file-text" size={18} />
                </span>
                {t("workspace.sidebar.empty")}
                {ws.canEdit && (
                  <>
                    <NewDocMenu onCreate={(k) => create(k)}>
                      <Button size="sm" variant="ghost">
                        <Icon name="plus" size={13} /> {t("workspace.newDocument")}
                      </Button>
                    </NewDocMenu>
                    <button className="text-xs underline-offset-4 hover:text-fg hover:underline" onClick={() => info.open("import")}>
                      {t("workspace.sidebar.importAnywhere")}
                    </button>
                  </>
                )}
              </div>
            ) : filtering ? (
              ws.docs
                .filter(matches)
                .sort(sorter(sort, titleOf))
                .map((d) => <DocRow key={d.id} doc={d} depth={0} flat {...rowProps} />)
            ) : (
              <>
                {pinnedDocs.length > 0 && (
                  <Group label={t("workspace.sidebar.pinned")} icon="pin" id="g:pinned" {...rowProps}>
                    {pinnedDocs.map((d) => (
                      <DocRow key={`pin-${d.id}`} doc={d} depth={1} flat {...rowProps} />
                    ))}
                  </Group>
                )}
                {/* Strictly undefined: `typeId: null` belongs to the untyped group's own row. */}
                {creating && !creating.folderId && !creating.parentId && creating.typeId === undefined && (
                  <NewCardRow target={creating} depth={0} onDone={() => setCreating(null)} />
                )}
                {rootFolders.map((f) => (
                  <FolderRow key={f.id} folder={f} depth={0} {...rowProps} folders={ws.folders} renameFolder={renameFolder} setFolderColor={setFolderColor} deleteFolder={deleteFolder} setFolderDefaultType={setFolderDefaultType} />
                ))}
                {cardGroups.map((g) => (
                  <Group key={g.type.id} label={g.type.pluralName ?? t("workspace.sidebar.typePlural", { name: g.type.name })} icon={g.type.icon} color={g.type.color} id={`t:${g.type.id}`} typeId={g.type.id} {...rowProps}>
                    {g.docs.map((d) => (
                      <DocRow key={d.id} doc={d} depth={1} {...rowProps} />
                    ))}
                  </Group>
                ))}
                {untyped.length > 0 && (
                  <Group label={term("card", { plural: true })} icon="file-text" id="t:none" typeId={null} {...rowProps}>
                    {untyped.map((d) => (
                      <DocRow key={d.id} doc={d} depth={1} {...rowProps} />
                    ))}
                  </Group>
                )}
                {others.map((d) => (
                  <DocRow key={d.id} doc={d} depth={0} {...rowProps} />
                ))}
              </>
            )}
          </div>
        </ContextTrigger>
        <ContextContent>
          {ws.canEdit && (
            <>
              <ContextSub>
                <ContextSubTrigger icon="file-plus">{t("workspace.newDocument")}</ContextSubTrigger>
                <ContextSubContent>
                  <NewDocItems onCreate={(k, toolId) => create(k, { toolId })} context />
                </ContextSubContent>
              </ContextSub>
              <ContextItem icon="folder-plus" onSelect={() => newFolder()}>
                {t("workspace.newFolder")}
              </ContextItem>
            </>
          )}
          <ContextItem icon="palette" onSelect={() => info.open("theme")}>
            {t("workspace.sidebar.changeTheme")}
          </ContextItem>
          <ContextItem icon="circle-help" onSelect={() => document.querySelector<HTMLButtonElement>("[data-help-button]")?.click()}>
            {t("workspace.sidebar.getHelp")}
          </ContextItem>
        </ContextContent>
      </ContextMenu>

      {/* Selection bar */}
      {selected.size > 0 && (
        <div className="mx-1.5 mb-1.5 flex items-center gap-1 rounded-xl bg-white/10 px-2 py-1 text-xs">
          <span className="flex-1">{t("workspace.sidebar.selected", { count: selected.size })}</span>
          <DropdownMenu>
            <DropdownTrigger asChild>
              <Button size="xs" variant="ghost">
                {t("workspace.sidebar.move")}
              </Button>
            </DropdownTrigger>
            <DropdownContent>
              <DropdownItem icon="corner-left-up" onSelect={async () => {
                for (const id of selected) await ws.api("docs", { method: "PATCH", body: { id, folderId: null, parentId: null } });
                setSelected(new Set());
                ws.revalidate();
              }}>
                {t("workspace.topLevel")}
              </DropdownItem>
              {ws.folders.map((f) => (
                <DropdownItem key={f.id} icon="folder" onSelect={async () => {
                  for (const id of selected) await ws.api("docs", { method: "PATCH", body: { id, folderId: f.id, parentId: null } });
                  setSelected(new Set());
                  ws.revalidate();
                }}>
                  {f.name}
                </DropdownItem>
              ))}
            </DropdownContent>
          </DropdownMenu>
          <Button size="xs" variant="ghost" onClick={async () => {
            for (const id of selected) await ws.api("docs", { method: "PATCH", body: { id, hidden: true } });
            setSelected(new Set());
            ws.revalidate();
          }}>
            {t("common.hide")}
          </Button>
          <Button size="xs" variant="ghost" className="text-rose-300" onClick={() => setConfirm({ ids: [...selected] })}>
            {t("common.delete")}
          </Button>
          <button aria-label={t("workspace.sidebar.clearSelection")} onClick={() => setSelected(new Set())} className="opacity-60 hover:opacity-100">
            <Icon name="x" size={13} />
          </button>
        </div>
      )}

      {ws.canEdit && <QuickCreateRow />}
      <div className="h-1.5" />

      {/* Resize handle */}
      <div
        role="separator"
        aria-label={t("workspace.sidebar.resize")}
        className="absolute top-0 -right-1.5 h-full w-3 cursor-col-resize"
        onPointerDown={(e) => {
          const startX = e.clientX;
          const startW = width;
          const onMove = (ev: PointerEvent) => setWidth(Math.max(200, Math.min(460, startW + ev.clientX - startX)));
          const onUp = () => {
            window.removeEventListener("pointermove", onMove);
            window.removeEventListener("pointerup", onUp);
          };
          window.addEventListener("pointermove", onMove);
          window.addEventListener("pointerup", onUp);
        }}
      />

      <Dialog open={!!confirm} onOpenChange={(o) => !o && setConfirm(null)}>
        <DialogContent
          title={
            confirm && confirm.ids.length > 1
              ? t("workspace.sidebar.deleteCount", { count: confirm.ids.length })
              : t("workspace.deleteDocTitle", { title: titleOf(ws.docById.get(confirm?.ids[0] ?? "")) })
          }
          description={t("workspace.sidebar.deleteHint")}
        >
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirm(null)}>
              {t("common.cancel")}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                const ids = confirm!.ids;
                setConfirm(null);
                archive(ids);
              }}
            >
              {t("common.delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      </aside>
    </>
  );
}

// ─── Pieces ────────────────────────────────────────────────────────────────

type RowProps = {
  ws: ReturnType<typeof useWorkspace>;
  panels: ReturnType<typeof usePanels>;
  selected: Set<string>;
  setSelected: (s: Set<string>) => void;
  renaming: string | null;
  setRenaming: (id: string | null) => void;
  open: Record<string, boolean>;
  setOpen: (fn: (o: Record<string, boolean>) => Record<string, boolean>) => void;
  byParent: Map<string, DocSummary[]>;
  sort: SortMode;
  pinned: string[];
  setPinned: (fn: (p: string[]) => string[]) => void;
  dragging: React.MutableRefObject<string | null>;
  onDropOn: (t: { folderId?: string | null; parentId?: string | null; beforeId?: string }) => void;
  archive: (ids: string[]) => void;
  newFolder: (parentId?: string | null) => void;
  create: ReturnType<typeof useCreate>;
  creating: NewCardTarget | null;
  startCreate: (target: NewCardTarget) => void;
  cancelCreate: () => void;
};

function Group({
  label,
  icon,
  color,
  id,
  typeId,
  children,
  open,
  setOpen,
  ws,
  creating,
  startCreate,
  cancelCreate,
}: RowProps & { label: string; icon: string; color?: string; id: string; typeId?: string | null; children: React.ReactNode }) {
  const isOpen = open[id] !== false;
  const t = useT();
  // A type group is its own answer to "which type?", so + here never has to ask.
  const canCreate = ws.canEdit && typeId !== undefined;
  const isCreating = creating?.typeId === typeId && creating?.folderId == null && creating?.parentId == null && typeId !== undefined;
  return (
    <div className="mt-0.5">
      <div className="group/grp flex h-7 w-full items-center gap-2 rounded-lg px-1.5 text-[12px] font-medium text-muted hover:bg-white/5 hover:text-fg">
        <button onClick={() => setOpen((o) => ({ ...o, [id]: !isOpen }))} className="flex min-w-0 flex-1 items-center gap-2 text-left">
          <Icon name="folder" size={14} style={color ? { color } : undefined} />
          <span className="flex-1 truncate">{label}</span>
        </button>
        {canCreate && (
          <Tooltip content={t("workspace.sidebar.newCardHere", { type: label })}>
            <button
              aria-label={t("workspace.sidebar.newCardHere", { type: label })}
              onMouseDown={(e) => e.preventDefault()}
              onClick={(e) => {
                e.stopPropagation();
                setOpen((o) => ({ ...o, [id]: true }));
                startCreate({ folderId: null, parentId: null, typeId: typeId ?? null });
              }}
              className="grid h-5 w-5 shrink-0 place-items-center rounded-md opacity-0 transition hover:bg-white/10 focus-visible:opacity-100 group-hover/grp:opacity-100"
            >
              <Icon name="plus" size={13} />
            </button>
          </Tooltip>
        )}
        <button onClick={() => setOpen((o) => ({ ...o, [id]: !isOpen }))} aria-label={isOpen ? t("workspace.sidebar.collapseRow") : t("workspace.sidebar.expandRow")}>
          <Icon name={isOpen ? "chevron-down" : "chevron-right"} size={13} className="opacity-60" />
        </button>
      </div>
      {isOpen && (
        <div>
          {isCreating && <NewCardRow target={creating!} depth={1} onDone={cancelCreate} />}
          {children}
        </div>
      )}
    </div>
  );
}

function FolderRow(props: RowProps & { folder: Folder; depth: number; folders: Folder[]; renameFolder: (id: string, n: string) => void; setFolderColor: (id: string, c: string | null) => void; deleteFolder: (id: string) => void; setFolderDefaultType: (id: string, typeId: string | null) => void }) {
  const { folder, depth, folders, ws, open, setOpen, renaming, setRenaming, onDropOn, dragging, creating, startCreate, cancelCreate } = props;
  const key = `f:${folder.id}`;
  const isOpen = open[key] !== false;
  const [over, setOver] = useState(false);
  const t = useT();
  const titleOf = useDocTitle();
  const folderDefault = useFolderDefaultType();
  const children = folders.filter((f) => f.parentId === folder.id);
  const docs = ws.docs.filter((d) => d.folderId === folder.id && !d.parentId).sort(sorter(props.sort, titleOf));
  const fallback = folderDefault(folder.id);
  const isCreating = creating?.folderId === folder.id && !creating?.parentId;
  return (
    <div>
      <ContextMenu>
        <ContextTrigger asChild>
          <div
            onClick={() => setOpen((o) => ({ ...o, [key]: !isOpen }))}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(true);
            }}
            onDragLeave={() => setOver(false)}
            onDrop={(e) => {
              e.stopPropagation();
              setOver(false);
              if (dragging.current) onDropOn({ folderId: folder.id, parentId: null });
            }}
            className={cn("group/folder flex h-7 cursor-default items-center gap-2 rounded-lg pr-1.5 text-[13px] text-fg/85 hover:bg-white/5", over && "bg-accent/15 ring-1 ring-accent/50")}
            style={{ paddingLeft: 6 + depth * 14 }}
          >
            <Icon name={isOpen ? "folder-open" : "folder"} size={14} style={folder.color ? { color: folder.color } : undefined} className={cn(!folder.color && "text-muted")} />
            {renaming === key ? (
              <InlineRename
                initial={folder.name}
                onDone={(v) => {
                  setRenaming(null);
                  if (v && v !== folder.name) props.renameFolder(folder.id, v);
                }}
              />
            ) : (
              <span className="flex-1 truncate">{folder.name}</span>
            )}
            {ws.canEdit && (
              <Tooltip content={fallback.type ? t("workspace.sidebar.newTypeHere", { type: fallback.type.name }) : t("workspace.sidebar.newCardIn", { name: folder.name })}>
                <button
                  aria-label={t("workspace.sidebar.newCardIn", { name: folder.name })}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={(e) => {
                    e.stopPropagation();
                    setOpen((o) => ({ ...o, [key]: true }));
                    startCreate({ folderId: folder.id, parentId: null });
                  }}
                  className="grid h-5 w-5 shrink-0 place-items-center rounded-md text-muted opacity-0 transition hover:bg-white/10 hover:text-fg focus-visible:opacity-100 group-hover/folder:opacity-100"
                >
                  <Icon name="plus" size={13} />
                </button>
              </Tooltip>
            )}
            <span className="text-[11px] text-muted group-hover/folder:hidden">{docs.length || ""}</span>
          </div>
        </ContextTrigger>
        <ContextContent>
          <ContextItem icon="pencil" onSelect={() => setRenaming(key)}>
            {t("common.rename")}
          </ContextItem>
          <ContextSub>
            <ContextSubTrigger icon="palette">Folder color</ContextSubTrigger>
            <ContextSubContent className="w-48 p-2">
              <div className="mb-1.5 text-[11px] font-medium text-muted">Folder color</div>
              <div className="grid grid-cols-5 gap-1.5">
                {FOLDER_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    onClick={() => props.setFolderColor(folder.id, hex)}
                    className={cn(
                      "h-6 w-6 rounded-md border border-white/10 transition-transform hover:scale-110",
                      folder.color === hex && "ring-2 ring-white ring-offset-1 ring-offset-black"
                    )}
                    style={{ backgroundColor: hex }}
                  />
                ))}
              </div>
              <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2">
                <button
                  onClick={() => props.setFolderColor(folder.id, null)}
                  className="text-[11px] text-muted hover:text-fg"
                >
                  Default
                </button>
                <ColorPicker
                  value={folder.color}
                  onChange={(hex) => props.setFolderColor(folder.id, hex)}
                  size={18}
                />
              </div>
            </ContextSubContent>
          </ContextSub>
          <ContextItem
            icon="plus"
            onSelect={() => {
              setOpen((o) => ({ ...o, [key]: true }));
              startCreate({ folderId: folder.id, parentId: null });
            }}
          >
            {fallback.type ? t("workspace.sidebar.newTypeHere", { type: fallback.type.name }) : t("workspace.sidebar.newCardIn", { name: folder.name })}
          </ContextItem>
          <ContextSub>
            <ContextSubTrigger icon="file-plus">{t("workspace.newDocument")}</ContextSubTrigger>
            <ContextSubContent>
              <NewDocItems onCreate={(k, toolId) => props.create(k, { folderId: folder.id, toolId })} context />
            </ContextSubContent>
          </ContextSub>
          <ContextSub>
            <ContextSubTrigger icon="square-stack">{t("workspace.sidebar.defaultType")}</ContextSubTrigger>
            <ContextSubContent className="max-h-72 w-56 overflow-y-auto scrollbar-thin">
              <DefaultTypeItems folder={folder} resolved={fallback} onPick={(id) => props.setFolderDefaultType(folder.id, id)} />
            </ContextSubContent>
          </ContextSub>
          <ContextItem icon="folder-plus" onSelect={() => props.newFolder(folder.id)}>
            {t("workspace.sidebar.newFolderInside")}
          </ContextItem>
          <ContextSeparator />
          <ContextItem icon="trash-2" danger onSelect={() => props.deleteFolder(folder.id)}>
            {t("workspace.sidebar.deleteFolder")}
          </ContextItem>
        </ContextContent>
      </ContextMenu>
      {isOpen && (
        <div>
          {isCreating && <NewCardRow target={creating!} depth={depth + 1} onDone={cancelCreate} />}
          {children.map((c) => (
            <FolderRow key={c.id} {...props} folder={c} depth={depth + 1} />
          ))}
          {docs.map((d) => (
            <DocRow key={d.id} {...props} doc={d} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

function InlineRename({ initial, onDone }: { initial: string; onDone: (v: string | null) => void }) {
  return (
    <input
      autoFocus
      defaultValue={initial}
      onFocus={(e) => e.currentTarget.select()}
      onClick={(e) => e.stopPropagation()}
      onBlur={(e) => onDone(e.currentTarget.value.trim())}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") onDone(null);
      }}
      className="min-w-0 flex-1 rounded bg-white/10 px-1 text-[13px] outline-none"
    />
  );
}

function DocRow(props: RowProps & { doc: DocSummary; depth: number; flat?: boolean }) {
  const { doc, depth, flat, ws, panels, selected, setSelected, renaming, setRenaming, open, setOpen, byParent, dragging, onDropOn } = props;
  const navigate = useNavigate();
  const { docId } = useParams();
  const tabs = useTabs();
  const t = useT();
  const titleOf = useDocTitle();
  const children = flat ? [] : (byParent.get(doc.id) ?? []).sort(sorter(props.sort, titleOf));
  const key = `d:${doc.id}`;
  const isOpen = !!open[key];
  const active = docId === doc.id || panels.ids.includes(doc.id);
  const [over, setOver] = useState<"into" | "before" | null>(null);
  const cover = doc.kind === "card" && doc.coverUrl;
  const wikiUrl = `/wiki/${ws.world.slug}/${doc.id}`;
  const isPinned = props.pinned.includes(doc.id);

  const openDoc = (e: React.MouseEvent) => {
    if (e.metaKey || e.ctrlKey) return panels.open(doc.id);
    if (e.shiftKey) return void tabs.openInNewTab(doc.id);
    panels.openRoot(doc.id);
  };

  return (
    <div>
      <ContextMenu>
        <ContextTrigger asChild>
          <div
            draggable={ws.canEdit}
            onDragStart={(e) => {
              dragging.current = doc.id;
              e.dataTransfer.setData(DOC_MIME, JSON.stringify({ id: doc.id, kind: doc.kind, title: doc.title, typeId: doc.typeId }));
              e.dataTransfer.setData("text/plain", doc.title);
              e.dataTransfer.effectAllowed = "copyMove";
            }}
            onDragOver={(e) => {
              if (!dragging.current || dragging.current === doc.id) return;
              e.preventDefault();
              const r = e.currentTarget.getBoundingClientRect();
              setOver(e.clientY < r.top + r.height * 0.3 ? "before" : doc.kind === "card" ? "into" : "before");
            }}
            onDragLeave={() => setOver(null)}
            onDrop={(e) => {
              e.stopPropagation();
              const mode = over;
              setOver(null);
              if (mode === "before") onDropOn({ beforeId: doc.id });
              else if (mode === "into") {
                setOpen((o) => ({ ...o, [key]: true }));
                onDropOn({ folderId: doc.folderId, parentId: doc.id });
              }
            }}
            onClick={openDoc}
            onMouseDown={(e) => e.button === 1 && e.preventDefault()}
            onAuxClick={(e) => e.button === 1 && tabs.openInNewTab(doc.id, { background: true })}
            className={cn(
              "group relative flex h-8 cursor-default items-center gap-2 rounded-lg pr-1 text-[13px]",
              active ? "bg-white/10 text-fg" : "text-fg/80 hover:bg-white/5 hover:text-fg",
              over === "into" && "ring-1 ring-accent/60",
              over === "before" && "before:absolute before:-top-px before:right-2 before:left-2 before:h-0.5 before:rounded before:bg-accent",
            )}
            style={{ paddingLeft: 6 + depth * 14 }}
          >
            {children.length > 0 ? (
              <button
                aria-label={isOpen ? t("workspace.sidebar.collapseRow") : t("workspace.sidebar.expandRow")}
                onClick={(e) => {
                  e.stopPropagation();
                  setOpen((o) => ({ ...o, [key]: !isOpen }));
                }}
                className="-ml-1 grid h-4 w-4 place-items-center rounded text-muted hover:text-fg"
              >
                <Icon name={isOpen ? "chevron-down" : "chevron-right"} size={12} />
              </button>
            ) : null}
            {cover ? (
              <img src={doc.coverUrl!} alt="" className="h-[18px] w-[18px] shrink-0 rounded object-cover" />
            ) : (
              <Icon name={ws.docIcon(doc)} size={15} className="shrink-0" style={{ color: ws.docColor(doc) }} />
            )}
            {renaming === key ? (
              <InlineRename
                initial={doc.title}
                onDone={(v) => {
                  setRenaming(null);
                  if (v && v !== doc.title) ws.updateDoc(doc.id, { title: v });
                }}
              />
            ) : (
              <span className={cn("flex-1 truncate", doc.hidden && "opacity-60")}>{titleOf(doc)}</span>
            )}
            {doc.hidden && <Icon name="eye-off" size={12} className="text-muted" />}
            <div className={cn("flex items-center gap-0.5", selected.has(doc.id) ? "" : "opacity-0 group-hover:opacity-100")}>
              <button
                role="checkbox"
                aria-checked={selected.has(doc.id)}
                aria-label={t("workspace.sidebar.select")}
                onClick={(e) => {
                  e.stopPropagation();
                  const s = new Set(selected);
                  s.has(doc.id) ? s.delete(doc.id) : s.add(doc.id);
                  setSelected(s);
                }}
                className={cn("grid h-4 w-4 place-items-center rounded border border-line", selected.has(doc.id) && "border-accent bg-accent text-neutral-900")}
              >
                {selected.has(doc.id) && <Icon name="check" size={11} />}
              </button>
              <button
                aria-label={t("workspace.sidebar.moreActions")}
                onClick={(e) => {
                  e.stopPropagation();
                  e.currentTarget.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, clientX: e.clientX, clientY: e.clientY }));
                }}
                className="grid h-5 w-5 place-items-center rounded text-muted hover:bg-white/10 hover:text-fg"
              >
                <Icon name="ellipsis" size={13} />
              </button>
            </div>
          </div>
        </ContextTrigger>
        <ContextContent className="w-56">
          <ContextItem icon="square-check" onSelect={() => setSelected(new Set([...selected, doc.id]))}>
            {t("workspace.sidebar.select")}
          </ContextItem>
          <ContextItem icon="file-symlink" onSelect={() => panels.openRoot(doc.id)}>
            {t("common.open")}
          </ContextItem>
          <ContextItem icon="columns-2" shortcut={t("workspace.cmdClick")} onSelect={() => panels.open(doc.id)}>
            {t("workspace.openBeside")}
          </ContextItem>
          <ContextItem icon="panel-top-open" shortcut={t("workspace.shiftClick")} onSelect={() => tabs.openInNewTab(doc.id)}>
            {t("workspace.openInNewTab")}
          </ContextItem>
          <ContextItem icon="app-window" onSelect={() => window.open(ws.docHref(doc.id), "_blank", "noopener")}>
            {t("workspace.openInNewWindow")}
          </ContextItem>
          <ContextItem icon="book-open-text" onSelect={() => window.open(wikiUrl, "_blank")}>
            {t("workspace.openInWiki")}
          </ContextItem>
          {ws.canEdit && (
            <>
              <ContextItem icon={doc.hidden ? "eye" : "eye-off"} onSelect={() => ws.updateDoc(doc.id, { hidden: !doc.hidden })}>
                {doc.hidden ? t("workspace.showOnWiki") : t("workspace.hideFromWiki")}
              </ContextItem>
              <ContextItem icon={isPinned ? "pin-off" : "pin"} onSelect={() => props.setPinned((p) => (isPinned ? p.filter((x) => x !== doc.id) : [...p, doc.id]))}>
                {isPinned ? t("workspace.sidebar.unpin") : t("workspace.sidebar.pin")}
              </ContextItem>
              <ContextItem icon="pencil" onSelect={() => setRenaming(key)}>
                {t("common.rename")}
              </ContextItem>
              <ContextItem
                icon="copy"
                onSelect={async () => {
                  const { id } = await ws.api<{ id: string }>("docs", { body: { intent: "duplicate", id: doc.id } });
                  ws.revalidate();
                  navigate(ws.docHref(id));
                }}
              >
                {t("common.duplicate")}
              </ContextItem>
              <ContextSub>
                <ContextSubTrigger icon="folder-input">{t("workspace.sidebar.moveToFolder")}</ContextSubTrigger>
                <ContextSubContent>
                  <ContextItem icon="corner-left-up" onSelect={() => ws.updateDoc(doc.id, { folderId: null, parentId: null })}>
                    {t("workspace.topLevel")}
                  </ContextItem>
                  {ws.folders.map((f) => (
                    <ContextItem key={f.id} icon="folder" onSelect={() => ws.updateDoc(doc.id, { folderId: f.id, parentId: null })}>
                      {f.name}
                    </ContextItem>
                  ))}
                </ContextSubContent>
              </ContextSub>
              <ContextSub>
                <ContextSubTrigger icon="file-plus">{t("workspace.newDocument")}</ContextSubTrigger>
                <ContextSubContent>
                  <NewDocItems
                    context
                    onCreate={(k, toolId) => {
                      setOpen((o) => ({ ...o, [key]: true }));
                      props.create(k, doc.kind === "card" ? { parentId: doc.id, folderId: doc.folderId, toolId } : { folderId: doc.folderId, toolId });
                    }}
                  />
                </ContextSubContent>
              </ContextSub>
              <ContextItem icon="folder-plus" onSelect={() => props.newFolder(doc.folderId)}>
                {t("workspace.newFolder")}
              </ContextItem>
              <ContextSeparator />
              <ContextItem icon="trash-2" danger onSelect={() => props.archive([doc.id])}>
                {t("common.delete")}
              </ContextItem>
            </>
          )}
        </ContextContent>
      </ContextMenu>
      {isOpen &&
        children.map((c) => (
          <DocRow key={c.id} {...props} doc={c} depth={depth + 1} />
        ))}
    </div>
  );
}

/** Folder → "New cards here are…": pin a type to the folder, or leave it derived from the contents. */
function DefaultTypeItems({
  folder,
  resolved,
  onPick,
}: {
  folder: Folder;
  resolved: { type: { id: string; name: string } | null; source: string | null };
  onPick: (typeId: string | null) => void;
}) {
  const t = useT();
  const crumb = useTypeCrumb();
  const ranked = useRankedTypes()(folder.id);
  return (
    <>
      <div className="px-2 py-1.5 text-[11px] leading-snug text-muted">
        {resolved.type && resolved.source !== "explicit"
          ? t("workspace.sidebar.defaultTypeDerived", { type: resolved.type.name })
          : t("workspace.sidebar.defaultTypeHint")}
      </div>
      <ContextItem icon={folder.defaultTypeId ? "circle" : "circle-check"} onSelect={() => onPick(null)}>
        {t("workspace.sidebar.defaultTypeAuto")}
      </ContextItem>
      <ContextSeparator />
      {ranked.map((ty) => (
        <ContextItem key={ty.id} icon={folder.defaultTypeId === ty.id ? "circle-check" : ty.icon} onSelect={() => onPick(ty.id)}>
          {crumb(ty)}
        </ContextItem>
      ))}
      {!ranked.length && <div className="px-2 py-2 text-xs text-muted">{t("workspace.typePicker.noMatch")}</div>}
    </>
  );
}

/** Items for "New document" menus (context or dropdown). */
function NewDocItems({ onCreate, context }: { onCreate: (kind: string, toolId?: string | null) => void; context?: boolean }) {
  const { core, extra } = useCreatableKinds();
  const t = useT();
  const term = useTerms();
  const Item = context ? ContextItem : DropdownItem;
  return (
    <>
      <Item icon="file-text" onSelect={() => onCreate("card")}>
        {t("workspace.sidebar.newCard")}
      </Item>
      {core.map((k) => (
        <Item key={k} icon={KIND_META[k].icon} onSelect={() => onCreate(k)}>
          {term.kindLabel(k)}
        </Item>
      ))}
      {extra.map((e) => (
        <Item key={e.key} icon={e.icon} onSelect={() => onCreate(e.kind, e.toolId)}>
          {e.label}
        </Item>
      ))}
    </>
  );
}

function NewDocMenu({ children, onCreate }: { children: React.ReactNode; onCreate: (k: string) => void }) {
  return (
    <DropdownMenu>
      <DropdownTrigger asChild>{children}</DropdownTrigger>
      <DropdownContent>
        <NewDocItems onCreate={onCreate} />
      </DropdownContent>
    </DropdownMenu>
  );
}

function FilterPopover(p: {
  sort: SortMode;
  setSort: (s: SortMode) => void;
  kindFilter: string[];
  setKindFilter: (k: string[]) => void;
  typeFilter: string[];
  setTypeFilter: (t: string[]) => void;
}) {
  const ws = useWorkspace();
  const term = useTerms();
  const tr = useT();
  const kinds = [...new Set(ws.docs.map((d) => d.kind))];
  const roots = ws.types.filter((t) => !t.parentId);
  const active = p.kindFilter.length + p.typeFilter.length > 0 || p.sort !== "manual";
  const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const Chip = ({ on, onClick, icon, label, color }: { on: boolean; onClick: () => void; icon: string; label: string; color?: string }) => (
    <button
      onClick={onClick}
      className={cn("flex h-6 items-center gap-1 rounded-md border px-1.5 text-[11px]", on ? "border-accent/60 bg-accent/20" : "border-line text-fg/80 hover:bg-white/5")}
    >
      <Icon name={icon} size={12} style={color ? { color } : undefined} /> {label}
    </button>
  );
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button aria-label={tr("workspace.sidebar.filterSort")} className={cn("rounded p-0.5 hover:text-fg", active && "text-accent")}>
          <Icon name="sliders-horizontal" size={14} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-72 space-y-3">
        <div className="flex items-center justify-between text-[11px] font-medium tracking-wide text-muted uppercase">
          {tr("workspace.sidebar.sort")}
          <Select value={p.sort} onChange={(e) => p.setSort(e.target.value as SortMode)} className="h-7 w-auto rounded-md border-transparent bg-white/5 px-2 text-xs font-normal tracking-normal text-fg normal-case">
            <option value="manual">{tr("workspace.sidebar.sortManual")}</option>
            <option value="az">A → Z</option>
            <option value="za">Z → A</option>
            <option value="updated">{tr("workspace.sidebar.sortUpdated")}</option>
          </Select>
        </div>
        <div>
          <div className="mb-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">{tr("workspace.sidebar.docTypes")}</div>
          <div className="flex flex-wrap gap-1">
            {kinds.map((k) => (
              <Chip key={k} on={p.kindFilter.includes(k)} onClick={() => p.setKindFilter(toggle(p.kindFilter, k))} icon={KIND_META[k]?.icon ?? "file"} label={term.kindLabel(k)} />
            ))}
          </div>
        </div>
        <div>
          <div className="mb-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">{tr("workspace.sidebar.cardTypes")}</div>
          <div className="flex flex-wrap gap-1">
            {roots.map((t) => (
              <Chip key={t.id} on={p.typeFilter.includes(t.id)} onClick={() => p.setTypeFilter(toggle(p.typeFilter, t.id))} icon={t.icon} label={t.name} color={t.color} />
            ))}
          </div>
        </div>
        {roots.map((r) => {
          const subs = ws.types.filter((t) => t.parentId === r.id);
          if (!subs.length) return null;
          return (
            <details key={r.id} className="group">
              <summary className="flex cursor-default items-center gap-1.5 text-[11px] font-medium tracking-wide text-muted uppercase">
                <Icon name={r.icon} size={12} /> {r.name}
                <Icon name="chevron-right" size={12} className="ml-auto transition group-open:rotate-90" />
              </summary>
              <div className="mt-1.5 flex flex-wrap gap-1">
                {subs.map((t) => (
                  <Chip key={t.id} on={p.typeFilter.includes(t.id)} onClick={() => p.setTypeFilter(toggle(p.typeFilter, t.id))} icon={t.icon} label={t.name} color={t.color} />
                ))}
              </div>
            </details>
          );
        })}
        {active && (
          <Button size="xs" variant="ghost" onClick={() => {
            p.setKindFilter([]);
            p.setTypeFilter([]);
            p.setSort("manual");
          }}>
            {tr("common.reset")}
          </Button>
        )}
      </PopoverContent>
    </Popover>
  );
}

export { DropdownSeparator, DropdownSub, DropdownSubContent, DropdownSubTrigger };
