import { Fragment, useEffect, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import {
  ContextContent,
  ContextItem,
  ContextMenu,
  ContextSeparator,
  ContextTrigger,
  DropdownContent,
  DropdownItem,
  DropdownMenu,
  DropdownTrigger,
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { scrollToColumn, useVisibleColumns } from "./columns";
import { useDocTitle } from "./contentLang";
import { useWorkspace } from "./context";
import { usePanels, useTrail } from "./panels";
import { TAB_KEYS, TAB_MIME, useTabs, useTabTitle, type EditorTab } from "./tabs";

/** The tab being dragged (dragover can't read the payload, only its type). */
let draggingTab: string | null = null;
/** Trails longer than this fold their middle columns into a "…" menu. */
const MAX_SEGMENTS = 4;

function useTabLook() {
  const ws = useWorkspace();
  const titleOf = useDocTitle();
  const tabTitle = useTabTitle();
  return (tab: EditorTab) => {
    const doc = ws.docById.get(tab.columns.at(-1) ?? "");
    return {
      title: tabTitle(tab),
      icon: doc ? ws.docIcon(doc) : "panel-top",
      color: doc ? ws.docColor(doc) : undefined,
      /** The whole trail, for the tooltip. */
      trail: tab.columns.map((id) => ws.docById.get(id)).filter((d) => !!d).map((d) => titleOf(d!)).join(" › "),
    };
  };
}

/**
 * The row above the columns: workspace tabs, with the active tab spelling out its trail
 * (Samira › Walid › Noor). Shown once there's something to navigate — two tabs, or two columns —
 * so a single document looks exactly as before.
 */
export function TabStrip() {
  const tabs = useTabs();
  const trail = useTrail();
  const look = useTabLook();
  const t = useT();
  if (tabs.tabs.length < 2 && trail.length < 2) return null;

  return (
    <>
      <div role="tablist" aria-label={t("workspace.tabs.label")} className="hidden h-9 shrink-0 items-center gap-1 overflow-x-auto overflow-y-hidden scrollbar-thin md:flex">
        {tabs.tabs.map((tab) => (tab.id === tabs.activeId ? <ActiveTab key={tab.id} tab={tab} trail={trail} /> : <InactiveTab key={tab.id} tab={tab} />))}
        <Tooltip content={`${t("workspace.tabs.new")} · ${TAB_KEYS.new}`}>
          <button aria-label={t("workspace.tabs.new")} onClick={() => tabs.newTab()} className="grid h-7 w-7 shrink-0 place-items-center rounded-[var(--radius-control)] text-fg/50 hover:bg-white/5 hover:text-fg">
            <Icon name="plus" size={14} />
          </button>
        </Tooltip>
      </div>
      {/* Phones: one button that lists the tabs. */}
      {tabs.tabs.length > 1 && (
        <div className="flex h-9 min-w-0 shrink-0 items-center md:hidden">
          <Popover>
            <PopoverTrigger asChild>
              <button className="panel flex h-7 min-w-0 max-w-full items-center gap-1.5 rounded-lg px-2 text-[13px]">
                <Icon name={look(tabs.active).icon} size={13} className="shrink-0" style={{ color: look(tabs.active).color }} />
                <span className="truncate">{look(tabs.active).title}</span>
                <span className="shrink-0 whitespace-nowrap rounded bg-white/10 px-1 font-mono text-[10px] tabular-nums text-muted">{t("workspace.tabs.switcher", { count: tabs.tabs.length })}</span>
                <Icon name="chevron-down" size={13} className="shrink-0 text-muted" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-[min(90vw,320px)] p-1.5">
              {tabs.tabs.map((tab) => {
                const l = look(tab);
                return (
                  <div key={tab.id} className={cn("flex h-9 items-center gap-1 rounded-lg pr-1", tab.id === tabs.activeId && "bg-white/10")}>
                    <PopoverClose asChild>
                      <button onClick={() => tabs.switchTo(tab.id)} className="flex h-full min-w-0 flex-1 items-center gap-2 px-2 text-left text-[13px]">
                        <Icon name={tab.pinned ? "pin" : l.icon} size={14} style={{ color: tab.pinned ? undefined : l.color }} />
                        <span className="truncate">{l.title}</span>
                        {tab.columns.length > 1 && <span className="font-mono text-[10px] text-muted">{tab.columns.length}</span>}
                      </button>
                    </PopoverClose>
                    {!tab.pinned && (
                      <button aria-label={t("workspace.tabs.close")} onClick={() => tabs.closeTab(tab.id)} className="grid h-7 w-7 place-items-center rounded-md text-muted hover:bg-white/10 hover:text-fg">
                        <Icon name="x" size={13} />
                      </button>
                    )}
                  </div>
                );
              })}
              <PopoverClose asChild>
                <button onClick={() => tabs.newTab()} className="mt-1 flex h-9 w-full items-center gap-2 rounded-lg px-2 text-[13px] text-fg/70 hover:bg-white/5">
                  <Icon name="plus" size={14} /> {t("workspace.tabs.new")}
                </button>
              </PopoverClose>
            </PopoverContent>
          </Popover>
        </div>
      )}
    </>
  );
}

/** Drag-to-reorder, middle-click-to-close and the active underline, shared by both kinds of tab. */
function TabShell({ tab, active, children }: { tab: EditorTab; active: boolean; children: React.ReactNode }) {
  const tabs = useTabs();
  const [over, setOver] = useState<"before" | "after" | null>(null);
  return (
    <div
      role="tab"
      aria-selected={active}
      draggable
      onDragStart={(e) => {
        draggingTab = tab.id;
        e.dataTransfer.setData(TAB_MIME, tab.id);
        e.dataTransfer.effectAllowed = "move";
      }}
      onDragEnd={() => (draggingTab = null)}
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes(TAB_MIME) || draggingTab === tab.id) return;
        e.preventDefault();
        const r = e.currentTarget.getBoundingClientRect();
        setOver(e.clientX < r.left + r.width / 2 ? "before" : "after");
      }}
      onDragLeave={() => setOver(null)}
      onDrop={(e) => {
        e.preventDefault();
        const id = e.dataTransfer.getData(TAB_MIME);
        if (id && over) tabs.moveTab(id, tab.id, over === "after");
        setOver(null);
      }}
      onMouseDown={(e) => e.button === 1 && e.preventDefault()}
      className={cn(
        "group relative flex h-7 shrink-0 items-center rounded-[var(--radius-control)] text-[13px] transition-colors",
        active ? "text-fg" : "text-fg/55 hover:bg-white/5 hover:text-fg/85",
      )}
    >
      {children}
      {active && <span aria-hidden className="pointer-events-none absolute inset-x-1.5 -bottom-1 h-0.5 rounded-full bg-accent" />}
      {over && <span aria-hidden className={cn("pointer-events-none absolute inset-y-1 w-0.5 rounded bg-accent", over === "before" ? "-left-[3px]" : "-right-[3px]")} />}
    </div>
  );
}

