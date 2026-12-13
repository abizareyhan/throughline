import { useSearchParams } from "react-router";
import { useT } from "~/i18n/react";
import { QuickCreateGrid } from "~/workspace/QuickCreate";
import { useWorkspace } from "~/workspace/context";
import { useTabs } from "~/workspace/tabs";

export default function EditorEmpty() {
  const ws = useWorkspace();
  const { active } = useTabs();
  const [sp] = useSearchParams();
  const t = useT();
  // A bare /editor is about to restore the active tab's trail (TabsProvider) — don't flash the grid.
  if (!sp.get("tab") && active.columns.length) return null;
  return (
    <div className="grid h-full place-items-center">
      {ws.canEdit ? <QuickCreateGrid /> : <p className="text-sm text-muted">{t("workspace.editorEmpty.pick")}</p>}
    </div>
  );
}
