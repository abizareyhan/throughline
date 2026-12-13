// "@" card mention suggestion for Manuscript editors (TipTap Mention + Suggestion, React popup).
import { ReactRenderer } from "@tiptap/react";
import type { SuggestionKeyDownProps, SuggestionOptions, SuggestionProps } from "@tiptap/suggestion";
import { forwardRef, useEffect, useImperativeHandle, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";

export interface CardItem {
  id: string;
  label: string;
  icon: string;
  color: string;
  hint?: string;
  create?: boolean;
}

export interface CardSource {
  search: (query: string) => CardItem[];
  /** Create a card titled `title`; resolves to its id. */
  create?: (title: string) => Promise<string | null>;
}

interface ListProps {
  items: CardItem[];
  query: string;
  command: (item: CardItem) => void;
}
interface ListHandle {
  onKeyDown: (p: SuggestionKeyDownProps) => boolean;
}

const MentionList = forwardRef<ListHandle, ListProps>(function MentionList({ items, query, command }, ref) {
  const [idx, setIdx] = useState(0);
  useEffect(() => setIdx(0), [items]);
  useImperativeHandle(
    ref,
    () => ({
      onKeyDown: ({ event }) => {
        if (!items.length) return false;
        if (event.key === "ArrowDown") return setIdx((i) => (i + 1) % items.length), true;
        if (event.key === "ArrowUp") return setIdx((i) => (i - 1 + items.length) % items.length), true;
        if (event.key === "Enter" || event.key === "Tab") return command(items[idx]), true;
        return false;
      },
    }),
    [items, idx, command],
  );
  return (
    <div className="panel-raised manuscript-suggest w-64 rounded-xl p-1 text-sm text-fg shadow-2xl animate-pop">
      {items.length ? (
        items.map((it, i) => (
          <button
            key={it.id + i}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              command(it);
            }}
            onMouseEnter={() => setIdx(i)}
            className={cn("flex h-8 w-full items-center gap-2 rounded-lg px-2 text-left", i === idx ? "bg-white/10" : "hover:bg-white/5")}
          >
            <Icon name={it.icon} size={14} style={it.color ? { color: it.color } : undefined} className={it.create ? "text-accent" : undefined} />
            <span className="flex-1 truncate">{it.create ? `Create card “${it.label}”` : it.label}</span>
            {it.hint && <span className="text-[11px] text-muted">{it.hint}</span>}
          </button>
        ))
      ) : (
        <div className="px-2 py-1.5 text-xs text-muted">{query ? "No cards match." : "Type a card name…"}</div>
      )}
    </div>
  );
});

export function cardSuggestion(source: CardSource): Omit<SuggestionOptions<CardItem, CardItem>, "editor"> {
  return {
    char: "@",
    allowSpaces: true,
    items: ({ query }) => source.search(query),
    command: ({ editor, range, props }) => {
      if (props.create) {
        editor.chain().focus().deleteRange(range).run();
        source.create?.(props.label).then((id) => {
          if (id) editor.chain().focus().insertContent([{ type: "mention", attrs: { id, label: props.label } }, { type: "text", text: " " }]).run();
        });
        return;
      }
      const after = editor.view.state.selection.$to.nodeAfter;
      if (after?.text?.startsWith(" ")) range.to += 1;
      editor
        .chain()
        .focus()
        .insertContentAt(range, [{ type: "mention", attrs: { id: props.id, label: props.label } }, { type: "text", text: " " }])
        .run();
    },
    render: () => {
      let component: ReactRenderer<ListHandle, ListProps> | null = null;
      let unmount: (() => void) | undefined;
      const toProps = (p: SuggestionProps<CardItem, CardItem>): ListProps => ({ items: p.items, query: p.query, command: p.command });
      return {
        onStart: (p) => {
          component = new ReactRenderer(MentionList, { props: toProps(p), editor: p.editor });
          unmount = p.mount(component.element as HTMLElement);
        },
        onUpdate: (p) => component?.updateProps(toProps(p)),
        onKeyDown: (p) => (p.event.key === "Escape" ? false : (component?.ref?.onKeyDown(p) ?? false)),
        onExit: () => {
          unmount?.();
          component?.destroy();
          component = null;
        },
      };
    },
  };
}
