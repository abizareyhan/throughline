// Documents of kind "tool": built-in React tool views keyed by tool slug, or a extension running
// in a sandboxed iframe with the lf SDK bridged to this document's collab data (key "data").
import { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import { toast } from "sonner";
import { useYObserve } from "~/collab/client";
import { Icon } from "~/components/ui/Icon";
import { useWorkspace } from "~/workspace/context";
import type { DocEditorProps } from "~/workspace/editor-types";
import { useCardHelpers } from "./cards";
import { REMOVED_TOOL_SLUGS, slugFromBuiltinId } from "./catalog";
import { buildSrcdoc, useSandboxBridge } from "./sandbox";
import { ToolGlyph } from "./ui";

const BUILTIN_VIEWS: Record<string, React.LazyExoticComponent<React.ComponentType<DocEditorProps>>> = {
  table: lazy(() => import("./builtin/TableTool")),
  embed: lazy(() => import("./builtin/EmbedTool")),
  dictionary: lazy(() => import("./builtin/DictionaryTool")),
  "radar-chart": lazy(() => import("./builtin/RadarChartTool")),
};

export default function SandboxToolEditor(props: DocEditorProps) {
  const ws = useWorkspace();
  const { doc } = props;
  const installed = !doc.toolId || ws.tools.some((t) => t.id === doc.toolId);
  const readOnly = !!props.readOnly || !installed;
  const slug = slugFromBuiltinId(doc.toolId);
  const View = slug ? BUILTIN_VIEWS[slug] : undefined;
  if (slug && (REMOVED_TOOL_SLUGS as readonly string[]).includes(slug))
    return <div className="grid h-full place-items-center p-6 text-center text-sm text-muted">This tool was removed from Throughline. The document is kept, but it can't be opened any more.</div>;

  return (
    <div className="flex h-full flex-col">
      {!installed && !props.embedded && <NotInstalledBanner toolId={doc.toolId!} />}
      <div className="relative min-h-0 flex-1">
        {View ? (
          <Suspense fallback={<div className="grid h-full place-items-center text-sm text-muted">Loading tool…</div>}>
            <View {...props} readOnly={readOnly} />
          </Suspense>
        ) : doc.toolId ? (
          <SandboxRunner {...props} readOnly={readOnly} />
        ) : (
          <div className="grid h-full place-items-center p-6 text-center text-sm text-muted">This document isn't attached to a tool.</div>
        )}
      </div>
    </div>
  );
}

function NotInstalledBanner({ toolId }: { toolId: string }) {
  const ws = useWorkspace();
  const [busy, setBusy] = useState(false);
  return (
    <div className="flex shrink-0 items-center gap-2 border-b border-amber-400/20 bg-amber-400/10 px-3 py-1.5 text-xs text-amber-100">
      <Icon name="package-x" size={14} />
      <span className="flex-1">This tool was removed from the world, so its documents are read-only.</span>
      {ws.canEdit && (
        <button
          disabled={busy}
          onClick={async () => {
            setBusy(true);
            try {
              await ws.api("tools", { body: { intent: "install", toolId } });
              ws.revalidate();
            } finally {
              setBusy(false);
            }
          }}
          className="h-6 rounded-md bg-amber-300/20 px-2 font-medium hover:bg-amber-300/30"
        >
          Reinstall
        </button>
      )}
    </div>
  );
}

interface RemoteTool {
  id: string;
  slug: string;
  name: string;
  icon: string;
  version: string;
  status: string;
  creatorId: string | null;
  code: string | null;
}

function SandboxRunner({ doc, collab, embedded, readOnly = false }: DocEditorProps) {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const cards = useCardHelpers();
  const [tool, setTool] = useState<RemoteTool | null>(null);
  const [missing, setMissing] = useState(false);
  const [height, setHeight] = useState(320);
  const [errors, setErrors] = useState<string[]>([]);
  const iframe = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    let alive = true;
    fetch(`/api/worlds/${ws.world.id}/tools?id=${encodeURIComponent(doc.toolId!)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject()))
      .then((d) => alive && setTool(d.tool))
      .catch(() => alive && setMissing(true));
    return () => {
      alive = false;
    };
  }, [doc.toolId, ws.world.id]);

  useYObserve(collab.data);
  const data = (collab.data.get("data") as Record<string, unknown> | undefined) ?? {};
  const dataRef = useRef(data);
  dataRef.current = data;

  const bridge = useSandboxBridge(iframe, {
    init: () => ({ data: dataRef.current, readOnly, context: { world: ws.world.name, document: doc.title, embedded: !!embedded } }),
    getData: () => dataRef.current,
    setData: (obj) => collab.data.set("data", obj),
    patchData: (obj) => collab.data.set("data", { ...dataRef.current, ...obj }),
    listCards: cards.list,
    getCard: cards.get,
    openCard: (id) => ws.docById.has(id) && navigate(ws.docHref(id)),
    toast: (m) => toast(m),
    onResize: (h) => embedded && setHeight(Math.min(1200, Math.max(120, h))),
    onError: (m) => setErrors((e) => [...e.slice(-10), m]),
  });

  // Push remote edits into the tool (our own writes are local transactions and are skipped).
  useEffect(() => {
    const h = (e: { keysChanged: Set<string> }, tr: { local: boolean }) => {
      if (!tr.local && e.keysChanged.has("data")) bridge.push((collab.data.get("data") as Record<string, unknown>) ?? {});
    };
    collab.data.observe(h as never);
    return () => collab.data.unobserve(h as never);
  }, [collab.data, bridge]);

  const srcdoc = useMemo(() => (tool?.code ? buildSrcdoc(tool.code, { accent: ws.world.theme?.accent }) : ""), [tool?.code, ws.world.theme?.accent]);

  if (missing)
    return (
      <div className="grid h-full place-items-center p-6 text-center text-sm text-muted">
        <div>
          <Icon name="package-x" size={22} className="mx-auto mb-2" />
          This extension is no longer available. The document's data is kept.
        </div>
      </div>
    );
  if (!tool) return <div className="grid h-full place-items-center text-sm text-muted">Loading tool…</div>;

  return (
    <div className="flex h-full flex-col">
      {!embedded && (
        <div className="flex h-9 shrink-0 items-center gap-2 border-b border-line/60 px-3 text-xs">
          <ToolGlyph tool={tool} size={20} className="rounded-md" />
          <span className="font-medium">{tool.name}</span>
          <span className="text-muted">v{tool.version} · extension</span>
          {errors.length > 0 && (
            <button onClick={() => setErrors([])} aria-label={errors.join("\n")} className="flex items-center gap-1 text-rose-300">
              <Icon name="circle-alert" size={12} /> {errors.length}
            </button>
          )}
          <div className="flex-1" />
          {tool.creatorId === ws.user.id && (
            <Link to={`${ws.base}/tools/extension/${tool.id}`} className="flex items-center gap-1 text-muted hover:text-fg">
              <Icon name="code-xml" size={12} /> Edit code
            </Link>
          )}
        </div>
      )}
      <iframe
        ref={iframe}
        title={tool.name}
        sandbox="allow-scripts"
        srcDoc={srcdoc}
        className="w-full flex-1 bg-transparent"
        style={embedded ? { height, flex: "none" } : undefined}
      />
    </div>
  );
}
