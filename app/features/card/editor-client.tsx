// Client-only TipTap extensions: slash menu, card mentions, auto-links, entity suggestions.
import { Extension, type Editor, type Range } from "@tiptap/core";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { ReactRenderer } from "@tiptap/react";
import Suggestion, { type SuggestionProps } from "@tiptap/suggestion";
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import type { buildNameMatcher } from "~/lib/derive";

export interface MenuItem {
  id: string;
  title: string;
  subtitle?: string;
  icon: string;
  group?: string;
  color?: string;
  coverUrl?: string | null;
  run: (editor: Editor, range: Range) => void;
}

export interface MenuHandle {
  onKeyDown: (e: KeyboardEvent) => boolean;
}

/** Keyboard-navigable popup list used by `/` and `@`. */
export const SuggestionMenu = forwardRef<MenuHandle, { items: MenuItem[]; command: (item: MenuItem) => void; emptyText?: string }>(function SuggestionMenu(
  { items, command, emptyText = "No results" },
  ref,
) {
  const [index, setIndex] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  useEffect(() => setIndex(0), [items]);
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${index}"]`)?.scrollIntoView({ block: "nearest" });
  }, [index]);
  useImperativeHandle(ref, () => ({
    onKeyDown: (e) => {
      if (!items.length) return false;
      if (e.key === "ArrowDown") return setIndex((i) => (i + 1) % items.length), true;
      if (e.key === "ArrowUp") return setIndex((i) => (i - 1 + items.length) % items.length), true;
      if (e.key === "Enter" || e.key === "Tab") return command(items[index]), true;
      return false;
    },
  }));
  let lastGroup: string | undefined;
  return (
    <div ref={listRef} className="panel-raised max-h-80 w-72 overflow-y-auto rounded-xl p-1 text-fg shadow-2xl scrollbar-thin animate-pop">
      {items.length === 0 && <div className="px-3 py-2 text-sm text-muted">{emptyText}</div>}
      {items.map((item, i) => {
        const header = item.group && item.group !== lastGroup ? item.group : null;
        lastGroup = item.group;
        return (
          <div key={item.id}>
            {header && <div className="px-2 pt-2 pb-1 text-[10px] font-semibold tracking-wider text-muted uppercase">{header}</div>}
            <button
              data-index={i}
              onMouseEnter={() => setIndex(i)}
              onMouseDown={(e) => {
                e.preventDefault();
                command(item);
              }}
              className={cn("flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left", i === index && "bg-white/10")}
            >
              {item.coverUrl ? (
                <img src={item.coverUrl} alt="" className="h-7 w-7 shrink-0 rounded-md object-cover" />
              ) : (
                <span className="grid h-7 w-7 shrink-0 place-items-center rounded-md bg-black/40">
                  <Icon name={item.icon} size={15} style={item.color ? { color: item.color } : undefined} />
                </span>
              )}
              <span className="min-w-0">
                <span className="block truncate text-[13px] font-medium">{item.title}</span>
                {item.subtitle && <span className="block truncate text-[11px] text-muted">{item.subtitle}</span>}
              </span>
            </button>
          </div>
        );
      })}
    </div>
  );
});

/** Render a React popup for a TipTap suggestion, positioned at the caret. */
export function reactSuggestionRender(extra: Record<string, unknown> = {}) {
  return () => {
    let renderer: ReactRenderer<MenuHandle> | null = null;
    let host: HTMLDivElement | null = null;
    const place = (props: SuggestionProps<MenuItem>) => {
      const rect = props.clientRect?.();
      if (!rect || !host) return;
      host.style.left = `${Math.min(rect.left, window.innerWidth - 300)}px`;
      const below = rect.bottom + 330 < window.innerHeight;
      host.style.top = below ? `${rect.bottom + 6}px` : `${rect.top - 6}px`;
      host.style.transform = below ? "" : "translateY(-100%)";
    };
    const cleanup = () => {
      renderer?.destroy();
      host?.remove();
      renderer = null;
      host = null;
    };
    return {
      onStart: (props: SuggestionProps<MenuItem>) => {
        renderer = new ReactRenderer(SuggestionMenu, { props: { ...props, ...extra }, editor: props.editor });
        host = document.createElement("div");
        host.style.position = "fixed";
        host.style.zIndex = "80";
        host.appendChild(renderer.element);
        document.body.appendChild(host);
        place(props);
      },
      onUpdate: (props: SuggestionProps<MenuItem>) => {
        renderer?.updateProps({ ...props, ...extra });
        place(props);
      },
      onKeyDown: (props: { event: KeyboardEvent }) => {
        if (props.event.key === "Escape") {
          cleanup();
          return true;
        }
        return renderer?.ref?.onKeyDown(props.event) ?? false;
      },
      onExit: cleanup,
    };
  };
}

