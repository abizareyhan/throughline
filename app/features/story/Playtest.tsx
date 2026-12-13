// In-app playtest: the public player on the live (unpublished) story, with a debug HUD.
import { useMemo, useState } from "react";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useEditorLang } from "~/features/card/translation";
import { langBadge } from "~/i18n/languages";
import { useT } from "~/i18n/react";
import { useWorkspace } from "~/workspace/context";
import { localizeGraph } from "./i18n";
import { liveFlowTranslation, readerCards } from "./model";
import { Player } from "./Player";
import { useFlowUI } from "./ui";

export function Playtest() {
  const ui = useFlowUI();
  const ws = useWorkspace();
  const t = useT();
  const L = useEditorLang();
  const [debug, setDebug] = useState(true);
  const [run, setRun] = useState(0);
  // Readers never see hidden cards — neither does the playtest.
  const cards = useMemo(() => readerCards(ui.cards), [ui.cards]);
  // The playtest follows the editor's content language, exactly like /play?lang=… (default language fills gaps).
  const collab = ui.flow.collab;
  const localized = useMemo(
    () =>
      L.translating && collab
        ? localizeGraph(ui.flow.graph, liveFlowTranslation(collab.ydoc, ui.flow.graph, L.lang, ui.story.chapters))
        : { graph: ui.flow.graph, untranslated: [] as string[], translated: 0 },
    [L.translating, L.lang, collab, ui.flow.graph, ui.story.chapters],
  );
  const lang = useMemo(() => (L.translating ? { current: L.lang, default: L.defaultLang } : undefined), [L.translating, L.lang, L.defaultLang]);
  const meta = useMemo(() => {
    const tr = L.translating ? ui.story.i18n?.[L.lang] : undefined;
    return { title: tr?.title || ui.story.title, subtitle: tr?.subtitle || ui.story.subtitle, author: ui.story.author, cover: ui.story.cover, styling: ui.story.styling, worldName: ws.world.name };
  }, [ui.story, ws.world.name, L.translating, L.lang]);
  const from = ui.playStart ? localized.graph.scenes[ui.playStart] : null;
  return (
    <div className="h-full overflow-hidden rounded-b-2xl" lang={L.lang}>
      <Player
        key={`${run}:${ui.playStart ?? ""}`}
        graph={localized.graph}
        cards={cards}
        meta={meta}
        storageKey={`tl-playtest:${ui.story.id}`}
        debug={debug}
        startSceneId={ui.playStart}
        onSceneChange={ui.setPlayScene}
        onEditScene={(id) => ui.select(id, { view: "write" })}
        lang={lang}
        untranslated={localized.untranslated}
        headerExtra={
          <div className="flex items-center gap-1 pr-1">
            {L.translating && (
              <Tooltip content={t("story.playtest.inLanguage", { language: L.name(L.lang) })} side="bottom">
                <span className="rounded-full bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide">{langBadge(L.lang)}</span>
              </Tooltip>
            )}
            {from && (
              <span className="hidden truncate rounded-full bg-emerald-400/15 px-2 py-0.5 text-[10px] text-emerald-300 md:inline">{t("story.playtest.from", { title: from.title })}</span>
            )}
            <Tooltip content={debug ? t("story.playtest.readerViewHint") : t("story.playtest.debugHint")} side="bottom">
              <button type="button" onClick={() => setDebug((d) => !d)} className={cn("flex h-7 items-center gap-1 rounded-lg px-2 text-[11px]", debug ? "bg-amber-400/15 text-amber-300" : "opacity-70 hover:opacity-100")}>
                <Icon name={debug ? "bug" : "eye"} size={12} /> {debug ? t("story.playtest.debug") : t("story.playtest.readerView")}
              </button>
            </Tooltip>
            <Tooltip content={t("story.playtest.restartHint")} side="bottom">
              <button
                type="button"
                aria-label={t("play.restart")}
                onClick={() => {
                  ui.playFrom(null);
                  setRun((r) => r + 1);
                }}
                className="grid h-8 w-8 place-items-center rounded-lg opacity-80 hover:opacity-100"
              >
                <Icon name="rotate-ccw" size={15} />
              </button>
            </Tooltip>
          </div>
        }
      />
    </div>
  );
}
