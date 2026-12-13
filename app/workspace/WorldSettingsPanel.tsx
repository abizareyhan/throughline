import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { toast } from "sonner";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Textarea } from "~/components/ui/Input";
import { Dialog, DialogContent, Popover, PopoverContent, PopoverTrigger } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { MediaPicker } from "~/features/world-settings/MediaPicker";
import {
  ArchiveSection,
  CollaborationSection,
  ContextSection,
  DomainSection,
  EpochSection,
  ExportSection,
  ImportSection,
  MediaSection,
  PreferencesSection,
  ThemeSection,
  TypesSection,
} from "~/features/world-settings/sections";
import { TermsSection } from "~/features/world-settings/TermsSection";
import { LanguagesSection } from "~/features/world-settings/LanguagesSection";
import { useT } from "~/i18n/react";
import { GENRES } from "~/lib/defaults";
import { useWorkspace } from "./context";

/** `label` is English (kept for existing callers); render `t.dyn(\`worldPanel.nav.${key}\`)`. */
export const WORLD_INFO_SECTIONS = [
  { key: "general", label: "World settings", icon: "globe" },
  { key: "types", label: "Types", icon: "tag" },
  { key: "epochs", label: "Periods", icon: "history" },
  { key: "contexts", label: "Contexts", icon: "layers" },
  { key: "terms", label: "Vocabulary", icon: "book-a" },
  { key: "languages", label: "Languages", icon: "languages" },
  { key: "media", label: "Media", icon: "image" },
  { key: "collab", label: "Collaboration", icon: "users" },
  { key: "domain", label: "Site & domain", icon: "link" },
  { key: "theme", label: "Theme", icon: "palette" },
  { key: "import", label: "Import", icon: "file-down", badge: "BETA" },
  { key: "export", label: "Export", icon: "download" },
  { key: "settings", label: "Preferences", icon: "settings" },
] as const;

export type WorldSettingsKey = (typeof WORLD_INFO_SECTIONS)[number]["key"] | "archive";

export function useWorldSettings() {
  const [params, setParams] = useSearchParams();
  return {
    section: params.get("settings") as WorldSettingsKey | null,
    open: (key: WorldSettingsKey = "general") =>
      setParams(
        (p) => {
          p.set("settings", key);
          return p;
        },
        { preventScrollReset: true },
      ),
    close: () =>
      setParams(
        (p) => {
          p.delete("settings");
          return p;
        },
        { preventScrollReset: true },
      ),
  };
}

function GeneralSection() {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const t = useT();
  const [name, setName] = useState(ws.world.name);
  const [description, setDescription] = useState(ws.world.description);
  const [genres, setGenres] = useState(ws.world.genres);
  const [iconUrl, setIconUrl] = useState(ws.world.iconUrl);
  const dirty = name !== ws.world.name || description !== ws.world.description || genres.join() !== ws.world.genres.join() || iconUrl !== ws.world.iconUrl;
  const canAdmin = ws.role === "owner" || ws.role === "admin";
  const published = ws.world.wikiPublishedAt && ws.world.wiki.visibility !== "private";
  const wikiUrl = `/wiki/${ws.world.slug}`;

  async function save() {
    await ws.api("settings", { method: "PATCH", body: { name, description, genres, iconUrl } });
    toast.success(t("worldPanel.general.saved"));
    ws.revalidate();
  }

  return (
    <div className="flex h-full flex-col">
      <div className="flex gap-4">
        <MediaPicker
          align="start"
          onSelect={(m) => setIconUrl(m.url)}
          trigger={
            <button className="group relative h-28 w-28 shrink-0 overflow-hidden rounded-xl bg-white/5 ring-accent hover:ring-2" disabled={!canAdmin}>
              {iconUrl ? <img src={iconUrl} alt="" className="h-full w-full object-cover" /> : <Icon name="image-plus" className="m-auto text-muted" size={22} />}
              <span className="absolute inset-x-0 bottom-0 bg-black/50 py-1 text-[10px] text-white opacity-0 transition group-hover:opacity-100">{t("worldPanel.general.change")}</span>
            </button>
          }
        />
        <div className="flex-1 space-y-2">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder={t("worldPanel.general.name")} aria-label={t("worldPanel.general.name")} disabled={!canAdmin} />
          <Textarea value={description} onChange={(e) => setDescription(e.target.value)} placeholder={t("common.description")} className="h-[76px] min-h-0" disabled={!canAdmin} />
        </div>
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {genres.map((g) => (
          <span key={g} className="flex items-center gap-1 rounded-md border border-line bg-white/5 px-2 py-0.5 text-xs">
            {g}
            {canAdmin && (
              <button aria-label={t("worldPanel.general.removeGenre", { genre: g })} onClick={() => setGenres(genres.filter((x) => x !== g))} className="opacity-60 hover:opacity-100">
                <Icon name="x" size={11} />
              </button>
            )}
          </span>
        ))}
        {canAdmin && (
          <Popover>
            <PopoverTrigger asChild>
              <button className="flex items-center gap-1 rounded-md px-2 py-0.5 text-xs text-muted hover:text-fg">
                <Icon name="plus" size={12} /> {t("worldPanel.general.addGenre")}
              </button>
            </PopoverTrigger>
            <PopoverContent align="start" className="flex w-64 flex-wrap gap-1.5 p-2">
              {GENRES.filter((g) => !genres.includes(g)).map((g) => (
                <button key={g} onClick={() => setGenres([...genres, g])} className="rounded-md border border-line px-2 py-0.5 text-xs hover:bg-white/10">
                  {g}
                </button>
              ))}
            </PopoverContent>
          </Popover>
        )}
      </div>

      <h3 className="mt-5 mb-2 text-xs font-semibold text-muted">{t("worldPanel.general.wikiLink")}</h3>
      <div className="flex items-center gap-4 rounded-xl border border-line bg-white/[0.03] p-4">
        <span className="font-display text-4xl opacity-70">W</span>
        <div className="flex-1">
          {published ? (
            <>
              <div className="text-sm font-medium">{t("worldPanel.general.wikiLive")}</div>
              <a href={wikiUrl} target="_blank" rel="noreferrer" className="text-xs text-accent underline">
                {typeof window !== "undefined" ? window.location.origin : ""}
                {wikiUrl}
              </a>
            </>
          ) : (
            <>
              <div className="text-sm font-medium">{t("worldPanel.general.wikiNotPublished")}</div>
              <div className="text-xs text-muted">{t("worldPanel.general.wikiHint")}</div>
            </>
          )}
          <Button size="sm" variant="panel" className="mt-2" onClick={() => navigate(`${ws.base}/wiki`)}>
            <Icon name="globe" size={13} /> {published ? t("worldPanel.general.manageWiki") : t("worldPanel.general.publishWiki")}
          </Button>
        </div>
      </div>
      <div className="mt-auto flex justify-end pt-4">
        <Button variant="primary" size="sm" disabled={!dirty || !canAdmin} onClick={save}>
          {t("common.save")}
        </Button>
      </div>
    </div>
  );
}

