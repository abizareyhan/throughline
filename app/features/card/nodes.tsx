// Client node views for the card/note body: media, gallery, tool blocks and live embedded documents.
// The schema (attrs, parse/render) lives in app/editor/extensions.ts; these add the editing UI.
import type { Editor, Extensions } from "@tiptap/core";
import { NodeViewWrapper, ReactNodeViewRenderer, type ReactNodeViewProps } from "@tiptap/react";
import { useState } from "react";
import { toast } from "sonner";
import type * as Y from "yjs";
import { Icon } from "~/components/ui/Icon";
import { Popover, PopoverContent, PopoverTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { DocEmbed, GalleryBlock, MediaBlock, ToolBlock } from "~/editor/extensions";
import { TOOL_BLOCKS } from "~/features/tools/blocks";
import { MediaPicker, uploadMedia } from "~/features/world-settings/MediaPicker";
import { useT } from "~/i18n/react";
import type { GalleryBlockData } from "~/lib/types";
import { KIND_META, useWorkspace } from "~/workspace/context";
import { EmbeddedDoc } from "~/workspace/EditorHost";
import { usePanels } from "~/workspace/panels";
import { useTerms } from "~/workspace/terms";
import { CardPicker } from "./CardPicker";
import { GalleryBody } from "./GalleryBlock";

/** Kinds a generic "document" embed can show (tool documents too: dialogue, soundscape, table…). */
const DOC_EMBED_KINDS = ["dialogue", "chat", "soundscape", "tradeRoutes", "graph", "tool", "map", "canvas", "timeline", "tree", "note"];

/**
 * Node views own their pointer and keyboard events (a map pans, a gallery reorders its tiles, an
 * embedded note types). Drag-and-drop goes to the editor only while a block is being moved.
 */
const ownEvents =
  (editor: Editor) =>
  ({ event }: { event: Event }) => {
    const drag = event.type.startsWith("drag") || event.type === "drop";
    return drag ? !editor.view.dragging : true;
  };

function Frame({ selected, className, children }: { selected: boolean; className?: string; children: React.ReactNode }) {
  return (
    <NodeViewWrapper
      contentEditable={false}
      data-node-view=""
      className={cn("group/node relative my-4 rounded-xl transition-shadow", selected && "ring-2 ring-accent/60 ring-offset-4 ring-offset-[var(--tl-surface)]", className)}
    >
      {children}
    </NodeViewWrapper>
  );
}

/** Hover actions in the top-right corner of a node. */
function NodeActions({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute top-2 right-2 z-10 flex items-center gap-0.5 rounded-lg border border-white/10 bg-neutral-950/75 p-0.5 text-white opacity-0 shadow-lg backdrop-blur-md transition group-hover/node:opacity-100 focus-within:opacity-100">
      {children}
    </div>
  );
}
const actionBtn = "grid h-7 w-7 place-items-center rounded-md text-white/85 transition hover:bg-white/15 hover:text-white";

// ─── Media ──────────────────────────────────────────────────────────────────

function MediaNode({ node, updateAttributes, editor, selected, deleteNode }: ReactNodeViewProps) {
  const ws = useWorkspace();
  const tr = useT();
  const [fileOver, setFileOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const readOnly = !editor.isEditable;
  const { src, mime = "image/", caption = "" } = node.attrs as { src: string | null; mime?: string; caption?: string };

  if (!src) {
    if (readOnly) return null;
    const onDrop = async (e: React.DragEvent) => {
      const file = e.dataTransfer.files?.[0];
      setFileOver(false);
      if (!file) return;
      e.preventDefault();
      setBusy(true);
      try {
        const [m] = await uploadMedia(ws.world.id, [file]);
        if (m) updateAttributes({ src: m.url, mime: m.mime });
      } catch (err) {
        toast.error((err as Error).message);
      } finally {
        setBusy(false);
      }
    };
    return (
      <Frame selected={selected}>
        <MediaPicker
          accept="any"
          align="start"
          onSelect={(m) => updateAttributes({ src: m.url, mime: m.mime })}
          trigger={
            <button
              type="button"
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes("Files")) return;
                e.preventDefault();
                setFileOver(true);
              }}
              onDragLeave={() => setFileOver(false)}
              onDrop={onDrop}
              className={cn(
                "flex w-full items-center gap-3 rounded-xl border border-dashed p-4 text-left transition",
                fileOver ? "border-accent bg-accent/10" : "border-line hover:border-fg/25 hover:bg-white/[0.03]",
              )}
            >
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-muted">
                <Icon name={busy ? "loader-circle" : fileOver ? "upload" : "image-plus"} size={18} className={cn(busy && "animate-spin")} />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-medium">{fileOver ? tr("card.blocks.dropToUpload") : tr("card.blocks.addMedia")}</span>
                <span className="block text-xs text-muted">{tr("card.blocks.mediaHint")}</span>
              </span>
            </button>
          }
        />
      </Frame>
    );
  }

  return (
    <Frame selected={selected}>
      <figure className="m-0">
        <div className="relative">
          {mime.startsWith("image") ? (
            <img src={src} alt={caption} draggable={false} className="max-h-[560px] w-full rounded-xl bg-black/20 object-contain" />
          ) : mime.startsWith("audio") ? (
            <audio controls src={src} className="w-full" />
          ) : mime.startsWith("video") ? (
            <video controls src={src} className="max-h-[560px] w-full rounded-xl bg-black/20" />
          ) : (
            <a href={src} target="_blank" rel="noreferrer" className="flex items-center gap-2 rounded-xl border border-line p-3 text-sm hover:bg-white/5">
              <Icon name="file" size={16} /> {tr("card.blocks.openFile")}
            </a>
          )}
          {!readOnly && (
            <NodeActions>
              <MediaPicker
                accept="any"
                onSelect={(m) => updateAttributes({ src: m.url, mime: m.mime })}
                trigger={
                  <button type="button" className={actionBtn} aria-label={tr("card.blocks.replaceMedia")}>
                    <Icon name="replace" size={14} />
                  </button>
                }
              />
              <Tooltip content={tr("card.blocks.delete")}>
                <button type="button" className={cn(actionBtn, "hover:bg-rose-500/25 hover:text-rose-200")} aria-label={tr("card.blocks.delete")} onClick={deleteNode}>
                  <Icon name="trash-2" size={14} />
                </button>
              </Tooltip>
            </NodeActions>
          )}
        </div>
        {(!readOnly || caption) && (
          <figcaption>
            <input
              value={caption}
              readOnly={readOnly}
              onChange={(e) => updateAttributes({ caption: e.target.value })}
              placeholder={readOnly ? "" : tr("card.blocks.caption")}
              className="mt-2 w-full bg-transparent text-center text-[13px] text-muted outline-none placeholder:text-muted/0 group-hover/node:placeholder:text-muted/50 focus:placeholder:text-muted/50"
            />
          </figcaption>
        )}
      </figure>
    </Frame>
  );
}

