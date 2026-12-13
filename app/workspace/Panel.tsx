import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { usePresence, useYMapValue } from "~/collab/client";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Dialog, DialogContent, DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { ContentLangSwitch, TRANSLATABLE_PANEL_KINDS } from "~/features/card/translation";
import { clampColumn, defaultColumnWidth, setColumnWidths, stripWidth, useColumnWidths } from "./columns";
import { CONTENT_WIDTH_OPTIONS, useContentWidth } from "./contentWidth";
import { KIND_META, useWorkspace } from "./context";
import { EditorBody, useDocCollab } from "./EditorHost";
import type { EditorDoc } from "./editor-types";
import { usePanels } from "./panels";
import { ShareDialog } from "./ShareDialog";
import { useTabs } from "./tabs";
import { VersionHistory } from "./VersionHistory";

/** One document panel in the World Editor (header + live editor). */
export function Panel({ doc, primary, count, index = 0 }: { doc: EditorDoc; primary: boolean; count: number; index?: number }) {
  const ws = useWorkspace();
  const panels = usePanels();
  const tabs = useTabs();
  const navigate = useNavigate();
  const collab = useDocCollab(doc);
  const presence = usePresence(collab);
  const [title, setTitle] = useYMapValue<string>(collab?.meta, "title", doc.title);
  const [focus, setFocus] = useState(false);
  const [history, setHistory] = useState(false);
  const { width: contentWidth, setWidth: setContentWidth } = useContentWidth();
  const [share, setShare] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  useEffect(() => {
    try {
      const raw = localStorage.getItem(`lf:sidebar:${ws.world.id}`);
      if (raw != null) setSidebarCollapsed(JSON.parse(raw));
    } catch {
      /* ignore */
    }
    const onState = (e: Event) => setSidebarCollapsed(Boolean((e as CustomEvent).detail));
    window.addEventListener("tl:sidebar-state", onState);
    return () => window.removeEventListener("tl:sidebar-state", onState);
  }, [ws.world.id]);
  const isCard = doc.kind === "card";
  const t = useT();
  const section = useRef<HTMLElement>(null);
  const saved = useColumnWidths(ws.world.id)[doc.id];
  const width = saved ?? defaultColumnWidth(doc.kind);
  const last = index === count - 1;

  /** Share the visible width equally between the open columns. */
  const fitAll = () => {
    const n = panels.ids.length;
    const w = clampColumn(Math.floor((stripWidth() - (n - 1)) / n));
    setColumnWidths(ws.world.id, Object.fromEntries(panels.ids.map((id) => [id, w])));
  };

  const archive = async () => {
    panels.close(doc.id);
    await ws.api("docs", { method: "PATCH", body: { id: doc.id, archived: true } });
    toast.success(t("workspace.movedToArchive"));
    ws.revalidate();
  };

  return (
    <section
      ref={section}
      data-doc-id={doc.id}
      aria-label={`${t("workspace.trail.label")} ${index + 1}`}
      className={cn(
        // A column, not a floating card: flat fill, hairline separator, snaps into place.
        "relative flex snap-start flex-col overflow-hidden border-r border-line bg-surface max-md:w-full! max-md:min-w-full! max-md:border-r-0",
        // Each column keeps its own width (remembered per document); the newest also fills what's left.
        last ? "flex-1" : "shrink-0",
        focus && "fixed inset-0 z-40 w-auto min-w-0 flex-1 border-r-0",
      )}
      style={focus ? undefined : last ? { minWidth: width } : { width }}
    >
      <header className="flex h-9 shrink-0 items-center gap-1 border-b border-line px-2">
        {index === 0 && sidebarCollapsed && (
          <button
            type="button"
            aria-label={t("workspace.sidebar.expand")}
            onClick={() => window.dispatchEvent(new CustomEvent("tl:open-sidebar"))}
            className="grid h-7 w-7 shrink-0 place-items-center rounded-lg text-fg/70 hover:bg-white/10 hover:text-fg"
          >
            <Icon name="panel-left-open" size={15} />
          </button>
        )}
        {isCard ? (
          <span className="flex min-w-0 items-center gap-1.5 px-1 text-[13px] text-fg/70">
            <Icon name={ws.docIcon({ kind: doc.kind, typeId: doc.typeId, icon: null })} size={14} style={{ color: ws.docColor(doc) }} />
            <span className="truncate">{title}</span>
          </span>
        ) : renaming ? (
          <input
            autoFocus
            defaultValue={title}
            onBlur={(e) => {
              setRenaming(false);
              const v = e.currentTarget.value.trim();
              if (v && v !== title) {
                setTitle(v);
                ws.revalidate();
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") e.currentTarget.blur();
              if (e.key === "Escape") setRenaming(false);
            }}
            className="h-7 rounded-lg bg-white/10 px-2 text-[13px] outline-none"
          />
        ) : (
          <button
            aria-label={t("common.rename")}
            onClick={() => ws.canEdit && setRenaming(true)}
            className="panel flex h-7 min-w-0 items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium hover:bg-white/10"
          >
            <Icon name={KIND_META[doc.kind]?.icon ?? "file"} size={13} />
            <span className="truncate">{title}</span>
          </button>
        )}
        <div className="flex-1" />
        {TRANSLATABLE_PANEL_KINDS.has(doc.kind) && <ContentLangSwitch className="mr-1" />}
        <div className="flex -space-x-1.5">
          {presence.others.slice(0, 5).map((s) => (
            <Tooltip key={s.clientId} content={t("workspace.panel.userHere", { name: s.user?.name })}>
              <span
                className="grid h-6 w-6 place-items-center rounded-full border-2 border-black/40 text-[9px] font-bold text-neutral-900"
                style={{ background: s.user?.color }}
              >
                {s.user?.name.slice(0, 2).toUpperCase()}
              </span>
            </Tooltip>
          ))}
        </div>
        {collab && collab.status !== "connected" && (
          <Tooltip content={t("workspace.panel.offline")}>
            <Icon name="cloud-off" size={14} className="mx-1 text-amber-300" />
          </Tooltip>
        )}
        <DropdownMenu>
          <DropdownTrigger asChild>
            <button aria-label={t("common.more")} className="grid h-7 w-7 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
              <Icon name="ellipsis" size={15} />
            </button>
          </DropdownTrigger>
          <DropdownContent align="end" className="w-56">
            <DropdownItem icon="book-open-text" onSelect={() => window.open(`/wiki/${ws.world.slug}/${doc.id}`, "_blank")}>
              {t("workspace.openInWiki")}
            </DropdownItem>
            <DropdownItem icon="history" onSelect={() => setHistory(true)}>
              {t("workspace.versionHistory")}
            </DropdownItem>
            <DropdownItem icon="share-2" onSelect={() => setShare(true)}>
              {t("workspace.share")}
            </DropdownItem>
            {index > 0 && (
              <DropdownItem icon="panel-top-open" onSelect={() => tabs.splitToNewTab(doc.id)}>
                {t("workspace.panel.moveToNewTab")}
              </DropdownItem>
            )}
            <DropdownItem icon="app-window" onSelect={() => window.open(ws.docHref(doc.id), "_blank", "noopener")}>
              {t("workspace.openInNewWindow")}
            </DropdownItem>
            <DropdownItem icon="scan" onSelect={() => setFocus((f) => !f)}>
              {focus ? t("workspace.panel.exitFocus") : t("workspace.panel.focus")}
            </DropdownItem>
            {count > 1 && (
              <DropdownItem icon="columns-3" onSelect={fitAll}>
                {t("workspace.panel.fitAll")}
              </DropdownItem>
            )}
            {saved != null && (
              <DropdownItem icon="rotate-ccw" onSelect={() => setColumnWidths(ws.world.id, { [doc.id]: null })}>
                {t("workspace.panel.resetWidth")}
              </DropdownItem>
            )}
            {(doc.kind === "card" || doc.kind === "note" || doc.kind === "draft") && (
              <>
                <DropdownSeparator />
                <div className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                  <div className="mb-1.5 text-[10px] font-medium tracking-wider text-muted uppercase">Page width</div>
                  <div className="grid grid-cols-4 gap-1 rounded-lg bg-white/5 p-0.5">
                    {CONTENT_WIDTH_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setContentWidth(opt.id)}
                        className={cn(
                          "rounded-md px-1.5 py-1 text-[11px] font-medium transition",
                          contentWidth === opt.id ? "bg-white/15 text-fg shadow-xs" : "text-muted hover:text-fg",
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
              </>
            )}
            <DropdownItem
              icon="link"
              onSelect={() => {
                navigator.clipboard.writeText(`${window.location.origin}${ws.docHref(doc.id)}`);
                toast.success(t("workspace.linkCopied"));
              }}
            >
              {t("common.copyLink")}
            </DropdownItem>
            {ws.canEdit && (
              <>
                <DropdownSeparator />
                <DropdownItem
                  icon="copy"
                  onSelect={async () => {
                    const { id } = await ws.api<{ id: string }>("docs", { body: { intent: "duplicate", id: doc.id } });
                    ws.revalidate();
                    navigate(ws.docHref(id));
                  }}
                >
                  {t("common.duplicate")}
                </DropdownItem>
                <DropdownItem icon="trash-2" danger onSelect={() => setConfirmDelete(true)}>
                  {t("common.delete")}
                </DropdownItem>
              </>
            )}
          </DropdownContent>
        </DropdownMenu>
        {count === 1 && (
          <Tooltip content={t("workspace.openInNewWindow")}>
            <button aria-label={t("workspace.openInNewWindow")} onClick={() => window.open(ws.docHref(doc.id), "_blank", "noopener")} className="grid h-7 w-7 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
              <Icon name="square-arrow-out-up-right" size={14} />
            </button>
          </Tooltip>
        )}
        <Tooltip content={t("workspace.panel.close")}>
          <button aria-label={t("workspace.panel.close")} onClick={() => (focus ? setFocus(false) : panels.close(doc.id))} className="grid h-7 w-7 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
            <Icon name="x" size={15} />
          </button>
        </Tooltip>
      </header>
      <div className="relative min-h-0 flex-1">
        <EditorBody doc={doc} collab={collab} />
      </div>
      {!last && !focus && <ResizeHandle worldId={ws.world.id} docId={doc.id} width={width} column={section} label={t("workspace.panel.resize")} />}
      {history && <VersionHistory doc={doc} onClose={() => setHistory(false)} />}
      <ShareDialog doc={doc} open={share} onOpenChange={setShare} />
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent title={t("workspace.deleteDocTitle", { title })} description={t("workspace.panel.deleteHint")}>
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              {t("common.cancel")}
            </Button>
            <Button variant="danger" onClick={() => (setConfirmDelete(false), archive())}>
              {t("common.delete")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      {primary ? null : null}
    </section>
  );
}

/**
 * The border between two columns: drag to resize the column on its left, double-click to reset it,
 * or focus it and use ←/→ (⇧ for bigger steps).
 */
function ResizeHandle({ worldId, docId, width, column, label }: { worldId: string; docId: string; width: number; column: React.RefObject<HTMLElement | null>; label: string }) {
  const [dragging, setDragging] = useState(false);

  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = column.current;
    if (e.button !== 0 || !el) return;
    e.preventDefault();
    const handle = e.currentTarget;
    const strip = el.parentElement;
    const startX = e.clientX;
    const startW = el.getBoundingClientRect().width;
    let w = startW;
    handle.setPointerCapture(e.pointerId);
    setDragging(true);
    // Scroll snapping would yank the strip around while the widths change.
    if (strip) strip.style.scrollSnapType = "none";
    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    const move = (ev: PointerEvent) => {
      w = clampColumn(startW + ev.clientX - startX);
      setColumnWidths(worldId, { [docId]: w }, false);
    };
    const end = () => {
      handle.removeEventListener("pointermove", move);
      handle.removeEventListener("pointerup", end);
      handle.removeEventListener("pointercancel", end);
      if (strip) strip.style.scrollSnapType = "";
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      setDragging(false);
      setColumnWidths(worldId, { [docId]: w });
    };
    handle.addEventListener("pointermove", move);
    handle.addEventListener("pointerup", end);
    handle.addEventListener("pointercancel", end);
  };

  return (
    <div
      role="separator"
      aria-orientation="vertical"
      aria-label={label}
      aria-valuenow={Math.round(width)}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onDoubleClick={() => setColumnWidths(worldId, { [docId]: null })}
      onKeyDown={(e) => {
        if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
        e.preventDefault();
        const step = (e.shiftKey ? 96 : 24) * (e.key === "ArrowLeft" ? -1 : 1);
        setColumnWidths(worldId, { [docId]: clampColumn(width + step) });
      }}
      className={cn(
        "absolute inset-y-0 right-0 z-20 w-1.5 cursor-col-resize touch-none outline-none transition-colors",
        "hover:bg-accent/40 focus-visible:bg-accent/60",
        dragging && "bg-accent/60",
      )}
    />
  );
}
