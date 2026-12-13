// Customize drawer (in-app): Theme (layout, colours, fonts) · Pages (grouping, kinds, sections).
import { useMemo, useState } from "react";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { ColorPicker } from "~/components/ui/ColorPicker";
import { Input } from "~/components/ui/Input";
import { Switch, Tabs, TabsContent, TabsList, TabsTrigger } from "~/components/ui/Overlay";
import { Select } from "~/components/ui/Select";
import { cn } from "~/components/ui/cn";
import { useT } from "~/i18n/react";
import { newId } from "~/lib/ids";
import type { WikiSection } from "~/lib/types";
import { groupDocs, KIND_LABELS, typeLabel, type WikiModel } from "./model";
import {
  COLOR_PRESETS,
  fixWikiColors,
  PRIMARY_FONT_COUNT,
  PRIMARY_PRESET_COUNT,
  presetFor,
  resolveColors,
  WIKI_FONTS,
  wikiContrast,
  wikiFontsHref,
  wikiFontStack,
  type WikiSettingsExt,
} from "./theme";

export interface CustomizeProps {
  model: WikiModel;
  settings: WikiSettingsExt;
  update: (patch: Partial<WikiSettingsExt>) => void;
  hiddenDocs: Array<{ id: string; title: string; kind: string }>;
  setDocHidden: (id: string, hidden: boolean) => void;
  onClose: () => void;
}

export function CustomizeDrawer(props: CustomizeProps) {
  const title = props.settings.title || props.model.world.name;
  const t = useT();
  return (
    <aside className="panel-raised absolute top-3 bottom-20 left-3 z-30 flex w-[min(340px,calc(100%-1.5rem))] flex-col overflow-hidden rounded-2xl shadow-2xl animate-pop" aria-label={t("wikiAdmin.customize.ariaLabel")}>
      <div className="flex items-center gap-2 border-b border-line px-4 py-3">
        <Icon name="paintbrush" size={15} className="text-muted" />
        <div className="min-w-0 flex-1 truncate text-sm font-semibold">{title}</div>
        <Button size="icon-sm" onClick={props.onClose} aria-label={t("wikiAdmin.customize.close")}>
          <Icon name="x" size={14} />
        </Button>
      </div>
      <Tabs defaultValue="theme" className="flex min-h-0 flex-1 flex-col">
        <TabsList className="mx-4 mt-3 self-start">
          <TabsTrigger value="theme">{t("wikiAdmin.customize.tabTheme")}</TabsTrigger>
          <TabsTrigger value="pages">{t("wikiAdmin.customize.tabPages")}</TabsTrigger>
        </TabsList>
        <TabsContent value="theme" className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-5">
          <ThemeTab {...props} />
        </TabsContent>
        <TabsContent value="pages" className="scrollbar-thin min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-5">
          <PagesTab {...props} />
        </TabsContent>
      </Tabs>
    </aside>
  );
}

const SectionLabel = ({ children }: { children: React.ReactNode }) => <div className="mt-5 mb-2 text-[11px] font-semibold tracking-wider text-muted uppercase first:mt-0">{children}</div>;

// ─── Theme ──────────────────────────────────────────────────────────────────

function LayoutPreview({ kind }: { kind: "default" | "traditional" }) {
  if (kind === "traditional")
    return (
      <div className="flex h-16 flex-col items-center gap-1 rounded-md bg-[#efe3c8] p-1.5">
        <div className="h-1.5 w-12 rounded bg-[#5b4630]/70" />
        <div className="h-px w-full bg-[#5b4630]/30" />
        <div className="grid w-full grid-cols-4 gap-0.5">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="h-2 rounded-sm bg-[#5b4630]/25" />
          ))}
        </div>
        <div className="h-1 w-full rounded bg-[#5b4630]/20" />
      </div>
    );
  return (
    <div className="grid h-16 grid-cols-[2fr_3fr] gap-1 rounded-md bg-[#15151b] p-1.5">
      <div className="rounded bg-gradient-to-t from-violet-500/60 to-violet-300/30" />
      <div className="flex flex-col gap-0.5">
        <div className="h-3 rounded bg-white/15" />
        <div className="h-1.5 w-2/3 rounded bg-white/40" />
        <div className="grid flex-1 grid-cols-3 gap-0.5">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="rounded-sm bg-white/15" />
          ))}
        </div>
      </div>
    </div>
  );
}

