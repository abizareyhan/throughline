// World settings → Types: searchable type tree + editor (Properties · Template · Settings).
import { icons } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import type { CardBlockKind } from "~/collab/kinds";
import { Button } from "~/components/ui/Button";
import { ICON_CHOICES, Icon } from "~/components/ui/Icon";
import { IconPicker } from "~/components/ui/IconPicker";
import { Input, Select } from "~/components/ui/Input";
import {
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
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Tooltip,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import type { MessageKey } from "~/i18n/core";
import { useLocale, useT } from "~/i18n/react";
import { worldLanguages } from "~/i18n/content";
import { languageName } from "~/i18n/languages";
import { newId } from "~/lib/ids";
import { COVER_SHAPES, type CoverShape, type DatePrecision, type PropertyDef, type PropertyKind, type TypeSettings } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { KitImportDialog } from "./KitImportDialog";
import { Checkbox, ConfirmDialog, EmptyState, SubHeading, useApiData } from "./shared";

interface TemplateBlock {
  id: string;
  kind: CardBlockKind;
  title: string;
  sort: number;
  doc?: null;
  docId?: string | null;
}

export interface TypeRow {
  id: string;
  parentId: string | null;
  name: string;
  pluralName: string | null;
  icon: string;
  color: string;
  sort: number;
  properties: PropertyDef[];
  template: { blocks?: TemplateBlock[] } | null;
  settings: TypeSettings;
  /** Name per content language: { id: { name, pluralName } }. */
  i18n?: Record<string, { name?: string; pluralName?: string }>;
}

export const PROPERTY_KINDS: Array<{ kind: PropertyKind; labelKey: MessageKey; icon: string }> = [
  { kind: "text", labelKey: "worldSettings.types.kind.text", icon: "type" },
  { kind: "number", labelKey: "worldSettings.types.kind.number", icon: "hash" },
  { kind: "select", labelKey: "worldSettings.types.kind.select", icon: "list" },
  { kind: "date", labelKey: "worldSettings.types.kind.date", icon: "calendar-days" },
  { kind: "tags", labelKey: "worldSettings.types.kind.tags", icon: "tags" },
  { kind: "url", labelKey: "worldSettings.types.kind.url", icon: "link" },
  { kind: "boolean", labelKey: "worldSettings.types.kind.boolean", icon: "toggle-left" },
  { kind: "card", labelKey: "worldSettings.types.kind.card", icon: "file-text" },
  { kind: "cards", labelKey: "worldSettings.types.kind.cards", icon: "files" },
];
const KIND_BY = Object.fromEntries(PROPERTY_KINDS.map((k) => [k.kind, k])) as Record<PropertyKind, (typeof PROPERTY_KINDS)[number]>;

const BLOCK_KINDS: Array<{ kind: CardBlockKind; labelKey: MessageKey; icon: string }> = [
  { kind: "text", labelKey: "worldSettings.types.block.text", icon: "text-initial" },
  { kind: "media", labelKey: "worldSettings.types.block.media", icon: "image" },
  { kind: "map", labelKey: "worldSettings.types.block.map", icon: "map" },
  { kind: "canvas", labelKey: "worldSettings.types.block.canvas", icon: "layout-grid" },
  { kind: "timeline", labelKey: "worldSettings.types.block.timeline", icon: "chart-gantt" },
  { kind: "tree", labelKey: "worldSettings.types.block.tree", icon: "network" },
  { kind: "note", labelKey: "worldSettings.types.block.note", icon: "sticky-note" },
];
const BLOCK_BY = Object.fromEntries(BLOCK_KINDS.map((k) => [k.kind, k])) as Record<string, (typeof BLOCK_KINDS)[number]>;

const DEFAULT_TYPE_SETTINGS: TypeSettings = { imageOrientation: "portrait", siteVisible: true, temporalDisplay: "latest" };
const SHAPE_PREVIEW: Record<CoverShape, string> = { portrait: "h-12 w-9", square: "h-10 w-10", wide: "h-9 w-12", landscape: "h-7 w-16" };
const SHAPE_LABEL = {
  portrait: "worldSettings.types.portrait",
  square: "worldSettings.types.square",
  wide: "worldSettings.types.wide",
  landscape: "worldSettings.types.landscape",
} as const satisfies Record<CoverShape, string>;

const COLORS = ["#f0abfc", "#c4b5fd", "#a5b4fc", "#93c5fd", "#67e8f9", "#5eead4", "#86efac", "#bef264", "#fde047", "#fdba74", "#fca5a5", "#f9a8d4", "#d6d3d1", "#a1a1aa"];

const toPascal = (n: string) =>
  n
    .split("-")
    .filter(Boolean)
    .map((p) => p[0].toUpperCase() + p.slice(1))
    .join("");
const ALL_ICONS = Object.keys(icons)
  .map((n) => n.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase())
  .filter((k) => toPascal(k) in icons);

// ─── Section ────────────────────────────────────────────────────────────────

export function TypesSection() {
  const ws = useWorkspace();
  const tr = useT();
  const { data, setData, reload } = useApiData<{ types: TypeRow[] }>("types");
  const types = data?.types ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [collapsed, setCollapsed] = useState<Set<string>>(new Set());
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<TypeRow | null>(null);
  const [drag, setDrag] = useState<string | null>(null);
  const [hint, setHint] = useState<{ id: string; pos: "before" | "after" } | null>(null);
  const [kitOpen, setKitOpen] = useState(false);
  const canEdit = ws.canEdit;

  const byId = useMemo(() => new Map(types.map((t) => [t.id, t])), [types]);
  const childrenOf = useCallback(
    (pid: string | null) =>
      types
        .filter((t) => (pid ? t.parentId === pid : !t.parentId || !byId.has(t.parentId)))
        .sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)),
    [types, byId],
  );
  const roots = childrenOf(null);
  const counts = useMemo(() => {
    const m = new Map<string, number>();
    for (const d of ws.docs) if (d.kind === "card" && d.typeId) m.set(d.typeId, (m.get(d.typeId) ?? 0) + 1);
    return m;
  }, [ws.docs]);

  useEffect(() => {
    if (types.length && (!selectedId || !byId.has(selectedId))) setSelectedId(roots[0]?.id ?? null);
  }, [types, selectedId, byId, roots]);

  const selected = selectedId ? byId.get(selectedId) : undefined;
  const parent = selected?.parentId ? byId.get(selected.parentId) : undefined;

  const refresh = async () => {
    await reload();
    ws.revalidate();
  };

  async function patch(id: string, body: Partial<TypeRow>) {
    setData((d) => d && { types: d.types.map((t) => (t.id === id ? { ...t, ...body } : t)) });
    await ws.api("types", { method: "PATCH", body: { id, ...body } }).catch(() => reload());
    ws.revalidate();
  }

  async function add(parentId: string | null) {
    const p = parentId ? byId.get(parentId) : null;
    const { id } = await ws.api<{ id: string }>("types", {
      body: { name: p ? tr("worldSettings.types.newSubtype") : tr("worldSettings.types.newType"), parentId, icon: p?.icon ?? "file-text", color: p?.color ?? COLORS[types.length % COLORS.length] },
    });
    await ws.api("types", { body: { intent: "reorder", ids: [...childrenOf(parentId).map((t) => t.id), id] } });
    if (parentId)
      setCollapsed((s) => {
        const n = new Set(s);
        n.delete(parentId);
        return n;
      });
    await refresh();
    setSelectedId(id);
    setRenamingId(id);
  }

  async function rename(t: TypeRow, name: string) {
    setRenamingId(null);
    const v = name.trim();
    if (v && v !== t.name) await patch(t.id, { name: v });
  }

  async function remove(t: TypeRow) {
    await ws.api("types", { method: "DELETE", body: { id: t.id } });
    toast.success(tr("worldSettings.types.deleted", { name: t.name }));
    if (selectedId === t.id) setSelectedId(t.parentId);
    await refresh();
  }

  async function moveTo(t: TypeRow, parentId: string | null) {
    if (parentId && childrenOf(t.id).length) {
      toast.error(tr("worldSettings.types.moveSubtypesFirst"));
      return;
    }
    await ws.api("types", { method: "PATCH", body: { id: t.id, parentId } });
    await ws.api("types", { body: { intent: "reorder", ids: [...childrenOf(parentId).filter((x) => x.id !== t.id).map((x) => x.id), t.id] } });
    await refresh();
  }

  async function dropOn(target: TypeRow, pos: "before" | "after") {
    const d = drag ? byId.get(drag) : undefined;
    setDrag(null);
    setHint(null);
    if (!d || d.id === target.id) return;
    const newParent = target.parentId && byId.has(target.parentId) ? target.parentId : null;
    if (newParent === d.id) return;
    if (newParent && childrenOf(d.id).length) {
      toast.error(tr("worldSettings.types.kidsStayTop"));
      return;
    }
    const sibs = childrenOf(newParent)
      .filter((x) => x.id !== d.id)
      .map((x) => x.id);
    sibs.splice(sibs.indexOf(target.id) + (pos === "after" ? 1 : 0), 0, d.id);
    setData(
      (cur) =>
        cur && {
          types: cur.types.map((t) => {
            const i = sibs.indexOf(t.id);
            return i >= 0 ? { ...t, sort: i, parentId: t.id === d.id ? newParent : t.parentId } : t;
          }),
        },
    );
    if ((d.parentId ?? null) !== newParent) await ws.api("types", { method: "PATCH", body: { id: d.id, parentId: newParent } });
    await ws.api("types", { body: { intent: "reorder", ids: sibs } });
    await refresh();
  }

  const ql = q.trim().toLowerCase();
  const matches = (t: TypeRow) => !ql || t.name.toLowerCase().includes(ql) || (t.pluralName ?? "").toLowerCase().includes(ql);

  const row = (t: TypeRow, depth: number, hasKids: boolean, open: boolean) => (
    <TreeRow
      key={t.id}
      t={t}
      depth={depth}
      hasKids={hasKids}
      open={open}
      selected={t.id === selectedId}
      count={counts.get(t.id) ?? 0}
      canEdit={canEdit}
      renaming={renamingId === t.id}
      dragActive={!!drag}
      hint={hint?.id === t.id ? hint.pos : null}
      roots={roots}
      onSelect={() => setSelectedId(t.id)}
      onToggle={() =>
        setCollapsed((s) => {
          const n = new Set(s);
          if (n.has(t.id)) n.delete(t.id);
          else n.add(t.id);
          return n;
        })
      }
      onStartRename={() => setRenamingId(t.id)}
      onRename={(v) => rename(t, v)}
      onCancelRename={() => setRenamingId(null)}
      onAddSub={() => add(t.id)}
      onDelete={() => setDeleting(t)}
      onMove={(pid) => moveTo(t, pid)}
      onDragStart={() => setDrag(t.id)}
      onDragEnd={() => {
        setDrag(null);
        setHint(null);
      }}
      onHint={(pos) => setHint({ id: t.id, pos })}
      onDrop={() => hint && dropOn(t, hint.pos)}
    />
  );

  const deletingKids = deleting ? childrenOf(deleting.id) : [];
  const deletingCards = deleting ? [deleting, ...deletingKids].reduce((n, t) => n + (counts.get(t.id) ?? 0), 0) : 0;
  const deletingParent = deleting?.parentId ? byId.get(deleting.parentId) : undefined;

  return (
    <div className="-m-5 grid h-[calc(100%+2.5rem)] grid-cols-[232px_1fr]">
      <div className="flex min-h-0 flex-col border-r border-line">
        <div className="flex items-center gap-1.5 p-3 pb-2">
          <div className="relative flex-1">
            <Icon name="search" size={13} className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr("worldSettings.types.searchPlaceholder")} className="h-8 pl-8 text-xs" aria-label={tr("worldSettings.types.search")} />
          </div>
          {canEdit && (
            <>
              <Tooltip content={tr("worldSettings.kit.title")}>
                <Button size="icon" variant="ghost" onClick={() => setKitOpen(true)} aria-label={tr("worldSettings.kit.title")}>
                  <Icon name="package-plus" size={15} />
                </Button>
              </Tooltip>
              <Tooltip content={tr("worldSettings.types.newType")}>
                <Button size="icon" variant="ghost" onClick={() => add(null)} aria-label={tr("worldSettings.types.newType")}>
                  <Icon name="plus" size={15} />
                </Button>
              </Tooltip>
              <KitImportDialog open={kitOpen} onOpenChange={setKitOpen} existingNames={new Set(roots.map((r) => r.name.toLowerCase()))} onDone={refresh} />
            </>
          )}
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-2 pb-3 scrollbar-thin">
          {data === null && <div className="px-2 py-6 text-center text-xs text-muted">{tr("common.loading")}</div>}
          {roots.map((r) => {
            const kids = childrenOf(r.id);
            const shownKids = ql && !matches(r) ? kids.filter(matches) : kids;
            if (ql && !matches(r) && !shownKids.length) return null;
            const open = !!ql || !collapsed.has(r.id);
            return (
              <div key={r.id}>
                {row(r, 0, kids.length > 0, open)}
                {open && shownKids.map((k) => row(k, 1, false, false))}
              </div>
            );
          })}
          {data && ql && !types.some(matches) && <div className="px-2 py-6 text-center text-xs text-muted">{tr("worldSettings.types.noMatch", { query: q })}</div>}
          {data && !types.length && <div className="px-2 py-6 text-center text-xs text-muted">{tr("worldSettings.types.noTypes")}</div>}
        </div>
      </div>

      <div className="min-h-0 overflow-y-auto p-5 scrollbar-thin">
        {selected ? (
          <TypeEditor
            key={selected.id}
            type={selected}
            parent={parent}
            types={types}
            canEdit={canEdit}
            count={counts.get(selected.id) ?? 0}
            subCount={childrenOf(selected.id).length}
            onPatch={(b) => patch(selected.id, b)}
            onDelete={() => setDeleting(selected)}
            onChanged={refresh}
          />
        ) : (
          data && (
            <EmptyState icon="tag" title={tr("worldSettings.types.noneSelected")}>
              {tr("worldSettings.types.noneSelectedBody")}
            </EmptyState>
          )
        )}
      </div>

      <ConfirmDialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title={tr("worldSettings.types.deleteTitle", { name: deleting?.name ?? "" })}
        description={[
          deletingKids.length ? tr("worldSettings.types.deleteKids", { count: deletingKids.length }) : "",
          deletingCards
            ? deletingParent
              ? tr("worldSettings.types.deleteCardsToParent", { count: deletingCards, parent: deletingParent.name })
              : tr("worldSettings.types.deleteCardsUntyped", { count: deletingCards })
            : tr("worldSettings.types.deleteNoCards"),
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel={tr("worldSettings.types.deleteType")}
        danger
        onConfirm={() => deleting && remove(deleting)}
      />
    </div>
  );
}

