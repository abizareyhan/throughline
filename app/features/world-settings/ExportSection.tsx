// World settings → Export: Writing & data (Markdown vault + JSON backup) or Complete with media.
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { SectionHeader, SubHeading, formatBytes, useApiData } from "./shared";

type Mode = "writing" | "complete";

export function ExportSection() {
  const ws = useWorkspace();
  const t = useT();
  const { data } = useApiData<{ documents: number; archived: number; media: number; mediaBytes: number }>(ws.canEdit ? "export?stats=1" : null);
  const [mode, setMode] = useState<Mode>("writing");
  const [busy, setBusy] = useState(false);

  function start() {
    const a = document.createElement("a");
    a.href = `/api/worlds/${ws.world.id}/export${mode === "complete" ? "?media=1" : ""}`;
    a.download = "";
    document.body.appendChild(a);
    a.click();
    a.remove();
    setBusy(true);
    toast.success(t("worldSettings.export.preparing"));
    window.setTimeout(() => setBusy(false), 3000);
  }

  const options: Array<{ key: Mode; icon: string; title: string; desc: string; meta: string }> = [
    {
      key: "writing",
      icon: "file-text",
      title: t("worldSettings.export.writingTitle"),
      desc: t("worldSettings.export.writingDesc"),
      meta: data ? t("worldSettings.export.documents", { count: data.documents }) : "…",
    },
    {
      key: "complete",
      icon: "images",
      title: t("worldSettings.export.completeTitle"),
      desc: t("worldSettings.export.completeDesc"),
      meta: data ? t("worldSettings.export.mediaMeta", { size: formatBytes(data.mediaBytes, t.locale, t("worldSettings.shared.unlimited")), count: data.media }) : "…",
    },
  ];

  if (!ws.canEdit)
    return (
      <div>
        <SectionHeader title={t("worldSettings.export.title")} />
        <p className="text-sm text-muted">{t("worldSettings.export.viewerOnly")}</p>
      </div>
    );

  return (
    <div>
      <SectionHeader title={t("worldSettings.export.title")} description={t("worldSettings.export.description")} />
      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t("worldSettings.export.exportType")}>
        {options.map((o) => (
          <button
            key={o.key}
            role="radio"
            aria-checked={mode === o.key}
            onClick={() => setMode(o.key)}
            className={cn("relative flex flex-col items-start gap-1.5 rounded-xl border p-3.5 text-left transition", mode === o.key ? "border-accent/60 bg-white/8" : "border-line hover:bg-white/5")}
          >
            <span className={cn("absolute top-3 right-3 grid h-4 w-4 place-items-center rounded-full border", mode === o.key ? "border-accent bg-accent" : "border-line")}>
              {mode === o.key && <span className="h-1.5 w-1.5 rounded-full bg-neutral-900" />}
            </span>
            <Icon name={o.icon} size={18} className="mb-1 text-muted" />
            <span className="text-sm font-medium">{o.title}</span>
            <span className="text-xs leading-snug text-muted">{o.desc}</span>
            <span className="mt-1 rounded-md bg-white/5 px-1.5 py-0.5 text-[11px] text-muted tabular-nums">{o.meta}</span>
          </button>
        ))}
      </div>

      <SubHeading className="mt-5">{t("worldSettings.export.inside")}</SubHeading>
      <ul className="space-y-2 text-xs">
        <li className="flex gap-2.5">
          <Icon name="folder" size={14} className="mt-0.5 shrink-0 text-muted" />
          <span>
            {t.rich("worldSettings.export.vaultDesc", {
              path: <span className="font-mono">vault/</span>,
              obsidian: <span className="text-fg">{t("worldSettings.export.obsidianVault")}</span>,
              wikilinks: <span className="font-mono">[[wikilinks]]</span>,
            })}
          </span>
        </li>
        <li className="flex gap-2.5">
          <Icon name="braces" size={14} className="mt-0.5 shrink-0 text-muted" />
          <span>
            {data?.archived
              ? t.rich("worldSettings.export.jsonDescArchived", { file: <span className="font-mono">throughline.json</span>, count: data.archived })
              : t.rich("worldSettings.export.jsonDesc", { file: <span className="font-mono">throughline.json</span> })}
          </span>
        </li>
        <li className={cn("flex gap-2.5", mode !== "complete" && "opacity-40")}>
          <Icon name="images" size={14} className="mt-0.5 shrink-0 text-muted" />
          <span>{t.rich("worldSettings.export.mediaDesc", { path: <span className="font-mono">vault/_media/</span> })}</span>
        </li>
      </ul>

      <div className="mt-6 flex items-center justify-end gap-3 border-t border-line pt-4">
        <span className="text-[11px] text-muted">{t("worldSettings.export.secretsNote")}</span>
        <Button size="sm" variant="primary" onClick={start} disabled={busy}>
          <Icon name={busy ? "loader-circle" : "download"} size={13} className={busy ? "animate-spin" : undefined} />
          {t("worldSettings.export.exportWorld")}
        </Button>
      </div>
    </div>
  );
}