function ThemeTab({ settings, update }: CustomizeProps) {
  const [moreColors, setMoreColors] = useState(false);
  const t = useT();
  const [moreFonts, setMoreFonts] = useState(false);
  const current = presetFor(settings);
  const colors = resolveColors(settings);
  const fontsHref = useMemo(() => wikiFontsHref([...WIKI_FONTS]), []);
  const presets = moreColors ? COLOR_PRESETS : COLOR_PRESETS.slice(0, PRIMARY_PRESET_COUNT);
  const fonts = moreFonts ? WIKI_FONTS : WIKI_FONTS.slice(0, PRIMARY_FONT_COUNT);

  return (
    <div>
      {fontsHref && <link rel="stylesheet" href={fontsHref} />}
      <SectionLabel>{t("wikiAdmin.customize.layout")}</SectionLabel>
      <div className="grid grid-cols-2 gap-2">
        {(
          [
            ["default", t("wikiAdmin.customize.layoutDefault"), t("wikiAdmin.customize.layoutDefaultHint")],
            ["traditional", t("wikiAdmin.customize.layoutTraditional"), t("wikiAdmin.customize.layoutTraditionalHint")],
          ] as const
        ).map(([id, name, hint]) => (
          <button
            key={id}
            onClick={() => update({ layout: id })}
            aria-pressed={settings.layout === id}
            className={cn("rounded-xl border p-1.5 text-left transition", settings.layout === id ? "border-accent bg-white/8" : "border-line hover:bg-white/5")}
          >
            <LayoutPreview kind={id} />
            <div className="mt-1.5 px-0.5 text-xs font-medium">{name}</div>
            <div className="px-0.5 text-[11px] leading-snug text-muted">{hint}</div>
          </button>
        ))}
      </div>

      <SectionLabel>{t("wikiAdmin.customize.colors")}</SectionLabel>
      <div className="grid grid-cols-3 gap-2">
        {presets.map((p) => (
          <button
            key={p.id}
            onClick={() => update({ colors: { background: p.background, text: p.text, accent: p.accent }, colorPreset: p.id })}
            aria-pressed={current === p.id}
            className={cn("flex flex-col items-center gap-1 rounded-xl border p-2 text-[11px] transition", current === p.id ? "border-accent bg-white/8" : "border-line hover:bg-white/5")}
          >
            <span className="relative h-8 w-8 overflow-hidden rounded-full border border-white/20" style={{ background: p.background }}>
              <span className="absolute right-0 bottom-0 h-4 w-4 rounded-tl-full" style={{ background: p.accent }} />
              <span className="absolute top-1.5 left-1.5 text-[10px] font-bold" style={{ color: p.text }}>
                Aa
              </span>
            </span>
            {p.name}
          </button>
        ))}
        <button
          onClick={() => update({ colorPreset: "custom", colors: { background: colors.background, text: colors.text, accent: colors.accent } })}
          aria-pressed={current === "custom"}
          className={cn("flex flex-col items-center gap-1 rounded-xl border p-2 text-[11px] transition", current === "custom" ? "border-accent bg-white/8" : "border-line hover:bg-white/5")}
        >
          <span className="h-8 w-8 rounded-full" style={{ background: "conic-gradient(#f87171,#fbbf24,#34d399,#60a5fa,#a78bfa,#f472b6,#f87171)" }} />
          {t("wikiAdmin.customize.custom")}
        </button>
      </div>
      <button onClick={() => setMoreColors((m) => !m)} className="mt-2 text-xs text-muted hover:text-fg">
        {moreColors ? t("wikiAdmin.customize.showFewer") : t("wikiAdmin.customize.showMore", { n: COLOR_PRESETS.length - PRIMARY_PRESET_COUNT })}
      </button>
      {current === "custom" && (
        <div className="mt-3 space-y-2 rounded-xl border border-line p-3">
          {(["background", "text", "accent"] as const).map((k) => (
            <div key={k} className="flex items-center gap-3 text-xs capitalize">
              <ColorPicker
                value={colors[k]}
                onChange={(v) => update({ colorPreset: "custom", colors: { ...settings.colors, background: colors.background, text: colors.text, accent: colors.accent, [k]: v } })}
                trigger={<button type="button" aria-label={k} className="h-7 w-9 shrink-0 cursor-pointer rounded-md border border-line" style={{ background: colors[k] }} />}
              />
              <span className="flex-1">{t(k === "background" ? "wikiAdmin.customize.colorBackground" : k === "text" ? "wikiAdmin.customize.colorText" : "wikiAdmin.customize.colorAccent")}</span>
              <code className="text-muted">{colors[k]}</code>
            </div>
          ))}
        </div>
      )}
      <ContrastNote colors={colors} onFix={() => update({ colorPreset: "custom", colors: { ...settings.colors, ...fixWikiColors(colors) } })} />

      <SectionLabel>{t("wikiAdmin.customize.fonts")}</SectionLabel>
      {(
        [
          ["headerFont", t("wikiAdmin.customize.headingFont"), "heading"],
          ["bodyFont", t("wikiAdmin.customize.bodyFont"), "body"],
        ] as const
      ).map(([key, label, role]) => (
        <div key={key} className="mb-3">
          <div className="mb-1.5 text-xs text-muted">{label}</div>
          <div className="grid grid-cols-2 gap-1.5">
            {fonts.map((f) => {
              const active = (settings[key] || "Default") === f;
              return (
                <button
                  key={f}
                  onClick={() => update({ [key]: f === "Default" ? undefined : f } as Partial<WikiSettingsExt>)}
                  aria-pressed={active}
                  className={cn("flex items-center gap-2 truncate rounded-lg border px-2 py-1.5 text-left text-xs transition", active ? "border-accent bg-white/8" : "border-line hover:bg-white/5")}
                  style={{ fontFamily: wikiFontStack(f, role) }}
                >
                  <span className="text-base leading-none">Aa</span>
                  <span className="truncate">{f === "Default" ? t("wikiAdmin.customize.fontDefault") : f}</span>
                </button>
              );
            })}
          </div>
        </div>
      ))}
      <button onClick={() => setMoreFonts((m) => !m)} className="text-xs text-muted hover:text-fg">
        {moreFonts ? t("wikiAdmin.customize.showFewer") : t("wikiAdmin.customize.showMore", { n: WIKI_FONTS.length - PRIMARY_FONT_COUNT })}
      </button>
    </div>
  );
}

