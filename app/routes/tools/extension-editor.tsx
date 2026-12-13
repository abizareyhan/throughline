// Extensions editor — code a sandboxed tool with a live preview (/worlds/:worldId/tools/extension/:toolId).
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useBlocker, useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { IconPicker } from "~/components/ui/IconPicker";
import { Input, Label, Select, Textarea } from "~/components/ui/Input";
import { Dialog, DialogContent, DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, Switch, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useCardHelpers } from "~/features/tools/cards";
import { findTool } from "~/features/tools/catalog.server";
import { SDK_DOCS, buildSrcdoc, useSandboxBridge } from "~/features/tools/sandbox";
import { ToolBadge, ToolGlyph } from "~/features/tools/ui";
import { requireWorld } from "~/lib/auth.server";
import { useWorkspace } from "~/workspace/context";
import type { Route } from "./+types/extension-editor";

export async function loader({ request, params }: Route.LoaderArgs) {
  const { user } = await requireWorld(request, params.worldId);
  const tool = await findTool(params.toolId, user.id);
  if (!tool || tool.creatorId !== user.id || tool.runtime !== "sandbox") throw new Response("Tool not found", { status: 404 });
  return { tool };
}

const CATEGORIES = ["Worldbuilding", "TTRPG", "Game Development", "Writing", "Screenwriting", "Comics", "Animation", "Audio", "Utilities"];

