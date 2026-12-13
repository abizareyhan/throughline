import { useState } from "react";
import { Form, Link, redirect, useFetcher, useSearchParams } from "react-router";
import { Logo } from "~/components/Logo";
import { Button } from "~/components/ui/Button";
import { Icon } from "~/components/ui/Icon";
import { Input, Label } from "~/components/ui/Input";
import { Dialog, DialogContent, DropdownContent, DropdownItem, DropdownMenu, DropdownSeparator, DropdownTrigger, Tooltip } from "~/components/ui/Overlay";
import { cn } from "~/components/ui/cn";
import { isLocale, makeTranslator } from "~/i18n/core";
import { LanguageSubmenu } from "~/i18n/LanguageMenu";
import { useT } from "~/i18n/react";
import { requireUser } from "~/lib/auth.server";
import { DEFAULT_KIT_ID, KITS } from "~/lib/kits";
import { BACKGROUNDS } from "~/lib/themes";
import { createWorld, listWorldsForUser } from "~/lib/world.server";
import type { Route } from "./+types/index";

export const meta: Route.MetaFunction = ({ matches }) => {
  const root = matches.find((m) => m?.id === "root")?.loaderData as { locale?: string } | undefined;
  const t = makeTranslator(isLocale(root?.locale) ? root.locale : "en");
  return [{ title: t("worlds.metaTitle") }];
};

export async function loader({ request }: Route.LoaderArgs) {
  const user = await requireUser(request);
  const worlds = await listWorldsForUser(user.id);
  return {
    user: { id: user.id, username: user.username, avatarColor: user.avatarColor, isAdmin: user.isAdmin },
    worlds: worlds.map((w) => ({ ...w, updatedAt: w.updatedAt.toISOString() })),
  };
}

export async function action({ request }: Route.ActionArgs) {
  const user = await requireUser(request);
  const form = await request.formData();
  const id = await createWorld({ userId: user.id, name: String(form.get("name") ?? ""), kit: String(form.get("kit") ?? DEFAULT_KIT_ID) });
  return redirect(`/worlds/${id}`);
}

export function WorldTile({ name, iconUrl, size = 52 }: { name: string; iconUrl: string | null; size?: number }) {
  const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % 360;
  return iconUrl ? (
    <img src={iconUrl} alt="" className="rounded-xl object-cover" style={{ width: size, height: size }} />
  ) : (
    <div
      className="grid place-items-center rounded-xl font-heading text-lg font-bold text-white/90"
      style={{ width: size, height: size, background: `linear-gradient(135deg, hsl(${hue} 45% 32%), hsl(${(hue + 50) % 360} 50% 20%))` }}
    >
      {name.slice(0, 1).toUpperCase()}
    </div>
  );
}

/** Pick the starter kit a new world begins with; everything stays editable later. */
function KitPicker({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  const t = useT();
  const kit = KITS.find((k) => k.id === value) ?? KITS[0];
  return (
    <div>
      <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
        {KITS.map((k) => {
          const on = k.id === value;
          return (
            <button
              type="button"
              key={k.id}
              onClick={() => onChange(k.id)}
              aria-pressed={on}
              className={cn(
                "flex flex-col items-start gap-1 rounded-xl border p-2.5 text-left transition",
                on ? "border-accent/70 bg-accent/15" : "border-line hover:bg-white/5",
              )}
            >
              <span className="flex items-center gap-1.5 text-[13px] font-medium">
                <Icon name={k.icon} size={14} style={{ color: k.color }} />
                {t.dyn(`worlds.kit.${k.id}.name`, undefined, k.name)}
              </span>
              <span className="line-clamp-2 text-[11px] leading-snug text-muted">{t.dyn(`worlds.kit.${k.id}.tagline`, undefined, k.tagline)}</span>
            </button>
          );
        })}
      </div>
      <div className="mt-2.5 rounded-xl border border-line bg-white/[0.03] p-2.5 text-xs text-muted">
        <div className="flex flex-wrap gap-1">
          {kit.types.map((t) => (
            <span key={t.key} className="flex items-center gap-1 rounded-md bg-white/5 px-1.5 py-0.5 text-fg/80">
              <Icon name={t.icon} size={11} style={{ color: t.color }} />
              {t.pluralName}
            </span>
          ))}
        </div>
        {kit.terms && (
          <div className="mt-2">
            {t("worlds.kit.ownWords", {
              words: Object.entries(kit.terms)
                .map(([, v]) => `“${v!.one}”`)
                .join(", "),
            })}
          </div>
        )}
      </div>
    </div>
  );
}

export function NewWorldDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void; error?: string }) {
  const t = useT();
  const [kit, setKit] = useState(DEFAULT_KIT_ID);
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title={t("worlds.new.title")} description={t("worlds.new.description")} className="w-[min(94vw,640px)]">
        <Form method="post" action="/worlds" className="space-y-4">
          <div>
            <Label htmlFor="world-name">{t("common.name")}</Label>
            <Input id="world-name" name="name" placeholder={t("worlds.new.namePlaceholder")} autoFocus required />
          </div>
          <div>
            <Label>{t("worlds.new.kit")}</Label>
            <KitPicker value={kit} onChange={setKit} />
            <input type="hidden" name="kit" value={kit} />
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button variant="primary" type="submit">
              {t("worlds.new.submit")}
            </Button>
          </div>
        </Form>
      </DialogContent>
    </Dialog>
  );
}