// ─── Gallery ────────────────────────────────────────────────────────────────

function GalleryNode({ node, updateAttributes, editor, selected, extension }: ReactNodeViewProps) {
  const data = (node.attrs.data ?? {}) as Partial<GalleryBlockData>;
  return (
    <Frame selected={selected}>
      <GalleryBody
        data={data}
        readOnly={!editor.isEditable}
        update={(patch) => updateAttributes({ data: { ...((node.attrs.data ?? {}) as object), ...patch } })}
        meta={(extension.options as { meta?: Y.Map<any> | null }).meta ?? null}
      />
    </Frame>
  );
}

// ─── Tool block ─────────────────────────────────────────────────────────────

function ToolNode({ node, updateAttributes, editor, selected }: ReactNodeViewProps) {
  const tr = useT();
  const slug = (node.attrs.tool as string | null) ?? "radar-chart";
  const def = TOOL_BLOCKS[slug];
  return (
    <Frame selected={selected}>
      {def ? (
        <div className="rounded-xl border border-line bg-surface-2 p-4">
          <def.Component data={(node.attrs.data ?? {}) as Record<string, unknown>} readOnly={!editor.isEditable} onChange={(next) => updateAttributes({ data: next })} />
        </div>
      ) : (
        <div className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">{tr("card.blocks.toolNotInstalled")}</div>
      )}
    </Frame>
  );
}

