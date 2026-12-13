import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { useWorkspace } from "./context";
import type { EditorDoc } from "./editor-types";

interface Rev {
  id: string;
  title: string;
  label: string | null;
  createdAt: string;
  author: string | null;
  preview: string;
}

/** Tiny line diff (LCS) for comparing a revision with the current text. */
function diffLines(a: string[], b: string[]) {
  const n = a.length;
  const m = b.length;
  const dp = Array.from({ length: n + 1 }, () => new Array<number>(m + 1).fill(0));
  for (let i = n - 1; i >= 0; i--) for (let j = m - 1; j >= 0; j--) dp[i][j] = a[i] === b[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const out: Array<{ t: "same" | "add" | "del"; s: string }> = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) (out.push({ t: "same", s: a[i] }), i++, j++);
    else if (dp[i + 1][j] >= dp[i][j + 1]) out.push({ t: "del", s: a[i++] });
    else out.push({ t: "add", s: b[j++] });
  }
  while (i < n) out.push({ t: "del", s: a[i++] });
  while (j < m) out.push({ t: "add", s: b[j++] });
  return out;
}

/** Version history drawer: automatic snapshots + named versions, diff and restore. */
export function VersionHistory({ doc, onClose }: { doc: EditorDoc; onClose: () => void }) {
  const ws = useWorkspace();
  const t = useT();
  const [revs, setRevs] = useState<Rev[] | null>(null);
  const [active, setActive] = useState<string | null>(null);
  const [revText, setRevText] = useState<string>("");
  const [current, setCurrent] = useState<string>("");
  const [label, setLabel] = useState("");

  const load = () =>
    ws.api<{ revisions: Rev[] }>(`revisions/${doc.id}`).then((d) => {
      setRevs(d.revisions);
      if (d.revisions[0] && !active) setActive(d.revisions[0].id);
    });

  useEffect(() => {
    load();
    ws.api<{ doc: { contentText: string } }>(`docs?id=${doc.id}`).then((d) => setCurrent(d.doc.contentText ?? ""));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [doc.id]);

  useEffect(() => {
    if (!active) return;
    ws.api<{ revision: { contentText: string } }>(`revisions/${doc.id}?id=${active}`).then((d) => setRevText(d.revision.contentText ?? ""));
  }, [active, doc.id, ws]);

  const diff = useMemo(() => diffLines(revText.split("\n").filter(Boolean), current.split("\n").filter(Boolean)), [revText, current]);

  return (
    <div className="absolute inset-0 z-20 flex bg-black/30 backdrop-blur-[2px] animate-fade-in" onClick={onClose}>
      <div className="panel-raised ml-auto flex h-full w-[min(100%,640px)] flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line p-3">
          <Icon name="history" size={16} />
          <h3 className="flex-1 text-sm font-semibold">{t("workspace.versionHistory")}</h3>
          <button aria-label={t("common.close")} onClick={onClose} className="rounded p-1 hover:bg-white/10">
            <Icon name="x" size={15} />
          </button>
        </div>
        <div className="grid min-h-0 flex-1 grid-cols-[210px_1fr]">
          <div className="flex min-h-0 flex-col border-r border-line">
            {ws.canEdit && (
              <form
                className="flex gap-1 p-2"
                onSubmit={async (e) => {
                  e.preventDefault();
                  await ws.api(`revisions/${doc.id}`, { body: { intent: "snapshot", label: label || t("workspace.version.defaultLabel") } });
                  setLabel("");
                  toast.success(t("workspace.version.saved"));
                  load();
                }}
              >
                <Input value={label} onChange={(e) => setLabel(e.target.value)} placeholder={t("workspace.version.namePlaceholder")} className="h-8 text-xs" />
                <Button type="submit" size="icon" variant="panel" aria-label={t("workspace.version.save")}>
                  <Icon name="bookmark-plus" size={14} />
                </Button>
              </form>
            )}
            <div className="min-h-0 flex-1 overflow-y-auto p-1 scrollbar-thin">
              {revs === null && <div className="p-3 text-xs text-muted">{t("common.loading")}</div>}
              {revs?.length === 0 && <div className="p-3 text-xs text-muted">{t("workspace.version.empty")}</div>}
              {revs?.map((r) => (
                <button
                  key={r.id}
                  onClick={() => setActive(r.id)}
                  className={cn("w-full rounded-lg px-2 py-1.5 text-left", active === r.id ? "bg-white/10" : "hover:bg-white/5")}
                >
                  <div className="truncate text-[13px]">{r.label ?? t.relative(r.createdAt)}</div>
                  <div className="text-[11px] text-muted">
                    {t.date(r.createdAt, { dateStyle: "medium", timeStyle: "short" })} {r.author ? `· ${r.author}` : ""}
                  </div>
                </button>
              ))}
            </div>
          </div>
          <div className="flex min-h-0 flex-col">
            <div className="flex items-center gap-2 border-b border-line px-3 py-2 text-xs text-muted">
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-rose-400" /> {t("workspace.version.onlyHere")}
              </span>
              <span className="flex items-center gap-1">
                <span className="h-2 w-2 rounded-full bg-emerald-400" /> {t("workspace.version.addedSince")}
              </span>
              <div className="flex-1" />
              {ws.canEdit && active && (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={async () => {
                    await ws.api(`revisions/${doc.id}`, { body: { intent: "restore", revisionId: active } });
                    toast.success(t("workspace.version.restored"));
                    onClose();
                  }}
                >
                  {t("workspace.version.restore")}
                </Button>
              )}
            </div>
            <div className="min-h-0 flex-1 space-y-0.5 overflow-y-auto p-3 font-mono text-[12px] leading-relaxed scrollbar-thin">
              {diff.map((l, i) => (
                <div
                  key={i}
                  className={cn(
                    "rounded px-1.5 whitespace-pre-wrap",
                    l.t === "del" && "bg-rose-500/15 text-rose-200",
                    l.t === "add" && "bg-emerald-500/15 text-emerald-200",
                    l.t === "same" && "text-fg/70",
                  )}
                >
                  {l.t === "del" ? "− " : l.t === "add" ? "+ " : "  "}
                  {l.s}
                </div>
              ))}
              {!diff.length && <div className="text-muted">{t("workspace.version.noText")}</div>}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
