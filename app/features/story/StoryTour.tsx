// First-time guide for the interactive story workspace. Each step shows the matching view.
import { useEffect, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import type { FlowView } from "./ui";

export const TOUR_KEY = "story:tour:v1";

// Texts: `story.tour.<key>.title` / `.body` (the body may show a {{token}} example).
const STEPS: Array<{ key: string; icon: string; view?: FlowView; mode?: "build" | "publish" }> = [
  { key: "map", icon: "waypoints", view: "map", mode: "build" },
  { key: "write", icon: "pen-line", view: "write", mode: "build" },
  { key: "inspector", icon: "sliders-horizontal", view: "map", mode: "build" },
  { key: "playtest", icon: "play", view: "play", mode: "build" },
  { key: "publish", icon: "rocket", mode: "publish" },
];

export function StoryTour({ open, onClose, onStep }: { open: boolean; onClose: () => void; onStep: (view: FlowView | undefined, mode: "build" | "publish" | undefined) => void }) {
  const t = useT();
  const [i, setI] = useState(0);
  useEffect(() => {
    if (open) setI(0);
  }, [open]);
  useEffect(() => {
    if (open) onStep(STEPS[i].view, STEPS[i].mode);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [i, open]);
  if (!open) return null;
  const s = STEPS[i];
  const last = i === STEPS.length - 1;
  return (
    <div role="dialog" aria-label={t("story.tour.title")} className="panel-raised absolute bottom-16 left-3 z-30 w-[min(92%,380px)] rounded-2xl p-4 shadow-2xl animate-pop">
      <div className="mb-2 flex items-center gap-2 text-[11px] text-muted">
        <Icon name="compass" size={13} className="text-accent" /> {t("story.tour.title")} · {i + 1}/{STEPS.length}
        <div className="flex-1" />
        <button type="button" aria-label={t("story.tour.close")} onClick={onClose} className="rounded p-0.5 hover:bg-white/10 hover:text-fg">
          <Icon name="x" size={13} />
        </button>
      </div>
      <h3 className="flex items-center gap-2 text-sm font-semibold">
        <Icon name={s.icon} size={16} className="text-accent" /> {t.dyn(`story.tour.${s.key}.title`)}
      </h3>
      <p className="mt-1.5 text-[13px] leading-relaxed text-fg/80">{t.dyn(`story.tour.${s.key}.body`, { token: "{{Name}}" })}</p>
      <div className="mt-3 flex items-center gap-1">
        {STEPS.map((_, k) => (
          <button key={k} type="button" aria-label={t("story.tour.step", { n: k + 1 })} onClick={() => setI(k)} className={cn("h-1.5 rounded-full transition-all", k === i ? "w-5 bg-accent" : "w-1.5 bg-white/25 hover:bg-white/40")} />
        ))}
        <div className="flex-1" />
        {i > 0 && (
          <button type="button" onClick={() => setI(i - 1)} className="h-7 rounded-lg px-2.5 text-xs text-muted hover:bg-white/10 hover:text-fg">
            {t("story.tour.back")}
          </button>
        )}
        <button type="button" onClick={() => (last ? onClose() : setI(i + 1))} className="h-7 rounded-lg bg-white px-3 text-xs font-medium text-neutral-900 hover:bg-white/90">
          {last ? t("story.tour.start") : t("story.tour.next")}
        </button>
      </div>
    </div>
  );
}
