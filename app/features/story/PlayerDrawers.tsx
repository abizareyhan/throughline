// Player side drawers: character sheet, codex, path map, endings, saves, book, debug.
import { useMemo, useState } from "react";
import { Checkbox } from "~/components/ui/Checkbox";
import { Icon } from "~/components/ui/Icon";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { blockHtml, TiptapView } from "~/features/manuscript/render";
import { useT } from "~/i18n/react";
import { describeRef } from "./describe";
import { choiceLabel, endingsOf, propDisplay, propValue, renderSceneDoc, replayStates, sceneTargets, serializeSession, varValue, type EngineContext } from "./engine";
import { ENDING_META } from "./meta";
import type { PlayerMeta } from "./Player";
import { SLOT_COUNT, readJSON, readLS, writeLS, type SaveSlot } from "./storage";
import type { PlayState, Session, StoryVariable, Value } from "./types";

/** Select list in the player theme (rendered in place so it inherits the --qr-* vars). */
const SF_MENU: React.CSSProperties = { background: "var(--qr-bg)", color: "var(--qr-fg)", borderColor: "var(--qr-rule)" };

export function fmtValue(v: Value | undefined): string {
  if (v == null || v === "") return "—";
  if (typeof v === "boolean") return v ? "Yes" : "No";
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : v.toFixed(1);
  return String(v);
}

const Section = ({ title, children }: { title: string; children: React.ReactNode }) => (
  <section className="mb-6">
    <h3 className="mb-2 text-[11px] font-semibold tracking-[0.2em] uppercase" style={{ color: "var(--qr-muted)" }}>
      {title}
    </h3>
    {children}
  </section>
);

// ─── Character sheet ────────────────────────────────────────────────────────

function Meter({ v, value }: { v: StoryVariable; value: Value }) {
  const n = typeof value === "number" ? value : Number(value) || 0;
  const min = typeof v.min === "number" ? v.min : 0;
  const max = typeof v.max === "number" ? v.max : Math.max(10, n);
  const t = useT();
  if (v.display === "hearts" && max - min <= 10) {
    return (
      <span className="flex gap-0.5 text-[var(--qr-accent)]" aria-label={t("play.sheet.meter", { n, max })}>
        {Array.from({ length: max - min }, (_, i) => (
          <Icon key={i} name="heart" size={13} style={{ fill: i < n - min ? "currentColor" : "none", opacity: i < n - min ? 1 : 0.35 }} />
        ))}
      </span>
    );
  }
  const f = max > min ? Math.max(0, Math.min(1, (n - min) / (max - min))) : 0;
  return (
    <span className="flex min-w-0 flex-1 items-center gap-2">
      <span className="sf-meter">
        <span style={{ width: `${f * 100}%` }} />
      </span>
      <span className="w-10 shrink-0 text-right text-xs tabular-nums">
        {fmtValue(n)}
        <span className="opacity-50">/{max}</span>
      </span>
    </span>
  );
}

