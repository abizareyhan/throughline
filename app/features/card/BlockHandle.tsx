// Notion-style handle beside every top-level block of a rich-text editor: "+" opens the / menu on a new
// line below (⌥-click: above), the grip drags the block or, clicked, opens its menu.
import type { Editor } from "@tiptap/core";
import type { Node as PMNode } from "@tiptap/pm/model";
import { NodeSelection, Selection, TextSelection } from "@tiptap/pm/state";
import { useEffect, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownSub, DropdownSubContent, DropdownSubTrigger, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";

interface Hovered {
  /** Position before the top-level node. */
  pos: number;
  node: PMNode;
  /** Offset from the container's top, aligned with the block's first line. */
  top: number;
}

const TEXTBLOCK_TURN_INTO = [
  { id: "p", icon: "pilcrow" },
  { id: "h1", icon: "heading-1" },
  { id: "h2", icon: "heading-2" },
  { id: "h3", icon: "heading-3" },
  { id: "ul", icon: "list" },
  { id: "ol", icon: "list-ordered" },
  { id: "bq", icon: "text-quote" },
] as const;

/** The top-level node (and its position) whose DOM row contains `y`. */
function blockAt(editor: Editor, y: number): { pos: number; node: PMNode; dom: HTMLElement } | null {
  const view = editor.view;
  const children = Array.from(view.dom.children) as HTMLElement[];
  let pos = 0;
  let best: { pos: number; node: PMNode; dom: HTMLElement } | null = null;
  const doc = view.state.doc;
  for (let i = 0; i < doc.childCount; i++) {
    const node = doc.child(i);
    const dom = view.nodeDOM(pos) as HTMLElement | null;
    if (dom && dom.nodeType === 1 && children.includes(dom)) {
      const r = dom.getBoundingClientRect();
      // Rows own the gap above them, so the handle never flickers away between blocks.
      if (y >= r.top - 12 && y <= r.bottom + 4) best = { pos, node, dom };
      if (r.top > y) break;
    }
    pos += node.nodeSize;
  }
  return best;
}

/** First-line offset: text blocks centre on their first line, nodes on their top edge. */
function firstLineOffset(dom: HTMLElement, node: PMNode) {
  if (!node.isTextblock && node.type.name !== "bulletList" && node.type.name !== "orderedList" && node.type.name !== "blockquote") return 2;
  const lh = parseFloat(getComputedStyle(node.isTextblock ? dom : (dom.querySelector("p, h1, h2, h3") as HTMLElement) ?? dom).lineHeight);
  return Number.isFinite(lh) ? Math.max(0, lh / 2 - 12) : 2;
}

export function BlockHandle({ editor, container }: { editor: Editor; container: React.RefObject<HTMLElement | null> }) {
  const tr = useT();
  const [hovered, setHovered] = useState<Hovered | null>(null);
  const [menu, setMenu] = useState(false);
  const frozen = useRef(false);
  frozen.current = menu;

  useEffect(() => {
    const root = container.current;
    if (!root) return;
    const onMove = (e: MouseEvent) => {
      if (frozen.current || editor.view.dragging) return;
      const hit = blockAt(editor, e.clientY);
      if (!hit) return setHovered(null);
      const top = hit.dom.getBoundingClientRect().top - root.getBoundingClientRect().top + firstLineOffset(hit.dom, hit.node);
      setHovered((h) => (h && h.pos === hit.pos && h.node === hit.node && h.top === top ? h : { pos: hit.pos, node: hit.node, top }));
    };
    const onLeave = () => !frozen.current && setHovered(null);
    root.addEventListener("mousemove", onMove);
    root.addEventListener("mouseleave", onLeave);
    // Typing hides the handle (like Notion); moving the mouse brings it back.
    const onKey = () => !frozen.current && setHovered(null);
    editor.view.dom.addEventListener("keydown", onKey);
    return () => {
      root.removeEventListener("mousemove", onMove);
      root.removeEventListener("mouseleave", onLeave);
      editor.view.dom.removeEventListener("keydown", onKey);
    };
  }, [editor, container]);

  // The document changed under us (remote edit, our own action): drop a stale target.
  useEffect(() => {
    const onUpdate = () => {
      if (frozen.current) return;
      setHovered((h) => (h && editor.state.doc.nodeAt(h.pos) !== h.node ? null : h));
    };
    editor.on("update", onUpdate);
    return () => {
      editor.off("update", onUpdate);
    };
  }, [editor]);

  if (!hovered || !editor.isEditable) return null;
  const { pos, node } = hovered;
  const end = pos + node.nodeSize;
  const isText = node.isTextblock || ["bulletList", "orderedList", "blockquote"].includes(node.type.name);
  const doc = editor.state.doc;
  const index = doc.resolve(pos).index(0);

  /** Insert an empty line below (or above) and open the / menu on it. */
  const plus = (above: boolean) => {
    const emptyPara = node.type.name === "paragraph" && node.content.size === 0;
    if (emptyPara) {
      editor.chain().focus().setTextSelection(pos + 1).insertContent("/").run();
      return;
    }
    const at = above ? pos : end;
    editor.chain().focus().insertContentAt(at, { type: "paragraph" }).setTextSelection(at + 1).insertContent("/").run();
  };

  const select = () => editor.view.dispatch(editor.state.tr.setSelection(NodeSelection.create(editor.state.doc, pos)));

  const move = (dir: -1 | 1) => {
    const j = index + dir;
    if (j < 0 || j >= doc.childCount) return;
    const other = doc.child(j);
    const trx = editor.state.tr;
    if (dir === -1) {
      const otherPos = pos - other.nodeSize;
      trx.delete(pos, end).insert(otherPos, node);
      trx.setSelection(NodeSelection.create(trx.doc, otherPos));
    } else {
      trx.insert(end + other.nodeSize, node).delete(pos, end);
      trx.setSelection(NodeSelection.create(trx.doc, pos + other.nodeSize));
    }
    editor.view.dispatch(trx.scrollIntoView());
    editor.commands.focus();
  };

  const turnInto = (id: (typeof TEXTBLOCK_TURN_INTO)[number]["id"]) => {
    editor.view.dispatch(editor.state.tr.setSelection(TextSelection.near(editor.state.doc.resolve(pos + 1))));
    const chain = editor.chain().focus();
    if (id === "p") chain.setParagraph().run();
    else if (id === "h1" || id === "h2" || id === "h3") chain.setHeading({ level: Number(id[1]) as 1 | 2 | 3 }).run();
    else if (id === "ul") chain.toggleBulletList().run();
    else if (id === "ol") chain.toggleOrderedList().run();
    else chain.toggleBlockquote().run();
  };

  const hidden = !!node.attrs.hidden;
  const canHide = "hidden" in node.attrs;
  const btn = "grid h-6 w-6 place-items-center rounded-md text-muted/70 transition hover:bg-white/10 hover:text-fg";

  return (
    <div className="absolute left-0 z-20 hidden items-center gap-0.5 @md:flex" style={{ top: hovered.top }} contentEditable={false}>
      <Tooltip content={tr("card.handle.add")} side="bottom">
        <button type="button" aria-label={tr("card.handle.add")} className={btn} onMouseDown={(e) => e.preventDefault()} onClick={(e) => plus(e.altKey)}>
          <Icon name="plus" size={16} />
        </button>
      </Tooltip>
      <DropdownMenu
        open={menu}
        onOpenChange={(o) => {
          setMenu(o);
          if (!o) editor.commands.focus();
        }}
      >
        <Tooltip content={tr("card.handle.grip")} side="bottom">
          <button
            type="button"
            draggable
            aria-label={tr("card.handle.grip")}
            className={cn(btn, "relative w-5 cursor-grab active:cursor-grabbing")}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={() => {
              select();
              setMenu(true);
            }}
            onDragStart={(e) => {
              select();
              const sel = editor.state.selection as NodeSelection;
              const slice = sel.content();
              const dom = editor.view.nodeDOM(pos) as HTMLElement | null;
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.clearData();
              e.dataTransfer.setData("text/plain", node.textContent);
              if (dom) e.dataTransfer.setDragImage(dom, 0, 0);
              // ProseMirror moves the slice on drop (and shows the drop cursor while dragging).
              editor.view.dragging = { slice, move: true, node: sel } as typeof editor.view.dragging;
            }}
            onDragEnd={() => setHovered(null)}
          >
            <Icon name="grip-vertical" size={16} />
            <DropdownTrigger asChild>
              <span aria-hidden className="pointer-events-none absolute inset-0" />
            </DropdownTrigger>
          </button>
        </Tooltip>
        <DropdownContent side="bottom" align="start" className="w-56">
          {isText && (
            <DropdownSub>
              <DropdownSubTrigger icon="repeat">{tr("card.handle.turnInto")}</DropdownSubTrigger>
              <DropdownSubContent className="w-48">
                {TEXTBLOCK_TURN_INTO.map((o) => (
                  <DropdownItem key={o.id} icon={o.icon} onSelect={() => turnInto(o.id)}>
                    {tr.dyn(`card.cmd.${o.id}`)}
                  </DropdownItem>
                ))}
              </DropdownSubContent>
            </DropdownSub>
          )}
          {canHide && (
            <DropdownItem icon={hidden ? "eye" : "eye-off"} onSelect={() => editor.chain().focus().command(({ tr: t }) => (t.setNodeAttribute(pos, "hidden", !hidden), true)).run()}>
              {hidden ? tr("card.blocks.showOnPublish") : tr("card.blocks.hideFromPublish")}
            </DropdownItem>
          )}
          {(isText || canHide) && <DropdownSeparator />}
          <DropdownItem
            icon="copy"
            onSelect={() => {
              editor.chain().focus().insertContentAt(end, node.toJSON()).run();
            }}
          >
            {tr("card.handle.duplicate")}
          </DropdownItem>
          <DropdownItem icon="arrow-up" disabled={index === 0} onSelect={() => move(-1)}>
            {tr("common.moveUp")}
          </DropdownItem>
          <DropdownItem icon="arrow-down" disabled={index >= doc.childCount - 1} onSelect={() => move(1)}>
            {tr("common.moveDown")}
          </DropdownItem>
          <DropdownSeparator />
          <DropdownItem
            icon="trash-2"
            danger
            onSelect={() => {
              const trx = editor.state.tr.delete(pos, end);
              if (trx.doc.childCount === 0) {
                trx.insert(0, editor.schema.nodes.paragraph.create());
                trx.setSelection(TextSelection.atStart(trx.doc));
              } else {
                try {
                  const targetPos = Math.max(0, Math.min(pos, trx.doc.content.size));
                  const $pos = trx.doc.resolve(targetPos);
                  const sel = Selection.near($pos) ?? Selection.atEnd(trx.doc);
                  trx.setSelection(sel);
                } catch {
                  trx.setSelection(Selection.atEnd(trx.doc));
                }
              }
              editor.view.dispatch(trx);
              setHovered(null);
            }}
          >
            {tr("card.handle.delete")}
          </DropdownItem>
        </DropdownContent>
      </DropdownMenu>
    </div>
  );
}
