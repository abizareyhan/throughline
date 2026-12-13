import { useEffect, useState } from "react";
import { Link, useFetcher, useLocation, useNavigate } from "react-router";
import { Logo } from "~/components/Logo";
import { Icon } from "~/components/ui/Icon";
import {
  DropdownContent,
  DropdownItem,
  DropdownLabel,
  DropdownMenu,
  DropdownSeparator,
  DropdownTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
  Tooltip,
} from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { AmbienceButton } from "~/features/ambience/Ambience";
import { LanguageSubmenu } from "~/i18n/LanguageMenu";
import { useT } from "~/i18n/react";
import { useWorkspace } from "./context";
import { useWorldSettings } from "./WorldSettingsPanel";
import { usePrivacy } from "./privacy";
import { HelpButton } from "./HelpButton";

function WorldSwitcher() {
  const ws = useWorkspace();
  const navigate = useNavigate();
  const logout = useFetcher();
  const t = useT();
  const [worlds, setWorlds] = useState<Array<{ id: string; name: string; iconUrl: string | null }>>([]);
  return (
    <DropdownMenu
      onOpenChange={(o) => {
        if (o)
          fetch("/api/worlds")
            .then((r) => r.json())
            .then((d) => setWorlds(d.worlds ?? []));
      }}
    >
      <DropdownTrigger asChild>
        <button aria-label={t("workspace.home")} className="panel grid h-8 w-8 place-items-center rounded-xl text-fg/90 hover:bg-white/10">
          <Logo size={16} />
        </button>
      </DropdownTrigger>
      <DropdownContent align="start" className="w-80">
        <DropdownLabel>{t("workspace.topBar.worlds")}</DropdownLabel>
        {worlds.map((w) => (
          <DropdownItem key={w.id} onSelect={() => navigate(`/worlds/${w.id}`)} className="h-auto min-h-8 py-1.5">
            <span className="flex items-center gap-2">
              {w.iconUrl ? (
                <img src={w.iconUrl} alt="" className="h-5 w-5 shrink-0 rounded object-cover" />
              ) : (
                <Icon name="globe" size={15} className="shrink-0" />
              )}
              <span className={cn("whitespace-normal", w.id === ws.world.id && "font-semibold")}>{w.name}</span>
            </span>
          </DropdownItem>
        ))}
        <DropdownItem icon="layout-grid" onSelect={() => navigate("/worlds")}>
          {t("workspace.allWorlds")}
        </DropdownItem>
        <DropdownItem icon="plus" onSelect={() => navigate("/worlds?new=1")}>
          {t("workspace.topBar.newWorld")}
        </DropdownItem>
        <DropdownSeparator />
        <DropdownItem icon="settings" onSelect={() => navigate("/account")}>
          {t("common.accountSettings")}
        </DropdownItem>
        <LanguageSubmenu />
        <DropdownItem icon="log-out" onSelect={() => logout.submit(null, { method: "post", action: "/logout" })}>
          {t("common.logOut")}
        </DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );
}

function WorldChip() {
  const ws = useWorkspace();
  const info = useWorldSettings();
  const t = useT();
  return (
    <div className="panel flex h-8 items-center rounded-xl pr-0.5">
      <Link to={ws.base} className="flex h-full items-center gap-2 rounded-l-xl pr-2 pl-1.5 hover:bg-white/5">
        {ws.world.iconUrl ? (
          <img src={ws.world.iconUrl} alt="" className="h-5.5 w-5.5 rounded-md object-cover" />
        ) : (
          <span className="grid h-5.5 w-5.5 place-items-center rounded-md bg-accent/30 text-[11px] font-bold">{ws.world.name[0]}</span>
        )}
        <span className="max-w-[min(28rem,35vw)] truncate text-[13px] font-semibold">{ws.world.name}</span>
      </Link>
      <button aria-label={t("workspace.worldSettings")} onClick={() => info.open("general")} className="grid h-7 w-6 place-items-center rounded-lg text-fg/70 hover:bg-white/10">
        <Icon name="chevron-down" size={14} />
      </button>
    </div>
  );
}