export function UserMenu({ user }: { user: { username: string; avatarColor: string; isAdmin?: boolean } }) {
  const t = useT();
  const logout = useFetcher();
  return (
    <DropdownMenu>
      <DropdownTrigger asChild>
        <button
          className="grid h-7 w-7 place-items-center rounded-full text-[11px] font-bold text-white"
          style={{ background: user.avatarColor }}
          aria-label={t("worlds.menu.label")}
        >
          {user.username.slice(0, 2).toUpperCase()}
        </button>
      </DropdownTrigger>
      <DropdownContent side="right" align="start">
        <div className="px-2 py-1.5">
          <div className="text-sm font-medium">{user.username}</div>
          {user.isAdmin && <div className="text-xs text-muted">{t("worlds.menu.instanceAdmin")}</div>}
        </div>
        <DropdownSeparator />
        <DropdownItem icon="settings" onSelect={() => (window.location.href = "/account")}>
          {t("common.accountSettings")}
        </DropdownItem>
        <LanguageSubmenu />
        {user.isAdmin && (
          <DropdownItem icon="server" onSelect={() => (window.location.href = "/admin")}>
            {t("worlds.menu.instanceSettings")}
          </DropdownItem>
        )}
        <DropdownItem icon="log-out" onSelect={() => logout.submit(null, { method: "post", action: "/logout" })}>
          {t("common.logOut")}
        </DropdownItem>
      </DropdownContent>
    </DropdownMenu>
  );
}

export default function Worlds({ loaderData }: Route.ComponentProps) {
  const { worlds, user } = loaderData;
  const t = useT();
  const [params] = useSearchParams();
  const [open, setOpen] = useState((params.get("welcome") === "1" && worlds.length === 0) || params.get("new") === "1");

  return (
    <div className="min-h-screen bg-[var(--tl-bg)] text-fg">
      {/* A real page header, not a floating rail over a scene. */}
      <header className="sticky top-0 z-10 border-b border-line bg-surface">
        <div className="mx-auto flex h-14 max-w-5xl items-center gap-3 px-6">
          <Link to="/" className="flex items-center gap-2 text-fg">
            <Logo size={18} />
            <span className="font-heading text-[15px] font-semibold tracking-tight">Throughline</span>
          </Link>
          <div className="flex-1" />
          <button
            onClick={() => setOpen(true)}
            className="flex h-8 items-center gap-1.5 rounded-[var(--radius-control)] bg-accent px-3 text-[13px] font-medium text-[var(--tl-on-accent)] transition hover:opacity-90"
          >
            <Icon name="plus" size={14} />
            {t("worlds.newWorld")}
          </button>
          <UserMenu user={user} />
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-10">
        <h1 className="font-heading text-[28px] leading-tight font-semibold tracking-tight">{t("worlds.heading")}</h1>
        <p className="mt-1 mb-7 text-sm text-muted">{t("worlds.subheading")}</p>

        {/* One row per world — a list reads faster than a tile grid once you have more than a few. */}
        <ul className="divide-y divide-line border-y border-line">
          {worlds.map((w) => (
            <li key={w.id}>
              <Link
                to={`/worlds/${w.id}`}
                prefetch="intent"
                className="group flex items-center gap-4 py-3.5 transition hover:bg-white/[0.025]"
              >
                <div className="shrink-0">
                  <WorldTile name={w.name} iconUrl={w.iconUrl} size={44} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="truncate text-[15px] font-medium text-fg">{w.name}</span>
                    {w.pinned && <Icon name="pin" size={11} className="shrink-0 text-muted" />}
                    {w.role !== "owner" && (
                      <span className="shrink-0 rounded bg-white/8 px-1.5 py-px text-[11px] text-muted">
                        {t.dyn(`role.${w.role}`, undefined, w.role)}
                      </span>
                    )}
                  </div>
                  {w.description && <p className="mt-0.5 truncate text-[13px] text-muted">{w.description}</p>}
                </div>
                <span suppressHydrationWarning className="hidden shrink-0 text-xs text-muted sm:block">{t("worlds.edited", { when: t.relative(w.updatedAt) })}</span>
                <Icon
                  name="arrow-right"
                  size={15}
                  className="shrink-0 -translate-x-1 text-muted opacity-0 transition group-hover:translate-x-0 group-hover:opacity-100"
                />
              </Link>
            </li>
          ))}
        </ul>

        {!worlds.length && (
          <p className="border-y border-line py-10 text-center text-sm text-muted">{t("worlds.empty")}</p>
        )}
      </main>
      <NewWorldDialog open={open} onOpenChange={setOpen} />
    </div>
  );
}
