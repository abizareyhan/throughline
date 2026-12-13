import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownSeparator, DropdownTrigger } from "~/components/ui/Overlay";
import { useT } from "~/i18n/react";
import { useDocTitle } from "./contentLang";
import { useWorkspace } from "./context";
import { panelIdsFromUrl, panelsHref, pushColumn } from "./panels";
import { useTabs } from "./tabs";

interface LinkTarget {
  /** In-app URL the link points at (null → the card's editor URL). */
  href: string | null;
  docId: string | null;
}

/** Areas that route their own card links (e.g. Manuscript opens cards in its side panel). */
const LOCAL_SCOPE = ".manuscript-page, [data-local-links]";

/**
 * Resolve the in-app link under the pointer: card mentions / auto-links (`data-card-id`)
 * or any `<a href>` into this world. External links and `target=_blank` are left alone.
 */
function resolveLink(target: EventTarget | null, base: string): LinkTarget | null {
  const el = target as Element | null;
  if (!el?.closest) return null;
  const card = el.closest<HTMLElement>("[data-card-id]");
  const a = el.closest<HTMLAnchorElement>("a[href]");
  if (card && (!a || a === card || a.contains(card))) return { href: null, docId: card.dataset.cardId ?? null };
  if (!a || (a.target && a.target !== "_self")) return null;
  const raw = a.getAttribute("href")!;
  if (raw.startsWith("#card-")) return { href: null, docId: raw.slice("#card-".length) };
  let url: URL;
  try {
    url = new URL(raw, window.location.href);
  } catch {
    return null;
  }
  if (url.origin !== window.location.origin || !url.pathname.startsWith(base)) return null;
  const rest = url.pathname.slice(base.length);
  const docId = rest.match(/^\/editor\/([^/?]+)/)?.[1] ?? (rest.startsWith("/wiki") ? url.searchParams.get("page") : null);
  return { href: url.pathname + url.search, docId };
}

/**
 * Workspace-wide link behaviour, so every card link works the same everywhere:
 * - click an @mention → open the card (TipTap renders them as `#card-…` anchors);
 * - ⌘/Ctrl-click → open beside; Shift-click → open in a new workspace tab (not a browser tab),
 *   middle-click → the same, in the background;
 * - right-click → Open / Open beside / Open in new tab / Open in new window / wiki / Copy link.
 * Elements with their own context menu (sidebar rows, canvas nodes…) keep it — they preventDefault first.
 */
