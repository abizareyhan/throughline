// Publish mode for interactive stories: go live at /play/:slug, reader options, cover & reading style.
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input } from "~/components/ui/Input";
import { Switch, Tooltip } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useLocalState } from "~/components/ui/useLocalState";
import { useEditorLang } from "~/features/card/translation";
import { hasTiptapContent } from "~/i18n/content";
import { useT } from "~/i18n/react";
import { BookCover, COVER_COLORS, COVER_STYLES, COVER_TEXTURES } from "~/features/manuscript/BookCover";
import { DEFAULT_READER_FONT, READER_PALETTE } from "~/features/manuscript/ChapterView";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { FONT_OPTIONS, googleFontsHref } from "~/lib/themes";
import { endingsOf, flowWordCount } from "./engine";
import { CardThumb } from "./builders";
import { Block } from "./Inspector";
import { translatedTexts } from "./model";
import { cardIdsOf } from "./refs";
import type { FlowSettings } from "./types";
import { useFlowUI } from "./ui";

type Tab = "publish" | "look";

export function FlowPublishPanel({ onClose, onReviewIssues }: { onClose: () => void; onReviewIssues: () => void }) {
  const [tab, setTab] = useLocalState<Tab>("story:publish-tab", "publish");
  const tr = useT();
  return (
    <aside className="panel flex w-[350px] shrink-0 flex-col overflow-hidden rounded-2xl max-lg:w-[320px]">
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-line/60 px-1.5">
        {(
          [
            { id: "publish", icon: "globe", labelKey: "story.pub.tab.publish" },
            { id: "look", icon: "paintbrush", labelKey: "story.pub.tab.look" },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={cn("flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs transition", tab === t.id ? "bg-white/10 text-fg" : "text-muted hover:bg-white/5 hover:text-fg")}
          >
            <Icon name={t.icon} size={14} /> {tr(t.labelKey)}
          </button>
        ))}
        <div className="flex-1" />
        <Tooltip content={tr("manuscript.publish.hidePanel")}>
          <button type="button" aria-label={tr("manuscript.publish.hidePanel")} onClick={onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg">
            <Icon name="panel-right-close" size={15} />
          </button>
        </Tooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">{tab === "publish" ? <PublishTab onReviewIssues={onReviewIssues} /> : <LookTab />}</div>
    </aside>
  );
}

function PublishTab({ onReviewIssues }: { onReviewIssues: () => void }) {
  const ui = useFlowUI();
  const t = useT();
  const L = useEditorLang();
  const s = ui.story;
  const g = ui.flow.graph;
  const ro = ui.flow.readOnly;
  const [busy, setBusy] = useState<string | null>(null);
  const live = s.published && !!s.flowPublishedAt && !!s.publishSlug;
  const url = s.publishSlug && typeof window !== "undefined" ? `${window.location.origin}/play/${s.publishSlug}` : null;
  const errors = ui.issues.filter((i) => i.level === "error").length;
  const warnings = ui.issues.filter((i) => i.level === "warning").length;
  const refs = useMemo(() => [...cardIdsOf(g)].filter((id) => ui.cards[id]), [g, ui.cards]);
  const shown = refs.filter((id) => !ui.cards[id].hidden);
  const hidden = refs.filter((id) => ui.cards[id].hidden);
  const counts = [
    { label: t("story.pub.count.scenes"), v: Object.keys(g.scenes).length },
    { label: t("story.pub.count.endings"), v: endingsOf(g).length },
    { label: t("story.pub.count.choices"), v: Object.values(g.choices).filter((c) => c.kind !== "auto").length },
    { label: t("story.pub.count.words"), v: flowWordCount(g) },
  ];
  // Other content languages: translated scene texts are sent along with the live graph when publishing.
  const others = L.enabled.filter((l) => l !== L.defaultLang);
  const collab = ui.flow.collab;
  const withText = useMemo(() => Object.keys(g.scenes).filter((id) => hasTiptapContent(g.texts[id])), [g]);
  const trTexts = useMemo(() => (collab && others.length ? translatedTexts(collab.ydoc, withText, others) : {}), [collab, withText, others.join(",")]); // eslint-disable-line react-hooks/exhaustive-deps
  const issueParts = [errors ? t("story.pub.problems", { count: errors }) : "", warnings ? t("story.pub.warnings", { count: warnings }) : ""].filter(Boolean);
  const issueText = issueParts.length === 2 ? t("story.pub.and", { a: issueParts[0], b: issueParts[1] }) : (issueParts[0] ?? "");

  const act = async (key: string, body: Record<string, unknown>, done: string) => {
    setBusy(key);
    try {
      await ui.mutate(body);
      toast.success(done);
    } finally {
      setBusy(null);
    }
  };
  const setting = (k: keyof FlowSettings, label: string, hint: string, fallback: boolean) => (
    <label className="flex items-start gap-2.5 text-xs">
      <Switch className="mt-0.5" checked={(g.settings[k] as boolean | undefined) ?? fallback} disabled={ro} onCheckedChange={(v) => ui.flow.setSettings({ [k]: v })} />
      <span>
        <span className="block text-fg">{label}</span>
        <span className="block text-[11px] text-muted">{hint}</span>
      </span>
    </label>
  );

  return (
    <>
      <Block title={t("manuscript.publish.publicLink")} icon="globe">
        <div className={cn("rounded-xl border p-3", live ? "border-emerald-400/30 bg-emerald-400/[0.06]" : "border-line")}>
          <div className="flex items-center gap-2 text-sm">
            <span className={cn("h-2 w-2 rounded-full", live ? "bg-emerald-400" : "bg-white/30")} />
            {live ? t("story.pub.live") : t("story.pub.notYet")}
          </div>
          {live && s.flowPublishedAt && <p className="mt-1 text-[11px] text-muted">{t("story.pub.lastPublished", { when: t.date(s.flowPublishedAt, { dateStyle: "medium", timeStyle: "short" }) })}</p>}
          {live && url && (
            <div className="mt-2 flex gap-1">
              <Input value={url} readOnly className="h-7 min-w-0 flex-1 text-[11px]" onFocus={(e) => e.currentTarget.select()} />
              <Tooltip content={t("manuscript.publish.copyLink")}>
                <Button size="icon-sm" variant="outline" onClick={() => navigator.clipboard?.writeText(url).then(() => toast.success(t("manuscript.publish.linkCopied")))} aria-label={t("manuscript.publish.copyLink")}>
                  <Icon name="copy" size={12} />
                </Button>
              </Tooltip>
              <Tooltip content={t("story.ws.openPublic")}>
                <Button size="icon-sm" variant="outline" onClick={() => window.open(`/play/${s.publishSlug}${L.translating ? `?lang=${L.lang}` : ""}`, "_blank")} aria-label={t("story.ws.openPublic")}>
                  <Icon name="external-link" size={12} />
                </Button>
              </Tooltip>
            </div>
          )}
        </div>
        <div className="grid grid-cols-4 gap-1.5 text-center">
          {counts.map((c) => (
            <div key={c.label} className="rounded-lg bg-white/[0.04] py-1.5">
              <div className="text-sm font-semibold tabular-nums">{c.v}</div>
              <div className="text-[10px] text-muted">{c.label}</div>
            </div>
          ))}
        </div>
        {(errors > 0 || warnings > 0) && (
          <button type="button" onClick={onReviewIssues} className={cn("flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs", errors ? "bg-rose-500/10 text-rose-200" : "bg-amber-400/10 text-amber-200")}>
            <Icon name={errors ? "circle-x" : "triangle-alert"} size={14} />
            <span className="flex-1">{t("story.pub.deadEnds", { issues: issueText })}</span>
            {t("story.pub.review")}
          </button>
        )}
        {!ro && (
          <div className="flex flex-wrap gap-2">
            <Button
              variant="primary"
              size="sm"
              disabled={!!busy || !Object.keys(g.scenes).length}
              onClick={() =>
                act(
                  "pub",
                  // The live graph + translated scene texts (`scene:<id>@<lang>`), so unsaved keystrokes are published too.
                  { intent: "publishFlow", graph: { ...g, ...(collab && others.length ? { textsI18n: translatedTexts(collab.ydoc, Object.keys(g.scenes), others) } : {}) } },
                  live ? t("manuscript.publish.updated") : t("story.pub.isLive"),
                )
              }
            >
              <Icon name={busy === "pub" ? "loader-circle" : "rocket"} size={13} className={busy === "pub" ? "animate-spin" : undefined} /> {live ? t("story.pub.update") : t("story.pub.publish")}
            </Button>
            {live && (
              <Button variant="ghost" size="sm" disabled={!!busy} onClick={() => act("unpub", { intent: "unpublishFlow" }, t("manuscript.publish.offline"))}>
                {t("manuscript.publish.unpublish")}
              </Button>
            )}
          </div>
        )}
        <p className="text-[11px] leading-snug text-muted">{t("story.pub.snapshot")}</p>
      </Block>

      {others.length > 0 && (
        <Block title={t("story.pub.languages")} icon="languages">
          <ul className="space-y-1 text-xs" data-testid="flow-translations">
            <li className="text-muted">{t("story.pub.langDefault", { language: L.name(L.defaultLang) })}</li>
            {others.map((l) => {
              const done = Object.keys(trTexts[l] ?? {}).length;
              return (
                <li key={l} className={cn(withText.length > 0 && done >= withText.length ? "text-emerald-300" : "text-fg/80")}>
                  {t("story.pub.langItem", { language: L.name(l), done, count: withText.length })}
                </li>
              );
            })}
          </ul>
          <p className="text-[11px] leading-snug text-muted">{t("story.pub.langNote")}</p>
        </Block>
      )}

      <Block title={t("story.pub.forReaders")} icon="sliders-horizontal">
        {setting("allowRewind", t("story.pub.set.rewind"), t("story.pub.set.rewindHint"), true)}
        {setting("showOdds", t("story.pub.set.odds"), t("story.pub.set.oddsHint"), true)}
        {setting("autoReveal", t("story.pub.set.reveal"), t("story.pub.set.revealHint"), true)}
        {setting("choiceStats", t("story.pub.set.stats"), t("story.pub.set.statsHint"), false)}
      </Block>

      <Block title={t("story.pub.codex", { count: shown.length })} icon="book-open">
        {shown.length ? (
          <div className="flex flex-wrap gap-1">
            {shown.map((id) => (
              <span key={id} className="flex h-6 items-center gap-1 rounded-md border border-line bg-white/[0.04] pr-1.5 pl-1 text-[11px]">
                <CardThumb card={ui.cards[id]} size={14} /> {ui.cards[id].title}
              </span>
            ))}
          </div>
        ) : (
          <p className="text-xs text-muted">{t("story.pub.codexEmpty")}</p>
        )}
        {hidden.length > 0 && (
          <p className="rounded-lg bg-amber-400/10 p-2 text-[11px] text-amber-200">
            <Icon name="eye-off" size={11} className="mr-1 inline" />
            {t("story.pub.codexHidden", { list: hidden.map((id) => ui.cards[id].title).join(", ") })}
          </p>
        )}
      </Block>
    </>
  );
}

function BlurInput({ value, onSave, placeholder, disabled }: { value: string | null; onSave: (v: string) => void; placeholder?: string; disabled?: boolean }) {
  const [v, setV] = useState(value ?? "");
  useEffect(() => setV(value ?? ""), [value]);
  return (
    <Input
      value={v}
      disabled={disabled}
      placeholder={placeholder}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => v !== (value ?? "") && onSave(v)}
      onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
      className="h-8 text-sm"
    />
  );
}

