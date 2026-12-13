import { Suspense, lazy, useEffect, useState } from "react";
import { useCollabDoc, type CollabHandle } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { useT } from "~/i18n/react";
import { useWorkspace } from "./context";
import type { DocEditorProps, EditorDoc } from "./editor-types";

type EditorComponent = React.ComponentType<DocEditorProps>;

/** Lazy editors per document kind (keeps Leaflet/React Flow/etc. out of SSR and the main bundle). */
export const EDITORS: Record<string, React.LazyExoticComponent<EditorComponent>> = {
  card: lazy(() => import("~/features/card/CardEditor")),
  note: lazy(() => import("~/features/card/NoteEditor")),
  draft: lazy(() => import("~/features/card/NoteEditor")),
  map: lazy(() => import("~/features/map/MapEditor")),
  canvas: lazy(() => import("~/features/canvas/CanvasEditor")),
  tree: lazy(() => import("~/features/tree/TreeEditor")),
  timeline: lazy(() => import("~/features/timeline/TimelineEditor")),
  graph: lazy(() => import("~/features/graph/GraphDocEditor")),
  dialogue: lazy(() => import("~/features/tools/DialogueEditor")),
  chat: lazy(() => import("~/features/tools/chat/ChatEditor")),
  soundscape: lazy(() => import("~/features/tools/SoundscapeEditor")),
  tradeRoutes: lazy(() => import("~/features/tools/TradeRoutesEditor")),
  tool: lazy(() => import("~/features/tools/SandboxToolEditor")),
};

export function useDocCollab(doc: Pick<EditorDoc, "id">, readOnly?: boolean) {
  const ws = useWorkspace();
  return useCollabDoc(doc.id, {
    url: ws.collabUrl,
    token: ws.token,
    user: { id: ws.user.id, name: ws.user.username, color: ws.user.avatarColor },
    readOnly: readOnly || !ws.canEdit,
  });
}

export function EditorLoading({ collab }: { collab: CollabHandle | null }) {
  const tr = useT();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 4000);
    return () => clearTimeout(t);
  }, []);
  if (collab?.error)
    return (
      <div className="grid h-full place-items-center p-6 text-center text-sm text-rose-200">
        <div>
          <Icon name="lock" className="mx-auto mb-2" />
          {collab.error}
        </div>
      </div>
    );
  return (
    <div className="grid h-full place-items-center p-6 text-center text-sm text-muted">
      <div>
        <Icon name="loader-circle" className="mx-auto mb-2 animate-spin" />
        {slow && collab?.status !== "connected" ? (
          <>
            {tr("workspace.editor.unreachable")}
            <div className="mt-1 text-xs">
              {/* cast: t.rich's `RichVars & Vars` param type rejects React nodes */}
              {tr.rich("workspace.editor.startCollab", { cmd: <code className="rounded bg-white/10 px-1">npm run dev:collab</code> } as never)}
            </div>
          </>
        ) : (
          tr("common.opening")
        )}
      </div>
    </div>
  );
}

/** Renders the right editor for a document, given a live collab handle. */
export function EditorBody({
  doc,
  collab,
  embedded,
  readOnly,
  embedConfig,
  onUpdateEmbedConfig,
}: {
  doc: EditorDoc;
  collab: CollabHandle | null;
  embedded?: boolean;
  readOnly?: boolean;
  embedConfig?: Record<string, unknown>;
  onUpdateEmbedConfig?: (patch: Record<string, unknown>) => void;
}) {
  const ws = useWorkspace();
  const tr = useT();
  const Editor = EDITORS[doc.kind];
  if (!Editor) return <div className="p-6 text-sm text-muted">{tr("workspace.editor.noEditor", { kind: doc.kind })}</div>;
  if (!collab || !collab.synced) return <EditorLoading collab={collab} />;
  return (
    <Suspense fallback={<EditorLoading collab={collab} />}>
      <Editor
        doc={doc}
        collab={collab}
        embedded={embedded}
        readOnly={readOnly || collab.readOnly || !ws.canEdit}
        embedConfig={embedConfig}
        onUpdateEmbedConfig={onUpdateEmbedConfig}
      />
    </Suspense>
  );
}

/** A document embedded in another (card blocks, Manuscript side panel). Fetches its own summary. */
export function EmbeddedDoc({
  docId,
  readOnly,
  height = 380,
  embedConfig,
  onUpdateEmbedConfig,
}: {
  docId: string;
  readOnly?: boolean;
  height?: number;
  embedConfig?: Record<string, unknown>;
  onUpdateEmbedConfig?: (patch: Record<string, unknown>) => void;
}) {
  const ws = useWorkspace();
  const [doc, setDoc] = useState<EditorDoc | null>(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    let alive = true;
    fetch(`/api/worlds/${ws.world.id}/docs?id=${docId}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => alive && setDoc({ ...d.doc, updatedAt: d.doc.updatedAt }))
      .catch(() => alive && setMissing(true));
    return () => {
      alive = false;
    };
  }, [docId, ws.world.id]);
  const collab = useDocCollab({ id: docId }, readOnly);
  const tr = useT();
  if (missing) return <div className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">{tr("workspace.editor.deleted")}</div>;
  return (
    <div className="overflow-hidden rounded-xl border border-line bg-black/10" style={{ height }}>
      {doc ? (
        <EditorBody
          doc={doc}
          collab={collab}
          embedded
          readOnly={readOnly}
          embedConfig={embedConfig}
          onUpdateEmbedConfig={onUpdateEmbedConfig}
        />
      ) : (
        <EditorLoading collab={null} />
      )}
    </div>
  );
}
