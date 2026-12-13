import { useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Kbd } from "~/components/ui/Input";
import { Dialog, DialogContent, DropdownContent, DropdownItem, DropdownLabel, DropdownMenu, DropdownSeparator, DropdownTrigger } from "~/components/ui/Overlay";
import type { MessageKey } from "~/i18n/core";
import { useT } from "~/i18n/react";
import { TAB_KEYS } from "./tabs";

// Labels are message keys, translated at render time.
const TUTORIALS: Array<{ title: MessageKey; icon: string; steps: MessageKey[] }> = [
  {
    title: "workspace.help.basics",
    icon: "globe",
    steps: ["workspace.help.basicsStep1", "workspace.help.basicsStep2", "workspace.help.basicsStep3", "workspace.help.basicsStep4"],
  },
  {
    title: "workspace.help.cards",
    icon: "file-text",
    steps: ["workspace.help.cardsStep1", "workspace.help.cardsStep2", "workspace.help.cardsStep3", "workspace.help.cardsStep4"],
  },
  {
    title: "workspace.help.maps",
    icon: "map",
    steps: ["workspace.help.mapsStep1", "workspace.help.mapsStep2", "workspace.help.mapsStep3", "workspace.help.mapsStep4"],
  },
  {
    title: "workspace.help.canvas",
    icon: "layout-grid",
    steps: ["workspace.help.canvasStep1", "workspace.help.canvasStep2", "workspace.help.canvasStep3"],
  },
  {
    title: "workspace.help.manuscript",
    icon: "pen-line",
    steps: ["workspace.help.manuscriptStep1", "workspace.help.manuscriptStep2", "workspace.help.manuscriptStep3"],
  },
  {
    title: "workspace.help.interactive",
    icon: "git-fork",
    steps: [
      "workspace.help.interactiveStep1",
      "workspace.help.interactiveStep2",
      "workspace.help.interactiveStep3",
      "workspace.help.interactiveStep4",
      "workspace.help.interactiveStep5",
      "workspace.help.interactiveStep6",
    ],
  },
];

const SHORTCUTS: Array<[string, MessageKey]> = [
  ["⌘ K", "workspace.help.keySearch"],
  ["⌘ \\", "workspace.help.keySidebar"],
  ["⌘ click", "workspace.help.keyOpenBeside"],
  ["⇧ click", "workspace.help.keyOpenTab"],
  [TAB_KEYS.new, "workspace.help.keyNewTab"],
  [TAB_KEYS.close, "workspace.help.keyCloseTab"],
  [TAB_KEYS.reopen, "workspace.help.keyReopenTab"],
  [TAB_KEYS.cycle, "workspace.help.keyCycleTab"],
  [TAB_KEYS.jump, "workspace.help.keyJumpTab"],
  ["/", "workspace.help.keyBlockMenu"],
  ["@", "workspace.help.keyLink"],
  ["V · Z · T · P", "workspace.help.keyMapTools"],
  ["⌘ Z / ⇧⌘ Z", "workspace.help.keyUndo"],
  ["Esc", "workspace.help.keyClose"],
];

const NEWS: MessageKey[] = ["workspace.help.news1", "workspace.help.news2", "workspace.help.news3", "workspace.help.news4", "workspace.help.news5"];

export function HelpButton() {
  const t = useT();
  const [dialog, setDialog] = useState<null | { title: string; body: React.ReactNode }>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownTrigger asChild>
          <button aria-label={t("common.help")} data-help-button className="grid h-7 w-7 place-items-center rounded-[var(--radius-control)] text-fg/60 transition hover:bg-white/[0.06] hover:text-fg">
            <Icon name="circle-help" size={17} />
          </button>
        </DropdownTrigger>
        <DropdownContent side="bottom" align="end" className="w-64">
          <DropdownLabel>{t("workspace.help.tutorials")}</DropdownLabel>
          {TUTORIALS.map((tut) => (
            <DropdownItem
              key={tut.title}
              icon={tut.icon}
              onSelect={() =>
                setDialog({
                  title: t(tut.title),
                  body: (
                    <ol className="list-decimal space-y-2 pl-5 text-sm text-fg/85">
                      {tut.steps.map((s) => (
                        <li key={s}>{t(s)}</li>
                      ))}
                    </ol>
                  ),
                })
              }
            >
              {t(tut.title)}
            </DropdownItem>
          ))}
          <DropdownSeparator />
          <DropdownItem
            icon="keyboard"
            onSelect={() =>
              setDialog({
                title: t("workspace.help.shortcuts"),
                body: (
                  <div className="space-y-2">
                    {SHORTCUTS.map(([k, v]) => (
                      <div key={k} className="flex items-center justify-between text-sm">
                        <span className="text-fg/85">{t(v)}</span>
                        <Kbd>{k}</Kbd>
                      </div>
                    ))}
                  </div>
                ),
              })
            }
          >
            {t("workspace.help.shortcuts")}
          </DropdownItem>
          <DropdownItem
            icon="sparkles"
            onSelect={() =>
              setDialog({
                title: t("workspace.help.whatsNew"),
                body: (
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-fg/85">
                    {NEWS.map((n) => (
                      <li key={n}>{t(n)}</li>
                    ))}
                  </ul>
                ),
              })
            }
          >
            {t("workspace.help.whatsNew")}
          </DropdownItem>
        </DropdownContent>
      </DropdownMenu>
      <Dialog open={!!dialog} onOpenChange={(o) => !o && setDialog(null)}>
        <DialogContent title={dialog?.title}>{dialog?.body}</DialogContent>
      </Dialog>
    </>
  );
}
