// Formatting bubble for Manuscript: marks, headings, text effects, per-paragraph audio, notes and cards.
// Rendered in a portal with fixed positioning so narrow/split panes never clip it.
import { useEditorState, type Editor } from "@tiptap/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { TEXT_EFFECTS } from "../render";

function Btn({ icon, label, active, onClick }: { icon: string; label: string; active?: boolean; onClick: () => void }) {
  return (
    <Tooltip content={label}>
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        className={cn("grid h-7 w-7 place-items-center rounded-md transition", active ? "bg-white/15 text-accent" : "text-fg/80 hover:bg-white/10 hover:text-fg")}
      >
        <Icon name={icon} size={14} />
      </button>
    </Tooltip>
  );
}

const Sep = () => <span className="mx-0.5 h-4 w-px bg-line" />;

export function SelectionBubble({
  editor,
  container,
  onAddNote,
  onCreateCard,
}: {
  editor: Editor;
  /** The writing surface; the bubble hides when the selection scrolls out of its scroll area. */
  container: React.RefObject<HTMLDivElement | null>;
  onAddNote?: (text: string) => void;
  onCreateCard?: (text: string) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ x: number; top: number; bottom: number } | null>(null);
  const [size, setSize] = useState({ w: 0, h: 40 });
  const [fxRow, setFxRow] = useState(false);

  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"),
      italic: e.isActive("italic"),
      strike: e.isActive("strike"),
      heading: e.isActive("heading"),
      quote: e.isActive("blockquote"),
      highlight: e.isActive("highlight"),
      spoiler: e.isActive("spoiler"),
      fx: (e.getAttributes("textEffect").effect as string | undefined) ?? null,
      audio: ((e.isActive("heading") ? e.getAttributes("heading").audio : e.getAttributes("paragraph").audio) as string | null) ?? null,
    }),
  });

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const update = () => {
      const surface = container.current;
      if (!surface || editor.isDestroyed) return;
      const { from, to, empty } = editor.state.selection;
      const active = document.activeElement as HTMLElement | null;
      const focused = editor.view.hasFocus() || !!(active && (ref.current?.contains(active) || active.closest("[data-radix-popper-content-wrapper]")));
      if (empty || !focused || !editor.state.doc.textBetween(from, to, " ").trim()) {
        setPos(null);
        setFxRow(false);
        return;
      }
      const a = editor.view.coordsAtPos(from);
      const b = editor.view.coordsAtPos(to, -1);
      const top = Math.min(a.top, b.top);
      const bottom = Math.max(a.bottom, b.bottom);
      const scroller = (surface.closest("[data-manuscript-scroll]") as HTMLElement | null)?.getBoundingClientRect();
      if (scroller && (bottom < scroller.top || top > scroller.bottom)) return setPos(null);
      setPos({ x: (Math.min(a.left, b.left) + Math.max(a.right, b.right)) / 2, top, bottom });
    };
    const later = () => {
      clearTimeout(t);
      t = setTimeout(update, 60);
    };
    editor.on("selectionUpdate", update);
    editor.on("focus", update);
    editor.on("blur", later);
    document.addEventListener("focusin", later);
    window.addEventListener("scroll", update, true);
    window.addEventListener("resize", update);
    return () => {
      editor.off("selectionUpdate", update);
      editor.off("focus", update);
      editor.off("blur", later);
      document.removeEventListener("focusin", later);
      window.removeEventListener("scroll", update, true);
      window.removeEventListener("resize", update);
      clearTimeout(t);
    };
  }, [editor, container]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (el && (el.offsetWidth !== size.w || el.offsetHeight !== size.h)) setSize({ w: el.offsetWidth, h: el.offsetHeight });
  });

  if (!pos || !s || typeof document === "undefined") return null;
  const chain = () => editor.chain().focus();
  const blockType = () => (editor.isActive("heading") ? "heading" : "paragraph");
  const selected = () => editor.state.doc.textBetween(editor.state.selection.from, editor.state.selection.to, " ").trim();
  const below = pos.top - size.h - 10 < 56;
  const left = Math.min(Math.max(pos.x - size.w / 2, 8), Math.max(8, window.innerWidth - size.w - 8));

  return createPortal(
    <div
      ref={ref}
      style={{ left, top: below ? pos.bottom + 10 : pos.top - size.h - 10 }}
      className="panel-raised fixed z-50 max-w-[calc(100vw-16px)] rounded-xl p-1 text-fg shadow-2xl animate-pop"
      onMouseDown={(e) => {
        if (!(e.target as HTMLElement).closest("input")) e.preventDefault();
      }}
    >
      <div className="flex flex-wrap items-center gap-0.5">
        <Btn icon="bold" label="Bold" active={s.bold} onClick={() => chain().toggleBold().run()} />
        <Btn icon="italic" label="Italic" active={s.italic} onClick={() => chain().toggleItalic().run()} />
        <Btn icon="strikethrough" label="Strikethrough" active={s.strike} onClick={() => chain().toggleStrike().run()} />
        <Sep />
        <Btn icon="heading" label="Heading" active={s.heading} onClick={() => chain().toggleHeading({ level: 2 }).run()} />
        <Btn icon="text-quote" label="Quote" active={s.quote} onClick={() => chain().toggleBlockquote().run()} />
        <Btn icon="highlighter" label="Highlight" active={s.highlight} onClick={() => chain().toggleHighlight().run()} />
        <Btn icon="eye-off" label="Spoiler (masked until the reader clicks)" active={s.spoiler} onClick={() => chain().toggleMark("spoiler").run()} />
        <Sep />
        <Btn icon="sparkles" label="Text effects" active={!!s.fx || fxRow} onClick={() => setFxRow((v) => !v)} />
        <MediaPicker
          accept="audio"
          align="center"
          onSelect={(m) => chain().updateAttributes(blockType(), { audio: m.url }).run()}
          trigger={
            <button
              type="button"
              aria-label="Paragraph audio"
              className={cn("grid h-7 w-7 place-items-center rounded-md transition", s.audio ? "bg-white/15 text-accent" : "text-fg/80 hover:bg-white/10 hover:text-fg")}
            >
              <Icon name="music" size={14} />
            </button>
          }
        />
        {s.audio && <Btn icon="volume-x" label="Remove paragraph audio" onClick={() => chain().updateAttributes(blockType(), { audio: null }).run()} />}
        {(onAddNote || onCreateCard) && <Sep />}
        {onAddNote && <Btn icon="sticky-note" label="Add a note on this passage" onClick={() => onAddNote(selected())} />}
        {onCreateCard && <Btn icon="square-plus" label="Create a card from this name" onClick={() => onCreateCard(selected().slice(0, 80))} />}
      </div>
      {fxRow && (
        <div className="mt-1 flex flex-wrap items-center gap-0.5 border-t border-line pt-1">
          {TEXT_EFFECTS.map((fx) => (
            <button
              key={fx.id}
              type="button"
              onClick={() => (s.fx === fx.id ? chain().unsetMark("textEffect").run() : chain().setMark("textEffect", { effect: fx.id }).run())}
              className={cn("flex h-7 items-center gap-1 rounded-md px-2 text-[11px]", s.fx === fx.id ? "bg-white/15 text-accent" : "text-fg/80 hover:bg-white/10")}
            >
              <Icon name={fx.icon} size={12} />
              {fx.label}
            </button>
          ))}
          {s.fx && (
            <button type="button" onClick={() => chain().unsetMark("textEffect").run()} className="ml-auto h-7 rounded-md px-2 text-[11px] text-muted hover:bg-white/10">
              None
            </button>
          )}
        </div>
      )}
    </div>,
    document.body,
  );
}