function LookTab() {
  const ui = useFlowUI();
  const t = useT();
  const L = useEditorLang();
  const s = ui.story;
  const ro = ui.flow.readOnly;
  const setCover = (patch: Record<string, unknown>) => ui.mutate({ intent: "updateStory", cover: patch });
  const setStyling = (patch: Record<string, unknown>) => ui.mutate({ intent: "updateStory", styling: patch });
  const mode = s.styling.mode ?? "dark";
  const font = s.styling.font ?? DEFAULT_READER_FONT;
  const bg = s.styling.background ?? READER_PALETTE.find((p) => p.mode === mode)!.bg;
  // Title / subtitle per content language (`stories.i18n`); empty = the original.
  const trStory = L.translating ? s.i18n?.[L.lang] : undefined;
  return (
    <>
      <Block title={t("manuscript.publish.book")} icon="book">
        <div className="flex gap-3">
          <div className="w-24 shrink-0">
            <BookCover cover={s.cover} title={trStory?.title || s.title} subtitle={trStory?.subtitle || s.subtitle} author={s.author} compact />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5" lang={L.lang}>
            {L.translating ? (
              <>
                <BlurInput value={trStory?.title ?? ""} disabled={ro} placeholder={s.title} onSave={(v) => ui.mutate({ intent: "updateStory", i18n: { [L.lang]: { title: v } } })} />
                <BlurInput value={trStory?.subtitle ?? ""} disabled={ro} placeholder={s.subtitle || t("manuscript.publish.subtitlePh")} onSave={(v) => ui.mutate({ intent: "updateStory", i18n: { [L.lang]: { subtitle: v } } })} />
              </>
            ) : (
              <>
                <BlurInput value={s.title} disabled={ro} placeholder={t("manuscript.publish.titlePh")} onSave={(v) => v.trim() && ui.mutate({ intent: "updateStory", title: v })} />
                <BlurInput value={s.subtitle} disabled={ro} placeholder={t("manuscript.publish.subtitlePh")} onSave={(v) => ui.mutate({ intent: "updateStory", subtitle: v })} />
              </>
            )}
            <BlurInput value={s.author} disabled={ro} placeholder={t("manuscript.publish.authorPh")} onSave={(v) => ui.mutate({ intent: "updateStory", author: v })} />
          </div>
        </div>
        {L.translating && <p className="text-[11px] text-muted">{t("manuscript.publish.langHint", { language: L.name(L.lang) })}</p>}
        <div className="flex gap-1 rounded-lg bg-white/5 p-0.5">
          {COVER_STYLES.map((c) => (
            <button key={c.id} type="button" disabled={ro} onClick={() => setCover({ style: c.id })} className={cn("flex h-7 flex-1 items-center justify-center gap-1 rounded-md text-[11px]", s.cover.style === c.id ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}>
              <Icon name={c.icon} size={12} /> {t.dyn(`manuscript.cover.style.${c.id}`, undefined, c.label)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {COVER_COLORS.map((c) => (
            <button key={c} type="button" disabled={ro} aria-label={t("manuscript.publish.coverColour", { c })} onClick={() => setCover({ color: c })} className={cn("h-6 w-6 rounded-full border border-white/15", s.cover.color === c && "ring-2 ring-accent ring-offset-1 ring-offset-black/40")} style={{ background: c }} />
          ))}
        </div>
        <div className="flex flex-wrap gap-1">
          {COVER_TEXTURES.map((x) => (
            <button key={x.id} type="button" disabled={ro} onClick={() => setCover({ texture: x.id })} className={cn("h-7 rounded-md px-2 text-[11px]", (s.cover.texture ?? "none") === x.id ? "bg-white/12 text-fg" : "text-muted hover:bg-white/5")}>
              {t.dyn(`manuscript.cover.texture.${x.id}`, undefined, x.label)}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <MediaPicker
            accept="image"
            align="start"
            onSelect={(m) => setCover({ imageUrl: m.url })}
            trigger={
              <Button size="sm" variant="outline" disabled={ro}>
                <Icon name="image" size={13} /> {s.cover.imageUrl ? t("manuscript.publish.changeArt") : t("manuscript.publish.coverArt")}
              </Button>
            }
          />
          {s.cover.imageUrl && (
            <Button size="sm" variant="ghost" disabled={ro} onClick={() => setCover({ imageUrl: null })}>
              {t("manuscript.publish.remove")}
            </Button>
          )}
        </div>
      </Block>
      <Block title={t("story.pub.readingStyle")} icon="type">
        <link rel="stylesheet" href={googleFontsHref([font])} />
        <div className="flex gap-1 rounded-lg bg-white/5 p-0.5">
          {(["dark", "light"] as const).map((m) => (
            <button key={m} type="button" disabled={ro} onClick={() => setStyling({ mode: m, background: null })} className={cn("flex h-7 flex-1 items-center justify-center gap-1 rounded-md text-[11px]", mode === m ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}>
              <Icon name={m === "dark" ? "moon" : "sun"} size={12} /> {m === "dark" ? t("manuscript.publish.mode.dark") : t("manuscript.publish.mode.light")}
            </button>
          ))}
        </div>
        <Select className="h-8 w-full rounded-lg border border-line bg-black/20 px-2 text-sm text-fg outline-none" value={s.styling.font ?? ""} disabled={ro} onChange={(e) => setStyling({ font: e.target.value || null })} aria-label={t("story.pub.font")}>
          <option value="">{t("story.pub.fontDefault", { font: DEFAULT_READER_FONT })}</option>
          {FONT_OPTIONS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </Select>
        <div className="flex flex-wrap gap-1.5">
          {READER_PALETTE.map((p) => (
            <Tooltip key={p.id} content={t.dyn(`manuscript.palette.${p.id}`, undefined, p.label)}>
              <button type="button" disabled={ro} aria-label={t.dyn(`manuscript.palette.${p.id}`, undefined, p.label)} onClick={() => setStyling({ background: p.bg, mode: p.mode })} className={cn("h-7 w-7 rounded-full border border-white/15", bg === p.bg && "ring-2 ring-accent ring-offset-1 ring-offset-black/40")} style={{ background: p.bg }} />
            </Tooltip>
          ))}
        </div>
        <div className={cn("qr-root rounded-xl border border-line p-3", mode === "light" && "qr-light")} style={{ ["--qr-bg" as string]: bg, fontFamily: `"${font}", Georgia, serif` }}>
          <p className="text-[15px] leading-relaxed">{t("story.pub.sample")}</p>
          <div className="sf-ui mt-2 rounded-lg border border-[var(--qr-rule)] px-2 py-1 text-xs">{t("story.pub.sampleChoice")}</div>
        </div>
      </Block>
    </>
  );
}