export function LinkLayer() {
  const ws = useWorkspace();
  const tabs = useTabs();
  const navigate = useNavigate();
  const tr = useT();
  const titleOf = useDocTitle();
  const [menu, setMenu] = useState<(LinkTarget & { x: number; y: number }) | null>(null);

  const hrefOf = (t: LinkTarget) => t.href ?? (t.docId ? ws.docHref(t.docId) : null);
  const exists = (t: LinkTarget) => !t.docId || t.href || ws.docById.has(t.docId);
  /** Workspace tabs hold editor trails; wiki pages and other in-app links open a browser window. */
  const tabbable = (t: LinkTarget) => !!t.docId && !t.href?.startsWith(`${ws.base}/wiki`);

  const actions = {
    open: (t: LinkTarget) => {
      const href = hrefOf(t);
      if (href) navigate(href);
    },
    beside: (t: LinkTarget) => {
      if (!t.docId) return actions.open(t);
      const ids = panelIdsFromUrl(ws.base, window.location.pathname, window.location.search);
      navigate(panelsHref(ws.base, pushColumn(ids, t.docId), tabs.activeId));
    },
    tab: (t: LinkTarget, background = false) => {
      if (tabbable(t)) tabs.openInNewTab(t.docId!, { background });
      else actions.window(t);
    },
    window: (t: LinkTarget) => {
      const href = hrefOf(t);
      if (href) window.open(href, "_blank", "noopener");
    },
  };
  const live = useRef({ ws, actions, exists, tr });
  live.current = { ws, actions, exists, tr };

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return;
      const { ws, actions, exists } = live.current;
      const mention = (e.target as Element | null)?.closest?.("a[data-card-id]");
      const modified = e.metaKey || e.ctrlKey || e.shiftKey;
      // Plain clicks on normal <Link>s are already routed by React Router; we only take
      // mentions (hash anchors) and modified clicks (which would otherwise open browser tabs).
      if (!mention && !modified) return;
      // If plain click on a mention inside an active editor, let the editor handle editing!
      if (!modified && mention && (e.target as Element).closest(".tl-editing, .lf-editing, [contenteditable='true']")) return;
      const t = resolveLink(e.target, ws.base);
      if (!t) return;
      e.preventDefault();
      if ((e.target as Element).closest(LOCAL_SCOPE)) return;
      if (!exists(t)) return void toast(live.current.tr("workspace.link.missing"));
      if (e.shiftKey) actions.tab(t);
      else if (e.metaKey || e.ctrlKey) actions.beside(t);
      else actions.open(t);
    };
    const onMouseDown = (e: MouseEvent) => {
      // Stop the middle-button autoscroll cursor on links.
      if (e.button === 1 && resolveLink(e.target, live.current.ws.base)) e.preventDefault();
    };
    const onAuxClick = (e: MouseEvent) => {
      if (e.button !== 1 || e.defaultPrevented) return;
      const t = resolveLink(e.target, live.current.ws.base);
      if (!t) return;
      e.preventDefault();
      if (live.current.exists(t)) live.current.actions.tab(t, true);
    };
    const onContextMenu = (e: MouseEvent) => {
      // Shift + right-click keeps the browser's own menu.
      if (e.defaultPrevented || e.shiftKey) return;
      const t = resolveLink(e.target, live.current.ws.base);
      if (!t || !live.current.exists(t)) return;
      e.preventDefault();
      setMenu({ ...t, x: e.clientX, y: e.clientY });
    };
    document.addEventListener("click", onClick);
    document.addEventListener("mousedown", onMouseDown);
    document.addEventListener("auxclick", onAuxClick);
    document.addEventListener("contextmenu", onContextMenu);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("mousedown", onMouseDown);
      document.removeEventListener("auxclick", onAuxClick);
      document.removeEventListener("contextmenu", onContextMenu);
    };
  }, []);

  const doc = menu?.docId ? ws.docById.get(menu.docId) : undefined;
  const href = menu ? hrefOf(menu) : null;
  const inWiki = !!menu?.href?.startsWith(`${ws.base}/wiki`);

  return (
    <DropdownMenu open={!!menu} onOpenChange={(o) => !o && setMenu(null)}>
      <DropdownTrigger asChild>
        <span aria-hidden className="pointer-events-none fixed h-0 w-0" style={{ left: menu?.x ?? 0, top: menu?.y ?? 0 }} />
      </DropdownTrigger>
      <DropdownContent align="start" side="bottom" sideOffset={2} className="w-60" onCloseAutoFocus={(e) => e.preventDefault()}>
        {doc && (
          <DropdownLabel>
            <span className="flex items-center gap-1.5 normal-case">
              <Icon name={ws.docIcon(doc)} size={12} style={{ color: ws.docColor(doc) }} />
              <span className="truncate">{titleOf(doc)}</span>
            </span>
          </DropdownLabel>
        )}
        <DropdownItem icon="file-symlink" onSelect={() => menu && actions.open(menu)}>
          {tr("common.open")}
        </DropdownItem>
        {menu?.docId && !inWiki && (
          <DropdownItem icon="columns-2" shortcut={tr("workspace.cmdClick")} onSelect={() => actions.beside(menu)}>
            {tr("workspace.openBeside")}
          </DropdownItem>
        )}
        {menu && tabbable(menu) && (
          <DropdownItem icon="panel-top-open" shortcut={tr("workspace.shiftClick")} onSelect={() => actions.tab(menu)}>
            {tr("workspace.openInNewTab")}
          </DropdownItem>
        )}
        <DropdownItem icon="app-window" onSelect={() => menu && actions.window(menu)}>
          {tr("workspace.openInNewWindow")}
        </DropdownItem>
        {menu?.docId && doc && (
          <>
            <DropdownSeparator />
            {inWiki ? (
              <DropdownItem icon="pencil" onSelect={() => navigate(ws.docHref(doc.id))}>
                {tr("workspace.link.editInEditor")}
              </DropdownItem>
            ) : (
              <DropdownItem icon="book-open-text" onSelect={() => navigate(`${ws.base}/wiki?page=${encodeURIComponent(doc.id)}`)}>
                {tr("workspace.link.viewInWiki")}
              </DropdownItem>
            )}
          </>
        )}
        <DropdownSeparator />
        <DropdownItem
          icon="link"
          onSelect={() => {
            if (!href) return;
            void navigator.clipboard.writeText(`${window.location.origin}${href}`);
            toast.success(tr("workspace.linkCopied"));
          }}
        >
          {tr("common.copyLink")}
        </DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );
}