/** Warns when the wiki's text / secondary text / accent fall below WCAG minimums on its background. */
function ContrastNote({ colors, onFix }: { colors: ReturnType<typeof resolveColors>; onFix: () => void }) {
  const bad = wikiContrast(colors).filter((r) => !r.ok);
  if (!bad.length) return null;
  return (
    <div role="alert" className="mt-3 rounded-xl border border-amber-400/40 bg-amber-400/10 p-3 text-xs">
      <div className="flex items-center gap-1.5 font-medium">
        <Icon name="triangle-alert" size={14} className="text-amber-300" /> Readers will struggle with these colours
      </div>
      <p className="mt-1 leading-relaxed text-muted">{bad.map((r) => `${r.label} ${r.ratio.toFixed(1)}:1 (needs ${r.min}:1)`).join(" · ")}</p>
      <Button size="xs" variant="primary" className="mt-2" onClick={onFix}>
        <Icon name="wand-sparkles" size={12} /> Fix contrast
      </Button>
    </div>
  );
}

// ─── Pages ──────────────────────────────────────────────────────────────────

const OPTIONAL_KINDS = ["map", "timeline", "tree", "canvas", "note"] as const;

function PagesTab({ model, settings, update, hiddenDocs, setDocHidden }: CustomizeProps) {
  const [folded, setFolded] = useState<Record<string, boolean>>({});
  const t = useT();
  const hiddenKinds = new Set(settings.hiddenKinds ?? []);
  const grouping = settings.grouping ?? "type";
  const groups = useMemo(() => groupDocs(model.docs, model.types, { ...settings, grouping: "type" }), [model, settings]);
  const allFolded = settings.foldAll ?? false;

  return (
    <div>
      <SectionLabel>{t("wikiAdmin.customize.organize")}</SectionLabel>
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-white/5 p-0.5">
        {(
          [
            ["type", t("wikiAdmin.customize.groupByType"), "folder-tree"],
            ["manual", t("wikiAdmin.customize.manualSections"), "list-ordered"],
          ] as const
        ).map(([id, label, icon]) => (
          <button key={id} onClick={() => update({ grouping: id })} className={cn("flex h-7 items-center justify-center gap-1.5 rounded-md text-xs", grouping === id ? "bg-white/12 text-fg" : "text-muted hover:text-fg")}>
            <Icon name={icon} size={13} />
            {label}
          </button>
        ))}
      </div>
      <label className="mt-3 flex items-center justify-between text-xs">
        <span>
          {t("wikiAdmin.customize.foldAll")}
          <span className="block text-[11px] text-muted">{t("wikiAdmin.customize.foldAllHint")}</span>
        </span>
        <Switch checked={allFolded} onCheckedChange={(v) => update({ foldAll: v })} />
      </label>

      <SectionLabel>{t("wikiAdmin.customize.showOnWiki")}</SectionLabel>
      <div className="space-y-2">
        {OPTIONAL_KINDS.map((k) => (
          <label key={k} className="flex items-center gap-2 text-xs">
            <Icon name={KIND_LABELS[k].icon} size={14} className="text-muted" />
            <span className="flex-1">{t.dyn(`wikiAdmin.customize.kinds.${k}`, undefined, KIND_LABELS[k].many)}</span>
            <Switch
              checked={!hiddenKinds.has(k)}
              onCheckedChange={(v) => {
                const next = new Set(hiddenKinds);
                if (v) next.delete(k);
                else next.add(k);
                update({ hiddenKinds: [...next] });
              }}
            />
          </label>
        ))}
      </div>

      {grouping === "manual" ? (
        <ManualSections model={model} settings={settings} update={update} />
      ) : (
        <>
          <SectionLabel>{t("wikiAdmin.customize.tabPages")}</SectionLabel>
          <div className="space-y-1">
            {groups.map((g) => (
              <div key={g.key}>
                <button onClick={() => setFolded((f) => ({ ...f, [g.key]: !(f[g.key] ?? allFolded) }))} className="flex w-full items-center gap-1.5 rounded-lg px-1.5 py-1 text-left text-xs font-medium hover:bg-white/5">
                  <Icon name={(folded[g.key] ?? allFolded) ? "chevron-right" : "chevron-down"} size={12} className="text-muted" />
                  <Icon name={g.icon} size={13} style={g.color ? { color: g.color } : undefined} />
                  <span className="flex-1 truncate">{g.label}</span>
                  <span className="text-muted">{g.docs.length}</span>
                </button>
                {!(folded[g.key] ?? allFolded) &&
                  g.docs.map((d) => (
                    <div key={d.id} className="group ml-6 flex items-center gap-2 rounded-lg px-1.5 py-0.5 text-xs hover:bg-white/5">
                      <span className="min-w-0 flex-1 truncate">{d.title}</span>
                      <span className="text-[10px] text-muted">{typeLabel(d, model.types)}</span>
                      <button onClick={() => setDocHidden(d.id, true)} className="opacity-0 group-hover:opacity-100 focus:opacity-100" aria-label={t("wikiAdmin.customize.hideDoc", { title: d.title })}>
                        <Icon name="eye-off" size={13} className="text-muted hover:text-fg" />
                      </button>
                    </div>
                  ))}
              </div>
            ))}
            {!groups.length && <p className="text-xs text-muted">{t("wikiAdmin.customize.noPages")}</p>}
          </div>
        </>
      )}

      {hiddenDocs.length > 0 && (
        <>
          <SectionLabel>{t("wikiAdmin.customize.hiddenHeading", { n: hiddenDocs.length })}</SectionLabel>
          <div className="space-y-0.5">
            {hiddenDocs.map((d) => (
              <div key={d.id} className="flex items-center gap-2 rounded-lg px-1.5 py-0.5 text-xs text-muted hover:bg-white/5">
                <Icon name={KIND_LABELS[d.kind]?.icon ?? "file"} size={12} />
                <span className="min-w-0 flex-1 truncate">{d.title}</span>
                <button onClick={() => setDocHidden(d.id, false)} className="hover:text-fg" aria-label={t("wikiAdmin.customize.showDoc", { title: d.title })}>
                  <Icon name="eye" size={13} />
                </button>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function ManualSections({ model, settings, update }: Pick<CustomizeProps, "model" | "settings" | "update">) {
  const sections = settings.sections ?? [];
  const [adding, setAdding] = useState<Record<string, string>>({});
  const t = useT();
  const byId = new Map(model.docs.map((d) => [d.id, d]));
  const used = new Set(sections.flatMap((s) => s.docIds));
  const set = (next: WikiSection[]) => update({ sections: next });
  const patch = (id: string, p: Partial<WikiSection>) => set(sections.map((s) => (s.id === id ? { ...s, ...p } : s)));
  const move = (i: number, dir: -1 | 1) => {
    const j = i + dir;
    if (j < 0 || j >= sections.length) return;
    const next = [...sections];
    [next[i], next[j]] = [next[j], next[i]];
    set(next);
  };
  return (
    <>
      <SectionLabel>{t("wikiAdmin.customize.sections")}</SectionLabel>
      <div className="space-y-3">
        {sections.map((s, i) => (
          <div key={s.id} className="rounded-xl border border-line p-2">
            <div className="flex items-center gap-1">
              <Input value={s.name} onChange={(e) => patch(s.id, { name: e.target.value })} className="h-7 text-xs" aria-label={t("wikiAdmin.customize.sectionName")} />
              <Button size="icon-sm" onClick={() => move(i, -1)} aria-label={t("wikiAdmin.customize.moveSectionUp")}>
                <Icon name="arrow-up" size={12} />
              </Button>
              <Button size="icon-sm" onClick={() => move(i, 1)} aria-label={t("wikiAdmin.customize.moveSectionDown")}>
                <Icon name="arrow-down" size={12} />
              </Button>
              <Button size="icon-sm" onClick={() => set(sections.filter((x) => x.id !== s.id))} aria-label={t("wikiAdmin.customize.deleteSection")}>
                <Icon name="trash-2" size={12} />
              </Button>
            </div>
            <div className="mt-1.5 space-y-0.5">
              {s.docIds.map((id, k) => {
                const d = byId.get(id);
                if (!d) return null;
                return (
                  <div key={id} className="flex items-center gap-1 rounded-md px-1 text-xs hover:bg-white/5">
                    <span className="min-w-0 flex-1 truncate">{d.title}</span>
                    <button
                      onClick={() => {
                        if (k === 0) return;
                        const ids = [...s.docIds];
                        [ids[k - 1], ids[k]] = [ids[k], ids[k - 1]];
                        patch(s.id, { docIds: ids });
                      }}
                      className="text-muted hover:text-fg"
                      aria-label={t("wikiAdmin.customize.movePageUp")}
                    >
                      <Icon name="chevron-up" size={12} />
                    </button>
                    <button onClick={() => patch(s.id, { docIds: s.docIds.filter((x) => x !== id) })} className="text-muted hover:text-fg" aria-label={t("wikiAdmin.customize.removePage")}>
                      <Icon name="x" size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
            <Select
              value={adding[s.id] ?? ""}
              onChange={(e) => {
                const id = e.target.value;
                if (!id) return;
                patch(s.id, { docIds: [...s.docIds, id] });
                setAdding((a) => ({ ...a, [s.id]: "" }));
              }}
              className="mt-1.5 h-7 text-xs"
              aria-label={t("wikiAdmin.customize.addPageAria")}
            >
              <option value="">{t("wikiAdmin.customize.addPage")}</option>
              {model.docs
                .filter((d) => !used.has(d.id))
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.title}
                  </option>
                ))}
            </Select>
          </div>
        ))}
        <Button size="sm" variant="outline" onClick={() => set([...sections, { id: newId(), name: t("wikiAdmin.customize.newSection"), docIds: [] }])}>
          <Icon name="plus" size={13} /> {t("wikiAdmin.customize.newSection")}
        </Button>
        <p className="text-[11px] text-muted">{t("wikiAdmin.customize.otherPagesHint")}</p>
      </div>
    </>
  );
}
