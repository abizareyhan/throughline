// Publish-mode side panel: Styling (cover + per-chapter) · Export (EPUB/PDF/DOCX) · Publish (per chapter, public link).
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Icon } from "~/components/ui/Icon";
import { Input, Select } from "~/components/ui/Input";
import { Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { useEditorLang } from "~/features/card/translation";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import { langBadge } from "~/i18n/languages";
import { useT } from "~/i18n/react";
import { FONT_OPTIONS } from "~/lib/themes";
import { useWorkspace } from "~/workspace/context";
import { BookCover, COVER_COLORS, COVER_STYLES, COVER_TEXTURES, isLight } from "./BookCover";
import { DEFAULT_READER_FONT, READER_PALETTE, resolveChapterTheme } from "./ChapterView";
import type { LiveDoc } from "./DraftPane";
import { imageBackground, useDebounced, type Mutate } from "./hooks";
import { AudioButton } from "./render";
import { fmt, pagesFor, readingTime } from "./stats";
import type { ChapterInfo, ExportPayload, StoryDetail } from "./types";

export type PublishTab = "styling" | "export" | "publish";

const TABS = [
  { id: "styling", icon: "paintbrush", labelKey: "manuscript.publish.tab.styling" },
  { id: "export", icon: "download", labelKey: "manuscript.publish.tab.export" },
  { id: "publish", icon: "globe", labelKey: "manuscript.publish.tab.publish" },
] as const satisfies ReadonlyArray<{ id: PublishTab; icon: string; labelKey: string }>;

export function PublishPanel(props: {
  story: StoryDetail;
  chapter: ChapterInfo | null;
  mutate: Mutate;
  tab: PublishTab;
  setTab: (t: PublishTab) => void;
  liveWords: Record<string, number>;
  getLive: () => LiveDoc | null;
  onSelectChapter: (id: string) => void;
  onClose: () => void;
}) {
  const tr = useT();
  return (
    <aside className="panel flex w-[340px] shrink-0 flex-col overflow-hidden rounded-2xl">
      <div className="flex h-11 shrink-0 items-center gap-0.5 border-b border-line/60 px-1.5">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => props.setTab(t.id)}
            className={cn("flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-xs transition", props.tab === t.id ? "bg-white/10 text-fg" : "text-muted hover:bg-white/5 hover:text-fg")}
          >
            <Icon name={t.icon} size={14} /> {tr(t.labelKey)}
          </button>
        ))}
        <div className="flex-1" />
        <Tooltip content={tr("manuscript.publish.hidePanel")}>
          <button type="button" aria-label={tr("manuscript.publish.hidePanel")} onClick={props.onClose} className="grid h-8 w-8 place-items-center rounded-lg text-muted hover:bg-white/5 hover:text-fg">
            <Icon name="panel-right-close" size={15} />
          </button>
        </Tooltip>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto scrollbar-thin">
        {props.tab === "styling" && <StylingTab {...props} />}
        {props.tab === "export" && <ExportTab story={props.story} />}
        {props.tab === "publish" && <PublishTabView {...props} />}
      </div>
    </aside>
  );
}

// ─── Shared bits ────────────────────────────────────────────────────────────

function Section({ title, children, aside }: { title: string; children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <section className="border-b border-line/60 p-3 last:border-0">
      <div className="mb-2.5 flex items-center gap-2">
        <h3 className="flex-1 truncate text-[11px] font-medium tracking-wide text-muted uppercase">{title}</h3>
        {aside}
      </div>
      <div className="space-y-3">{children}</div>
    </section>
  );
}

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="mb-1 text-xs text-muted">{label}</div>
      {children}
    </div>
  );
}

