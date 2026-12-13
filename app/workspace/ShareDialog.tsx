import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Dialog, DialogContent } from "~/components/ui/Overlay";
import { useT } from "~/i18n/react";
import { useDocTitle } from "./contentLang";
import { useWorkspace } from "./context";
import type { EditorDoc } from "./editor-types";

interface Link {
  id: string;
  permission: "view" | "edit";
  createdAt: string;
}

export function ShareDialog({ doc, open, onOpenChange }: { doc: EditorDoc; open: boolean; onOpenChange: (o: boolean) => void }) {
  const ws = useWorkspace();
  const t = useT();
  const titleOf = useDocTitle();
  const [links, setLinks] = useState<Link[]>([]);
  const origin = typeof window !== "undefined" ? window.location.origin : "";

  const load = () => ws.api<{ links: Link[] }>(`share?docId=${doc.id}`).then((d) => setLinks(d.links));
  useEffect(() => {
    if (open) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const create = async (permission: "view" | "edit") => {
    const { url } = await ws.api<{ url: string }>("share", { body: { docId: doc.id, permission } });
    await navigator.clipboard.writeText(origin + url).catch(() => {});
    toast.success(t("workspace.share.created"));
    load();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("workspace.share.title", { title: titleOf(ws.docById.get(doc.id) ?? doc) })} description={t("workspace.share.description")}>
        <div className="space-y-2">
          {links.map((l) => (
            <div key={l.id} className="flex items-center gap-2 rounded-lg border border-line px-2.5 py-2 text-sm">
              <Icon name={l.permission === "edit" ? "pencil" : "eye"} size={14} className="text-muted" />
              <span className="flex-1 truncate font-mono text-xs">{`${origin}/share/${l.id}`}</span>
              <span className="text-[11px] text-muted">{l.permission === "edit" ? t("workspace.share.canEdit") : t("workspace.share.canView")}</span>
              <button
                aria-label={t("common.copyLink")}
                onClick={() => navigator.clipboard.writeText(`${origin}/share/${l.id}`).then(() => toast.success(t("common.copied")))}
                className="rounded p-1 hover:bg-white/10"
              >
                <Icon name="copy" size={13} />
              </button>
              {ws.canEdit && (
                <button
                  aria-label={t("workspace.share.revoke")}
                  onClick={async () => {
                    await ws.api("share", { method: "DELETE", body: { id: l.id } });
                    load();
                  }}
                  className="rounded p-1 text-rose-300 hover:bg-white/10"
                >
                  <Icon name="trash-2" size={13} />
                </button>
              )}
            </div>
          ))}
          {!links.length && <p className="text-sm text-muted">{t("workspace.share.none")}</p>}
        </div>
        {ws.canEdit && (
          <div className="mt-4 flex flex-wrap gap-2">
            <Button variant="panel" size="sm" onClick={() => create("view")}>
              <Icon name="eye" size={13} /> {t("workspace.share.createView")}
            </Button>
            <Button variant="panel" size="sm" onClick={() => create("edit")}>
              <Icon name="pencil" size={13} /> {t("workspace.share.createEdit")}
            </Button>
            <div className="flex-1" />
            <Button
              variant="ghost"
              size="sm"
              onClick={async () => {
                await ws.updateDoc(doc.id, { hidden: !doc.hidden });
                toast.success(doc.hidden ? t("workspace.share.visibleOnWiki") : t("workspace.hiddenFromWiki"));
              }}
            >
              <Icon name={doc.hidden ? "eye" : "eye-off"} size={13} /> {doc.hidden ? t("workspace.showOnWiki") : t("workspace.hideFromWiki")}
            </Button>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
