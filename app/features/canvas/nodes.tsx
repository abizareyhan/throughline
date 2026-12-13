// Canvas node renderers: card, image, text / sticky note, section.
import { Handle, NodeResizer, Position, type NodeProps } from "@xyflow/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { SourceHint, useElementText } from "~/features/card/translation";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";
import { useTerms } from "~/workspace/terms";
import { isSticky, useCanvas, type CanvasRFNode } from "./model";
import { FRAME_COLORS, STICKY_COLORS } from "./shared/palette";

const SIDES = [
  { id: "t", pos: Position.Top },
  { id: "r", pos: Position.Right },
  { id: "b", pos: Position.Bottom },
  { id: "l", pos: Position.Left },
] as const;

/** Connection points on all four sides (any side connects to any side — loose mode). */
export function SideHandles({ hidden }: { hidden?: boolean }) {
  return (
    <>
      {SIDES.map((s) => (
        <Handle
          key={s.id}
          id={s.id}
          type="source"
          position={s.pos}
          isConnectable={!hidden}
          className={cn(
            "h-2.5! w-2.5! rounded-full! border-2! border-neutral-950! bg-accent! opacity-0 transition-opacity group-hover:opacity-100 [.selected_&]:opacity-100",
            hidden && "hidden!",
          )}
        />
      ))}
    </>
  );
}

const handleStyle: React.CSSProperties = {
  width: 9,
  height: 9,
  borderRadius: 3,
  background: "#0b0b10",
  border: "1.5px solid var(--tl-accent, #c4b5fd)",
};

function Resizer({ visible, minWidth, minHeight, keepAspectRatio }: { visible: boolean; minWidth: number; minHeight: number; keepAspectRatio?: boolean }) {
  return (
    <NodeResizer
      isVisible={visible}
      minWidth={minWidth}
      minHeight={minHeight}
      keepAspectRatio={keepAspectRatio}
      color="var(--tl-accent, #c4b5fd)"
      handleStyle={handleStyle}
      handleClassName="pointer-events-auto"
      lineClassName="pointer-events-auto opacity-40"
    />
  );
}

// ─── Card ───────────────────────────────────────────────────────────────────

export function CardNode({ data, selected }: NodeProps<CanvasRFNode>) {
  const ctx = useCanvas();
  const ws = useWorkspace();
  const t = useT();
  const term = useTerms();
  const docTitle = useDocTitle();
  const item = data.item;
  const d = item.cardId ? ws.docById.get(item.cardId) : undefined;
  const color = d ? ws.docColor(d) : "#a1a1aa";
  const type = d?.typeId ? ws.typeById.get(d.typeId) : undefined;
  const chip = d ? (d.kind === "card" ? (type?.name ?? term.kindLabel("card")) : term.kindLabel(d.kind)) : t("views.canvas.missing");
  const tall = (item.h ?? 260) >= 170;

  return (
    <div className="group h-full w-full">
      <Resizer visible={selected && !ctx.readOnly} minWidth={140} minHeight={64} />
      <SideHandles hidden={ctx.readOnly} />
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (d) ctx.openDoc(d.id);
        }}
        className={cn(
          "flex h-full w-full cursor-default flex-col overflow-hidden rounded-xl border bg-neutral-950/85 shadow-[0_14px_36px_-12px_rgba(0,0,0,.75)] transition-colors light:bg-white/90 light:shadow-[0_12px_28px_-14px_rgba(60,40,20,.45)]",
          selected ? "border-accent/70" : "border-white/10 group-hover:border-white/25",
        )}
      >
        {d?.coverUrl ? (
          <div className="min-h-0 flex-1 bg-white/5">
            <img src={d.coverUrl} alt="" draggable={false} className="h-full w-full object-cover" />
          </div>
        ) : tall ? (
          <div
            className="grid min-h-0 flex-1 place-items-center"
            style={{ background: `radial-gradient(circle at 30% 20%, color-mix(in oklab, ${color} 30%, transparent), transparent 70%)`, color }}
          >
            <Icon name={d ? ws.docIcon(d) : "circle-help"} size={30} strokeWidth={1.4} />
          </div>
        ) : null}
        <div className={cn("flex shrink-0 flex-col gap-1.5 p-2.5", !d?.coverUrl && !tall && "flex-1 justify-center")}>
          <span
            className="inline-flex w-fit max-w-full items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium"
            style={{ background: `color-mix(in oklab, ${color} 20%, transparent)`, color }}
          >
            <Icon name={d ? ws.docIcon(d) : "circle-help"} size={11} />
            <span className="truncate">{chip}</span>
          </span>
          <span className={cn("line-clamp-2 font-heading text-[13px] leading-snug font-semibold", d ? "text-fg" : "text-muted italic")}>
            {d ? docTitle(d) || t("common.untitled") : t("views.canvas.missingDocument")}
          </span>
        </div>
      </div>
    </div>
  );
}

