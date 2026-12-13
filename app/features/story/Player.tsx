// The story player: used by the public reader (/play/:slug) and by the in-app playtest (debug mode).
// Reading flows like a book — each scene you enter is appended below the last, your choice echoed in
// between — with a character sheet, codex, path map, endings, saves and a "read my path" book.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon } from "~/components/ui/Icon";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { BookCover } from "~/features/manuscript/BookCover";
import { DEFAULT_READER_FONT, readerRootProps, resolveChapterTheme } from "~/features/manuscript/ChapterView";
import { TiptapView } from "~/features/manuscript/render";
import { useT } from "~/i18n/react";
import { googleFontsHref } from "~/lib/themes";
import type { StoryCover, StoryStyling } from "~/lib/types";
import { describeCondition, pct } from "./describe";
import {
  allChoices,
  choiceLabel,
  coerce,
  endingsOf,
  explain,
  initialState,
  makeContext,
  renderSceneDoc,
  replayStates,
  serializeSession,
  deserializeSession,
  sessionChoose,
  sessionRewind,
  type ChoiceOption,
  type EngineContext,
} from "./engine";
import { ENDING_META } from "./meta";
import { BookDrawer, CodexDrawer, DebugDrawer, EndingsDrawer, MapDrawer, SavesDrawer, SheetDrawer, fmtValue } from "./PlayerDrawers";
import { UntranslatedNote } from "./ReaderLang";
import { readJSON, readLS, writeLS } from "./storage";
import type { CardSnap, Change, PlayState, Session, StoryGraph, Value } from "./types";
import "~/features/manuscript/manuscript.css";
import "./story.css";

export interface PlayerMeta {
  title: string;
  subtitle: string | null;
  author: string | null;
  cover: StoryCover;
  styling: StoryStyling;
  worldName: string;
}

export interface PlayerStats {
  get: () => Promise<Record<string, number> | null>;
  record: (key: string) => void;
}

export type DrawerTab = "sheet" | "codex" | "map" | "endings" | "saves" | "book" | "debug";

export interface PlayerProps {
  graph: StoryGraph;
  cards: Record<string, CardSnap>;
  meta: PlayerMeta;
  /** localStorage namespace for autosave, slots and endings found. */
  storageKey: string;
  /** Public reader: cover page with Start / Continue. */
  showTitlePage?: boolean;
  /** Playtest: show hidden choices, explain conditions, edit variables. */
  debug?: boolean;
  /** Playtest: start here instead of the start scene (changing it restarts). */
  startSceneId?: string | null;
  stats?: PlayerStats | null;
  className?: string;
  /** Extra header controls (playtest). */
  headerExtra?: ReactNode;
  footer?: ReactNode;
  onSceneChange?: (sceneId: string) => void;
  onEditScene?: (sceneId: string) => void;
  /** Reading language (the graph is already localised); with `untranslated` scenes marked as fallbacks. */
  lang?: { current: string; default: string };
  /** Scene ids whose text is shown in the default language. */
  untranslated?: string[];
  /** Title page: top-right controls (language switch). */
  titleExtra?: ReactNode;
  /** Title page: a note under the blurb (e.g. "not translated yet"). */
  notice?: ReactNode;
}

interface Toast {
  id: number;
  change: Change;
}

let toastSeq = 0;

export function changeText(c: Change): string {
  if (c.kind === "reveal") return `New in your codex: ${c.label}`;
  if (c.kind === "item") return c.to ? `Gained ${c.label}` : `Lost ${c.label}`;
  if (c.kind === "var" && typeof c.delta === "number") return `${c.delta > 0 ? "+" : "−"}${Math.abs(c.delta)} ${c.label}`;
  return `${c.label} → ${fmtValue(c.to)}`;
}

function changeTone(c: Change) {
  if (c.kind === "reveal") return "reveal";
  if (c.kind === "item") return c.to ? "up" : "down";
  if (typeof c.delta === "number") return c.delta > 0 ? "up" : "down";
  return "neutral";
}

export function ChangeChip({ change, cards }: { change: Change; cards: Record<string, CardSnap> }) {
  const card = change.cardId ? cards[change.cardId] : null;
  const icon = change.kind === "reveal" ? "book-open" : change.kind === "item" ? "backpack" : change.kind === "prop" ? "map-pin" : null;
  const t = useT();
  const text =
    change.kind === "reveal" ? t("play.change.reveal", { label: change.label }) : change.kind === "item" ? t(change.to ? "play.change.gained" : "play.change.lost", { label: change.label }) : changeText(change);
  return (
    <span className={cn("sf-chip", `sf-chip-${changeTone(change)}`)}>
      {card?.coverUrl ? <img src={card.coverUrl} alt="" /> : icon ? <Icon name={icon} size={11} /> : null}
      {text}
    </span>
  );
}