// ─── Tree row ───────────────────────────────────────────────────────────────

function TreeRow(p: {
  t: TypeRow;
  depth: number;
  hasKids: boolean;
  open: boolean;
  selected: boolean;
  count: number;
  canEdit: boolean;
  renaming: boolean;
  dragActive: boolean;
  hint: "before" | "after" | null;
  roots: TypeRow[];
  onSelect: () => void;
  onToggle: () => void;
  onStartRename: () => void;
  onRename: (name: string) => void;
  onCancelRename: () => void;
  onAddSub: () => void;
  onDelete: () => void;
  onMove: (parentId: string | null) => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onHint: (pos: "before" | "after") => void;
  onDrop: () => void;
}) {
  const { t } = p;
  const tr = useT();
  const iconBtn = "grid h-6 w-6 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg";
  return (
    <div
      draggable={p.canEdit && !p.renaming}
      onDragStart={(e) => {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", t.id);
        p.onDragStart();
      }}
      onDragOver={(e) => {
        if (!p.dragActive) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        p.onHint(e.clientY < r.top + r.height / 2 ? "before" : "after");
      }}
      onDrop={(e) => {
        e.preventDefault();
        p.onDrop();
      }}
      onDragEnd={p.onDragEnd}
      onClick={p.onSelect}
      className={cn(
        "group relative flex h-8 cursor-default items-center gap-1.5 rounded-lg pr-1 text-[13px]",
        p.selected ? "bg-white/10 text-fg" : "text-fg/80 hover:bg-white/5",
      )}
      style={{ paddingLeft: 4 + p.depth * 18 }}
    >
      {p.hint && <span className={cn("pointer-events-none absolute inset-x-1 h-0.5 rounded bg-accent", p.hint === "before" ? "-top-px" : "-bottom-px")} />}
      {p.hasKids ? (
        <button
          aria-label={p.open ? tr("worldSettings.types.collapse") : tr("worldSettings.types.expand")}
          onClick={(e) => {
            e.stopPropagation();
            p.onToggle();
          }}
          className="grid h-5 w-4 place-items-center text-muted hover:text-fg"
        >
          <Icon name={p.open ? "chevron-down" : "chevron-right"} size={13} />
        </button>
      ) : (
        <span className="w-4" />
      )}
      <span className="grid h-5 w-5 shrink-0 place-items-center rounded-md" style={{ background: `${t.color}26`, color: t.color }}>
        <Icon name={t.icon} size={12} />
      </span>
      {p.renaming ? (
        <input
          autoFocus
          defaultValue={t.name}
          aria-label={tr("worldSettings.types.typeName")}
          onClick={(e) => e.stopPropagation()}
          onFocus={(e) => e.currentTarget.select()}
          onBlur={(e) => (e.currentTarget.dataset.cancel ? p.onCancelRename() : p.onRename(e.currentTarget.value))}
          onKeyDown={(e) => {
            if (e.key === "Enter") e.currentTarget.blur();
            if (e.key === "Escape") {
              e.stopPropagation();
              e.currentTarget.dataset.cancel = "1";
              e.currentTarget.blur();
            }
          }}
          className="h-6 min-w-0 flex-1 rounded border border-accent/50 bg-black/20 px-1 text-[13px] outline-none"
        />
      ) : (
        <span className="min-w-0 flex-1 truncate" onDoubleClick={() => p.canEdit && p.onStartRename()}>
          {t.name}
        </span>
      )}
      {!p.renaming && <span className={cn("text-[10px] text-muted tabular-nums", p.canEdit && "group-hover:hidden")}>{p.count || ""}</span>}
      {p.canEdit && !p.renaming && (
        <div className="hidden items-center group-hover:flex has-[[data-state=open]]:flex" onClick={(e) => e.stopPropagation()}>
          {p.depth === 0 && (
            <button aria-label={tr("worldSettings.types.addSubtype")} onClick={p.onAddSub} className={iconBtn}>
              <Icon name="plus" size={13} />
            </button>
          )}
          <DropdownMenu>
            <DropdownTrigger asChild>
              <button aria-label={tr("worldSettings.types.moreActions", { name: t.name })} className={iconBtn}>
                <Icon name="ellipsis" size={14} />
              </button>
            </DropdownTrigger>
            <DropdownContent align="start">
              <DropdownItem icon="pencil" onSelect={p.onStartRename}>
                {tr("common.rename")}
              </DropdownItem>
              {p.depth === 0 && (
                <DropdownItem icon="plus" onSelect={p.onAddSub}>
                  {tr("worldSettings.types.addSubtype")}
                </DropdownItem>
              )}
              <DropdownSub>
                <DropdownSubTrigger icon="corner-down-right">{tr("worldSettings.types.moveTo")}</DropdownSubTrigger>
                <DropdownSubContent>
                  <DropdownItem icon="arrow-up-to-line" disabled={!t.parentId} onSelect={() => p.onMove(null)}>
                    {tr("worldSettings.types.topLevel")}
                  </DropdownItem>
                  <DropdownSeparator />
                  {p.roots
                    .filter((r) => r.id !== t.id && r.id !== t.parentId)
                    .map((r) => (
                      <DropdownItem key={r.id} icon={r.icon} disabled={p.hasKids} onSelect={() => p.onMove(r.id)}>
                        {r.name}
                      </DropdownItem>
                    ))}
                </DropdownSubContent>
              </DropdownSub>
              <DropdownSeparator />
              <DropdownItem icon="trash-2" danger onSelect={p.onDelete}>
                {tr("common.delete")}
              </DropdownItem>
            </DropdownContent>
          </DropdownMenu>
        </div>
      )}
    </div>
  );
}