function CloseTabButton({ tab, hidden }: { tab: EditorTab; hidden?: boolean }) {
  const tabs = useTabs();
  const t = useT();
  if (tab.pinned) return null;
  return (
    <button
      aria-label={t("workspace.tabs.close")}
      onClick={() => tabs.closeTab(tab.id)}
      className={cn("mr-0.5 grid h-5 w-5 shrink-0 place-items-center rounded text-muted hover:bg-white/10 hover:text-fg", hidden && "opacity-0 group-hover:opacity-100 focus-visible:opacity-100")}
    >
      <Icon name="x" size={12} />
    </button>
  );
}

function InactiveTab({ tab }: { tab: EditorTab }) {
  const tabs = useTabs();
  const l = useTabLook()(tab);
  return (
    <ContextMenu>
      <ContextTrigger asChild>
        <div className="shrink-0" onAuxClick={(e) => e.button === 1 && !tab.pinned && tabs.closeTab(tab.id)}>
          <TabShell tab={tab} active={false}>
            <Tooltip content={l.trail || l.title}>
              <button
                onClick={() => tabs.switchTo(tab.id)}
                aria-label={tab.pinned ? l.title : undefined}
                className={cn("flex h-full min-w-0 items-center gap-1.5 rounded-[var(--radius-control)]", tab.pinned ? "px-2" : "max-w-52 pl-2 pr-1")}
              >
                <Icon name={l.icon} size={13} className="shrink-0" style={{ color: l.color }} />
                {!tab.pinned && <span className="truncate">{l.title}</span>}
                {!tab.pinned && tab.columns.length > 1 && (
                  <span className="shrink-0 font-mono text-[10px] tabular-nums text-muted/70" aria-hidden>
                    {tab.columns.length}
                  </span>
                )}
              </button>
            </Tooltip>
            <CloseTabButton tab={tab} hidden />
          </TabShell>
        </div>
      </ContextTrigger>
      <ContextContent className="w-60">
        <TabMenuItems tab={tab} />
      </ContextContent>
    </ContextMenu>
  );
}

