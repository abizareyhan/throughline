// Publish popover (in-app): visibility, password, share image, address, auto-publish, diff, actions.
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { DropdownContent, DropdownItem, DropdownMenu, DropdownTrigger, Popover, PopoverContent, PopoverTrigger, Switch } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import type { WikiChange, WikiStatus } from "./data.server";
import { KIND_LABELS } from "./model";
import { VISIBILITY_OPTIONS, type WikiSettingsExt, type WikiVisibilityExt } from "./theme";

export function timeAgo(iso: string | null) {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en", { month: "short", day: "numeric", year: "numeric" });
}

export function useWikiStatus(initial: WikiStatus) {
  const ws = useWorkspace();
  const [status, setStatus] = useState<WikiStatus>(initial);
  const refresh = useCallback(async () => {
    try {
      setStatus(await ws.api<WikiStatus>("wiki"));
    } catch {
      /* toast already shown */
    }
  }, [ws]);
  return { status, setStatus, refresh };
}

const BADGE: Record<WikiChange["change"], string> = {
  new: "bg-emerald-400/15 text-emerald-300",
  updated: "bg-sky-400/15 text-sky-300",
  removed: "bg-rose-400/15 text-rose-300",
};

export function PublishPanel({
  settings,
  update,
  status,
  setStatus,
  refresh,
  canPublish,
}: {
  settings: WikiSettingsExt;
  update: (patch: Partial<WikiSettingsExt>) => void;
  status: WikiStatus;
  setStatus: (s: WikiStatus) => void;
  refresh: () => Promise<void>;
  canPublish: boolean;
}) {
  const ws = useWorkspace();
  const t = useT();
  const [open, setOpen] = useState(false);
  const live = status.visibility !== "private" && !!status.publishedAt;
  const [vis, setVis] = useState<WikiVisibilityExt>(status.visibility === "private" ? "unlisted" : status.visibility);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState<null | "publish" | "unpublish">(null);
  const [showChanges, setShowChanges] = useState(true);
  const [path, setPath] = useState(settings.path ?? "/");

  useEffect(() => {
    if (open) {
      refresh();
      setVis(status.visibility === "private" ? "unlisted" : status.visibility);
      setPassword("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const option = VISIBILITY_OPTIONS.find((o) => o.id === vis) ?? VISIBILITY_OPTIONS[1];
  const url = typeof window !== "undefined" ? `${window.location.origin}${status.url}` : status.url;
  const dirtyVis = vis !== status.visibility;

  async function publish() {
    if (vis === "password" && !status.hasPassword && !password) {
      toast.error(t("wikiAdmin.publish.needPassword"));
      return;
    }
    if (vis === "private") return unpublish();
    setBusy("publish");
    try {
      const body: Record<string, unknown> = {};
      if (dirtyVis) body.wiki = { visibility: vis };
      if (vis === "password" && password) body.wikiPassword = password;
      if (Object.keys(body).length) await ws.api("settings", { method: "PATCH", body });
      if (dirtyVis) update({ visibility: vis });
      const res = await ws.api<{ count: number; status: WikiStatus }>("wiki", { body: { intent: "publish" } });
      setStatus(res.status);
      setPassword("");
      toast.success(t(live ? "wikiAdmin.publish.updatedToast" : "wikiAdmin.publish.publishedToast", { count: res.count }));
      ws.revalidate();
    } catch {
      /* toast shown by ws.api */
    } finally {
      setBusy(null);
    }
  }

  async function unpublish() {
    if (!window.confirm(t("wikiAdmin.publish.confirmUnpublish"))) return;
    setBusy("unpublish");
    try {
      const res = await ws.api<{ status: WikiStatus }>("wiki", { body: { intent: "unpublish" } });
      setStatus(res.status);
      update({ visibility: "private" });
      setVis("unlisted");
      toast.success(t("wikiAdmin.publish.unpublishedToast"));
      ws.revalidate();
    } catch {
      /* noop */
    } finally {
      setBusy(null);
    }
  }

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="primary" size="sm" className="rounded-full px-4">
          <Icon name={live ? "globe" : "send"} size={13} />
          {t("common.publish")}
          {live && status.changeCount > 0 && <span className="ml-0.5 rounded-full bg-neutral-900/15 px-1.5 text-[10px]">{status.changeCount}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent side="top" align="end" sideOffset={10} className="scrollbar-thin max-h-[min(640px,80vh)] w-[360px] overflow-y-auto p-4">
        <div className="mb-3 flex items-center gap-2">
          <h2 className="flex-1 text-base font-semibold">{t("common.publish")}</h2>
          <span className={cn("flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px]", live ? "bg-emerald-400/15 text-emerald-300" : "bg-white/8 text-muted")}>
            <span className={cn("h-1.5 w-1.5 rounded-full", live ? "bg-emerald-400" : "bg-white/40")} />
            {live ? t("wikiAdmin.publish.live", { when: status.publishedAt ? t.relative(status.publishedAt) : "" }) : t("wikiAdmin.publish.notPublished")}
          </span>
        </div>

        {!canPublish && <p className="mb-3 rounded-lg bg-amber-400/10 p-2 text-xs text-amber-200">{t("wikiAdmin.publish.adminsOnly")}</p>}

        <div className="mb-1.5 text-xs text-muted">{t("wikiAdmin.publish.whoCanRead")}</div>
        <DropdownMenu>
          <DropdownTrigger asChild disabled={!canPublish}>
            <button className="flex w-full items-center gap-2 rounded-xl border border-line bg-white/5 px-3 py-2 text-left text-sm hover:bg-white/8">
              <Icon name={option.icon} size={15} className="text-accent" />
              <span className="flex-1">
                <span className="block font-medium">{t.dyn(`wikiAdmin.visibility.${option.id}`, undefined, option.label)}</span>
                <span className="block text-[11px] text-muted">{t.dyn(`wikiAdmin.visibility.${option.id}Hint`, undefined, option.hint)}</span>
              </span>
              <Icon name="chevrons-up-down" size={14} className="text-muted" />
            </button>
          </DropdownTrigger>
          <DropdownContent align="start" className="w-[326px]">
            {VISIBILITY_OPTIONS.map((o) => (
              <DropdownItem key={o.id} icon={o.icon} onSelect={() => setVis(o.id)} className="h-auto py-1.5">
                <span className="block">{t.dyn(`wikiAdmin.visibility.${o.id}`, undefined, o.label)}</span>
                <span className="block text-[11px] whitespace-normal text-muted">{t.dyn(`wikiAdmin.visibility.${o.id}Hint`, undefined, o.hint)}</span>
              </DropdownItem>
            ))}
          </DropdownContent>
        </DropdownMenu>

        {vis === "password" && (
          <div className="mt-2">
            <Input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={status.hasPassword ? t("wikiAdmin.publish.newPassword") : t("wikiAdmin.publish.passwordPlaceholder")}
              autoComplete="new-password"
              className="h-8 text-xs"
              disabled={!canPublish}
            />
          </div>
        )}
        {vis === "invite" && <p className="mt-2 text-[11px] text-muted">{t("wikiAdmin.publish.inviteHint")}</p>}

        <div className="mt-4 mb-1.5 text-xs text-muted">{t("wikiAdmin.publish.shareImage")}</div>
        <div className="flex items-center gap-3">
          <div className="grid aspect-[1200/630] w-28 shrink-0 place-items-center overflow-hidden rounded-lg border border-line bg-white/5">
            {settings.shareImageUrl ? <img src={settings.shareImageUrl} alt="" className="h-full w-full object-cover" /> : <Icon name="image" size={16} className="text-muted" />}
          </div>
          <div className="flex flex-col gap-1">
            {canPublish && (
              <MediaPicker
                align="end"
                onSelect={(m) => update({ shareImageUrl: m.url })}
                trigger={
                  <Button size="xs" variant="outline">
                    <Icon name="upload" size={12} /> {settings.shareImageUrl ? t("wikiAdmin.publish.changeCover") : t("wikiAdmin.publish.uploadCover")}
                  </Button>
                }
              />
            )}
            {settings.shareImageUrl && canPublish && (
              <Button size="xs" onClick={() => update({ shareImageUrl: undefined })}>
                {t("common.remove")}
              </Button>
            )}
            <span className="text-[11px] text-muted">{t("wikiAdmin.publish.coverSize")}</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-[1fr_5.5rem] gap-2">
          <label className="block">
            <span className="mb-1.5 block text-xs text-muted">{t("wikiAdmin.publish.subdomain")}</span>
            <span className="flex h-8 items-center rounded-lg border border-line bg-white/[0.03] px-2 text-xs text-muted">
              <span className="truncate text-fg">{ws.world.slug}</span>.throughline.app
            </span>
          </label>
          <label className="block">
            <span className="mb-1.5 block text-xs text-muted">{t("wikiAdmin.publish.path")}</span>
            <Input
              value={path}
              onChange={(e) => setPath(e.target.value)}
              onBlur={() => update({ path: "/" + path.replace(/^\/+/, "").replace(/[^a-z0-9/_-]/gi, "-").slice(0, 60) })}
              className="h-8 text-xs"
              disabled={!canPublish}
            />
          </label>
        </div>

        {live && (
          <div className="mt-3 flex items-center gap-1 rounded-lg bg-white/5 py-1 pr-1 pl-2.5 text-xs">
            <Icon name="link" size={12} className="text-muted" />
            <span className="min-w-0 flex-1 truncate">{url}</span>
            <Button
              size="icon-sm"
              aria-label={t("common.copyLink")}
              onClick={() => {
                navigator.clipboard?.writeText(url);
                toast.success(t("wikiAdmin.publish.linkCopied"));
              }}
            >
              <Icon name="copy" size={12} />
            </Button>
            <Button size="icon-sm" aria-label={t("wikiAdmin.publish.openLive")} onClick={() => window.open(status.url, "_blank", "noopener")}>
              <Icon name="external-link" size={12} />
            </Button>
          </div>
        )}

        <label className="mt-4 flex items-center justify-between gap-3 text-xs">
          <span>
            <span className="font-medium">{t("wikiAdmin.publish.autoPublish")}</span>
            <span className="block text-[11px] text-muted">{t("wikiAdmin.publish.autoPublishHint")}</span>
          </span>
          <Switch checked={!!settings.autoPublish} disabled={!canPublish} onCheckedChange={(v) => update({ autoPublish: v })} />
        </label>

        <div className="mt-4 rounded-xl border border-line">
          <button onClick={() => setShowChanges((s) => !s)} className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs">
            <Icon name="git-compare" size={13} className="text-muted" />
            <span className="flex-1 font-medium">{live ? t("wikiAdmin.publish.changesSince") : t("wikiAdmin.publish.willPublish")}</span>
            <span className="text-muted">{live ? status.changeCount : status.publishableCount}</span>
            <Icon name={showChanges ? "chevron-up" : "chevron-down"} size={13} className="text-muted" />
          </button>
          {showChanges && (
            <div className="scrollbar-thin max-h-44 overflow-y-auto border-t border-line px-2 py-1.5">
              {live && status.changeCount === 0 && <p className="px-1 py-1 text-[11px] text-muted">{t("wikiAdmin.publish.upToDate")}</p>}
              {(live ? status.changes : status.changes.filter((c) => c.change !== "removed")).map((c) => (
                <div key={c.id + c.change} className="flex items-center gap-2 rounded-md px-1 py-1 text-xs">
                  <Icon name={KIND_LABELS[c.kind]?.icon ?? "file"} size={12} className="text-muted" />
                  <span className="min-w-0 flex-1 truncate">{c.title}</span>
                  <span className={cn("rounded px-1.5 py-px text-[10px] capitalize", BADGE[c.change])}>{t.dyn(`wikiAdmin.publish.change.${c.change}`, undefined, c.change)}</span>
                </div>
              ))}
              {!live && !status.changes.length && <p className="px-1 py-1 text-[11px] text-muted">{t("wikiAdmin.publish.readyCount", { count: status.publishableCount })}</p>}
            </div>
          )}
        </div>

        <div className="mt-4 flex items-center gap-2">
          {live && (
            <Button variant="danger" size="sm" disabled={!canPublish || !!busy} onClick={unpublish}>
              {busy === "unpublish" ? t("wikiAdmin.publish.unpublishing") : t("wikiAdmin.publish.unpublish")}
            </Button>
          )}
          <span className="flex-1" />
          <Button variant="primary" size="sm" disabled={!canPublish || !!busy} onClick={publish} className="rounded-full px-4">
            <Icon name={live ? "refresh-cw" : "send"} size={13} />
            {busy === "publish" ? t("wikiAdmin.publish.publishing") : live ? t("wikiAdmin.publish.update") : t("wikiAdmin.publish.publishWiki")}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