export default function WorkshopEditor({ loaderData }: Route.ComponentProps) {
  const { tool } = loaderData;
  const ws = useWorkspace();
  const navigate = useNavigate();
  const cards = useCardHelpers();

  const [code, setCode] = useState(tool.code ?? "");
  const [meta, setMeta] = useState({ name: tool.name, tagline: tool.tagline, description: tool.description, icon: tool.icon, category: tool.category });
  const [saved, setSaved] = useState({ code: tool.code ?? "", ...meta });
  const dirty = code !== saved.code || (Object.keys(meta) as Array<keyof typeof meta>).some((k) => meta[k] !== saved[k]);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"code" | "details" | "docs">("code");
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Preview
  const [previewCode, setPreviewCode] = useState(code);
  const [autoRun, setAutoRun] = useState(true);
  const [previewReadOnly, setPreviewReadOnly] = useState(false);
  const [previewData, setPreviewData] = useState<Record<string, unknown>>({});
  const [runId, setRunId] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const dataRef = useRef(previewData);
  dataRef.current = previewData;
  const iframeRef = useRef<HTMLIFrameElement>(null);

  useEffect(() => {
    if (!autoRun) return;
    const t = setTimeout(() => setPreviewCode(code), 600);
    return () => clearTimeout(t);
  }, [code, autoRun]);

  const srcdoc = useMemo(() => buildSrcdoc(previewCode, { accent: ws.world.theme?.accent }), [previewCode, ws.world.theme?.accent]);

  const bridge = useSandboxBridge(iframeRef, {
    init: () => ({ data: dataRef.current, readOnly: previewReadOnly, context: { preview: true, world: ws.world.name, document: "Preview" } }),
    getData: () => dataRef.current,
    setData: (obj) => {
      dataRef.current = obj;
      setPreviewData(obj);
    },
    patchData: (obj) => {
      const next = { ...dataRef.current, ...obj };
      dataRef.current = next;
      setPreviewData(next);
    },
    listCards: cards.list,
    getCard: cards.get,
    openCard: () => toast("lf.openCard opens the card in the World Editor (disabled in preview)."),
    toast: (m) => toast(m),
    onError: (m) => setLogs((l) => [...l.slice(-30), m]),
  });

  const save = useCallback(async () => {
    setSaving(true);
    try {
      await ws.api("tools", { body: { intent: "save-tool", id: tool.id, code, ...meta } });
      setSaved({ code, ...meta });
      return true;
    } catch {
      return false;
    } finally {
      setSaving(false);
    }
  }, [ws, tool.id, code, meta]);

  const publish = async () => {
    if (!(await save())) return;
    const res = await ws.api<{ status: string; version: string }>("tools", { body: { intent: "submit-tool", id: tool.id } });
    toast.success(res.status === "published" ? `Published v${res.version} — it's in the catalog now.` : "Submitted for review.");
    ws.revalidate();
  };

  const unpublish = async () => {
    await ws.api("tools", { body: { intent: "unpublish-tool", id: tool.id } });
    toast.success("Unpublished — back to draft.");
    ws.revalidate();
  };

  const remove = async () => {
    await ws.api("tools", { body: { intent: "delete-tool", id: tool.id } });
    setSaved({ code, ...meta });
    ws.revalidate();
    navigate(`${ws.base}/tools?view=extension`);
  };

  const tryInWorld = async () => {
    if (dirty && !(await save())) return;
    await ws.createDoc("tool", { toolId: tool.id, title: meta.name });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === "s") {
        e.preventDefault();
        void save();
      }
      if ((e.metaKey || e.ctrlKey) && e.key === "Enter") {
        e.preventDefault();
        setPreviewCode(code);
        setRunId((r) => r + 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [save, code]);

  const blocker = useBlocker(({ currentLocation, nextLocation }) => dirty && currentLocation.pathname !== nextLocation.pathname);
  useEffect(() => {
    const h = (e: BeforeUnloadEvent) => {
      if (dirty) e.preventDefault();
    };
    window.addEventListener("beforeunload", h);
    return () => window.removeEventListener("beforeunload", h);
  }, [dirty]);

  return (
    <div className="flex h-full flex-col gap-2 p-2">
      <header className="panel flex h-12 shrink-0 items-center gap-2 rounded-2xl px-2">
        <Tooltip content="Back to the Extensions">
          <Link to={`${ws.base}/tools?view=extension`} className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10" aria-label="Back">
            <Icon name="arrow-left" size={16} />
          </Link>
        </Tooltip>
        <ToolGlyph tool={{ slug: tool.slug, icon: meta.icon }} size={30} />
        <input
          value={meta.name}
          onChange={(e) => setMeta({ ...meta, name: e.target.value })}
          aria-label="Tool name"
          className="h-8 min-w-0 flex-1 rounded-lg bg-transparent px-2 text-sm font-medium outline-none hover:bg-white/5 focus:bg-white/5 sm:max-w-72"
        />
        <ToolBadge status={tool.status} />
        {tool.status === "published" && <span className="text-[11px] text-emerald-300">v{tool.version} live</span>}
        <div className="flex-1" />
        <span className="hidden text-[11px] text-muted sm:inline">{saving ? "Saving…" : dirty ? "Unsaved changes" : "Saved"}</span>
        <Button variant="panel" size="sm" onClick={() => void save()} disabled={!dirty || saving}>
          <Icon name="save" size={14} /> Save
        </Button>
        <Button variant="primary" size="sm" onClick={() => void publish()}>
          <Icon name="upload" size={14} /> {tool.status === "published" ? "Publish update" : "Publish"}
        </Button>
        <DropdownMenu>
          <DropdownTrigger asChild>
            <button aria-label="More" className="grid h-8 w-8 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
              <Icon name="ellipsis" size={16} />
            </button>
          </DropdownTrigger>
          <DropdownContent align="end" className="w-56">
            <DropdownItem icon="file-plus" onSelect={() => void tryInWorld()}>
              New document with this tool
            </DropdownItem>
            {tool.status === "published" && (
              <DropdownItem icon="external-link" onSelect={() => window.open(`/t/${tool.slug}`, "_blank")}>
                Open tool page
              </DropdownItem>
            )}
            {tool.status !== "draft" && (
              <DropdownItem icon="eye-off" onSelect={() => void unpublish()}>
                Unpublish
              </DropdownItem>
            )}
            <DropdownItem icon="trash-2" danger onSelect={() => setConfirmDelete(true)}>
              Delete tool
            </DropdownItem>
          </DropdownContent>
        </DropdownMenu>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-2 lg:flex-row">
        {/* Left: code / details / docs */}
        <section className="panel flex min-h-[320px] min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
          <div className="flex h-10 shrink-0 items-center gap-1 border-b border-line/60 px-2">
            {(
              [
                ["code", "Code", "code-xml"],
                ["details", "Details", "info"],
                ["docs", "SDK", "book-open"],
              ] as const
            ).map(([k, label, icon]) => (
              <button
                key={k}
                onClick={() => setTab(k)}
                className={cn("flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs font-medium", tab === k ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
              >
                <Icon name={icon} size={13} /> {label}
              </button>
            ))}
            <div className="flex-1" />
            <span className="hidden font-mono text-[10px] text-muted md:inline">⌘S save · ⌘↵ run · Tab indents</span>
          </div>
          {tab === "code" && <CodeArea value={code} onChange={setCode} />}
          {tab === "details" && (
            <div className="space-y-4 overflow-y-auto p-5 scrollbar-thin">
              <div>
                <Label htmlFor="wt-tagline">Tagline</Label>
                <Input id="wt-tagline" value={meta.tagline} maxLength={120} onChange={(e) => setMeta({ ...meta, tagline: e.target.value })} />
              </div>
              <div>
                <Label htmlFor="wt-desc">Description</Label>
                <Textarea id="wt-desc" rows={5} value={meta.description} onChange={(e) => setMeta({ ...meta, description: e.target.value })} placeholder="What does it do? Who is it for?" />
              </div>
              <div>
                <Label htmlFor="wt-cat">Category</Label>
                <Select id="wt-cat" value={meta.category} onChange={(e) => setMeta({ ...meta, category: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </Select>
              </div>
              <div>
                <Label>Icon</Label>
                <IconPicker
                  value={meta.icon}
                  onChange={(i) => setMeta({ ...meta, icon: i })}
                  trigger={
                    <button type="button" aria-label="Choose icon" className="flex h-9 w-full items-center gap-2.5 rounded-lg border border-line bg-white/[0.04] px-3 text-sm transition hover:bg-white/[0.07]">
                      <Icon name={meta.icon} size={16} className="text-accent" />
                      <span className="min-w-0 flex-1 truncate text-left font-mono text-xs">{meta.icon}</span>
                      <span className="text-xs text-muted">Change</span>
                    </button>
                  }
                />
              </div>
            </div>
          )}
          {tab === "docs" && <SdkDocs />}
        </section>

        {/* Right: live preview */}
        <section className="panel flex min-h-[320px] min-w-0 flex-1 flex-col overflow-hidden rounded-2xl">
          <div className="flex h-10 shrink-0 items-center gap-2 border-b border-line/60 px-3">
            <span className="text-xs font-medium">Preview</span>
            <span className="rounded bg-white/5 px-1.5 py-px font-mono text-[10px] text-muted">sandboxed</span>
            <div className="flex-1" />
            <label className="flex items-center gap-1.5 text-[11px] text-muted">
              <Switch checked={previewReadOnly} onCheckedChange={(v) => (setPreviewReadOnly(v), setRunId((r) => r + 1))} /> Viewer
            </label>
            <label className="flex items-center gap-1.5 text-[11px] text-muted">
              <Switch checked={autoRun} onCheckedChange={setAutoRun} /> Auto-run
            </label>
            <Tooltip content="Run (⌘↵)">
              <button
                aria-label="Run"
                onClick={() => {
                  setPreviewCode(code);
                  setRunId((r) => r + 1);
                  setLogs([]);
                }}
                className="grid h-7 w-7 place-items-center rounded-lg text-fg/80 hover:bg-white/10"
              >
                <Icon name="play" size={14} />
              </button>
            </Tooltip>
          </div>
          <iframe
            key={runId}
            ref={iframeRef}
            title="Tool preview"
            sandbox="allow-scripts"
            srcDoc={srcdoc}
            className="min-h-0 w-full flex-1 bg-black/20"
          />
          <PreviewData
            data={previewData}
            logs={logs}
            onClearLogs={() => setLogs([])}
            onChange={(d) => {
              dataRef.current = d;
              setPreviewData(d);
              bridge.push(d);
            }}
          />
        </section>
      </div>

      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent title={`Delete “${meta.name}”?`} description="The tool leaves the catalog and every world it's installed in. Documents made with it are kept but can't be edited.">
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button variant="danger" onClick={() => (setConfirmDelete(false), void remove())}>
              Delete tool
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={blocker.state === "blocked"} onOpenChange={(o) => !o && blocker.reset?.()}>
        <DialogContent title="Leave without saving?" description="Your latest changes to this tool haven't been saved.">
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => blocker.reset?.()}>
              Stay
            </Button>
            <Button variant="danger" onClick={() => blocker.proceed?.()}>
              Discard changes
            </Button>
            <Button
              variant="primary"
              onClick={async () => {
                if (await save()) blocker.proceed?.();
              }}
            >
              Save & leave
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** A monospace textarea with a synced line-number gutter. */
function CodeArea({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const gutter = useRef<HTMLDivElement>(null);
  const lines = value.split("\n").length;
  return (
    <div className="relative flex min-h-0 flex-1 bg-black/25 font-mono text-[12.5px] leading-[1.6]">
      <div ref={gutter} aria-hidden className="w-11 shrink-0 overflow-hidden border-r border-line/50 py-3 pr-2 text-right text-muted/50 select-none">
        {Array.from({ length: lines }, (_, i) => (
          <div key={i}>{i + 1}</div>
        ))}
      </div>
      <textarea
        value={value}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-label="Tool code"
        onChange={(e) => onChange(e.target.value)}
        onScroll={(e) => {
          if (gutter.current) gutter.current.scrollTop = e.currentTarget.scrollTop;
        }}
        onKeyDown={(e) => {
          if (e.key !== "Tab") return;
          e.preventDefault();
          const el = e.currentTarget;
          const { selectionStart: s, selectionEnd: end } = el;
          if (e.shiftKey) {
            const lineStart = value.lastIndexOf("\n", s - 1) + 1;
            if (value.slice(lineStart, lineStart + 2) === "  ") {
              onChange(value.slice(0, lineStart) + value.slice(lineStart + 2));
              requestAnimationFrame(() => el.setSelectionRange(Math.max(lineStart, s - 2), Math.max(lineStart, end - 2)));
            }
            return;
          }
          onChange(value.slice(0, s) + "  " + value.slice(end));
          requestAnimationFrame(() => el.setSelectionRange(s + 2, s + 2));
        }}
        className="min-h-0 flex-1 resize-none overflow-auto bg-transparent px-3 py-3 whitespace-pre text-fg/90 outline-none scrollbar-thin"
      />
    </div>
  );
}

function PreviewData({
  data,
  logs,
  onChange,
  onClearLogs,
}: {
  data: Record<string, unknown>;
  logs: string[];
  onChange: (d: Record<string, unknown>) => void;
  onClearLogs: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    if (open) setDraft(JSON.stringify(data, null, 2));
  }, [data, open]);
  return (
    <div className="shrink-0 border-t border-line/60">
      <div className="flex h-9 items-center gap-2 px-3 text-[11px] text-muted">
        <button onClick={() => setOpen(!open)} className="flex items-center gap-1 hover:text-fg">
          <Icon name={open ? "chevron-down" : "chevron-right"} size={13} /> Preview data
        </button>
        <span className="font-mono">{JSON.stringify(data).length} bytes</span>
        {logs.length > 0 && (
          <button onClick={onClearLogs} className="ml-auto flex items-center gap-1 text-rose-300 hover:text-rose-200">
            <Icon name="circle-alert" size={12} /> {logs.length} error{logs.length === 1 ? "" : "s"} · clear
          </button>
        )}
        {!logs.length && (
          <button onClick={() => onChange({})} className="ml-auto hover:text-fg">
            Reset data
          </button>
        )}
      </div>
      {logs.length > 0 && (
        <div className="max-h-24 overflow-y-auto border-t border-line/40 bg-rose-500/5 px-3 py-1.5 font-mono text-[11px] text-rose-200 scrollbar-thin">
          {logs.map((l, i) => (
            <div key={i}>{l}</div>
          ))}
        </div>
      )}
      {open && (
        <div className="border-t border-line/40 p-2">
          <textarea
            value={draft}
            spellCheck={false}
            onChange={(e) => {
              setDraft(e.target.value);
              try {
                const parsed = JSON.parse(e.target.value);
                if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) throw new Error("Data must be an object");
                setErr(null);
              } catch (x) {
                setErr((x as Error).message);
              }
            }}
            onBlur={() => {
              if (err) return;
              try {
                onChange(JSON.parse(draft));
              } catch {
                /* ignore */
              }
            }}
            className="h-36 w-full resize-none rounded-lg border border-line bg-black/30 p-2 font-mono text-[11px] outline-none scrollbar-thin"
          />
          {err && <div className="mt-1 text-[11px] text-rose-300">{err}</div>}
        </div>
      )}
    </div>
  );
}

function SdkDocs() {
  return (
    <div className="space-y-5 overflow-y-auto p-5 text-sm scrollbar-thin">
      <div>
        <h3 className="font-heading text-base font-semibold">How extensions work</h3>
        <p className="mt-1.5 text-muted">
          A tool is one HTML file. Each document made with it runs your file in a sandboxed frame and stores a JSON object you control. Changes you
          save with <code className="font-mono text-fg">lf.setData</code> sync live to everyone in the world, just like cards and maps.
        </p>
      </div>
      <div className="space-y-2">
        {SDK_DOCS.map((d) => (
          <div key={d.sig} className="rounded-lg border border-line bg-white/[0.03] px-3 py-2">
            <code className="font-mono text-[12px] text-accent">{d.sig}</code>
            <p className="mt-0.5 text-xs text-muted">{d.text}</p>
          </div>
        ))}
      </div>
      <div>
        <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">Example</h4>
        <pre className="mt-2 overflow-x-auto rounded-lg bg-black/30 p-3 font-mono text-[11.5px] leading-relaxed text-fg/85">{`<button id="b">Roll a d20</button> <span id="out"></span>
<script>
  lf.ready(({ data }) => show(data.last));
  lf.onData((d) => show(d.last));
  function show(n) { document.getElementById("out").textContent = n ?? "–"; }
  document.getElementById("b").onclick = () => {
    const last = 1 + Math.floor(Math.random() * 20);
    lf.setData({ last });
    show(last);
  };
</script>`}</pre>
      </div>
      <div>
        <h4 className="text-xs font-semibold tracking-wide text-muted uppercase">Sandbox rules</h4>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-muted">
          <li>Scripts and styles may be inline or loaded from https CDNs. Network requests (fetch, XHR, WebSocket) are blocked.</li>
          <li>No cookies, storage of the host page or access to the page around the frame.</li>
          <li>
            Use the CSS variables <code className="font-mono">--tl-accent</code> and <code className="font-mono">--tl-text</code> to match the world's theme.
          </li>
          <li>Tool data is limited to 1 MB per document.</li>
        </ul>
      </div>
    </div>
  );
}