/**
 * The active tab spells out its trail. Clicking a segment scrolls that column into view (nothing
 * closes); segments for columns on screen are brighter, so the row doubles as a scroll indicator.
 * Hover a later segment for × (close it and everything opened from it); middle-click one to open
 * the trail from there in a new tab.
 */
function ActiveTab({ tab, trail }: { tab: EditorTab; trail: string[] }) {
  const ws = useWorkspace();
  const panels = usePanels();
  const tabs = useTabs();
  const visible = useVisibleColumns();
  const titleOf = useDocTitle();
  const t = useT();
  const shown = (id: string) => trail.length === 1 || visible.includes(id);

  const folded = trail.length > MAX_SEGMENTS;
  const hidden = folded ? trail.slice(1, -2) : [];
  const items: Array<string | "more"> = folded ? [trail[0], "more", ...trail.slice(-2)] : trail;

  const segment = (id: string, i: number) => {
    const doc = ws.docById.get(id);
    const title = doc ? titleOf(doc) : t("workspace.trail.world");
    return (
      <ContextMenu key={id}>
        <ContextTrigger asChild>
          <span className="group/seg flex min-w-0 shrink-0 items-center">
            <button
              onClick={() => scrollToColumn(id)}
              onMouseDown={(e) => e.button === 1 && e.preventDefault()}
              onAuxClick={(e) => e.button === 1 && tabs.copyTrailToNewTab(id, { background: true })}
              title={title}
              className={cn(
                "flex h-7 max-w-44 items-center gap-1.5 rounded-[var(--radius-control)] px-1.5 transition-colors hover:bg-white/5",
                shown(id) ? "text-fg" : "text-fg/45 hover:text-fg/80",
              )}
            >
              {doc && <Icon name={ws.docIcon(doc)} size={13} className="shrink-0" style={{ color: ws.docColor(doc) }} />}
              <span className="truncate">{title}</span>
            </button>
            {i > 0 && (
              <button
                aria-label={t("workspace.trail.closeFrom")}
                onClick={() => panels.close(id)}
                className="-ml-0.5 grid h-5 w-0 place-items-center overflow-hidden rounded text-muted opacity-0 transition-all group-hover/seg:w-5 group-hover/seg:opacity-100 hover:bg-white/10 hover:text-fg focus-visible:w-5 focus-visible:opacity-100"
              >
                <Icon name="x" size={11} />
              </button>
            )}
          </span>
        </ContextTrigger>
        <ContextContent className="w-72">
          <ContextItem icon="scan-eye" onSelect={() => scrollToColumn(id)}>
            {t("workspace.trail.showColumn")}
          </ContextItem>
          <ContextItem icon="panel-top-open" shortcut={t("workspace.trail.middleClick")} onSelect={() => tabs.copyTrailToNewTab(id)}>
            {t("workspace.trail.openFromHere")}
          </ContextItem>
          {i > 0 && (
            <ContextItem icon="arrow-right-to-line" onSelect={() => panels.close(id)}>
              {t("workspace.trail.closeFrom")}
            </ContextItem>
          )}
          <ContextSeparator />
          <TabMenuItems tab={tab} />
        </ContextContent>
      </ContextMenu>
    );
  };

  const chevron = <Icon name="chevron-right" size={12} className="shrink-0 text-muted/50" aria-hidden />;

  return (
    <ContextMenu>
      <ContextTrigger asChild>
        <div className="flex min-w-0 shrink-0">
          <TabShell tab={tab} active>
            <span className="flex min-w-0 items-center gap-1 pl-0.5">
              {tab.pinned && <Icon name="pin" size={11} className="ml-1 shrink-0 text-muted" aria-hidden />}
              {!trail.length && (
                <span className="flex items-center gap-1.5 px-1.5">
                  <Icon name="panel-top" size={13} className="shrink-0" /> {t("workspace.tabs.untitled")}
                </span>
              )}
              {items.map((item, n) => (
                <Fragment key={item === "more" ? "more" : item}>
                  {n > 0 && chevron}
                  {item === "more" ? (
                    <DropdownMenu>
                      <DropdownTrigger asChild>
                        <button
                          aria-label={t("workspace.trail.more")}
                          className={cn(
                            "grid h-7 min-w-7 place-items-center rounded-[var(--radius-control)] px-1 hover:bg-white/5",
                            hidden.some((id) => visible.includes(id)) ? "text-fg" : "text-fg/45",
                          )}
                        >
                          <Icon name="ellipsis" size={14} />
                        </button>
                      </DropdownTrigger>
                      <DropdownContent align="start" className="w-60">
                        {hidden.map((id) => {
                          const doc = ws.docById.get(id);
                          return (
                            <DropdownItem key={id} icon={doc ? ws.docIcon(doc) : "file"} onSelect={() => scrollToColumn(id)}>
                              {doc ? titleOf(doc) : t("workspace.trail.world")}
                            </DropdownItem>
                          );
                        })}
                      </DropdownContent>
                    </DropdownMenu>
                  ) : (
                    segment(item, trail.indexOf(item))
                  )}
                </Fragment>
              ))}
            </span>
            <CloseTabButton tab={tab} />
          </TabShell>
        </div>
      </ContextTrigger>
      <ContextContent className="w-60">
        <TabMenuItems tab={tab} />
      </ContextContent>
    </ContextMenu>
  );
}

