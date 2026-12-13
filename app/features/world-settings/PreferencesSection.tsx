// World settings → Preferences: detection/linking/graph toggles + Danger Zone (delete world).
import { useState } from "react";
import { useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Switch } from "~/components/ui/Overlay";
import type { MessageKey } from "~/i18n/core";
import { useT } from "~/i18n/react";
import type { WorldPreferences } from "~/lib/types";
import { useWorkspace } from "~/workspace/context";
import { ConfirmDialog, SectionHeader, SubHeading, canAdminRole } from "./shared";

type BoolPref = "entityDetection" | "autoLink" | "graphIncludeTrees" | "graphIncludePlacements";

const PREFS: Array<{ key: BoolPref; label: MessageKey; desc: MessageKey; fallback: boolean; icon: string }> = [
  {
    key: "entityDetection",
    label: "worldSettings.prefs.entityDetection",
    desc: "worldSettings.prefs.entityDetectionDesc",
    fallback: true,
    icon: "scan-text",
  },
  {
    key: "autoLink",
    label: "worldSettings.prefs.autoLink",
    desc: "worldSettings.prefs.autoLinkDesc",
    fallback: true,
    icon: "link",
  },
  {
    key: "graphIncludeTrees",
    label: "worldSettings.prefs.graphTrees",
    desc: "worldSettings.prefs.graphTreesDesc",
    fallback: true,
    icon: "network",
  },
  {
    key: "graphIncludePlacements",
    label: "worldSettings.prefs.graphPlacements",
    desc: "worldSettings.prefs.graphPlacementsDesc",
    fallback: false,
    icon: "waypoints",
  },
];

export function PreferencesSection() {
  const ws = useWorkspace();
  const t = useT();
  const [, setParams] = useSearchParams();
  const canAdmin = canAdminRole(ws.role);
  const isOwner = ws.role === "owner" || ws.world.ownerId === ws.user.id;
  const [prefs, setPrefs] = useState<WorldPreferences>(ws.world.preferences);
  const [deleting, setDeleting] = useState(false);

  async function toggle(key: BoolPref, value: boolean) {
    const prev = prefs;
    setPrefs({ ...prefs, [key]: value });
    try {
      await ws.api("settings", { method: "PATCH", body: { preferences: { [key]: value } } });
      ws.revalidate();
    } catch {
      setPrefs(prev);
    }
  }

  async function toggleTemporal(enabled: boolean) {
    const prev = prefs;
    const temporal = { granularity: prefs.temporal?.granularity ?? "year", enabled } as const;
    setPrefs({ ...prefs, temporal });
    try {
      await ws.api("settings", { method: "PATCH", body: { preferences: { temporal } } });
      ws.revalidate();
    } catch {
      setPrefs(prev);
    }
  }

  return (
    <div>
      <SectionHeader title={t("worldSettings.prefs.title")} description={t("worldSettings.prefs.description")} />
      {!canAdmin && <p className="mb-3 rounded-lg border border-line p-2 text-xs text-muted">{t("worldSettings.prefs.adminOnly")}</p>}
      <div className="divide-y divide-line rounded-xl border border-line">
        {PREFS.map((p) => {
          const on = prefs[p.key] ?? p.fallback;
          return (
            <label key={p.key} className="flex cursor-pointer items-start gap-3 p-3">
              <Icon name={p.icon} size={16} className="mt-0.5 shrink-0 text-muted" />
              <div className="min-w-0 flex-1">
                <div className="text-sm">{t(p.label)}</div>
                <div className="mt-0.5 text-xs leading-relaxed text-muted">{t(p.desc)}</div>
              </div>
              <Switch checked={!!on} disabled={!canAdmin} onCheckedChange={(v) => toggle(p.key, v)} className="mt-0.5" />
            </label>
          );
        })}
        <div className="flex items-start gap-3 p-3">
          <Icon name="history" size={16} className="mt-0.5 shrink-0 text-muted" />
          <div className="min-w-0 flex-1">
            <div className="text-sm">{t("worldSettings.prefs.temporal")}</div>
            <div className="mt-0.5 text-xs leading-relaxed text-muted">{t("worldSettings.prefs.temporalDesc")}</div>
            <button
              onClick={() =>
                setParams(
                  (p) => {
                    p.set("settings", "epochs");
                    return p;
                  },
                  { preventScrollReset: true },
                )
              }
              className="mt-1.5 flex items-center gap-1 text-xs text-accent hover:underline"
            >
              {t("worldSettings.prefs.managePeriods")} <Icon name="arrow-right" size={11} />
            </button>
          </div>
          <Switch
            checked={!!prefs.temporal?.enabled}
            disabled={!canAdmin}
            onCheckedChange={(v) => toggleTemporal(v)}
            className="mt-0.5"
            aria-label={t("worldSettings.prefs.temporal")}
          />
        </div>
      </div>

      {isOwner && (
        <>
          <SubHeading className="mt-8 text-rose-300/80">{t("worldSettings.prefs.dangerZone")}</SubHeading>
          <div className="flex items-center gap-4 rounded-xl border border-rose-500/30 bg-rose-500/[0.04] p-3">
            <div className="flex-1">
              <div className="text-sm">{t("worldSettings.prefs.deleteWorld")}</div>
              <div className="text-xs text-muted">{t("worldSettings.prefs.deleteWorldDesc", { name: ws.world.name })}</div>
            </div>
            <Button size="sm" variant="danger" onClick={() => setDeleting(true)}>
              <Icon name="trash-2" size={13} /> {t("worldSettings.prefs.deleteWorld")}
            </Button>
          </div>
        </>
      )}

      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t("worldSettings.prefs.deleteTitle", { name: ws.world.name })}
        description={t.rich("worldSettings.prefs.deleteBody", { name: <span className="font-mono text-fg">{ws.world.name}</span> })}
        confirmLabel={t("worldSettings.shared.deleteForever")}
        danger
        requireText={ws.world.name}
        onConfirm={async () => {
          await ws.api("settings", { method: "DELETE", body: { confirm: ws.world.name } });
          toast.success(t("worldSettings.prefs.worldDeleted"));
          window.location.href = "/worlds";
        }}
      >
        <button
          onClick={() => {
            setDeleting(false);
            setParams(
              (p) => {
                p.set("settings", "export");
                return p;
              },
              { preventScrollReset: true },
            );
          }}
          className="mb-3 flex items-center gap-1.5 text-xs text-accent hover:underline"
        >
          <Icon name="download" size={12} /> {t("worldSettings.prefs.exportFirst")}
        </button>
      </ConfirmDialog>
    </div>
  );
}