// ─── Editor ─────────────────────────────────────────────────────────────────

function TypeEditor({
  type,
  parent,
  types,
  canEdit,
  count,
  subCount,
  onPatch,
  onDelete,
  onChanged,
}: {
  type: TypeRow;
  parent?: TypeRow;
  types: TypeRow[];
  canEdit: boolean;
  count: number;
  subCount: number;
  onPatch: (b: Partial<TypeRow>) => Promise<void>;
  onDelete: () => void;
  onChanged: () => Promise<void>;
}) {
  const tr = useT();
  const [name, setName] = useState(type.name);
  useEffect(() => setName(type.name), [type.name]);
  return (
    <div>
      <div className="mb-4 flex items-center gap-3">
        <IconColorPicker icon={type.icon} color={type.color} disabled={!canEdit} onChange={(v) => onPatch(v)} />
        <div className="min-w-0 flex-1">
          <input
            value={name}
            disabled={!canEdit}
            aria-label={tr("worldSettings.types.typeName")}
            onChange={(e) => setName(e.target.value)}
            onBlur={() => {
              const v = name.trim();
              if (v && v !== type.name) onPatch({ name: v });
              else setName(type.name);
            }}
            onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
            className="w-full rounded-md bg-transparent px-1 -ml-1 font-heading text-lg outline-none hover:bg-white/5 focus:bg-white/5"
          />
          <div className="text-[11px] text-muted">
            {parent
              ? tr.rich("worldSettings.types.subtypeOf", { parent: <span style={{ color: parent.color }}>{parent.name}</span> })
              : tr("worldSettings.types.subtypeCount", { count: subCount })}{" "}
            · {tr("worldSettings.types.cardCount", { count })}
          </div>
        </div>
      </div>
      <Tabs defaultValue="properties">
        <TabsList className="mb-4">
          <TabsTrigger value="properties">{tr("worldSettings.types.properties")}</TabsTrigger>
          <TabsTrigger value="template">{tr("worldSettings.types.template")}</TabsTrigger>
          <TabsTrigger value="settings">{tr("common.settings")}</TabsTrigger>
        </TabsList>
        <TabsContent value="properties">
          <PropertiesTab type={type} parent={parent} types={types} canEdit={canEdit} onSaved={onChanged} onPatch={onPatch} />
        </TabsContent>
        <TabsContent value="template">
          <TemplateTab type={type} parent={parent} canEdit={canEdit} onSaved={onChanged} />
        </TabsContent>
        <TabsContent value="settings">
          <SettingsTab type={type} types={types} canEdit={canEdit} hasKids={subCount > 0} onPatch={onPatch} onDelete={onDelete} />
        </TabsContent>
      </Tabs>
    </div>
  );
}

