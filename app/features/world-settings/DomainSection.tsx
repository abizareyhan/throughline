// World settings → Site & domain: world address ("subdomain"), custom domain + DNS help, published sites.
import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { cn } from "~/components/ui/cn";
import type { MessageKey } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { ConfirmDialog, SectionHeader, SubHeading, canAdminRole, copyText } from "./shared";

type Status = "yours" | "checking" | "available" | "taken" | "invalid" | "reserved";

const STATUS: Record<Status, { labelKey: MessageKey; icon: string; cls: string }> = {
  yours: { labelKey: "worldSettings.domain.status.yours", icon: "check", cls: "text-emerald-300" },
  reserved: { labelKey: "worldSettings.domain.status.reserved", icon: "bookmark-check", cls: "text-accent" },
  checking: { labelKey: "worldSettings.domain.status.checking", icon: "loader-circle", cls: "text-muted" },
  available: { labelKey: "worldSettings.domain.status.available", icon: "circle-check", cls: "text-emerald-300" },
  taken: { labelKey: "worldSettings.domain.status.taken", icon: "circle-x", cls: "text-rose-300" },
  invalid: { labelKey: "worldSettings.domain.status.invalid", icon: "circle-alert", cls: "text-amber-300" },
};

export function DomainSection() {
  const ws = useWorkspace();
  const t = useT();
  const navigate = useNavigate();
  const canAdmin = canAdminRole(ws.role);
  const wiki = ws.world.wiki;
  const [origin, setOrigin] = useState("");
  const [hostname, setHostname] = useState("throughline.local");
  useEffect(() => {
    setOrigin(window.location.origin);
    setHostname(window.location.hostname);
  }, []);

  // ─── Address ──────────────────────────────────────────────────────────
  const [sub, setSub] = useState(wiki.subdomain || ws.world.slug);
  const [status, setStatus] = useState<Status>("yours");
  const v = sub.trim().toLowerCase();
  useEffect(() => {
    if (v === ws.world.slug) return setStatus("yours");
    if (v === wiki.subdomain) return setStatus("reserved");
    if (!/^[a-z0-9][a-z0-9-]{1,46}[a-z0-9]$/.test(v)) return setStatus("invalid");
    setStatus("checking");
    const ctrl = new AbortController();
    const t = window.setTimeout(() => {
      fetch(`/wiki/${encodeURIComponent(v)}`, { method: "HEAD", signal: ctrl.signal, redirect: "manual" })
        .then((r) => setStatus(r.status === 404 ? "available" : "taken"))
        .catch(() => {});
    }, 350);
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [v, ws.world.slug, wiki.subdomain]);

  async function claim() {
    await ws.api("settings", { method: "PATCH", body: { slug: v, wiki: { subdomain: v } } });
    ws.revalidate();
    toast.success(t("worldSettings.domain.claimed", { name: v }));
  }

  // ─── Custom domain ────────────────────────────────────────────────────
  const [domain, setDomain] = useState(wiki.customDomain ?? "");
  const d = domain.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  const validDomain = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(d);
  const saved = wiki.customDomain || "";
  const labels = saved.split(".");
  const apex = labels.length <= 2;
  const recordName = apex ? "@" : labels.slice(0, -2).join(".");

  async function saveDomain(value: string) {
    await ws.api("settings", { method: "PATCH", body: { wiki: { customDomain: value } } });
    ws.revalidate();
    toast.success(value ? t("worldSettings.domain.connected", { domain: value }) : t("worldSettings.domain.domainRemoved"));
  }

  // ─── Published sites ──────────────────────────────────────────────────
  const [takingDown, setTakingDown] = useState(false);
  const published = !!ws.world.wikiPublishedAt && wiki.visibility !== "private";
  const wikiPath = `/wiki/${ws.world.slug}`;
  const st = STATUS[status];

  return (
    <div className="space-y-6">
      <SectionHeader title={t("worldSettings.domain.title")} description={t("worldSettings.domain.description")} />

      <section>
        <SubHeading>{t("worldSettings.domain.subdomain")}</SubHeading>
        <p className="mb-2 text-xs text-muted">{t("worldSettings.domain.subdomainHelp")}</p>
        <div className="flex items-center gap-2">
          <div className="flex h-9 flex-1 items-center overflow-hidden rounded-lg border border-line bg-white/[0.04] focus-within:border-accent/60">
            <span className="pl-3 font-mono text-xs text-muted">{hostname}/wiki/</span>
            <input
              value={sub}
              disabled={!canAdmin}
              onChange={(e) => setSub(e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "-"))}
              className="h-full min-w-0 flex-1 bg-transparent pr-3 font-mono text-sm outline-none"
              aria-label={t("worldSettings.domain.address")}
              spellCheck={false}
            />
          </div>
          <Button size="sm" variant="primary" className="h-9" disabled={!canAdmin || status !== "available"} onClick={claim}>
            {t("worldSettings.domain.claim")}
          </Button>
        </div>
        <div className={cn("mt-1.5 flex items-center gap-1.5 text-xs", st.cls)}>
          <Icon name={st.icon} size={12} className={status === "checking" ? "animate-spin" : undefined} />
          {t(st.labelKey)}
        </div>
        {wiki.subdomain && wiki.subdomain !== ws.world.slug && (
          <p className="mt-1 text-[11px] text-muted">{t("worldSettings.domain.reservedNote", { name: wiki.subdomain, path: wikiPath })}</p>
        )}
      </section>

      <section>
        <SubHeading>{t("worldSettings.domain.customDomain")}</SubHeading>
        {saved ? (
          <div className="rounded-xl border border-line bg-white/[0.02] p-3">
            <div className="mb-3 flex items-center gap-2">
              <Icon name="globe" size={15} className="text-muted" />
              <span className="flex-1 font-mono text-sm">{saved}</span>
              <span className="flex items-center gap-1 rounded-md bg-amber-400/10 px-2 py-0.5 text-[11px] text-amber-300">
                <Icon name="clock" size={11} /> {t("worldSettings.domain.waitingDns")}
              </span>
              {canAdmin && (
                <Button size="xs" variant="ghost" onClick={() => saveDomain("")}>
                  {t("worldSettings.domain.remove")}
                </Button>
              )}
            </div>
            <p className="mb-2 text-xs text-muted">{t("worldSettings.domain.addRecord")}</p>
            <div className="overflow-hidden rounded-lg border border-line">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5 text-muted">
                  <tr>
                    <th className="px-2.5 py-1.5 font-medium">{t("worldSettings.domain.recordType")}</th>
                    <th className="px-2.5 py-1.5 font-medium">{t("common.name")}</th>
                    <th className="px-2.5 py-1.5 font-medium">{t("worldSettings.domain.recordValue")}</th>
                    <th className="px-2.5 py-1.5 font-medium">TTL</th>
                  </tr>
                </thead>
                <tbody className="font-mono">
                  <tr className="border-t border-line">
                    <td className="px-2.5 py-1.5">{apex ? "ALIAS" : "CNAME"}</td>
                    <td className="px-2.5 py-1.5">{recordName}</td>
                    <td className="px-2.5 py-1.5">
                      <button onClick={() => copyText(hostname, t("common.copied"), t("worldSettings.shared.copyFailed"))} className="flex items-center gap-1 hover:text-accent">
                        {hostname} <Icon name="copy" size={11} />
                      </button>
                    </td>
                    <td className="px-2.5 py-1.5">{t("worldSettings.domain.auto")}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            {apex && (
              <p className="mt-2 text-[11px] text-muted">
                {t.rich("worldSettings.domain.apexNote", { example: <span className="font-mono">lore.{saved}</span> })}
              </p>
            )}
            <p className="mt-2 text-[11px] text-muted">{t("worldSettings.domain.selfHostedNote")}</p>
          </div>
        ) : (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              if (validDomain) saveDomain(d);
            }}
          >
            <Input value={domain} disabled={!canAdmin} onChange={(e) => setDomain(e.target.value)} placeholder={t("worldSettings.domain.connectPlaceholder")} className="h-9 flex-1 font-mono text-sm" aria-label={t("worldSettings.domain.customDomain")} />
            <Button type="submit" size="sm" variant="panel" className="h-9" disabled={!canAdmin || !validDomain}>
              {t("worldSettings.domain.connect")}
            </Button>
          </form>
        )}
      </section>

      <section>
        <SubHeading>{t("worldSettings.domain.publishedSites")}</SubHeading>
        {published ? (
          <div className="flex items-center gap-3 rounded-xl border border-line bg-white/[0.02] p-3">
            <span className="grid h-9 w-9 place-items-center rounded-lg bg-white/8">
              <Icon name="book-open" size={16} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2 text-sm">
                {wiki.title || t("worldSettings.domain.defaultWikiTitle", { name: ws.world.name })}
                <span className="rounded bg-emerald-400/10 px-1.5 text-[10px] text-emerald-300 capitalize">
                  {t.dyn(`worldSettings.domain.visibility.${wiki.visibility}`, undefined, wiki.visibility)}
                </span>
              </div>
              <a href={wikiPath} target="_blank" rel="noreferrer" className="block truncate font-mono text-[11px] text-accent hover:underline">
                {origin}
                {wikiPath}
              </a>
              {ws.world.wikiPublishedAt && (
                <div className="text-[11px] text-muted">{t("worldSettings.domain.lastPublished", { date: t.date(ws.world.wikiPublishedAt) })}</div>
              )}
            </div>
            <Button size="xs" variant="ghost" onClick={() => navigate(`${ws.base}/wiki`)}>
              {t("worldSettings.domain.manage")}
            </Button>
            {canAdmin && (
              <Button size="xs" variant="danger" onClick={() => setTakingDown(true)}>
                {t("worldSettings.domain.takeDown")}
              </Button>
            )}
          </div>
        ) : (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-line p-4">
            <Icon name="globe-lock" size={18} className="text-muted" />
            <div className="flex-1 text-xs text-muted">{t("worldSettings.domain.nothingLive")}</div>
            <Button size="sm" variant="panel" onClick={() => navigate(`${ws.base}/wiki`)}>
              {t("worldSettings.domain.openWiki")}
            </Button>
          </div>
        )}
      </section>

      <ConfirmDialog
        open={takingDown}
        onOpenChange={setTakingDown}
        title={t("worldSettings.domain.takeDownTitle")}
        description={t("worldSettings.domain.takeDownBody")}
        confirmLabel={t("worldSettings.domain.takeDown")}
        danger
        onConfirm={async () => {
          await ws.api("settings", { method: "PATCH", body: { wiki: { visibility: "private" } } });
          ws.revalidate();
          toast.success(t("worldSettings.domain.takenDown"));
        }}
      />
    </div>
  );
}