function Seg<T extends string>({ value, options, onChange, disabled }: { value: T; options: Array<{ id: T; label: string; icon?: string }>; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="flex gap-1 rounded-lg bg-white/5 p-0.5">
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          disabled={disabled}
          onClick={() => onChange(o.id)}
          className={cn("flex h-7 flex-1 items-center justify-center gap-1 rounded-md text-[11px] transition disabled:opacity-40", value === o.id ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}
        >
          {o.icon && <Icon name={o.icon} size={12} />}
          {o.label}
        </button>
      ))}
    </div>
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

function ColorWell({ value, onChange, label }: { value: string; onChange: (v: string) => void; label: string }) {
  return (
    <ColorPicker
      value={value}
      onChange={onChange}
      trigger={
        <button
          type="button"
          aria-label={label}
          className="relative h-6 w-6 shrink-0 cursor-pointer overflow-hidden rounded-full border border-white/20"
          style={{ background: "conic-gradient(#f87171, #facc15, #4ade80, #22d3ee, #818cf8, #e879f9, #f87171)" }}
        />
      }
    />
  );
}

// ─── Styling ────────────────────────────────────────────────────────────────

function StylingTab({ story, chapter, mutate, onSelectChapter }: { story: StoryDetail; chapter: ChapterInfo | null; mutate: Mutate; onSelectChapter: (id: string) => void }) {
  const ws = useWorkspace();
  const ro = !ws.canEdit;
  const setCover = (patch: Record<string, unknown>) => mutate({ intent: "updateStory", cover: patch });
  const setStyle = (patch: Record<string, unknown>) => chapter && mutate({ intent: "updateChapter", chapterId: chapter.id, style: patch });
  const coverColor = useDebounced((c: string) => setCover({ color: c }), 350);
  const solidBg = useDebounced((c: string) => setStyle({ background: c, matchImage: false, mode: isLight(c) ? "light" : "dark" }), 350);
  const t = resolveChapterTheme(chapter?.style, story.styling);
  const bgKind: "palette" | "solid" | "image" = chapter?.style.matchImage
    ? "image"
    : !chapter?.style.background || READER_PALETTE.some((p) => p.bg === chapter.style.background)
      ? "palette"
      : "solid";
  const [bgTab, setBgTab] = useState(bgKind);
  useEffect(() => setBgTab(bgKind), [bgKind, chapter?.id]);
  const tr = useT();
  // Content language: title / subtitle per language (`stories.i18n`), chapter names shown in it.
  const L = useEditorLang();
  const trStory = L.translating ? story.i18n?.[L.lang] : undefined;
  const chapterTitle = (c: ChapterInfo) => (L.translating && c.i18n?.[L.lang]?.title) || c.title;

  const matchImage = async () => {
    if (!chapter?.imageUrl) return toast.message(tr("manuscript.publish.addImageFirst"));
    const bg = await imageBackground(chapter.imageUrl, t.mode);
    if (bg) setStyle({ background: bg, matchImage: true });
    else toast.error(tr("manuscript.publish.imageColoursFailed"));
  };

  return (
    <>
      <Section title={tr("manuscript.publish.book")}>
        <div className="flex gap-3">
          <div className="w-24 shrink-0">
            <BookCover cover={story.cover} title={trStory?.title || story.title} subtitle={trStory?.subtitle || story.subtitle} author={story.author} compact />
          </div>
          <div className="min-w-0 flex-1 space-y-1.5" lang={L.lang}>
            {L.translating ? (
              <>
                <BlurInput value={trStory?.title ?? ""} disabled={ro} placeholder={story.title} onSave={(v) => mutate({ intent: "updateStory", i18n: { [L.lang]: { title: v } } })} />
                <BlurInput
                  value={trStory?.subtitle ?? ""}
                  disabled={ro}
                  placeholder={story.subtitle || tr("manuscript.publish.subtitlePh")}
                  onSave={(v) => mutate({ intent: "updateStory", i18n: { [L.lang]: { subtitle: v } } })}
                />
              </>
            ) : (
              <>
                <BlurInput value={story.title} disabled={ro} placeholder={tr("manuscript.publish.titlePh")} onSave={(v) => v.trim() && mutate({ intent: "updateStory", title: v })} />
                <BlurInput value={story.subtitle} disabled={ro} placeholder={tr("manuscript.publish.subtitlePh")} onSave={(v) => mutate({ intent: "updateStory", subtitle: v })} />
              </>
            )}
            <BlurInput value={story.author} disabled={ro} placeholder={tr("manuscript.publish.authorPh")} onSave={(v) => mutate({ intent: "updateStory", author: v })} />
          </div>
        </div>
        {L.translating && <p className="text-[11px] text-muted">{tr("manuscript.publish.langHint", { language: L.name(L.lang) })}</p>}
        <Row label={tr("manuscript.publish.coverType")}>
          <Seg value={story.cover.style} disabled={ro} options={COVER_STYLES.map((c) => ({ ...c, label: tr.dyn(`manuscript.cover.style.${c.id}`, undefined, c.label) }))} onChange={(style) => setCover({ style })} />
        </Row>
        <Row label={tr("manuscript.publish.coverArt")}>
          <div className="flex items-center gap-2">
            <MediaPicker
              accept="image"
              align="start"
              onSelect={(m) => setCover({ imageUrl: m.url })}
              trigger={
                <Button size="sm" variant="outline" disabled={ro}>
                  <Icon name="image" size={13} /> {story.cover.imageUrl ? tr("manuscript.publish.changeArt") : tr("manuscript.publish.chooseArt")}
                </Button>
              }
            />
            {story.cover.imageUrl && (
              <Button size="sm" variant="ghost" disabled={ro} onClick={() => setCover({ imageUrl: null })}>
                {tr("manuscript.publish.remove")}
              </Button>
            )}
          </div>
        </Row>
        <Row label={tr("manuscript.publish.colour")}>
          <div className="flex flex-wrap items-center gap-1.5">
            {COVER_COLORS.map((c) => (
              <button
                key={c}
                type="button"
                disabled={ro}
                aria-label={tr("manuscript.publish.coverColour", { c })}
                onClick={() => setCover({ color: c })}
                className={cn("h-6 w-6 rounded-full border border-white/15", story.cover.color === c && "ring-2 ring-accent ring-offset-1 ring-offset-black/40")}
                style={{ background: c }}
              />
            ))}
            <ColorWell value={story.cover.color ?? "#3b2a4d"} label={tr("manuscript.publish.customCoverColour")} onChange={coverColor} />
          </div>
        </Row>
        <Row label={tr("manuscript.publish.texture")}>
          <div className="flex flex-wrap gap-1">
            {COVER_TEXTURES.map((x) => (
              <button
                key={x.id}
                type="button"
                disabled={ro}
                onClick={() => setCover({ texture: x.id })}
                className={cn("h-7 rounded-md px-2 text-[11px]", (story.cover.texture ?? "none") === x.id ? "bg-white/12 text-fg" : "text-muted hover:bg-white/5")}
              >
                {tr.dyn(`manuscript.cover.texture.${x.id}`, undefined, x.label)}
              </button>
            ))}
          </div>
        </Row>
        <Row label={tr("manuscript.publish.titleColour")}>
          <div className="flex items-center gap-1.5">
            {(
              [
                { id: null, key: "auto" },
                { id: "#f4efe6", key: "light" },
                { id: "#2a2119", key: "dark" },
                { id: "#d8b67a", key: "gilt" },
              ] as const
            ).map((c) => (
              <button
                key={c.key}
                type="button"
                disabled={ro}
                onClick={() => setCover({ textColor: c.id })}
                className={cn("h-7 rounded-md px-2 text-[11px]", (story.cover.textColor ?? null) === c.id ? "bg-white/12 text-fg" : "text-muted hover:bg-white/5")}
              >
                {c.id && <span className="mr-1 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: c.id }} />}
                {tr(`manuscript.publish.tc.${c.key}`)}
              </button>
            ))}
          </div>
        </Row>
      </Section>

      {chapter && (
        <Section
          title={tr("manuscript.publish.chapterStyling")}
          aside={
            <Select value={chapter.id} onChange={(e) => onSelectChapter(e.target.value)} className="h-7 w-40 text-xs">
              {story.chapters.map((c, i) => (
                <option key={c.id} value={c.id}>
                  {i + 1}. {chapterTitle(c)}
                </option>
              ))}
            </Select>
          }
        >
          <Row label={tr("manuscript.publish.font")}>
            <Select value={chapter.style.font ?? ""} disabled={ro} onChange={(e) => setStyle({ font: e.target.value || null })} className="h-8 text-sm">
              <option value="">{tr("manuscript.publish.bookDefault", { font: story.styling.font ?? DEFAULT_READER_FONT })}</option>
              {FONT_OPTIONS.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </Select>
          </Row>
          <Row label={tr("manuscript.publish.appearance")}>
            <Seg
              value={t.mode}
              disabled={ro}
              options={[
                { id: "dark", label: tr("manuscript.publish.mode.dark"), icon: "moon" },
                { id: "light", label: tr("manuscript.publish.mode.light"), icon: "sun" },
              ]}
              onChange={(mode) => setStyle({ mode, ...(bgKind !== "image" ? { background: null } : {}) })}
            />
          </Row>
          <Row label={tr("manuscript.publish.background")}>
            <Seg
              value={bgTab}
              disabled={ro}
              options={[
                { id: "palette", label: tr("manuscript.publish.bg.palette") },
                { id: "solid", label: tr("manuscript.publish.bg.solid") },
                { id: "image", label: tr("manuscript.publish.bg.image") },
              ]}
              onChange={(k) => {
                setBgTab(k);
                if (k === "image") matchImage();
              }}
            />
            <div className="mt-2">
              {bgTab === "palette" && (
                <div className="grid grid-cols-4 gap-1.5">
                  {READER_PALETTE.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      disabled={ro}
                      onClick={() => setStyle({ background: p.bg, mode: p.mode, matchImage: false })}
                      className={cn("flex h-10 items-end rounded-lg border border-white/10 p-1 text-[10px]", chapter.style.background === p.bg && "ring-2 ring-accent")}
                      style={{ background: p.bg, color: p.mode === "light" ? "#2a231b" : "#ece5d8" }}
                    >
                      {tr.dyn(`manuscript.palette.${p.id}`, undefined, p.label)}
                    </button>
                  ))}
                </div>
              )}
              {bgTab === "solid" && (
                <div className="flex items-center gap-2 text-xs text-muted">
                  <ColorWell key={chapter.id} value={chapter.style.background ?? "#14110f"} label={tr("manuscript.publish.backgroundColour")} onChange={solidBg} />
                  <span className="font-mono">{chapter.style.background ?? "—"}</span>
                  <span>{tr("manuscript.publish.textAdapts")}</span>
                </div>
              )}
              {bgTab === "image" && (
                <div className="flex items-center gap-2 text-xs text-muted">
                  {chapter.style.matchImage && chapter.style.background && <span className="h-6 w-6 rounded-full border border-white/20" style={{ background: chapter.style.background }} />}
                  <span className="flex-1">{chapter.imageUrl ? tr("manuscript.publish.tinted") : tr("manuscript.publish.addImageBelow")}</span>
                  {chapter.imageUrl && (
                    <Button size="xs" variant="outline" disabled={ro} onClick={matchImage}>
                      {tr("manuscript.publish.refresh")}
                    </Button>
                  )}
                </div>
              )}
            </div>
          </Row>
          <Row label={tr("manuscript.publish.chapterImage")}>
            <div className="flex items-center gap-2">
              {chapter.imageUrl && <img src={chapter.imageUrl} alt="" className="h-9 w-14 rounded-md object-cover" />}
              <MediaPicker
                accept="image"
                align="start"
                onSelect={(m) => mutate({ intent: "updateChapter", chapterId: chapter.id, imageUrl: m.url })}
                trigger={
                  <Button size="sm" variant="outline" disabled={ro}>
                    <Icon name="image" size={13} /> {chapter.imageUrl ? tr("manuscript.publish.change") : tr("manuscript.publish.choose")}
                  </Button>
                }
              />
              {chapter.imageUrl && (
                <Button size="sm" variant="ghost" disabled={ro} onClick={() => mutate({ intent: "updateChapter", chapterId: chapter.id, imageUrl: null })}>
                  {tr("manuscript.publish.remove")}
                </Button>
              )}
            </div>
          </Row>
          <Row label={tr("manuscript.publish.imagePosition")}>
            <Seg
              value={t.imagePosition}
              disabled={ro || !chapter.imageUrl}
              options={[
                { id: "top", label: tr("manuscript.publish.pos.top") },
                { id: "side", label: tr("manuscript.publish.pos.side") },
                { id: "none", label: tr("manuscript.publish.pos.none") },
              ]}
              onChange={(imagePosition) => setStyle({ imagePosition })}
            />
          </Row>
          <Row label={tr("manuscript.publish.titlePosition")}>
            <Seg
              value={t.titlePosition}
              disabled={ro}
              options={[
                { id: "center", label: tr("manuscript.publish.align.center"), icon: "align-center" },
                { id: "left", label: tr("manuscript.publish.align.left"), icon: "align-left" },
              ]}
              onChange={(titlePosition) => setStyle({ titlePosition })}
            />
          </Row>
          <Row label={tr("manuscript.publish.readingMode")}>
            <Seg
              value={t.readingMode}
              disabled={ro}
              options={[
                { id: "scroll", label: tr("manuscript.publish.rm.scroll"), icon: "scroll-text" },
                { id: "paged", label: tr("manuscript.publish.rm.paged"), icon: "book-open" },
              ]}
              onChange={(readingMode) => setStyle({ readingMode })}
            />
          </Row>
          <Row label={tr("manuscript.reader.chapterAudio")}>
            <div className="flex items-center gap-2">
              {chapter.audioUrl && <AudioButton src={chapter.audioUrl} label={tr("manuscript.reader.chapterAudio")} className="grid h-7 w-7 place-items-center rounded-full bg-white/10 text-accent" />}
              <MediaPicker
                accept="audio"
                align="start"
                onSelect={(m) => mutate({ intent: "updateChapter", chapterId: chapter.id, audioUrl: m.url })}
                trigger={
                  <Button size="sm" variant="outline" disabled={ro}>
                    <Icon name="music" size={13} /> {chapter.audioUrl ? tr("manuscript.publish.change") : tr("manuscript.publish.choose")}
                  </Button>
                }
              />
              {chapter.audioUrl && (
                <Button size="sm" variant="ghost" disabled={ro} onClick={() => mutate({ intent: "updateChapter", chapterId: chapter.id, audioUrl: null })}>
                  {tr("manuscript.publish.remove")}
                </Button>
              )}
            </div>
          </Row>
          {!ro && story.chapters.length > 1 && (
            <Button
              size="sm"
              variant="panel"
              className="w-full justify-center"
              onClick={async () => {
                const { font, mode, background, matchImage: mi, titlePosition, imagePosition, readingMode } = chapter.style;
                await mutate({ intent: "styleAllChapters", style: { font: font ?? null, mode, background: background ?? null, matchImage: mi ?? false, titlePosition, imagePosition, readingMode } });
                toast.success(tr("manuscript.publish.styledAll"));
              }}
            >
              <Icon name="copy-check" size={13} /> {tr("manuscript.publish.applyAll")}
            </Button>
          )}
        </Section>
      )}
    </>
  );
}