function TabMenuItems({ tab }: { tab: EditorTab }) {
  const tabs = useTabs();
  const t = useT();
  const at = tabs.tabs.findIndex((x) => x.id === tab.id);
  return (
    <>
      <ContextItem icon={tab.pinned ? "pin-off" : "pin"} onSelect={() => tabs.togglePin(tab.id)}>
        {tab.pinned ? t("workspace.tabs.unpin") : t("workspace.tabs.pin")}
      </ContextItem>
      <ContextItem icon="copy" onSelect={() => tabs.duplicateTab(tab.id)}>
        {t("workspace.tabs.duplicate")}
      </ContextItem>
      <ContextSeparator />
      <ContextItem icon="x" shortcut={tab.id === tabs.activeId ? TAB_KEYS.close : undefined} onSelect={() => tabs.closeTab(tab.id, { force: true })}>
        {t("workspace.tabs.close")}
      </ContextItem>
      <ContextItem icon="square-x" disabled={tabs.tabs.every((x) => x.id === tab.id || x.pinned)} onSelect={() => tabs.closeOthers(tab.id)}>
        {t("workspace.tabs.closeOthers")}
      </ContextItem>
      <ContextItem icon="arrow-right-to-line" disabled={!tabs.tabs.some((x, i) => i > at && !x.pinned)} onSelect={() => tabs.closeToRight(tab.id)}>
        {t("workspace.tabs.closeRight")}
      </ContextItem>
      <ContextSeparator />
      <ContextItem icon="rotate-ccw" shortcut={TAB_KEYS.reopen} disabled={!tabs.closed.length} onSelect={() => tabs.reopenClosed()}>
        {t("workspace.tabs.reopen")}
      </ContextItem>
    </>
  );
}

/**
 * Wraps the columns: drop a tab here to fold its trail into the active tab's trail.
 * An overlay takes over while a tab is dragged in, so the editors underneath don't see the drop.
 */
export function TabDropZone({ children }: { children: React.ReactNode }) {
  const tabs = useTabs();
  const t = useT();
  const [over, setOver] = useState(false);
  const accepts = (e: React.DragEvent) => e.dataTransfer.types.includes(TAB_MIME) && !!draggingTab && draggingTab !== tabs.activeId;

  useEffect(() => {
    if (!over) return;
    const reset = () => setOver(false);
    window.addEventListener("dragend", reset);
    window.addEventListener("drop", reset);
    return () => {
      window.removeEventListener("dragend", reset);
      window.removeEventListener("drop", reset);
    };
  }, [over]);

  return (
    <div className="relative min-h-0 flex-1" onDragEnterCapture={(e) => accepts(e) && setOver(true)}>
      {children}
      {over && (
        <div
          className="absolute inset-0 z-30 grid place-items-center rounded-xl border-2 border-dashed border-accent/60 bg-accent/10 backdrop-blur-[1px]"
          onDragOver={(e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
          }}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const id = e.dataTransfer.getData(TAB_MIME);
            if (id) tabs.mergeIntoActive(id);
          }}
        >
          <span className="panel-raised flex items-center gap-2 rounded-xl px-3 py-2 text-sm">
            <Icon name="columns-2" size={15} /> {t("workspace.tabs.dropBeside")}
          </span>
        </div>
      )}
    </div>
  );
}