// ─── Embedded document (live: edits sync with the source document) ──────────

function EmbedNode({ node, updateAttributes, editor, selected, extension }: ReactNodeViewProps) {
  const ws = useWorkspace();
  const panels = usePanels();
  const tr = useT();
  const term = useTerms();
  const [open, setOpen] = useState(false);
  const [resizing, setResizing] = useState(false);
  const readOnly = !editor.isEditable;
  const { docId, kind: fixedKind, height: rawHeight, config } = node.attrs as { docId: string | null; kind: string | null; height?: number; config?: Record<string, unknown> };
  const target = docId ? ws.docById.get(docId) : undefined;
  const isDoc = !fixedKind;
  const kind = fixedKind ?? target?.kind ?? "note";
  const kindName = isDoc && !docId ? tr.dyn("card.blocks.document", undefined, "Document") : term.kindLabel(kind);
  const height = Number(rawHeight) || (kind === "note" ? 260 : 400);
  const hostTitle = (extension.options as { title?: () => string }).title?.() ?? "";

  if (!docId) {
    if (readOnly) return null;
    const btn = "flex h-8 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition";
    return (
      <Frame selected={selected}>
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-dashed border-line p-4">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-white/[0.06] text-muted">
            <Icon name={isDoc ? "file-symlink" : KIND_META[kind]?.icon} size={18} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-medium">{tr("card.blocks.embedHeading", { kind: kindName })}</span>
            <span className="block text-xs text-muted">{isDoc ? tr("card.blocks.docHint") : tr("card.blocks.embedHint", { kind: kindName })}</span>
          </span>
          <div className="flex items-center gap-1.5">
            <Popover open={open} onOpenChange={setOpen}>
              <PopoverTrigger asChild>
                <button type="button" className={cn(btn, "border border-line hover:bg-white/5")}>
                  <Icon name="search" size={13} /> {tr("card.blocks.choose")}
                </button>
              </PopoverTrigger>
              <PopoverContent align="end" className="p-2">
                <CardPicker
                  kinds={isDoc ? DOC_EMBED_KINDS : [kind]}
                  placeholder={tr("card.blocks.searchKind", { kind: kindName })}
                  onPick={(id) => {
                    updateAttributes({ docId: id });
                    setOpen(false);
                  }}
                />
              </PopoverContent>
            </Popover>
            {!isDoc && (
              <button
                type="button"
                className={cn(btn, "bg-white/[0.08] hover:bg-white/[0.14]")}
                onClick={async () => {
                  const id = await ws.createDoc(kind, { open: false, title: tr("card.blocks.embedTitle", { card: hostTitle, kind: kindName }) });
                  updateAttributes({ docId: id });
                }}
              >
                <Icon name="plus" size={13} /> {tr("card.blocks.createNew")}
              </button>
            )}
          </div>
        </div>
      </Frame>
    );
  }

  return (
    <Frame selected={selected}>
      {/* Where this comes from: the source document, live. */}
      <div className="mb-1.5 flex h-7 items-center gap-1.5 text-xs text-muted">
        <Icon name={KIND_META[target?.kind ?? kind]?.icon ?? "file"} size={13} style={target ? { color: ws.docColor(target) } : undefined} />
        <button type="button" onClick={() => panels.open(docId)} className="max-w-[60%] truncate font-medium text-fg/85 hover:underline">
          {target?.title || kindName}
        </button>
        <span className="flex items-center gap-1 rounded-md bg-white/[0.06] px-1.5 py-px text-[10.5px]">
          <Icon name="refresh-cw" size={10} /> {tr("card.blocks.synced")}
        </span>
        <span className="flex-1" />
        <div className="flex items-center gap-0.5 opacity-0 transition group-hover/node:opacity-100 focus-within:opacity-100">
          <Tooltip content={tr("card.blocks.openInPanel")}>
            <button type="button" aria-label={tr("card.blocks.openInPanel")} onClick={() => panels.open(docId)} className="grid h-6 w-6 place-items-center rounded-md hover:bg-white/10 hover:text-fg">
              <Icon name="panel-right-open" size={13} />
            </button>
          </Tooltip>
          {!readOnly && (
            <Tooltip content={tr("card.blocks.changeEmbed", { kind: kindName })}>
              <button type="button" aria-label={tr("card.blocks.changeEmbed", { kind: kindName })} onClick={() => updateAttributes({ docId: null })} className="grid h-6 w-6 place-items-center rounded-md hover:bg-white/10 hover:text-fg">
                <Icon name="replace" size={13} />
              </button>
            </Tooltip>
          )}
        </div>
      </div>
      <div className="relative">
        <EmbeddedDoc
          docId={docId}
          readOnly={readOnly}
          height={height}
          embedConfig={config}
          onUpdateEmbedConfig={readOnly ? undefined : (patch) => updateAttributes({ config: { ...((node.attrs.config ?? {}) as object), ...patch } })}
        />
        {!readOnly && (
          <div
            role="separator"
            aria-orientation="horizontal"
            aria-label={tr("card.blocks.resize")}
            className="absolute inset-x-0 -bottom-2 flex h-4 cursor-row-resize items-center justify-center"
            onPointerDown={(e) => {
              e.preventDefault();
              const startY = e.clientY;
              setResizing(true);
              const onMove = (ev: PointerEvent) => updateAttributes({ height: Math.max(180, Math.min(900, height + ev.clientY - startY)) });
              const onUp = () => {
                setResizing(false);
                window.removeEventListener("pointermove", onMove);
                window.removeEventListener("pointerup", onUp);
              };
              window.addEventListener("pointermove", onMove);
              window.addEventListener("pointerup", onUp);
            }}
          >
            <span className={cn("h-1 w-10 rounded-full bg-fg/30 transition", resizing ? "opacity-100" : "opacity-0 group-hover/node:opacity-100")} />
          </div>
        )}
      </div>
    </Frame>
  );
}