// ─── Image ──────────────────────────────────────────────────────────────────

export function ImageNode({ data, selected }: NodeProps<CanvasRFNode>) {
  const ctx = useCanvas();
  const t = useT();
  const item = data.item;
  const [broken, setBroken] = useState(false);
  useEffect(() => setBroken(false), [item.src]);
  return (
    <div className="group h-full w-full">
      <Resizer visible={selected && !ctx.readOnly} minWidth={48} minHeight={48} keepAspectRatio={item.fit !== "contain"} />
      <SideHandles hidden={ctx.readOnly} />
      {item.src && !broken ? (
        <img
          src={item.src}
          alt=""
          draggable={false}
          onError={() => setBroken(true)}
          className={cn(
            "h-full w-full rounded-lg shadow-[0_14px_36px_-12px_rgba(0,0,0,.75)]",
            item.fit === "contain" ? "object-contain" : "object-cover",
            selected && "ring-2 ring-accent/70",
          )}
        />
      ) : (
        <div className={cn("grid h-full w-full place-items-center rounded-lg border border-dashed border-line bg-white/5 text-muted", selected && "border-accent/70")}>
          <span className="flex flex-col items-center gap-1 text-xs">
            <Icon name="image-off" size={20} />
            {t("views.canvas.imageUnavailable")}
          </span>
        </div>
      )}
    </div>
  );
}

// ─── Text / sticky note ─────────────────────────────────────────────────────

export function TextNode({ id, data, selected }: NodeProps<CanvasRFNode>) {
  const ctx = useCanvas();
  const t = useT();
  const et = useElementText();
  const item = data.item;
  const sticky = isSticky(item);
  const editing = ctx.editingId === id;
  const current = et.value(item, "text");
  const [draft, setDraft] = useState(current);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!editing) setDraft(current);
  }, [current, editing]);
  useLayoutEffect(() => {
    // plain text grows with its content
    if (editing && !sticky && ta.current) {
      ta.current.style.height = "auto";
      ta.current.style.height = `${ta.current.scrollHeight}px`;
    }
  }, [draft, editing, sticky]);

  const commit = () => {
    ctx.setEditingId(null);
    // Emptying a translation only clears the translation, never the node.
    if (!sticky && !draft.trim() && !et.translating) return ctx.removeNodes([id]);
    if (draft !== current) ctx.update(id, et.patch(item, "text", draft));
  };

  const fontSize = item.fontSize ?? (sticky ? 14 : 20);
  const style: React.CSSProperties = sticky
    ? { background: item.color ?? STICKY_COLORS[0], color: "#1c1917", fontSize }
    : { color: item.color ?? "var(--tl-text)", fontSize };

  return (
    <div className="group h-full w-full">
      <Resizer visible={selected && !ctx.readOnly && !editing} minWidth={80} minHeight={sticky ? 60 : 24} />
      <SideHandles hidden={ctx.readOnly} />
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!ctx.readOnly) ctx.setEditingId(id);
        }}
        className={cn(
          "h-full w-full leading-snug",
          sticky ? "rounded-md p-3 shadow-[0_12px_28px_-10px_rgba(0,0,0,.7)]" : "rounded-md px-1.5 py-1",
          !sticky && selected && !editing && "outline outline-dashed outline-accent/60",
          sticky && selected && "ring-2 ring-accent/70",
        )}
        style={style}
      >
        {editing ? (
          <textarea
            ref={ta}
            autoFocus
            value={draft}
            onFocus={(e) => e.currentTarget.setSelectionRange(e.currentTarget.value.length, e.currentTarget.value.length)}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) e.currentTarget.blur();
            }}
            placeholder={et.placeholder(item, "text", sticky ? t("views.canvas.notePlaceholder") : t("views.canvas.textPlaceholder"))}
            lang={et.lang}
            rows={1}
            className={cn(
              "nodrag nowheel nopan block w-full resize-none overflow-hidden bg-transparent outline-none placeholder:opacity-50",
              sticky && "h-full",
            )}
            style={{ color: "inherit", font: "inherit", lineHeight: "inherit" }}
          />
        ) : (
          <div className={cn("w-full overflow-hidden break-words whitespace-pre-wrap", sticky && "h-full")}>
            {et.text(item, "text") || <span className="opacity-45">{sticky ? t("views.canvas.emptyNote") : t("views.canvas.text")}</span>}
          </div>
        )}
      </div>
      {editing && <SourceHint text={item.text} className="absolute inset-x-0 top-full mt-1" />}
    </div>
  );
}