const SECTION_COMPONENTS: Record<WorldSettingsKey, React.ComponentType> = {
  general: GeneralSection,
  types: TypesSection,
  epochs: EpochSection,
  contexts: ContextSection,
  terms: TermsSection,
  languages: LanguagesSection,
  media: MediaSection,
  collab: CollaborationSection,
  domain: DomainSection,
  theme: ThemeSection,
  import: ImportSection,
  export: ExportSection,
  settings: PreferencesSection,
  archive: ArchiveSection,
};

export function WorldSettingsPanel() {
  const { section, open, close } = useWorldSettings();
  const t = useT();
  const [last, setLast] = useState<WorldSettingsKey>("general");
  useEffect(() => {
    if (section) setLast(section);
  }, [section]);
  const active = section ?? last;
  const Section = SECTION_COMPONENTS[active] ?? GeneralSection;

  return (
    <Dialog open={!!section} onOpenChange={(o) => !o && close()}>
      <DialogContent
        hideClose
        className="top-14 left-3 w-[min(96vw,880px)] translate-x-0 translate-y-0 p-0"
        onOpenAutoFocus={(e) => e.preventDefault()}
      >
        <div className="grid h-[min(80vh,600px)] grid-cols-[190px_1fr]">
          <nav className="flex flex-col border-r border-line p-2">
            {WORLD_INFO_SECTIONS.map((s) => (
              <button
                key={s.key}
                onClick={() => open(s.key)}
                className={cn(
                  "flex h-8 items-center gap-2.5 rounded-lg px-2 text-left text-[13px]",
                  active === s.key ? "bg-white/10 text-fg" : "text-fg/75 hover:bg-white/5 hover:text-fg",
                )}
              >
                <Icon name={s.icon} size={15} className="opacity-80" />
                <span className="flex-1">{t.dyn(`worldPanel.nav.${s.key}`, undefined, s.label)}</span>
                {"badge" in s && <span className="text-[9px] font-semibold tracking-wider text-muted">{t("worldPanel.beta")}</span>}
              </button>
            ))}
            <div className="flex-1" />
            <button
              onClick={() => open("archive")}
              className={cn("flex h-8 items-center gap-2.5 rounded-lg px-2 text-[13px]", active === "archive" ? "bg-white/10" : "text-fg/60 hover:bg-white/5")}
            >
              <Icon name="archive" size={15} /> {t("worldPanel.nav.archive")}
            </button>
          </nav>
          <section className="min-h-0 overflow-y-auto p-5 scrollbar-thin">
            <Section />
          </section>
        </div>
      </DialogContent>
    </Dialog>
  );
}