export function Player(props: PlayerProps) {
  const { graph, cards, meta, storageKey, showTitlePage, debug, stats } = props;
  const [endingsFound, setEndingsFound] = useState<string[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [drawer, setDrawer] = useState<DrawerTab | null>(null);
  const [codexCard, setCodexCard] = useState<string | null>(null);
  const [toasts, setToasts] = useState<Toast[]>([]);
  const [counts, setCounts] = useState<Record<string, number> | null>(null);
  const [scale, setScale] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [pulse, setPulse] = useState(0);
  const t = useT();
  const scroller = useRef<HTMLDivElement>(null);
  const scrollTo = useRef<number | null>(null);

  const ctx: EngineContext = useMemo(() => makeContext(graph, cards, { endingsReached: endingsFound }), [graph, cards, endingsFound]);
  const translating = !!props.lang && props.lang.current !== props.lang.default;
  const fallback = useMemo(() => new Set(translating ? (props.untranslated ?? []) : []), [translating, props.untranslated]);
  const k = (suffix: string) => `${storageKey}:${suffix}`;

  // ─── Persistence ─────────────────────────────────────────────────────
  useEffect(() => {
    setEndingsFound(readJSON<string[]>(k("endings"), []));
    setSaved(readLS(k("auto")));
    setScale(Number(readLS("manuscript:reader-scale")) || 1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storageKey]);
  useEffect(() => {
    if (session) writeLS(k("auto"), serializeSession(session));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [session]);

  const refreshStats = useCallback(() => {
    stats?.get().then(setCounts).catch(() => {});
  }, [stats]);
  useEffect(refreshStats, [refreshStats]);

  const toast = useCallback((changes: Change[]) => {
    const list = changes.filter((c) => c.kind !== "reveal" || true).slice(-4);
    if (!list.length) return;
    const items = list.map((change) => ({ id: ++toastSeq, change }));
    setToasts((t) => [...t, ...items].slice(-5));
    setPulse((p) => p + 1);
    const ids = new Set(items.map((i) => i.id));
    setTimeout(() => setToasts((t) => t.filter((x) => !ids.has(x.id))), 3400);
  }, []);

  const noteEnding = useCallback(
    (s: PlayState) => {
      if (!s.ended) return;
      stats?.record(`ending:${s.ended.sceneId}`);
      setEndingsFound((prev) => {
        if (prev.includes(s.ended!.sceneId)) return prev;
        const next = [...prev, s.ended!.sceneId];
        writeLS(k("endings"), JSON.stringify(next));
        return next;
      });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stats, storageKey],
  );

  const begin = useCallback(
    (sceneId?: string | null) => {
      const r = initialState(ctx, { sceneId: sceneId ?? props.startSceneId ?? null });
      setSession({ state: r.state, past: [] });
      setError(null);
      setDrawer((d) => (d === "debug" ? d : null));
      stats?.record("start");
      toast(r.changes.filter((c) => c.kind !== "reveal"));
      noteEnding(r.state);
      scrollTo.current = 0;
    },
    [ctx, props.startSceneId, stats, toast, noteEnding],
  );

  // Playtest starts immediately (and restarts when the start scene changes).
  useEffect(() => {
    if (!showTitlePage) begin();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showTitlePage, props.startSceneId]);

  // If the graph changes under a running playtest, keep the session when its scene still exists.
  useEffect(() => {
    if (session && !graph.scenes[session.state.sceneId]) setError(t("play.error.sceneDeleted"));
  }, [graph, session, t]);

  const state = session?.state ?? null;
  useEffect(() => {
    if (state) props.onSceneChange?.(state.sceneId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state?.sceneId]);

  const act = useCallback(
    (choiceId: string, opts: { input?: string; timedOut?: boolean } = {}) => {
      if (!session) return;
      try {
        const r = sessionChoose(ctx, session, choiceId, opts);
        scrollTo.current = session.state.steps.length;
        setSession(r.session);
        setError(null);
        toast(r.changes);
        stats?.record(choiceId);
        noteEnding(r.session.state);
        setTimeout(refreshStats, 400);
      } catch (e) {
        setError((e as Error).message);
      }
    },
    [ctx, session, toast, stats, noteEnding, refreshStats],
  );

  const canRewind = !!session?.past.length && (debug || graph.settings?.allowRewind !== false);
  const rewind = useCallback(() => {
    if (!session || !canRewind) return;
    setSession(sessionRewind(session));
    setError(null);
  }, [session, canRewind]);

  const setVar = useCallback(
    (varId: string, value: Value) => {
      if (!session) return;
      const v = graph.variables[varId];
      const next: PlayState = { ...session.state, vars: { ...session.state.vars, [varId]: coerce(v, value) } };
      setSession({ state: next, past: [...session.past, session.state] });
    },
    [session, graph.variables],
  );

  const load = useCallback(
    (raw: string | null) => {
      const s = deserializeSession(ctx, raw);
      if (!s) {
        setError(t("play.error.oldSave"));
        return false;
      }
      setSession(s);
      setError(null);
      setDrawer(null);
      scrollTo.current = Math.max(0, s.state.steps.length - 1);
      return true;
    },
    [ctx, t],
  );

  // Scroll to the newly entered scene.
  useEffect(() => {
    if (scrollTo.current == null) return;
    const idx = scrollTo.current;
    scrollTo.current = null;
    requestAnimationFrame(() => {
      const el = scroller.current?.querySelector<HTMLElement>(`[data-step="${idx}"]`);
      if (el && scroller.current) scroller.current.scrollTo({ top: Math.max(0, el.offsetTop - 24), behavior: idx === 0 ? "auto" : "smooth" });
      else scroller.current?.scrollTo({ top: 0 });
    });
  }, [session]);

  // Keyboard: 1–9 choose, Backspace rewinds.
  const options = useMemo(() => (state ? allChoices(ctx, state) : []), [ctx, state]);
  const visible = useMemo(() => options.filter((o) => o.visible || debug), [options, debug]);
  useEffect(() => {
    if (!state) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === "INPUT" || t.tagName === "TEXTAREA" || t.tagName === "SELECT" || t.isContentEditable)) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const n = Number(e.key);
      if (n >= 1 && n <= 9) {
        const o = visible.filter((x) => x.available && x.choice.kind !== "input")[n - 1];
        if (o) (e.preventDefault(), act(o.choice.id));
      } else if (e.key === "Backspace" && canRewind) {
        e.preventDefault();
        rewind();
      } else if (e.key === "Escape") setDrawer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [state, visible, act, rewind, canRewind]);

  const theme = resolveChapterTheme(undefined, meta.styling);
  const fonts = useMemo(() => googleFontsHref([DEFAULT_READER_FONT, ...(meta.styling.font ? [meta.styling.font] : [])]), [meta.styling.font]);
  const endings = useMemo(() => endingsOf(graph), [graph]);

  // ─── Title page ──────────────────────────────────────────────────────
  if (!session) {
    const root = readerRootProps(theme, cn("relative min-h-full", props.className));
    const scenes = Object.keys(graph.scenes).length;
    return (
      <div {...root}>
        <link rel="stylesheet" href={fonts} />
        {props.titleExtra && <div className="sf-ui absolute top-4 right-4 z-10">{props.titleExtra}</div>}
        <div className="mx-auto grid max-w-5xl gap-12 px-6 py-16 md:grid-cols-[minmax(0,300px)_1fr] md:py-24">
          <div className="mx-auto w-56 md:w-full">
            <BookCover cover={meta.cover} title={meta.title} subtitle={meta.subtitle} author={meta.author} />
          </div>
          <div>
            <div className="mb-3 text-[11px] tracking-[0.3em] uppercase" style={{ color: "var(--qr-muted)" }}>
              {meta.worldName ? t("play.title.kickerOf", { worldName: meta.worldName }) : t("play.title.kicker")}
            </div>
            <h1 className="text-4xl leading-tight [text-wrap:balance] md:text-5xl">{meta.title}</h1>
            {meta.subtitle && (
              <p className="mt-3 text-xl italic" style={{ color: "var(--qr-muted)" }}>
                {meta.subtitle}
              </p>
            )}
            {meta.author && <p className="mt-6 text-sm tracking-[0.2em] uppercase">{t("play.title.by", { author: meta.author })}</p>}
            <div className="sf-ui mt-6 flex flex-wrap items-center gap-3 text-sm" style={{ color: "var(--qr-muted)" }}>
              <span>{t("play.title.scenes", { count: scenes })}</span>
              <span>·</span>
              <span>
                {t("play.title.endings", { count: endings.length })}
              </span>
              {endingsFound.length > 0 && (
                <>
                  <span>·</span>
                  <span>{t("play.title.found", { count: endingsFound.filter((id) => graph.scenes[id]?.ending).length })}</span>
                </>
              )}
            </div>
            <p className="sf-ui mt-5 max-w-md text-sm leading-relaxed" style={{ color: "var(--qr-muted)" }}>
              {t("play.title.blurb")}
            </p>
            {props.notice && <div className="sf-ui mt-5 max-w-md">{props.notice}</div>}
            <div className="sf-ui mt-8 flex flex-wrap gap-2">
              <button type="button" onClick={() => begin()} className="rounded-full bg-[var(--qr-fg)] px-5 py-2.5 text-sm font-medium text-[var(--qr-bg)] transition hover:opacity-90">
                {saved ? t("play.title.startOver") : t("play.title.begin")}
              </button>
              {saved && (
                <button type="button" onClick={() => load(saved)} className="rounded-full border border-[var(--qr-rule)] px-5 py-2.5 text-sm transition hover:bg-[color-mix(in_oklab,var(--qr-fg)_8%,transparent)]">
                  {t("play.title.continue")}
                </button>
              )}
            </div>
            {error && <p className="sf-ui mt-4 text-sm text-rose-400">{error}</p>}
          </div>
        </div>
        {props.footer}
      </div>
    );
  }

  // ─── Playing ─────────────────────────────────────────────────────────
  const s = session.state;
  // A container: the player also lives in narrow panes (playtest), so it adapts to its own width.
  const root = readerRootProps(theme, cn("@container flex h-full min-h-0 flex-col overflow-hidden", props.className));
  const chapterOf = (sceneId: string) => graph.scenes[sceneId]?.chapterId ?? null;
  const chapterTitle = (id: string | null) => graph.chapters.find((c) => c.id === id)?.title ?? null;
  const chapterNo = (id: string | null) => graph.chapters.findIndex((c) => c.id === id) + 1;
  const current = chapterOf(s.sceneId);
  let from = s.steps.length - 1;
  while (from > 0 && chapterOf(s.steps[from - 1].sceneId) === current) from--;
  from = Math.max(from, s.steps.length - 40);

  return (
    <div {...root}>
      <link rel="stylesheet" href={fonts} />
      <header className="sf-ui relative z-20 flex h-12 shrink-0 items-center gap-0.5 border-b border-[var(--qr-rule)] px-2">
        {showTitlePage && (
          <HeadBtn icon="book-marked" label={t("play.head.titlePage")} onClick={() => setSession(null)} />
        )}
        <div className="min-w-0 flex-1 truncate px-1 text-sm">
          <span>{meta.title}</span>
          {chapterTitle(current) && <span style={{ color: "var(--qr-muted)" }}> · {chapterTitle(current)}</span>}
        </div>
        {props.headerExtra}
        {graph.settings?.allowRewind !== false || debug ? <HeadBtn icon="undo-2" label={t("play.head.undo")} onClick={rewind} disabled={!canRewind} /> : null}
        <HeadBtn icon="user-round" label={t("play.head.sheet")} onClick={() => setDrawer(drawer === "sheet" ? null : "sheet")} active={drawer === "sheet"} pulse={pulse} />
        <HeadBtn icon="book-open" label={t("play.head.codex")} onClick={() => setDrawer(drawer === "codex" ? null : "codex")} active={drawer === "codex"} />
        <HeadBtn icon="map" label={t("play.head.path")} onClick={() => setDrawer(drawer === "map" ? null : "map")} active={drawer === "map"} className="@max-xl:hidden" />
        <HeadBtn icon="trophy" label={t("play.head.endings")} onClick={() => setDrawer(drawer === "endings" ? null : "endings")} active={drawer === "endings"} className="@max-xl:hidden" />
        <HeadBtn icon="save" label={t("play.head.saves")} onClick={() => setDrawer(drawer === "saves" ? null : "saves")} active={drawer === "saves"} />
        <HeadBtn icon="scroll-text" label={t("play.head.book")} onClick={() => setDrawer(drawer === "book" ? null : "book")} active={drawer === "book"} className="@max-xl:hidden" />
        {debug && <HeadBtn icon="bug" label={t("play.head.debug")} onClick={() => setDrawer(drawer === "debug" ? null : "debug")} active={drawer === "debug"} />}
        <span className="mx-1 h-5 w-px bg-[var(--qr-rule)] @max-xl:hidden" />
        <HeadBtn icon="a-large-small" label={t("play.head.smaller")} onClick={() => setScale((v) => { const n = Math.max(0.8, +(v - 0.1).toFixed(2)); writeLS("manuscript:reader-scale", String(n)); return n; })} className="@max-xl:hidden" />
        <HeadBtn icon="type" label={t("play.head.larger")} onClick={() => setScale((v) => { const n = Math.min(1.5, +(v + 0.1).toFixed(2)); writeLS("manuscript:reader-scale", String(n)); return n; })} className="@max-xl:hidden" />
      </header>

      <div className="relative min-h-0 flex-1">
        <div
          ref={scroller}
          className="h-full overflow-y-auto scrollbar-thin"
          style={{ fontSize: `${16 * scale}px` }}
          onClickCapture={(e) => {
            const a = (e.target as HTMLElement).closest("a");
            const href = a?.getAttribute("href") ?? "";
            if (href.startsWith("#codex-")) {
              e.preventDefault();
              setCodexCard(href.slice(7));
              setDrawer("codex");
            }
          }}
        >
          <article className="mx-auto w-full max-w-[38em] px-6 pt-12 pb-24">
            <Log ctx={ctx} state={s} from={from} counts={counts} chapterTitle={chapterTitle} chapterNo={chapterNo} onBook={() => setDrawer("book")} fallback={fallback} lang={props.lang} />

            {error && (
              <div className="sf-ui my-6 flex items-center gap-2 rounded-lg border border-rose-400/40 bg-rose-500/10 px-3 py-2 text-sm text-rose-300">
                <Icon name="triangle-alert" size={14} /> {error}
                <button type="button" onClick={() => begin()} className="ml-auto underline">
                  {t("play.restart")}
                </button>
              </div>
            )}

            {s.ended ? (
              <EndingCard state={s} ctx={ctx} found={endingsFound} total={endings.length} onRestart={() => begin()} onRewind={canRewind ? rewind : undefined} onBook={() => setDrawer("book")} onEndings={() => setDrawer("endings")} />
            ) : (
              <Choices key={`${s.sceneId}:${s.steps.length}`} ctx={ctx} state={s} options={visible} debug={!!debug} onChoose={act} onRestart={() => begin()} onEditScene={props.onEditScene} />
            )}
          </article>
          {props.footer}
        </div>

        <div className="sf-ui pointer-events-none absolute top-3 right-3 z-30 flex w-[min(80vw,300px)] flex-col items-end gap-1.5" aria-live="polite">
          {toasts.map((t) => (
            <div key={t.id} className="sf-toast">
              <ChangeChip change={t.change} cards={cards} />
            </div>
          ))}
        </div>

        {drawer && (
          <>
            <div className="absolute inset-0 z-30 bg-black/30 @lg:bg-black/15" onClick={() => setDrawer(null)} />
            <aside className="sf-ui sf-drawer absolute inset-y-0 right-0 z-40 flex w-full flex-col border-l border-[var(--qr-rule)] bg-[var(--qr-bg)] shadow-2xl @lg:w-[380px]">
              <div className="flex h-11 shrink-0 items-center gap-1 border-b border-[var(--qr-rule)] px-2">
                <DrawerTabs tab={drawer} setTab={setDrawer} debug={!!debug} />
                <div className="flex-1" />
                <HeadBtn icon="x" label={t("common.close")} onClick={() => setDrawer(null)} />
              </div>
              <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin p-4">
                {drawer === "sheet" && <SheetDrawer ctx={ctx} state={s} debug={!!debug} onCard={(id) => (setCodexCard(id), setDrawer("codex"))} />}
                {drawer === "codex" && <CodexDrawer ctx={ctx} state={s} cardId={codexCard} setCardId={setCodexCard} debug={!!debug} />}
                {drawer === "map" && <MapDrawer ctx={ctx} state={s} />}
                {drawer === "endings" && <EndingsDrawer ctx={ctx} state={s} found={endingsFound} />}
                {drawer === "saves" && <SavesDrawer ctx={ctx} session={session} storageKey={storageKey} onLoad={load} />}
                {drawer === "book" && <BookDrawer ctx={ctx} state={s} meta={meta} />}
                {drawer === "debug" && debug && <DebugDrawer ctx={ctx} state={s} setVar={setVar} onJump={(id) => begin(id)} onRestart={() => begin()} />}
              </div>
            </aside>
          </>
        )}
      </div>
    </div>
  );
}

function HeadBtn({ icon, label, onClick, disabled, active, pulse, className }: { icon: string; label: string; onClick: () => void; disabled?: boolean; active?: boolean; pulse?: number; className?: string }) {
  return (
    <Tooltip content={label} side="bottom">
      <button
        type="button"
        aria-label={label}
        onClick={onClick}
        disabled={disabled}
        className={cn("relative grid h-8 w-8 shrink-0 place-items-center rounded-lg transition hover:bg-[color-mix(in_oklab,var(--qr-fg)_9%,transparent)] disabled:opacity-30", active && "bg-[color-mix(in_oklab,var(--qr-fg)_12%,transparent)] text-[var(--qr-accent)]", className)}
      >
        <Icon name={icon} size={16} />
        {!!pulse && <span key={pulse} className="sf-pulse" />}
      </button>
    </Tooltip>
  );
}

const TAB_META: Record<DrawerTab, { icon: string; label: string }> = {
  sheet: { icon: "user-round", label: "Sheet" },
  codex: { icon: "book-open", label: "Codex" },
  map: { icon: "map", label: "Path" },
  endings: { icon: "trophy", label: "Endings" },
  saves: { icon: "save", label: "Saves" },
  book: { icon: "scroll-text", label: "Book" },
  debug: { icon: "bug", label: "Debug" },
};

function DrawerTabs({ tab, setTab, debug }: { tab: DrawerTab; setTab: (t: DrawerTab) => void; debug: boolean }) {
  const tr = useT();
  const tabs = (Object.keys(TAB_META) as DrawerTab[]).filter((t) => t !== "debug" || debug);
  return (
    <div className="flex min-w-0 gap-0.5 overflow-x-auto scrollbar-none">
      {tabs.map((t) => (
        <button
          key={t}
          type="button"
          onClick={() => setTab(t)}
          className={cn("flex h-7 shrink-0 items-center gap-1 rounded-md px-2 text-xs transition", tab === t ? "bg-[color-mix(in_oklab,var(--qr-fg)_12%,transparent)]" : "opacity-60 hover:opacity-100")}
        >
          <Icon name={TAB_META[t].icon} size={12} /> {tr.dyn(`play.tab.${t}`, undefined, TAB_META[t].label)}
        </button>
      ))}
    </div>
  );
}

// ─── The log (scenes read so far in this chapter) ───────────────────────────

function Log({
  ctx,
  state,
  from,
  counts,
  chapterTitle,
  chapterNo,
  onBook,
  fallback,
  lang,
}: {
  ctx: EngineContext;
  state: PlayState;
  from: number;
  counts: Record<string, number> | null;
  chapterTitle: (id: string | null) => string | null;
  chapterNo: (id: string | null) => number;
  onBook: () => void;
  /** Scenes shown in the default language (reading a translation). */
  fallback: Set<string>;
  lang?: { current: string; default: string };
}) {
  const replay = useMemo(() => replayStates(ctx, state), [ctx, state]);
  const t = useT();
  // Echo the choice in the CURRENT language (a save may come from another language).
  const labelOf = (i: number) => {
    const step = state.steps[i];
    const c = step.choiceId ? ctx.graph.choices[step.choiceId] : undefined;
    return c ? choiceLabel(ctx, replay?.[i] ?? state, c) : step.label;
  };
  const cardLinks = useMemo(() => Object.fromEntries(Object.keys(ctx.cards).map((id) => [id, `#codex-${id}`])), [ctx.cards]);
  const steps = state.steps;
  const share = (sceneId: string, choiceId: string) => {
    if (!counts) return null;
    const siblings = (ctx.choicesByScene.get(sceneId) ?? []).filter((c) => c.kind !== "auto");
    const total = siblings.reduce((n, c) => n + (counts[c.id] ?? 0), 0);
    return total >= 3 ? (counts[choiceId] ?? 0) / total : null;
  };
  return (
    <div className="qr-prose sf-log">
      {from > 0 && (
        <button type="button" onClick={onBook} className="sf-ui mb-10 flex w-full items-center justify-center gap-2 text-xs tracking-wider uppercase" style={{ color: "var(--qr-muted)" }}>
          <Icon name="scroll-text" size={13} /> {t("play.log.earlier")}
        </button>
      )}
      {steps.slice(from).map((step, j) => {
        const i = from + j;
        const scene = ctx.graph.scenes[step.sceneId];
        const chapterId = scene?.chapterId ?? null;
        const prevChapter = i > 0 ? (ctx.graph.scenes[steps[i - 1].sceneId]?.chapterId ?? null) : "__none";
        const doc = renderSceneDoc(ctx, replay?.[i] ?? state, step.sceneId);
        const last = i === steps.length - 1;
        const s = step.choiceId && !step.auto ? share(step.sceneId, step.choiceId) : null;
        return (
          <section key={`${i}:${step.sceneId}`} data-step={i} className={cn("sf-scene", !last && "sf-scene-past")}>
            {chapterId !== prevChapter && chapterTitle(chapterId) && (
              <header className="sf-chapter-head">
                <div className="text-[0.7em] tracking-[0.3em] uppercase" style={{ color: "var(--qr-muted)" }}>
                  {t("play.log.chapter", { n: chapterNo(chapterId) })}
                </div>
                <h2>{chapterTitle(chapterId)}</h2>
              </header>
            )}
            {fallback.has(step.sceneId) && lang ? (
              <>
                <UntranslatedNote kind="scene" lang={lang.current} source={lang.default} className="mb-2" />
                <div lang={lang.default}>
                  <TiptapView doc={doc} cardLinks={cardLinks} animate={last} />
                </div>
              </>
            ) : (
              <TiptapView doc={doc} cardLinks={cardLinks} animate={last} />
            )}
            {step.choiceId && !step.auto && (
              <div className="sf-ui sf-echo">
                <span className="sf-echo-mark">›</span>
                <span>
                  {labelOf(i)}
                  {step.input ? <> — “{step.input}”</> : null}
                  {step.timedOut ? <em className="opacity-70"> {t("play.log.timedOut")}</em> : null}
                </span>
                {s != null && <span className="sf-share">{t("play.log.share", { pct: pct(s) })}</span>}
              </div>
            )}
            {step.roll && <RollLine roll={step.roll} />}
            {!!step.changes?.length && (
              <div className="sf-ui sf-changes">
                {step.changes.map((c, k) => (
                  <ChangeChip key={k} change={c} cards={ctx.cards} />
                ))}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function RollLine({ roll }: { roll: NonNullable<PlayState["steps"][number]["roll"]> }) {
  const dice = roll.dice.length ? `${roll.formula === "chance" ? "d100" : roll.formula} ${roll.dice.join(" + ")}` : "";
  const detail =
    roll.formula === "threshold"
      ? `${roll.statName} ${roll.stat} vs ${roll.dc}`
      : roll.formula === "chance"
        ? `${dice} vs ${Math.round(roll.odds * 100)} (${roll.statName} ${roll.stat})`
        : `${dice} + ${roll.statName} ${roll.stat} = ${roll.total} vs DC ${roll.dc}`;
  const t = useT();
  return (
    <div className={cn("sf-ui sf-roll", roll.success ? "sf-roll-ok" : "sf-roll-fail")}>
      <Icon name={roll.dice.length ? "dices" : "gauge"} size={14} />
      <span className="font-medium">{roll.success ? t("play.roll.success") : t("play.roll.failure")}</span>
      <span className="opacity-75">{detail}</span>
    </div>
  );
}

// ─── Choices ────────────────────────────────────────────────────────────────

function Choices({
  ctx,
  state,
  options,
  debug,
  onChoose,
  onRestart,
  onEditScene,
}: {
  ctx: EngineContext;
  state: PlayState;
  options: ChoiceOption[];
  debug: boolean;
  onChoose: (id: string, opts?: { input?: string; timedOut?: boolean }) => void;
  onRestart: () => void;
  onEditScene?: (sceneId: string) => void;
}) {
  const scene = ctx.graph.scenes[state.sceneId];
  const timer = scene?.timer && scene.timer.seconds > 0 && scene.timer.choiceId && ctx.graph.choices[scene.timer.choiceId]?.sceneId === scene.id ? scene.timer : null;
  const showOdds = ctx.graph.settings?.showOdds !== false;
  const t = useT();
  let n = 0;

  if (!options.length) {
    return (
      <div className="sf-ui sf-deadend">
        <p>{t(debug ? "play.deadEndDebug" : "play.deadEnd")}</p>
        <div className="mt-3 flex justify-center gap-2">
          <button type="button" onClick={onRestart} className="sf-btn">
            <Icon name="rotate-ccw" size={14} /> {t("play.playAgain")}
          </button>
          {debug && onEditScene && (
            <button type="button" onClick={() => onEditScene(state.sceneId)} className="sf-btn">
              <Icon name="pencil" size={14} /> {t("play.editScene")}
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="sf-ui sf-choices">
      {timer && <TimerBar seconds={timer.seconds} onDone={() => onChoose(timer.choiceId!, { timedOut: true })} />}
      <ol>
        {options.map((o) => {
          const c = o.choice;
          const num = o.available && c.kind !== "input" ? ++n : null;
          const why = debug && !o.available ? explain(ctx, state, c.conditions) : [];
          if (c.kind === "input") return <InputChoice key={c.id} option={o} onSubmit={(v) => onChoose(c.id, { input: v })} debug={debug} why={why} ctx={ctx} />;
          return (
            <li key={c.id}>
              <button type="button" disabled={!o.available} onClick={() => onChoose(c.id)} className={cn("sf-choice", !o.available && "sf-choice-locked", debug && !o.visible && "sf-choice-hidden")}>
                <span className="sf-choice-num">{num ?? <Icon name="lock" size={12} />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block">{o.label}</span>
                  {!o.available && c.lockedHint && <span className="sf-choice-hint">{c.lockedHint}</span>}
                </span>
                {c.kind === "check" && c.check && (
                  <span className="sf-badge">
                    <Icon name={c.check.formula === "threshold" ? "gauge" : "dices"} size={12} />
                    {o.statName}
                    {showOdds && o.odds != null ? ` · ${pct(o.odds)}` : ""}
                  </span>
                )}
              </button>
              {debug && (!o.available || !o.visible) && <Why why={why} ctx={ctx} hidden={!o.visible} />}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

function Why({ why, ctx, hidden }: { why: ReturnType<typeof explain>; ctx: EngineContext; hidden: boolean }) {
  const t = useT();
  return (
    <div className="sf-why">
      {hidden && <span className="sf-why-tag">{t("play.debug.hidden")}</span>}
      {why.map((w, i) => (
        <span key={i} className={w.pass ? "text-emerald-400" : "text-rose-400"}>
          {w.pass ? "✓" : "✗"} {describeCondition(ctx, w.cond)} <span className="opacity-60">({t("play.debug.now", { value: fmtValue(w.current) })})</span>
        </span>
      ))}
      {!why.length && <span className="opacity-70">{t("play.debug.spent")}</span>}
    </div>
  );
}

function InputChoice({ option, onSubmit, debug, why, ctx }: { option: ChoiceOption; onSubmit: (v: string) => void; debug: boolean; why: ReturnType<typeof explain>; ctx: EngineContext }) {
  const c = option.choice;
  const [v, setV] = useState("");
  const t = useT();
  return (
    <li>
      <form
        className={cn("sf-input", !option.available && "opacity-50")}
        onSubmit={(e) => {
          e.preventDefault();
          if (v.trim() && option.available) onSubmit(v);
        }}
      >
        <input
          autoFocus={option.available}
          value={v}
          disabled={!option.available}
          onChange={(e) => setV(e.target.value)}
          maxLength={c.input?.maxLength || 80}
          placeholder={c.input?.placeholder || t("play.choice.inputPlaceholder")}
          aria-label={option.label}
        />
        <button type="submit" disabled={!v.trim() || !option.available} className="sf-btn sf-btn-primary">
          {option.label} <Icon name="corner-down-left" size={13} />
        </button>
      </form>
      {debug && !option.available && <Why why={why} ctx={ctx} hidden={!option.visible} />}
    </li>
  );
}

function TimerBar({ seconds, onDone }: { seconds: number; onDone: () => void }) {
  const [left, setLeft] = useState(seconds);
  const t = useT();
  const done = useRef(onDone);
  done.current = onDone;
  useEffect(() => {
    const start = Date.now();
    const id = setInterval(() => {
      const l = Math.max(0, seconds - (Date.now() - start) / 1000);
      setLeft(l);
      if (l <= 0) {
        clearInterval(id);
        done.current();
      }
    }, 100);
    return () => clearInterval(id);
  }, [seconds]);
  return (
    <div className="sf-timer" role="timer" aria-label={t("play.timer.left", { count: Math.ceil(left) })}>
      <div className="sf-timer-fill" style={{ width: `${(left / seconds) * 100}%` }} />
      <span>{Math.ceil(left)}s</span>
    </div>
  );
}

function EndingCard({
  state,
  ctx,
  found,
  total,
  onRestart,
  onRewind,
  onBook,
  onEndings,
}: {
  state: PlayState;
  ctx: EngineContext;
  found: string[];
  total: number;
  onRestart: () => void;
  onRewind?: () => void;
  onBook: () => void;
  onEndings: () => void;
}) {
  const e = state.ended!;
  const m = ENDING_META[e.kind] ?? ENDING_META.neutral;
  // Title in the current language (the saved one may be from another language).
  const scene = ctx.graph.scenes[e.sceneId];
  const title = scene?.ending?.title || scene?.title || e.title;
  const n = found.filter((id) => ctx.graph.scenes[id]?.ending).length;
  const t = useT();
  return (
    <div className="sf-ui sf-ending" style={{ ["--sf-ending" as string]: m.color }}>
      <div className="sf-ending-kind">
        <Icon name={m.icon} size={14} /> {t.dyn(`play.ending.${e.kind}`, undefined, m.label)}
      </div>
      <h2>{title}</h2>
      <p className="text-sm" style={{ color: "var(--qr-muted)" }}>
        {t("play.ending.found", { n, count: total })}
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-2">
        <button type="button" onClick={onRestart} className="sf-btn sf-btn-primary">
          <Icon name="rotate-ccw" size={14} /> {t("play.playAgain")}
        </button>
        {onRewind && (
          <button type="button" onClick={onRewind} className="sf-btn">
            <Icon name="undo-2" size={14} /> {t("play.ending.undo")}
          </button>
        )}
        <button type="button" onClick={onBook} className="sf-btn">
          <Icon name="scroll-text" size={14} /> {t("play.ending.readPath")}
        </button>
        <button type="button" onClick={onEndings} className="sf-btn">
          <Icon name="trophy" size={14} /> {t("play.head.endings")}
        </button>
      </div>
    </div>
  );
}