// ─── Section (titled frame; children are React Flow sub-nodes) ──────────────

export function SectionNode({ id, data, selected }: NodeProps<CanvasRFNode>) {
  const ctx = useCanvas();
  const t = useT();
  const item = data.item;
  const et = useElementText();
  const color = item.color ?? FRAME_COLORS[0];
  const editing = ctx.editingId === id;
  const current = et.value(item, "title");
  const [draft, setDraft] = useState(current);
  useEffect(() => {
    if (!editing) setDraft(current);
  }, [current, editing]);
  const commit = () => {
    ctx.setEditingId(null);
    // An empty translation falls back to the default-language title.
    const next = draft.trim() || (et.translating ? "" : "Section");
    if (next !== current) ctx.update(id, et.patch(item, "title", next));
  };
  // The frame body is click-through (so you can marquee-select inside it); the title and border grab it.
  const strip = "pointer-events-auto absolute cursor-move";
  return (
    <div className="group relative h-full w-full">
      <Resizer visible={selected && !ctx.readOnly} minWidth={160} minHeight={120} />
      <div
        className="absolute inset-0 rounded-2xl border-[1.5px] transition-colors"
        style={{
          borderColor: `color-mix(in oklab, ${color} ${selected ? 90 : 50}%, transparent)`,
          background: `color-mix(in oklab, ${color} 6%, transparent)`,
        }}
      />
      <div className={cn(strip, "inset-x-0 top-0 h-2.5")} />
      <div className={cn(strip, "inset-x-0 bottom-0 h-2.5")} />
      <div className={cn(strip, "inset-y-0 left-0 w-2.5")} />
      <div className={cn(strip, "inset-y-0 right-0 w-2.5")} />
      <div
        className="pointer-events-auto absolute -top-8 left-1 flex h-7 max-w-[calc(100%-8px)] cursor-move items-center gap-1.5 rounded-lg px-2 text-[12px] font-medium"
        style={{ background: `color-mix(in oklab, ${color} 18%, rgba(10,10,16,.75))`, color }}
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!ctx.readOnly) ctx.setEditingId(id);
        }}
      >
        <Icon name="frame" size={12} />
        {editing ? (
          <input
            autoFocus
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onFocus={(e) => e.currentTarget.select()}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Enter" || e.key === "Escape") e.currentTarget.blur();
            }}
            lang={et.lang}
            placeholder={et.placeholder(item, "title")}
            className="nodrag w-40 bg-transparent font-heading text-fg outline-none placeholder:opacity-50"
          />
        ) : (
          <span className="truncate font-heading">{et.text(item, "title") || t("views.canvas.section")}</span>
        )}
      </div>
      <SideHandles hidden={ctx.readOnly} />
    </div>
  );
}

export const canvasNodeTypes = {
  card: CardNode,
  image: ImageNode,
  text: TextNode,
  section: SectionNode,
};