export function SheetDrawer({ ctx, state, debug, onCard }: { ctx: EngineContext; state: PlayState; debug: boolean; onCard: (id: string) => void }) {
  const t = useT();
  const vars = Object.values(ctx.graph.variables)
    .filter((v) => v.visible || debug)
    .sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const groups = new Map<string, StoryVariable[]>();
  for (const v of vars) groups.set(v.group || t("play.sheet.stats"), [...(groups.get(v.group || t("play.sheet.stats")) ?? []), v]);
  const items = state.items.map((id) => ctx.cards[id]).filter(Boolean);
  return (
    <div>
      {!vars.length && !items.length && <p className="text-sm" style={{ color: "var(--qr-muted)" }}>{t("play.sheet.none")}</p>}
      {[...groups.entries()].map(([g, list]) => (
        <Section key={g} title={g}>
          <ul className="space-y-2.5">
            {list.map((v) => {
              const value = varValue(ctx, state, v.id);
              const card = v.cardId || v.bind?.cardId ? ctx.cards[(v.cardId || v.bind?.cardId)!] : null;
              return (
                <li key={v.id} className="flex items-center gap-2.5">
                  {card ? (
                    <button type="button" onClick={() => onCard(card.id)} className="sf-portrait" aria-label={card.title}>
                      {card.coverUrl ? <img src={card.coverUrl} alt="" /> : <Icon name={card.icon} size={14} />}
                    </button>
                  ) : (
                    <span className="sf-portrait">
                      <Icon name={v.kind === "boolean" ? "flag" : v.kind === "text" ? "type" : "sparkle"} size={13} />
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-sm">{v.name}</span>
                      {!v.visible && <span className="rounded bg-amber-400/15 px-1 text-[9px] tracking-wider text-amber-300 uppercase">{t("play.debug.hiddenTag")}</span>}
                    </div>
                    {v.kind === "number" && (v.display === "bar" || v.display === "hearts") ? (
                      <Meter v={v} value={value} />
                    ) : (
                      <div className="text-sm font-medium tabular-nums" style={{ color: "var(--qr-accent)" }}>
                        {fmtValue(value)}
                      </div>
                    )}
                    {v.bind && card && <div className="text-[11px]" style={{ color: "var(--qr-muted)" }}>{t("play.sheet.yourCopy", { card: card.title, prop: card.properties.find((p) => p.id === v.bind!.propId)?.name ?? t("play.sheet.value") })}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </Section>
      ))}
      {items.length > 0 && (
        <Section title={t("play.sheet.carrying")}>
          <ul className="grid grid-cols-2 gap-2">
            {items.map((c) => (
              <li key={c.id}>
                <button type="button" onClick={() => onCard(c.id)} className="sf-item">
                  {c.coverUrl ? <img src={c.coverUrl} alt="" /> : <Icon name={c.icon} size={16} />}
                  <span className="truncate">{c.title}</span>
                </button>
              </li>
            ))}
          </ul>
        </Section>
      )}
    </div>
  );
}

// ─── Codex ──────────────────────────────────────────────────────────────────

export function CodexDrawer({ ctx, state, cardId, setCardId, debug }: { ctx: EngineContext; state: PlayState; cardId: string | null; setCardId: (id: string | null) => void; debug: boolean }) {
  const t = useT();
  const known = (debug ? Object.keys(ctx.cards) : state.revealed).map((id) => ctx.cards[id]).filter(Boolean);
  const card = cardId ? ctx.cards[cardId] : null;
  if (card && (debug || state.revealed.includes(card.id))) {
    return (
      <div>
        <button type="button" onClick={() => setCardId(null)} className="mb-3 flex items-center gap-1 text-xs opacity-70 hover:opacity-100">
          <Icon name="arrow-left" size={13} /> {t("play.codex.all")}
        </button>
        {card.coverUrl && <img src={card.coverUrl} alt="" className="mb-4 max-h-64 w-full rounded-lg object-cover" />}
        <div className="text-[11px] tracking-[0.2em] uppercase" style={{ color: card.color }}>
          {card.typeName ?? t("play.codex.entry")}
        </div>
        <h3 className="mt-1 text-xl" style={{ fontFamily: "var(--qr-heading)" }}>
          {card.title}
        </h3>
        {card.properties.length > 0 && (
          <dl className="mt-4 space-y-1.5 text-sm">
            {card.properties.map((p) => {
              const now = propValue(ctx, state, card.id, p.id);
              const orig = Array.isArray(p.value) || p.kind === "card" ? propDisplay(ctx, card.id, p.value) : p.value;
              const changed = fmtValue(now as Value) !== fmtValue(orig as Value);
              if (!changed && (orig == null || orig === "")) return null;
              return (
                <div key={p.id} className="grid grid-cols-[minmax(90px,120px)_1fr] gap-2">
                  <dt style={{ color: "var(--qr-muted)" }}>{p.name}</dt>
                  <dd className={cn(changed && "sf-changed")}>
                    {fmtValue(now as Value)}
                    {changed && <span className="ml-1.5 text-[11px] opacity-60 line-through">{fmtValue(orig as Value)}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        )}
        {card.summary && (
          <div className="qr-prose mt-5 text-[0.95em]">
            <TiptapView doc={card.summary} />
          </div>
        )}
        {card.wikiUrl && (
          <a href={card.wikiUrl} target="_blank" rel="noreferrer" className="mt-5 inline-flex items-center gap-1.5 text-xs underline opacity-80 hover:opacity-100">
            <Icon name="external-link" size={12} /> {t("play.codex.readMore")}
          </a>
        )}
        <p className="mt-6 text-[11px]" style={{ color: "var(--qr-muted)" }}>
          {t("play.codex.note")}
        </p>
      </div>
    );
  }
  return (
    <div>
      {!known.length ? (
        <p className="text-sm" style={{ color: "var(--qr-muted)" }}>
          {t("play.codex.empty")}
        </p>
      ) : (
        <ul className="space-y-1">
          {known.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => setCardId(c.id)} className="flex w-full items-center gap-3 rounded-lg p-1.5 text-left transition hover:bg-[color-mix(in_oklab,var(--qr-fg)_7%,transparent)]">
                <span className="sf-portrait">{c.coverUrl ? <img src={c.coverUrl} alt="" /> : <Icon name={c.icon} size={14} style={{ color: c.color }} />}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{c.title}</span>
                  <span className="block text-[11px]" style={{ color: "var(--qr-muted)" }}>
                    {c.typeName ?? t("play.codex.entry")}
                  </span>
                </span>
                {(Object.keys(state.props).some((k) => k.startsWith(`${c.id}:`)) || Object.values(ctx.graph.variables).some((v) => v.bind?.cardId === c.id)) && (
                  <span className="rounded-full bg-[color-mix(in_oklab,var(--qr-accent)_18%,transparent)] px-1.5 text-[10px] text-[var(--qr-accent)]">{t("play.codex.changed")}</span>
                )}
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="mt-4 text-[11px]" style={{ color: "var(--qr-muted)" }}>
        {t("play.codex.discovered", { n: known.length, count: Object.keys(ctx.cards).length })}
      </p>
    </div>
  );
}

// ─── Path map (fog of war) ──────────────────────────────────────────────────

export function MapDrawer({ ctx, state }: { ctx: EngineContext; state: PlayState }) {
  const t = useT();
  const data = useMemo(() => {
    const visited = Object.keys(state.visited).filter((id) => ctx.graph.scenes[id]);
    const fog = new Set<string>();
    for (const id of visited) for (const t of sceneTargets(ctx, id)) if (!state.visited[t]) fog.add(t);
    const ids = [...visited, ...fog];
    const pts = ids.map((id) => ctx.graph.scenes[id]);
    const minX = Math.min(...pts.map((p) => p.x));
    const maxX = Math.max(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxY = Math.max(...pts.map((p) => p.y));
    const W = 340;
    const sx = maxX > minX ? (W - 60) / (maxX - minX) : 1;
    const sy = sx;
    const H = Math.max(160, (maxY - minY) * sy + 70);
    const pos = (id: string) => ({ x: 30 + (ctx.graph.scenes[id].x - minX) * sx, y: 35 + (ctx.graph.scenes[id].y - minY) * sy });
    const taken = new Set<string>();
    for (let i = 1; i < state.steps.length; i++) taken.add(`${state.steps[i - 1].sceneId}>${state.steps[i].sceneId}`);
    const edges: Array<{ a: string; b: string; taken: boolean }> = [];
    for (const id of visited) for (const t of new Set(sceneTargets(ctx, id))) edges.push({ a: id, b: t, taken: taken.has(`${id}>${t}`) });
    return { visited, fog: [...fog], pos, W, H, edges };
  }, [ctx, state]);
  return (
    <div>
      <svg viewBox={`0 0 ${data.W} ${data.H}`} className="w-full" role="img" aria-label={t("play.map.ariaLabel")}>
        {data.edges.map((e, i) => {
          const a = data.pos(e.a);
          const b = data.pos(e.b);
          return <line key={i} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="currentColor" strokeOpacity={e.taken ? 0.7 : 0.18} strokeWidth={e.taken ? 1.8 : 1} strokeDasharray={e.taken ? undefined : "3 3"} />;
        })}
        {data.fog.map((id) => {
          const p = data.pos(id);
          return (
            <g key={id}>
              <circle cx={p.x} cy={p.y} r={7} fill="none" stroke="currentColor" strokeOpacity={0.3} strokeDasharray="2 2" />
              <text x={p.x} y={p.y + 3} textAnchor="middle" fontSize={8} fill="currentColor" fillOpacity={0.45}>
                ?
              </text>
            </g>
          );
        })}
        {data.visited.map((id) => {
          const p = data.pos(id);
          const s = ctx.graph.scenes[id];
          const end = s.ending ? ENDING_META[s.ending.kind] : null;
          const here = id === state.sceneId;
          return (
            <g key={id}>
              {here && <circle cx={p.x} cy={p.y} r={11} fill="none" stroke="var(--qr-accent)" strokeWidth={1.5} />}
              <circle cx={p.x} cy={p.y} r={6} fill={end?.color ?? "var(--qr-accent)"} fillOpacity={here ? 1 : 0.75} />
              <text x={p.x} y={p.y - 11} textAnchor="middle" fontSize={8.5} fill="currentColor" fillOpacity={0.8}>
                {s.title.length > 22 ? `${s.title.slice(0, 21)}…` : s.title}
              </text>
            </g>
          );
        })}
      </svg>
      <p className="mt-3 text-[11px]" style={{ color: "var(--qr-muted)" }}>
        {t("play.map.explored", { count: data.visited.length })} · {t("play.map.glimpsed", { count: data.fog.length })}
      </p>
    </div>
  );
}

// ─── Endings ────────────────────────────────────────────────────────────────

export function EndingsDrawer({ ctx, state, found }: { ctx: EngineContext; state: PlayState; found: string[] }) {
  const endings = endingsOf(ctx.graph);
  const t = useT();
  return (
    <div>
      <p className="mb-4 text-sm" style={{ color: "var(--qr-muted)" }}>
        {t("play.endings.found", { n: found.filter((id) => ctx.graph.scenes[id]?.ending).length, count: endings.length })}
      </p>
      <ul className="space-y-2">
        {endings.map((s) => {
          const got = found.includes(s.id) || state.ended?.sceneId === s.id;
          const m = ENDING_META[s.ending!.kind] ?? ENDING_META.neutral;
          return (
            <li key={s.id} className={cn("sf-ending-row", !got && "opacity-60")} style={{ ["--sf-ending" as string]: m.color }}>
              <Icon name={got ? m.icon : "lock"} size={15} />
              <div className="min-w-0 flex-1">
                <div className="truncate text-sm">{got ? s.ending!.title || s.title : t("play.endings.undiscovered")}</div>
                <div className="text-[11px]" style={{ color: "var(--qr-muted)" }}>
                  {got ? t.dyn(`play.ending.${s.ending!.kind}`, undefined, m.label) : t("play.endings.keepExploring")}
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

// ─── Saves ──────────────────────────────────────────────────────────────────

export function SavesDrawer({ ctx, session, storageKey, onLoad }: { ctx: EngineContext; session: Session; storageKey: string; onLoad: (raw: string) => boolean }) {
  const [, bump] = useState(0);
  const t = useT();
  const slotKey = (n: number) => `${storageKey}:slot:${n}`;
  const auto = readLS(`${storageKey}:auto`);
  const here = ctx.graph.scenes[session.state.sceneId];
  const save = (n: number) => {
    const slot: SaveSlot = {
      at: new Date().toISOString(),
      sceneTitle: here?.title ?? "",
      chapterTitle: ctx.graph.chapters.find((c) => c.id === here?.chapterId)?.title ?? null,
      steps: session.state.steps.length,
      data: serializeSession(session),
    };
    writeLS(slotKey(n), JSON.stringify(slot));
    bump((x) => x + 1);
  };
  const when = (iso: string) => t.date(iso, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });
  return (
    <div>
      <p className="mb-4 text-xs" style={{ color: "var(--qr-muted)" }}>
        {t("play.saves.note")}
      </p>
      <ul className="space-y-2">
        {Array.from({ length: SLOT_COUNT }, (_, i) => i + 1).map((n) => {
          const slot = readJSON<SaveSlot | null>(slotKey(n), null);
          return (
            <li key={n} className="sf-slot">
              <div className="min-w-0 flex-1">
                <div className="text-sm">{t("play.saves.slot", { n })}</div>
                <div className="truncate text-[11px]" style={{ color: "var(--qr-muted)" }}>
                  {slot ? `${slot.chapterTitle ? `${slot.chapterTitle} · ` : ""}${slot.sceneTitle} · ${when(slot.at)}` : t("common.empty")}
                </div>
              </div>
              <button type="button" className="sf-btn sf-btn-sm" onClick={() => save(n)}>
                {t("common.save")}
              </button>
              <button type="button" className="sf-btn sf-btn-sm" disabled={!slot} onClick={() => slot && onLoad(slot.data)}>
                {t("play.saves.load")}
              </button>
              {slot && (
                <button type="button" aria-label={t("play.saves.deleteSlot", { n })} className="sf-btn sf-btn-sm" onClick={() => (writeLS(slotKey(n), null), bump((x) => x + 1))}>
                  <Icon name="trash-2" size={12} />
                </button>
              )}
            </li>
          );
        })}
      </ul>
      {auto && (
        <p className="mt-4 text-[11px]" style={{ color: "var(--qr-muted)" }}>
          {t("play.saves.autosave", { count: session.state.steps.length })}
        </p>
      )}
    </div>
  );
}

// ─── Book ("read my path") ──────────────────────────────────────────────────

function pathChunks(ctx: EngineContext, state: PlayState) {
  const replay = replayStates(ctx, state);
  return state.steps.map((st, i) => ({
    step: st,
    // The choice label in the current language (the step keeps the one it was taken in).
    label: st.choiceId && ctx.graph.choices[st.choiceId] ? choiceLabel(ctx, replay?.[i] ?? state, ctx.graph.choices[st.choiceId]) : (st.label ?? ""),
    doc: renderSceneDoc(ctx, replay?.[i] ?? state, st.sceneId),
    chapterId: ctx.graph.scenes[st.sceneId]?.chapterId ?? null,
    newChapter: i === 0 || (ctx.graph.scenes[state.steps[i - 1].sceneId]?.chapterId ?? null) !== (ctx.graph.scenes[st.sceneId]?.chapterId ?? null),
  }));
}

export function BookDrawer({ ctx, state, meta }: { ctx: EngineContext; state: PlayState; meta: PlayerMeta }) {
  const chunks = useMemo(() => pathChunks(ctx, state), [ctx, state]);
  const t = useT();
  const title = (id: string | null) => ctx.graph.chapters.find((c) => c.id === id)?.title ?? null;
  const endScene = state.ended ? ctx.graph.scenes[state.ended.sceneId] : null;
  const endTitle = state.ended ? endScene?.ending?.title || endScene?.title || state.ended.title : "";
  const print = () => {
    const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
    const body = chunks
      .map((c) => `${c.newChapter && title(c.chapterId) ? `<h2>${esc(title(c.chapterId)!)}</h2>` : '<p class="orn">⁂</p>'}${blockHtml(c.doc, { images: true, origin: location.origin })}${c.step.choiceId && !c.step.auto ? `<p class="choice">› ${esc(c.label)}${c.step.input ? ` — “${esc(c.step.input)}”` : ""}</p>` : ""}`)
      .join("\n");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(
      `<!doctype html><html><head><meta charset="utf-8"><title>${esc(t("play.book.printTitle", { title: meta.title }))}</title><style>body{font-family:Georgia,serif;max-width:36em;margin:3em auto;line-height:1.7;color:#222;padding:0 1em}h1{text-align:center}h2{margin-top:2.4em;text-align:center;font-weight:normal}p.choice{font-style:italic;color:#666;margin:1.2em 0}p.orn{text-align:center;color:#999}img{max-width:100%}</style></head><body><h1>${esc(meta.title)}</h1>${body}${state.ended ? `<p class="orn">— ${esc(endTitle)} —</p>` : ""}</body></html>`,
    );
    w.document.close();
    setTimeout(() => w.print(), 300);
  };
  return (
    <div>
      <div className="mb-4 flex items-center gap-2">
        <p className="flex-1 text-xs" style={{ color: "var(--qr-muted)" }}>
          {t("play.book.intro")}
        </p>
        <button type="button" className="sf-btn sf-btn-sm" onClick={print}>
          <Icon name="printer" size={12} /> {t("play.book.print")}
        </button>
      </div>
      <div className="qr-prose text-[0.95em]" style={{ fontFamily: "var(--qr-heading)" }}>
        {chunks.map((c, i) => (
          <div key={i}>
            {c.newChapter && title(c.chapterId) ? <h3 className="!mt-6 text-center">{title(c.chapterId)}</h3> : i > 0 ? <p className="!indent-0 text-center opacity-40">⁂</p> : null}
            <TiptapView doc={c.doc} animate={false} />
            {c.step.choiceId && !c.step.auto && (
              <p className="!indent-0 italic" style={{ color: "var(--qr-muted)" }}>
                › {c.label}
                {c.step.input ? ` — “${c.step.input}”` : ""}
              </p>
            )}
          </div>
        ))}
        {state.ended && <p className="!indent-0 mt-6 text-center italic">— {endTitle} —</p>}
      </div>
    </div>
  );
}

// ─── Debug (playtest only) ──────────────────────────────────────────────────

export function DebugDrawer({ ctx, state, setVar, onJump, onRestart }: { ctx: EngineContext; state: PlayState; setVar: (id: string, v: Value) => void; onJump: (sceneId: string) => void; onRestart: () => void }) {
  const vars = Object.values(ctx.graph.variables).sort((a, b) => (a.sort ?? 0) - (b.sort ?? 0));
  const scenes = Object.values(ctx.graph.scenes).sort((a, b) => a.x - b.x || a.y - b.y);
  const overrides = Object.entries(state.props);
  const t = useT();
  return (
    <div className="text-sm">
      <Section title={t("play.debug.jump")}>
        <div className="flex gap-2">
          <Select className="sf-field h-auto flex-1" value="" onChange={(e) => e.target.value && onJump(e.target.value)} aria-label={t("play.debug.startFrom")} portal={false} menuStyle={SF_MENU}>
            <option value="">{t("play.debug.startFrom")}</option>
            {ctx.graph.chapters.map((ch) => (
              <optgroup key={ch.id} label={ch.title}>
                {scenes
                  .filter((s) => s.chapterId === ch.id)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
              </optgroup>
            ))}
            {scenes.some((s) => !ctx.graph.chapters.some((c) => c.id === s.chapterId)) && (
              <optgroup label={t("play.debug.noChapter")}>
                {scenes
                  .filter((s) => !ctx.graph.chapters.some((c) => c.id === s.chapterId))
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.title}
                    </option>
                  ))}
              </optgroup>
            )}
          </Select>
          <button type="button" className="sf-btn sf-btn-sm" onClick={onRestart}>
            <Icon name="rotate-ccw" size={12} /> {t("play.restart")}
          </button>
        </div>
      </Section>
      <Section title={t("play.debug.variables")}>
        {!vars.length && <p className="text-xs opacity-60">{t("play.debug.noVars")}</p>}
        <ul className="space-y-1.5">
          {vars.map((v) => {
            const value = varValue(ctx, state, v.id);
            return (
              <li key={v.id} className="grid grid-cols-[1fr_120px] items-center gap-2">
                <span className="truncate">
                  {v.name}
                  {!v.visible && <span className="ml-1 text-[9px] text-amber-300 uppercase">{t("play.debug.hiddenTag")}</span>}
                </span>
                {v.kind === "boolean" ? (
                  <Checkbox
                    checked={!!value}
                    onChange={(on) => setVar(v.id, on)}
                    className="justify-self-end border-[color:var(--qr-muted)] text-[color:var(--qr-bg)] data-[state=checked]:border-[color:var(--qr-accent)] data-[state=checked]:bg-[color:var(--qr-accent)]"
                    aria-label={v.name}
                  />
                ) : v.kind === "enum" ? (
                  <Select className="sf-field h-auto" value={String(value ?? "")} onChange={(e) => setVar(v.id, e.target.value)} aria-label={v.name} portal={false} menuStyle={SF_MENU}>
                    {(v.options ?? []).map((o) => (
                      <option key={o}>{o}</option>
                    ))}
                  </Select>
                ) : (
                  <input
                    key={`${v.id}:${String(value)}`}
                    className="sf-field"
                    type={v.kind === "number" ? "number" : "text"}
                    defaultValue={value == null ? "" : String(value)}
                    onBlur={(e) => e.target.value !== String(value ?? "") && setVar(v.id, e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()}
                    aria-label={v.name}
                  />
                )}
              </li>
            );
          })}
        </ul>
      </Section>
      {(state.items.length > 0 || overrides.length > 0) && (
        <Section title={t("play.debug.worldChanges")}>
          <ul className="space-y-1 text-xs">
            {state.items.map((id) => (
              <li key={id}>🎒 {ctx.cards[id]?.title ?? t("play.debug.hiddenCard")}</li>
            ))}
            {overrides.map(([k, v]) => {
              const [cardId, propId] = k.split(":");
              return (
                <li key={k}>
                  {describeRef(ctx, { kind: "prop", cardId, propId })} → {fmtValue(v)}
                </li>
              );
            })}
          </ul>
        </Section>
      )}
      <Section title={t("play.debug.visited")}>
        <p className="text-xs opacity-75">{Object.keys(state.visited).map((id) => ctx.graph.scenes[id]?.title ?? "?").join(" · ") || "—"}</p>
      </Section>
    </div>
  );
}