/** `/` command menu. Items come from a getter so they can depend on React state. */
export const SlashCommand = Extension.create<{ getItems: (query: string, editor: Editor) => MenuItem[] }>({
  name: "slashCommand",
  addOptions() {
    return { getItems: () => [] };
  },
  addProseMirrorPlugins() {
    return [
      Suggestion<MenuItem>({
        editor: this.editor,
        char: "/",
        pluginKey: new PluginKey("slashCommand"),
        allowSpaces: false,
        items: ({ query, editor }) => this.options.getItems(query, editor),
        command: ({ editor, range, props }) => props.run(editor, range),
        render: reactSuggestionRender({ emptyText: "No matching blocks" }),
      }),
    ];
  },
});

export const AUTOLINK_KEY = new PluginKey<DecorationSet>("autoLink");
export const ENTITY_KEY = new PluginKey<DecorationSet>("entityHints");

type Matcher = ReturnType<typeof buildNameMatcher>;

/**
 * Highlights existing card names/aliases (auto-links) and detected entities.
 * Cmd/Ctrl-click (or any click when read-only) on a link opens the card.
 */
export const LoreHighlights = Extension.create<{
  getMatcher: () => Matcher | null;
  getEntities: () => string[];
  onOpenCard: (id: string, e: MouseEvent) => void;
  onEntity: (name: string, rect: DOMRect) => void;
}>({
  name: "loreHighlights",
  addOptions() {
    return { getMatcher: () => null, getEntities: () => [], onOpenCard: () => {}, onEntity: () => {} };
  },
  addProseMirrorPlugins() {
    const opts = this.options;
    const buildLinks = (doc: any) => {
      const m = opts.getMatcher();
      if (!m) return DecorationSet.empty;
      const decos: Decoration[] = [];
      doc.descendants((node: any, pos: number) => {
        if (!node.isText || node.marks.some((mk: any) => mk.type.name === "link")) return;
        for (const r of m.ranges(node.text)) decos.push(Decoration.inline(pos + r.from, pos + r.to, { class: "tl-autolink", "data-card-id": r.id }));
      });
      return DecorationSet.create(doc, decos);
    };
    const buildEntities = (doc: any) => {
      const names = opts.getEntities();
      if (!names.length) return DecorationSet.empty;
      const re = new RegExp(`(?<![\\p{L}\\p{N}])(${names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|")})(?![\\p{L}\\p{N}])`, "gu");
      const decos: Decoration[] = [];
      doc.descendants((node: any, pos: number) => {
        if (!node.isText) return;
        for (const match of (node.text as string).matchAll(re))
          decos.push(Decoration.inline(pos + match.index!, pos + match.index! + match[1].length, { class: "tl-entity-suggestion", "data-entity": match[1] }));
      });
      return DecorationSet.create(doc, decos);
    };
    // Only auto-links: explicit @mentions are routed workspace-wide by LinkLayer.
    const findCard = (target: EventTarget | null) => (target as HTMLElement | null)?.closest?.(".tl-autolink[data-card-id]") as HTMLElement | null;
    return [
      new Plugin({
        key: AUTOLINK_KEY,
        state: {
          init: (_, { doc }) => buildLinks(doc),
          apply: (tr, old) => (tr.docChanged || tr.getMeta(AUTOLINK_KEY) ? buildLinks(tr.doc) : old.map(tr.mapping, tr.doc)),
        },
        props: {
          decorations: (state) => AUTOLINK_KEY.getState(state),
          handleDOMEvents: {
            mousedown: (view, event) => {
              const el = findCard(event.target);
              if (el && (event.metaKey || event.ctrlKey || !view.editable)) {
                event.preventDefault();
                opts.onOpenCard(el.dataset.cardId!, event);
                return true;
              }
              return false;
            },
          },
        },
      }),
      new Plugin({
        key: ENTITY_KEY,
        state: {
          init: (_, { doc }) => buildEntities(doc),
          apply: (tr, old) => (tr.docChanged || tr.getMeta(ENTITY_KEY) ? buildEntities(tr.doc) : old.map(tr.mapping, tr.doc)),
        },
        props: {
          decorations: (state) => ENTITY_KEY.getState(state),
          handleDOMEvents: {
            click: (_view, event) => {
              const el = (event.target as HTMLElement | null)?.closest?.("[data-entity]") as HTMLElement | null;
              if (!el) return false;
              opts.onEntity(el.dataset.entity!, el.getBoundingClientRect());
              return false;
            },
          },
        },
      }),
    ];
  },
});

/** Re-run highlight decorations (after the card list or entity list changes). */
export function refreshHighlights(editor: Editor | null) {
  if (!editor || editor.isDestroyed) return;
  editor.view.dispatch(editor.state.tr.setMeta(AUTOLINK_KEY, true).setMeta(ENTITY_KEY, true));
}