function InstallApp() {
  const t = useT();
  const [prompt, setPrompt] = useState<any>(null);
  useEffect(() => {
    const h = (e: Event) => {
      e.preventDefault();
      setPrompt(e);
    };
    window.addEventListener("beforeinstallprompt", h);
    return () => window.removeEventListener("beforeinstallprompt", h);
  }, []);
  if (!prompt) return null;
  return (
    <button onClick={() => prompt.prompt()} className="panel flex h-7 items-center gap-1.5 rounded-lg px-2.5 text-xs hover:bg-white/10">
      <Icon name="download" size={13} /> {t("workspace.topBar.installApp")}
    </button>
  );
}

/**
 * Where you are, outside the World Editor (Manuscript, Tools, Wiki). In the editor the trail lives
 * in the tab row right above the columns (TabStrip), so the top bar stays global.
 */
function Here() {
  const ws = useWorkspace();
  const location = useLocation();
  const tr = useT();
  const rest = location.pathname.slice(ws.base.length);
  const here =
    rest.startsWith("/manuscript") ? { label: tr("workspace.manuscript"), icon: "pen-line" } :
    rest.startsWith("/tools") ? { label: tr("workspace.tools"), icon: "wrench" } :
    rest.startsWith("/wiki") ? { label: tr("workspace.wiki"), icon: "book-open-text" } :
    null;
  if (!here) return <div className="min-w-0 flex-1" />;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1.5 px-2 text-[13px] text-fg/70">
      <Icon name={here.icon} size={14} className="shrink-0 opacity-70" />
      <span className="truncate">{here.label}</span>
    </div>
  );
}