/** Type icon + colour: the shared full-lucide IconPicker with this section's swatches. Colour saves are
 *  debounced (each change is an API call). */
function IconColorPicker({ icon, color, disabled, onChange }: { icon: string; color: string; disabled?: boolean; onChange: (v: { icon?: string; color?: string }) => void }) {
  const tr = useT();
  const timer = useRef<number | undefined>(undefined);
  const [liveColor, setLiveColor] = useState(color);
  useEffect(() => setLiveColor(color), [color]);
  return (
    <IconPicker
      value={icon}
      color={liveColor}
      colors={COLORS}
      disabled={disabled}
      onChange={(n) => onChange({ icon: n })}
      onColorChange={(c) => {
        setLiveColor(c);
        window.clearTimeout(timer.current);
        timer.current = window.setTimeout(() => onChange({ color: c }), 250);
      }}
      trigger={
        <button
          type="button"
          disabled={disabled}
          aria-label={tr("worldSettings.types.changeIcon")}
          className="grid h-11 w-11 shrink-0 place-items-center rounded-xl ring-accent transition hover:ring-2 disabled:hover:ring-0"
          style={{ background: `${liveColor}26`, color: liveColor }}
        >
          <Icon name={icon} size={20} />
        </button>
      }
    />
  );
}

// ─── Properties ─────────────────────────────────────────────────────────────

