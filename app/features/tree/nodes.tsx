// Relation tree nodes: people/entities (card-linked or free-named) and free text annotations.
import { NodeResizer, type NodeProps } from "@xyflow/react";
import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { SourceHint, useElementText } from "~/features/card/translation";
import { SideHandles } from "~/features/canvas/nodes";
import type { Side } from "~/features/canvas/shared/geometry";
import type { MessageKey } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { useDocTitle } from "~/workspace/contentLang";
import { useTerms } from "~/workspace/terms";
import { NODE_H, NODE_W, useTree, type NoteRFNode, type PersonRFNode, type TreeNodeItem } from "./model";

const ARROWS: { side: Side; style: React.CSSProperties; label: MessageKey; icon: string }[] = [
  { side: "t", style: { left: "50%", top: -14, transform: "translate(-50%, -100%)" }, label: "views.tree.addConnectedAbove", icon: "arrow-up" },
  { side: "r", style: { top: "50%", right: -14, transform: "translate(100%, -50%)" }, label: "views.tree.addConnectedRight", icon: "arrow-right" },
  { side: "b", style: { left: "50%", bottom: -14, transform: "translate(-50%, 100%)" }, label: "views.tree.addConnectedBelow", icon: "arrow-down" },
  { side: "l", style: { top: "50%", left: -14, transform: "translate(-100%, -50%)" }, label: "views.tree.addConnectedLeft", icon: "arrow-left" },
];

const initials = (s: string) =>
  s
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");

export function PersonNode({ id, data, selected }: NodeProps<PersonRFNode>) {
  const ctx = useTree();
  const ws = useWorkspace();
  const t = useT();
  const term = useTerms();
  const et = useElementText();
  const docTitle = useDocTitle();
  const item = data.item;
  const d = item.cardId ? ws.docById.get(item.cardId) : undefined;
  const freeName = et.text(item, "name");
  const name = d ? docTitle(d) || t("common.untitled") : freeName || t("views.tree.unnamed");
  const color = d ? ws.docColor(d) : "#a1a1aa";
  const sub = d ? (d.kind === "card" ? (d.typeId ? ws.typeById.get(d.typeId)?.name : term.kindLabel("card")) : term.kindLabel(d.kind)) : item.cardId ? t("views.tree.cardMissing") : null;
  const renaming = ctx.renameId === id;
  const look = d ? ctx.coverLook(d) : null;
  const coverUrl = look?.url ?? d?.coverUrl;

  return (
    <div className="group relative" style={{ width: NODE_W }}>
      {!ctx.readOnly &&
        !renaming &&
        ARROWS.map((a) => (
          <button
            key={a.side}
            aria-label={t(a.label)}
            onClick={(e) => {
              e.stopPropagation();
              ctx.addConnected(id, a.side);
            }}
            className="nodrag nopan absolute z-10 grid h-6 w-6 place-items-center rounded-full border border-accent/50 bg-neutral-950/95 text-accent opacity-0 shadow-lg light:bg-white transition-[opacity,transform] delay-150 group-hover:opacity-100 group-hover:delay-0 hover:scale-110 hover:bg-accent hover:text-neutral-950"
            style={a.style}
          >
            <Icon name="plus" size={13} strokeWidth={2.4} />
          </button>
        ))}
      <SideHandles hidden={ctx.readOnly} />
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (d) ctx.openDoc(d.id);
          else if (!ctx.readOnly) ctx.setRenameId(id);
        }}
        className={cn(
          "flex items-center gap-2.5 rounded-2xl border bg-neutral-950/85 pr-3 pl-2 shadow-[0_12px_30px_-12px_rgba(0,0,0,.8)] transition-colors light:bg-white/90 light:shadow-[0_10px_24px_-14px_rgba(60,40,20,.45)]",
          selected ? "border-accent/70" : "border-white/10 group-hover:border-white/25",
          item.deceased && "opacity-75 grayscale",
        )}
        style={{ height: NODE_H }}
      >
        {coverUrl ? (
          <img
            src={coverUrl}
            alt=""
            draggable={false}
            className="h-10 w-10 shrink-0 rounded-full object-cover"
            style={{ boxShadow: `0 0 0 2px ${color}`, objectPosition: look?.focus ? `${look.focus.x}% ${look.focus.y}%` : undefined }}
          />
        ) : (
          <span
            className="grid h-10 w-10 shrink-0 place-items-center rounded-full text-[13px] font-semibold"
            style={{ background: `color-mix(in oklab, ${color} 22%, transparent)`, color }}
          >
            {d ? <Icon name={ws.docIcon(d)} size={17} /> : initials(name) || <Icon name="user-round" size={17} />}
          </span>
        )}
        <div className="min-w-0 flex-1">
          {renaming ? (
            <NameEditor item={item} />
          ) : (
            <div className={cn("truncate font-heading text-[13px] leading-tight font-semibold", !d && !freeName && "text-muted italic")}>{name}</div>
          )}
          <div className="mt-0.5 flex items-center gap-1 truncate text-[10.5px] text-muted">
            {d && <Icon name="link-2" size={10} />}
            <span className="truncate">{[sub, item.deceased ? t("views.tree.deceased") : null].filter(Boolean).join(" · ") || t("views.tree.doubleClickToName")}</span>
          </div>
        </div>
      </div>
      {item.deceased && (
        <span className="absolute -top-1.5 -right-1.5 grid h-5 w-5 place-items-center rounded-full border border-white/25 bg-neutral-900 font-serif text-[12px] text-fg/85 shadow light:bg-white">
          †
        </span>
      )}
    </div>
  );
}