// ─── Export ─────────────────────────────────────────────────────────────────

function ExportTab({ story }: { story: StoryDetail }) {
  const ws = useWorkspace();
  const t = useT();
  const L = useEditorLang();
  const [scope, setScope] = useState<"all" | "published">("all");
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (format: "epub" | "pdf" | "docx") => {
    const mod = await import("./export");
    const win = format === "pdf" ? mod.openPrintWindow() : null;
    setBusy(format);
    try {
      const { export: p } = await ws.api<{ export: ExportPayload }>(`manuscript?export=${story.id}`);
      const chapters = scope === "published" ? p.chapters.filter((c) => c.published) : p.chapters;
      if (!chapters.length) {
        win?.close();
        toast.error(scope === "published" ? t("manuscript.publish.export.noPublished") : t("manuscript.publish.export.noChapters"));
        return;
      }
      if (format === "epub") await mod.exportEpub(p, chapters);
      else if (format === "pdf") mod.exportPdf(p, chapters, { font: story.styling.font ?? DEFAULT_READER_FONT, win });
      else await mod.exportDocx(p, chapters);
    } catch (e) {
      win?.close();
      toast.error((e as Error).message);
    } finally {
      setBusy(null);
    }
  };
  const formats = [
    { id: "epub" as const, icon: "book-open", title: "EPUB", text: t("manuscript.publish.export.epub") },
    { id: "pdf" as const, icon: "printer", title: "PDF", text: t("manuscript.publish.export.pdf") },
    { id: "docx" as const, icon: "file-text", title: t("manuscript.publish.export.docxTitle"), text: t("manuscript.publish.export.docx") },
  ];
  return (
    <Section title={t("manuscript.publish.export.title")}>
      <Seg
        value={scope}
        options={[
          { id: "all", label: t("manuscript.publish.export.all") },
          { id: "published", label: t("manuscript.publish.export.published") },
        ]}
        onChange={setScope}
      />
      <div className="space-y-2">
        {formats.map((f) => (
          <button
            key={f.id}
            type="button"
            disabled={!!busy}
            onClick={() => run(f.id)}
            className="flex w-full items-center gap-3 rounded-xl border border-line bg-white/[0.03] p-3 text-left transition hover:border-accent/40 hover:bg-white/[0.06] disabled:opacity-50"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-white/5 text-accent">
              <Icon name={busy === f.id ? "loader-circle" : f.icon} size={17} className={busy === f.id ? "animate-spin" : undefined} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-medium">{f.title}</span>
              <span className="block text-xs text-muted">{f.text}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-[11px] text-muted">{t("manuscript.publish.export.note")}</p>
      {L.multi && <p className="text-[11px] text-muted">{t("manuscript.publish.export.lang", { language: L.name(L.defaultLang) })}</p>}
    </Section>
  );
}

// ─── Publish ────────────────────────────────────────────────────────────────

function PublishTabView({ story, mutate, liveWords, getLive, onSelectChapter }: { story: StoryDetail; mutate: Mutate; liveWords: Record<string, number>; getLive: () => LiveDoc | null; onSelectChapter: (id: string) => void }) {
  const ws = useWorkspace();
  const t = useT();
  const L = useEditorLang();
  const [busy, setBusy] = useState<string | null>(null);
  const origin = typeof window !== "undefined" ? window.location.origin : "";
  const url = story.publishSlug ? `${origin}/read/${story.publishSlug}` : null;
  const words = (c: ChapterInfo) => liveWords[c.id] ?? c.words;
  const published = story.chapters.filter((c) => c.published);
  const pubWords = published.reduce((n, c) => n + c.publishedWords, 0);
  const total = story.chapters.reduce((n, c) => n + words(c), 0);
  const titleOf = (c: ChapterInfo) => (L.translating && c.i18n?.[L.lang]?.title) || c.title;
  // Other content languages: each chapter publishes its `body@<lang>` translations with it.
  const others = L.enabled.filter((l) => l !== L.defaultLang);
  const written = story.chapters.filter((c) => words(c) > 0);

  const overrideFor = (chapterId: string) => {
    const l = getLive();
    return l && l.chapterId === chapterId ? { draftId: l.draftId, content: l.doc, lang: l.lang ?? null } : undefined;
  };
  const act = async (key: string, body: Record<string, unknown>, done?: string) => {
    setBusy(key);
    try {
      await mutate(body);
      if (done) toast.success(done);
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <Section title={t("manuscript.publish.publicLink")}>
        {story.published && url ? (
          <>
            <div className="flex items-center gap-1.5 rounded-lg border border-emerald-400/30 bg-emerald-400/5 p-1.5 pl-2.5">
              <Icon name="globe" size={13} className="shrink-0 text-emerald-300" />
              <span className="min-w-0 flex-1 truncate font-mono text-[11px]">{url.replace(/^https?:\/\//, "")}</span>
              <Tooltip content={t("manuscript.publish.copyLink")}>
                <button
                  type="button"
                  aria-label={t("manuscript.publish.copyLink")}
                  onClick={() => {
                    navigator.clipboard.writeText(url);
                    toast.success(t("manuscript.publish.linkCopied"));
                  }}
                  className="grid h-7 w-7 place-items-center rounded-md hover:bg-white/10"
                >
                  <Icon name="copy" size={13} />
                </button>
              </Tooltip>
              <Tooltip content={t("manuscript.publish.openReader")}>
                <a href={url} target="_blank" rel="noreferrer" aria-label={t("manuscript.publish.openReader")} className="grid h-7 w-7 place-items-center rounded-md hover:bg-white/10">
                  <Icon name="square-arrow-out-up-right" size={13} />
                </a>
              </Tooltip>
            </div>
            <p className="text-[11px] text-muted">{t("manuscript.publish.anyone")}</p>
          </>
        ) : (
          <p className="text-xs text-muted">{t("manuscript.publish.howTo")}</p>
        )}
        <div className="grid grid-cols-3 gap-1.5 text-center">
          {[
            { v: `${published.length}/${story.chapters.length}`, l: t("manuscript.publish.stat.chapters") },
            { v: fmt(pubWords), l: t("manuscript.publish.stat.words") },
            { v: readingTime(pubWords), l: t("manuscript.publish.stat.time") },
          ].map((s) => (
            <div key={s.l} className="rounded-lg bg-white/[0.04] px-1 py-2">
              <div className="text-sm font-semibold tabular-nums">{s.v}</div>
              <div className="text-[10px] text-muted">{s.l}</div>
            </div>
          ))}
        </div>
        {others.length > 0 && written.length > 0 && (
          <p className="flex items-start gap-1.5 text-[11px] text-muted" data-testid="publish-translations">
            <Icon name="languages" size={12} className="mt-px shrink-0" />
            <span>
              {t("manuscript.publish.translations", {
                list: others.map((l) => t("manuscript.publish.translationItem", { language: L.name(l), done: written.filter((c) => c.bodyLangs.includes(l)).length, count: written.length })).join(" · "),
              })}
            </span>
          </p>
        )}
      </Section>

      <Section title={t("manuscript.publish.chaptersSection", { words: fmt(total), pages: pagesFor(total) })}>
        <div className="-mx-1 space-y-1">
          {story.chapters.map((c, i) => {
            const w = words(c);
            const status = !c.published ? "draft" : c.changedSincePublish ? "changed" : "live";
            return (
              <div key={c.id} className="rounded-lg px-1.5 py-1.5 hover:bg-white/[0.04]">
                <div className="flex items-center gap-2">
                  <button type="button" onClick={() => onSelectChapter(c.id)} className="min-w-0 flex-1 text-left">
                    <div className="truncate text-[13px]">
                      <span className="mr-1 font-mono text-[11px] text-muted">{i + 1}</span>
                      {titleOf(c)}
                    </div>
                    <div className="flex items-center gap-1 text-[11px] text-muted">
                      <span className="truncate">{t("manuscript.publish.chapterMeta", { words: fmt(w), count: pagesFor(w), time: readingTime(w) })}</span>
                      {w > 0 &&
                        others.map((l) => {
                          const done = c.bodyLangs.includes(l);
                          return (
                            <span
                              key={l}
                              className={cn("shrink-0 rounded px-1 text-[9px] font-semibold", done ? "bg-emerald-400/15 text-emerald-200" : "bg-white/8 text-muted line-through")}
                            >
                              {langBadge(l)}
                            </span>
                          );
                        })}
                    </div>
                  </button>
                  <span
                    className={cn(
                      "shrink-0 rounded-full px-1.5 py-0.5 text-[10px]",
                      status === "live" && "bg-emerald-400/15 text-emerald-200",
                      status === "changed" && "bg-amber-400/15 text-amber-200",
                      status === "draft" && "bg-white/8 text-muted",
                    )}
                  >
                    {status === "live" ? t("manuscript.publish.status.live") : status === "changed" ? t("manuscript.publish.status.changed") : t("manuscript.publish.status.draft")}
                  </span>
                </div>
                {ws.canEdit && (
                  <div className="mt-1.5 flex gap-1">
                    {status !== "live" && (
                      <Button
                        size="xs"
                        variant={status === "changed" ? "outline" : "primary"}
                        disabled={!!busy}
                        onClick={() =>
                          act(c.id, { intent: "publishChapter", chapterId: c.id, override: overrideFor(c.id) }, status === "changed" ? t("manuscript.publish.updated") : t("manuscript.publish.isLive", { title: titleOf(c) }))
                        }
                      >
                        <Icon name={busy === c.id ? "loader-circle" : status === "changed" ? "refresh-cw" : "upload"} size={11} className={busy === c.id ? "animate-spin" : undefined} />
                        {status === "changed" ? t("manuscript.publish.update") : t("manuscript.publish.publishBtn")}
                      </Button>
                    )}
                    {c.published && (
                      <Button size="xs" variant="ghost" disabled={!!busy} onClick={() => act(`u-${c.id}`, { intent: "unpublishChapter", chapterId: c.id }, t("manuscript.publish.unpublished"))}>
                        {t("manuscript.publish.unpublish")}
                      </Button>
                    )}
                    {c.published && url && (
                      <a
                        href={`${url}?c=${c.id}${L.translating ? `&lang=${L.lang}` : ""}`}
                        target="_blank"
                        rel="noreferrer"
                        className="ml-auto flex h-6 items-center gap-1 rounded-md px-1.5 text-[11px] text-muted hover:bg-white/10 hover:text-fg"
                      >
                        {t("manuscript.publish.view")} <Icon name="arrow-up-right" size={11} />
                      </a>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {ws.canEdit && story.chapters.length > 0 && (
          <div className="flex gap-1.5 pt-1">
            <Button
              size="sm"
              variant="primary"
              className="flex-1 justify-center"
              disabled={!!busy}
              onClick={() => {
                const l = getLive();
                act("all", { intent: "publishAll", overrides: l ? { [l.chapterId]: { draftId: l.draftId, content: l.doc, lang: l.lang ?? null } } : {} }, t("manuscript.publish.allLive"));
              }}
            >
              <Icon name="upload" size={13} /> {t("manuscript.publish.publishAll")}
            </Button>
            {published.length > 0 && (
              <Button size="sm" variant="ghost" disabled={!!busy} onClick={() => act("none", { intent: "unpublishAll" }, t("manuscript.publish.offline"))}>
                {t("manuscript.publish.unpublishAll")}
              </Button>
            )}
          </div>
        )}
      </Section>
    </>
  );
}