function PrivacyButton() {
  const t = useT();
  const { enabled, style, toggle, setEnabled, setStyle, relockAll } = usePrivacy();
  const [open, setOpen] = useState(false);

  return (
    <div className="flex items-center">
      <Tooltip content={enabled ? t("workspace.privacy.on") : t("workspace.privacy.toggle")}>
        <button
          type="button"
          aria-label={t("workspace.privacy.toggle")}
          onClick={toggle}
          className={cn(
            "panel relative flex h-7 items-center gap-1.5 rounded-l-lg px-2 text-xs transition",
            enabled
              ? "bg-amber-500/15 border-amber-500/30 text-amber-300 hover:bg-amber-500/25"
              : "text-fg/70 hover:bg-white/10 hover:text-fg",
          )}
        >
          <Icon name={enabled ? "eye-off" : "eye"} size={13} />
          {enabled && (
            <span className="flex h-1.5 w-1.5 rounded-full bg-amber-400 animate-pulse" />
          )}
        </button>
      </Tooltip>

      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            type="button"
            aria-label={t("workspace.privacy.style")}
            className={cn(
              "panel grid h-7 w-4.5 -ml-px place-items-center rounded-r-lg border-l-0 text-fg/50 hover:text-fg hover:bg-white/10 transition",
              enabled && "bg-amber-500/15 border-amber-500/30 text-amber-300 hover:bg-amber-500/25"
            )}
          >
            <Icon name="chevron-down" size={11} />
          </button>
        </PopoverTrigger>

        <PopoverContent align="end" className="w-64 p-2.5 space-y-2.5">
          <div className="flex items-center justify-between border-b border-line pb-2 px-0.5">
            <span className="text-xs font-semibold text-fg">{t("workspace.privacy.toggle")}</span>
            <span className="text-[10px] font-mono text-muted bg-white/5 px-1.5 py-0.5 rounded border border-white/10">Alt+P</span>
          </div>

          {/* Master toggle button */}
          <button
            type="button"
            onClick={() => setEnabled(!enabled)}
            className={cn(
              "flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition",
              enabled
                ? "bg-amber-500/15 text-amber-300 border border-amber-500/30 hover:bg-amber-500/25"
                : "bg-white/[0.03] text-muted border border-line hover:bg-white/[0.07] hover:text-fg"
            )}
          >
            <div className="flex items-center gap-2">
              <Icon name={enabled ? "eye-off" : "eye"} size={14} />
              <span>{enabled ? t("workspace.privacy.on") : t("workspace.privacy.off")}</span>
            </div>
            <span className={cn("text-[10px] font-semibold uppercase tracking-wider", enabled ? "text-amber-300" : "text-muted")}>
              {enabled ? "Active" : "Disabled"}
            </span>
          </button>

          {/* Styles */}
          <div className="space-y-1 pt-1">
            <div className="text-[11px] font-semibold text-muted uppercase tracking-wider px-1">
              {t("workspace.privacy.style")}
            </div>

            <button
              type="button"
              onClick={() => {
                setStyle("abstract");
                if (!enabled) setEnabled(true);
              }}
              className={cn(
                "flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-xs transition",
                style === "abstract"
                  ? "bg-accent/15 text-accent border border-accent/30"
                  : "text-fg/80 hover:bg-white/5 border border-transparent"
              )}
            >
              <Icon
                name={style === "abstract" ? "check-circle-2" : "circle"}
                size={14}
                className={cn("mt-0.5 shrink-0", style === "abstract" ? "text-accent" : "text-muted/60")}
              />
              <div className="flex flex-col">
                <span className="font-semibold text-fg">{t("workspace.privacy.zeroHint")}</span>
                <span className="text-[10px] text-muted leading-tight mt-0.5">{t("workspace.privacy.zeroHintDesc")}</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStyle("monochrome");
                if (!enabled) setEnabled(true);
              }}
              className={cn(
                "flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-xs transition",
                style === "monochrome"
                  ? "bg-accent/15 text-accent border border-accent/30"
                  : "text-fg/80 hover:bg-white/5 border border-transparent"
              )}
            >
              <Icon
                name={style === "monochrome" ? "check-circle-2" : "circle"}
                size={14}
                className={cn("mt-0.5 shrink-0", style === "monochrome" ? "text-accent" : "text-muted/60")}
              />
              <div className="flex flex-col">
                <span className="font-semibold text-fg">{t("workspace.privacy.monochrome")}</span>
                <span className="text-[10px] text-muted leading-tight mt-0.5">{t("workspace.privacy.monochromeDesc")}</span>
              </div>
            </button>

            <button
              type="button"
              onClick={() => {
                setStyle("frosted");
                if (!enabled) setEnabled(true);
              }}
              className={cn(
                "flex w-full items-start gap-2.5 rounded-lg px-2 py-2 text-left text-xs transition",
                style === "frosted"
                  ? "bg-accent/15 text-accent border border-accent/30"
                  : "text-fg/80 hover:bg-white/5 border border-transparent"
              )}
            >
              <Icon
                name={style === "frosted" ? "check-circle-2" : "circle"}
                size={14}
                className={cn("mt-0.5 shrink-0", style === "frosted" ? "text-accent" : "text-muted/60")}
              />
              <div className="flex flex-col">
                <span className="font-semibold text-fg">{t("workspace.privacy.frosted")}</span>
                <span className="text-[10px] text-muted leading-tight mt-0.5">{t("workspace.privacy.frostedDesc")}</span>
              </div>
            </button>
          </div>

          {enabled && (
            <div className="border-t border-line/60 pt-2">
              <button
                type="button"
                onClick={relockAll}
                className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-xs text-muted hover:bg-white/5 hover:text-fg transition"
              >
                <Icon name="lock" size={13} />
                <span>{t("workspace.privacy.relockAll")}</span>
              </button>
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

export function TopBar() {
  return (
    <header className="relative z-20 flex h-11 shrink-0 items-center gap-1 border-b border-line bg-surface px-1.5 sm:px-2">
      <WorldSwitcher />
      <WorldChip />
      <span className="mx-1 hidden h-5 w-px shrink-0 bg-line sm:block" aria-hidden />
      <Here />
      <InstallApp />
      <PrivacyButton />
      <AmbienceButton />
      <HelpButton />
    </header>
  );
}