/** Inline name field that doubles as a card search (pick a card to link it). */
function NameEditor({ item }: { item: TreeNodeItem }) {
  const ctx = useTree();
  const ws = useWorkspace();
  const t = useT();
  const et = useElementText();
  const docTitle = useDocTitle();
  // While translating, the field edits the name's translation (card search still links cards).
  const current = et.value(item, "name");
  const [v, setV] = useState(current);
  const [active, setActive] = useState(-1);
  const matches = useMemo(() => {
    const q = v.trim().toLowerCase();
    if (!q) return [];
    return ws.docs
      .filter((d) => d.kind === "card" && (d.title.toLowerCase().includes(q) || docTitle(d).toLowerCase().includes(q) || d.aliases.some((a) => a.toLowerCase().includes(q))))
      .sort((a, b) => Number(!a.title.toLowerCase().startsWith(q)) - Number(!b.title.toLowerCase().startsWith(q)) || a.title.localeCompare(b.title))
      .slice(0, 6);
  }, [v, ws.docs, docTitle]);

  const done = useRef(false);
  const commit = (cardId?: string) => {
    if (done.current) return;
    done.current = true;
    ctx.setRenameId(null);
    if (cardId) {
      const d = ws.docById.get(cardId);
      ctx.updateNode(item.id, { cardId, name: d?.title ?? item.name });
    } else if (v.trim() !== current) ctx.updateNode(item.id, et.patch(item, "name", v.trim()));
  };

  return (
    <div className="relative">
      <input
        autoFocus
        value={v}
        lang={et.lang}
        placeholder={et.placeholder(item, "name", t("views.tree.nameOrSearch"))}
        onChange={(e) => {
          setV(e.target.value);
          setActive(-1);
        }}
        onBlur={() => commit()}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setActive((a) => Math.min(matches.length - 1, a + 1));
          } else if (e.key === "ArrowUp") {
            e.preventDefault();
            setActive((a) => Math.max(-1, a - 1));
          } else if (e.key === "Enter") commit(active >= 0 ? matches[active]?.id : undefined);
          else if (e.key === "Escape") {
            done.current = true;
            ctx.setRenameId(null);
          }
        }}
        className="nodrag h-6 w-full rounded-md bg-white/10 px-1.5 font-heading text-[13px] font-semibold text-fg outline-none"
      />
      {matches.length > 0 && (
        <div className="nodrag nowheel panel-raised absolute top-full left-[-52px] z-50 mt-3 w-60 rounded-xl p-1 shadow-2xl">
          <div className="px-2 pt-1 pb-1 text-[10px] font-medium tracking-wide text-muted uppercase">{t("views.tree.linkCardTitle")}</div>
          {matches.map((d, i) => (
            <button
              key={d.id}
              onMouseDown={(e) => e.preventDefault()}
              onMouseEnter={() => setActive(i)}
              onClick={() => commit(d.id)}
              className={cn("flex h-8 w-full items-center gap-2 rounded-lg px-1.5 text-left text-[12.5px]", i === active ? "bg-white/10" : "hover:bg-white/5")}
            >
              {d.coverUrl ? (
                <img src={d.coverUrl} alt="" className="h-5 w-5 rounded-full object-cover" />
              ) : (
                <Icon name={ws.docIcon(d)} size={13} style={{ color: ws.docColor(d) }} />
              )}
              <span className="truncate">{docTitle(d)}</span>
            </button>
          ))}
          <div className="px-2 pt-1 pb-0.5 text-[10px] text-muted">{t("views.tree.keepFreeName", { name: v.trim() })}</div>
        </div>
      )}
    </div>
  );
}

