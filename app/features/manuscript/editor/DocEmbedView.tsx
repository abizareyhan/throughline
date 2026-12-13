// Documents embedded in a chapter (docEmbed nodes): shown live and read-only while writing — e.g. a chat
// scene. Publishing freezes chats into the chapter (see app/features/tools/chat/snapshot.server.ts).
import { NodeViewWrapper, ReactNodeViewRenderer, type NodeViewProps } from "@tiptap/react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { DocEmbed } from "~/editor/extensions";
import { EmbeddedDoc } from "~/workspace/EditorHost";
import { useWorkspace } from "~/workspace/context";

function DocEmbedNode({ node, deleteNode, editor, selected }: NodeViewProps) {
  const ws = useWorkspace();
  const docId = String(node.attrs.docId ?? "");
  const d = ws.docById.get(docId);
  return (
    <NodeViewWrapper className={cn("my-6 rounded-2xl p-1", selected && "ring-2 ring-accent/60")} contentEditable={false} data-drag-handle="">
      <div className="mb-1.5 flex items-center gap-2 px-1 font-sans text-xs text-muted">
        <Icon name={d ? ws.docIcon(d) : "file"} size={13} />
        <span className="min-w-0 flex-1 truncate">{d?.title ?? "Embedded document"}</span>
        <span className="hidden sm:inline">Readers see it exactly like this</span>
        {editor.isEditable && (
          <button type="button" onClick={deleteNode} className="flex items-center gap-1 rounded-md px-1.5 py-0.5 hover:bg-white/10 hover:text-fg">
            <Icon name="x" size={12} /> Remove
          </button>
        )}
      </div>
      {docId ? <EmbeddedDoc docId={docId} readOnly height={Number(node.attrs.height) || 620} /> : null}
    </NodeViewWrapper>
  );
}

export const ManuscriptDocEmbed = DocEmbed.extend({
  addNodeView() {
    return ReactNodeViewRenderer(DocEmbedNode);
  },
});
