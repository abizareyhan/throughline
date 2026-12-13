import { Command } from "cmdk";
import { Dialog as D } from "radix-ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { Icon } from "~/components/ui/Icon";
import { Kbd } from "~/components/ui/Input";
import { StoryCommands } from "~/features/story/StoryCommands";
import { useT } from "~/i18n/react";
import { useDocTitle } from "./contentLang";
import { KIND_META, useWorkspace } from "./context";
import { usePanels } from "./panels";
import { TAB_KEYS, useTabs, useTabTitle } from "./tabs";
import { useTerms } from "./terms";
import { useCreateCard } from "./TypePicker";
import { useWorldSettings } from "./WorldSettingsPanel";

export const openCommandPalette = (query = "") => window.dispatchEvent(new CustomEvent("tl:command", { detail: query }));

interface Hit {
  id: string;
  title: string;
  titles?: Record<string, string> | null;
  kind: string;
  snippet: string;
}

/**
 * ⌘K — search every document (titles, aliases and full text) and run actions.
 * ↵ opens a result in the current tab, ⇧↵ in a new tab, ⌘↵ adds it to the trail.
 */
export function CommandPalette() {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const panels = usePanels();
  const tabs = useTabs();
  const tabTitle = useTabTitle();
  /** Modifiers of the key press / click that picked an item (cmdk's onSelect doesn't pass the event). */
  const mods = useRef({ shift: false, meta: false });
  const noteMods = (e: React.KeyboardEvent | React.PointerEvent) => void (mods.current = { shift: e.shiftKey, meta: e.metaKey || e.ctrlKey });
  const createCard = useCreateCard();
  const info = useWorldSettings();
  const tr = useT();
  const term = useTerms();
  const titleOf = useDocTitle();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [hits, setHits] = useState<Hit[]>([]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    const onOpen = (e: Event) => {
      setQ((e as CustomEvent).detail ?? "");
      setOpen(true);
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("tl:command", onOpen);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("tl:command", onOpen);
    };
  }, []);

  useEffect(() => {
    if (q.trim().length < 3) return setHits([]);
    const ctrl = new AbortController();
    const t = setTimeout(() => {
      fetch(`/api/worlds/${ws.world.id}/search?q=${encodeURIComponent(q)}`, { signal: ctrl.signal })
        .then((r) => r.json())
        .then((d) => setHits(d.results ?? []))
        .catch(() => {});
    }, 180);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [q, ws.world.id]);

  const run = (fn: () => void) => {
    setOpen(false);
    setQ("");
    fn();
  };

  const openDoc = (id: string) => {
    const { shift, meta } = mods.current;
    run(() => (shift ? tabs.openInNewTab(id) : meta ? panels.open(id) : panels.openRoot(id)));
  };

  const docs = useMemo(() => ws.docs.slice(0, 400), [ws.docs]);
  const hitIds = new Set(hits.map((h) => h.id));
  const make = (kind: string) => () => run(() => (kind === "card" ? createCard() : ws.createDoc(kind)));

  return (
    <D.Root open={open} onOpenChange={setOpen}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-black/40 animate-fade-in" />
        <D.Content className="fixed top-[14vh] left-1/2 z-50 w-[min(92vw,620px)] -translate-x-1/2 outline-none animate-pop" aria-describedby={undefined}>
          <D.Title className="sr-only">{tr("workspace.command.title")}</D.Title>
          <Command className="panel-raised overflow-hidden rounded-2xl text-fg shadow-2xl" loop onKeyDownCapture={noteMods} onPointerDownCapture={noteMods}>
            <div className="flex items-center gap-2 border-b border-line px-4">
              <Icon name="search" size={16} className="text-muted" />
              <Command.Input
                value={q}
                onValueChange={setQ}
                placeholder={tr("workspace.command.placeholder", { name: ws.world.name })}
                className="h-12 flex-1 bg-transparent text-[15px] outline-none placeholder:text-muted"
              />
              <Kbd>esc</Kbd>
            </div>
            <Command.List className="max-h-[56vh] overflow-y-auto p-2 scrollbar-thin [&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:py-1.5 [&_[cmdk-group-heading]]:text-[11px] [&_[cmdk-group-heading]]:text-muted [&_[cmdk-group-heading]]:uppercase">
              <Command.Empty className="py-8 text-center text-sm text-muted">{tr("workspace.command.empty")}</Command.Empty>
              <Command.Group heading={tr("workspace.command.documents")}>
                {docs.map((d) => (
                  <Command.Item
                    key={d.id}
                    value={`${titleOf(d)} ${d.title} ${d.aliases.join(" ")} ${d.id}`}
                    onSelect={() => openDoc(d.id)}
                    className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10"
                  >
                    <Icon name={ws.docIcon(d)} size={15} style={{ color: ws.docColor(d) }} />
                    <span className="flex-1 truncate">{titleOf(d)}</span>
                    <span className="text-[11px] text-muted">{d.kind === "card" ? ws.typeById.get(d.typeId ?? "")?.name : term.kindLabel(d.kind)}</span>
                  </Command.Item>
                ))}
              </Command.Group>
              {hits.length > 0 && (
                <Command.Group heading={tr("workspace.command.inText")}>
                  {hits
                    .filter((h) => hitIds.has(h.id))
                    .map((h) => (
                      <Command.Item
                        key={`t-${h.id}`}
                        value={`${q} text ${h.id}`}
                        onSelect={() => openDoc(h.id)}
                        className="flex flex-col items-start gap-0.5 rounded-lg px-2 py-2 text-sm data-[selected=true]:bg-white/10"
                      >
                        <span>{titleOf(h)}</span>
                        <span className="line-clamp-1 text-xs text-muted">{h.snippet.replace(/[«»]/g, "")}</span>
                      </Command.Item>
                    ))}
                </Command.Group>
              )}
              {tabs.tabs.length > 1 && (
                <Command.Group heading={tr("workspace.command.tabs")}>
                  {tabs.tabs.map((tab, i) => {
                    const last = ws.docById.get(tab.columns.at(-1) ?? "");
                    const key = i < 8 ? i + 1 : i === tabs.tabs.length - 1 ? 9 : null;
                    return (
                      <Command.Item
                        key={`tab-${tab.id}`}
                        value={`tab ${tabTitle(tab)} ${tab.id}`}
                        onSelect={() => run(() => tabs.switchTo(tab.id))}
                        className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10"
                      >
                        <Icon name={tab.pinned ? "pin" : last ? ws.docIcon(last) : "panel-top"} size={15} style={{ color: !tab.pinned && last ? ws.docColor(last) : undefined }} />
                        <span className="flex-1 truncate">{tabTitle(tab)}</span>
                        {tab.id === tabs.activeId ? <Icon name="check" size={13} className="text-muted" /> : key && <span className="text-[11px] text-muted">⌥ {key}</span>}
                      </Command.Item>
                    );
                  })}
                </Command.Group>
              )}
              <Command.Group heading={tr("workspace.command.tabActions")}>
                <Command.Item value={`tab new ${tr("workspace.tabs.new")}`} onSelect={() => run(() => tabs.newTab())} className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10">
                  <Icon name="plus" size={15} /> <span className="flex-1">{tr("workspace.tabs.new")}</span>
                  <span className="text-[11px] text-muted">{TAB_KEYS.new}</span>
                </Command.Item>
                {tabs.closed.length > 0 && (
                  <Command.Item value={`tab reopen ${tr("workspace.tabs.reopen")}`} onSelect={() => run(() => tabs.reopenClosed())} className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10">
                    <Icon name="rotate-ccw" size={15} /> <span className="flex-1">{tr("workspace.tabs.reopen")}</span>
                    <span className="text-[11px] text-muted">{TAB_KEYS.reopen}</span>
                  </Command.Item>
                )}
                {tabs.tabs.length > 1 && (
                  <Command.Item value={`tab close ${tr("workspace.tabs.close")}`} onSelect={() => run(() => tabs.closeTab(tabs.activeId, { force: true }))} className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10">
                    <Icon name="x" size={15} /> <span className="flex-1">{tr("workspace.tabs.close")}</span>
                    <span className="text-[11px] text-muted">{TAB_KEYS.close}</span>
                  </Command.Item>
                )}
              </Command.Group>
              <Command.Group heading={tr("common.create")}>
                {ws.canEdit &&
                  ["card", "map", "canvas", "timeline", "tree", "note"].map((k) => (
                    <Command.Item key={k} value={`new ${KIND_META[k].label} ${tr("workspace.newKind", { kind: term.kindLabel(k) })}`} onSelect={make(k)} className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10">
                      <Icon name={KIND_META[k].icon} size={15} /> {tr("workspace.newKind", { kind: term.kindLabel(k) })}
                    </Command.Item>
                  ))}
              </Command.Group>
              <StoryCommands run={run} />
              <Command.Group heading={tr("workspace.command.goTo")}>
                {[
                  { label: tr("workspace.home"), icon: "house", to: ws.base },
                  { label: tr("workspace.worldEditor"), icon: "globe", to: `${ws.base}/editor` },
                  { label: "Manuscript", icon: "pen-line", to: `${ws.base}/manuscript` },
                  { label: tr("workspace.tools"), icon: "wrench", to: `${ws.base}/tools` },
                  { label: tr("workspace.wiki"), icon: "book-open-text", to: `${ws.base}/wiki` },
                  { label: tr("workspace.allWorlds"), icon: "layout-grid", to: "/worlds" },
                ].map((g) => (
                  <Command.Item key={g.to} value={`go ${g.label}`} onSelect={() => run(() => navigate(g.to))} className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10">
                    <Icon name={g.icon} size={15} /> {g.label}
                  </Command.Item>
                ))}
                {[
                  { label: tr("workspace.worldSettings"), icon: "globe", key: "general" as const },
                  { label: tr("workspace.command.typesTemplates"), icon: "tag", key: "types" as const },
                  { label: tr("workspace.command.theme"), icon: "palette", key: "theme" as const },
                  { label: tr("workspace.command.import"), icon: "file-down", key: "import" as const },
                  { label: tr("workspace.command.exportWorld"), icon: "download", key: "export" as const },
                  { label: tr("workspace.command.archive"), icon: "archive", key: "archive" as const },
                ].map((g) => (
                  <Command.Item key={g.key} value={`settings ${g.label}`} onSelect={() => run(() => info.open(g.key))} className="flex h-9 items-center gap-2.5 rounded-lg px-2 text-sm data-[selected=true]:bg-white/10">
                    <Icon name={g.icon} size={15} /> {g.label}
                  </Command.Item>
                ))}
              </Command.Group>
            </Command.List>
            <div className="flex items-center gap-3 border-t border-line px-4 py-2 text-[11px] text-muted">
              <span><Kbd>↵</Kbd> {tr("workspace.command.hintOpen")}</span>
              <span><Kbd>⇧ ↵</Kbd> {tr("workspace.openInNewTab")}</span>
              <span><Kbd>⌘ ↵</Kbd> {tr("workspace.openBeside")}</span>
            </div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