export function NoteNode({ id, data, selected }: NodeProps<NoteRFNode>) {
  const ctx = useTree();
  const t = useT();
  const et = useElementText();
  const item = data.item;
  const editing = ctx.editingId === id;
  const current = et.value(item, "text");
  const [draft, setDraft] = useState(current);
  const ta = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!editing) setDraft(current);
  }, [current, editing]);
  useLayoutEffect(() => {
    if (editing && ta.current) {
      ta.current.style.height = "auto";
      ta.current.style.height = `${ta.current.scrollHeight}px`;
    }
  }, [draft, editing]);
  const commit = () => {
    ctx.setEditingId(null);
    // Emptying a translation only clears the translation, never the annotation.
    if (!draft.trim() && !et.translating) return ctx.removeTexts([id]);
    if (draft !== current) ctx.updateText(id, et.patch(item, "text", draft));
  };
  return (
    <div className="w-full">
      <NodeResizer
        isVisible={selected && !ctx.readOnly && !editing}
        minWidth={60}
        minHeight={20}
        color="var(--tl-accent, #c4b5fd)"
        handleStyle={{ width: 8, height: 8, borderRadius: 3, background: "#0b0b10", border: "1.5px solid var(--tl-accent, #c4b5fd)" }}
        lineClassName="opacity-40"
      />
      <div
        onDoubleClick={(e) => {
          e.stopPropagation();
          if (!ctx.readOnly) ctx.setEditingId(id);
        }}
        className={cn("w-full rounded-md px-1.5 py-1 leading-snug", selected && !editing && "outline outline-dashed outline-accent/60")}
        style={{ color: item.color ?? "var(--tl-text)", fontSize: item.fontSize ?? 15 }}
      >
        {editing ? (
          <textarea
            ref={ta}
            autoFocus
            rows={1}
            value={draft}
            placeholder={et.placeholder(item, "text", t("views.tree.annotationPlaceholder"))}
            lang={et.lang}
            onChange={(e) => setDraft(e.target.value)}
            onBlur={commit}
            onKeyDown={(e) => {
              e.stopPropagation();
              if (e.key === "Escape" || (e.key === "Enter" && (e.metaKey || e.ctrlKey))) e.currentTarget.blur();
            }}
            className="nodrag nowheel nopan block w-full resize-none overflow-hidden bg-transparent outline-none placeholder:opacity-50"
            style={{ color: "inherit", font: "inherit", lineHeight: "inherit" }}
          />
        ) : (
          <div className="break-words whitespace-pre-wrap">{et.text(item, "text") || <span className="opacity-45">{t("views.canvas.text")}</span>}</div>
        )}
      </div>
      {editing && <SourceHint text={item.text} className="absolute inset-x-0 top-full mt-1" />}
    </div>
  );
}

export const treeNodeTypes = { person: memo(PersonNode), note: memo(NoteNode) };