/**
 * The block nodes with their editing UI. `meta` is the card's collab meta (gallery images can become
 * cover looks); `title` names newly created embedded documents.
 */
export function blockNodeViews(opts: { meta?: Y.Map<any> | null; title?: () => string } = {}): Extensions {
  return [
    MediaBlock.extend({
      addNodeView() {
        return ReactNodeViewRenderer(MediaNode, { stopEvent: ownEvents(this.editor) });
      },
    }),
    GalleryBlock.extend({
      addOptions: () => ({ meta: opts.meta ?? null }),
      addNodeView() {
        return ReactNodeViewRenderer(GalleryNode, { stopEvent: ownEvents(this.editor) });
      },
    }),
    ToolBlock.extend({
      addNodeView() {
        return ReactNodeViewRenderer(ToolNode, { stopEvent: ownEvents(this.editor) });
      },
    }),
    DocEmbed.extend({
      addOptions: () => ({ title: opts.title }),
      addNodeView() {
        return ReactNodeViewRenderer(EmbedNode, { stopEvent: ownEvents(this.editor) });
      },
    }),
  ];
}

/** Names of the schema nodes replaced by blockNodeViews(). */
export const BLOCK_NODE_NAMES = new Set(["mediaBlock", "galleryBlock", "toolBlock", "docEmbed"]);