function PropertiesTab({
  type,
  parent,
  types,
  canEdit,
  onSaved,
  onPatch,
}: {
  type: TypeRow;
  parent?: TypeRow;
  types: TypeRow[];
  canEdit: boolean;
  onSaved: () => Promise<void>;
  onPatch: (b: Partial<TypeRow>) => Promise<void>;
}) {
  const ws = useWorkspace();
  const tr = useT();
  // Which properties the world graph shows when hovering this type's cards (saved right away, like Settings).
  const tooltip = new Set(type.settings?.graphTooltip ?? []);
  const toggleTooltip = (id: string) => {
    const next = tooltip.has(id) ? [...tooltip].filter((x) => x !== id) : [...tooltip, id];
    void onPatch({ settings: { ...DEFAULT_TYPE_SETTINGS, ...type.settings, graphTooltip: next } });
  };
  const [defs, setDefs] = useState<PropertyDef[]>(type.properties ?? []);
  const [busy, setBusy] = useState(false);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const dirty = JSON.stringify(defs) !== JSON.stringify(type.properties ?? []);
  const update = (i: number, p: Partial<PropertyDef>) => setDefs((d) => d.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function save(sync: boolean) {
    setBusy(true);
    try {
      const body: Record<string, unknown> = { id: type.id, syncProperties: sync };
      if (dirty) {
        const clean = defs.map((d) => ({ ...d, name: d.name.trim() || tr(KIND_BY[d.kind].labelKey) }));
        body.properties = clean;
        setDefs(clean);
      }
      const res = await ws.api<{ synced?: number }>("types", { method: "PATCH", body });
      toast.success(sync ? tr("worldSettings.types.synced", { count: res.synced ?? 0 }) : tr("worldSettings.types.propertiesSaved"));
      await onSaved();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <p className="mb-3 text-xs text-muted">{tr("worldSettings.types.propertiesHelp")}</p>
      {parent && (parent.properties?.length ?? 0) > 0 && (
        <div className="mb-3 rounded-lg border border-line bg-white/[0.02] p-2.5">
          <div className="mb-1.5 text-[11px] text-muted">{tr("worldSettings.types.inheritedFrom", { name: parent.name })}</div>
          <div className="flex flex-wrap gap-1">
            {parent.properties.map((p) => (
              <button
                key={p.id}
                type="button"
                disabled={!canEdit}
                aria-pressed={tooltip.has(p.id)}
                title={tr("worldSettings.types.inTooltip")}
                onClick={() => toggleTooltip(p.id)}
                className={cn(
                  "flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] transition enabled:hover:bg-white/10",
                  tooltip.has(p.id) ? "bg-accent/15 text-fg ring-1 ring-accent/40" : "bg-white/5",
                )}
              >
                <Icon name={KIND_BY[p.kind]?.icon} size={11} className="opacity-60" />
                {p.name}
                {tooltip.has(p.id) && <Icon name="message-square-text" size={11} className="text-accent" />}
              </button>
            ))}
          </div>
        </div>
      )}
      <div className="space-y-1.5">
        {defs.map((d, i) => (
          <PropertyRow
            key={d.id}
            def={d}
            types={types}
            canEdit={canEdit}
            inTooltip={tooltip.has(d.id)}
            onToggleTooltip={() => toggleTooltip(d.id)}
            dragging={dragIdx === i}
            onChange={(p) => update(i, p)}
            onRemove={() => setDefs(defs.filter((_, j) => j !== i))}
            onDragStart={() => setDragIdx(i)}
            onDragEnd={() => setDragIdx(null)}
            onDragOver={(e) => {
              if (dragIdx === null || dragIdx === i) return;
              e.preventDefault();
              const next = [...defs];
              const [m] = next.splice(dragIdx, 1);
              next.splice(i, 0, m);
              setDefs(next);
              setDragIdx(i);
            }}
          />
        ))}
        {!defs.length && (
          <div className="rounded-lg border border-dashed border-line py-6 text-center text-xs text-muted">
            {tr("worldSettings.types.noProperties")}
          </div>
        )}
      </div>
      <p className="mt-2 flex items-start gap-1.5 text-[11px] leading-snug text-muted">
        <Icon name="message-square-text" size={12} className="mt-px shrink-0" />
        {tr("worldSettings.types.tooltipHelp")}
      </p>
      {canEdit && (
        <>
          <div className="mt-2">
            <AddProperty types={types} onAdd={(d) => setDefs([...defs, d])} />
          </div>
          <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-line pt-3">
            {dirty && (
              <Button size="sm" variant="ghost" onClick={() => setDefs(type.properties ?? [])}>
                {tr("common.discard")}
              </Button>
            )}
            <Tooltip content={tr("worldSettings.types.syncHelp")}>
              <Button size="sm" variant="outline" disabled={busy} onClick={() => save(true)}>
                <Icon name="refresh-cw" size={13} />
                {dirty ? tr("worldSettings.types.saveAndSync") : tr("worldSettings.types.sync")}
              </Button>
            </Tooltip>
            <Button size="sm" variant="primary" disabled={!dirty || busy} onClick={() => save(false)}>
              {tr("common.save")}
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function PropertyRow({
  def,
  types,
  canEdit,
  inTooltip,
  onToggleTooltip,
  dragging,
  onChange,
  onRemove,
  onDragStart,
  onDragEnd,
  onDragOver,
}: {
  def: PropertyDef;
  types: TypeRow[];
  canEdit: boolean;
  inTooltip: boolean;
  onToggleTooltip: () => void;
  dragging: boolean;
  onChange: (p: Partial<PropertyDef>) => void;
  onRemove: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDragOver: (e: React.DragEvent) => void;
}) {
  const k = KIND_BY[def.kind] ?? PROPERTY_KINDS[0];
  const tr = useT();
  return (
    <div onDragOver={onDragOver} className={cn("group flex items-start gap-2 rounded-lg border border-line bg-white/[0.025] px-2 py-1.5", dragging && "opacity-50")}>
      {canEdit && (
        <span
          draggable
          onDragStart={(e) => {
            e.dataTransfer.effectAllowed = "move";
            onDragStart();
          }}
          onDragEnd={onDragEnd}
          className="mt-1.5 cursor-grab text-muted opacity-0 group-hover:opacity-100"
        >
          <Icon name="grip-vertical" size={13} />
        </span>
      )}
      <span className="mt-1.5 text-muted">
        <Icon name={k.icon} size={14} />
      </span>
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex gap-2">
          <Input value={def.name} disabled={!canEdit} onChange={(e) => onChange({ name: e.target.value })} placeholder={tr("worldSettings.types.propertyName")} className="h-7 flex-1 text-xs" aria-label={tr("worldSettings.types.propertyName")} />
          <Select
            value={def.kind}
            disabled={!canEdit}
            aria-label={tr("worldSettings.types.propertyKind")}
            onChange={(e) => {
              const kind = e.target.value as PropertyKind;
              onChange({
                kind,
                icon: KIND_BY[kind].icon,
                options: kind === "select" || kind === "tags" ? def.options ?? [] : undefined,
                targetTypeIds: kind === "card" || kind === "cards" ? def.targetTypeIds ?? [] : undefined,
                precision: kind === "date" ? def.precision ?? "day" : undefined,
                placeholder: def.placeholder,
              });
            }}
            className="h-7 w-28 text-xs"
          >
            {PROPERTY_KINDS.map((o) => (
              <option key={o.kind} value={o.kind}>
                {tr(o.labelKey)}
              </option>
            ))}
          </Select>
        </div>
        {(def.kind === "select" || def.kind === "tags") && <OptionsEditor options={def.options ?? []} disabled={!canEdit} onChange={(options) => onChange({ options })} />}
        {(def.kind === "card" || def.kind === "cards") && (
          <TargetTypes value={def.targetTypeIds ?? []} types={types} disabled={!canEdit} onChange={(targetTypeIds) => onChange({ targetTypeIds })} />
        )}
        {def.kind === "date" && (
          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            <div className="flex items-center gap-1.5 text-xs text-muted">
              <span>{tr("worldSettings.types.defaultPrecision")}:</span>
              <Select
                value={def.precision ?? "day"}
                disabled={!canEdit}
                aria-label={tr("worldSettings.types.defaultPrecision")}
                onChange={(e) => onChange({ precision: e.target.value as DatePrecision })}
                className="h-6 text-[11px]"
              >
                <option value="day">{tr("views.timeline.precisionDay")}</option>
                <option value="month">{tr("views.timeline.precisionMonth")}</option>
                <option value="year">{tr("views.timeline.precisionYear")}</option>
                <option value="hour">{tr("views.timeline.precisionHour")}</option>
              </Select>
            </div>
            <Input
              value={def.placeholder ?? ""}
              disabled={!canEdit}
              onChange={(e) => onChange({ placeholder: e.target.value || undefined })}
              placeholder={tr("worldSettings.types.placeholder")}
              className="h-6 flex-1 min-w-[140px] text-[11px]"
            />
          </div>
        )}
      </div>
      <Tooltip content={tr("worldSettings.types.inTooltip")}>
        <button
          type="button"
          disabled={!canEdit}
          aria-pressed={inTooltip}
          aria-label={tr("worldSettings.types.inTooltip")}
          onClick={onToggleTooltip}
          className={cn(
            "mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md transition enabled:hover:bg-white/10",
            inTooltip ? "text-accent" : "text-muted opacity-40 group-hover:opacity-100",
          )}
        >
          <Icon name="message-square-text" size={13} />
        </button>
      </Tooltip>
      {canEdit && (
        <button aria-label={tr("worldSettings.types.removeProperty")} onClick={onRemove} className="mt-0.5 grid h-6 w-6 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-rose-300">
          <Icon name="trash-2" size={13} />
        </button>
      )}
    </div>
  );
}

function OptionsEditor({ options, disabled, onChange }: { options: string[]; disabled?: boolean; onChange: (o: string[]) => void }) {
  const tr = useT();
  const [v, setV] = useState("");
  const add = () => {
    const s = v.trim();
    if (s && !options.includes(s)) onChange([...options, s]);
    setV("");
  };
  return (
    <div className="flex flex-wrap items-center gap-1">
      {options.map((o) => (
        <span key={o} className="flex items-center gap-1 rounded-md bg-white/8 px-1.5 py-0.5 text-[11px]">
          {o}
          {!disabled && (
            <button aria-label={tr("worldSettings.types.removeOption", { option: o })} onClick={() => onChange(options.filter((x) => x !== o))} className="opacity-60 hover:opacity-100">
              <Icon name="x" size={10} />
            </button>
          )}
        </span>
      ))}
      {!disabled && (
        <input
          value={v}
          onChange={(e) => setV(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === ",") {
              e.preventDefault();
              add();
            }
          }}
          onBlur={add}
          placeholder={tr("worldSettings.types.addOption")}
          className="h-6 w-28 rounded-md bg-transparent px-1.5 text-[11px] outline-none placeholder:text-muted/70 focus:bg-white/5"
        />
      )}
    </div>
  );
}

function TargetTypes({ value, types, disabled, onChange }: { value: string[]; types: TypeRow[]; disabled?: boolean; onChange: (v: string[]) => void }) {
  const tr = useT();
  const roots = types.filter((t) => !t.parentId);
  const label = value.length
    ? value
        .map((id) => types.find((t) => t.id === id)?.name)
        .filter(Boolean)
        .join(", ")
    : tr("worldSettings.types.anyCard");
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const opt = (t: TypeRow, indent: boolean) => (
    <label key={t.id} className={cn("flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-xs hover:bg-white/10", indent && "pl-6")}>
      <Checkbox checked={value.includes(t.id)} onChange={() => toggle(t.id)} />
      <Icon name={t.icon} size={12} style={{ color: t.color }} />
      <span className="truncate">{t.name}</span>
    </label>
  );
  return (
    <Popover>
      <PopoverTrigger asChild>
        <button disabled={disabled} className="flex h-6 max-w-full items-center gap-1 rounded-md border border-line px-2 text-[11px] text-muted hover:text-fg disabled:opacity-60">
          <Icon name="funnel" size={11} />
          <span className="truncate">{tr("worldSettings.types.linksTo", { label })}</span>
          <Icon name="chevron-down" size={11} />
        </button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-h-72 w-56 overflow-y-auto p-1 scrollbar-thin">
        <label className="flex h-7 cursor-pointer items-center gap-2 rounded-md px-2 text-xs hover:bg-white/10">
          <Checkbox checked={!value.length} onChange={() => onChange([])} />
          {tr("worldSettings.types.anyCard")}
        </label>
        {roots.map((r) => (
          <div key={r.id}>
            {opt(r, false)}
            {types.filter((s) => s.parentId === r.id).map((s) => opt(s, true))}
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

function AddProperty({ types, onAdd }: { types: TypeRow[]; onAdd: (d: PropertyDef) => void }) {
  const tr = useT();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const roots = types.filter((t) => !t.parentId);
  const create = (kind: PropertyKind, targetTypeIds?: string[], fallbackName?: string) => {
    onAdd({
      id: newId(),
      name: name.trim() || fallbackName || tr(KIND_BY[kind].labelKey),
      kind,
      icon: KIND_BY[kind].icon,
      ...(kind === "select" || kind === "tags" ? { options: [] } : {}),
      ...(kind === "date" ? { precision: "day" } : {}),
      ...(targetTypeIds ? { targetTypeIds } : {}),
    });
    setName("");
    setOpen(false);
  };
  const item = "flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-xs hover:bg-white/10";
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button size="sm" variant="ghost" className="text-muted">
          <Icon name="plus" size={13} /> {tr("worldSettings.types.addProperty")}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-64 p-2">
        <Input
          autoFocus
          value={name}
          onChange={(e) => setName(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && create("text")}
          placeholder={tr("worldSettings.types.propertyName")}
          className="mb-2 h-8 text-xs"
        />
        <div className="px-1 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">{tr("worldSettings.types.kindHeading")}</div>
        <div className="grid grid-cols-2 gap-0.5">
          {PROPERTY_KINDS.filter((k) => k.kind !== "card" && k.kind !== "cards").map((k) => (
            <button key={k.kind} onClick={() => create(k.kind)} className={item}>
              <Icon name={k.icon} size={13} className="opacity-70" />
              {tr(k.labelKey)}
            </button>
          ))}
        </div>
        <div className="mt-2 px-1 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">{tr("worldSettings.types.references")}</div>
        <div className="max-h-44 overflow-y-auto scrollbar-thin">
          <button onClick={() => create("cards", [], tr("worldSettings.types.related"))} className={item}>
            <Icon name="files" size={13} className="opacity-70" /> {tr("worldSettings.types.anyCard")}
          </button>
          {roots.map((r) => (
            <button key={r.id} onClick={() => create("cards", [r.id], r.name)} className={item}>
              <Icon name={r.icon} size={13} style={{ color: r.color }} />
              {r.name}
            </button>
          ))}
        </div>
      </PopoverContent>
    </Popover>
  );
}

// ─── Template ───────────────────────────────────────────────────────────────

const normalizeBlocks = (list: TemplateBlock[]) =>
  list.map((b, i) => ({
    id: b.id,
    kind: b.kind,
    title: b.title,
    sort: i + 1,
    doc: null,
    ...(b.kind === "text" || b.kind === "media" ? {} : { docId: null }),
  }));

function TemplateTab({ type, parent, canEdit, onSaved }: { type: TypeRow; parent?: TypeRow; canEdit: boolean; onSaved: () => Promise<void> }) {
  const ws = useWorkspace();
  const tr = useT();
  const own = type.template?.blocks?.length ? type.template.blocks : null;
  const inherited = parent?.template?.blocks ?? [];
  const [blocks, setBlocks] = useState<TemplateBlock[]>(own ?? []);
  const [customizing, setCustomizing] = useState(!!own || !parent);
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const dirty = JSON.stringify(normalizeBlocks(blocks)) !== JSON.stringify(normalizeBlocks(own ?? []));

  async function save(list: TemplateBlock[] | null) {
    await ws.api("types", { method: "PATCH", body: { id: type.id, template: list && list.length ? { blocks: normalizeBlocks(list) } : null } });
    toast.success(tr("worldSettings.types.templateSaved"));
    await onSaved();
  }

  if (!customizing && parent)
    return (
      <div>
        <p className="mb-3 text-xs text-muted">{tr("worldSettings.types.inheritsTemplate", { type: type.name, parent: parent.name })}</p>
        <div className="mb-3 space-y-1">
          {inherited.map((b) => (
            <div key={b.id} className="flex items-center gap-2 rounded-lg border border-line bg-white/[0.02] px-2.5 py-1.5 text-xs text-muted">
              <Icon name={BLOCK_BY[b.kind]?.icon ?? "text-initial"} size={13} />
              {b.title || (BLOCK_BY[b.kind] && tr(BLOCK_BY[b.kind].labelKey))}
            </div>
          ))}
          {!inherited.length && <div className="text-xs text-muted">{tr("worldSettings.types.parentNoTemplate", { parent: parent.name })}</div>}
        </div>
        {canEdit && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setBlocks(inherited.map((b) => ({ ...b, id: newId() })));
              setCustomizing(true);
            }}
          >
            <Icon name="copy-plus" size={13} /> {tr("worldSettings.types.customizeFor", { name: type.name })}
          </Button>
        )}
      </div>
    );

  return (
    <div>
      <p className="mb-3 text-xs text-muted">{tr("worldSettings.types.templateHelp", { type: type.name })}</p>
      <div className="space-y-1.5">
        {blocks.map((b, i) => (
          <div
            key={b.id}
            onDragOver={(e) => {
              if (dragIdx === null || dragIdx === i) return;
              e.preventDefault();
              const next = [...blocks];
              const [m] = next.splice(dragIdx, 1);
              next.splice(i, 0, m);
              setBlocks(next);
              setDragIdx(i);
            }}
            className={cn("group flex items-center gap-2 rounded-lg border border-line bg-white/[0.025] px-2 py-1.5", dragIdx === i && "opacity-50")}
          >
            {canEdit && (
              <span draggable onDragStart={() => setDragIdx(i)} onDragEnd={() => setDragIdx(null)} className="cursor-grab text-muted opacity-0 group-hover:opacity-100">
                <Icon name="grip-vertical" size={13} />
              </span>
            )}
            <span className="text-muted">
              <Icon name={BLOCK_BY[b.kind]?.icon ?? "text-initial"} size={14} />
            </span>
            <Input
              value={b.title}
              disabled={!canEdit}
              aria-label={tr("worldSettings.types.blockTitle")}
              onChange={(e) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)))}
              placeholder={tr("worldSettings.types.blockTitle")}
              className="h-7 flex-1 text-xs"
            />
            <Select
              value={b.kind}
              disabled={!canEdit}
              aria-label={tr("worldSettings.types.blockKind")}
              onChange={(e) => setBlocks(blocks.map((x, j) => (j === i ? { ...x, kind: e.target.value as CardBlockKind } : x)))}
              className="h-7 w-32 text-xs"
            >
              {BLOCK_KINDS.map((k) => (
                <option key={k.kind} value={k.kind}>
                  {tr(k.labelKey)}
                </option>
              ))}
            </Select>
            {canEdit && (
              <button
                aria-label={tr("worldSettings.types.removeBlock")}
                onClick={() => setBlocks(blocks.filter((_, j) => j !== i))}
                className="grid h-6 w-6 place-items-center rounded-md text-muted opacity-0 group-hover:opacity-100 hover:bg-white/10 hover:text-rose-300"
              >
                <Icon name="trash-2" size={13} />
              </button>
            )}
          </div>
        ))}
        {!blocks.length && (
          <div className="rounded-lg border border-dashed border-line py-6 text-center text-xs text-muted">{tr("worldSettings.types.noBlocks")}</div>
        )}
      </div>
      {canEdit && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <DropdownMenu>
            <DropdownTrigger asChild>
              <Button size="sm" variant="ghost" className="text-muted">
                <Icon name="plus" size={13} /> {tr("worldSettings.types.addBlock")}
              </Button>
            </DropdownTrigger>
            <DropdownContent align="start">
              {BLOCK_KINDS.map((k) => (
                <DropdownItem
                  key={k.kind}
                  icon={k.icon}
                  onSelect={() =>
                    setBlocks([...blocks, { id: newId(), kind: k.kind, title: k.kind === "text" ? tr("worldSettings.types.newSection") : tr(k.labelKey), sort: blocks.length + 1 }])
                  }
                >
                  {k.kind === "text" ? tr("worldSettings.types.textSection") : tr(k.labelKey)}
                </DropdownItem>
              ))}
            </DropdownContent>
          </DropdownMenu>
          <div className="flex-1" />
          {parent && (
            <Button
              size="sm"
              variant="ghost"
              onClick={async () => {
                await save(null);
                setBlocks([]);
                setCustomizing(false);
              }}
            >
              {tr("worldSettings.types.useParentTemplate", { parent: parent.name })}
            </Button>
          )}
          {dirty && (
            <Button size="sm" variant="ghost" onClick={() => setBlocks(own ?? [])}>
              {tr("common.discard")}
            </Button>
          )}
          <Button size="sm" variant="primary" disabled={!dirty} onClick={() => save(blocks)}>
            {tr("worldSettings.types.saveTemplate")}
          </Button>
        </div>
      )}
    </div>
  );
}

// ─── Settings ───────────────────────────────────────────────────────────────

/** Type name + group name in every other content language of the world (cardTypes.i18n). */
function TypeNameTranslations({ type, canEdit, onPatch }: { type: TypeRow; canEdit: boolean; onPatch: (b: Partial<TypeRow>) => Promise<void> }) {
  const ws = useWorkspace();
  const tr = useT();
  const locale = useLocale();
  const langs = worldLanguages(ws.world.preferences);
  const others = langs.enabled.filter((l) => l !== langs.default);
  if (!others.length) return null;
  const cur = (type as TypeRow & { i18n?: Record<string, { name?: string; pluralName?: string }> }).i18n ?? {};
  const save = (lang: string, field: "name" | "pluralName", value: string) => {
    if ((cur[lang]?.[field] ?? "") === value.trim()) return;
    const next = { ...cur, [lang]: { ...(cur[lang] ?? {}), [field]: value.trim() } };
    void onPatch({ i18n: next } as Partial<TypeRow>);
  };
  return (
    <div>
      <SubHeading>{tr("worldPanel.types.translations")}</SubHeading>
      <div className="space-y-2">
        {others.map((lang) => (
          <div key={lang} className="grid max-w-md grid-cols-[3rem_1fr_1fr] items-center gap-2" lang={lang}>
            <span className="text-[11px] font-semibold tracking-wide text-muted">{lang.toUpperCase()}</span>
            <Input
              key={`${type.id}-${lang}-n`}
              defaultValue={cur[lang]?.name ?? ""}
              disabled={!canEdit}
              placeholder={type.name}
              aria-label={tr("worldPanel.types.nameIn", { language: languageName(lang, locale) })}
              onBlur={(e) => save(lang, "name", e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="h-8 text-sm"
            />
            <Input
              key={`${type.id}-${lang}-p`}
              defaultValue={cur[lang]?.pluralName ?? ""}
              disabled={!canEdit}
              placeholder={type.pluralName ?? type.name}
              aria-label={tr("worldPanel.types.pluralIn", { language: languageName(lang, locale) })}
              onBlur={(e) => save(lang, "pluralName", e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
              className="h-8 text-sm"
            />
          </div>
        ))}
      </div>
      <p className="mt-1 text-xs text-muted">{tr("worldPanel.types.translationsHelp")}</p>
    </div>
  );
}

function SettingsTab({
  type,
  types,
  canEdit,
  hasKids,
  onPatch,
  onDelete,
}: {
  type: TypeRow;
  types: TypeRow[];
  canEdit: boolean;
  hasKids: boolean;
  onPatch: (b: Partial<TypeRow>) => Promise<void>;
  onDelete: () => void;
}) {
  const tr = useT();
  const [plural, setPlural] = useState(type.pluralName ?? "");
  const settings: TypeSettings = { ...DEFAULT_TYPE_SETTINGS, ...type.settings };
  const setSetting = (p: Partial<TypeSettings>) => onPatch({ settings: { ...settings, ...p } });
  const roots = types.filter((t) => !t.parentId && t.id !== type.id);
  return (
    <div className="space-y-5">
      <div>
        <SubHeading>{tr("worldSettings.types.imageOrientation")}</SubHeading>
        <div className="flex flex-wrap gap-2">
          {COVER_SHAPES.map((o) => (
            <button
              key={o}
              disabled={!canEdit}
              onClick={() => setSetting({ imageOrientation: o })}
              aria-pressed={settings.imageOrientation === o}
              className={cn(
                "flex w-28 flex-col items-center justify-end gap-2 rounded-xl border p-3 text-center text-xs transition",
                settings.imageOrientation === o ? "border-accent/60 bg-white/8" : "border-line hover:bg-white/5",
              )}
            >
              <span className={cn("rounded-md bg-gradient-to-br from-white/30 to-white/5", SHAPE_PREVIEW[o])} />
              {tr(SHAPE_LABEL[o])}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-xs text-muted">{tr("worldSettings.types.orientationHelp")}</p>
      </div>
      <label className="flex items-center justify-between gap-4 rounded-xl border border-line p-3">
        <div>
          <div className="text-sm">{tr("worldSettings.types.showOnWiki")}</div>
          <div className="text-xs text-muted">{tr("worldSettings.types.showOnWikiHelp")}</div>
        </div>
        <Switch checked={settings.siteVisible} disabled={!canEdit} onCheckedChange={(v) => setSetting({ siteVisible: v })} />
      </label>
      <div>
        <SubHeading>{tr("worldSettings.types.temporalDisplay")}</SubHeading>
        <div className="flex flex-wrap gap-2">
          {(["latest", "earliest"] as const).map((mode) => {
            const active = (settings.temporalDisplay ?? "latest") === mode;
            return (
              <button
                key={mode}
                disabled={!canEdit}
                onClick={() => setSetting({ temporalDisplay: mode })}
                aria-pressed={active}
                className={cn(
                  "flex h-8 items-center gap-1.5 rounded-lg border px-3 text-xs font-medium transition",
                  active ? "border-accent/60 bg-white/10 text-fg" : "border-line text-muted hover:bg-white/5 hover:text-fg",
                )}
              >
                <Icon name={mode === "latest" ? "history" : "rewind"} size={13} />
                {mode === "latest" ? tr("worldSettings.types.temporalDisplayLatest") : tr("worldSettings.types.temporalDisplayEarliest")}
              </button>
            );
          })}
        </div>
        <p className="mt-1.5 text-xs text-muted">{tr("worldSettings.types.temporalDisplayHelp")}</p>
      </div>
      <div>
        <SubHeading>{tr("worldSettings.types.groupName")}</SubHeading>
        <Input
          value={plural}
          disabled={!canEdit}
          onChange={(e) => setPlural(e.target.value)}
          onBlur={() => plural.trim() !== (type.pluralName ?? "") && onPatch({ pluralName: plural.trim() || null })}
          onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
          placeholder={tr("worldSettings.types.pluralPlaceholder", { name: type.name })}
          className="h-8 max-w-xs text-sm"
        />
        <p className="mt-1 text-xs text-muted">{tr("worldSettings.types.groupNameHelp")}</p>
      </div>
      <TypeNameTranslations type={type} canEdit={canEdit} onPatch={onPatch} />
      <div>
        <SubHeading>{tr("worldSettings.types.parentType")}</SubHeading>
        <Select value={type.parentId ?? ""} disabled={!canEdit || hasKids} onChange={(e) => onPatch({ parentId: e.target.value || null })} className="h-8 max-w-xs text-sm">
          <option value="">{tr("worldSettings.types.noParent")}</option>
          {roots.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </Select>
        {hasKids && <p className="mt-1 text-xs text-muted">{tr("worldSettings.types.kidsStayTop")}</p>}
      </div>
      {canEdit && (
        <div className="flex items-center justify-between gap-4 rounded-xl border border-rose-500/25 p-3">
          <div>
            <div className="text-sm">{tr("worldSettings.types.deleteType")}</div>
            <div className="text-xs text-muted">{tr("worldSettings.types.deleteHelp")}</div>
          </div>
          <Button size="sm" variant="danger" onClick={onDelete}>
            {tr("common.delete")}
          </Button>
        </div>
      )}
    </div>
  );
}
